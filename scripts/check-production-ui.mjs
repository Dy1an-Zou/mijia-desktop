import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { connect, pages, until } from './perf/cdp.mjs';

const browser = await connect((await pages(Number(process.env.MIJIA_BROWSER_CDP??9444))).find(page=>!process.env.MIJIA_FIXTURE_TARGET||page.id===process.env.MIJIA_FIXTURE_TARGET));
const checks = [];
const check = (name, passed) => {
  checks.push({ name, passed: !!passed });
  assert.ok(passed, name);
};

try {
  await browser.call('Page.enable');
  await browser.call('Page.addScriptToEvaluateOnNewDocument', { source: `
    const params = new URLSearchParams(location.search);
    const loggedIn = params.has('signed-in'), noHomes = params.has('no-homes');
    const listeners = new Map(), callbacks = new Map();
    const snapshot = { homeId: 'fixture-home', generation: 1, devices: [] };
    if (params.has('refresh-failure')) snapshot.devices.push({
      did:'light',name:'测试灯',model:'yeelink.light.wyra01',roomId:'empty-room',roomName:'客厅',online:true,
    });
    const mocks = {
      session: { loggedIn, region: 'cn', userId: loggedIn ? 'fixture-account' : null },
      list_homes: noHomes ? [] : [{ id: snapshot.homeId, name: '回归家庭', rooms: [{ id: 'empty-room', name: '客厅' }] }],
      select_home: snapshot, refresh_devices: snapshot,
      home_preferences: { cardSizes: {}, roomOrders: {}, hiddenDeviceIds: [], homeHiddenDeviceIds: [], monitor: { enabled: false, excludedDeviceIds: [] } },
      home_scenes: { ...snapshot, scenes: [] }, home_cards: { ...snapshot, cards: [], statuses: [] },
      home_card_presentations: { ...snapshot, presentations: [] },
      desktop_bootstrap: { reveal: true, startupMonitorTicket: null },
      desktop_resource_snapshot: { version: 1, revision: 1, visible: true },
      desktop_widget_support: { supported: false, enabledDisplays: 0, pins: [] },
      application_settings: { scope: loggedIn ? 'fixture-account' : null, autostart: false, mcpStatus: { state: 'stopped' },
        settings: { startupMonitor: false, startupHome: null, closeToTray: true, keepAwake: false, mcp: { enabled: false, localPort: 8765, excludedHomes: [] } },
        desktopOptions: { autoCheckUpdates: false, monitorSeparateWindow: false },
        update: { state: 'idle', revision: 0, currentVersion: 'fixture', supported: false } },
    };
    let next = 0;
    window.isTauri = true;
    window.checkReleaseCalls = [];
    window.openReleaseSettings = () => callbacks.get(listeners.get('desktop-action'))?.({ event: 'desktop-action', id: 1, payload: 'settings' });
    window.__TAURI_INTERNALS__ = {
      metadata: { currentWindow: { label: 'main' }, currentWebview: { label: 'main' } },
      transformCallback(callback) { callbacks.set(++next, callback); return next; },
      unregisterCallback(id) { callbacks.delete(id); },
      async invoke(command, args = {}) {
        checkReleaseCalls.push(command);
        if (command === 'plugin:event|listen') { listeners.set(args.event, args.handler); return args.handler; }
        if (command === 'start_login' && params.has('qr-error')) {
          throw { kind:'clientWithdrawn', message:'模拟客户端拒绝', retryAfterSeconds:60, retryable:false };
        }
        if (command === 'start_login' && (params.has('qr-expired') || params.has('qr-exchange'))) {
          return { attemptId:'mock',qrDataUrl:'',expiresAt:Date.now()+(params.has('qr-expired')?500:60_000) };
        }
        if (command === 'poll_login' && params.has('qr-exchange')) {
          throw { kind:'clientWithdrawn', message:'模拟会话换取失败', retryAfterSeconds:60, retryable:false };
        }
        if (command === 'refresh_devices' && params.has('refresh-failure')) {
          if (!args.manual) throw Error('Expected explicit retry');
          if (checkReleaseCalls.filter(c=>c==='refresh_devices').length===1) {
            throw { kind:'clientWithdrawn', message:'模拟刷新失败',retryAfterSeconds:0,retryable:false };
          }
        }
        if (command === 'select_home' && params.has('recover-home')) {
          const attempts = checkReleaseCalls.filter(call => call === 'select_home').length;
          if (attempts <= 2) await new Promise((resolve,reject) => {
            window.rejectHome = () => reject({ kind: 'protocol', message: '模拟家庭读取失败', retryable: false });
            window.finishHome = resolve;
          });
        }
        if (command === 'plugins_action') {
          if (args.action.type === 'inventory' || args.action.type === 'open') return { installed: [], broken: [] };
          if (args.action.type === 'catalog' || args.action.type === 'checkUpdates') return [];
        }
        return Object.hasOwn(mocks, command) ? structuredClone(mocks[command]) : null;
      },
    };
  ` });
  const developerUi = `!!document.querySelector('.developer-mode,.account-developer-mode,[data-focus-key="developer-mode-entry"]') || /开发者模式|设备组件库/.test(document.querySelector('#app').innerText)`;
  for (const loggedIn of [false, true]) {
    const query = loggedIn ? '?signed-in' : '';
    await browser.evaluate('window.previousReleaseFixture=true');
    await browser.call('Page.navigate', { url: `http://127.0.0.1:1421/${query}` });
    await until(browser, `!window.previousReleaseFixture&&typeof window.openReleaseSettings==='function'&&!!document.querySelector('${loggedIn ? '.home-screen' : '.login-screen .login-action'}')`);
    check(loggedIn ? 'Signed-in home has no development UI' : 'QR login has no development UI', !await browser.evaluate(developerUi));
    if (loggedIn) {
      await until(browser, '!!document.querySelector(".home-devices-empty")');
      await browser.evaluate('document.querySelector("[data-room-id=empty-room]").click()');
      const emptyRoomOffset = `(() => {
        const home = document.querySelector('.home-screen').getBoundingClientRect();
        const pane = document.querySelector('.home-content').getBoundingClientRect();
        const header = (document.querySelector('.overview-heading')??document.querySelector('.room-tabs')).getBoundingClientRect();
        const title = document.querySelector('.home-devices-empty h3');
        if (title?.textContent !== '暂无设备') return null;
        const heading = title.getBoundingClientRect(), message = title.nextElementSibling.getBoundingClientRect();
        return {x:(heading.left+heading.right-pane.left-pane.right)/2,
          y:(heading.top+message.bottom-header.bottom-home.bottom)/2};
      })()`;
      for (const [width, height] of [[1280, 720], [640, 460]]) {
        await browser.call('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
        await until(browser, `innerWidth===${width}&&innerHeight===${height}`);
        await browser.evaluate('Promise.all(document.querySelector(".home-content").getAnimations().map(animation=>animation.finished.catch(()=>{})))');
        const offset = await browser.evaluate(emptyRoomOffset);
        check(`The empty room message is centered at ${width}×${height} (offset ${JSON.stringify(offset)})`,
          !!offset && Math.abs(offset.x)<1 && Math.abs(offset.y)<1);
      }
      await browser.call('Emulation.clearDeviceMetricsOverride');
      await browser.evaluate('document.querySelector("[data-room-id=\\"@scenes\\"]").click()');
      await until(browser, '!!document.querySelector(".scene-dashboard .scene-empty")');
      check('The empty scene dashboard has the requested wording',
        await browser.evaluate('document.querySelector(".scene-dashboard .scene-empty").textContent==="暂无相关场景"'));
    }
    await browser.evaluate('openReleaseSettings()');
    await until(browser, '!!document.querySelector("[data-focus-key=app-autostart]")');
    check(loggedIn ? 'Signed-in settings have no development UI' : 'Signed-out settings have no development UI', !await browser.evaluate(developerUi));
    check('No development IPC is invoked by the production entry points', await browser.evaluate('checkReleaseCalls.every(command=>!command.startsWith("developer_"))'));
  }
  for(const [flag,message] of [['qr-error','模拟客户端拒绝'],['qr-expired','二维码已失效'],['qr-exchange','模拟会话换取失败']]){
    await browser.call('Page.navigate',{url:'http://127.0.0.1:1421/?'+flag});
    await until(browser,'location.search.includes("'+flag+'")&&!!document.querySelector(".login-action")');
    await browser.evaluate('document.querySelector(".login-action").click()');
    await until(browser,'document.querySelector(".camera-media-toast")?.textContent.includes("'+message+'")');
    check(flag+' appears only in the global toast',await browser.evaluate(
      '!document.querySelector(".account-error")&&!document.querySelector(".login-screen").textContent.includes("'+message+'")&&document.querySelectorAll(".camera-media-toast").length===1'));
    if(flag==='qr-error'){
      await browser.evaluate('document.querySelector(".login-action").click()');
      check('Retrying during cooldown makes no login request',await browser.evaluate('checkReleaseCalls.filter(c=>c==="start_login").length===1'));
    }else{
      await until(browser,'!document.querySelector(".camera-media-toast")');
      if(flag==='qr-exchange')check('Refused session exchange stops polling and cancels its QR once',await browser.evaluate(
        '["start_login","poll_login","cancel_login"].every(key=>checkReleaseCalls.filter(c=>c===key).length===1)'));
      check(flag+' toast disappears with no inline error',await browser.evaluate(
        '!document.body.textContent.includes("'+message+'")&&!!document.querySelector(".login-action:not(:disabled)")'));
    }
  }
  await browser.call('Page.navigate',{url:'http://127.0.0.1:1421/?signed-in&refresh-failure'});
  await until(browser,'!!document.querySelector(".home-content .device-card[data-device-id=light]")');
  await browser.evaluate('document.querySelector("[data-room-id=empty-room]").click();document.querySelector(".home-title").click()');
  await until(browser,'!!document.querySelector(".home-choice")');
  await browser.evaluate('document.querySelector(".home-choice").click()');
  await until(browser,'!!document.querySelector(".home-retry")');
  check('Same-home failure preserves the device and active room without an inline error',await browser.evaluate(
    'document.querySelector(".camera-media-toast")?.textContent.includes("模拟刷新失败")&&!document.querySelector("#app").textContent.includes("模拟刷新失败")&&!!document.querySelector(".device-card[data-device-id=light]")&&!!document.querySelector("[data-room-id=empty-room][aria-current=true]")&&checkReleaseCalls.filter(c=>c==="select_home").length===1'));
  await browser.evaluate('window.keptCard=document.querySelector(".device-card[data-device-id=light]");document.querySelector(".home-retry").click()');
  await until(browser,'!document.querySelector(".home-retry")&&checkReleaseCalls.filter(c=>c==="refresh_devices").length===2');
  check('Successful retry keeps unchanged cards mounted without reselecting the home',await browser.evaluate(
    'keptCard.isConnected&&checkReleaseCalls.filter(c=>c==="select_home").length===1'));
  await browser.call('Page.navigate', { url: 'http://127.0.0.1:1421/?signed-in&recover-home' });
  await until(browser, 'typeof rejectHome==="function"');
  await browser.evaluate('openReleaseSettings()');
  await until(browser, '!!document.querySelector("#settings-nav-display")');
  await browser.evaluate('document.querySelector("#settings-nav-display").click()');
  check('Family settings show a loading state while household selection is pending', await browser.evaluate(
    '!!document.querySelector("#settings-panel-display .device-loading")&&!document.querySelector("#settings-panel-display .settings-empty")'));
  await browser.evaluate('rejectHome()');
  await until(browser, '!!document.querySelector("#settings-panel-display [data-focus-key=settings-preferences-retry]")');
  check('A failed household selection can be retried before preferences exist', await browser.evaluate(
    'document.querySelector(".camera-media-toast")?.textContent.includes("模拟家庭读取失败")&&!document.querySelector("#app").textContent.includes("模拟家庭读取失败")&&!checkReleaseCalls.includes("home_preferences")'));
  await browser.evaluate('document.querySelector("#settings-panel-display [data-focus-key=settings-preferences-retry]").click()');
  await until(browser, 'checkReleaseCalls.filter(call=>call==="select_home").length===2&&!!document.querySelector("#settings-panel-display .device-loading")');
  await browser.evaluate('finishHome()');
  await until(browser, '!!document.querySelector("#settings-panel-display [data-focus-key=hide-offline]")');
  check('Retry restores the same settings category after selecting the home again', await browser.evaluate(
    'checkReleaseCalls.filter(call=>call==="select_home").length===2&&checkReleaseCalls.includes("home_preferences")&&!document.querySelector(".settings-error")'));
  await browser.call('Page.navigate', { url: 'http://127.0.0.1:1421/?signed-in&no-homes' });
  await until(browser, 'document.querySelector(".home-content .empty-state h3")?.textContent==="暂无可访问的家庭"');
  await browser.evaluate('openReleaseSettings()');
  await until(browser, '!!document.querySelector("[data-focus-key=app-autostart]")');
  check('Zero homes hide household categories and retain application settings', await browser.evaluate(
    '!document.querySelector("#settings-nav-display,#settings-nav-hidden")&&["application","desktop","monitor","plugins","mcp","about"].every(id=>document.querySelector("#settings-nav-"+id)?.matches(":enabled"))'));
  if(process.env.MIJIA_BROWSER_DIST==='1'){
    check('The release uses the bundled entry without loading a source or fixture module',await browser.evaluate(`
      !!document.querySelector('script[type=module][src^="/assets/main-"]')&&
      !performance.getEntriesByType("resource").some(r=>/^\\/(?:src|scripts|@vite)\\//.test(new URL(r.name).pathname))`));
  }else await checkSourceComponents();
} finally {
  browser.close();
  await writeFile(process.argv[2], JSON.stringify({ checks, mockOnly: true }, null, 2));
}

// These three component fixtures directly import TypeScript from Vite's dev server.
async function checkSourceComponents(){
  const readings = await browser.evaluate(`(async()=>{
    const {energyEntrance}=await import('/src/ui/energy-page.ts');
    const {HomeScenesView}=await import('/src/ui/home-scenes-page.ts');
    const {historyChart}=await import('/src/ui/history-chart.ts');
    const {sensorHistorySlots}=await import('/src/history.ts');
    const device={did:'test',name:'温湿度计',roomName:'客厅',model:'fixture',specType:'urn:miot-spec-v2:device:temperature-humidity-sensor:fixture'};
    const end=1700006400;
    const points=[[-4,-2],[0,0],null,[3,4],[6,7]].flatMap((pair,i)=>pair?[{time:end-3600*(4-i),gateway:false,low:pair[0],high:pair[1]}]:[]);
    const history={did:device.did,model:device.model,start:end-86400,end,channels:[{name:'temperature',unit:'℃',points}]};
    const environment=new Map([[device.did,{device,history,temperature:0,humidity:null}]]);
    const view=new HomeScenesView();
    const scene=view.render({devices:[device],cards:[],rooms:[],state:{environment,environmentRevision:1}});
    const chart=historyChart(sensorHistorySlots(history).temperature,'℃',1);
    chart.style.cssText='width:540px;height:240px';
    const root=document.createElement('div');
    root.style.cssText='position:fixed;inset:0;background:white';
    root.append(scene,chart);document.body.append(root);
    try {
      const panel={did:'fixture',model:'test',services:[{siid:4,name:'power-consumption',properties:
        [['electric-power','watt',0],['power-consumption','W',55],['electric-current','mA',120]].map(([name,unit,value],i)=>
          ({siid:4,piid:i+1,format:'uint16',access:['read'],name,unit,value,code:0}))}]};
      const meters=[...energyEntrance(undefined,panel,false,false).querySelectorAll('.energy-metric strong')].map(el=>el.textContent);
      const dashed=el=>!!el.querySelector('svg path[stroke-dasharray]:not([stroke-width="1"])');
      for(let i=0;i<80 && (!dashed(chart)||!dashed(scene));i++)await new Promise(r=>setTimeout(r,50));
      return {meters,detail:dashed(chart),scene:dashed(scene),min:chart.dataset.minimum,max:chart.dataset.maximum,
        count:chart.dataset.points,legend:[...scene.querySelectorAll('.scene-legend-item strong')].map(el=>el.textContent)};
    } finally {view.dispose();root.remove();}
  })()`);
  check('One unresolved meter keeps its row without changing zero or current', readings.meters.join('|')==='0.0|—|0.12');
  check('Both sensor curves distinguish carried hours and retain the measured extrema',
    readings.scene && readings.detail && readings.min==='-4' && readings.max==='7' && readings.count==='4');
  check('Scene legend keeps zero separate from a missing humidity',readings.legend.join('|')==='0.0°|—');
}
