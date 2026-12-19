// Offline fixture running the real App with mocked plugin IPC.
import assert from 'node:assert/strict';
import {connect, pages, until, delay} from './perf/cdp.mjs';

const port=Number(process.argv[2]??9444);
const targets=await pages(port);
const target=process.env.MIJIA_FIXTURE_TARGET?targets.find(t=>t.id===process.env.MIJIA_FIXTURE_TARGET):targets[0];
assert(target,'Fixture browser page is unavailable');
const client=await connect(target);
const assess=expression=>client.evaluate(expression);
const wait=expression=>until(client,expression,45);
const focusKey=key=>'[data-focus-key="'+key+'"]';
const on=key=>'document.querySelector('+JSON.stringify(focusKey(key))+')';
const click=async key=>{
 await wait('!!'+on(key));
 await assess('(()=>{const button='+on(key)+';button.focus();button.click();})()');
};
const detailStage='.app-shell > .device-stage';
const detailPoint=async inside=>{
 const {x,y,hitsBackdrop}=await assess(`(() => {
  const stage=document.querySelector(${JSON.stringify(detailStage)});
  const overlay=stage.getBoundingClientRect(),page=stage.firstElementChild.getBoundingClientRect();
  const x=(${inside}?page.left+page.right:overlay.left+page.left)/2;
  const y=(page.top+page.bottom)/2;
  const target=document.elementFromPoint(x,y);
  return {x,y,hitsBackdrop:target===stage};
 })()`);
 assert.equal(hitsBackdrop,!inside);
 return {x,y};
};
const detailGesture=async(inside,releaseInside=inside)=>{
 const start=await detailPoint(inside),end=await detailPoint(releaseInside);
 await client.call('Input.dispatchMouseEvent',{type:'mousePressed',...start,button:'left',buttons:1,clickCount:1});
 if(inside!==releaseInside)await client.call('Input.dispatchMouseEvent',{type:'mouseMoved',...end,button:'left',buttons:1});
 await client.call('Input.dispatchMouseEvent',{type:'mouseReleased',...end,button:'left',buttons:0,clickCount:1});
};
const detailViewports=[[480,480,1.25],[599,850,1.25],[600,850,1.25],[719,850,1.25],[1120,850,1.5]];
const resize=([width,height,deviceScaleFactor])=>client.call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor,mobile:false});
const checkDetailLayout=async(width,label)=>{
 const geometry=await assess(`(() => {
  const stage=document.querySelector(${JSON.stringify(detailStage)}),page=stage.firstElementChild;
  const outer=stage.getBoundingClientRect(),inner=page.getBoundingClientRect(),scroll=page.querySelector('.device-page-scroll');
  const titlebar=document.querySelector('.desktop-titlebar').getBoundingClientRect();
  const css=getComputedStyle(page),near=(a,b)=>Math.abs(a-b)<1;
  return {
   frame:near(outer.width,innerWidth)&&near(outer.top,titlebar.bottom)&&near(outer.bottom,innerHeight),
   compact:near(inner.width,outer.width)&&near(inner.height,outer.height)&&parseFloat(css.borderRadius)===0,
   wide:near(inner.width,inner.height*.75)&&near(inner.left+inner.right,outer.left+outer.right)
    &&near(inner.top+inner.bottom,outer.top+outer.bottom)&&inner.width<outer.width&&inner.height<outer.height&&parseFloat(css.borderRadius)>0,
   scroll:scroll.clientHeight>0&&scroll.scrollWidth<=scroll.clientWidth+1,
  };
 })()`);
 assert.deepEqual(geometry,{frame:true,compact:width<600,wide:width>=600,scroll:true},`${label} at ${width}px`);
 checks++;
};
const checkDetailWidths=async label=>{
 for(const viewport of detailViewports){
  await resize(viewport);
  await checkDetailLayout(viewport[0],label);
 }
};
const selected=key=>wait(on(key)+'?.getAttribute("aria-pressed")==="true"');
const tabOrder='[...document.querySelectorAll(".room-tab")].map(tab=>tab.dataset.roomId)';
const tabPoint=(key,fraction=.5)=>assess(`(() => {
 const rect=${on('room-tab-'+key)}.getBoundingClientRect();
 return {x:rect.left+rect.width*${fraction},y:rect.top+rect.height/2};
})()`);
const tabPointer=(type,point)=>client.call('Input.dispatchMouseEvent',{type,...point,button:'left',
 buttons:type==='mouseReleased'?0:1,clickCount:type==='mouseMoved'?0:1});
const tabKey=(key,modifiers=0)=>client.call('Input.dispatchKeyEvent',{type:'keyDown',key,code:key,modifiers,
 windowsVirtualKeyCode:{Escape:27,ArrowLeft:37,ArrowRight:39}[key]});
const dpiText=label=>wait(on('peripheral-control-dpi')+'?.getAttribute("aria-valuetext")==='+JSON.stringify(label));
const productImage=(selector,model)=>'(()=>{const image=document.querySelector('+JSON.stringify(selector+' .peripheral-product-image')+');return image?.complete&&image.naturalWidth>0&&image.currentSrc.includes('+JSON.stringify(model)+');})()';
const pluginCalls=type=>'(globalThis.settingsFixture?.calls??[]).filter(c=>c.command==="plugins_action"&&c.args.action.type==='+JSON.stringify(type)+')';
const batteryLabel=label=>`document.querySelector('.peripheral-summary .peripheral-battery')?.getAttribute('aria-label')===${JSON.stringify('电量 '+label)}`;
const batteryFill=`getComputedStyle(document.querySelector('.peripheral-summary .peripheral-battery-icon')).backgroundImage`;
const cardStatus=(key,label)=>`document.querySelector('[data-device-id="${key}"] .device-room')?.textContent===${JSON.stringify(label)}`;
const cardBattery=(key,label)=>cardStatus(key,'已连接 | '+label);
const cardName=(key,name)=>`document.querySelector('[data-device-id="${key}"] h3')?.textContent===${JSON.stringify(name)}
 && ${on('peripheral-card-'+key)}?.getAttribute('aria-label')===${JSON.stringify(name+'，查看设备')}`;
const summaryLayout=`(() => {
 const row=document.querySelector('.peripheral-summary');
 const status=row.querySelector('.peripheral-link-status'),battery=row.querySelector('.peripheral-battery');
 const glyph=battery.querySelector('.peripheral-battery-icon'),text=battery.querySelector('span');
 const box=el=>el.getBoundingClientRect(),middle=el=>box(el).top+box(el).height/2;
 const rightInset=parseFloat(getComputedStyle(row).paddingInlineEnd)*box(row).width/row.offsetWidth;
 return {
  statusOnly:row.children.length===2&&box(status).right<box(battery).left,
  centered:Math.abs(middle(status)-middle(battery))<1,
  rightAligned:Math.abs(box(row).right-box(battery).right-rightInset)<1,
  smallerThanText:Math.abs(parseFloat(getComputedStyle(glyph).height)-.75*parseFloat(getComputedStyle(text).fontSize))<.1,
 };
})()`;
const peripheralHeaderGeometry=`(() => {
 const page=document.querySelector('.peripheral-stage > .device-page');
 const bounds=node=>{
  const {x,y,width,height}=node.getBoundingClientRect();
  return [x,y,width,height].map(value=>Math.round(value*100)/100);
 };
 const header=page.querySelector('.device-page-header');
 return [page,header,header.querySelector('button'),header.querySelector('h2')].map(bounds);
})()`;
const centeredDetailHeader=`(() => {
 const header=document.querySelector('.peripheral-detail-header');
 const title=header.querySelector('.device-page-title');
 const center=(element)=>{const rect=element.getBoundingClientRect();return rect.left+rect.width/2;};
 return header.querySelectorAll('button').length===1
  && header.querySelector('button')===${on('peripheral-back')}
  && Math.abs(center(title)-center(header))<1;
})()`;
const sectionSpacing=titles=>`(() => {
 const headings=[...document.querySelectorAll('.declared-peripheral-detail .device-section-title')];
 const titles=${JSON.stringify(titles)};
 return headings.length===titles.length&&headings.every((heading,index)=>{
  const rect=heading.getBoundingClientRect();
  const scale=rect.height/parseFloat(getComputedStyle(heading).lineHeight);
  const before=(rect.top-heading.previousElementSibling.getBoundingClientRect().bottom)/scale;
  const after=(heading.nextElementSibling.getBoundingClientRect().top-rect.bottom)/scale;
  return heading.textContent===titles[index]&&Math.abs(before-20)<1&&Math.abs(after-14)<1;
 });
})()`;
const sleepAlignment=key=>`(() => {
 const toggle=${on(key)},row=toggle.parentElement,card=row.parentElement;
 const slider=card.querySelector('input'),label=row.firstElementChild;
 const box=el=>el.getBoundingClientRect(),styles=getComputedStyle(card);
 const scale=box(card).width/card.offsetWidth,inset=parseFloat(styles.getPropertyValue('--device-control-inset'))*scale;
 const close=(left,right)=>Math.abs(left-right)<1;
 return {
  left:close(box(label).left,box(card).left+inset)&&close(box(label).left,box(row).left),
  right:close(box(toggle).right,box(card).right-inset)&&close(box(toggle).right,box(row).right),
  centered:close(box(label).top+box(label).height/2,box(toggle).top+box(toggle).height/2),
  range:box(slider).left<box(label).left&&close(box(slider).height/scale,44),
  fill:getComputedStyle(slider).getPropertyValue('--slider-fill-color').trim(),
 };
})()`;
const switchTrack=(key,mode)=>`getComputedStyle(${on(key)}).backgroundColor===${JSON.stringify(mode)}`;
const checkSleepRow=async(key,checked,sliderKey,fill,controlId,changedValue,originalValue)=>{
 const track=on(sliderKey);
 for(const [width,height] of [[360,480],[1120,850]]){
  await client.call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
  for(const theme of ['light','dark']){
   await assess("document.documentElement.dataset.theme="+JSON.stringify(theme));
   await wait(switchTrack(key,checked?'rgb(85, 142, 255)':theme==='dark'?'rgb(58, 65, 70)':'rgb(229, 229, 229)'));
   assert.deepEqual(await assess(sleepAlignment(key)),{left:true,right:true,centered:true,range:true,fill},key+' misaligned at '+width+' '+theme);
   checks+=2;
  }
 }
 await assess('document.documentElement.dataset.theme="light"');
 await click(key);
 await wait(on(key)+'?.getAttribute("aria-checked")==='+JSON.stringify(String(!checked)));
 await wait(switchTrack(key,!checked?'rgb(85, 142, 255)':'rgb(229, 229, 229)'));
 assert.equal(await assess(track+'.disabled'),true);
 await wait(`settingsFixture.mockValues[${JSON.stringify(controlId)}]===${JSON.stringify(changedValue)}`);
 await click(key);
 await wait(on(key)+'?.getAttribute("aria-checked")==='+JSON.stringify(String(checked)));
 await wait(track+'?.disabled===false');
 await wait(`settingsFixture.mockValues[${JSON.stringify(controlId)}]===${JSON.stringify(originalValue)}`);
 checks+=4;
};
const scrollsPastHero=`(() => {
 const page=document.querySelector('.declared-peripheral-detail');
 const header=page.querySelector('.peripheral-detail-header');
 const body=page.querySelector('.device-page-scroll');
 const hero=body.querySelector('.peripheral-product-hero');
 const headerTop=header.getBoundingClientRect().top;
 const initialHeroTop=hero.getBoundingClientRect().top;
 body.scrollTop=body.scrollHeight;
 const scrolled=hero.getBoundingClientRect().bottom<=body.getBoundingClientRect().top+1
  && Math.abs(header.getBoundingClientRect().top-headerTop)<1;
 body.scrollTop=0;
 return scrolled && Math.abs(hero.getBoundingClientRect().top-initialHeroTop)<1;
})()`;
const fixture=(process.env.MIJIA_FIXTURE_ORIGIN??'http://127.0.0.1:1421')+'/scripts/settings-style-fixture.html?pluginApp';
const openSignedOut=async(options='')=>{
 const url=fixture+'&loggedOut&preinstalled'+options;
 await client.call('Page.navigate',{url});
 await wait('location.href==='+JSON.stringify(url)+'&&!!document.querySelector(".login-screen .login-action")');
};
const checkLoginOnly=async()=>{
 assert.deepEqual(await assess('[...document.querySelectorAll(".login-screen :is(button,a,[role=button],[role=switch])")].map(el=>el.textContent)'),['获取登录二维码']);
};
const openLocalDevices=async()=>{
 await assess('settingsFixture.openNativeSettings()');
 await click('settings-nav-plugins');
 await click('mchose.hub-settings');
 await click('mchose.hub-room');
};
let checks=0;

try{
 await client.call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
 await client.call('Page.navigate',{url:fixture});
 await wait('document.querySelector(".room-tabs")?.textContent.includes("客厅")');
 assert.equal(await assess('!!'+on('room-tab-@devices')),false);
 await assess('settingsFixture.openNativeSettings()');
 await click('settings-nav-plugins');
 await wait(on('plugins-tab-discover')+'?.textContent==="商店1"');
 await click('plugins-find');
 await wait('!!'+on('plugins-catalog-mchose.hub'));
 await wait('document.querySelector(".plugin-catalog-row .plugin-brand-icon")?.naturalWidth===256');
 checks++;
 assert.equal(await assess('!!document.querySelector(".plugin-catalog-description")&&!!document.querySelector(".plugin-category")'),true);
 await click('catalog-mchose.hub-source');
 await wait(pluginCalls('openProject')+'.some(c=>c.args.action.repo==="example/demo"&&!c.args.action.tag)');
 await click('catalog-mchose.hub-release');
 await wait(pluginCalls('openProject')+'.some(c=>c.args.action.tag==="v0.1.0")');
 await click('plugins-file');
 await wait(pluginCalls('previewFile')+'.length===1');
 await click('plugins-cancel-install');
 await assess('(()=>{const search='+on('plugins-search')+';search.focus();search.value="https://github.com/example/demo";search.dispatchEvent(new Event("input"));})()');
 assert.equal(await assess(pluginCalls('previewLink')+'.length'),0);
 await click('plugins-repository-preview');
 await wait(pluginCalls('previewLink')+'.some(c=>c.args.action.link==="https://github.com/example/demo")');
 await click('plugins-cancel-install');
 await assess('(()=>{const search='+on('plugins-search')+';search.value="";search.dispatchEvent(new Event("input"));})()');
 checks+=7;
 for(const theme of ['light','dark']){
  await assess("document.documentElement.dataset.theme="+JSON.stringify(theme));
  await client.call('Emulation.setDeviceMetricsOverride',{width:480,height:640,deviceScaleFactor:1,mobile:false});
  assert(await assess('(()=>{const n=document.querySelector(".settings-scroll");return n.scrollWidth<=n.clientWidth+1;})()'),theme+' plugin discovery overflows');
  checks++;
 }
 await click('plugins-catalog-mchose.hub');
 await click('plugins-confirm-install');
 await wait(on('mchose.hub-enable')+'?.getAttribute("aria-checked")==="false"');
 assert.equal(await assess(pluginCalls('enable')+'.length'),0);
 assert.equal(await assess(pluginCalls('scan')+'.length'),0);
 assert.equal(await assess(pluginCalls('read')+'.length'),0);
 await click('mchose.hub-enable');
 assert.equal(await assess('!!'+on('plugins-confirm')),false);
 await wait(on('mchose.hub-enable')+'?.getAttribute("aria-checked")==="true"');
 assert.equal(await assess(pluginCalls('enable')+'.filter(c=>c.args.action.id==="mchose.hub"&&c.args.action.enabled===true).length'),1);
 checks+=3;
 assert.equal(await assess('!!'+on('mchose.hub-room')),false);
 await assess('document.querySelector(".plugin-installed-row .plugin-title").click()');
 assert.equal(await assess('!!'+on('plugins-detail-back')),false);
 await click('mchose.hub-uninstall');
 await click('plugins-cancel');
 await wait('document.activeElement?.dataset.focusKey==="mchose.hub-uninstall"');
 assert.equal(await assess(pluginCalls('uninstall')+'.length'),0);
 await wait('document.querySelector(".plugin-installed-row .plugin-brand-icon")?.naturalWidth===256');
 assert(await assess(`(()=>{
  const logo=document.querySelector('.plugin-installed-row .plugin-brand-icon');
  const radius=getComputedStyle(logo).borderRadius;
  return parseFloat(radius)>0&&radius===getComputedStyle(logo.closest('.settings-card')).borderRadius;
 })()`));
 checks++;
 assert.equal(await assess(on('mchose.hub-settings')+'?.querySelector("[data-icon-name=settings]")?.dataset.iconSource'),'github-octicons');
 await click('mchose.hub-settings');
 await wait('document.activeElement?.dataset.focusKey==="plugins-detail-back"');
 await wait('document.querySelector(".plugin-detail-header .plugin-brand-icon")?.naturalWidth===256');
 checks+=3;
 await click('plugins-detail-back');
 await wait('document.activeElement?.dataset.focusKey==="mchose.hub-settings"');
 await click('mchose.hub-settings');
 await wait('!!'+on('mchose.hub-room'));
 checks+=5;
 await wait(pluginCalls('read')+'.some(c=>c.args.action.deviceId==="mock-mouse")');
 await wait(pluginCalls('read')+'.some(c=>c.args.action.deviceId==="mock-keyboard")');
 assert.equal(await assess(pluginCalls('write')+'.length'),0);
 await click('mchose.hub-room');
 await wait('document.querySelector(".room-tab.active")?.textContent==="设备"&&document.querySelectorAll(".peripheral-card").length===2');
 assert.deepEqual(await assess(tabOrder),['@scenes','@devices','*','r1','r2']);
 await wait(productImage('[data-device-id="mock-mouse"]','a5-pro-max'));
 await wait(productImage('[data-device-id="mock-keyboard"]','g87'));
 await wait(cardBattery('mock-mouse','35%')+'&&'+cardBattery('mock-keyboard','76%'));
 assert(await assess(cardName('mock-mouse','A5 PRO MAX 4K')));
 assert(await assess(cardName('mock-keyboard','G87')));
 assert.equal(await assess('!!document.querySelector(".peripheral-grid .peripheral-battery-icon")'),false);
 assert(await assess('[...document.querySelectorAll(".peripheral-grid .peripheral-product-image")].every(image=>image.clientWidth===image.parentElement.clientWidth)'));
 assert.equal(await assess(pluginCalls('authorizeSystem')+'.length'),0);
 assert.equal(await assess('document.querySelector(".home-content").tabIndex'),0);
 checks+=7;
 await client.call('Emulation.setDeviceMetricsOverride',{width:1120,height:850,deviceScaleFactor:1,mobile:false});
 await assess('settingsFixture.holdDetailRead()');
 await click('peripheral-card-mock-mouse');
 await wait('!!document.querySelector(".peripheral-stage .device-page-opening")');
 assert.equal(await assess('!!document.querySelector(".peripheral-product-hero")'),false);
 await wait(pluginCalls('read')+'.some(c=>c.args.action.controlId==="debounce"&&c.args.action.deviceId==="mock-mouse")');
 assert.equal(await assess('!!document.querySelector(".peripheral-dpi")'),false);
 await checkDetailWidths('plugin detail loading');
 await client.call('Input.dispatchKeyEvent',{type:'keyDown',key:'Tab',code:'Tab',windowsVirtualKeyCode:9});
 assert(await assess('document.activeElement.dataset.focusKey==="peripheral-back"'));
 await detailGesture(true);
 assert(await assess('!!document.querySelector(".peripheral-stage .device-page-opening")'));
 await detailGesture(true,false);
 assert(await assess('!!document.querySelector(".peripheral-stage .device-page-opening")'));
 await detailGesture(false);
 await wait('!document.querySelector(".peripheral-stage")&&document.activeElement.dataset.focusKey==="peripheral-card-mock-mouse"');
 await assess('settingsFixture.releaseDetailRead()');
 assert.equal(await assess('!!document.querySelector(".peripheral-stage")'),false);
 checks+=6;
 await client.call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'no-preference'}]});
 await assess('settingsFixture.holdDetailRead()');
 const opening=await assess(`(()=>{
  const entrance=${on('peripheral-card-mock-mouse')};
  entrance.focus();entrance.click();
  const page=document.querySelector('.peripheral-stage > .device-page-opening');
  const motions=page?.getAnimations().filter(animation=>animation.animationName==='ui-page-enter')??[];
  const startsInPlace=motions.length===1&&motions[0].effect.getKeyframes()[0].transform==='translateY(0px)';
  return {startsInPlace,bounds:${peripheralHeaderGeometry}};
 })()`);
 assert(opening.startsInPlace,'Peripheral popup fades in at its final position');
 await wait(pluginCalls('read')+'.filter(c=>c.args.action.controlId==="debounce"&&c.args.action.deviceId==="mock-mouse").length>=2');
 await assess(`${on('peripheral-back')}.focus()`);
 await resize(detailViewports[0]);
 const narrowLoading=await assess(peripheralHeaderGeometry);
 await resize(detailViewports.at(-1));
 const wideLoading=await assess(peripheralHeaderGeometry);
 const samePlacement=(a,b)=>a.every((rect,i)=>rect.every((value,j)=>Math.abs(value-b[i][j])<.5));
 assert(samePlacement(opening.bounds,wideLoading),'Peripheral popup stays at its initial coordinates while loading');
 await assess('settingsFixture.releaseDetailRead()');
 await wait('document.querySelector(".peripheral-page h2")?.textContent==="A5 PRO MAX 4K"');
 assert(samePlacement(wideLoading,await assess(peripheralHeaderGeometry)),'Wide peripheral header remains in place after loading');
 await wait('document.activeElement?.dataset.focusKey==="peripheral-back"');
 await resize(detailViewports[0]);
 assert(samePlacement(narrowLoading,await assess(peripheralHeaderGeometry)),'Narrow peripheral header remains in place after loading');
 await resize(detailViewports.at(-1));
 await client.call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
 checks+=5;
 await wait(productImage('.peripheral-page','a5-pro-max'));
 assert(await assess(centeredDetailHeader));
 assert(await assess(sectionSpacing(['传感器','电源与连接','DPI 指示灯'])),'mouse section spacing');
 checks++;
 await wait('!!'+on('peripheral-control-dpi-stage-3'));
 assert.equal(await assess(`settingsFixture.calls.some(c=>c.command.startsWith('plugin_detail_')||
  c.command==='plugin:event|listen'&&c.args.event==='plugin-detail-message')`),false,
 'Legacy detail assets do not open a separate plugin view');
 checks++;
 assert(await assess(scrollsPastHero),'mouse artwork and connection summary scroll under the toolbar');
 assert(await assess('document.querySelector(".home-screen").inert'));
 assert(await assess('document.querySelector(".peripheral-page").getAttribute("aria-modal")==="true"'));
 assert.equal(await assess('!!'+on('peripheral-connect')),false);
 await dpiText('1,600 DPI');
 await selected('peripheral-control-polling-rate-1000');
 await checkSleepRow('peripheral-control-sensor-sleep-enabled',true,'peripheral-control-sensor-sleep-time','#558eff','sensor-sleep-enabled',false,true);
 await assess('document.documentElement.dataset.theme="light"');
 assert.equal(await assess('getComputedStyle(document.querySelector(".peripheral-dpi .air-temperature-current")).backgroundClip'),'text');
 assert.match(await assess('getComputedStyle(document.querySelector(".peripheral-dpi .air-temperature-current")).backgroundImage'),/rgb\(255, 255, 255\).*rgb\(\d+, \d+, \d+\)/);
 await assess('(()=>{const input='+on('peripheral-control-dpi')+';input.focus();input.dispatchEvent(new PointerEvent("pointerdown",{pointerId:1,button:0}));input.value=String(Number(input.value)+1);input.dispatchEvent(new Event("input"));})()');
 await dpiText('1,650 DPI');
 assert(await assess('document.querySelector(".peripheral-dpi .air-temperature-current").textContent==="1,650 DPI"'));
 await client.call('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
 await dpiText('1,600 DPI');
 assert.equal(await assess(pluginCalls('write')+'.length'),2);
 await click('peripheral-control-dpi-plus');
 await dpiText('1,700 DPI');
 await wait('settingsFixture.mockValues["dpi-stage-3"]===1700');
 await click('peripheral-control-dpi-minus');
 await dpiText('1,600 DPI');
 await wait('settingsFixture.mockValues["dpi-stage-3"]===1600');
 await wait('document.activeElement.dataset.focusKey==="peripheral-control-dpi-minus"');
 await wait(on('peripheral-dpi-delete')+'?.disabled===false');
 assert.equal(await assess(on('peripheral-dpi-delete')+'.getAttribute("aria-label")'),'删除当前挡位');
 await click('peripheral-dpi-delete');
 await wait('!'+on('peripheral-control-dpi-stage-6'));
 await wait(on('peripheral-control-dpi-stage-3')+'?.getAttribute("aria-label")==="第 3 挡，3,200 DPI"');
 await wait(pluginCalls('write')+'.some(c=>c.args.action.controlId==="dpi-stage-remove"&&c.args.action.value===3)');
 await wait(on('peripheral-dpi-add')+'?.disabled===false');
 await click('peripheral-dpi-add');
 await wait(on('peripheral-control-dpi-stage-6')+'?.getAttribute("aria-label")==="第 6 挡，3,200 DPI"');
 const reopenMouse=async()=>{
  await click('peripheral-back');
  await wait('!document.querySelector(".peripheral-page")');
  await click('peripheral-card-mock-mouse');
 };
 for(const level of [100,80,60,0]){
  await assess(`settingsFixture.mockValues["mock-mouse:battery"]=${level}`);
  await reopenMouse();
  await wait(batteryLabel(level+'%'));
  await wait(cardBattery('mock-mouse',level+'%')+'&&'+cardBattery('mock-keyboard','76%'));
  assert.match(await assess(batteryFill),new RegExp('\\) '+level+'%'));
  checks++;
 }
 await assess('delete settingsFixture.mockValues["mock-mouse:battery"]');
 await resize(detailViewports[1]);
 await reopenMouse();
 await wait(batteryLabel('35%'));
 await checkDetailLayout(599,'mouse detail after compact back and reopen');
 await client.call('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
 await wait('!document.querySelector(".peripheral-page")&&document.activeElement.dataset.focusKey==="peripheral-card-mock-mouse"');
 checks+=9;
 await resize(detailViewports.at(-1));
 await click('peripheral-card-mock-keyboard');
 await wait('document.querySelector(".peripheral-page h2")?.textContent==="G87"');
 await wait(productImage('.peripheral-page','g87'));
 assert(await assess(centeredDetailHeader));
 await selected('peripheral-control-polling-rate-1000');
 await wait(batteryLabel('76%'));
 assert.match(await assess(batteryFill),/\) 76%/);
 assert.equal(await assess('!!'+on('peripheral-control-dpi')),false);
 await checkDetailLayout(1120,'keyboard detail opens wide');
 await assess(`window.liveKeyboardDetail=document.querySelector('.declared-peripheral-detail');
  window.liveKeyboardControl=${on('peripheral-control-polling-rate-1000')};liveKeyboardControl.focus({preventScroll:true});`);
 for(const viewport of [detailViewports[1],detailViewports[2],detailViewports[1]]){
  await resize(viewport);
  await checkDetailLayout(viewport[0],'open keyboard detail after resize');
  assert(await assess(`liveKeyboardDetail===document.querySelector('.declared-peripheral-detail')
   &&liveKeyboardControl===document.activeElement&&liveKeyboardControl.getAttribute('aria-pressed')==='true'`));
  checks++;
 }
 for(const viewport of detailViewports){
  const [width,,deviceScaleFactor]=viewport;
  await resize(viewport);
  for(const theme of ['light','dark']){
   await assess("document.documentElement.dataset.theme="+JSON.stringify(theme));
   assert(await assess(centeredDetailHeader),theme+' centered peripheral header at '+deviceScaleFactor);
   assert(await assess(sectionSpacing(['键盘设置','高级'])),theme+' keyboard section spacing at '+width);
   await checkDetailLayout(width,theme+' keyboard detail');
   assert.deepEqual(await assess(summaryLayout),{statusOnly:true,centered:true,rightAligned:true,smallerThanText:true},theme+' peripheral status alignment or battery sizing at '+width);
   assert(await assess(scrollsPastHero),theme+' keyboard artwork and connection summary scroll under the toolbar at '+width);
   checks+=4;
  }
 }
 await selected('peripheral-control-lighting-mode-2');
 assert.equal(await assess('!!'+on('peripheral-control-lighting-multicolor')),false);
 await checkSleepRow('peripheral-control-sleep-time-off',false,'peripheral-control-sleep-time','#ffbc39','sleep-time',0,2);
 await wait(on('peripheral-control-lighting-speed')+'?.getAttribute("aria-valuetext")==="2 挡"');
 assert(await assess('document.querySelectorAll(".peripheral-page .air-choice .air-choice-symbol").length===20'));
 assert.equal(await assess('!!'+on('peripheral-control-lighting-mode-21')),false);
 await click('peripheral-control-lighting-mode-1');
 await selected('peripheral-control-lighting-mode-1');
 assert.equal(await assess(on('peripheral-control-lighting-speed')+'.disabled'),true);
 await assess(`(() => {
  ${on('peripheral-control-lighting-mode-3')}.click();
  const speed=${on('peripheral-control-lighting-speed')};
  if(speed.disabled)throw Error('Speed did not enable with the local effect');
  speed.value='4';speed.dispatchEvent(new Event('input'));speed.dispatchEvent(new Event('change'));
 })()`);
 await wait(on('peripheral-control-lighting-speed')+'?.getAttribute("aria-valuetext")==="4 挡"');
 await wait('settingsFixture.mockValues["lighting-speed"]===4');
 assert.deepEqual(await assess(pluginCalls('write')+'.slice(-2).map(c=>c.args.action.controlId)'),['lighting-mode','lighting-speed']);
 await click('peripheral-control-sleep-time-off');
 await wait(on('peripheral-control-sleep-time-off')+'?.getAttribute("aria-checked")==="true"');
 await click('peripheral-control-os-mode-2');
 await selected('peripheral-control-os-mode-2');
 assert.equal(await assess(on('peripheral-control-win-lock')+'.disabled'),true);
 await click('peripheral-control-polling-rate-500');
 await selected('peripheral-control-polling-rate-500');
 await wait(pluginCalls('read')+'.some(c=>c.args.action.deviceId==="mock-keyboard"&&settingsFixture.mockValues["mock-keyboard"]===500)');
 await wait('document.activeElement.dataset.focusKey==="peripheral-control-polling-rate-500"');
 const writesBeforeHotplug=await assess(pluginCalls('write')+'.length');
 await assess('settingsFixture.unplugKeyboard()');
 await wait('!document.querySelector(".peripheral-page")&&document.querySelectorAll(".peripheral-card").length===1');
 await wait('document.activeElement.dataset.roomId==="@devices"');
 checks+=5;
 await click('room-tab-r1');
 await wait('document.querySelector(".room-tab.active")?.textContent==="客厅"');
 const scans=await assess(pluginCalls('scan')+'.length');
 await delay(2750);
 assert.equal(await assess(pluginCalls('scan')+'.length'),scans);
 await assess('settingsFixture.plugKeyboard()');
 await wait(pluginCalls('read')+'.some(c=>c.args.action.deviceId==="mock-keyboard-replugged")');
 assert.equal(await assess(pluginCalls('write')+'.length'),writesBeforeHotplug);
 await click('room-tab-@devices');
 await click('peripheral-card-mock-keyboard-replugged');
 await selected('peripheral-control-polling-rate-500');
 await assess(`globalThis.peripheralBeforeResume=document.querySelector('.declared-peripheral-detail');settingsFixture.windowVisible(false)`);
 const closedWhileHidden=await assess(pluginCalls('close')+'.length');
 const beforeResume=await assess(pluginCalls('scan')+'.length');
 const readsBeforeResume=await assess(pluginCalls('read')+'.length');
 await assess('settingsFixture.windowVisible(true)');
 await wait(pluginCalls('scan')+'.length>'+beforeResume);
 await wait(pluginCalls('read')+'.slice('+readsBeforeResume+').some(c=>c.args.action.controlId==="polling-rate"&&c.args.action.deviceId==="mock-keyboard-replugged")');
 assert.equal(await assess(pluginCalls('close')+'.length'),closedWhileHidden);
 assert(await assess('document.querySelector(".declared-peripheral-detail")===globalThis.peripheralBeforeResume'));
 checks+=5;
 await openSignedOut();
 await wait(pluginCalls('read')+'.some(c=>c.args.action.deviceId==="mock-keyboard")');
 await checkLoginOnly();
 await openLocalDevices();
 await wait('document.querySelector(".room-tab.active")?.textContent==="设备"&&document.querySelectorAll(".peripheral-card").length===2');
 await openSignedOut('&disabled');
 await checkLoginOnly();
 assert.equal(await assess(pluginCalls('scan')+'.length'),0);
 assert.equal(await assess(pluginCalls('read')+'.length'),0);
 checks+=6;
 await openSignedOut('&noWatcher&unplugged');
 await wait(pluginCalls('scan')+'.length===1');
 await openLocalDevices();
 await wait('document.querySelectorAll(".peripheral-card").length===1');
 await assess('settingsFixture.plugKeyboard()');
 await wait('document.querySelectorAll(".peripheral-card").length===2');
 await wait(pluginCalls('read')+'.some(c=>c.args.action.deviceId==="mock-keyboard-replugged")');
 checks+=2;
 await openSignedOut('&keyboardSleeping');
 await openLocalDevices();
 await wait(cardStatus('mock-keyboard','设备未连接'));
 assert(await assess('!!document.querySelector(\'[data-device-id="mock-keyboard"].offline\')'));
 assert(await assess(cardName('mock-keyboard','G87')));
 assert.equal(await assess('!!document.querySelector(\'[data-device-id="mock-keyboard"] .peripheral-battery\')'),false);
 const connectionCalls=pluginCalls('read')+'.filter(c=>c.args.action.deviceId==="mock-keyboard"&&c.args.action.controlId==="connection").length';
 await wait('settingsFixture.completedOfflineProbes()==='+connectionCalls);
 const attempts=await assess(connectionCalls);
 await assess('settingsFixture.holdKeyboardRetry()');
 await click('peripheral-card-mock-keyboard');
 await wait(connectionCalls+'>='+String(attempts+2));
 assert(await assess('!!document.querySelector(".peripheral-stage .device-loading")'));
 const keyboardLoading=await assess(peripheralHeaderGeometry);
 await assess('settingsFixture.releaseKeyboardRetry()');
 await wait('document.querySelector(".peripheral-stage .device-reading-status")?.textContent==="设备未连接"');
 assert(samePlacement(keyboardLoading,await assess(peripheralHeaderGeometry)),'Disconnected keyboard header remains in place after loading');
 checks++;
 assert(await assess('document.querySelector(".peripheral-stage h2")?.textContent==="G87"'));
 assert.equal(await assess(connectionCalls),attempts+3);
 assert(await assess(`(() => {
  const scroll=document.querySelector('.peripheral-stage .device-page-scroll');
  const message=scroll.querySelector('.device-reading-status');
  const r=scroll.getBoundingClientRect(),m=message.getBoundingClientRect();
  return !scroll.querySelector('button')&&Math.abs(r.left+r.width/2-m.left-m.width/2)<1
   &&Math.abs(r.top+r.height/2-m.top-m.height/2)<1;
 })()`));
 assert.equal(await assess('!!document.querySelector(".peripheral-product-hero")'),false);
 assert.equal(await assess(pluginCalls('read')+'.some(c=>c.args.action.deviceId==="mock-keyboard"&&c.args.action.controlId==="polling-rate")'),false);
 await checkDetailWidths('disconnected detail');
 await assess('settingsFixture.wakeKeyboard()');
 await until(client,on('peripheral-control-polling-rate-1000')+'?.getAttribute("aria-pressed")==="true"',70);
 await wait('document.querySelector(".peripheral-link-status")?.textContent==="已连接"');
 assert(await assess(cardName('mock-keyboard','G87')));
 assert.equal(await assess(pluginCalls('write')+'.length'),0);
 checks+=12;
 await openSignedOut('&expandedModels');
 await openLocalDevices();
 await wait(cardName('mock-mouse','M7')+'&&'+cardName('mock-keyboard','G87 V2'));
 await click('peripheral-card-mock-keyboard');
 await wait('document.querySelector(".declared-peripheral-detail")?.dataset.model==="g87-v2-24g"');
 await selected('peripheral-control-lighting-mode-2');
 assert.equal(await assess(on('peripheral-control-lighting-speed')+'?.getAttribute("max")'),'5');
 assert.equal(await assess('!!'+on('peripheral-control-polling-rate-500')),false);
 assert.equal(await assess('!!'+on('peripheral-control-lighting-mode-19')),false);
 await click('peripheral-control-lighting-mode-14');
 await selected('peripheral-control-lighting-mode-14');
 await wait('settingsFixture.mockValues["lighting-mode"]===14');
 checks+=5;

 await openSignedOut('&bluetoothKeyboard');
 await openLocalDevices();
 await wait(cardBattery('mock-keyboard','76%'));
 await click('peripheral-card-mock-keyboard');
 await wait('document.querySelector(".declared-peripheral-detail")?.dataset.model==="g87-24g"');
 await wait(batteryLabel('76%'));
 assert.equal(await assess('!!'+on('peripheral-control-polling-rate-500')),false);
 assert.equal(await assess('!!'+on('peripheral-control-lighting-mode-2')),false);
 assert.equal(await assess(pluginCalls('write')+'.length'),0);
 checks+=4;
 for(const [option,label] of [['emptyBattery','0%'],['missingBattery','—']]){
  await openSignedOut('&bluetoothKeyboard&'+option);
  await openLocalDevices();
  await wait(cardBattery('mock-keyboard',label));
  await click('peripheral-card-mock-keyboard');
  await wait(batteryLabel(label));
  assert.equal(await assess(pluginCalls('write')+'.length'),0);
  checks+=2;
 }
 await client.call('Page.navigate',{url:fixture+'&ordinaryDevice&preinstalled'});
 await click('room-tab-r1');
 const lightEntrance='[data-device-id="mock-light"] .device-card-open';
 const openLight=async()=>{
  await wait(`!!document.querySelector(${JSON.stringify(lightEntrance)})`);
  await assess(`document.querySelector(${JSON.stringify(lightEntrance)}).click()`);
 };
 await assess('settingsFixture.holdOrdinaryRead()');
 await openLight();
 await wait('!!document.querySelector(".device-page-opening")');
 await checkDetailWidths('ordinary detail loading');
 await detailGesture(true,false);
 assert(await assess('!!document.querySelector(".device-page-opening")'));
 await detailGesture(false);
 const lightFocused=`!document.querySelector(${JSON.stringify(detailStage)})&&document.activeElement.matches(${JSON.stringify(lightEntrance)})`;
 await wait(lightFocused);
 await assess('settingsFixture.releaseOrdinaryRead()');
 await openLight();
 await wait('document.querySelector(".device-page:not(.device-page-loading) h2")?.textContent==="客厅灯"');
 await checkDetailWidths('ordinary detail ready');
 await detailGesture(false);
 await wait(lightFocused);
 checks+=3;
 await client.call('Page.navigate',{url:fixture+'&preinstalled&secondPlugin'});
 await wait('location.search.includes("secondPlugin") && !!'+on('room-tab-@devices')+' && !!'+on('room-tab-r1')+' && !!'+on('room-tab-r2'));
 const defaultTabs=['@scenes','@devices','*','r1','r2'],sortedTabs=['@scenes','*','r1','@devices','r2'];
 assert.deepEqual(await assess(tabOrder),defaultTabs);
 await click('room-tab-@devices');
 await wait('document.querySelectorAll(".peripheral-card").length===3');
 await click('peripheral-card-mock-peripheral');
 await wait('document.querySelector(".peripheral-page h2")?.textContent==="示例灯"');
 await tabKey('Escape');
 await wait('!document.querySelector(".peripheral-stage")');
 await click('room-tab-r1');
 // Dragging tabs, keyboard sorting and horizontal edge scrolling belong to the freely arranged grid.
 const openCustomGrid=async()=>{
  await wait('!!document.querySelector(".home-overview .overview-layout")');
  await assess('document.querySelector(".overview-layout").click()');
  await wait('!!document.querySelector(".home-screen:not(.home-overview) .room-tabs[data-sortable]")');
 };
 await openCustomGrid();
 await client.call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'no-preference'}]});
 const origin=await tabPoint('@devices'),rightOfLivingRoom=await tabPoint('r1',.85);
 const tabBackground='getComputedStyle('+on('room-tab-@devices')+').backgroundColor';
 const idleBackground=await assess(tabBackground);
 await tabPointer('mousePressed',origin);
 await wait('!!document.querySelector(".room-tabs.is-reordering")');
 assert.equal(await assess(tabBackground),idleBackground);
 await tabPointer('mouseMoved',rightOfLivingRoom);
 await wait(`${tabOrder}.join()===${JSON.stringify(sortedTabs.join())}`);
 assert(await assess(`${on('room-tab-r1')}.getAnimations().some(animation=>animation.effect.getKeyframes().some(frame=>frame.translate&&frame.translate!=='0px'))`));
 await tabPointer('mouseMoved',{x:origin.x-12,y:origin.y});
 await wait(`${tabOrder}.join()===${JSON.stringify(defaultTabs.join())}`);
 await tabPointer('mouseMoved',rightOfLivingRoom);
 await wait(`${tabOrder}.join()===${JSON.stringify(sortedTabs.join())}`);
 await tabPointer('mouseReleased',rightOfLivingRoom);
 await wait('[...document.querySelectorAll(".room-tab")].every(tab=>tab.getAnimations().length===0)');
 assert.equal(await assess('document.querySelector(".room-tab.active")?.dataset.roomId'),'r1');
 assert.equal(await assess('document.activeElement.dataset.roomId'),'@devices');
 await assess('window.beforeTabReload=true');
 await client.call('Page.reload');
 await wait(`!window.beforeTabReload&&${tabOrder}.join()===${JSON.stringify(sortedTabs.join())}`);
 await openCustomGrid();
 await assess(on('room-tab-@devices')+'.focus()');
 await tabKey('ArrowLeft',1);
 const keyboardTabs=['@scenes','*','@devices','r1','r2'];
 assert.deepEqual(await assess(tabOrder),keyboardTabs);
 await client.call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
 const cancelPoint=await tabPoint('@devices');
 await tabPointer('mousePressed',cancelPoint);
 await wait('!!document.querySelector(".room-tabs.is-reordering")');
 await tabPointer('mouseMoved',await tabPoint('r2',.85));
 await wait(`${tabOrder}.at(-1)==="@devices"`);
 assert(await assess('[...document.querySelectorAll(".room-tab")].every(tab=>tab.getAnimations().length===0)'));
 await tabKey('Escape');
 await tabPointer('mouseReleased',cancelPoint);
 assert.deepEqual(await assess(tabOrder),keyboardTabs);
 const switchHome=async (label,choice=label)=>{
  await assess('document.querySelector(".home-title").click()');
  await wait('!!document.querySelector(".home-menu")');
  await assess(`Array.from(document.querySelectorAll('.home-menu button')).find(button=>button.textContent===${JSON.stringify(choice)}).click()`);
  await wait(`document.querySelector('.home-title').textContent===${JSON.stringify(label)}&&!document.querySelector('.home-menu')`);
 };
 await switchHome('父母家','父母家 · 共享');
 assert.deepEqual(await assess(tabOrder),['@scenes','@devices','*','r3']);
 await switchHome('我的家');
 assert.deepEqual(await assess(tabOrder),keyboardTabs);
 checks+=15;
 await client.call('Page.navigate',{url:fixture+'&preinstalled&manyRooms'});
 await wait('!!'+on('room-tab-room-15'));
 await openCustomGrid();
 await resize([520,650,1]);
 const overflowOrder=await assess(tabOrder);
 const pressPoint=await tabPoint('@devices');
 const edge=await assess(`(() => {const rect=document.querySelector('.room-tabs').getBoundingClientRect();return {x:rect.right-4,y:rect.top+rect.height/2};})()`);
 await tabPointer('mousePressed',pressPoint);
 await wait('!!document.querySelector(".room-tabs.is-reordering")');
 await tabPointer('mouseMoved',edge);
 await wait('document.querySelector(".room-tabs").scrollLeft>50');
 await tabKey('Escape');
 await tabPointer('mouseReleased',edge);
 assert.deepEqual(await assess(tabOrder),overflowOrder);
 const panPoint=await tabPoint('r1');
 const panEnd={x:panPoint.x-65,y:panPoint.y};
 await tabPointer('mousePressed',panPoint);
 await tabPointer('mouseMoved',panEnd);
 await tabPointer('mouseReleased',panEnd);
 assert(await assess('document.querySelector(".room-tabs").scrollLeft>50'));
 assert.deepEqual(await assess(tabOrder),overflowOrder);
 checks+=4;
 await resize(detailViewports.at(-1));
 await client.call('Page.navigate',{url:fixture+'&preinstalled&ordinaryDevice'});
 await wait('!!document.querySelector(\'[data-device-id="mock-light"]\')');
 await click('room-tab-r1');
 const roomMenu=async id=>{
  const point=await tabPoint(id);
  for(const type of ['mousePressed','mouseReleased'])await client.call('Input.dispatchMouseEvent',{
   type,...point,button:'right',buttons:type==='mousePressed'?2:0,clickCount:1,
  });
  await wait('!!'+on('hide-room'));
 };
 await roomMenu('r1');
 assert.equal(await assess(on('hide-room')+'.textContent'),'隐藏房间');
 assert.equal(await assess(on('room-tab-r1')+'.getAttribute("aria-expanded")'),'true');
 await tabKey('Escape');
 assert.equal(await assess('document.activeElement.dataset.roomId'),'r1');
 await client.call('Input.dispatchKeyEvent',{type:'keyDown',key:'F10',code:'F10',modifiers:8,windowsVirtualKeyCode:121});
 await wait('!!'+on('hide-room'));
 await click('hide-room');
 await wait('!'+on('room-tab-r1')+'&&document.querySelector(".room-tab.active")?.dataset.roomId==="*"');
 assert(await assess('!!document.querySelector(\'[data-device-id="mock-light"]\')'));
 await click('room-tab-@devices');
 await wait('document.querySelectorAll(".peripheral-card").length===2');
 await roomMenu('@devices');
 await click('hide-room');
 await wait('!'+on('room-tab-@devices')+'&&document.querySelector(".room-tab.active")?.dataset.roomId==="*"');
 const hiddenOrder=['@scenes','*','r2'];
 assert.deepEqual(await assess(tabOrder),hiddenOrder);
 await assess('window.beforeTabReload=true');
 await client.call('Page.reload');
 await wait('!window.beforeTabReload&&!!'+on('room-tab-r2'));
 assert.deepEqual(await assess(tabOrder),hiddenOrder);
 await switchHome('父母家','父母家 · 共享');
 await wait('!!'+on('room-tab-@devices'));
 await switchHome('我的家');
 assert.deepEqual(await assess(tabOrder),hiddenOrder);
 await assess('settingsFixture.openNativeSettings()');
 await click('settings-nav-hidden');
 assert.equal(await assess(on('settings-nav-hidden')+'.getAttribute("aria-label")'),'隐藏页面');
 assert.equal(await assess(on('settings-section-hidden')+'.textContent'),'隐藏页面');
 await click('settings-list-hiddenRooms');
 await wait('!!'+on('restore-room-r1')+'&&!!'+on('restore-room-@devices'));
 assert(await assess('[...document.querySelectorAll("#settings-list-panel-hiddenRooms .hidden-device-row")].every(row=>row.firstElementChild.matches(".settings-device-name")&&!row.querySelector(".icon"))'));
 await click('restore-room-r1');
 await wait('!'+on('restore-room-r1')+'&&document.activeElement.dataset.focusKey==="restore-room-@devices"');
 await click('restore-room-@devices');
 await wait(on('settings-list-hiddenRooms')+'?.getAttribute("aria-disabled")==="true"');
 await click('settings-back');
 await wait(`${tabOrder}.join()===${JSON.stringify(keyboardTabs.join())}`);
 await click('room-tab-r1');
 assert(await assess('!!document.querySelector(\'[data-device-id="mock-light"]\')'));
 assert.equal(await assess(pluginCalls('write')+'.length'),0);
 checks+=17;

 await client.call('Page.navigate',{url:fixture+'&emptyDirectory'});
 await wait('document.querySelector(".room-tabs")?.textContent.includes("客厅")');
 await assess('settingsFixture.openNativeSettings()');
 await click('settings-nav-plugins');
 await click('plugins-tab-discover');
 await wait('document.querySelector(".plugins-panel .settings-empty")?.textContent==="暂无已收录插件"');
 for(const viewport of [[480,640,1],[1280,900,1.5]]){
  await resize(viewport);
  assert(await assess(`(()=>{
   const empty=document.querySelector('.plugins-panel .plugin-store-empty'),style=getComputedStyle(empty);
   const panel=empty.closest('.settings-scroll'),content=empty.closest('.settings-content'),store=empty.parentElement;
   const header=store.querySelector('.plugin-store-heading').getBoundingClientRect();
   const top=header.bottom+parseFloat(getComputedStyle(store).rowGap);
   const bottom=panel.getBoundingClientRect().bottom-parseFloat(getComputedStyle(content).paddingBottom);
   const range=document.createRange();
   range.selectNodeContents(empty);
   const text=range.getBoundingClientRect(),box=empty.getBoundingClientRect();
   return !empty.hidden&&!empty.closest('.settings-card')
    &&style.textAlign==='center'&&style.backgroundColor==='rgba(0, 0, 0, 0)'
    &&Math.abs((text.left+text.right-box.left-box.right)/2)<1
    &&Math.abs((text.top+text.bottom-top-bottom)/2)<3
    &&!!document.querySelector('.plugins-panel .plugin-list[hidden]');
  })()`),'Store empty state is centered at width '+viewport[0]);
  checks++;
 }
 await client.call('Page.navigate',{url:fixture+'&toolPlugin&preinstalled'});
 await wait('document.querySelector(".room-tabs")?.textContent.includes("客厅")');
 await assess('settingsFixture.openNativeSettings()');
 await click('settings-nav-plugins');
 await click('example.greeting-settings');
 await wait('!!'+on('example.greeting-setting-name'));
 await assess(`(()=>{const input=${on('example.greeting-setting-name')};input.value='测试';input.dispatchEvent(new Event('change'));})()`);
 await wait(on('example.greeting-setting-name')+'?.value==="测试" && !'+on('example.greeting-run-greet')+'?.disabled');
 await click('example.greeting-run-greet');
 await wait('document.querySelector(".plugin-row output")?.textContent==="你好，测试！"');
 assert.equal(await assess('!!'+on('example.greeting-room')),false);
 assert.equal(await assess(pluginCalls('scan')+'.length'),0);
 checks+=4;
 const gpuFixture=fixture+'&gpu&preinstalled&holdHomes';
 await client.call('Page.navigate',{url:gpuFixture});
 await until(client,`location.href===${JSON.stringify(gpuFixture)}&&!!window.settingsFixture?.releaseHomeList&&!!${on('room-tab-@devices')}`);
 await click('room-tab-@devices');
 await wait(on('room-tab-@devices')+'?.classList.contains("active")');
 await assess('settingsFixture.releaseHomeList()');
 await until(client,'document.querySelector(".home-screen")?.dataset.localPreferencesReady==="true"');
 assert(await assess(on('room-tab-@devices')+'?.classList.contains("active")'),'Initial household loading preserves the selected local device tab');
 checks++;
 try{await until(client,on('peripheral-card-gpu-nvidia'));}
 catch(error){throw Error(`${error.message}: ${JSON.stringify(await assess('settingsFixture.pluginDiscoveryState()'))}`);}
 await click('peripheral-card-gpu-nvidia');
 await wait(on('peripheral-authorize-hardware'));
 assert.equal(await assess(pluginCalls('authorizeSystem')+'.length'),0);
 await wait('document.querySelector(".declared-peripheral-detail")?.textContent.includes("59 °C")');
 await click('peripheral-authorize-hardware');
 await wait(pluginCalls('authorizeSystem')+'.some(c=>c.args.action.deviceId==="gpu-nvidia")');
 await wait('!'+on('peripheral-authorize-hardware'));
 const chooseMode=label=>assess(`(()=>{const buttons=[...document.querySelectorAll('.declared-peripheral-detail button')];const button=buttons.find(item=>item.textContent.trim()===${JSON.stringify(label)});if(!button||button.disabled)throw Error('Missing GPU mode');button.click();})()`);
 await chooseMode('手动');
 await wait('settingsFixture.mockValues["gpu-nvidia:fan-mode"]===1');
 await chooseMode('驱动自动');
 await wait('settingsFixture.mockValues["gpu-nvidia:fan-mode"]===0');
 assert.equal(await assess(pluginCalls('write')+'.filter(c=>c.args.action.deviceId==="gpu-amd").length'),0);
 checks+=6;
 // An unrelated adapter uses its own control IDs, units, gapped ranges and live enum subset.
 const thirdParty=await assess(`(async()=>{
  const {declaredPeripheralDetail}=await import('/src/ui/peripheral-room.ts');
  const {peripheralCard,updatePeripheralCard}=await import('/src/ui/peripheral-card.ts');
  const controls=[
   {id:'target',label:'目标温度',kind:'range',unit:'℃',ranges:[{min:12,max:16,step:2},{min:20,max:24,step:2}]},
   {id:'fan',label:'风速',kind:'enum',options:[{value:1,label:'低'},{value:2,label:'中'},{value:3,label:'高'}]},
   {id:'enabled',label:'开启',kind:'switch'}
  ];
  const view={summary:['target'],rules:{target:{source:'enabled',allowed:[true]}},
   sections:[{items:[{kind:'stepper',controls:['target']},{kind:'discrete',controls:['fan']}]}]};
  const observed=new Map([['enabled',{value:true}],['target',{value:16}],['fan',{value:3,options:[1,3]}]]);
  const writes=[];
  const session={observed,display:id=>observed.get(id)?.value,initialReadComplete:true,write:(c,v)=>writes.push([c.id,v])};
  const model={id:'independent',name:'测试温控器',controls,view};
  const page=declaredPeripheralDetail(model,session,()=>{});
  const find=(p,key)=>p.querySelector('[data-focus-key="'+key+'"]');
  const stepper=find(page,'peripheral-control-target'),fan=find(page,'peripheral-control-fan');
  document.body.append(page);
  find(page,'peripheral-control-target-plus').click();
  page.remove();
  observed.set('enabled',{value:false});
  const disabled=find(declaredPeripheralDetail(model,session,()=>{}),'peripheral-control-target').disabled;
  const status={connection:'connected',name:'测试设备',pluginId:'test',modelId:'device',id:'pin'};
  const card=peripheralCard({...status,open:()=>{}});
  updatePeripheralCard(card,status.name,{...status,artwork:{id:'test',digest:'0'.repeat(64),path:'assets/g87.webp'}});
  return [stepper.getAttribute('aria-label'),stepper.getAttribute('aria-valuetext'),fan.max,writes,disabled,
   card.querySelector('.peripheral-artwork').dataset.artworkKey.includes('g87.webp')];
 })()`);
 assert.deepEqual(thirdParty,['目标温度','20 ℃','1',[['target',20]],true,true]);
 checks+=6;
 const compound=await assess(`(async()=>{
  const {declaredPeripheralDetail}=await import('/src/ui/peripheral-room.ts');
  const controls=[
   {id:'enabled',label:'手动调节',kind:'switch'},
   {id:'cap',label:'上限',kind:'range',ranges:[{min:10,max:60,step:10}]},
   {id:'curve',label:'曲线',unit:'%',kind:'curve',curve:{x:[30,50,70],xUnit:'℃',y:{min:0,max:100,step:10},monotonic:'increasing',maximumControl:'cap'}},
   {id:'palette',label:'颜色',kind:'palette',palette:{minColors:1,maxColors:2}},
   {id:'reset',label:'恢复默认',kind:'action'},
   {id:'rpm',label:'转速',kind:'reading',unit:'RPM'}
  ];
  const view={summary:['rpm'],rules:{},sections:[{items:[{kind:'range',controls:['cap'],headerSwitch:'enabled'},{kind:'readings',controls:['rpm'],icons:{rpm:'fan'}}]}]};
  const observed=new Map([['enabled',true],['cap',60],['curve',[10,40,60]],['palette',['#0088ff']],['rpm',0]].map(([id,value])=>[id,{value}]));
  const commands=[];
  const session={observed,display:id=>observed.get(id)?.value,initialReadComplete:true,
   numericDraft:()=>undefined,setNumericDraft:()=>{},
   write:(c,v)=>commands.push([c.id,v]),trigger:c=>commands.push(c.id)};
  const detail=declaredPeripheralDetail({id:'compound',name:'验证外设',controls,view},session,()=>{});
  document.body.append(detail);
  const point=detail.querySelector('[data-focus-key="plugin-curve-curve-1"]');
  point.focus();
  point.dispatchEvent(new KeyboardEvent('keydown',{key:'End',bubbles:true}));
  const readout=point.getAttribute('aria-valuetext');
  detail.querySelector('[aria-label="添加颜色"]').click();
  detail.querySelector('[data-focus-key="peripheral-control-reset"]').click();
  const toggle=detail.querySelector('.plugin-header-switch [role="switch"]');
  const enabled=toggle.getAttribute('aria-checked');
  toggle.click();
  const metrics=[detail.querySelector('.plugin-summary-reading strong').textContent,
   detail.querySelector('.plugin-reading-row .device-row-copy span').textContent];
  detail.remove();
  return {metrics,commands,readout,enabled};
 })()`);
 assert.deepEqual(compound,{metrics:['0 RPM','0 RPM'],commands:[['curve',[10,60,60]],['palette',['#0088ff','#0088ff']],'reset',['enabled',false]],readout:'60 %',enabled:'true'});
 checks+=5;
 const groupedHeader=await assess(`(async()=>{
  const {declaredPeripheralDetail}=await import('/src/ui/peripheral-room.ts');
  const controls=[
   {id:'link',label:'连接',kind:'reading'},
   {id:'cpu',label:'CPU 温度',kind:'reading',unit:'°C'},
   {id:'gpu',label:'GPU 温度',kind:'reading',unit:'°C'},
   {id:'speed',label:'实际转速',kind:'reading',unit:'rpm'},
   {id:'voltage',label:'输入电压',kind:'reading',unit:'V'},
   {id:'mode',label:'模式',kind:'enum',options:[{value:0,label:'普通'},{value:1,label:'增强'}]},
  ];
  const view={connection:'link',online:true,summary:['cpu','gpu','speed','voltage'],
   sections:[{items:[{kind:'choices',controls:['mode']}]}],rules:{}};
  const readings={link:true,cpu:59.3,gpu:42,speed:0,mode:0};
  const observed=new Map(Object.entries(readings).map(([id,value])=>[id,{value}]));
  const session={observed,display:id=>observed.get(id)?.value,initialReadComplete:true};
  const layout={metrics:['cpu','gpu'],status:['speed','voltage'],icons:{speed:'fan',voltage:'bolt'}};
  const make=extra=>declaredPeripheralDetail({id:'independent',name:'测试设备',connection:'bluetooth',
   controls,view:{...view,...extra}},session,()=>{});
  const split=make({headerLayout:layout}),standard=make({}),legacy=make({productHeader:layout});
  const host=document.createElement('div');host.style.width='360px';host.append(split,standard,legacy);document.body.append(host);
  const parts=(root,selector)=>[...root.querySelectorAll(selector)].map(node=>node.textContent);
  const signature=page=>[...page.querySelectorAll(':scope > .device-page-header h2,.air-choices-card,.air-choice-symbol')].map(node=>{
   const style=getComputedStyle(node);return [style.fontWeight,style.backgroundColor,style.padding,style.borderRadius];
  });
  const header=split.querySelector('.peripheral-split-header');
  const theme=document.documentElement.dataset.theme;
  const headingDivider=split.querySelector('.control-heading .control-heading-divider');
  const dividerStyle=divider=>{const style=getComputedStyle(divider);return [style.color,style.fontSize,style.lineHeight];};
  const separatorsMatch=['light','dark'].every(theme=>{
   document.documentElement.dataset.theme=theme;
   const dividers=[...header.querySelectorAll('.control-heading-divider')];
   return !!headingDivider&&dividers.length===3&&dividers.every(divider=>divider.textContent==='|'&&
    divider.getAttribute('aria-hidden')==='true'&&JSON.stringify(dividerStyle(divider))===JSON.stringify(dividerStyle(headingDivider)));
  });
  if(theme===undefined)delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme=theme;
  const result={
   shared:JSON.stringify(signature(split))===JSON.stringify(signature(standard)),
   legacy:legacy.classList.contains('product-panel')&&!!legacy.querySelector('.peripheral-product-hero .device-page-header'),
   metrics:parts(header,'.product-temperatures strong'),
   status:parts(header,'.product-status-bar .product-stats'),
   fullWidth:header.clientWidth===360&&header.scrollWidth<=header.clientWidth,
   separatorsMatch,
   summary:standard.querySelectorAll('.plugin-summary-reading').length
  };host.remove();return result;
 })()`);
 assert.deepEqual(groupedHeader,{shared:true,legacy:true,metrics:['59.3 °C','42 °C'],
  status:['已连接|蓝牙','0 rpm|—'],fullWidth:true,separatorsMatch:true,summary:4});
 checks+=7;
 console.log(JSON.stringify({checks,transport:'mock plugin and room IPC'}));
}finally{client.close();}
