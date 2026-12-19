// Isolated browser and mocked IPC only. Never use this runner on the signed-in app.
import{pages,connect,until,delay}from'./perf/cdp.mjs';
import{writeFile,mkdir,readFile}from'node:fs/promises';
const client=await connect((await pages(Number(process.env.SETTINGS_CDP??9444)))[0]),checks=[],errors=[];
const output=process.argv[2]??'.tools/assistant-concise';await mkdir(output,{recursive:true});
const check=async(name,expression)=>{const passed=!!await client.evaluate(expression);checks.push({name,passed});if(!passed)throw Error(name);};
const click=key=>client.evaluate(`(()=>{const node=document.querySelector('[data-focus-key="${key}"]');node.focus();node.click();})()`);
const field=async(key,value)=>client.evaluate(`(()=>{const input=document.querySelector('[data-focus-key="${key}"]');input.focus();input.value=${JSON.stringify(value)};input.dispatchEvent(new Event('input',{bubbles:true}));})()`);
const viewport=async(width,height=960)=>{await client.call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});await delay(80);};
const image=async name=>{await client.evaluate('document.fonts.ready');await delay(100);const shot=await client.call('Page.captureScreenshot',{format:'png'});await writeFile(`${output}/${name}.png`,Buffer.from(shot.data,'base64'));};
const ready=()=>until(client,"!!window.settingsFixture&&!!document.querySelector('.settings-desktop-screen')");
const overflow="document.querySelector('.settings-scroll').scrollWidth<=document.querySelector('.settings-scroll').clientWidth+1&&[...document.querySelectorAll('.settings-desktop-editor,.settings-desktop-form,.settings-mcp-fields')].every(n=>n.scrollWidth<=n.clientWidth+1)";
try{
 await client.call('Page.enable');await client.call('Runtime.enable');
 await client.call('Emulation.setFocusEmulationEnabled',{enabled:true});
 await client.call('Page.addScriptToEvaluateOnNewDocument',{source:"window.settingsPageErrors=[];addEventListener('error',e=>settingsPageErrors.push(e.message));addEventListener('unhandledrejection',e=>settingsPageErrors.push(String(e.reason)));"});
 await client.call('Page.navigate',{url:'http://127.0.0.1:1421/scripts/settings-style-fixture.html'});
 await until(client,"document.querySelector('.settings-assistant .settings-mcp-status')?.textContent==='已连接'");await viewport(1360,1080);
 await client.evaluate(`(async()=>{
  const {inlineSwitch}=await import('/src/ui-kit/controls/inline-switch.ts');
  const caption=document.createElement('span');caption.textContent='保温';
  const build=(checked,blocked)=>inlineSwitch({label:'保温',checked,blocked,change(){}},{content:caption}).root;
  const row=build(true,false);
  row.id='settings-row-switch-test';
  row.style.cssText='position:fixed;top:8px;left:8px;z-index:10000;display:flex;align-items:center;justify-content:space-between;width:240px;height:42px;--ui-switch-accent:#112233;--ui-switch-accent-hover:#234567;--ui-switch-track:#445566;--ui-switch-track-hover:#56789a';
  document.body.append(row);
 })()`);
 const rowTrackColor=color=>`getComputedStyle(document.querySelector('#settings-row-switch-test .ui-switch-track')).backgroundColor==='${color}'`;
 await client.call('Input.dispatchMouseEvent',{type:'mouseMoved',x:28,y:29});
 await until(client,rowTrackColor('rgb(35, 69, 103)'),12);
 await check('hovering the row text uses the checked hover color',rowTrackColor('rgb(35, 69, 103)'));
 await client.call('Input.dispatchMouseEvent',{type:'mouseMoved',x:226,y:29});
 await check('hovering the checked track uses the same color',rowTrackColor('rgb(35, 69, 103)'));
 await client.evaluate("document.querySelector('#settings-row-switch-test').disabled=true");
 await until(client,rowTrackColor('rgb(17, 34, 51)'),12);
 await check('a disabled row keeps its checked color on hover',rowTrackColor('rgb(17, 34, 51)'));
 await client.evaluate("const switchRow=document.querySelector('#settings-row-switch-test');switchRow.disabled=false;switchRow.setAttribute('aria-checked','false')");
 await until(client,rowTrackColor('rgb(86, 120, 154)'),12);
 await check('an unchecked row uses the off hover color',rowTrackColor('rgb(86, 120, 154)'));
 await client.evaluate("document.querySelector('#settings-row-switch-test').remove()");
 await client.call('Input.dispatchMouseEvent',{type:'mouseMoved',x:0,y:0});
 await client.evaluate("settingsFixture.select('application')");
 await check('silent launch is only configurable while startup is enabled',
  'document.querySelector("[data-focus-key=app-silent-autostart]").disabled');
 await click('app-autostart');
 await until(client,'!settingsFixture.controller.pending&&document.querySelector("[data-focus-key=app-silent-autostart]:enabled")');
 await click('app-silent-autostart');
 await until(client,'!settingsFixture.controller.pending&&settingsFixture.calls.some(c=>c.command==="change_desktop_option"&&c.args.option==="silentAutostart"&&c.args.enabled)');
 await client.evaluate('settingsFixture.controller.load(true)');
 await check('silent launch preference survives a settings reload',
  'document.querySelector("[data-focus-key=app-silent-autostart]").getAttribute("aria-checked")==="true"');
 const routeToast=message=>`document.querySelectorAll('.camera-media-toast').length===1&&document.querySelector('body>.camera-media-toast[role=status] span')?.textContent===${JSON.stringify(message)}&&!document.querySelector('.settings-network [role=status]')`;
 const noToast="!document.querySelector('.camera-media-toast')";
 await client.evaluate("settingsFixture.failNextRoute();settingsFixture.select('network')");
 await until(client,"!!document.querySelector('.settings-network .settings-select:enabled')");
 await check('network read failures use the global toast',routeToast('无法读取网络设置，请重新选择连接方式'));
 await client.evaluate("settingsFixture.select('application')");
 await check('leaving network settings clears its toast',noToast);
 await client.evaluate("settingsFixture.select('network')");
 await until(client,"document.querySelector('.settings-network .settings-select:enabled')?.value==='system'");
 const selectRoute=async label=>{
  await click('network-mode');
  await client.evaluate(`[...document.querySelectorAll('[role=option]')].find(e=>e.textContent.includes(${JSON.stringify(label)})).click()`);
  await until(client,"!!document.querySelector('.settings-network .settings-select:enabled')");
 };
 await check('system mode has no save button or empty action row',"!document.querySelector('[data-focus-key=network-save]')&&document.querySelectorAll('.settings-network .settings-row').length===1");
 await image('network-system');
 await selectRoute('直接连接');
 await check('direct mode commits immediately with no custom fields',"settingsFixture.calls.filter(c=>c.command==='save_network_settings').at(-1)?.args.settings.mode==='direct'&&!document.querySelector('.network-editor')");
 await client.evaluate('settingsFixture.failNextRoute()');
 await selectRoute('跟随系统');
 await check('failed automatic switch restores previous selection and toasts once',"document.querySelector('.settings-network .settings-select').value==='direct'&&"+routeToast('网络设置保存失败，请重试'));
 await selectRoute('跟随系统');
 await check('system mode commits immediately',"settingsFixture.calls.filter(c=>c.command==='save_network_settings').at(-1)?.args.settings.mode==='system'");
 await check('automatic switches are silent on success',noToast);
 await selectRoute('自定义代理');
 await check('custom mode waits for a valid address before saving',"settingsFixture.calls.filter(c=>c.command==='save_network_settings').length===3");
 const proxyLayout=`(()=>{const box=k=>document.querySelector('[data-focus-key=network-'+k+']').getBoundingClientRect();
  const a=box('address'),s=box('save'),u=box('username'),p=box('password');
  return s.left>a.right&&Math.abs(s.top-a.top)<1&&u.top>a.bottom&&p.top>a.bottom&&Math.abs(p.right-s.right)<1&&document.querySelectorAll('[data-focus-key=network-save]').length===1;
 })()`;
 await check('address and save share the first row above two credentials',proxyLayout+"&&document.querySelector('.network-credentials').children[0].offsetTop===document.querySelector('.network-password').offsetTop");
 await image('network-custom');
 await viewport(480,620);
 await client.evaluate("document.documentElement.dataset.theme='dark'");
 await check('network fields fit at the narrow desktop size',proxyLayout+'&&'+overflow);
 await image('network-narrow-dark');
 await client.evaluate("document.documentElement.dataset.theme='light'");
 await viewport(1360,1080);
 const height=await client.evaluate("document.querySelector('.settings-network').offsetHeight");
 await click('network-save');
 await check('blank address toasts without shifting the card and focuses the field',routeToast('请输入有效的 HTTP 或 HTTPS 代理地址和端口')+`&&document.querySelector('.settings-network').offsetHeight===${height}&&document.activeElement.dataset.focusKey==='network-address'`);
 await image('network-validation');
 await field('network-address','http://not:allowed@127.0.0.1:3210');
 await check('editing clears the previous validation toast',noToast);
 await click('network-save');
 await check('embedded proxy credentials are rejected before IPC',"settingsFixture.calls.filter(c=>c.command==='save_network_settings').length===3&&"+routeToast('请输入有效的 HTTP 或 HTTPS 代理地址和端口'));
 await field('network-address','https://127.0.0.1:9443');
 await field('network-password','mock-pass');
 await click('network-save');
 await check('missing proxy username uses a toast',routeToast('请输入有效的代理用户名'));
 await field('network-username','mock-user');
 await field('network-password','密'.repeat(350));
 await click('network-save');
 await check('oversized password uses a toast',routeToast('代理密码过长'));
 await field('network-password','mock-pass');
 await click('network-visibility');
 await check('password visibility is opt in',"document.querySelector('[data-focus-key=network-password]').type==='text'");
 await click('network-visibility');
 await client.evaluate('settingsFixture.render()');
 await check('rerender preserves only the current form and no generic credential draft',"document.querySelector('[data-focus-key=network-password]').value==='mock-pass'&&!JSON.stringify(settingsFixture.view).includes('mock-pass')");
 await client.evaluate("settingsFixture.failNextRoute('proxyCredentials')");
 await click('network-save');
 await until(client,"!!document.querySelector('[data-focus-key=network-save]:enabled')");
 await check('failed credential storage toasts without exposing credentials',routeToast('无法保存代理凭据，请检查系统凭据管理器'));
 const saveRoute=async()=>{
  await click('network-save');
  await until(client,"!!document.querySelector('[data-focus-key=network-save]:enabled')");
  await check('custom save shows only the global success toast',routeToast('已保存'));
 };
 await saveRoute();
 await check('custom proxy is stored and password cleared after saving', "settingsFixture.calls.some(c=>c.command==='save_network_settings'&&c.args.settings.address==='https://127.0.0.1:9443'&&c.args.settings.hasInput)&&!document.querySelector('[data-focus-key=network-password]').value&&!JSON.stringify(settingsFixture.calls).includes('mock-pass')");
 await client.evaluate("settingsFixture.select('application')");
 await client.evaluate("settingsFixture.select('network')");
 await until(client,"document.querySelector('.settings-network .settings-select:enabled')?.value==='custom'");
 await check('reopening the form does not expose saved passwords',"document.querySelector('[data-focus-key=network-username]').value==='mock-user'&&document.querySelector('[data-focus-key=network-password]').placeholder==='已保存密码'&&!document.querySelector('[data-focus-key=network-password]').value");
 await saveRoute();
 await check('unchanged proxy keeps existing credential',"settingsFixture.calls.filter(c=>c.command==='save_network_settings').at(-1).args.settings.keepPassword");
 await field('network-address','http://127.0.0.1:7890');
 await field('network-username','');
 await saveRoute();
 await check('new address allows anonymous use and cannot inherit stored credentials',"settingsFixture.calls.filter(c=>c.command==='save_network_settings').at(-1).args.settings.keepPassword===false");
 await client.evaluate("settingsFixture.select('mcp')");
 await until(client,"document.querySelector('.settings-assistant .settings-mcp-status')?.textContent==='已连接'");
 await check('MCP has three groups and actual selected household count',"document.querySelectorAll('.settings-mcp-layout>.settings-group,.settings-mcp-layout>.settings-mcp-families').length===3&&document.querySelector('.settings-mcp-family-heading').textContent.includes('已选择 2 / 3')");
 await check('shared devices are not an MCP household',"[...document.querySelectorAll('.settings-mcp-family')].length===3&&!document.querySelector('.settings-mcp-families').textContent.includes('@shared')");
 await check('address and port share one row; actions are in the footer',"document.querySelector('.settings-mcp-fields').children.length===2&&document.querySelector('.settings-mcp-connection').lastElementChild.classList.contains('settings-mcp-connection-actions')");
 await check('household checkbox is last, and metadata remains real',"[...document.querySelectorAll('.settings-mcp-family')].every(n=>n.lastElementChild.matches('input[type=checkbox]')&&n.querySelector('small').textContent.includes('ID: mock-'))");
 await check('right-panel symbols all use existing Mi Home assets',"[...document.querySelectorAll('.settings-scroll .icon')].every(n=>['mijia-original','mijia-original-capture','shared-rounded-check'].includes(n.dataset.iconSource))");
 await check('MCP service and connection address have no leading icons',"!document.querySelector('.settings-mcp-service .icon,.settings-mcp-address-value .icon')&&document.querySelector('.settings-mcp-service .settings-row-label').textContent==='MCP 服务'&&document.querySelector('.settings-mcp-address-value').firstElementChild.matches('.settings-mcp-url')");
 await check('assistant brand uses the original full-color Mi Home logo',"(()=>{const n=document.querySelector('.settings-assistant-brand .icon');return n?.dataset.iconName==='desktop:app'&&n.dataset.iconSource==='mijia-original'&&n.querySelector(':scope>image')?.getAttribute('href').includes('00112941692bdbaf')&&!n.querySelector('mask');})()");
 await client.evaluate(`(async()=>{await import('/src/camera-player.css');const {CameraBrowser}=await import('/src/camera-browser.ts'),browser=new CameraBrowser(()=>{}),host=document.createElement('div');host.id='calendar-style-audit';host.style.cssText='position:fixed;top:80px;left:100px;width:260px;z-index:1100';document.body.append(host);host.append(browser.root);browser.root.hidden=false;browser.update([{start:Date.now()/1000,duration:10,event:false,channel:0}]);browser.root.querySelector('.camera-all-clips').click();})()`);
 for(const theme of ['light','dark']){
  await client.evaluate(`document.documentElement.dataset.theme='${theme}'`);
  await client.call('Input.dispatchMouseEvent',{type:'mouseMoved',x:0,y:0});
  await until(client,"getComputedStyle(document.querySelector('#calendar-style-audit .camera-album-calendar')).backgroundColor==='rgba(0, 0, 0, 0)'",10);
  await check(`${theme} album calendar has a clear circular target and a smaller original icon`,"(()=>{const b=document.querySelector('#calendar-style-audit .camera-album-calendar'),s=getComputedStyle(b),r=b.getBoundingClientRect(),i=b.querySelector('.icon');return s.backgroundColor==='rgba(0, 0, 0, 0)'&&s.borderRadius==='50%'&&r.width===32&&r.height===32&&i.getBoundingClientRect().width===18&&b.getAttribute('aria-label')==='选择回看日期';})()");
  const position=await client.evaluate("(()=>{const r=document.querySelector('#calendar-style-audit .camera-album-calendar').getBoundingClientRect();return {x:r.x+16,y:r.y+16};})()");
  await client.call('Input.dispatchMouseEvent',{type:'mouseMoved',...position});
  await until(client,"(()=>{const b=document.querySelector('#calendar-style-audit .camera-album-calendar');return b.matches(':hover')&&getComputedStyle(b).backgroundColor!=='rgba(0, 0, 0, 0)';})()",10);
  await check(`${theme} album calendar shows its background only on hover`,"(()=>{const b=document.querySelector('#calendar-style-audit .camera-album-calendar');return b.matches(':hover')&&getComputedStyle(b).backgroundColor!=='rgba(0, 0, 0, 0)';})()");
 }
 await client.call('Input.dispatchMouseEvent',{type:'mouseMoved',x:0,y:0});
 await client.evaluate("document.querySelector('#calendar-style-audit .camera-album-calendar').focus()");
 await client.call('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13,nativeVirtualKeyCode:13,text:'\r',unmodifiedText:'\r'});
 await client.call('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});
 await until(client,"!!document.querySelector('#calendar-style-audit .camera-calendar[role=dialog]')",10);
 await check('keyboard activation opens the recording date picker',"!!document.querySelector('#calendar-style-audit .camera-calendar[role=dialog]')");
 await client.evaluate("document.querySelector('#calendar-style-audit').remove();delete document.documentElement.dataset.theme");
 await until(client,"getComputedStyle(document.querySelector('[data-focus-key=mcp-copy-local]')).backgroundColor==='rgb(16, 121, 95)'",10);
 await client.evaluate(`(async()=>{const {button,element}=await import('/src/ui/dom.ts');const dialog=element('section','account-dialog',element('div','account-heading',element('h2','','小米账号')),element('p','','模拟账号'),button('退出登录','button button-primary',()=>{},'logout'));dialog.id='account-style-audit';dialog.style.cssText='position:fixed;inset:80px auto auto 40px;z-index:1000';document.body.append(dialog);})()`);
 await check('account dialog is narrower with a larger logout label and icon',"(()=>{const n=document.querySelector('#account-style-audit'),b=n.querySelector('.button'),i=b.querySelector('.icon');return parseFloat(getComputedStyle(n).width)===320&&parseFloat(getComputedStyle(b).fontSize)===15&&i.getBoundingClientRect().width===20&&i.getBoundingClientRect().height===20;})()");
 await client.evaluate("document.querySelector('#account-style-audit').remove()");
 await check('primary MCP action uses the design accent',"getComputedStyle(document.querySelector('[data-focus-key=mcp-copy-local]')).backgroundColor==='rgb(16, 121, 95)'");
 await client.evaluate(`(()=>{window.textFocusAudit=[];const host=document.createElement('section');host.id='text-focus-audit';document.body.append(host);for(const scope of ['plain','settings']){const wrapper=document.createElement('section'),container=document.createElement('div');wrapper.className=scope==='settings'?'settings-page':'';container.className=scope==='settings'?'settings-content':'';wrapper.append(container);host.append(wrapper);for(const type of ['default','text','number','search','password','email','url','tel','textarea']){const input=document.createElement(type==='textarea'?'textarea':'input');if(type!=='textarea'&&type!=='default')input.type=type;input.style.border='1px solid rgb(210, 215, 223)';container.append(input);const before=getComputedStyle(input).borderColor;input.focus();const style=getComputedStyle(input);textFocusAudit.push({scope,type,focused:document.activeElement===input,focusVisible:input.matches(':focus-visible'),noRing:style.outlineStyle==='none'&&style.boxShadow==='none',borderUnchanged:style.borderColor===before,tabIndex:input.tabIndex});}const entry=document.createElement('input'),button=document.createElement('button'),check=document.createElement('input'),range=document.createElement('input');button.textContent='Keyboard focus';check.type='checkbox';range.type='range';button.dataset.auditScope=scope;container.append(entry,button,check,range);}host.querySelector('input').focus();})()`);
 for(const scope of ['plain','settings'])await check(`${scope} text, number, search and multiline inputs keep normal borders without focus rings`,`textFocusAudit.filter(r=>r.scope==='${scope}').every(r=>r.focused&&r.focusVisible&&r.noRing&&r.borderUnchanged&&r.tabIndex===0)`);
 for(const scope of ['plain','settings']){
  await client.evaluate(`document.querySelector('[data-audit-scope=${scope}]').previousElementSibling.focus()`);
  for(const [index,type]of['button','checkbox','range'].entries()){await client.call('Input.dispatchKeyEvent',{type:'keyDown',key:'Tab',code:'Tab',windowsVirtualKeyCode:9});await client.call('Input.dispatchKeyEvent',{type:'keyUp',key:'Tab',code:'Tab',windowsVirtualKeyCode:9});await check(`${scope} ${type} retains its keyboard focus ring`,`(()=>{let target=document.querySelector('[data-audit-scope=${scope}]');for(let i=0;i<${index};i++)target=target.nextElementSibling;return document.activeElement===target&&target.matches(':focus-visible')&&parseFloat(getComputedStyle(target).outlineWidth)>0;})()`);}
 }
 await client.evaluate("document.querySelector('#text-focus-audit').remove();document.querySelector('[data-focus-key=mcp-local-port]').focus()");await check('MCP port has no focus outline',"document.activeElement.dataset.focusKey==='mcp-local-port'&&getComputedStyle(document.activeElement).outlineStyle==='none'");
 await check('authorized state has no auxiliary captions, expiry or action footer',"!document.querySelector('[data-focus-key=assistant-authorize]')&&!document.querySelector('.settings-assistant-expiry,.settings-assistant-actions,.settings-assistant .settings-row-description')&&!document.querySelector('[data-focus-key=assistant-refresh],[data-focus-key=assistant-revoke]')&&settingsFixture.qrCount===0");
 await check('household icons and explanatory footer are removed',"!document.querySelector('.settings-mcp-family .settings-panel-symbol,.settings-mcp-families>.settings-assistant-caption')&&!document.querySelector('.settings-assistant').textContent.includes('强制隔离尚未验证')");
 await image('mcp-light');
 await client.evaluate("document.querySelector('[data-focus-key=mcp-family-mock-three]').click()");await until(client,"document.querySelector('.settings-mcp-family-heading').textContent.includes('已选择 3 / 3')");
 await check('household selection preserves account-scoped save semantics',"settingsFixture.controller.data.settings.mcp.excludedHomes.length===0&&settingsFixture.calls.some(c=>c.command==='change_application_settings')");
 await client.evaluate("(()=>{const n=document.querySelector('[data-focus-key=mcp-local-port]');n.value='9876';n.dispatchEvent(new Event('change',{bubbles:true}));})()");await until(client,"document.querySelector('.settings-mcp-url').textContent.includes(':9876/')&&settingsFixture.controller.pending===0");await click('mcp-copy-local');await delay(100);
 await check('copy config follows the actual edited port',"settingsFixture.clipboard.includes(':9876/mcp')");
 await click('mcp-enabled');await until(client,"settingsFixture.controller.pending===0");await check('service toggle remains an immediate settings save',"settingsFixture.controller.data.settings.mcp.enabled===false&&document.querySelector('[data-focus-key=mcp-enabled]').getAttribute('aria-checked')==='false'");await click('mcp-enabled');await until(client,"settingsFixture.controller.pending===0");await click('mcp-key-reset');await delay(80);await check('key reset still uses the existing limited entry',"settingsFixture.calls.some(c=>c.command==='mcp_rotate_key')");
 for(const state of ['reconnecting','connectionFailed','disabled','assistantRegionUnsupported']){
  await client.evaluate(`settingsFixture.setAuth('${state}')`);await check(`${state} does not introduce a verification QR`,"!document.querySelector('[data-focus-key=assistant-authorize]')&&!document.querySelector('.settings-assistant-qr')");
 }
 await client.evaluate("settingsFixture.setAuth('connectionFailed')");await check('retry remains available on network failure',"document.querySelector('[data-focus-key=assistant-retry]').textContent==='重试连接'&&!document.querySelector('[data-focus-key=assistant-retry]').disabled");await click('assistant-retry');await until(client,"document.querySelector('.settings-assistant .settings-mcp-status')?.textContent==='已连接'");
 await client.evaluate("settingsFixture.setAuth('authorizationRequired')");await check('verification is offered only when required',"!!document.querySelector('[data-focus-key=assistant-authorize]')");await click('assistant-authorize');await until(client,"!!document.querySelector('.settings-assistant-qr')");await client.evaluate("[...document.querySelectorAll('.settings-assistant button')].find(n=>n.textContent==='取消扫码').click()");await delay(80);
 await check('explicit verification can be cancelled',"!document.querySelector('.settings-assistant-qr')&&settingsFixture.calls.some(c=>c.command==='cancel_assistant_authorization')");
 await client.evaluate("settingsFixture.setAuth('authorized');settingsFixture.select('desktop')");await ready();await viewport(1360);
 await client.evaluate("settingsFixture.displays.displays[0].primary=false;settingsFixture.displays.displays[1].primary=true;settingsFixture.displays.displays.push({...structuredClone(settingsFixture.displays.displays[0]),id:'three',name:'显示器 3',primary:false});delete settingsFixture.view.panels.desktop.selectedDesktopDisplayId;settingsFixture.render()");await ready();
 await check('native primary flag orders primary first and retains original display numbers',"(()=>{const nodes=[...document.querySelectorAll('.settings-desktop-display')];return nodes.map(n=>n.dataset.focusKey).join(',')==='desktop-display-two,desktop-display-one,desktop-display-three'&&nodes.map(n=>n.querySelector('.settings-desktop-display-number').textContent).join(',')==='2,1,3'&&settingsFixture.view.panels.desktop.selectedDesktopDisplayId==='two'&&settingsFixture.displays.displays.map(d=>d.id).join(',')==='one,two,three';})()");
 await click('desktop-display-one');await client.evaluate('settingsFixture.render()');await ready();await check('primary-first ordering preserves an explicitly selected secondary display',"settingsFixture.view.panels.desktop.selectedDesktopDisplayId==='one'&&document.querySelector('[data-focus-key=desktop-display-one]').getAttribute('aria-pressed')==='true'");
 await client.evaluate("settingsFixture.displays.displays.pop();settingsFixture.displays.displays[0].primary=true;settingsFixture.displays.displays[1].primary=false;delete settingsFixture.view.panels.desktop.selectedDesktopDisplayId;settingsFixture.render()");await ready();
 await check('display selectors show only one editor without changing enabled screens',"document.querySelectorAll('.settings-desktop-display').length===2&&document.querySelectorAll('.settings-desktop-screen').length===1&&settingsFixture.displays.displays[0].enabled&&!settingsFixture.displays.displays[1].enabled");
 await check('preview follows screen aspect ratio and current grid',"document.querySelector('.settings-desktop-preview-grid').children.length===24&&Math.abs(document.querySelector('.settings-desktop-preview').getBoundingClientRect().width/document.querySelector('.settings-desktop-preview').getBoundingClientRect().height-2560/1440)<.02");
 await check('four independent inset inputs have visible logical-pixel units',"document.querySelectorAll('.settings-desktop-padding input').length===4&&document.querySelectorAll('.settings-desktop-unit').length===4");
 await client.evaluate("window.measureNodes=[...document.querySelectorAll('.settings-desktop-measure')];window.measureIPC=settingsFixture.calls.length");
 for(const [edge,value]of[['top','1'],['right','320'],['bottom','180'],['left','80']])await field(`desktop-padding-one-${edge}`,value);
 await check('four nonzero draft values immediately update dimensions without saves or node replacement',"[...document.querySelectorAll('.settings-desktop-measure')].every((n,i)=>n===measureNodes[i]&&!n.hidden&&n.querySelector('.settings-desktop-measure-label').textContent===({top:'1 px',right:'320 px',bottom:'180 px',left:'80 px'})[n.dataset.edge])&&settingsFixture.calls.length===measureIPC");
 await check('dimension lines match logical-pixel insets and retain endpoint ticks',"(()=>{const p=document.querySelector('.settings-desktop-preview').getBoundingClientRect();return [...document.querySelectorAll('.settings-desktop-measure')].every(n=>{const edge=n.dataset.edge,line=n.querySelector('.settings-desktop-measure-line'),r=line.getBoundingClientRect(),vertical=['top','bottom'].includes(edge),actual=vertical?r.height:r.width,expected=({top:1,right:320,bottom:180,left:80})[edge]/((vertical?1440:2560)/1.25)*(vertical?p.height:p.width);return Math.abs(actual-expected)<1&&getComputedStyle(line,'::before').content!=='none'&&getComputedStyle(line,'::after').content!=='none';});})()");
 await check('tiny padding labels have reserved space outside the grid',"(()=>{const d=document.querySelector('.settings-desktop-diagram').getBoundingClientRect(),g=document.querySelector('.settings-desktop-preview-grid').getBoundingClientRect();return [...document.querySelectorAll('.settings-desktop-measure-label')].every(n=>{const r=n.getBoundingClientRect();return r.left>=d.left&&r.right<=d.right&&r.top>=d.top&&r.bottom<=d.bottom&&(r.right<=g.left||r.left>=g.right||r.bottom<=g.top||r.top>=g.bottom);});})()");
 await image('desktop-measurements');
 for(const edge of ['top','right','bottom','left']){await field(`desktop-padding-one-${edge}`,'0');await check(`zero ${edge} padding hides only its dimension`,`document.querySelector('.settings-desktop-measure[data-edge=${edge}]').hidden`);}
 for(const [edge,value]of[['top','16'],['right','24'],['bottom','80'],['left','24']])await field(`desktop-padding-one-${edge}`,value);
 await field('desktop-padding-one-top','16');await check('desktop inset input has no focus outline',"getComputedStyle(document.activeElement).outlineStyle==='none'&&getComputedStyle(document.activeElement).boxShadow==='none'");
 await check('preview has exactly two semantic colors without a frame, stripe or cell stroke',"(()=>{const p=document.querySelector('.settings-desktop-preview'),w=document.querySelector('.settings-desktop-preview-work'),cells=[...document.querySelectorAll('.settings-desktop-preview-grid>.settings-desktop-cell')];return getComputedStyle(p).backgroundColor==='rgb(243, 241, 236)'&&getComputedStyle(p).borderWidth==='0px'&&getComputedStyle(w).backgroundColor==='rgba(0, 0, 0, 0)'&&cells.every(c=>getComputedStyle(c).backgroundColor==='rgb(255, 255, 255)'&&getComputedStyle(c).borderWidth==='0px'&&getComputedStyle(c).boxShadow==='none');})()");
 await check('desktop explanatory text is removed and grid selection stays visible',"!document.querySelector('.settings-desktop-note')&&!document.querySelector('.settings-desktop-screen').textContent.includes('在系统工作区内额外预留')&&document.querySelector('.settings-desktop-preset[aria-pressed=true] .icon')&&getComputedStyle(document.querySelector('.settings-desktop-display[aria-pressed=true]')).borderColor==='rgb(16, 121, 95)'");
 await image('desktop-light');
 await field('desktop-padding-one-bottom','160');
 await check('editing insets updates preview without writing settings',"document.querySelector('.settings-desktop-preview').getAttribute('aria-label').includes('下 160')&&settingsFixture.displays.displays[0].padding.bottom===80");
 await client.evaluate("window.previewCalls=settingsFixture.calls.length;window.previewStart=document.querySelector('.settings-desktop-preview-grid').getBoundingClientRect().toJSON()");for(const [edge,value]of[['top','40'],['right','100'],['bottom','180'],['left','80']])await field(`desktop-padding-one-${edge}`,value);
 await check('all four insets shrink the white grid immediately without a save',"(()=>{const r=document.querySelector('.settings-desktop-preview-grid').getBoundingClientRect();return r.x>previewStart.x&&r.y>previewStart.y&&r.width<previewStart.width&&r.height<previewStart.height&&settingsFixture.calls.length===previewCalls&&settingsFixture.displays.displays[0].padding.bottom===80;})()");for(const [edge,value]of[['top','16'],['right','24'],['bottom','160'],['left','24']])await field(`desktop-padding-one-${edge}`,value);
 await click('desktop-display-two');await check('switching display only selects it; unavailable grid is disabled',"settingsFixture.view.panels.desktop.selectedDesktopDisplayId==='two'&&!settingsFixture.displays.displays[1].enabled&&document.querySelector('[data-focus-key=desktop-grid-two-8x6]').disabled");
 await check('portrait preview retains its screen ratio without an oversized panel',"(()=>{const r=document.querySelector('.settings-desktop-preview').getBoundingClientRect();return r.height<=299&&Math.abs(r.width/r.height-1080/1920)<.02;})()");
 await field('desktop-padding-two-left','42');await check('portrait measurement retains logical units',"document.querySelector('.settings-desktop-measure[data-edge=left] .settings-desktop-measure-label').textContent==='42 px'");await image('desktop-portrait-measurements');await click('desktop-display-one');await check('per-screen drafts survive display selection',"document.querySelector('[data-focus-key=desktop-padding-one-bottom]').value==='160'");
 await click('desktop-grid-one-8x6');await until(client,"document.querySelector('[data-focus-key=desktop-grid-one-8x6]').getAttribute('aria-pressed')==='true'&&!document.querySelector('[data-focus-key=desktop-apply-one]').disabled");
 await check('grid saves immediately without applying unrelated inset drafts',"settingsFixture.displays.displays[0].preset==='8x6'&&settingsFixture.displays.displays[0].padding.bottom===80&&document.querySelector('[data-focus-key=desktop-padding-one-bottom]').value==='160'&&document.querySelector('.settings-desktop-preview-grid').children.length===48");
 await click('desktop-apply-one');await until(client,"settingsFixture.displays.displays[0].padding.bottom===160&&!document.querySelector('[data-focus-key=desktop-apply-one]').disabled");
 await check('apply saves all four insets atomically for only the selected screen',"JSON.stringify(settingsFixture.displays.displays[0].padding)===JSON.stringify({top:16,right:24,bottom:160,left:24})&&settingsFixture.displays.displays[1].padding.left===0");
 await client.evaluate("settingsFixture.failNextSave()");await field('desktop-padding-one-bottom','1600');await click('desktop-apply-one');await until(client,"!!document.querySelector('.settings-desktop-screen [role=alert]')");
 await check('failed save retains the draft and previous saved values',"document.querySelector('[data-focus-key=desktop-padding-one-bottom]').value==='1600'&&settingsFixture.displays.displays[0].padding.bottom===160&&document.querySelector('.settings-desktop-screen [role=alert]').textContent.includes('留白过大')");
 await click('desktop-reset-one');await until(client,"document.querySelector('[data-focus-key=desktop-padding-one-bottom]').value==='0'");await check('reset clears insets without disabling screen or affecting another draft',"settingsFixture.displays.displays[0].enabled&&Object.values(settingsFixture.displays.displays[0].padding).every(v=>v===0)&&settingsFixture.view.panels.desktop.desktopPaddingDrafts.get('two').left===42");
 await check('reset hides every dimension',"[...document.querySelectorAll('.settings-desktop-measure')].every(n=>n.hidden)");
 await field('desktop-padding-one-top','-1');await client.evaluate('window.callsBefore=settingsFixture.calls.length');await click('desktop-apply-one');await delay(100);await check('invalid input is rejected before IPC',"settingsFixture.calls.length===callsBefore&&!document.querySelector('[data-focus-key=desktop-padding-one-top]').validity.valid");
 await check('invalid draft keeps the saved preview instead of a negative dimension',"document.querySelector('.settings-desktop-measure[data-edge=top]').hidden&&document.querySelector('.settings-desktop-preview-work').style.top==='0%'");
 await field('desktop-padding-one-top','');await click('desktop-display-two');await click('desktop-display-one');await check('empty invalid draft stays empty across screen selection',"document.querySelector('[data-focus-key=desktop-padding-one-top]').value===''");
 await field('desktop-padding-one-top','18');await client.evaluate("settingsFixture.select('display');settingsFixture.select('desktop')");await ready();await check('category switches preserve selection and per-screen drafts',"settingsFixture.view.panels.desktop.selectedDesktopDisplayId==='one'&&document.querySelector('[data-focus-key=desktop-padding-one-top]').value==='18'");
 await client.evaluate("document.querySelector('[data-focus-key=desktop-padding-one-top]').focus();settingsFixture.render()");await ready();await check('asynchronous settings redraw restores the focused input',"document.activeElement.dataset.focusKey==='desktop-padding-one-top'");
 await client.evaluate("document.querySelector('[data-focus-key=desktop-reset-one]').focus();document.querySelector('[data-focus-key=desktop-reset-one]').click()");await until(client,"!document.querySelector('[data-focus-key=desktop-reset-one]').disabled");await check('saving keeps keyboard focus on the action',"document.activeElement.dataset.focusKey==='desktop-reset-one'");
 await client.evaluate("settingsFixture.render()");await ready();await check('reset values do not revive a draft after another settings redraw',"document.querySelector('[data-focus-key=desktop-padding-one-top]').value==='0'&&!settingsFixture.view.panels.desktop.desktopPaddingDrafts.has('one')");
 await click('desktop-display-two');await click('desktop-enabled-two');await until(client,"settingsFixture.displays.displays[1].enabled&&!document.querySelector('[data-focus-key=desktop-enabled-two]').disabled");await check('screen switch saves immediately and keeps draft',"document.querySelector('[data-focus-key=desktop-padding-two-left]').value==='42'");
 await client.evaluate("settingsFixture.loggedOut()");await ready();await check('desktop settings remain usable without Mi Home login',"!document.querySelector('#settings-nav-desktop').disabled&&!!document.querySelector('.settings-desktop-screen')");
 await client.evaluate("settingsFixture.select('mcp')");await check('logged-out MCP shows login state and disables authorization and households',"!document.querySelector('[data-focus-key=assistant-authorize]')&&document.querySelector('.settings-assistant').textContent.includes('请先登录米家')&&[...document.querySelectorAll('.settings-mcp-family input')].every(n=>n.disabled)");await client.evaluate("settingsFixture.select('desktop')");await ready();
 await client.evaluate("settingsFixture.displays.displays.splice(1);settingsFixture.render()");await ready();await check('removed selected display falls back to the first available display',"settingsFixture.view.panels.desktop.selectedDesktopDisplayId==='one'&&document.querySelectorAll('.settings-desktop-display').length===1");
 await client.evaluate("settingsFixture.loggedOut(false)");await ready();
 for(const scale of [1,1.25,1.5,2]){
  await client.call('Emulation.setDeviceMetricsOverride',{width:720,height:960,deviceScaleFactor:scale,mobile:false});await field('desktop-padding-one-bottom','160');
  await check(`padding dimensions remain logical pixels at scale ${scale}`,"document.querySelector('.settings-desktop-measure[data-edge=bottom] .settings-desktop-measure-label').textContent==='160 px'&&Math.abs(parseFloat(document.querySelector('.settings-desktop-preview-work').style.bottom)-160/(1440/1.25)*100)<.001");
 }
 await viewport(900,350);await client.evaluate("document.querySelector('[data-focus-key=desktop-reset-one]').focus({preventScroll:true});document.querySelector('.settings-scroll').scrollTop=120;document.querySelector('.settings-sidebar').scrollTop=36;window.savedSettingsScroll={content:document.querySelector('.settings-scroll').scrollTop,sidebar:document.querySelector('.settings-sidebar').scrollTop};settingsFixture.render()");await ready();
 await check('asynchronous redraw preserves content and sidebar scroll positions',"savedSettingsScroll.content>0&&savedSettingsScroll.sidebar>0&&document.querySelector('.settings-scroll').scrollTop===savedSettingsScroll.content&&document.querySelector('.settings-sidebar').scrollTop===savedSettingsScroll.sidebar");
 await check('both overflowing settings panes hide their native scrollbars',`['.settings-scroll','.settings-sidebar'].every(selector=>{
  const pane=document.querySelector(selector);
  return pane.scrollHeight>pane.clientHeight&&getComputedStyle(pane).scrollbarWidth==='none'
    &&getComputedStyle(pane,'::-webkit-scrollbar').display==='none';
 })`);
 await client.call('Input.dispatchMouseEvent',{type:'mouseWheel',x:640,y:160,deltaX:0,deltaY:160});
 await until(client,"document.querySelector('.settings-scroll').scrollTop>savedSettingsScroll.content");
 await check('the settings content still scrolls by mouse wheel',"document.querySelector('.settings-scroll').scrollTop>savedSettingsScroll.content");
 for(const category of ['desktop','mcp'])for(const theme of ['light','dark'])for(const width of [1360,900,720,520,400]){
  await client.evaluate(`document.documentElement.dataset.theme='${theme}';settingsFixture.select('${category}')`);if(category==='desktop')await ready();else await until(client,"!!document.querySelector('.settings-mcp-layout')");await viewport(width);
  await check(`${category} ${theme} ${width}px has no horizontal content overflow`,overflow);
  await check(`${category} ${theme} ${width}px uses the responsive sidebar width`, `Math.round(document.querySelector('.settings-sidebar').getBoundingClientRect().width)===${width<720?56:width<=850?176:width<1220?204:232}`);
  if(width===1360&&theme==='dark')await image(`${category}-dark`);
  if(width===520&&theme==='light')await image(`${category}-narrow`);
  if(category==='desktop')await check(`${theme} ${width}px dimensions remain inside the preview gutter`,"(()=>{const d=document.querySelector('.settings-desktop-diagram').getBoundingClientRect();return [...document.querySelectorAll('.settings-desktop-measure:not([hidden]) .settings-desktop-measure-label')].every(n=>{const r=n.getBoundingClientRect();return r.left>=d.left-1&&r.right<=d.right+1&&r.top>=d.top-1&&r.bottom<=d.bottom+1;});})()");
 }
 await click('settings-nav-application');
 await viewport(720,420);
 await check('the settings sidebar shows its labels at exactly 720px',`[...document.querySelectorAll('.settings-sidebar button > span')].every(label=>getComputedStyle(label).display!=='none')`);
 await viewport(719,420);
 await check('just below 720px the sidebar has centered icons and accessible names',`(()=>{
  const sidebar=document.querySelector('.settings-sidebar');
  const controls=[...sidebar.querySelectorAll('button')];
  return sidebar.getBoundingClientRect().width===56&&controls.length>1&&controls.every(control=>{
   const button=control.getBoundingClientRect(),icon=control.querySelector('.icon').getBoundingClientRect();
   return control.getAttribute('aria-label')&&getComputedStyle(control.querySelector('span')).display==='none'
    &&icon.width>0&&Math.abs((button.left+button.right-icon.left-icon.right)/2)<1;
  });
 })()`);
 await check('resizing retains the selected settings tab and its focus',"document.activeElement.id==='settings-nav-application'&&document.activeElement.getAttribute('aria-selected')==='true'");
 await client.call('Input.dispatchKeyEvent',{type:'keyDown',key:'ArrowDown',code:'ArrowDown',windowsVirtualKeyCode:40});
 await client.call('Input.dispatchKeyEvent',{type:'keyUp',key:'ArrowDown',code:'ArrowDown',windowsVirtualKeyCode:40});
 await check('the compact sidebar supports keyboard navigation',"document.activeElement.id==='settings-nav-display'&&document.activeElement.tabIndex===0");
 await client.call('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13,nativeVirtualKeyCode:13,text:'\r',unmodifiedText:'\r'});
 await client.call('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});
 await check('keyboard activation selects the compact tab and its panel',"document.querySelector('#settings-nav-display').getAttribute('aria-selected')==='true'&&document.querySelector('#settings-panel-display').getAttribute('aria-labelledby')==='settings-nav-display'");
 await check('all automated actions use mocked commands without device writes',"settingsFixture.calls.every(c=>!['set_property','home_card_control','desktop_widget_control','run_action','miot_ask_assistant'].includes(c.command))");
 await client.evaluate("settingsFixture.displays.supported=false;settingsFixture.select('desktop')");await until(client,"document.querySelector('.settings-empty')?.textContent.includes('暂不支持')");await check('unsupported desktop retains its empty state',"document.querySelector('.settings-empty').textContent.includes('暂不支持')");
 await client.evaluate("settingsFixture.displays.supported=true;settingsFixture.displays.displays=[];settingsFixture.render()");await until(client,"document.querySelector('.settings-empty')?.textContent.includes('未检测到')");await check('no displays retains its empty state',"document.querySelector('.settings-empty').textContent.includes('未检测到')");
 await client.evaluate("settingsFixture.select('about');const controller=settingsFixture.controller;controller.acceptUpdate({...controller.data.update,revision:2,state:'available',latestVersion:'1.0.1',notes:'模拟更新内容',supported:true,canDownload:true});");
 await check('about uses the official GitHub mark and a text-only update check',`(()=>{
  const check=document.querySelector('[data-focus-key=app-update-check]');
  const mark=document.querySelector('.settings-about-links [data-icon-source=github-octicons]');
  return check?.textContent==='检查更新'&&!check.querySelector('.icon')
    &&mark?.closest('button')?.textContent==='GitHub'
    &&mark.querySelector('image')?.getAttribute('href').includes('github-mark');
 })()`);
 await check('about keeps a collapsed update disclosure and the release history link',`(()=>{
  const card=document.querySelector('.settings-about-card');
  const disclosure=card.querySelector('[data-focus-key=app-update-notes]');
  const notes=document.getElementById(disclosure.getAttribute('aria-controls'));
  return disclosure.textContent==='版本 1.0.1 更新内容'&&disclosure.getAttribute('aria-expanded')==='false'&&notes.hidden
    &&!card.textContent.includes('开源许可')&&!!card.querySelector('[data-focus-key=app-update-history]');
 })()`);
 const updateRowAligned=`(()=>{
  const row=document.querySelector('.settings-about-update-row');
  const title=row.querySelector('[data-focus-key=app-update-notes]').getBoundingClientRect();
  const action=row.querySelector('.settings-update-primary').getBoundingClientRect();
  return title.right<=action.left&&Math.abs((title.top+title.bottom-action.top-action.bottom)/2)<1
    &&Math.abs(row.getBoundingClientRect().right-action.right)<1&&${overflow};
 })()`;
 await viewport(1360);
 await check('available update is right-aligned beside its title',updateRowAligned);
 await click('app-update-notes');await client.evaluate('settingsFixture.render()');
 await check('opening and redrawing the release notes keeps them open without starting an update',`(()=>{
  const disclosure=document.querySelector('[data-focus-key=app-update-notes]');
  const notes=document.getElementById(disclosure.getAttribute('aria-controls'));
  return disclosure.getAttribute('aria-expanded')==='true'&&!notes.hidden&&notes.textContent==='模拟更新内容'
    &&notes.getBoundingClientRect().top>=disclosure.getBoundingClientRect().bottom
    &&!settingsFixture.calls.some(call=>call.command==='start_app_update');
 })()`);
 await check('opening the release notes keeps the update action on the title row',updateRowAligned);
 await click('app-update-notes');
 const {minWidth,minHeight}=JSON.parse(await readFile(new URL('../src-tauri/tauri.conf.json',import.meta.url),'utf8')).app.windows[0];
 const alignedRows=`(() => {
  const rows=[...document.querySelectorAll('.settings-content .settings-row')];
  return rows.length>=4&&rows.every(row=>{
   const label=row.querySelector('.settings-row-label');
   const action=row.querySelector(':scope > :is(.settings-toggle,.settings-action,.settings-select,.settings-appearance)');
   if(!label||!action)return false;
   if(action.matches('.settings-appearance')){
    const radios=[...action.querySelectorAll('input[type=radio]')];
    if(radios.length!==3||radios.filter(radio=>radio.checked).length!==1||action.scrollWidth>action.clientWidth)return false;
   }
   const text=label.getBoundingClientRect(),control=action.getBoundingClientRect();
   const range=document.createRange();range.selectNodeContents(label);
   return Math.abs((text.top+text.bottom-control.top-control.bottom)/2)<1
    &&text.right<=control.left&&range.getClientRects().length===1;
  });
 })()`;
 for(const [width,height,scale,theme] of [[minWidth,minHeight,1,'light'],[465,720,1.5,'light'],[minWidth,720,2,'dark']]){
  await client.call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:scale,mobile:false});
  await client.evaluate(`document.documentElement.dataset.theme='${theme}';document.fonts.ready`);
  for(const category of ['application','display']){
   await client.evaluate(`settingsFixture.select('${category}')`);
   await check(`${category} labels and controls stay on the same centerline at ${width}px/${scale}x`,alignedRows);
   await check(`${category} fits ${width}px/${scale}x`,overflow);
   if(width===465)await image(`${category}-minimum-width`);
  }
  await client.evaluate("settingsFixture.select('about')");
  await check(`the update action remains beside its title at ${width}px/${scale}x`,updateRowAligned);
  await check(`the About header stays together at ${width}px/${scale}x`,`(() => {
   const center=node=>{const {top,height}=node.getBoundingClientRect();return top+height/2;};
   const brand=document.querySelector('.settings-about-brand'),logo=brand.querySelector('.settings-about-logo');
   const identity=brand.querySelector('.settings-about-identity'),update=document.querySelector('[data-focus-key=app-update-check]');
   const name=identity.querySelector('.settings-about-name');
   const range=document.createRange();range.selectNodeContents(name);
   return Math.abs(center(logo)-center(identity))<1&&Math.abs(center(brand)-center(update))<1
    &&logo.getBoundingClientRect().right<identity.getBoundingClientRect().left&&range.getClientRects().length===1;
  })()`);
  await check(`the About links share a row and the auto-update label stays with its switch at ${width}px/${scale}x`,`(() => {
   const links=[...document.querySelectorAll('.settings-about-link')].map(node=>node.getBoundingClientRect());
   const label=document.querySelector('.settings-about-auto-check .settings-row-label').getBoundingClientRect();
   const toggle=document.querySelector('[data-focus-key=app-update-auto]').getBoundingClientRect();
   return links.length===3&&links.every(link=>Math.abs(link.top-links[0].top)<1)
    &&Math.abs((label.top+label.bottom-toggle.top-toggle.bottom)/2)<1&&label.right<toggle.left&&${overflow};
  })()`);
  await check(`the About Star banner fits ${width}px/${scale}x`,`(()=>{
   const banner=document.querySelector('.settings-about-promotion');
   const {left,right}=banner.getBoundingClientRect();
   return !!banner.querySelector('[data-focus-key=app-project-star-dismiss][aria-label]')&&
    banner===banner.parentElement.lastElementChild&&[...banner.querySelectorAll('button')].every(button=>{
     const box=button.getBoundingClientRect();return box.left>=left&&box.right<=right;
    })&&${overflow};
  })()`);
  if(width===465)await image('about-minimum-width');
 }
 await click('app-update-download');
 await until(client,"document.querySelector('.settings-update-progress')?.value===1048576");
 await check('the explicit update keeps progress below its disabled action',`(()=>{
  const action=document.querySelector('[data-focus-key=app-update-download]');
  const progress=document.querySelector('.settings-update-progress');
  return action.disabled&&action.textContent==='更新中…'&&progress.max===2097152
    &&progress.getBoundingClientRect().top>=action.getBoundingClientRect().bottom
    &&settingsFixture.calls.filter(call=>call.command==='start_app_update').length===1;
 })()`);
 await check('downloading preserves the update row alignment',updateRowAligned);
 await client.evaluate("settingsFixture.controller.acceptUpdate({...settingsFixture.controller.data.update,revision:4,state:'available',notes:null});");
 await check('an update with no notes still offers the right-aligned action',`(()=>{
  const row=document.querySelector('.settings-about-update-row');
  const action=row.querySelector('[data-focus-key=app-update-download]');
  return row.childElementCount===1&&action.textContent==='立即更新'&&!action.disabled
    &&Math.abs(row.getBoundingClientRect().right-action.getBoundingClientRect().right)<1;
 })()`);
 await viewport(1000,650);
 await client.evaluate("document.documentElement.dataset.theme='light';settingsFixture.controller.acceptUpdate({...settingsFixture.controller.data.update,revision:5,state:'idle',latestVersion:null,notes:null,canDownload:false});document.activeElement.blur()");
 await image('about-star');
 await click('app-project-star');
 await check('the About Star action opens only the existing GitHub project target',
  "settingsFixture.calls.some(c=>c.command==='open_app_project'&&c.args.page==='github')");
 await click('app-project-star-dismiss');
 await check('dismissing the Star banner removes it and restores focus to the project link',
  "!document.querySelector('.settings-about-promotion')&&document.activeElement.textContent==='GitHub'");
 await client.evaluate("settingsFixture.select('application');settingsFixture.select('about')");
 await check('the same version stays dismissed after returning to About',"!document.querySelector('.settings-about-promotion')");
 await client.evaluate("settingsFixture.controller.acceptUpdate({...settingsFixture.controller.data.update,revision:6,state:'available',latestVersion:'1.0.2'})");
 await check('finding an update does not restore the dismissed Star banner',"!document.querySelector('.settings-about-promotion')");
 await client.evaluate('window.beforeAboutReload=true');
 await client.call('Page.reload');
 await until(client,'!!window.settingsFixture&&!window.beforeAboutReload');
 await client.evaluate("settingsFixture.select('about')");
 await check('the same version stays dismissed after the application page reloads',"!document.querySelector('.settings-about-promotion')");
 await client.evaluate("settingsFixture.controller.acceptUpdate({...settingsFixture.controller.data.update,revision:2,currentVersion:'1.0.1'})");
 await check('an installed version change shows the Star banner again',"!!document.querySelector('.settings-about-promotion')");
 await check('no browser exceptions or unhandled promises',"settingsPageErrors.length===0");
 console.log(JSON.stringify({passed:checks.filter(c=>c.passed).length,total:checks.length,output,mockOnly:true}));
}catch(error){errors.push(String(error));throw error;}finally{await writeFile(`${output}/results.json`,JSON.stringify({checks,errors,mockOnly:true,realDeviceWrites:0,nativeWindowsAcceptance:false},null,2));client.close();}
