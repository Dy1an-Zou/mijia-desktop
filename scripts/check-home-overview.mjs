import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {dirname, join} from 'node:path';
import {connect, pages, until} from './perf/cdp.mjs';

// The regular app entry point, isolated from all accounts, devices and camera streams.
function fixture() {
  const rooms=['客厅','卧室','书房','玄关','生活阳台','庭院','厨房','车库'].map((name,id)=>({name,id:String(id+1)}));
  const home={id:'demo',name:'示例之家',rooms};
  const data=[
    ['lamp','客厅主灯','light',1,true,'暖光'], ['ac','客厅空调','air-conditioner',1,true,'室温 26.1°'],
    ['shade','客厅窗帘','curtain',1,true,'全开'], ['fan','空气循环扇','fan',2,true,'2 档 · 摇头'],
    ['desk','书房台灯','light',3,true,'60% · 自然光'],['relay','书房开关','switch',3,true,'3 路中 2 路开'],
    ['door','玄关摄像机','camera',4],['garden','庭院摄像机','camera',6],['studio','工作间摄像机','camera',3],
    ['bed','卧室台灯','light',2,false],['air','卧室空调','air-conditioner',2,false],
    ['tv','电视','television',1,false,'待机'],['wash','智能洗衣机','washer',5,false,'待机'],
    ['hanger','智能晾衣机','airer',5,false,'已收起'],['sensor','温湿度计','temperature-humidity-sensor',1,null,'24.6℃ · 48%'],
    ['shared','卧室只读设备','outlet',2,null],['lost','暂时离线的智能插座','outlet',4,false]
  ];
  const devices=data.map(([did,name,kind,n])=>({did,name,model:'mock.'+kind+'.v1',specType:'urn:miot-spec-v2:device:'+kind+':0000',
    online:did!=='lost',roomId:String(n),roomName:rooms[n-1].name,sharedReadOnly:did==='shared'}));
  const snapshot={homeId:home.id,generation:1,devices};
  const scenes=['回家','离家','观影','睡眠','阅读'].map((name,i)=>({id:'s'+i,name,roomIds:[],common:i<4,icon:null}));
  const cards=data.filter(d=>typeof d[4]==='boolean').map(([did,,type,,selected])=>({did,selected,enabled:true,visible:true,highlight:selected,
    kind:type==='curtain'?'curtain':'power',action:type==='curtain'?'close':selected?'off':'on',binding:{siid:2,piid:1},reason:null,cardType:1}));
  cards.push({...cards[0],did:'shared',selected:null});
  function field(id,label,unit,value) {
    return {id,value,text:value+unit,visible:true,live:true,writable:false,gates:[],
      format:{label:'',binding:'urn:mock:'+(label==='温度'?'temperature:float:celsius':'relative-humidity:uint8:percentage')+':false',unit,kind:'number',precision:1,min:null,max:null,integral:false,percentage:false,options:[]}};
  }
  const statuses=data.map(([did,,,,,text])=>({did,text:text??'',revision:1,fields:did==='sensor'?[field('2:1','温度','℃',24.6),field('2:2','相对湿度','%',48)]:[]}));
  const position=field('2:3','开度','%',99);
  Object.assign(position.format,{kind:'position',binding:'current-position:uint8:percentage',min:0,max:100,integral:true});
  statuses.find(s=>s.did==='shade').fields=[position];
  const ctrl=(id,kind,label,value,extra={})=>({id,kind,label,value,enabled:true,reason:null,range:null,options:[],...extra});
  const choice=(id,label,names,values)=>ctrl(id,'choices',label,values[0],{options:names.map((label,i)=>({label,value:values[i]}))});
  const power=()=>ctrl('power','toggle','电源',true,{fieldId:'2:1'});
  const templates=[
    ['lamp',[power(),ctrl('brightness','slider','亮度',75,{appearance:'white-brightness',range:{min:1,max:100,step:1,unit:'%'}}),ctrl('color','slider','色温',3000,{range:{min:2700,max:6500,step:100,unit:'K'}})]],
    ['ac',[power(),ctrl('temp','stepper','目标温度',24,{appearance:'temperature',range:{min:16,max:30,step:1,unit:'℃'}}),choice('mode','模式',['制冷','制热','除湿','送风'],[2,3,4,5])]],
    ['shade',[ctrl('position','slider','目标位置',100,{fieldId:'2:4',appearance:'curtain-position',range:{min:0,max:100,step:1,unit:'%'}}),choice('motor','窗帘',['打开','暂停','关闭'],[1,2,0])]]
  ].map(([did,controls])=>{
    const headerControl=did==='shade'?null:'power';
    const projections=headerControl?[true,false].map(value=>({controlId:'power',value,controls:controls.map(c=>({id:c.id,value:null,enabled:c.id==='power'||value,label:c.label}))})):[];
    return {did,controls,revision:1,templateId:'fixture-'+did,headerControl,projections,rows:controls.filter(c=>c.id!==headerControl).map(c=>[c.id])};
  });
  const mocks={
    session:{loggedIn:true,userId:'fixture-user',region:'cn'},list_homes:[home],select_home:snapshot,refresh_devices:snapshot,
    home_preferences:{cardSizes:{},roomOrders:{},hiddenDeviceIds:[],homeHiddenDeviceIds:[],monitor:{enabled:false,excludedDeviceIds:[]}},
    home_scenes:{...snapshot,scenes},desktop_bootstrap:{reveal:true,startupMonitorTicket:null},desktop_resource_snapshot:{version:1,revision:1,visible:true},
    desktop_widget_support:{supported:false,enabledDisplays:0,pins:[]},
    application_settings:{scope:'fixture-user',autostart:false,mcpStatus:{state:'stopped'},settings:{startupMonitor:false,startupHome:null,closeToTray:true,keepAwake:false,mcp:{enabled:false,port:8765,excludedHomes:[]}},
      desktopOptions:{autoCheckUpdates:false,monitorSeparateWindow:false},update:{state:'idle',revision:0,currentVersion:'fixture',supported:false}}
  };
  if(location.search==='?shade-slider'){
    const shade=templates.find(t=>t.did==='shade');
    shade.controls=shade.controls.slice(0,1);
    shade.rows=[['position']];
  }
  window.isTauri=true;
  window.calls=[];window.errors=[];
  window.addEventListener('error',e=>{if(e.message)errors.push(e.message);});
  window.addEventListener('unhandledrejection',e=>errors.push(String(e.reason)));
  let next=0;
  window.__TAURI_INTERNALS__={
    metadata:{currentWindow:{label:'main'},currentWebview:{label:'main'}},transformCallback(){return ++next;},unregisterCallback(){},
    async invoke(command,args={}){
      calls.push({command,args:structuredClone(args)});
      if(command==='plugin:event|listen')return args.handler;
      if(command==='plugins_action')return ['inventory','open'].includes(args.action.type)?{installed:[],broken:[]}:[];
      if(command==='home_cards') {
        const visible=c=>!args.ids||args.ids.includes(c.did);
        return structuredClone({...snapshot,cards:cards.filter(visible),statuses:statuses.filter(visible)});
      }
      if(command==='home_card_presentations')return structuredClone(templates.filter(t=>args.ids.includes(t.did)).map(presentation=>({did:presentation.did,revision:presentation.revision,presentation})));
      if(command==='home_card_control'){
        const presentation=templates.find(t=>t.did===args.did);
        const {controlId,value,requestId}=args.change;
        const control=presentation.controls.find(c=>c.id===controlId);
        control.value=value;
        presentation.revision++;
        return structuredClone({homeId:home.id,did:args.did,requestId,controlId,verified:true,actual:value,presentation,card:null,status:null,message:''});
      }
      if(command==='desktop_widget_control'){
        const card=cards.find(c=>c.did===args.did);
        card.selected=card.highlight=args.intent==='on';
        return structuredClone({verified:true,actual:args.intent,card,message:''});
      }
      return structuredClone(mocks[command]??null);
    }
  };
}
const target=(await pages(Number(process.env.MIJIA_BROWSER_CDP??9444))).find(p=>p.id===process.env.MIJIA_FIXTURE_TARGET);
if(!target)throw Error('Use scripts/check-browser.mjs');
const client=await connect(target);
const checks=[],output=process.argv[2];
const check=async(name,expression)=>{
  const passed=!!(await client.evaluate(expression));
  checks.push({name,passed});assert.ok(passed,name);
};
const resize=async(width,height)=>{
  await client.call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
  await client.evaluate('document.fonts.ready.then(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true)))))');
};
const capture=async(name,width,height)=>{
  await resize(width,height);
  await client.evaluate('document.activeElement?.blur()');
  await client.evaluate('Promise.allSettled(document.getAnimations().filter(a=>a.effect?.getComputedTiming().endTime<500).map(a=>a.finished)).then(()=>true)');
  const shot=await client.call('Page.captureScreenshot',{format:'png'});
  await writeFile(join(dirname(output),name+'.png'),Buffer.from(shot.data,'base64'));
};
try {
  await client.call('Page.enable');
  await client.call('Emulation.setEmulatedMedia',{features:[{name:'prefers-color-scheme',value:'light'}]});
  await client.call('Page.addScriptToEvaluateOnNewDocument',{source:'('+fixture.toString()+')()'});
  await resize(1440,1440);
  await client.call('Page.navigate',{url:'http://127.0.0.1:1421/'});
  await until(client,'document.querySelector(".home-screen[data-home-cards-ready=true] .device-card")!==null',55);
  await check('Overview is the signed-in default','document.querySelector(".home-overview")');
  await until(client,'document.querySelectorAll(".overview-grid .has-card-template").length===3 && document.querySelectorAll(".scene-task").length===4');
  await check('Real power, sensor values and camera counts',`['6 台设备在运行','3 路摄像头在线','24.6°','48%'].every(t=>document.querySelector('.overview-heading').innerText.includes(t))`);
  await check('No automatic camera streams or invented alerts',`!calls.some(c=>/start.*camera|run_home_scene|home_card_control|desktop_widget_control/.test(c.command))&&!document.querySelector('.home-screen').innerText.includes('实时')`);
  await check('Offline and read-only devices have no active switches',`!document.querySelector('.overview-grid :is([data-device-id="lost"],[data-device-id="shared"]) button.device-shortcut:enabled')`);
  await capture('overview',1440,1180);
  await capture('overview-feature',1440,930);
  await capture('overview-full',1440,1500);
  await check('A 99% live opening does not show a 100% goal or a fully open caption',`(()=>{
    const shade=document.querySelector('[data-device-id="shade"]');
    const label=shade.querySelector('[data-appearance="curtain-position"] .card-control-slider-heading').textContent;
    return label.includes('当前开度')&&label.includes('99%')&&!shade.innerText.includes('全开');
  })()`);
  await check('Dragging the shade previews a target, cancelling restores the reading without any write',`(()=>{
    const control=document.querySelector('[data-device-id="shade"] [data-appearance="curtain-position"]');
    const input=control.querySelector('input'),text=()=>control.querySelector('.card-control-slider-heading').textContent;
    input.dispatchEvent(new PointerEvent('pointerdown',{pointerId:17,bubbles:true,pointerType:'mouse',button:0}));
    input.value='45';input.dispatchEvent(new Event('input',{bubbles:true}));
    const target=text().includes('目标开度')&&text().includes('45%');
    input.dispatchEvent(new PointerEvent('pointercancel',{pointerId:17,bubbles:true,pointerType:'mouse'}));
    return target&&text().includes('当前开度')&&text().includes('99%')&&!calls.some(c=>c.command==='home_card_control');
  })()`);
  const toggleTheme=async()=>{
    await client.evaluate(`document.querySelector('.home-account').click()`);
    await until(client,`!!document.querySelector('[data-focus-key="overview-theme"]')`,20);
    await client.evaluate(`document.querySelector('[data-focus-key="overview-theme"]').click()`);
  };
  await toggleTheme();
  await check('One dark theme reaches the title bar and overview',`document.documentElement.dataset.theme==='dark'&&getComputedStyle(document.querySelector('.desktop-titlebar')).backgroundColor===getComputedStyle(document.querySelector('.home-overview')).backgroundColor`);
  await capture('overview-dark',1440,930);
  await toggleTheme();
  for(const width of [1024,760,480]){
    await capture('overview-'+width,width,860);
    await check('No horizontal overflow at '+width,`[...document.querySelectorAll('.home-screen,.home-content,.overview-grid,.overview-grid .has-card-template')].every(n=>n.scrollWidth<=n.clientWidth+2)`);
  }
  await resize(1440,1180);
  // Off-screen template sessions suspend while the window is narrow. Wait for
  // all three visible controls to be reactivated before simulating a click.
  await until(client,`['lamp','ac','shade'].every(id=>document.querySelector('[data-device-id="'+id+'"] .card-control-choice:enabled'))`,15);
  await client.evaluate(`document.querySelector('[data-device-id="ac"] button[aria-label="升高目标温度"]').click()`);
  await until(client,`calls.some(c=>c.command==='home_card_control')`);
  await check('Temperature adjustment sends exactly one verified binding',`(()=>{const w=calls.filter(c=>c.command==='home_card_control');return w.length===1&&w[0].args.did==='ac'&&w[0].args.change.controlId==='temp'&&w[0].args.change.value===25})()`);
  await check('The native dashboard template was requested',`calls.some(c=>c.command==='home_card_presentations'&&c.args.overview===true)`);
  await client.evaluate(`document.querySelectorAll('[data-device-id="lamp"] .card-control-choice')[1].click()`);
  await until(client,`calls.some(c=>c.command==='home_card_control'&&c.args.change.controlId==='color')`,15);
  await check('Natural white sends an actual Kelvin tick',`calls.find(c=>c.command==='home_card_control'&&c.args.change.controlId==='color').args.change.value===4600`);
  await client.evaluate(`document.querySelectorAll('[data-device-id="shade"] .card-control-choice')[1].click()`);
  await until(client,`calls.some(c=>c.command==='home_card_control'&&c.args.change.controlId==='motor')`,15);
  await check('Curtain pause uses the value provided by this model',`calls.find(c=>c.command==='home_card_control'&&c.args.change.controlId==='motor').args.change.value===2`);
  await check('Brightness value previews locally before release',`(()=>{const el=document.querySelector('.brightness-slider');el.value='62';el.dispatchEvent(new Event('input',{bubbles:true}));return el.closest('.card-control').querySelector('.card-control-value').innerText.includes('62')})()`);
  await client.evaluate(`document.querySelector('.brightness-slider').dispatchEvent(new Event('change',{bubbles:true}))`);
  await until(client,`calls.some(c=>c.command==='home_card_control'&&c.args.change.controlId==='brightness')`,15);
  await check('Brightness only writes on commit',`calls.filter(c=>c.command==='home_card_control'&&c.args.change.controlId==='brightness'&&c.args.change.value===62).length===1`);
  await check('The switch updates immediately and stays under the pointer for a second press',`(()=>{
    const grid=document.querySelector('.overview-grid'),fan=grid.querySelector('[data-device-id="fan"]'),b=fan.querySelector('button.device-shortcut');
    window.movedDevices=[];
    const observer=new MutationObserver(rows=>{for(const row of rows)for(const node of row.addedNodes)if(node.dataset?.deviceId)movedDevices.push(node.dataset.deviceId)});
    observer.observe(grid,{childList:true});
    const before=b.getBoundingClientRect();
    b.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerId:1,pointerType:'mouse'}));b.click();
    const after=b.getBoundingClientRect();
    return b.getAttribute('aria-pressed')==='false'&&after.top===before.top&&after.left===before.left;
  })()`);
  await until(client,`calls.some(c=>c.command==='desktop_widget_control')`);
  await until(client,`!!document.querySelector('[data-device-id="fan"][data-group="idle"]')`,15);
  await check('Fan turns off only once and moves to standby',`calls.filter(c=>c.command==='desktop_widget_control').length===1&&!!document.querySelector('[data-device-id="fan"][data-group="idle"]')`);
  await check('Only the operated card changes position in the DOM',`movedDevices.length>0&&movedDevices.every(id=>id==='fan')`);
  await client.evaluate(`document.querySelector('.scene-task-open').click()`);
  await until(client,`calls.some(c=>c.command==='run_home_scene')`);
  await check('Only the selected scene ran',`calls.filter(c=>c.command==='run_home_scene').length===1&&calls.find(c=>c.command==='run_home_scene').args.sceneId==='s0'`);
  await client.evaluate(`document.querySelector('.overview-add').click()`);
  await until(client,`!!document.querySelector('dialog[open] .scene-picker-choice')`,15);
  await check('Add opens the existing scene picker with available scenes',`document.querySelector('dialog[open]').innerText.includes('阅读')`);
  await client.evaluate(`document.querySelector('dialog[open]').close()`);
  await until(client,`!document.querySelector('dialog[open]')`,10);
  await client.evaluate(`document.querySelector('.room-tab[data-room-id="7"]').click()`);
  await until(client,`!!document.querySelector('.home-devices-empty')`,15);
  await capture('empty-room',1280,720);
  await client.evaluate(`document.querySelector('.room-tab[data-room-id="1"]').click()`);
  await until(client,`document.querySelector('.overview-heading h1')?.textContent==='客厅'`);
  await check('Room filters do not leak other devices',`document.querySelectorAll('.overview-grid .device-card').length===5&&!document.querySelector('[data-device-id="desk"]')`);
  await check('The room header separates the device count and the running count',`document.querySelector('.overview-summary').textContent.includes('共 5 台')&&document.querySelector('.overview-summary').textContent.includes('3 台设备在运行')`);
  await client.evaluate(`document.querySelector('[data-device-id="lamp"]').dispatchEvent(new MouseEvent("contextmenu",{bubbles:true,cancelable:true,clientX:330,clientY:300}))`);
  await until(client,`!!document.querySelector('.device-context-menu')`,15);
  await check('Automatic layout offers a switch to the editable grid instead of changing hidden sizes',`document.querySelector('.device-context-menu').innerText.includes('自由排列')&&!document.querySelector('.device-context-menu [data-card-size-choice]')`);
  await client.evaluate(`[...document.querySelectorAll('.device-context-menu button')].find(b=>b.textContent.includes('自由排列')).click()`);
  await until(client,`!!document.querySelector('.home-screen:not(.home-overview) .device-grid')`);
  await check('Classic layout retains access to the overview',`!!document.querySelector('.overview-layout')`);
  await client.evaluate(`document.querySelector('.overview-layout').click()`);
  await until(client,`!!document.querySelector('.home-overview .overview-settings')`,15);
  await client.evaluate(`document.querySelector('.overview-settings').click()`);
  await until(client,`!!document.querySelector('.settings-page')`,25);
  await check('The settings button opens real application settings',`document.querySelector('.settings-page').innerText.length>0`);
  await until(client,`!!document.querySelector('.settings-page .settings-row')`,20);
  await capture('settings-light',1280,840);
  await check('Settings align with the warm workspace and the same sidebar',`(()=>{
    const bg=s=>getComputedStyle(document.querySelector(s)).backgroundColor;
    return bg('.desktop-titlebar')===bg('.settings-scroll')&&bg('.settings-sidebar')==='rgb(235, 232, 225)'&&
      document.querySelector('.settings-sidebar').offsetWidth===232;
  })()`);
  await client.evaluate(`document.querySelector('#settings-nav-display').click()`);
  await until(client,`!!document.querySelector('[data-focus-key="theme-dark"]')`,15);
  await client.evaluate(`document.querySelector('[data-focus-key="theme-dark"]').click()`);
  await check('Appearance selection takes effect in settings without remounting',`document.documentElement.dataset.theme==='dark'&&document.querySelector('[data-focus-key="theme-dark"]').checked`);
  await capture('settings-dark',1280,840);
  await resize(480,760);
  await check('Appearance fits in the narrow window',`document.querySelector('.settings-scroll').scrollWidth<=document.querySelector('.settings-scroll').clientWidth+1`);
  await client.evaluate(`document.querySelector('.settings-back').click()`);
  await until(client,`!!document.querySelector('.home-overview')`,20);
  await check('Return to the room preserves the same theme',`document.documentElement.dataset.theme==='dark'&&getComputedStyle(document.querySelector('.home-overview')).backgroundColor==='rgb(29, 29, 27)'`);
  await resize(1280,840);
  await client.call('Page.navigate',{url:'http://127.0.0.1:1421/?shade-slider'});
  await until(client,`!!document.querySelector('.home-overview .overview-settings')`,50);
  await check('Explicit dark overrides the light OS on restart',`document.documentElement.dataset.theme==='dark'&&document.documentElement.dataset.appearance==='dark'`);
  await until(client,`!!document.querySelector('[data-device-id="shade"].has-card-template .card-control-slider-heading')`,30);
  await check('The curtain-only open button is circular with the icon inside',`(()=>{
    const button=document.querySelector('[data-device-id="shade"] [data-shortcut-kind="curtain"]');
    const box=button.getBoundingClientRect(),icon=button.querySelector('svg').getBoundingClientRect();
    return box.width>=32&&box.width===box.height&&icon.height>0&&icon.left>=box.left&&icon.right<=box.right&&icon.top>=box.top&&icon.bottom<=box.bottom;
  })()`);
  await capture('shade-slider',1280,760);
  await client.evaluate(`document.querySelector('.overview-settings').click()`);
  await until(client,`!!document.querySelector('#settings-nav-display')`,25);
  await client.evaluate(`document.querySelector('#settings-nav-display').click()`);
  await until(client,`!!document.querySelector('[data-focus-key="theme-system"]')`,15);
  await client.evaluate(`document.querySelector('[data-focus-key="theme-system"]').click()`);
  await check('Follow system restores light without overriding Windows',`document.documentElement.dataset.theme==='light'`);
  await client.call('Emulation.setEmulatedMedia',{features:[{name:'prefers-color-scheme',value:'dark'}]});
  await until(client,`document.documentElement.dataset.theme==='dark'`,15);
  await check('The frame and settings follow an OS change together',`getComputedStyle(document.querySelector('.desktop-titlebar')).backgroundColor===getComputedStyle(document.querySelector('.settings-scroll')).backgroundColor`);
  await check('No application exceptions',`!errors.length`);
} catch(error) {
  await capture('overview-failure',1440,1180).catch(()=>{});
  console.error(await client.evaluate(`JSON.stringify({errors:window.errors,calls:window.calls?.map(c=>c.command).slice(-22),text:document.querySelector('.home-screen')?.innerText.slice(0,550)})`).catch(()=>null));
  throw error;
} finally {
  await writeFile(output,JSON.stringify({checks},null,2));client.close();
}
