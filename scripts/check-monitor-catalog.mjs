import fs from 'node:fs/promises';
import path from 'node:path';
import {connect, delay, pages, until} from './perf/cdp.mjs';

const address='http://127.0.0.1:1421';
const out=process.argv[2]??'.cache/monitor-catalog-browser.json';
const client=await connect((await pages(Number(process.env.FEEDBACK_CDP??9444)))[0]);

function cameraPackets(bytes,lensId){
 const packets=[],chunkSize=188*200;
 for(let offset=0;offset<bytes.length;offset+=chunkSize){
  const data=bytes.subarray(offset,offset+chunkSize).toString('base64');
  packets.push({state:'media',lensId,streamRevision:0,data,keyframe:offset===0});
 }
 return packets;
}
const tagged=(packets,liveQuality,streamRevision=0)=>packets.map(packet=>({...packet,liveQuality,streamRevision}));
const fixturePath=process.env.MIJIA_OFFLINE_CAMERA_TS;
const packets=fixturePath?cameraPackets(await fs.readFile(fixturePath),0):[];
const secondaryPath=process.env.MIJIA_OFFLINE_CAMERA_SECONDARY_TS;
const secondaryPackets=secondaryPath?cameraPackets(await fs.readFile(secondaryPath),10):packets.map(packet=>({...packet,lensId:10}));

function monitorFixture(label) {
 const main=label==='main',widget=label.startsWith('widget-'),scope='monitor-fixture-account';
 const search=new URLSearchParams(location.search);
 const orderTest=search.has('order-test'),orderKey='mijia-monitor-order-browser-fixture';
 const orderChannel=orderTest?new BroadcastChannel(orderKey):undefined;
 // The two pages model two visible native windows, even when Chrome backgrounds a tab.
 if(orderTest)Object.defineProperty(document,'hidden',{configurable:true,get:()=>false});
 const readOrder=()=>JSON.parse(localStorage.getItem(orderKey)??'{"deviceIds":[],"revision":0}');
 const bootKey='fixture-monitor-boot:'+ (search.get('process')??'default');
 let startupTicket=null;
 const homes=['a','b','empty'].map(id=>({id,name:'测试家庭 '+id,rooms:[],ownerId:'mock',shared:false}));
 const device=homeId=>({did:'camera-'+homeId,name:'测试摄像机 '+homeId,online:true,model:widget||homeId==='b'||!main&&!orderTest||search.has('split-fixture')?'chuangmi.camera.068ac1':'xiaomi.camera.069a03',roomId:'',roomName:'',
  productIcon:orderTest?'data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=':undefined});
 const airer={did:'airer-a',name:'晾衣机',online:true,model:'fixture.airer.test',roomId:'',roomName:''};
 const devices=homeId=>homeId==='empty'?[]:homeId==='a'?[device(homeId),airer]:[device(homeId)];
 const desk={autoCheckUpdates:false,monitorSeparateWindow:false,monitorSplitLenses:false};
 const preferences={};
 const settings={startupMonitor:false,startupHome:null,closeToTray:true,keepAwake:false,mcp:{enabled:false,localPort:8765,excludedHomes:[]}};
 const status={state:'idle',revision:0,currentVersion:'test',supported:false};
 const qualities=[{id:'sd',label:'流畅',wireValue:1},{id:'hd',label:'高清',wireValue:2},{id:'uhd',label:'超清',wireValue:3}];
 const savedQualities=new Map(),revisions=new Map();
 const fixture=window.monitorFixture={calls:[],desk,label:null,loggedIn:true,renew:false,inUse:false,previewStarts:[],monitorFailures:{},emit(event,payload){
  for(const id of listeners.get(event)??[])callbacks.get(id)?.({event,id,payload});
 }};
 const callbacks=new Map(),listeners=new Map(),gallery=new Map();
 if(orderChannel)orderChannel.onmessage=({data})=>fixture.emit('desktop-monitor-order-changed',data);
 let cameraGroupAllHomes=false;
 let nextCallback=0,generation=0,home='a',group=0;
 let roster=[];
 window.isTauri=true;
 window.__TAURI_EVENT_PLUGIN_INTERNALS__={unregisterListener(event,id){listeners.set(event,(listeners.get(event)??[]).filter(value=>value!==id));}};
 window.__TAURI_INTERNALS__={
  metadata:{currentWindow:{label},currentWebview:{label}},
  transformCallback(fn){callbacks.set(++nextCallback,fn);return nextCallback;},
  unregisterCallback(id){callbacks.delete(id);},
  async invoke(command,args={}){
   fixture.calls.push({command,args});
   if(command==='camera_auxiliary'&&fixture.holdAuxiliary){
    fixture.holdAuxiliary=false;
    await new Promise(resolve=>{fixture.releaseAuxiliary=resolve;});
   }
   if(command==='plugin:event|listen'){
    const ids=listeners.get(args.event)??[];ids.push(args.handler);listeners.set(args.event,ids);return args.handler;
   }
   if(command==='plugin:event|unlisten'||command.startsWith('plugin:window|'))return false;
   if(command==='desktop_resource_snapshot')return {version:1,revision:1,visible:true,monitorBackground:false};
   if(command==='monitor_catalog'){
    const target=args.homeId??(main||args.allHomes||orderTest?null:'a');
    const missingB=!!(main&&target===null&&fixture.missingB);
    const {deviceIds,revision}=orderTest?readOrder():{deviceIds:[],revision:0};
    return {scope,generation:55,allHomes:target===null,deviceOrder:deviceIds,orderRevision:revision,splitLenses:desk.monitorSplitLenses,incomplete:missingB,availableHomes:homes,
     homes:homes.filter(h=>target===null||h.id===target).map(home=>({home,devices:home.id==='empty'?[]:[device(home.id)],excludedDeviceIds:fixture.excludeB&&home.id==='b'?['camera-b']:[],error:missingB&&home.id==='b'?{message:'offline fixture'}:null}))};
   }
   if(command==='change_monitor_order'&&orderChannel){
    const intent=args.request,stored=readOrder();
    if(intent.scope!==scope||intent.generation!==55||intent.homeId!==null||
       [...intent.deviceIds].sort().join()!=='@lens:10:camera-b,camera-a,camera-b')throw Error('Wrong monitor order scope');
    const update={scope,generation:55,homeId:null,...stored,saved:false};
    if(intent.baseRevision!==stored.revision)return update;
    if(fixture.orderWriteFails)throw Error('Mock disk write failure');
    Object.assign(update,{deviceIds:intent.deviceIds,revision:stored.revision+1,saved:true});
    localStorage.setItem(orderKey,JSON.stringify(update));
    fixture.emit('desktop-monitor-order-changed',update);orderChannel.postMessage(update);
    return update;
   }
   if(command==='create_monitor_all'||command==='create_monitor'){
    const target=args.homeId??(main||args.allHomes?null:'a');
    if(target!==null && args.dids.some(did=>did!==device(target).did))throw Error('Wrong monitor home');
    revisions.clear();roster=args.dids;return 'fixture-group-'+ ++group;
   }
   if(command==='read_monitor'||command==='read_monitor_all'){
    if(!fixture.loggedIn)throw {kind:'authExpired',message:'登录已失效',retryable:false};
    if(fixture.renew){fixture.renew=false;throw {kind:'monitorSessionRenewed',message:'登录已更新',retryable:true};}
    return roster.map(did=>({did,revision:revisions.get(did)??1,state:fixture.inUse||fixture.connectionFailed||fixture.monitorFailures[did]?'error':'live',
     events:fixture.monitorPackets?.[did]?.splice(0,4)??[],error:fixture.inUse?{kind:'cameraInUse',retryable:false}:fixture.monitorFailures[did]??null,
     preferredQuality:savedQualities.get(did)??'sd',qualities,features:{qualities,listen:true,talk:false,playback:true,
      lenses:did==='camera-b'&&fixture.singleLensHomeB?[{id:0,label:'镜头'}]:[{id:0,label:'云台镜头'},{id:10,label:'固定镜头'}]}}));
   }
   if(['retry_monitor','retry_monitor_all'].includes(command)){
    if(!roster.includes(args.did))throw Error('Unknown camera recovery target');
    revisions.set(args.did,(revisions.get(args.did)??1)+1);delete fixture.monitorFailures[args.did];return;
   }
   if(command==='monitor_screenshot')return null;
   if(command==='monitor_command'&&args.operation.kind==='quality'){
    if(!roster.includes(args.target.did)||args.target.viewerId!=='fixture-group-'+group||args.target.revision!==(revisions.get(args.target.did)??1))
     throw Error('Wrong quality target');
    savedQualities.set(args.target.did,args.operation.quality);return {state:'confirmed'};
   }
   if(command==='monitor_command'&&args.operation.kind==='record'){
    if(!roster.includes(args.target.did)||args.target.viewerId!=='fixture-group-'+group||args.target.revision!==1)
     throw Error('Wrong recording target');
    return args.operation.enabled?{state:'recording'}:{state:'recorded',file:{id:'test-recording',kind:'recording',fileName:'offline.mp4'}};
   }
   if(['stop_monitor','stop_monitor_all','monitor_window'].includes(command))return;
   if(widget){
    switch(command){
     case 'desktop_widget_snapshot':return {revision:1,reset:true,removed:[],viewport:{monitor:'fixture-display',width:800,height:600,scale:1},
      cards:[{x:32,y:24,width:370,height:185,z:1,interactive:true,view:{id:'camera-pin',homeId:'a',revision:1,device:device('a'),geometry:{size:'large',x:32,y:24,width:185,monitor:'fixture-display'}}}]};
     case 'desktop_widget_viewport':return {width:args.cssWidth};
     case 'desktop_widget_regions':return;
     case 'desktop_widget_open':return fixture.widgetOpening;
     case 'camera_card_preview_close':return fixture.previewClosing;
     case 'camera_card_preview_open':{
      if(args.widgetId!=='camera-pin'||args.target||args.allLenses)throw Error('Desktop preview must use the main lens of the pinned camera');
      if(fixture.previewReleased)throw {kind:'cameraPreviewReleased',message:'实时预览已结束。',retryable:false};
      return {context:{homeId:'a',generation:12,did:device('a').did},model:device('a').model,lensIds:[0],listen:true,qualities,quality:'sd'};
     }
     case 'camera_card_preview_read':return fixture.previewPackets?.splice(0,1)??[];
    }
   }
   if(main){
    switch(command){
     case 'desktop_bootstrap':{
      const silent=search.has('silent');
      const first=!search.has('startup')||sessionStorage.getItem(bootKey)!=='used';
      if(search.has('startup'))sessionStorage.setItem(bootKey,'used');
      startupTicket=first&&!silent&&search.has('startup')?'fixture-startup-ticket':null;
      return {reveal:first&&!silent,startupMonitorTicket:startupTicket};
     }
     case 'desktop_cancel_startup_monitor':startupTicket=null;return;
     case 'desktop_claim_startup_monitor':{
      const allowed=!!startupTicket&&startupTicket===args.ticket;
      startupTicket=null;return allowed;
     }
     case 'session':return {loggedIn:fixture.loggedIn,region:'cn',userId:fixture.loggedIn?'monitor-fixture-user':null};
     case 'application_settings':return structuredClone({scope,autostart:false,mcpStatus:{state:'stopped'},update:status,settings,desktopOptions:desk});
     case 'change_desktop_option':desk[args.option]=args.enabled;return this.invoke('application_settings');
     case 'open_detached_monitor':
      if(args.startupTicket&&search.has('deferred'))await new Promise(resolve=>{fixture.releaseStartup=resolve;});
      if(args.startupTicket&&args.startupTicket!==startupTicket)return null;
      startupTicket=null;
      if(!desk.monitorSeparateWindow&&!args.explicitTarget)return null;
      if(args.explicitTarget&&(args.target.scope!==scope||!args.target.allHomes&&args.target.homeId!==home))throw Error('Wrong monitor shortcut scope');
      if(fixture.monitorWindowFailure)throw {kind:'windowUnavailable',message:'无法打开监控窗口，请重试。',retryable:true};
      fixture.label='monitor-fixture';
      fixture.emit('desktop-monitor-window-changed',null);
      return fixture.label;
     case 'close_detached_monitor':
      if(args.label===fixture.label){fixture.label=null;fixture.emit('desktop-monitor-window-changed',null);}
      return;
     case 'detached_monitor_status':return fixture.label;
     case 'list_homes':return homes;
     case 'select_home':home=args.homeId;generation++;return {homeId:home,generation,devices:devices(home)};
     case 'refresh_devices':return {homeId:home,generation,devices:devices(home)};
     case 'home_scenes':return {homeId:home,generation,scenes:[]};
     case 'change_home_preferences':case 'home_preferences':{
      const view=preferences[home]??={roomOrders:{},hiddenDeviceIds:[],homeHiddenDeviceIds:[],roomCardSizes:{},dragLocked:false,monitor:{enabled:false,excludedDeviceIds:[]}};
      if(args.change?.operation==='setHomeMonitorHidden')view.homeMonitorHidden=args.change.value;
      if(args.change?.operation==='setCameraGroupAllHomes')cameraGroupAllHomes=args.change.value;
      if(args.change?.operation==='setCardSize')(view.roomCardSizes[args.change.roomId]??={})[args.change.did]=args.change.size;
      if(args.change?.operation==='setCardLayout'){
       view.roomOrders[args.change.roomId]=args.change.deviceIds;
       if(args.change.homeMonitorPosition!==undefined)view.homeMonitorPosition=args.change.homeMonitorPosition;
      }
      if(orderTest){
       const {deviceIds,revision}=readOrder();
       return structuredClone({...view,cameraGroupAllHomes,monitorAllHomes:true,monitorOrderGeneration:55,
        monitorDeviceOrder:deviceIds,monitorOrderRevision:revision});
      }
      return structuredClone({...view,cameraGroupAllHomes});
     }
     case 'home_card_large_available':return true;
     case 'camera_gallery_open':{
      if(args.scope!==scope||args.generation!==55||!['a','b'].includes(args.homeId)||args.did!==device(args.homeId).did)throw Error('Wrong gallery membership');
      const id=crypto.randomUUID();gallery.set(id,args);return id;
     }
     case 'camera_gallery_close':gallery.delete(args.galleryId);return;
     case 'camera_gallery_lens':return 0;
     case 'camera_card_preview_open':{
      const member=gallery.get(args.target.galleryId);
      if(args.target.galleryId&&!member||args.target.homeId!==(member?.homeId??home)||args.target.generation!==(member?.generation??generation)||args.target.did!==device(args.target.homeId).did)throw Error('Wrong preview scope');
      const quality=savedQualities.get(args.target.did)??'sd';
      if(member)fixture.galleryAuthId=args.id;
      fixture.previewStarts.push({did:args.target.did,quality});
      return {context:args.target,model:device(args.target.homeId).model,lensIds:args.allLenses&&args.target.homeId==='b'?[0,10]:[0],listen:true,qualities,quality};
     }
     case 'camera_card_preview_read':{
      if(args.id&&fixture.galleryAuthId===args.id){
       delete fixture.galleryAuthId;
       return [{state:'authenticated',evidence:{protocolId:4,route:'relay',controls:{talk:false,ptz:true}}}];
      }
      return fixture.previewPackets?.splice(0,1)??[];
     }
     case 'camera_card_preview_listen':case 'camera_card_preview_close':return;
     case 'camera_card_preview_quality':{
      const opened=fixture.calls.findLast(call=>call.command==='camera_card_preview_open'&&call.args.id===args.id);
      if(!opened||!qualities.some(profile=>profile.id===args.quality))throw Error('Wrong preview quality target');
      savedQualities.set(opened.args.target.did,args.quality);return {state:'confirmed'};
     }
     case 'camera_card_preview_adopt':{
      const opened=fixture.calls.findLast(call=>call.command==='camera_card_preview_open');
      if(opened?.args.id!==args.id||args.target.did!==opened.args.target.did||args.target.galleryId!==opened.args.target.galleryId)throw Error('Wrong handoff lease');
      return 'fixture-adopted-session';
     }
     case 'camera_features':return {qualities,preferredQuality:savedQualities.get(args.did),listen:true,talk:false,ptz:!!args.galleryId,playback:false,
      lenses:args.did==='camera-b'?[{id:0,label:'云台镜头',ptz:true},{id:10,label:'固定镜头',ptz:false}]:[{id:0,label:'镜头'}]};
     case 'camera_command':{
      const member=gallery.get(args.galleryId);
      if(!member||member.did!==args.did||member.homeId!==args.homeId||member.generation!==args.generation||args.operation.kind!=='ptz')throw Error('Unexpected gallery operation');
      return {state:'ok'};
     }
     case 'device_panel':{
      const item=devices(home).find(d=>d.did===args.did);
      if(item)return {did:item.did,model:item.model,services:[]};
      break;
     }
     case 'camera_power':return {awake:true,supported:false,writable:false};
     case 'camera_auxiliary':return {alarm:{supported:false},light:{supported:false}};
     case 'start_camera':
      if(args.galleryId)fixture.detailPackets=[{state:'authenticated',evidence:{protocolId:4,route:'relay',controls:{talk:false,ptz:true}}},...(fixture.detailPackets??[])];
      return 'fixture-new-session';
     case 'read_camera':return fixture.detailPackets?.splice(0,fixture.detailReadBatch??1)??[];
     case 'stop_camera':return;
     case 'home_cards':return {homeId:home,generation,statuses:[],cards:home==='a'&&(!args.ids||args.ids.includes(airer.did))?[
      {did:airer.did,kind:'power',selected:false,enabled:true,reason:null,visible:true,highlight:false,binding:{siid:2,piid:1},action:'on',cardType:1},
     ]:[]};
     case 'account_profile':return {displayName:'测试账号'};
     case 'desktop_widget_support':return {supported:false,enabledDisplays:0,pins:[]};
     case 'desktop_frontend_idle':case 'app_update_result':case 'device_artwork':return null;
    }
   }else{
    switch(command){
     case 'focus_camera_view':return true;
     case 'monitor_detail_open':return {leaseId:'fixture-detail'};
     case 'camera_power':return {awake:true,supported:false,writable:false};
     case 'camera_auxiliary':return {alarm:{supported:false},light:{supported:false}};
     case 'monitor_detail_close':return;
    }
   }
   throw Error('Offline monitor fixture denied IPC: '+command);
  }
 };
 if(main&&(search.has('startup')||search.has('silent'))){
  desk.monitorSeparateWindow=!search.has('inline');
  settings.startupMonitor=true;
  settings.startupHome={scope,homeId:'a'};
 }
}

async function checkWindows(checks){
 const check=async(name,peer,expression)=>{
  const passed=!!await peer.evaluate(expression);
  checks.push({name,passed});
  if(!passed)throw Error(name);
 };
 const fullscreen=async(peer,expression)=>{
  await peer.call('Runtime.evaluate',{expression,userGesture:true,awaitPromise:true});
 };
 const detailViewports=[
  {viewport:[1280,720,1.5],size:[432,576],radius:'24px'},
  {viewport:[1120,630,1],size:[378,504],radius:'24px'},
  {viewport:[1080,648,1.5],size:[388.8,518.4],radius:'24px'},
  {viewport:[720,980,1.5],size:[588,784],radius:'24px'},
  {viewport:[719,720,1.5],size:[432,576],radius:'24px'},
  {viewport:[600,980,1.5],size:[552,736],radius:'24px'},
  {viewport:[599,720,1.5],size:[599,680],radius:'0px'},
 ];
 const setViewport=(peer,width,height,deviceScaleFactor=1.5)=>peer.call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor,mobile:false});
 const detailLayout=(peer,selector)=>peer.evaluate(`(async()=>{
  const page=document.querySelector(${JSON.stringify(selector)});
  await Promise.allSettled(page.getAnimations().map(animation=>animation.finished));
  const {left,top,right,bottom,width,height}=page.getBoundingClientRect();
  const frame=(page.closest('.monitor-wall')??page.parentElement).getBoundingClientRect();
  const {borderRadius,boxShadow}=getComputedStyle(page);
  return {width,height,borderRadius,boxShadow,withinViewport:left>=0&&top>=0&&right<=innerWidth&&bottom<=innerHeight,
   centered:Math.abs(left+right-frame.left-frame.right)<.1&&Math.abs(top+bottom-frame.top-frame.bottom)<.1,
   headerHeight:page.querySelector('.device-page-header').getBoundingClientRect().height,
   backdrop:getComputedStyle(page.parentElement).backgroundColor};
 })()`);
 const sameLayout=(actual,expected)=>Object.entries(expected).every(([key,value])=>
  typeof value==='number'?Math.abs(actual[key]-value)<.1:actual[key]===value);
 const verifyZoom=async(peer,selector,label)=>{
  const point=await peer.evaluate(`(() => {
   const host=document.querySelector(${JSON.stringify(selector)}),video=host.querySelector('video');
   const picture=video.parentElement,box=picture.getBoundingClientRect();
   const toolbar=host.querySelector('.camera-card-tools,.monitor-tile-tools');
   const x=box.left+box.width*.36,y=box.top+box.height*.40;
   window.zoomFixture={host,video,picture,toolbar,toolLeft:toolbar.offsetLeft,toolTop:toolbar.offsetTop,x,y,
    initialTransform:getComputedStyle(video).transform};
   return {x,y};
  })()`);
  const wheel=deltaY=>peer.call('Input.dispatchMouseEvent',{type:'mouseWheel',...point,deltaX:0,deltaY});
  await wheel(-300);
  await until(peer,'zoomFixture.picture.hasAttribute("data-camera-zoomed")');
  const anchoring=await peer.evaluate(`(() => {
   const {picture,video,toolbar,toolLeft,toolTop,x,y}=zoomFixture,box=picture.getBoundingClientRect();
   const scale=Number(picture.style.getPropertyValue('--camera-zoom'));
   const offset=axis=>parseFloat(picture.style.getPropertyValue('--camera-pan-'+axis));
   const anchorX=(x-box.left)*picture.clientWidth/box.width-picture.clientWidth/2;
   const anchorY=(y-box.top)*picture.clientHeight/box.height-picture.clientHeight/2;
   zoomFixture.pan=offset('x');
   return {scale,transform:getComputedStyle(video).transform,dx:offset('x')+anchorX*(scale-1),dy:offset('y')+anchorY*(scale-1),
    toolsFixed:toolbar.offsetLeft===toolLeft&&toolbar.offsetTop===toolTop};
  })()`);
  const anchored=anchoring.scale>1&&anchoring.transform!=='none'&&Math.abs(anchoring.dx)<1&&Math.abs(anchoring.dy)<1&&anchoring.toolsFixed;
  if(!anchored)console.error(JSON.stringify({zoom:label,anchoring}));
  await check(label+' zooms under the pointer and keeps the controls fixed',peer,String(anchored));
  const moved={x:point.x+25,y:point.y+10};
  await peer.call('Input.dispatchMouseEvent',{type:'mousePressed',...point,button:'left',buttons:1,clickCount:1});
  await peer.call('Input.dispatchMouseEvent',{type:'mouseMoved',...moved,button:'left',buttons:1});
  await peer.call('Input.dispatchMouseEvent',{type:'mouseReleased',...moved,button:'left',buttons:0,clickCount:1});
  await check(label+' supports dragging the zoomed picture',peer,
   'parseFloat(zoomFixture.picture.style.getPropertyValue("--camera-pan-x"))>zoomFixture.pan+4&&!zoomFixture.host.hasAttribute("data-camera-zoom-drag")');
  await wheel(800);
  const reset='!zoomFixture.picture.hasAttribute("data-camera-zoomed")&&getComputedStyle(zoomFixture.video).transform===zoomFixture.initialTransform';
  await until(peer,reset,15);
  await check(label+' zooms back to the original framing',peer,reset);
  await wheel(-300);
  await until(peer,'zoomFixture.picture.hasAttribute("data-camera-zoomed")');
 };
 const prepare=async(peer,label)=>{
  await peer.call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'no-preference'}]});
  await peer.call('Page.addScriptToEvaluateOnNewDocument',{source:`(${monitorFixture.toString()})(${JSON.stringify(label)})`});
 };
 const openSettings=async()=>{
  await client.evaluate('document.querySelector(".home-account").click()');
  await until(client,'!!document.querySelector(".account-menu-item")');
  await client.evaluate('[...document.querySelectorAll(".account-menu-item")].find(b=>b.textContent.includes("设置")).click()');
  await until(client,'!!document.querySelector("[data-focus-key=settings-nav-monitor]")');
  await client.evaluate('document.querySelector("[data-focus-key=settings-nav-monitor]").click()');
  await until(client,'!!document.querySelector("[data-focus-key=monitor-separate-window]")');
 };
 const switchHome=async(peer,id)=>{
  await until(peer,'!!document.querySelector(".monitor-home-trigger:enabled")');
  await peer.evaluate('document.querySelector(".monitor-home-trigger").click()');
  await peer.evaluate(`document.querySelector('.monitor-home-menu button[value="${id}"]').click()`);
 };
 const moveOverMonitorTitle=(peer,y)=>peer.call('Input.dispatchMouseEvent',{type:'mouseMoved',x:100,y});
 const windowedMonitorTitle=`(() => {
  const bar=document.querySelector('.desktop-titlebar'),wall=document.querySelector('.monitor-wall');
  const {height,bottom}=bar.getBoundingClientRect();
  const bounds=wall.getBoundingClientRect();
  return height>0&&getComputedStyle(bar).opacity==='1'&&bounds.top>=bottom
   &&Math.abs(bounds.width*9-bounds.height*16)<1
   &&Math.abs(bounds.left+bounds.right-innerWidth)<.1&&Math.abs(bounds.top+bounds.bottom-bottom-innerHeight)<.1;
 })()`;
 const fullscreenMonitorTitle=`(() => {
  const bar=document.querySelector('.desktop-titlebar'),wall=document.querySelector('.monitor-wall');
  const {top,bottom}=wall.getBoundingClientRect();
  return getComputedStyle(bar).display==='none'&&top===0&&bottom===innerHeight;
 })()`;
 const enterMonitorFullscreen=peer=>peer.evaluate('[...document.querySelectorAll(".desktop-monitor-action")].find(button=>button.textContent==="全屏").click()');
 const contact=async(peer,type,x,y)=>{
  await peer.call('Input.dispatchTouchEvent',{type:'touch'+type,touchPoints:type==='End'?[]:[{x,y,id:1}]});
  await delay(32);
 };
 const gesture=async(peer,selector,dx=0)=>{
  const [x,y]=await peer.evaluate(`(()=>{const r=document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();
   return [Math.round(r.left+r.width*.5),Math.round(r.top+r.height*.5)];})()`);
  await contact(peer,'Start',x,y);
  if(dx)for(let i=1;i<=4;i++)await contact(peer,'Move',x+dx*i/4,y);
  await contact(peer,'End');
 };
 const touchWall=async(peer,label)=>{
  await peer.call('Page.bringToFront');
  await peer.call('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:3});
  const tile='.monitor-tile:not([data-off-page])';
  await gesture(peer,tile);await gesture(peer,tile);
  await until(peer,'!!document.querySelector("[data-wall-fullscreen]")',15);
  await check(label+' double tap enters clean single fullscreen',peer,
    '!document.querySelector("[data-touch-tools],[data-wall-fullscreen][data-tools-active]")&&!document.querySelector(".monitor-wall-exit").offsetWidth');
  await gesture(peer,'[data-wall-fullscreen]');
  const exitTile='[data-wall-fullscreen] [aria-label="退出画面全屏"]';
  await until(peer,'!!document.querySelector("[data-wall-fullscreen][data-touch-tools]")',15);
  await delay(240);
  await gesture(peer,exitTile);
  await until(peer,'!document.querySelector("[data-wall-fullscreen]")',15);
  await gesture(peer,tile);await delay(580);
  await check(label+' full wall exposes touch exit after leaving one tile',peer,
    'document.querySelector(".monitor-wall-exit").offsetWidth>=40&&!!document.querySelector("[data-touch-tools]")');
  await gesture(peer,'.monitor-wall-exit');
  await until(peer,'!document.body.classList.contains("desktop-native-fullscreen")',15);
  await check(label+' touch exit restores window without closing the wall',peer,windowedMonitorTitle);
  await peer.call('Emulation.setTouchEmulationEnabled',{enabled:false});
 };
 const escapeMonitor=peer=>peer.call('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
 await client.evaluate(`localStorage.removeItem('mijia.last-home.v1:'+JSON.stringify(['cn','monitor-fixture-user']));
  for(const id of ['first','new','deferred','inline'])sessionStorage.removeItem('fixture-monitor-boot:'+id);`);
 await prepare(client,'main');
 await client.call('Emulation.setDeviceMetricsOverride',{width:1280,height:800,deviceScaleFactor:1,mobile:false});
 await client.call('Page.navigate',{url:address});
 await until(client,'document.querySelector(".home-title")?.textContent.includes("测试家庭 a")');
 await until(client,'!!document.querySelector(".home-monitor-card")');
 await client.call('Page.bringToFront');
 await client.call('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:3});
 await delay(280);
 const room=await client.evaluate('document.querySelector(".room-tab.active")?.nextElementSibling?.dataset.roomId');
 await gesture(client,'.device-grid > .device-card .device-card-open',-144);
 await delay(290);
 await check('swiping across a card selects the next tab without opening details',client,
   `!!${JSON.stringify(room)}&&document.querySelector(".room-tab.active").dataset.roomId===${JSON.stringify(room)}&&!document.querySelector(".device-page")`);
 await gesture(client,'.home-content',144);await delay(300);
 await check('swiping back restores whole home without a new household or control',client,
   'document.querySelector(".room-tab.active").dataset.roomId==="*"&&!monitorFixture.calls.some(c=>["set_property","do_action","change_monitor_order"].includes(c.command))');
 await client.call('Emulation.setTouchEmulationEnabled',{enabled:false});
 await check('the overview puts the camera shortcut beside the security count',client,
  'document.querySelector(".overview-section[data-section=security]")?.nextElementSibling?.matches(".home-monitor-card")&&document.querySelector(".overview-section[data-section=security] span").textContent==="1 路在线"');
 // Position, drag and resize checks exercise the user's freely arranged grid.
 await client.evaluate('document.querySelector(".overview-layout").click()');
 await until(client,'!!document.querySelector(".home-screen:not(.home-overview) .home-monitor-card")');
 await check('the first shortcut shows the current home camera count',client,
  'document.querySelector(".device-grid").firstElementChild.matches(".home-monitor-card")&&document.querySelector(".home-monitor-card").textContent==="摄像机全部摄像机(1)"');
 const shortcutSurface=await client.evaluate(`(async () => {
  const root=document.documentElement,original=root.dataset.theme;
  const shortcut=document.querySelector('.home-monitor-card'),device=document.querySelector('.device-grid > .device-card');
  const surfaces=[];
  for(const theme of ['light','dark']){
   root.dataset.theme=theme;
   const a=getComputedStyle(shortcut),b=getComputedStyle(device);
   void a.backgroundColor;
   await Promise.allSettled(shortcut.getAnimations().map(animation=>animation.finished));
   surfaces.push({theme,shortcut:[a.backgroundColor,a.borderRadius,a.color],device:[b.backgroundColor,b.borderRadius,b.color]});
  }
  if(original===undefined)delete root.dataset.theme;else root.dataset.theme=original;
  return surfaces;
 })()`);
 const surfaceMatched=shortcutSurface.every(({shortcut,device})=>shortcut[0]!=='rgba(0, 0, 0, 0)'&&shortcut.every((value,index)=>value===device[index]))&&shortcutSurface[0].shortcut[0]!==shortcutSurface[1].shortcut[0];
 if(!surfaceMatched)console.error('Shortcut card surface:',JSON.stringify(shortcutSurface));
 await check('the All Home monitor shortcut uses the shared device card surface in both themes',client,String(surfaceMatched));
 await check('the All Home shortcut shares typography, padding and artwork sizing with a medium card',client,`(() => {
  const shortcut=document.querySelector('.home-monitor-card'),device=document.querySelector('.device-grid > .device-card');
  const css=(node,selector)=>getComputedStyle(node.querySelector(selector));
  const art=shortcut.querySelector('.device-artwork svg'),image=art.querySelector(':scope > image'),box=art.viewBox.baseVal;
  return css(shortcut,'.device-card-content').padding===css(device,'.device-card-content').padding
   && css(shortcut,'strong').fontSize===css(device,'h3').fontSize
   && css(shortcut,'strong').fontWeight===css(device,'h3').fontWeight
   && css(shortcut,'.device-room').fontSize===css(device,'.device-room').fontSize
   && css(shortcut,'.device-artwork').width===css(device,'.device-artwork').width
   && art.matches('[data-icon-name="home:camera-group"][aria-hidden=true]')&&!!image
   && css(shortcut,'.device-artwork .icon').width===css(device,'.device-artwork .icon').width
   && css(shortcut,'.device-artwork .icon').height===css(device,'.device-artwork .icon').height
   && box.x===0&&box.y===0&&box.width===image.width.baseVal.value&&box.height===image.height.baseVal.value
   && !shortcut.querySelector('.original-right-chevron');
 })()`);
 const holdAndMoveMonitor=async()=>{
  const [from,to]=await client.evaluate(`['.home-monitor-card','[data-device-id=airer-a]'].map((selector,index)=>{
   const {x,y,width,height}=document.querySelector(selector).getBoundingClientRect();
   return {x:x+width*(index ? .75 : .5),y:y+height/2};
  })`);
  const send=(type,point,buttons)=>client.call('Input.dispatchMouseEvent',{type,...point,
   button:'left',buttons,clickCount:type==='mouseMoved'?0:1});
  await send('mousePressed',from,1);
  await until(client,'!!document.querySelector(".home-monitor-card.device-drag-ghost")',10);
  await send('mouseMoved',to,1);
  await until(client,'!!document.querySelector(".device-drop-preview:not([hidden])")',10);
  await send('mouseReleased',to,0);
  await until(client,'!document.querySelector(".home-monitor-card.device-drag-ghost")');
 };
 const monitorFirst='document.querySelector(".device-grid").firstElementChild.matches(".home-monitor-card")';
 const monitorLast='document.querySelector(".device-grid").lastElementChild.matches(".home-monitor-card")';
 const beforeDrag=await client.evaluate('monitorFixture.calls.length');
 await holdAndMoveMonitor();
 await check('holding and dragging the monitor card moves it in the draft without opening playback',client,
  monitorLast+`&&!!document.querySelector(".home-arrange-toolbar")&&!monitorFixture.calls.slice(${beforeDrag}).some(c=>["setCardLayout","open_detached_monitor"].includes(c.args.change?.operation??c.command))`);
 await client.evaluate('document.querySelector(".arrange-toolbar-button[aria-label=取消排列]").click()');
 await until(client,monitorFirst);
 await holdAndMoveMonitor();
 await client.evaluate('document.querySelector(".arrange-toolbar-button[aria-label=完成排列]").click()');
 await until(client,monitorLast+'&&monitorFixture.calls.some(c=>c.args.change?.homeMonitorPosition===2)');
 await check('committing the arrangement saves the monitor position alongside real device order',client,`(() => {
  const saved=monitorFixture.calls.find(c=>c.args.change?.operation==='setCardLayout')?.args.change;
  return saved?.roomId==='*'&&saved.homeMonitorPosition===2&&saved.deviceIds.join()==='camera-a,airer-a'
   && !document.querySelector('.home-monitor-card').hasAttribute('data-device-id');
 })()`);
 await check('the monitor card remains medium after rearranging',client,
  'document.querySelector(".home-monitor-card").dataset.cardSize==="medium"&&!document.querySelector(".home-arrange-toolbar")');
 await client.evaluate('window.galleryHome=document.querySelector(".home-screen");document.querySelector(".home-monitor-card").click()');
 await until(client,'!!document.querySelector(".camera-gallery .camera-card-play:enabled")');
 await check('the shortcut opens just the current household inside the main window without autoplay',client,
  'document.querySelector(".camera-gallery .device-page-title h2").textContent==="摄像机"&&document.querySelectorAll(".camera-gallery-slot").length===1&&!monitorFixture.calls.some(c=>["open_detached_monitor","start_camera","camera_card_preview_open","camera_gallery_open"].includes(c.command))');
 await check('the gallery uses the shared options glyph for its monitor shortcut',client,
  '!!document.querySelector(".camera-gallery [aria-label=打开独立监控窗口] [data-icon-name=more]")');
 await check('the camera list opens as a centered device dialog over the same home grid',client,`(async()=>{
  const panel=document.querySelector('.camera-gallery'),stage=panel.parentElement;
  await Promise.allSettled(panel.getAnimations().map(animation=>animation.finished));
  const box=panel.getBoundingClientRect(),backdrop=stage.getBoundingClientRect();
  return galleryHome===document.querySelector('.home-screen')&&galleryHome.inert&&panel.contains(document.activeElement)
   &&panel.matches('.device-page[role=dialog][aria-modal=true]')&&stage.matches('.device-stage')
   &&box.width<backdrop.width&&box.height<backdrop.height&&parseFloat(getComputedStyle(panel).borderRadius)>0
   &&Math.abs(box.left+box.right-backdrop.left-backdrop.right)<1&&Math.abs(box.top+box.bottom-backdrop.top-backdrop.bottom)<1;
 })()`);
 await client.evaluate('document.querySelector("[aria-label=返回首页]").click()');
 await until(client,'document.activeElement?.matches(".home-monitor-card")');
 await client.evaluate('document.querySelector(".home-monitor-card").click()');
 await until(client,'!!document.querySelector(".camera-gallery")');
 for(const type of ['mousePressed','mouseReleased']){
  await client.call('Input.dispatchMouseEvent',{type,x:8,y:400,button:'left',buttons:type==='mousePressed'?1:0,clickCount:1});
 }
 await until(client,'!document.querySelector(".camera-gallery")');
 await check('clicking outside the dialog returns focus to the home shortcut',client,
  'document.activeElement?.matches(".home-monitor-card")&&!document.querySelector(".home-screen").inert');
 await client.evaluate('document.querySelector(".home-monitor-card").dispatchEvent(new MouseEvent("contextmenu",{bubbles:true,cancelable:true,clientX:16,clientY:30}))');
 await client.evaluate('[...document.querySelectorAll(".device-context-menu [role=menuitem]")].find(b=>b.textContent==="仅在全屋隐藏").click()');
 await until(client,'!document.querySelector(".home-monitor-card")&&monitorFixture.calls.some(c=>c.args.change?.operation==="setHomeMonitorHidden")');
 await check('hiding the shortcut keeps camera devices visible',client,'!!document.querySelector(".device-grid>[data-device-id=camera-a]")');
 await client.evaluate('document.querySelector(".home-account").click()');
 await until(client,'!!document.querySelector(".account-menu-item")');
 await client.evaluate('[...document.querySelectorAll(".account-menu-item")].find(b=>b.textContent.includes("设置")).click()');
 await until(client,'!!document.querySelector("[data-focus-key=settings-nav-hidden]")');
 await client.evaluate('document.querySelector("[data-focus-key=settings-nav-hidden]").click()');
 await client.evaluate('document.querySelector("[data-focus-key=settings-list-homeHidden]").click()');
 await client.evaluate('document.querySelector("[data-focus-key=restore-home-monitor]").click()');
 await until(client,'monitorFixture.calls.some(c=>c.args.change?.operation==="setHomeMonitorHidden"&&!c.args.change.value)');
 await client.evaluate('document.querySelector("[data-focus-key=settings-back]").click()');
 await until(client,'!!document.querySelector(".home-monitor-card")');
 await check('hidden settings restore the All Home monitor shortcut',client,'!!document.querySelector(".home-monitor-card")');
 await check('restoring the hidden monitor card restores its saved position',client,monitorLast);
 await client.evaluate('document.querySelector(".device-grid>[data-device-id=camera-a]").dispatchEvent(new MouseEvent("contextmenu",{bubbles:true,cancelable:true,clientX:18,clientY:30}))');
 await until(client,'!!document.querySelector("[data-card-size-choice=large]:not([hidden]):enabled")');
 await client.evaluate('document.querySelector("[data-card-size-choice=large]").click()');
 await until(client,'!!document.querySelector(".camera-card-play:enabled")');
 await until(client,'!!document.querySelector("[data-device-id=airer-a] .device-shortcut")');
 const alignedEntries=`(() => {
  const entry=document.querySelector('.camera-card-entry').getBoundingClientRect();
  const power=document.querySelector('[data-device-id=airer-a] .device-shortcut').getBoundingClientRect();
  return Math.abs((entry.top+entry.bottom-power.top-power.bottom)/2)<0.5;
 })()`;
 await until(client,alignedEntries);
 await check('the camera entry and the adjacent airer power button share a horizontal centerline',client,alignedEntries);
 const typographyMatches=await client.evaluate(`(() => {
  const page=document.documentElement,previous=page.dataset.theme;
  const camera=document.querySelector('.camera-card-names'),airer=document.querySelector('[data-device-id=airer-a] .device-card-label');
  const sameType=(a,b)=>['fontSize','fontWeight','fontFamily','lineHeight'].every(key=>a[key]===b[key]);
  try {
   return ['light','dark'].every(theme=>{
    page.dataset.theme=theme;
    const room=getComputedStyle(camera.querySelector('.device-card-title')),name=getComputedStyle(camera.querySelector('.device-room'));
    const title=getComputedStyle(airer.querySelector('h3')),secondary=getComputedStyle(airer.querySelector('.device-room'));
    return sameType(room,title) && sameType(name,secondary) && room.color==='rgb(255, 255, 255)'
     && name.color==='rgb(226, 231, 235)' && room.textShadow==='none' && name.textShadow==='none';
   });
  } finally {
   if(previous===undefined)delete page.dataset.theme;else page.dataset.theme=previous;
  }
 })()`);
 await check('camera captions share card typography and use white and light gray over video without shadows in both themes',client,String(typographyMatches));
 await check('a large camera does not start before play',client,'!monitorFixture.calls.some(c=>c.command==="camera_card_preview_open")');
 const entryTint='rgba(255, 255, 255, 0.12)';
 await check('the camera entry has a translucent white pill and a forward chevron',client,`(() => {
  const entry=document.querySelector('.camera-card-entry'),style=getComputedStyle(entry);
  const arrow=entry.querySelector('.original-right-chevron');
  return style.backgroundColor===${JSON.stringify(entryTint)} && style.color==='rgb(255, 255, 255)' && style.opacity==='1'
   && parseFloat(style.borderTopLeftRadius)>=entry.offsetHeight/2 && entry.offsetWidth>entry.offsetHeight*1.6
   && entry.offsetHeight>=32 && parseFloat(style.fontSize)>=14
   && arrow && getComputedStyle(arrow).transform==='matrix(0, -1, 1, 0, 0, 0)';
 })()`);
 await check('the cover centers a white play glyph inside a larger translucent circle',client,`(() => {
  const button=document.querySelector('.camera-card-play'),box=button.getBoundingClientRect();
  const card=button.closest('.camera-card-preview').getBoundingClientRect(),glyph=button.querySelector('svg').getBoundingClientRect();
  const style=getComputedStyle(button);
  window.cameraCoverDiameter=box.height/card.height;
  return Math.abs(box.left+box.width/2-card.left-card.width/2)<1 && Math.abs(box.top+box.height/2-card.top-card.height/2)<1
   && Math.abs(box.width-box.height)<1 && cameraCoverDiameter>=0.29
   && style.borderRadius==='50%' && style.backgroundColor.startsWith('rgba(255, 255, 255, 0.') && style.color==='rgb(255, 255, 255)'
   && glyph.width>0 && glyph.width<box.width/2 && !!button.querySelector('svg path[fill=currentColor]');
 })()`);
 await client.evaluate('document.querySelector(".camera-card-play").click()');
 await until(client,'monitorFixture.calls.some(c=>c.command==="camera_card_preview_read")');
 await check('preview requests only the active camera and shows its loading spinner',client,
  'monitorFixture.calls.find(c=>c.command==="camera_card_preview_open").args.target.did==="camera-a"&&!!document.querySelector(".camera-card-preview[data-preview-state=loading] .camera-card-spinner:not([hidden])")&&!document.querySelector(".camera-card-status:not([hidden]),.camera-card-cancel")');
 if(fixturePath){
  const spinnerSize=await client.evaluate(`(() => {
   const style=getComputedStyle(document.querySelector('.camera-card-spinner'));
   return [parseFloat(style.width),parseFloat(style.height)];
  })()`);
  await client.evaluate('monitorFixture.previewPackets='+JSON.stringify(packets));
  await until(client,'!!document.querySelector(".camera-card-preview[data-preview-state=playing] video")',70);
  await check('a single-lens preview uses the full surface and has no inset',client,
   'document.querySelectorAll(".camera-card-preview video").length===1&&!document.querySelector(".camera-card-inset")');
  await check('live footage shows through the same camera entry tint',client,
   `getComputedStyle(document.querySelector(".camera-card-preview[data-preview-state=playing] .camera-card-entry")).backgroundColor===${JSON.stringify(entryTint)}`);
  await check('the centered loading ring is two thirds the pause button diameter',client,`(() => {
   const pause=getComputedStyle(document.querySelector('.camera-card-tools [aria-label=暂停播放]'));
   return Math.abs(parseFloat(pause.width)*2/3-${spinnerSize[0]})<1 && Math.abs(parseFloat(pause.height)*2/3-${spinnerSize[1]})<1;
  })()`);
  await check('sound, pause and fullscreen enlarge their glyphs within equal circular backgrounds',client,`(() => {
   const card=document.querySelector('.camera-card-preview'),buttons=[...card.querySelectorAll('.camera-card-tools button')];
   const diameter=buttons[0].getBoundingClientRect().height,ratio=diameter/card.getBoundingClientRect().height;
   const glyphRatios=[.48,.5,.46];
   return buttons.length===3 && ratio>=0.24 && ratio<cameraCoverDiameter && buttons.every((button,index)=>{
    const box=button.getBoundingClientRect(),glyph=button.querySelector('svg').getBoundingClientRect(),style=getComputedStyle(button);
    return Math.abs(box.width-diameter)<1 && Math.abs(box.height-diameter)<1 && style.borderRadius==='50%'
     && style.backgroundColor.startsWith('rgba(255, 255, 255, 0.') && style.color==='rgb(255, 255, 255)'
     && Math.abs(glyph.width-box.width*glyphRatios[index])<.5 && Math.abs(glyph.height-box.height*glyphRatios[index])<.5;
   });
  })()`);
  await check('the home camera overlay fades in and out while playback continues',client,
   cameraOverlayFades("card.dispatchEvent(new PointerEvent(hovered?'pointerenter':'pointerleave'))"));
  await fullscreen(client,'document.querySelector(".camera-card-tools [aria-label=全屏]").click()');
  await until(client,'document.fullscreenElement?.matches(".camera-card-preview")');
  await verifyZoom(client,'.camera-card-preview:fullscreen','the fullscreen camera card');
  await client.evaluate('document.exitFullscreen()');
  await until(client,'!document.fullscreenElement&&!zoomFixture.picture.hasAttribute("data-camera-zoomed")');
  await check('leaving card fullscreen clears its zoom and preserves its preview',client,
   '!zoomFixture.picture.hasAttribute("data-camera-zoomed")&&zoomFixture.video.readyState>=2&&!document.querySelector(".page-camera")');
  await client.evaluate('monitorFixture.holdAuxiliary=true;document.querySelector(".camera-card-entry").click()');
  await until(client,'typeof monitorFixture.releaseAuxiliary==="function"');
  await check('home camera entry shows the loader until the last camera property read completes',client,
   '!!document.querySelector(".device-page-opening .device-loading-dots")&&!document.querySelector(".page-camera")&&!!document.querySelector(".camera-card-preview[data-preview-state=playing]")&&!monitorFixture.calls.some(c=>c.command==="read_camera"||c.command==="camera_card_preview_adopt")');
  await client.evaluate('monitorFixture.releaseAuxiliary();delete monitorFixture.releaseAuxiliary');
  await until(client,'monitorFixture.calls.some(c=>c.command==="read_camera"&&c.args.sessionId==="fixture-adopted-session")');
  const blurredCover=`(() => {
   const card=document.querySelector('.camera-card-preview'),poster=card.querySelector('.camera-card-video>canvas');
   const blurredFrame=card.dataset.previewState==='paused' && poster && Math.max(poster.width,poster.height)<=20
    && getComputedStyle(poster).filter.startsWith('blur(');
   const defaultCover=card.dataset.previewState==='idle' && !poster && getComputedStyle(card.querySelector('.camera-card-shade')).filter.startsWith('blur(');
   return (blurredFrame||defaultCover)
    && !card.querySelector('video')
    && card.querySelector('.camera-card-tools').hidden && !card.querySelector('.camera-card-play').hidden
    && parseFloat(getComputedStyle(card.querySelector('.camera-card-play')).opacity)>0 && getComputedStyle(card.querySelector('.camera-card-header')).opacity==='1';
  })()`;
  await check('handoff keeps the original detail frame and shows a blurred cover on the card',client,
   blurredCover+' && document.querySelector(".camera-video-viewport .camera-handoff-frame")?.width>20 && monitorFixture.calls.filter(c=>c.command==="camera_card_preview_adopt").length===1 && !monitorFixture.calls.some(c=>c.command==="start_camera"||c.command==="camera_card_preview_close")');
  await client.evaluate('monitorFixture.detailPackets='+JSON.stringify(packets));
  await until(client,'!document.querySelector(".camera-video-viewport .camera-handoff-frame")&&!!document.querySelector(".device-stage[data-video-state=playing]")',70);
  await client.evaluate('document.querySelector(".page-camera .page-icon-button").click()');
  await until(client,'monitorFixture.calls.some(c=>c.command==="stop_camera"&&c.args.sessionId==="fixture-adopted-session")&&!document.querySelector(".page-camera")');
  await check('returning from details shows the blurred cover and play button',client,blurredCover);
  const replay=async()=>{
   await client.evaluate('monitorFixture.previewPackets='+JSON.stringify(packets)+';document.querySelector(".camera-card-play").click()');
   await until(client,'!!document.querySelector(".camera-card-preview[data-preview-state=playing] video")',70);
  };
  await replay();
  await client.evaluate('document.querySelector(".camera-card-tools [aria-label=暂停播放]").click()');
  await until(client,'monitorFixture.calls.some(c=>c.command==="camera_card_preview_close")');
  await client.evaluate('document.querySelector(".camera-card-preview").dispatchEvent(new PointerEvent("pointerleave"))');
  await check('manual pause releases the stream and shows the blurred cover and play button',client,blurredCover);
  await replay();
  await check('resuming the preview replaces the paused poster with live video',client,
   '!document.querySelector(".camera-card-video>canvas")&&!document.querySelector(".camera-card-tools").hidden');
  await client.evaluate('window.preBackgroundPreview=monitorFixture.calls.filter(c=>c.command==="camera_card_preview_open").length;monitorFixture.emit("desktop-action","background")');
  await until(client,'document.querySelector(".camera-card-preview").inert');
  await check('the background preview releases the renderer and keeps its cover',client,blurredCover);
  await client.evaluate('monitorFixture.previewPackets=[];monitorFixture.emit("desktop-action","show")');
  await until(client,'monitorFixture.calls.filter(c=>c.command==="camera_card_preview_open").length===preBackgroundPreview+1');
  await client.evaluate('monitorFixture.previewPackets='+JSON.stringify([{...packets[0],keyframe:false}]));
  await until(client,'monitorFixture.previewPackets.length===0');
  await check('foreground preview waits for the resumed stream keyframe',client,
   'document.querySelector(".camera-card-preview").dataset.previewState==="loading"&&!document.querySelector(".camera-secondary-viewport[data-video-state=playing]")');
  await client.evaluate('monitorFixture.previewPackets='+JSON.stringify(packets));
  await until(client,'!!document.querySelector(".camera-card-preview[data-preview-state=playing] video")',70);
 }else{
  await client.evaluate('monitorFixture.emit("desktop-action","background")');
  await until(client,'monitorFixture.calls.some(c=>c.command==="camera_card_preview_close")&&!!document.querySelector(".camera-card-preview[data-preview-state=idle]:not([hidden])")');
  await client.evaluate('monitorFixture.emit("desktop-action","show")');
  await until(client,'monitorFixture.calls.filter(c=>c.command==="camera_card_preview_open").length===2');
  await check('the foreground preview is waiting for new media on one replacement session',client,
   'document.querySelector(".camera-card-preview").dataset.previewState==="loading"');
 }
 await client.evaluate('window.beforeWakeCard=document.querySelector(".camera-card-preview");window.beforeWakeShell=beforeWakeCard.closest(".device-card");monitorFixture.emit("desktop-action","background");monitorFixture.emit("desktop-card-result",{homeId:"a",did:"camera-a",revision:1,result:null});');
 await until(client,'document.querySelector(".camera-card-preview").inert');
 await client.evaluate('monitorFixture.emit("desktop-action","show")');
 await until(client,'!document.querySelector(".camera-card-preview").inert');
 await check('foreground resource updates retain the camera and its grid card',client,
  'document.querySelector(".camera-card-preview")===beforeWakeCard&&beforeWakeCard.closest(".device-card")===beforeWakeShell');
 await client.evaluate('document.querySelector(".camera-card-entry").click()');
 await until(client,'!!document.querySelector(".app-shell > .device-stage > .page-camera")');
 const ordinaryLayouts=[];
 for(const {viewport} of detailViewports){
  await setViewport(client,...viewport);
  ordinaryLayouts.push(await detailLayout(client,'.app-shell > .device-stage > .page-camera'));
 }
 await setViewport(client,1280,800,1);
 await client.evaluate('document.querySelector(".page-camera .page-icon-button").click()');
 await until(client,'!document.querySelector(".page-camera")');
 await openSettings();
 await check('the independent window preference starts off',client,'document.querySelector("[data-focus-key=monitor-separate-window]").getAttribute("aria-checked")==="false"');
 await check('monitor settings starts with a separate dual-lens switch off',client,
  'document.querySelector("[data-focus-key=monitor-split-lenses]").getAttribute("aria-checked")==="false"&&document.querySelector("[data-focus-key=monitor-split-lenses]").closest(".settings-row").textContent==="双路分屏"');
 await client.evaluate('document.querySelector("[data-focus-key=monitor-separate-window]").click()');
 await until(client,'document.querySelector("[data-focus-key=monitor-mode]")?.disabled===false');
 await client.evaluate('document.querySelector("[data-focus-key=monitor-mode]").click()');
 await until(client,'document.querySelector("[data-focus-key=monitor-mode]")?.getAttribute("aria-checked")==="true"');
 await check('start preserves main settings and sends the current household to the detached window',client,
  'monitorFixture.calls.some(c=>c.command==="open_detached_monitor"&&c.args.target.homeId==="a")&&!monitorFixture.calls.some(c=>c.command==="monitor_window")&&!!document.querySelector(".settings-page")');

 const {targetId}=await client.call('Target.createTarget',{url:'about:blank'});
 const child=await connect((await pages(Number(process.env.FEEDBACK_CDP??9444))).find(page=>page.id===targetId));
 try{
  await child.call('Page.enable');
  const viewport=(...dimensions)=>setViewport(child,...dimensions);
  await viewport(1120,670);
  await prepare(child,'monitor-fixture');
  await child.call('Page.bringToFront');
  await child.call('Page.navigate',{url:address+'/monitor.html'});
  await until(child,'document.querySelector(".monitor-tile")?.dataset.did==="camera-a"&&monitorFixture.calls.some(c=>c.command==="read_monitor_all")');
  await check('a separate entry loads the same camera wall without booting the main application',child,
   'document.querySelector(".desktop-title-drag").textContent==="米家监控"&&monitorFixture.calls.some(c=>c.command==="create_monitor_all"&&c.args.dids.join()==="camera-a")&&!monitorFixture.calls.some(c=>["monitor_window","session","list_homes","select_home","application_settings"].includes(c.command))');
  await child.call('Page.bringToFront');
  await moveOverMonitorTitle(child,100);
  await check('the detached wall fills a 16:9 area below the visible title bar',child,
   `${windowedMonitorTitle}&&document.querySelector('.monitor-wall').getBoundingClientRect().width===innerWidth`);
  await viewport(1707,931);
  await check('a maximized-shaped monitor fills the available height and paints both side margins black',child,`(() => {
   const backdrop=document.body,backdropBounds=backdrop.getBoundingClientRect();
   const {left,top,right,bottom}=document.querySelector('.monitor-wall').getBoundingClientRect();
   const titleBottom=document.querySelector('.desktop-titlebar').getBoundingClientRect().bottom;
   return ${windowedMonitorTitle}&&left>0&&right<innerWidth&&top===titleBottom&&bottom===innerHeight
    &&backdropBounds.left===0&&backdropBounds.top===0&&backdropBounds.right>=innerWidth&&backdropBounds.bottom>=innerHeight
    &&getComputedStyle(backdrop).backgroundColor==='rgb(0, 0, 0)';
  })()`);
  await viewport(1120,670);
  await until(child,'document.querySelector(".monitor-tile").getBoundingClientRect().width===innerWidth');
  const toolbarVisible=`(() => {
   const tools=getComputedStyle(document.querySelector('.monitor-tile-tools'));
   return tools.visibility==='visible'&&tools.opacity==='1'&&tools.pointerEvents==='auto';
  })()`;
  const nameOpacity=`getComputedStyle(document.querySelector('.monitor-tile .monitor-name')).opacity`;
  const tilePointer=await child.evaluate(`(() => {
   const tile=document.querySelector('.monitor-tile').getBoundingClientRect();
   return {x:tile.left+tile.width/2,y:tile.top+tile.height/2};
  })()`);
  const moveOnTile=x=>child.call('Input.dispatchMouseEvent',{type:'mouseMoved',x,y:tilePointer.y});
  await moveOnTile(tilePointer.x);
  await until(child,`${toolbarVisible}&&${nameOpacity}==='1'`,10);
  await until(child,`getComputedStyle(document.querySelector('.monitor-tile-tools')).visibility==='hidden'`,25);
  await check('the camera toolbar and device name hide while the pointer still rests inside the picture',child,
   `document.querySelector('.monitor-tile').matches(':hover')&&!${toolbarVisible}&&${nameOpacity}==='0'`);
  await moveOnTile(tilePointer.x+5);
  await until(child,toolbarVisible,10);
  await check('moving inside the same picture restores its camera toolbar and device name',child,
   `${toolbarVisible}&&${nameOpacity}==='1'`);
  await moveOverMonitorTitle(child,12);
  await child.call('Input.dispatchKeyEvent',{type:'keyDown',key:'Tab',code:'Tab',windowsVirtualKeyCode:9});
  await child.evaluate(`document.querySelector('.monitor-tile').focus()`);
  await until(child,toolbarVisible,10);
  await check('keyboard focus keeps the camera toolbar available',child,
   `document.querySelector('.monitor-tile').matches(':focus-visible')&&${toolbarVisible}`);
  await child.evaluate('document.activeElement?.blur()');
  const toolbarHeight=height=>'Math.abs(document.querySelector(".monitor-tile-tools").getBoundingClientRect().height-'+height+')<0.5';
  await check('the detached camera toolbar is 40 CSS pixels high at 150% display scale',child,toolbarHeight(40));
  await viewport(1120,260);
  await until(child,'document.querySelector(".monitor-tile").getBoundingClientRect().width<=480&&'+toolbarHeight(36));
  await check('a wider window keeps the monitoring area centered at 16:9',child,windowedMonitorTitle);
  await check('narrow camera tiles use a 36-pixel toolbar even in a wide window',child,toolbarHeight(36));
  await viewport(720,500);
  await until(child,'innerWidth===720&&document.querySelector(".monitor-tile").getBoundingClientRect().width>480&&'+toolbarHeight(36));
  await check('the toolbar stays slim in a narrow window',child,toolbarHeight(36));
  await viewport(1120,650);
  await moveOverMonitorTitle(child,12);
  await moveOverMonitorTitle(child,100);
  await check('the detached title bar stays visible after the pointer leaves',child,windowedMonitorTitle);
  await check('the household selector remains in the detached title bar',child,
   'document.querySelector(".desktop-monitor-actions").lastElementChild.matches(".monitor-home-picker")');
  await check('the monitor title bar leaves the split preference in settings and gives the household menu space',child,`(() => {
   const trigger=document.querySelector('.monitor-home-trigger');
   trigger.click();
   const menu=document.querySelector('.monitor-home-menu'),gap=menu.getBoundingClientRect().top-trigger.getBoundingClientRect().bottom;
   trigger.click();
   return gap>=7&&gap<=9&&!document.querySelector('.monitor-lens-split');
  })()`);
  const changeSplit=async enabled=>{
   await client.evaluate('document.querySelector("[data-focus-key=monitor-split-lenses]").click()');
   await until(client,'monitorFixture.desk.monitorSplitLenses==='+enabled);
   await child.evaluate(`monitorFixture.desk.monitorSplitLenses=${enabled};monitorFixture.emit("desktop-monitor-split-lenses",${enabled})`);
  };
  await until(child,'!!document.querySelector(".camera-lens-swap:not([hidden])")');
  if(packets.length){
   await child.evaluate('monitorFixture.monitorPackets='+JSON.stringify({'camera-a':[...packets,...secondaryPackets]}));
   await until(child,'[...document.querySelectorAll(".camera-lens-deck video")].filter(video=>video.readyState>=2).length===2',70);
  }
  await child.evaluate(`(() => {
   const deck=document.querySelector('.camera-lens-deck');
   const primary=deck.querySelector('.camera-video-viewport video'),secondary=deck.querySelector('.camera-secondary-viewport video');
   monitorFixture.splitVideos={primary,secondary};
   deck.querySelector('.camera-lens-swap').click();
  })()`);
  await changeSplit(true);
  await until(child,'document.querySelector(".monitor-wall")?.dataset.columns==="2"&&!!document.querySelector(".monitor-secondary-tile video")');
  await check('dual lens split places the original primary and secondary players in side-by-side tiles',child,`(() => {
   const primary=document.querySelector('.monitor-tile[data-lens-id="0"]'),secondary=document.querySelector('.monitor-tile[data-lens-id="10"]');
   const left=primary.getBoundingClientRect(),right=secondary.getBoundingClientRect();
   return left.width>0&&left.top===right.top&&left.right<right.left&&left.width===right.width
    &&primary.querySelector('video')===monitorFixture.splitVideos.primary&&secondary.querySelector('video')===monitorFixture.splitVideos.secondary
    &&primary.querySelector('.monitor-name').textContent.endsWith('云台镜头')&&secondary.querySelector('.monitor-name').textContent.endsWith('固定镜头')
    &&primary.querySelector('.camera-lens-swap').hidden
    &&monitorFixture.calls.filter(c=>c.command==='create_monitor_all').length===1&&!monitorFixture.calls.some(c=>c.command==='stop_monitor_all');
  })()`);
  if(packets.length){
   await check('both lens videos stay decoded when moved into the grid',child,`(() => {
    const {primary,secondary}=monitorFixture.splitVideos;
    return primary.readyState>=2&&secondary.readyState>=2
     &&(!${!!process.env.MIJIA_OFFLINE_CAMERA_SECONDARY_TS}||primary.videoWidth!==secondary.videoWidth);
   })()`);
   await until(child,'!!document.querySelector(".monitor-secondary-tile button[aria-label=截图]:enabled")');
   await child.evaluate('document.querySelector(".monitor-secondary-tile button[aria-label=截图]").click()');
   await until(child,'monitorFixture.calls.some(c=>c.command==="monitor_screenshot")');
   await check('the secondary picture captures only its own frame in the existing scoped session',child,`(() => {
    const {secondary}=monitorFixture.splitVideos;
    const {args}=monitorFixture.calls.find(c=>c.command==='monitor_screenshot');
    const header=new DataView(Uint8Array.from(atob(args.png.slice(0,32)),byte=>byte.charCodeAt(0)).buffer);
    return args.target.did==='camera-a'&&args.target.viewerId==='fixture-group-1'&&header.getUint32(16)===secondary.videoWidth&&header.getUint32(20)===secondary.videoHeight;
   })()`);
   const secondaryRecord='.monitor-secondary-tile button[data-recording]';
   await until(child,`!!document.querySelector('${secondaryRecord}:enabled')`);
   await child.evaluate(`document.querySelector('${secondaryRecord}').click()`);
   await until(child,`document.querySelector('${secondaryRecord}')?.dataset.recording==='true'`).catch(async error=>{
    const recordState=await child.evaluate(`(() => {
     const tile=document.querySelector('.monitor-secondary-tile'),video=tile?.querySelector('video');
     return {requests:monitorFixture.calls.filter(c=>c.command==='monitor_command'&&c.args.operation.kind==='record').length,
      videoReady:video?.readyState,recording:tile?.querySelector('[data-recording]')?.dataset.recording,
      onPage:!tile?.hasAttribute('data-off-page'),stage:document.querySelector('.device-stage')?.dataset.videoState};
    })()`);
    throw Error(String(error)+' '+JSON.stringify(recordState));
   });
   await check('secondary recording selects its own lens, frame dimensions and existing session',child,`(() => {
    const {secondary}=monitorFixture.splitVideos;
    const {args}=monitorFixture.calls.find(c=>c.command==='monitor_command'&&c.args.operation.kind==='record');
    return args.target.did==='camera-a'&&args.target.viewerId==='fixture-group-1'&&args.operation.lensId===10
     &&args.operation.width===secondary.videoWidth&&args.operation.height===secondary.videoHeight
     &&!!document.querySelector('.monitor-secondary-tile .monitor-recording-mark:not([hidden])')
     &&document.querySelector('[data-lens-id="0"] button[data-recording]').disabled;
   })()`);
   await changeSplit(false);
   await check('split changes wait for the active lens recording to finish',child,
    '!!document.querySelector(".monitor-secondary-tile button[data-recording=true]:enabled")');
   await child.evaluate(`document.querySelector('${secondaryRecord}').click()`);
   await until(child,'!document.querySelector(".monitor-secondary-tile")&&monitorFixture.calls.some(c=>c.command==="monitor_command"&&c.args.operation.enabled===false)');
   await changeSplit(true);
   await until(child,'!!document.querySelector(".monitor-secondary-tile video")');
  }
  await viewport(580,440);
  await until(child,'innerWidth===580&&document.querySelector(".monitor-secondary-tile").getBoundingClientRect().right<=580');
  await check('two lenses remain within the monitor at a narrow window width',child,`(() => {
   const boxes=[...document.querySelectorAll('.monitor-tile')].map(tile=>tile.getBoundingClientRect());
   return boxes.length===2&&boxes[0].left>=0&&boxes[0].top===boxes[1].top&&boxes[0].right<boxes[1].left&&boxes[1].right<=innerWidth;
  })()`);
  await enterMonitorFullscreen(child);
  await until(child,'document.body.classList.contains("desktop-native-fullscreen")');
  await moveOverMonitorTitle(child,12);
  await check('detached fullscreen hides the entire title bar and fills the window',child,fullscreenMonitorTitle);
  await touchWall(child,'detached');
  await enterMonitorFullscreen(child);
  await until(child,'document.body.classList.contains("desktop-native-fullscreen")');
  await child.evaluate('document.querySelector(".monitor-secondary-tile button[aria-label=画面全屏]").click()');
  await check('secondary lens can fill the fullscreen wall independently',child,`(() => {
   const secondary=document.querySelector('.monitor-secondary-tile[data-wall-fullscreen]'),box=secondary?.getBoundingClientRect();
   return !!box&&box.width===innerWidth&&box.height===innerHeight&&document.querySelector('.monitor-tile[data-lens-id="0"]').inert;
  })()`);
  if(packets.length)await verifyZoom(child,'.monitor-secondary-tile[data-wall-fullscreen]','the fullscreen monitoring lens');
  await changeSplit(false);
  await check('a split preference change waits for the fullscreen lens',child,'!!document.querySelector(".monitor-secondary-tile[data-wall-fullscreen]")');
  await child.evaluate('document.querySelector(".monitor-secondary-tile button[aria-label=退出画面全屏]").click()');
  if(packets.length)await check('leaving the fullscreen monitoring lens clears only its zoom',child,
   '!zoomFixture.picture.hasAttribute("data-camera-zoomed")&&zoomFixture.video.readyState>=2');
  await escapeMonitor(child);
  await until(child,'!document.body.classList.contains("desktop-native-fullscreen")');
  await moveOverMonitorTitle(child,100);
  await check('Escape restores the detached title bar without hovering',child,windowedMonitorTitle);
  await until(child,'document.querySelector(".monitor-wall").dataset.columns==="1"&&!document.querySelector(".monitor-secondary-tile")');
  await check('merging the two pictures returns the same player and the previous inset selection',child,`(() => {
   const deck=document.querySelector('.camera-lens-deck');
   return deck.querySelector('.camera-secondary-viewport video')===monitorFixture.splitVideos.secondary
    &&deck.dataset.dual==='true'&&deck.dataset.primaryLens==='10'&&!deck.querySelector('.camera-lens-swap').hidden
    &&monitorFixture.calls.filter(c=>c.command==='create_monitor_all').length===1&&!monitorFixture.calls.some(c=>c.command==='stop_monitor_all');
  })()`);
  await viewport(...detailViewports[0].viewport);
  await child.evaluate(`monitorFixture.holdAuxiliary=true;
   document.querySelector('.monitor-tile').dispatchEvent(new MouseEvent('dblclick',{bubbles:true}));
   window.detailEntered=document.querySelector('.monitor-detail .device-page-opening')?.classList.contains('motion-page-enter');
  `);
  await until(child,'typeof monitorFixture.releaseAuxiliary==="function"');
  await check('monitor detail waits for camera controls while preserving the existing stream',child,
   '!!document.querySelector(".monitor-detail[open] .device-page-opening .device-loading-dots")&&!document.querySelector(".monitor-detail .page-camera")&&monitorFixture.calls.filter(c=>c.command==="create_monitor_all").length===1');
  await check('monitor detail opens with the shared device page animation',child,
   'detailEntered===!matchMedia("(prefers-reduced-motion: reduce)").matches');
  const loadingLayout=await detailLayout(child,'.monitor-detail .device-page-opening');
  await child.evaluate('monitorFixture.releaseAuxiliary();delete monitorFixture.releaseAuxiliary');
  await until(child,'!!document.querySelector(".monitor-detail[open] .page-camera")');
  const monitorLayouts=[];
  for(const view of detailViewports){
   await viewport(...view.viewport);
   monitorLayouts.push(await detailLayout(child,'.monitor-detail .page-camera'));
  }
  const matching=monitorLayouts.every((layout,index)=>{
   const {size:[width,height],radius}=detailViewports[index];
   return sameLayout(ordinaryLayouts[index],{width,height,borderRadius:radius,withinViewport:true})
    &&sameLayout(layout,ordinaryLayouts[index]);
  })&&sameLayout(loadingLayout,ordinaryLayouts[0]);
  if(!matching)console.error('Ordinary, monitor and loading layouts:',JSON.stringify({ordinaryLayouts,monitorLayouts,loadingLayout}));
  await check('both detail views use 80 percent height and a 3:4 ratio, and fill windows below 600 pixels',child,String(matching));
  await check('both detail views center below the title bar, including while the monitor detail is loading',child,
   String(loadingLayout.centered&&[...ordinaryLayouts,...monitorLayouts].every(layout=>layout.centered)));
  await viewport(720,1280);
  const tallLayout=await detailLayout(child,'.monitor-detail .page-camera');
  await check('a tall monitor window constrains the detail to the available width at the same 3:4 ratio',child,
   String(sameLayout(tallLayout,{withinViewport:true,centered:true,width:672,height:896})));
  await viewport(720,405);
  const compactLayout=await detailLayout(child,'.monitor-detail .page-camera');
  await check('a short monitor window keeps the detail card within reach and scrolls its content',child,
   `${sameLayout(compactLayout,{withinViewport:true,centered:true,width:243,height:324})}&&(() => {
    const scroll=document.querySelector('.monitor-detail .device-page-scroll');
    return scroll.clientHeight>0&&scroll.scrollHeight>scroll.clientHeight&&getComputedStyle(scroll).overflowY==='auto';
   })()`);
  await viewport(...detailViewports[0].viewport);
  await child.evaluate('monitorFixture.emit("desktop-native-state",{fullscreen:true,minimized:false,visible:true})');
  await until(child,fullscreenMonitorTitle);
  const fullscreenLayout=await detailLayout(child,'.monitor-detail .page-camera');
  await check('the detail card centers in the full image area when the title bar is hidden',child,
   String(sameLayout(fullscreenLayout,{withinViewport:true,centered:true,width:432,height:576})));
  await child.evaluate('monitorFixture.emit("desktop-native-state",{fullscreen:false,minimized:false,visible:true})');
  await until(child,windowedMonitorTitle);
  for(const type of ['mousePressed','mouseReleased']){
   await child.call('Input.dispatchMouseEvent',{type,x:8,y:200,button:'left',buttons:type==='mousePressed'?1:0,clickCount:1});
  }
  await until(child,'!document.querySelector(".monitor-detail[open]")');
  await check('the shared backdrop dismisses to the original monitoring player',child,
   'document.activeElement?.matches(".monitor-tile")&&document.querySelector(".monitor-tile .camera-secondary-viewport video")===monitorFixture.splitVideos.secondary');
  if(packets.length){
   await child.evaluate('document.querySelector(".monitor-quality-button").click();document.querySelector(".monitor-quality-menu [data-quality=hd]").click()');
   await until(child,'document.querySelector(".monitor-quality-button").textContent==="高清"&&!document.querySelector(".monitor-quality-button").disabled');
   await child.evaluate('monitorFixture.monitorFailures["camera-a"]={kind:"videoLensDisconnected",message:"中断",retryable:true}');
   await until(child,'monitorFixture.calls.some(c=>c.command==="retry_monitor_all"&&c.args.did==="camera-a")&&document.querySelector(".monitor-tile").dataset.revision==="2"');
   await child.evaluate('monitorFixture.monitorPackets='+JSON.stringify({'camera-a':tagged([...packets,...secondaryPackets],'hd')}));
   await until(child,'document.querySelector(".monitor-tile").dataset.playing==="true"');
   await check('a monitoring lens disconnect reopens one scoped camera with its saved quality',child,`(() => {
    const calls=monitorFixture.calls;
    return calls.filter(c=>c.command==='retry_monitor_all').length===1
     &&calls.filter(c=>c.command==='monitor_command'&&c.args.operation.kind==='quality').length===1
     &&calls.filter(c=>c.command==='create_monitor_all').length===1&&document.querySelector('.monitor-quality-button').textContent==='高清';
   })()`);
  }
  await viewport(1120,650);
  await child.call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  await moveOverMonitorTitle(child,100);
  await check('reduced motion keeps the detached title bar visible in a window',child,windowedMonitorTitle);
  await child.call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'no-preference'}]});
  await client.evaluate('document.querySelector("[data-focus-key=settings-back]").click()');
  await until(client,'!!document.querySelector(".home-title")');
  await client.evaluate('document.querySelector(".home-title").click()');
  await until(client,'[...document.querySelectorAll(".home-menu button")].some(b=>b.textContent.includes("测试家庭 b"))');
  await client.evaluate('[...document.querySelectorAll(".home-menu button")].find(b=>b.textContent.includes("测试家庭 b")).click()');
  await until(client,'document.querySelector(".home-title")?.textContent.includes("测试家庭 b")');
  await check('main household changes leave the original detached stream running',child,
   'monitorFixture.calls.filter(c=>c.command==="create_monitor_all").length===1&&!monitorFixture.calls.some(c=>c.command==="stop_monitor_all")');
  await child.evaluate('monitorFixture.connectionFailed=true');
  await until(child,'document.querySelector(".monitor-state>span")?.textContent==="无法连接摄像机。"');
  const wallPrompts=await child.evaluate(`(() => {
   const tile=document.querySelector('.monitor-tile');
   return [...tile.querySelectorAll('.monitor-state>span,.monitor-retry,.camera-state,.camera-retry,.camera-secondary-state')]
    .filter(node=>node.checkVisibility()&&node.textContent.trim()).map(node=>node.textContent);
  })()`);
  if(wallPrompts.join(',')!=='无法连接摄像机。,重新连接')console.error('Visible connection failure prompts:',wallPrompts);
  await check('a camera connection failure shows one message and one retry action on the wall',child,
   String(wallPrompts.join(',')==='无法连接摄像机。,重新连接'));
  await child.evaluate(`document.querySelector('.monitor-tile').dispatchEvent(new MouseEvent('dblclick',{bubbles:true}))`);
  await until(child,'!!document.querySelector(".monitor-detail[open] .page-camera")');
  await check('the camera detail still shows its own connection error and retry action',child,
   `(() => {
    const detail=document.querySelector('.monitor-detail');
    const state=detail.querySelector('.camera-video-overlay .camera-state'),retry=detail.querySelector('.camera-video-overlay .camera-retry');
    return state.textContent==='无法连接摄像机。'&&state.checkVisibility()&&retry.textContent==='重新连接'&&retry.checkVisibility();
   })()`);
  await child.evaluate('document.querySelector(".monitor-detail .page-icon-button").click()');
  await until(child,'!document.querySelector(".monitor-detail[open]")');
  await child.evaluate('monitorFixture.connectionFailed=false');
  await child.evaluate('monitorFixture.inUse=true');
  await until(child,'document.querySelector(".monitor-retry")?.textContent==="查看播放窗口"');
  await check('a camera playing elsewhere uses one accurate status instead of a second connection error',child,
   `(() => {
    const tile=document.querySelector('.monitor-tile');
    return tile.querySelector('.monitor-state>span').textContent==='摄像机正在另一个窗口播放'
     &&[...tile.querySelectorAll('.camera-state,.camera-retry,.camera-secondary-state')].every(node=>!node.checkVisibility());
   })()`);
  await child.evaluate('document.querySelector(".monitor-retry").click()');
  await until(child,'monitorFixture.calls.some(c=>c.command==="focus_camera_view")');
  await check('an occupied camera opens its existing viewer without another session',child,
   'monitorFixture.calls.filter(c=>c.command==="create_monitor_all").length===1&&monitorFixture.calls.find(c=>c.command==="focus_camera_view").args.did==="camera-a"');
  await child.evaluate('monitorFixture.inUse=false;monitorFixture.renew=true');
  await until(child,'monitorFixture.calls.some(c=>c.command==="read_monitor_all"&&c.args.viewerId==="fixture-group-2")');
  await check('a renewed login replaces the previous group without exposing the main window',child,
   'monitorFixture.calls.some(c=>c.command==="stop_monitor_all"&&c.args.viewerId==="fixture-group-1")&&monitorFixture.calls.filter(c=>c.command==="create_monitor_all").length===2');
  await child.evaluate('monitorFixture.singleLensHomeB=true;monitorFixture.emit("desktop-monitor-select-home","b")');
  await until(child,'document.querySelector(".monitor-tile")?.dataset.did==="camera-b"&&monitorFixture.calls.some(c=>c.command==="create_monitor_all"&&c.args.homeId==="b")');
  await check('an existing detached window accepts the shortcut household without changing the main home',child,
   'monitorFixture.calls.findLast(c=>c.command==="create_monitor_all").args.dids.join()==="camera-b"&&monitorFixture.calls.some(c=>c.command==="stop_monitor_all"&&c.args.viewerId==="fixture-group-2")&&!monitorFixture.calls.some(c=>c.command==="select_home")');
  await check('a single-lens household shows a single tile',child,
   '!document.querySelector(".monitor-secondary-tile")&&document.querySelectorAll(".monitor-tile").length===1');
  await child.evaluate('monitorFixture.emit("desktop-monitor-select-home",null)');
  await until(child,'document.querySelectorAll(".monitor-tile").length===2&&monitorFixture.calls.some(c=>c.command==="read_monitor_all"&&c.args.viewerId==="fixture-group-4")');
  await check('a detached window opened for one home can switch to the explicit all-home scope',child,
   'monitorFixture.calls.some(c=>c.command==="monitor_catalog"&&c.args.allHomes)&&monitorFixture.calls.findLast(c=>c.command==="create_monitor_all").args.allHomes===true&&document.querySelector(".monitor-home-trigger").textContent==="全部家庭"');
  await switchHome(child,'empty');
  await until(child,'!document.querySelector(".monitor-tile")&&!!document.querySelector(".monitor-empty:not([hidden])")');
  await switchHome(child,'a');
  await until(child,'monitorFixture.calls.some(c=>c.command==="read_monitor_all"&&c.args.viewerId==="fixture-group-5")');
  await child.evaluate('monitorFixture.loggedIn=false');
  await until(child,'monitorFixture.calls.some(c=>c.command==="plugin:window|close")');
  await child.evaluate('window.dispatchEvent(new PageTransitionEvent("pagehide"))');
  await until(child,'monitorFixture.calls.some(c=>c.command==="stop_monitor_all"&&c.args.viewerId==="fixture-group-5")');
  await delay(180);
  await check('expiry and close stop the detached group and dispose its tiles',child,'!document.querySelector(".monitor-tile")');
 }finally{
  child.close();
  await client.call('Target.closeTarget',{targetId});
  await client.call('Page.bringToFront');
 }
 await client.call('Page.navigate',{url:address+'/?startup&process=first'});
 await until(client,'document.querySelector(".home-title")?.textContent.includes("测试家庭 b")&&monitorFixture.calls.some(c=>c.command==="open_detached_monitor")');
 await check('configured startup monitors its saved home while restoring the main home independently',client,
  'monitorFixture.calls.find(c=>c.command==="open_detached_monitor").args.target.homeId==="a"&&!!monitorFixture.calls.find(c=>c.command==="open_detached_monitor").args.startupTicket&&monitorFixture.calls.filter(c=>c.command==="select_home").every(c=>c.args.homeId==="b")');
 await client.evaluate(`(() => {
  const f=monitorFixture;window.beforeMonitorExit=document.querySelector('.home-screen');
  f.emit('desktop-action','background');
  f.emit('desktop-resource-state',{version:1,revision:2,visible:false,monitorBackground:true});
  f.label=null;f.emit('desktop-monitor-window-changed',null);
  f.emit('desktop-action','open');
  f.emit('desktop-resource-state',{version:1,revision:3,visible:true,monitorBackground:false});
 })()`);
 await check('returning to the main window after exiting monitoring retains the home and does not reopen monitoring',client,`(async()=>{
  await new Promise(resolve=>setTimeout(resolve,150));
  return document.querySelector('.home-screen')===beforeMonitorExit&&monitorFixture.label===null
   &&monitorFixture.calls.filter(c=>c.command==='open_detached_monitor').length===1;
 })()`);
 await client.call('Page.reload');
 await until(client,'!window.beforeMonitorExit&&document.querySelector(".home-title")?.textContent.includes("测试家庭 b")&&document.querySelector(".home-screen")?.dataset.localPreferencesReady==="true"&&!!document.querySelector(".device-card")');
 await check('a replacement main document does not receive another startup monitor opening',client,
  '!monitorFixture.calls.some(c=>["open_detached_monitor","monitor_window","plugin:window|show"].includes(c.command))&&monitorFixture.label===null');
 await client.evaluate('monitorFixture.emit("desktop-action","monitor")');
 await until(client,'monitorFixture.label==="monitor-fixture"');
 await check('explicit monitoring can reopen after the startup ticket was consumed',client,
  'monitorFixture.calls.filter(c=>c.command==="open_detached_monitor").length===1&&!monitorFixture.calls.find(c=>c.command==="open_detached_monitor").args.startupTicket');
 await client.call('Page.navigate',{url:address+'/?startup&process=new'});
 await until(client,'monitorFixture.label==="monitor-fixture"&&!!document.querySelector(".device-card")');
 await check('a new app process honors the startup preference once',client,
  'monitorFixture.calls.filter(c=>c.command==="open_detached_monitor").length===1');
 await client.call('Page.navigate',{url:address+'/?startup&process=deferred&deferred'});
 await until(client,'typeof monitorFixture.releaseStartup==="function"&&!!document.querySelector(".device-card")');
 await client.evaluate('document.querySelector(".home-account").click();monitorFixture.releaseStartup()');
 await check('user navigation cancels a delayed automatic monitor opening',client,`(async()=>{
  await new Promise(resolve=>setTimeout(resolve,150));
  return monitorFixture.label===null&&!!document.querySelector('.account-menu')
   &&monitorFixture.calls.some(c=>c.command==='desktop_cancel_startup_monitor');
 })()`);
 await client.call('Page.navigate',{url:address+'/?startup&process=inline&inline'});
 await until(client,'!!document.querySelector(".monitor-wall .monitor-tile")');
 await check('inline startup claims its ticket before showing monitoring',client,
  'monitorFixture.calls.findIndex(c=>c.command==="desktop_claim_startup_monitor")<monitorFixture.calls.findIndex(c=>c.command==="create_monitor")&&monitorFixture.calls.find(c=>c.command==="desktop_claim_startup_monitor")?.args.ticket==="fixture-startup-ticket"');
 await client.call('Page.navigate',{url:address+'/?silent'});
 await until(client,'document.querySelector(".home-title")?.textContent.includes("测试家庭 b")&&monitorFixture.calls.some(c=>c.command==="home_preferences")');
 await check('silent startup suppresses both main window reveal and configured automatic monitoring',client,
  '!monitorFixture.calls.some(c=>["plugin:window|show","open_detached_monitor","monitor_window"].includes(c.command))');
 await client.evaluate('monitorFixture.emit("desktop-action","monitor")');
 await until(client,'monitorFixture.calls.some(c=>c.command==="open_detached_monitor")');
 await check('an explicit tray command can still open monitoring after silent startup',client,'monitorFixture.label==="monitor-fixture"');
 await client.call('Page.navigate',{url:address+'/?split-fixture'});
 await until(client,'document.querySelector(".home-title")?.textContent.includes("测试家庭 b")');
 await openSettings();
 await client.evaluate('document.querySelector("[data-focus-key=monitor-split-lenses]").click()');
 await until(client,'monitorFixture.desk.monitorSplitLenses===true');
 await until(client,'document.querySelector("[data-focus-key=monitor-mode]")?.disabled===false');
 await client.evaluate('document.querySelector("[data-focus-key=monitor-mode]").click()');
 await until(client,'monitorFixture.calls.some(c=>c.command==="read_monitor")');
 await switchHome(client,'a');
 await until(client,'monitorFixture.calls.some(c=>c.command==="create_monitor_all"&&c.args.homeId==="a")');
 await check('inline monitor switches homes without changing the main household',client,
  'document.querySelector(".monitor-tile")?.dataset.did==="camera-a"&&monitorFixture.calls.filter(c=>c.command==="select_home").every(c=>c.args.homeId==="b")');
 await client.evaluate('document.activeElement?.blur()');
 await moveOverMonitorTitle(client,100);
 await check('the inline monitor reserves space for its visible title bar',client,windowedMonitorTitle);
 await enterMonitorFullscreen(client);
 await until(client,'document.body.classList.contains("desktop-native-fullscreen")');
 await check('inline fullscreen hides the entire title bar and fills the window',client,fullscreenMonitorTitle);
 await touchWall(client,'inline');
 await enterMonitorFullscreen(client);
 await until(client,'document.body.classList.contains("desktop-native-fullscreen")');
 await escapeMonitor(client);
 await until(client,'!document.body.classList.contains("desktop-native-fullscreen")');
 await check('Escape restores the inline monitor title bar',client,windowedMonitorTitle);
 await until(client,'document.querySelector(".monitor-wall")?.dataset.columns==="2"&&!!document.querySelector(".monitor-secondary-tile video")');
 await check('the inline wall applies the saved split to one camera connection',client,`(() => {
  const tiles=[...document.querySelectorAll('.monitor-tile[data-lens-id]')];
  const actions=monitorFixture.calls;
  return tiles.map(tile=>tile.dataset.did).join()==='camera-a,camera-a'&&tiles.map(tile=>tile.dataset.lensId).join()==='0,10'
   &&actions.filter(call=>call.command==='create_monitor_all'&&call.args.homeId==='a').length===1
   &&!actions.some(call=>call.command==='open_detached_monitor')&&!document.querySelector('.monitor-lens-split');
 })()`);

 const widgetTab=(await client.call('Target.createTarget',{url:'about:blank'})).targetId;
 const widget=await connect((await pages(Number(process.env.FEEDBACK_CDP??9444))).find(page=>page.id===widgetTab));
 try{
  await widget.call('Page.enable');
  await widget.call('Page.bringToFront');
  await prepare(widget,'widget-fixture');
  await widget.call('Page.navigate',{url:address+'/widget.html'});
  await until(widget,'!!document.querySelector(".camera-card-play:enabled")');
  await check('the widget uses the shared camera card and maps its interactive regions',widget,
   '!!document.querySelector(".widget-placement .camera-card-preview[data-preview-state=idle]")&&monitorFixture.calls.some(c=>c.command==="desktop_widget_regions"&&c.args.regions.some(r=>r.kind==="control"))');
  const clippedCorners=`(() => {
   const card=document.querySelector('.widget-placement .device-card'),preview=card.querySelector('.camera-card-preview');
   const {left,top,right,bottom,width,height}=preview.getBoundingClientRect();
   const hit=(x,y)=>preview.contains(document.elementFromPoint(x,y));
   const frameStyle=getComputedStyle(preview),cardStyle=getComputedStyle(card);
   return frameStyle.clipPath==='inset(0px round '+cardStyle.borderTopLeftRadius+')'
    && frameStyle.borderTopLeftRadius==='0px' && cardStyle.backgroundColor==='rgba(0, 0, 0, 0)'
    && [[left+1,top+1],[right-1,top+1],[left+1,bottom-1],[right-1,bottom-1]].every(([x,y])=>!hit(x,y))
    && hit(left+width/2,top+height/2);
  })()`;
  await check('the desktop camera preview uses the card radius to clip all four corners',widget,clippedCorners);
  await widget.evaluate(`(() => {
   monitorFixture.emit('desktop-widget-hover',{widgetId:'camera-pin',controlId:null});
   const preview=document.querySelector('.camera-card-preview');
   for(let i=0;i<10;i++)preview.dispatchEvent(new PointerEvent('pointerleave'));
  })()`);
  await check('desktop camera tools follow the native card hover rather than synthetic pointer exits',widget,
   'document.querySelector(".camera-card-preview").hasAttribute("data-hover")');
  await widget.evaluate('monitorFixture.emit("desktop-widget-hover",{widgetId:null,controlId:null})');
  await check('the desktop camera hover clears after the native leave',widget,
   '!document.querySelector(".camera-card-preview").hasAttribute("data-hover")');
  await widget.evaluate('document.querySelector(".camera-card-play").click()');
  await until(widget,'monitorFixture.calls.some(c=>c.command==="camera_card_preview_read")');
  await check('a desktop preview is scoped to the pinned camera',widget,
   'monitorFixture.calls.some(c=>c.command==="camera_card_preview_open"&&c.args.widgetId==="camera-pin")&&!monitorFixture.calls.some(c=>c.command==="desktop_widget_open")');
  if(packets.length){
   await widget.evaluate('monitorFixture.previewPackets='+JSON.stringify([...packets,...secondaryPackets]));
   await until(widget,'!!document.querySelector(".camera-card-preview[data-preview-state=playing] .camera-card-frame")',70);
   await check('the pinned dual-lens camera shows only the pan-and-tilt camera in its large card',widget,
    `!!document.querySelector('.camera-card-preview [data-lens-id="0"] video')&&document.querySelectorAll('.camera-card-preview video').length===1&&!document.querySelector('.camera-card-inset')`);
   await check('decoded desktop video respects the rounded card clip',widget,clippedCorners);
   await check('desktop playback paints the video edge over transparent surfaces',widget,`(() => {
    const preview=document.querySelector('.camera-card-preview[data-preview-state=playing]');
    return [preview,preview.querySelector('.camera-secondary-viewport'),preview.querySelector('video')]
     .every(layer=>getComputedStyle(layer).backgroundColor==='rgba(0, 0, 0, 0)');
   })()`);
   await check('the decoded canvas paints true transparent corners and hides the raw video surface',widget,`(() => {
    const canvas=document.querySelector('.camera-card-frame'),{width,height}=canvas;
    const context=canvas.getContext('2d');
    const alpha=(x,y)=>context.getImageData(x,y,1,1).data[3];
    return alpha(0,0)===0&&alpha(width-1,0)===0&&alpha(0,height-1)===0&&alpha(width-1,height-1)===0
     &&alpha(Math.floor(width/2),Math.floor(height/2))===255
     &&getComputedStyle(document.querySelector('.camera-card-source')).opacity==='0';
   })()`);
   await check('the desktop camera overlay uses the same immediate fades',widget,
    cameraOverlayFades("monitorFixture.emit('desktop-widget-hover',{widgetId:hovered?'camera-pin':null,controlId:null})"));
   await check('the desktop overlay stays visible with a stationary pointer across native frames',widget,`(async()=>{
    const frame=await window.__TAURI_INTERNALS__.invoke('desktop_widget_snapshot');
    const camera=document.querySelector('.camera-card-preview');
    const tools=camera.querySelector('.camera-card-tools');
    monitorFixture.emit('desktop-widget-hover',{widgetId:'camera-pin',controlId:null});
    await Promise.all(tools.getAnimations().map(animation=>animation.finished));
    for(let revision=2;revision<=6;revision++){
     monitorFixture.emit('desktop-widget-host-state',{...frame,revision});
     camera.dispatchEvent(new PointerEvent('pointerleave'));
     await new Promise(resolve=>setTimeout(resolve,220));
     if(document.querySelector('.camera-card-preview')!==camera||!camera.hasAttribute('data-hover')
         ||camera.dataset.previewState!=='playing'||getComputedStyle(tools).opacity!=='1')return false;
    }
    return getComputedStyle(tools.querySelector('button')).pointerEvents==='auto';
   })()`);
   await check('desktop camera tool circles shrink while their glyphs keep the same size',widget,`(()=>{
    const tools=document.querySelector('.camera-card-tools');
    const measure=()=>[...tools.querySelectorAll(':scope > button')].map(button=>{
     const box=button.getBoundingClientRect(),glyph=button.querySelector('.icon').getBoundingClientRect();
     return {width:box.width,height:box.height,glyph:Math.max(glyph.width,glyph.height)};
    });
    const compact=measure();
    tools.style.setProperty('--camera-tool-button-scale','1');
    const original=measure();
    tools.style.removeProperty('--camera-tool-button-scale');
    return compact.length===3&&compact.every((box,index)=>box.width>0&&Math.abs(box.width-box.height)<.1
     &&Math.abs(box.width-original[index].width*.8)<.1&&Math.abs(box.glyph-original[index].glyph)<.1);
   })()`);
   await until(widget,`[...document.querySelectorAll('.camera-card-tools button')].every(button=>button.disabled||button.dataset.widgetControlId)`);
   await check('each playing desktop camera button keeps its own native hover across WebView exits',widget,`(async()=>{
    const tools=document.querySelector('.camera-card-tools');
    const buttons=[...tools.querySelectorAll('button:enabled')];
    if(buttons.length<2||new Set(buttons.map(button=>button.dataset.widgetControlId)).size!==buttons.length)return false;
    const [first,second]=buttons;
    const initial=getComputedStyle(first).backgroundColor;
    const hover=button=>monitorFixture.emit('desktop-widget-hover',{widgetId:'camera-pin',controlId:button?Number(button.dataset.widgetControlId):null});
    hover(first);
    await Promise.all(first.getAnimations().map(animation=>animation.finished));
    if(getComputedStyle(first).backgroundColor===initial)return false;
    for(let frame=0;frame<4;frame++){
     first.dispatchEvent(new PointerEvent('pointerleave'));
     first.dispatchEvent(new MouseEvent('mouseleave'));
     await new Promise(resolve=>setTimeout(resolve,70));
     if(!first.hasAttribute('data-widget-control-hover')||getComputedStyle(first).backgroundColor===initial)return false;
    }
    hover(second);
    if(first.hasAttribute('data-widget-control-hover')||!second.hasAttribute('data-widget-control-hover'))return false;
    hover(null);
    return !tools.querySelector('[data-widget-control-hover]')&&tools.closest('.camera-card-preview').hasAttribute('data-hover');
   })()`);
   await widget.evaluate(`(() => {
    monitorFixture.previewClosing=new Promise(resolve=>{monitorFixture.finishPreviewClose=resolve;});
    monitorFixture.widgetOpening=new Promise(resolve=>{monitorFixture.finishWidgetOpen=resolve;});
    const preview=document.querySelector('.camera-card-preview');
    monitorFixture.doubleClickPreview=()=>{
     for(let detail=1;detail<=2;detail++)preview.dispatchEvent(new MouseEvent('click',{bubbles:true,detail}));
    };
    for(let i=0;i<5;i++)monitorFixture.doubleClickPreview();
   })()`);
   await check('repeated desktop double clicks wait for one preview release before opening details',widget,
    'monitorFixture.calls.filter(c=>c.command==="camera_card_preview_close").length===1&&monitorFixture.calls.filter(c=>c.command==="camera_card_preview_open").length===1&&!monitorFixture.calls.some(c=>c.command==="desktop_widget_open")');
   await widget.evaluate('monitorFixture.finishPreviewClose()');
   await until(widget,'monitorFixture.calls.some(c=>c.command==="desktop_widget_open"&&c.args.widgetId==="camera-pin")');
   await widget.evaluate('for(let i=0;i<5;i++)monitorFixture.doubleClickPreview()');
   await check('the desktop preview remains paused until the one detail open completes',widget,
    'document.querySelector(".camera-card-preview[data-preview-state=paused] .camera-card-play").disabled&&monitorFixture.calls.filter(c=>c.command==="desktop_widget_open").length===1&&monitorFixture.calls.filter(c=>c.command==="camera_card_preview_open").length===1');
   await widget.evaluate('monitorFixture.finishWidgetOpen()');
   await until(widget,'!!document.querySelector(".camera-card-preview .camera-card-play:enabled")');
  }else{
   await widget.evaluate('document.querySelector(".camera-card-entry").click()');
   await until(widget,'monitorFixture.calls.some(c=>c.command==="desktop_widget_open"&&c.args.widgetId==="camera-pin")');
  }
  await widget.evaluate('monitorFixture.emit("desktop-resource-state",{version:1,revision:2,visible:true,visibleCards:[]})');
  await until(widget,'monitorFixture.calls.some(c=>c.command==="camera_card_preview_close")');
  await widget.evaluate('monitorFixture.emit("desktop-resource-state",{version:1,revision:3,visible:true,visibleCards:["camera-pin"]})');
  await until(widget,'!!document.querySelector(".camera-card-preview:is([data-preview-state=idle],[data-preview-state=paused]):not([hidden],[inert])")');
  await check('the restored desktop cover also respects the rounded clip',widget,clippedCorners);
  await check('pausing releases the live canvas and its decoder viewport',widget,
   '!document.querySelector(".camera-card-frame,.camera-card-source")');
  await until(widget,'monitorFixture.calls.some(c=>c.command==="desktop_widget_open"&&c.args.widgetId==="camera-pin")');
  await check('returning to the desktop card does not restart playback',widget,'monitorFixture.calls.filter(c=>c.command==="camera_card_preview_open").length===1');
  await widget.evaluate('monitorFixture.previewReleased=true;document.querySelector(".camera-card-play").click()');
  await until(widget,'monitorFixture.calls.filter(c=>c.command==="camera_card_preview_open").length===2&&!!document.querySelector(".camera-card-play:enabled")');
  await check('the detail reservation leaves the pin ready to play without a stale account error',widget,
   '!document.querySelector(".camera-card-preview[data-preview-state=error],.camera-card-status:not([hidden]),.camera-card-source")');
  await widget.evaluate('monitorFixture.previewReleased=false;monitorFixture.previewPackets=[];document.querySelector(".camera-card-play").click()');
  await until(widget,'monitorFixture.calls.filter(c=>c.command==="camera_card_preview_open").length===3');
  if(packets.length){
   await widget.evaluate('monitorFixture.previewPackets='+JSON.stringify(packets));
   await until(widget,'!!document.querySelector(".camera-card-preview[data-preview-state=playing] .camera-card-frame")',70);
  }
  await widget.evaluate('window.resumingPin=document.querySelector(".camera-card-preview");monitorFixture.emit("desktop-resource-state",{version:1,revision:9,visible:false})');
  await until(widget,'!document.querySelector(".camera-card-source")');
  await widget.evaluate('monitorFixture.previewPackets=[];monitorFixture.emit("desktop-resource-state",{version:1,revision:10,visible:true,visibleCards:["camera-pin"]})');
  await until(widget,'monitorFixture.calls.filter(c=>c.command==="camera_card_preview_open").length===4');
  await check('the visible desktop pin restores an active preview only once',widget,
   'document.querySelector(".camera-card-preview")===resumingPin&&resumingPin.dataset.previewState==="loading"&&!resumingPin.querySelector(".camera-card-frame")');
  if(packets.length){
   await widget.evaluate('monitorFixture.previewPackets='+JSON.stringify(packets));
   await until(widget,'!!document.querySelector(".camera-card-preview[data-preview-state=playing] .camera-card-frame")',70);
  }
 }finally{
  widget.close();await client.call('Target.closeTarget',{targetId:widgetTab});await client.call('Page.bringToFront');
 }

 await client.call('Page.navigate',{url:address});
 await until(client,'document.querySelector(".home-title")?.textContent.includes("测试家庭 b")&&document.querySelector(".home-screen")?.dataset.localPreferencesReady==="true"&&monitorFixture.calls.some(c=>c.command==="plugin:event|listen"&&c.args.event==="desktop-widget-open")');
 await client.evaluate(`(() => {
  monitorFixture.openPin=()=>monitorFixture.emit('desktop-widget-open',{homeId:'a',did:'camera-a'});
  for(let i=0;i<6;i++)monitorFixture.openPin();
 })()`);
 try{
  await until(client,'monitorFixture.calls.some(c=>c.command==="read_camera"&&c.args.sessionId==="fixture-new-session")');
 }catch(error){
  const opened=await client.evaluate(`({home:document.querySelector('.home-title')?.textContent,
   screen:document.querySelector('.page-camera')?.className,
   calls:monitorFixture.calls.map(({command})=>command).filter(command=>/home|camera|device_panel/.test(command)).slice(-24)})`);
  throw Error(`${error.message}. Desktop pin fixture: ${JSON.stringify(opened)}`,{cause:error});
 }
 await client.evaluate(`(() => {
  window.currentCameraStage=document.querySelector('.page-camera');
  for(let i=0;i<6;i++)monitorFixture.openPin();
 })()`);
 await check('duplicate pin opens reuse the same detail and do not restart its camera reader',client,`(() => {
  const count=(name)=>monitorFixture.calls.filter(c=>c.command===name).length;
  return !!currentCameraStage&&currentCameraStage===document.querySelector('.page-camera')
   &&monitorFixture.calls.filter(c=>c.command==='select_home'&&c.args.homeId==='a').length===1
   &&count('device_panel')===1&&count('start_camera')===1&&count('stop_camera')===0;
 })()`);
 await client.evaluate('document.querySelector(".page-camera .page-icon-button").click()');
 await until(client,'!document.querySelector(".page-camera")&&monitorFixture.calls.filter(c=>c.command==="stop_camera").length===1');
 await client.evaluate('monitorFixture.openPin()');
 await until(client,'monitorFixture.calls.filter(c=>c.command==="start_camera").length===2');
 await check('a later desktop open works again after returning from camera details',client,'!!document.querySelector(".page-camera")');
 await client.call('Page.navigate',{url:address});
 await until(client,'!!document.querySelector(".home-monitor-card")');
 if(!await client.evaluate('document.querySelector(".home-title").textContent.includes("测试家庭 a")')){
  await client.evaluate('document.querySelector(".home-title").click();document.querySelector("[data-focus-key=home-choice-a]").click()');
  await until(client,'document.querySelector(".home-title")?.textContent.includes("测试家庭 a")&&!!document.querySelector(".home-monitor-card")');
 }
 const changeGroup=async(label)=>{
  await client.evaluate('document.querySelector(".home-monitor-card").dispatchEvent(new MouseEvent("contextmenu",{bubbles:true,cancelable:true,clientX:110,clientY:90}))');
  await client.evaluate(`[...document.querySelectorAll(".device-context-menu [role=menuitem]")].find(b=>b.textContent===${JSON.stringify(label)}).click()`);
 };
 await client.evaluate('monitorFixture.excludeB=true;monitorFixture.missingB=true;monitorFixture.groupStart=monitorFixture.calls.length');
 await changeGroup('切换到全屋监控');
 await until(client,'document.querySelector(".home-monitor-card")?.textContent==="全屋监控全部摄像机"');
 await client.evaluate('document.querySelector(".home-monitor-card").click()');
 await until(client,'!!document.querySelector(".camera-gallery .button-secondary")&&document.querySelectorAll(".camera-gallery-slot").length===1');
 await check('a partial directory leaves the accessible household visible and offers retry',client,
  'document.querySelector(".camera-gallery-status").textContent.includes("部分家庭")&&document.querySelector(".camera-gallery .button-secondary").textContent==="重试"');
 await client.evaluate('monitorFixture.missingB=false;document.querySelector(".camera-gallery .button-secondary").click()');
 await until(client,'document.querySelectorAll(".camera-gallery .camera-card-play:enabled").length===3');
 await check('successful retry removes the retry button from the gallery',client,'!document.querySelector(".camera-gallery .button-secondary")&&document.querySelector(".camera-gallery-status").hidden');
 await check('manual all-home browsing includes deselected cameras with no background streams or wall preference changes',client,
  'document.querySelector(".camera-gallery .device-page-title h2").textContent==="全屋监控"&&[...document.querySelectorAll(".camera-gallery-section h3")].map(el=>el.textContent).join()==="测试家庭 a,测试家庭 b"&&!monitorFixture.calls.slice(monitorFixture.groupStart).some(c=>["camera_gallery_open","start_camera","camera_card_preview_open","open_detached_monitor","create_monitor_all","change_monitor_selection"].includes(c.command)||c.args.change?.operation==="setMonitorAllHomes")');
 await check('each dual-lens camera gets two full-width, labeled preview cards in the same household',client,`(() => {
  const groups=document.querySelector('.camera-gallery-groups').getBoundingClientRect();
  const slots=[...document.querySelectorAll('.camera-gallery-slot')],rects=slots.map(node=>node.getBoundingClientRect());
  return slots.length===3&&rects.every((rect,index)=>Math.abs(rect.width-groups.width)<1&&(!index||rect.top>rects[index-1].bottom))
   &&slots[1].parentElement===slots[2].parentElement
   &&slots[1].dataset.lensId==='0'&&slots[1].textContent.includes('云台镜头')
   &&slots[2].dataset.lensId==='10'&&slots[2].textContent.includes('固定镜头')&&!document.querySelector('.camera-card-inset');
 })()`);
 await client.call('Emulation.setDeviceMetricsOverride',{width:500,height:750,deviceScaleFactor:1.5,mobile:false});
 await check('camera cards retain their video ratio and fit the narrow gallery',client,`(() => {
  const page=document.querySelector('.camera-gallery .device-page-scroll'),box=page.querySelector('.camera-gallery-slot').getBoundingClientRect();
  return page.scrollWidth<=page.clientWidth && Math.abs(box.width/box.height-16/9)<.01;
 })()`);
 await client.evaluate(`window.remoteMain=document.querySelector('.camera-gallery-slot[data-lens-id="0"] .camera-card-preview');
  window.remoteCard=document.querySelector('.camera-gallery-slot[data-lens-id="10"] .camera-card-preview');remoteCard.scrollIntoView();`);
 await until(client,'!remoteCard.querySelector(".camera-card-play").disabled');
 await client.evaluate('remoteCard.querySelector(".camera-card-play").click();remoteMain.querySelector(".camera-card-play").click()');
 await until(client,'monitorFixture.calls.some(c=>c.command==="camera_card_preview_read")');
 await check('remote playback acquires the original camera and household without changing the home selection',client,`(() => {
  const calls=monitorFixture.calls.slice(monitorFixture.groupStart),member=calls.find(c=>c.command==='camera_gallery_open')?.args,target=calls.find(c=>c.command==='camera_card_preview_open')?.args.target;
  return member?.scope==='monitor-fixture-account'&&target?.galleryId&&target.did===member.did&&target.homeId===member.homeId&&member.homeId==='b'&&member.generation===55
   &&calls.find(c=>c.command==='camera_card_preview_open').args.allLenses&&!calls.some(c=>c.command==='select_home');
 })()`);
 if(packets.length){
  await client.evaluate('monitorFixture.previewPackets='+JSON.stringify(tagged([...secondaryPackets,...packets],'sd')));
  const dualReady='[remoteMain,remoteCard].every(card=>card.dataset.previewState==="playing"&&card.querySelector("video")?.readyState>=2)';
  await until(client,dualReady,70);
  await check('two gallery cards play the two verified lenses over one device session',client,`(() => {
   const main=remoteMain.querySelector('[data-lens-id="0"] video');
   const fixed=remoteCard.querySelector('[data-lens-id="10"] video');
   const calls=monitorFixture.calls.slice(monitorFixture.groupStart);
   return main?.videoWidth>0&&fixed?.videoWidth>0&&(!${!!secondaryPath}||main.videoWidth!==fixed.videoWidth)
    &&[remoteMain,remoteCard].every(card=>card.querySelectorAll('video').length===1)
    &&calls.filter(c=>c.command==='camera_card_preview_open').length===1&&!calls.some(c=>c.command==='start_camera');
  })()`);
  await client.evaluate(`window.fixedVideo=remoteCard.querySelector('video');remoteMain.querySelector('[aria-label=暂停播放]').click();`);
  await check('pausing the pan-and-tilt card leaves the fixed card playing from the original connection',client,
   'remoteMain.dataset.previewState==="paused"&&!!remoteMain.querySelector(".camera-card-poster")&&remoteCard.dataset.previewState==="playing"&&remoteCard.querySelector("video")===fixedVideo&&!monitorFixture.calls.slice(monitorFixture.groupStart).some(c=>c.command==="camera_card_preview_close")');
  await client.evaluate('remoteMain.querySelector(".camera-card-play").click()');
  await until(client,'!!remoteMain.querySelector("video")');
  await client.evaluate('monitorFixture.previewPackets='+JSON.stringify(packets));
  await until(client,dualReady,70);
  const unavailable={state:'lens-unavailable',lensId:0,streamRevision:0,
   error:{kind:'videoFrameTimeout',message:'无法连接摄像机，请检查摄像机的网络连接后再试。',retryable:true}};
  await client.evaluate('monitorFixture.previewPackets='+JSON.stringify([unavailable]));
  await until(client,'remoteMain.dataset.previewState==="loading"');
  await check('a lost pan-and-tilt stream does not interrupt the fixed lens or release the shared connection',client,
   'remoteCard.dataset.previewState==="playing"&&remoteCard.querySelector("video").readyState>=2&&!monitorFixture.calls.slice(monitorFixture.groupStart).some(c=>c.command==="camera_card_preview_close")');
  await client.evaluate('monitorFixture.previewPackets='+JSON.stringify(tagged(packets,'sd',1)));
  await until(client,dualReady,70);
  await check('a recovered lens returns from its own keyframe without reopening the shared camera',client,
   'monitorFixture.calls.slice(monitorFixture.groupStart).filter(c=>c.command==="camera_card_preview_open").length===1&&remoteCard.querySelector("video")===fixedVideo');
  const failedLens={state:'error',lensId:0,streamRevision:1,
   error:{kind:'videoProtocolUnsupported',message:'fixture-secret',retryable:false,cameraDiagnostic:{stage:'negotiation',protocolId:6}}};
  await client.evaluate('monitorFixture.previewPackets='+JSON.stringify([failedLens]));
  await until(client,'remoteMain.dataset.previewState==="error"');
  await check('gallery card displays the protocol number in the video status',client,
   'remoteMain.querySelector(".camera-card-status").textContent==="视频传输协议尚未接入（协议 6）。"');
  await check('connection failure text and the play button fit below the header at both regular and compact card sizes',client,`(() => {
   const slot=remoteMain.closest('.camera-gallery-slot'),status=remoteMain.querySelector('.camera-card-status');
   const fit=()=>{
    const card=remoteMain.getBoundingClientRect(),header=remoteMain.querySelector('.camera-card-header').getBoundingClientRect();
    const error=status.getBoundingClientRect(),play=remoteMain.querySelector('.camera-card-play').getBoundingClientRect();
    return status.checkVisibility()&&error.width>0&&error.top>=header.bottom-.5&&play.top>=header.bottom-.5
     &&error.left>=card.left&&error.right<=card.right&&Math.max(error.bottom,play.bottom)<=card.bottom;
   };
   const regular=fit();
   slot.style.width='210px';slot.style.height='96px';
   const compact=fit()&&getComputedStyle(remoteMain.querySelector('.camera-card-center')).flexDirection==='row';
   slot.style.removeProperty('width');slot.style.removeProperty('height');
   return regular&&compact;
  })()`);
  await client.evaluate('remoteMain.querySelector(".camera-card-play").click()');
  await until(client,'!!remoteMain.querySelector("video")');
  await client.evaluate('monitorFixture.previewPackets='+JSON.stringify(tagged(packets,'sd',2)));
  await until(client,dualReady,70);
  try{
   await client.evaluate(`window.originalGalleryTimeout=window.setTimeout;
    window.galleryDeadlines=0;
    window.setTimeout=(callback,delay,...args)=>{
     if(delay===18000){galleryDeadlines++;return originalGalleryTimeout(callback,700,...args);}
     return originalGalleryTimeout(callback,delay,...args);
    };
    monitorFixture.previewPackets=${JSON.stringify([{...unavailable,streamRevision:2}])};`);
   await until(client,'remoteMain.dataset.previewState==="loading"&&galleryDeadlines===1');
   await client.evaluate('monitorFixture.previewPackets='+JSON.stringify([{...unavailable,streamRevision:2}]));
   await until(client,'monitorFixture.previewPackets.length===0');
   await until(client,'remoteMain.dataset.previewState==="error"');
   await check('a shared gallery preview ends one bounded wait and preserves its sibling and manual play',client,
    'galleryDeadlines===1&&remoteCard.dataset.previewState==="playing"&&remoteCard.querySelector("video")===fixedVideo&&!remoteMain.querySelector(".camera-card-play").disabled&&monitorFixture.calls.slice(monitorFixture.groupStart).filter(c=>c.command==="camera_card_preview_open").length===1');
  }finally{
   await client.evaluate('window.setTimeout=originalGalleryTimeout');
  }
  await client.evaluate('remoteMain.querySelector(".camera-card-play").click()');
  await until(client,'!!remoteMain.querySelector("video")');
  await client.evaluate('monitorFixture.previewPackets='+JSON.stringify(tagged(packets,'sd',3)));
  await until(client,dualReady,70);
  const scroll='.camera-gallery .device-page-scroll';
  await client.evaluate(`(() => {
   const list=document.querySelector('${scroll}');
   window.galleryVideo=remoteCard.querySelector('video');
   window.galleryReadCount=monitorFixture.calls.filter(c=>c.command==='camera_card_preview_read').length;
   list.style.maxHeight='130px';
   list.scrollTop=0;
  })()`);
  await until(client,'monitorFixture.calls.filter(c=>c.command==="camera_card_preview_read").length>=galleryReadCount+4',12);
  await check('a live camera keeps its player and continues reading outside the gallery scroll viewport',client,`(() => {
   const list=document.querySelector('${scroll}');
   return remoteCard.getBoundingClientRect().top>=list.getBoundingClientRect().bottom
    &&remoteCard.dataset.previewState==='playing'&&remoteCard.querySelector('video')===galleryVideo
    &&!monitorFixture.calls.slice(monitorFixture.groupStart).some(c=>c.command==='camera_card_preview_close');
  })()`);
  await client.evaluate(`document.querySelector('${scroll}').style.removeProperty('max-height');remoteCard.scrollIntoView({block:'nearest'});`);
  await fullscreen(client,'remoteCard.querySelector(".camera-card-tools [aria-label=全屏]").click()');
  await until(client,'document.fullscreenElement===remoteCard');
  await client.evaluate('remoteCard.querySelector(".camera-card-quality").click();remoteCard.querySelector(".camera-quality-dialog [data-quality=uhd]").click()');
  await until(client,'remoteCard.querySelector(".camera-card-quality").textContent==="超清"&&!remoteCard.querySelector(".camera-card-quality").disabled');
  await client.evaluate('monitorFixture.previewPackets='+JSON.stringify(tagged(secondaryPackets,'uhd',1)));
  await until(client,'monitorFixture.previewStarts.filter(start=>start.did==="camera-b").length===2&&monitorFixture.previewStarts.at(-1).quality==="uhd"',40);
  await client.evaluate('monitorFixture.previewPackets='+JSON.stringify(tagged([...secondaryPackets,...packets],'uhd')));
  await until(client,dualReady,70);
  await check('Ultra fallback opens once using the saved choice and labels the confirmed low stream as smooth',client,`(() => {
   const calls=monitorFixture.calls.slice(monitorFixture.groupStart);
   return document.fullscreenElement===remoteCard&&remoteCard.querySelector('.camera-card-quality').textContent==='流畅'
    &&calls.filter(c=>c.command==='camera_card_preview_quality').length===1&&calls.filter(c=>c.command==='camera_card_preview_open').length===2;
  })()`);
  await client.evaluate('document.exitFullscreen()');
  await until(client,'!document.fullscreenElement');
 }
 await client.evaluate('monitorFixture.detailTakeover=monitorFixture.calls.length;monitorFixture.holdAuxiliary=true;remoteCard.querySelector(".camera-card-entry").click()');
 await until(client,'typeof monitorFixture.releaseAuxiliary==="function"');
 await check('the cross-home camera sheet waits for its scoped properties behind a loading animation',client,
  '!!document.querySelector(".camera-gallery-shell .device-page-opening .device-loading-dots")&&!document.querySelector(".camera-gallery-shell .page-camera")&&monitorFixture.calls.findLast(c=>c.command==="camera_auxiliary")?.args.homeId==="b"');
 await client.evaluate('monitorFixture.releaseAuxiliary();delete monitorFixture.releaseAuxiliary');
 await until(client,'!!document.querySelector(".camera-gallery-shell .page-camera")&&monitorFixture.calls.some(c=>c.command==="read_camera"&&c.args.homeId==="b"&&!!c.args.galleryId)');
 await check('camera details replace the list in the same modal with one visible backdrop',client,
  'document.querySelector(".home-screen").inert&&document.querySelector(".camera-gallery").parentElement.hidden&&[...document.querySelectorAll(".camera-gallery-shell>.device-stage")].filter(stage=>stage.getClientRects().length).length===1');
 await check('detail and preview use the same home-scoped camera session',client,`(() => {
  const calls=monitorFixture.calls.slice(monitorFixture.groupStart);
  const preview=calls.findLast(c=>c.command==='camera_card_preview_open').args;
  const takeover=monitorFixture.calls.slice(monitorFixture.detailTakeover);
  return !takeover.some(c=>c.command==='camera_gallery_open')&&takeover.filter(c=>c.command==='read_camera').every(c=>c.args.galleryId===preview.target.galleryId&&c.args.did===preview.target.did)&&
    ${packets.length?'takeover.some(c=>c.command==="camera_card_preview_adopt"&&c.args.id===preview.id)&&!takeover.some(c=>c.command==="start_camera")':'takeover.some(c=>c.command==="start_camera")'};
 })()`);
 await check('opening the fixed-lens card puts that lens first without saving a new global preference',client,
  'document.querySelector(".camera-gallery-shell .camera-lens-deck").dataset.primaryLens==="10"&&!monitorFixture.calls.slice(monitorFixture.groupStart).some(c=>c.command==="camera_gallery_lens"&&c.args.lensId!==undefined)');
 if(packets.length){
  await check('the retained frame appears inside the fixed-lens view only',client,
   `!!document.querySelector('.camera-gallery-shell [data-lens-id="10"]>.camera-handoff-frame')&&!document.querySelector('.camera-gallery-shell .camera-video-viewport>.camera-handoff-frame')`);
  await client.evaluate('monitorFixture.detailPackets='+JSON.stringify(packets));
  await until(client,'document.querySelector(".camera-gallery-shell .camera-video-viewport video")?.readyState>=2',70);
  await check('the pan-and-tilt lens cannot replace the fixed-lens handoff frame',client,
   `!!document.querySelector('.camera-gallery-shell [data-lens-id="10"]>.camera-handoff-frame')`);
  await client.evaluate('monitorFixture.detailPackets='+JSON.stringify(secondaryPackets));
  await until(client,'!document.querySelector(".camera-gallery-shell .camera-handoff-frame")',70);
 }
 await until(client,'!!document.querySelector(".page-camera .camera-ptz-direction:enabled")');
 await client.evaluate('[...document.querySelectorAll(".page-camera button")].find(b=>b.textContent==="云台控制"||b.getAttribute("aria-label")==="云台控制").click();document.querySelector(".camera-ptz-direction[data-direction=right]").click()');
 await check('camera controls route the requested operation to the remote camera only',client,`(() => {
  const calls=monitorFixture.calls.slice(monitorFixture.groupStart),ops=calls.filter(c=>c.command==='camera_command'&&c.args.operation.kind==='ptz');
  return ops.length===1&&ops[0].args.did==='camera-b'&&ops[0].args.homeId==='b'&&ops[0].args.operation.direction==='right'&&
   ops[0].args.galleryId===calls.findLast(c=>c.command==='camera_card_preview_open').args.target.galleryId;
 })()`);
 await client.evaluate('document.querySelector(".page-camera .page-icon-button").click()');
 await until(client,'!document.querySelector(".page-camera")&&monitorFixture.calls.some(c=>c.command==="camera_gallery_close")');
 await check('closing details returns to the same paused camera card',client,
  'remoteCard.isConnected&&!remoteCard.inert&&!remoteCard.querySelector("video")&&document.activeElement===remoteCard.querySelector(".camera-card-entry")');
 if(packets.length)await check('each lens returns to its own paused card and blurred poster',client,
  '[remoteMain,remoteCard].every(card=>card.dataset.previewState==="paused"&&card.querySelectorAll(".camera-card-poster").length===1&&!card.querySelector(".camera-secondary-viewport"))');
 await client.evaluate(`monitorFixture.detailPackets=[];monitorFixture.detailReadBatch=12;
  monitorFixture.coldDetail=monitorFixture.calls.length;remoteCard.querySelector('.camera-card-entry').click();`);
 await until(client,`monitorFixture.calls.slice(monitorFixture.coldDetail).some(call=>call.command==='read_camera'&&call.args.sessionId==='fixture-new-session')
  &&document.querySelector('.camera-gallery-shell .camera-lens-deck')?.dataset.dual==='true'`);
 await check('both detail lenses show the same three-dot loading indicator before either frame arrives',client,`(() => {
  const deck=document.querySelector('.camera-gallery-shell .camera-lens-deck');
  const indicators=[...deck.querySelectorAll('.camera-connect-dots')];
  return indicators.length===2&&indicators.every(dots=>dots.checkVisibility()&&dots.children.length===3&&!!dots.getAttribute('aria-label')
    &&[...dots.children].every((dot,index)=>getComputedStyle(dot).animationName==='camera-dot'&&
     getComputedStyle(dot).animationDelay===getComputedStyle(indicators[0].children[index]).animationDelay))
   &&[...deck.querySelectorAll('.camera-state')].every(state=>!state.checkVisibility()&&!state.textContent)
   &&[...deck.querySelectorAll('video')].every(video=>video.readyState<2);
 })()`);
 if(packets.length){
  await client.evaluate('monitorFixture.detailPackets='+JSON.stringify(secondaryPackets));
  try{
   await until(client,`document.querySelector('.camera-gallery-shell .camera-secondary-viewport video')?.readyState>=2
    &&document.querySelector('.camera-gallery-shell .camera-secondary-state').hidden`,70);
  }catch(error){
   const state=await client.evaluate(`(() => {
    const lens=document.querySelector('.camera-gallery-shell .camera-secondary-viewport'),video=lens?.querySelector('video');
    return {remaining:monitorFixture.detailPackets.length,
     detailReads:monitorFixture.calls.slice(monitorFixture.coldDetail).filter(call=>call.command==='read_camera').length,
     lensState:lens?.dataset.videoState,display:lens?.checkVisibility(),decodedFrames:lens?.dataset.decodedFrames,
     message:lens?.querySelector('[role=status]')?.textContent,
     canvas:!!lens?.querySelector('canvas'),state:video?.readyState,paused:video?.paused,time:video?.currentTime,
     dimensions:video?[video.videoWidth,video.videoHeight]:undefined,
     ranges:video?Array.from({length:video.buffered.length},(_,i)=>[video.buffered.start(i),video.buffered.end(i)]):[],
     presented:video?.getVideoPlaybackQuality().totalVideoFrames};
   })()`);
   throw Error('Cold fixed-lens fixture timed out: '+JSON.stringify(state),{cause:error});
  }
  await check('the fixed lens can display its first frame while the pan-and-tilt lens is still loading',client,`(() => {
   const deck=document.querySelector('.camera-gallery-shell .camera-lens-deck');
   return deck.querySelector('.camera-secondary-viewport').dataset.primary==='true'
    &&deck.querySelector('.camera-video-viewport video').readyState<2
    &&deck.querySelector('.camera-video-viewport .camera-connect-dots').checkVisibility();
  })()`);
  await client.evaluate('monitorFixture.detailPackets='+JSON.stringify(packets));
  await until(client,`[...document.querySelectorAll('.camera-gallery-shell .camera-lens-deck video')].every(video=>video.readyState>=2)
   &&[...document.querySelectorAll('.camera-gallery-shell .camera-connect-dots')].every(dots=>!dots.checkVisibility())`,70);
  await check('both lens loaders clear independently on the same camera connection',client,`(() => {
   const calls=monitorFixture.calls.slice(monitorFixture.coldDetail);
   return calls.filter(call=>call.command==='start_camera').length===1
    &&calls.filter(call=>call.command==='read_camera').every(call=>call.args.sessionId==='fixture-new-session'&&call.args.did==='camera-b');
  })()`);
  const interrupted={state:'error',error:{kind:'videoLensDisconnected',message:'此镜头连接中断。',retryable:true}};
  await client.evaluate('monitorFixture.detailPackets='+JSON.stringify([interrupted]));
  await until(client,'monitorFixture.calls.slice(monitorFixture.coldDetail).filter(c=>c.command==="start_camera").length===2',35);
  await client.evaluate('monitorFixture.detailPackets='+JSON.stringify([...secondaryPackets,...packets]));
  await until(client,`[...document.querySelectorAll('.camera-gallery-shell .camera-lens-deck video')].every(video=>video.readyState>=2)`,70);
  await check('gallery detail reconnects the same camera and starts with the card’s saved quality',client,`(() => {
   const calls=monitorFixture.calls.slice(monitorFixture.coldDetail);
   const starts=calls.filter(c=>c.command==='start_camera');
   const stop=calls.findIndex(c=>c.command==='stop_camera');
   return starts.length===2&&starts.every(c=>c.args.did==='camera-b'&&c.args.homeId==='b'&&c.args.quality==='uhd')
    &&stop>=0&&stop<calls.lastIndexOf(starts[1]);
  })()`);
  await client.evaluate('monitorFixture.detailPackets='+JSON.stringify([interrupted]));
  await until(client,'document.querySelector(".camera-gallery-shell .page-camera")?.closest(".device-stage").dataset.videoState==="connecting"');
 }
 await client.evaluate('document.querySelector(".camera-gallery-shell .page-camera .page-icon-button").click()');
 await until(client,'!document.querySelector(".camera-gallery-shell .page-camera")');
 if(packets.length){
  await delay(1700);
  await check('closing camera details cancels a pending live reconnect',client,
   'monitorFixture.calls.slice(monitorFixture.coldDetail).filter(c=>c.command==="start_camera").length===2');
 }
 await client.evaluate('document.querySelector(".camera-gallery [aria-label=打开独立监控窗口]").click()');
 await until(client,'!document.querySelector(".camera-gallery")');
 await check('the all-home gallery opens a separate wall while the selected home remains the same',client,`(() => {
  const calls=monitorFixture.calls.slice(monitorFixture.groupStart),opened=calls.find(c=>c.command==='open_detached_monitor');
  return opened?.args.explicitTarget===true&&opened.args.target.allHomes===true&&opened.args.target.scope==='monitor-fixture-account'
    &&!calls.some(c=>['monitor_window','select_home','change_desktop_option'].includes(c.command))
    &&document.querySelector('.home-title')?.textContent.includes('测试家庭 a');
 })()`);
 await client.evaluate('document.querySelector(".home-title").click();document.querySelector("[data-focus-key=home-choice-empty]").click()');
 await until(client,'document.querySelector(".home-title")?.textContent.includes("测试家庭 empty")&&document.querySelector(".home-monitor-card")?.textContent==="全屋监控全部摄像机(2)"');
 await changeGroup('切换到当前家庭');
 await until(client,'!document.querySelector(".home-monitor-card")&&monitorFixture.calls.some(c=>c.args.change?.operation==="setCameraGroupAllHomes"&&!c.args.change.value)');
 await check('switching back respects a household with zero cameras',client,'!!document.querySelector(".home-screen")&&!document.querySelector(".home-monitor-card")');
 await client.evaluate('document.querySelector(".home-title").click();document.querySelector("[data-focus-key=home-choice-a]").click()');
 await until(client,'!!document.querySelector(".home-monitor-card")');
 await client.evaluate('document.querySelector(".home-monitor-card").click();monitorFixture.monitorWindowFailure=true;document.querySelector(".camera-gallery [aria-label=打开独立监控窗口]").click()');
 await until(client,'!!document.querySelector(".camera-gallery [aria-label=打开独立监控窗口]:enabled")');
 await check('a failed launch keeps the current-home gallery available for another attempt',client,
  '!!document.querySelector(".camera-gallery .camera-card-play:enabled")&&!!document.querySelector(".home-screen").inert');
 await client.evaluate('monitorFixture.monitorWindowFailure=false;document.querySelector(".camera-gallery [aria-label=打开独立监控窗口]").click()');
 await until(client,'!document.querySelector(".camera-gallery")');
 await check('the current-home gallery requests the current household in a separate wall',client,`(() => {
  const opened=monitorFixture.calls.findLast(c=>c.command==='open_detached_monitor');
  return opened?.args.explicitTarget===true&&opened.args.target.homeId==='a'&&opened.args.target.scope==='monitor-fixture-account'
   &&!opened.args.target.allHomes&&!document.querySelector('.home-screen').inert;
 })()`);

 await client.call('Page.navigate',{url:address});
 await until(client,'!!document.querySelector(".home-monitor-card")&&!!document.querySelector(".home-title")');
 const currentHome=await client.evaluate('document.querySelector(".home-title").textContent.trim().at(-1)');
 if(!['a','b'].includes(currentHome))throw Error('Expected a household with a camera');
 await client.evaluate(`(() => {
  const card=document.querySelector('.home-monitor-card');
  card.focus();
  card.dispatchEvent(new KeyboardEvent('keydown',{key:'F10',shiftKey:true,bubbles:true,cancelable:true}));
 })()`);
 await check('the camera shortcut offers Monitor mode from the keyboard menu',client,
  'document.activeElement?.getAttribute("role")==="menuitem"&&document.activeElement.textContent==="监控模式"');
 await client.evaluate('document.activeElement.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true,cancelable:true}))');
 await check('dismissal restores focus to the camera shortcut',client,
  'document.activeElement?.matches(".home-monitor-card")&&!document.querySelector(".device-context-menu")');
 await changeGroup('监控模式');
 await until(client,`!!document.querySelector(".monitor-tile[data-did=camera-${currentHome}]")`);
 await check('current-home camera shortcut enters inline monitoring directly',client,`(() => {
  const calls=monitorFixture.calls;
  return !document.querySelector('.camera-gallery,.device-context-menu')
   &&[...document.querySelectorAll('.monitor-tile')].map(tile=>tile.dataset.did).join()==='camera-${currentHome}'
   &&!calls.some(c=>c.command==='open_detached_monitor'||c.args.change?.operation==='setMonitorAllHomes');
 })()`);

 await client.call('Page.navigate',{url:address});
 await until(client,'!!document.querySelector(".home-monitor-card")');
 await client.evaluate('monitorFixture.label="monitor-fixture";monitorFixture.emit("desktop-monitor-window-changed",null)');
 await changeGroup('切换到全屋监控');
 await until(client,'document.querySelector(".home-monitor-card")?.textContent==="全屋监控全部摄像机(2)"');
 await changeGroup('监控模式');
 await until(client,'monitorFixture.calls.some(c=>c.command==="open_detached_monitor")');
 await check('all-home camera shortcut switches an existing separate monitor to all households',client,`(() => {
  const calls=monitorFixture.calls,opened=calls.find(c=>c.command==='open_detached_monitor');
  return opened?.args.explicitTarget===true&&opened.args.target.allHomes===true
   &&opened.args.target.scope==='monitor-fixture-account'
   &&!document.querySelector('.camera-gallery,.device-context-menu')
   &&!calls.some(c=>c.args.change?.operation==='setMonitorAllHomes');
 })()`);
 await client.evaluate('localStorage.removeItem("mijia-monitor-order-browser-fixture")');
 // The camera preview tests have focused several simulated windows. Give
 // the main document foreground ownership before booting the ordering case.
 await client.call('Page.bringToFront');
 await client.call('Page.navigate',{url:address+'/?order-test'});
 try{
  await until(client,'!!document.querySelector(".home-account")');
 }catch(error){
  const state=await client.evaluate(`({fixture:typeof monitorFixture,
   hidden:document.hidden,ready:document.readyState,body:document.body?.className,
   status:document.querySelector('#app')?.textContent?.slice(0,100),
   commands:typeof monitorFixture==='object'?monitorFixture.calls.slice(-20).map(c=>c.command):[]})`);
  throw Error(error.message+'; ordering fixture: '+JSON.stringify(state),{cause:error});
 }
 await openSettings();
 const settingsOrder='[...document.querySelectorAll(".settings-monitor-device")].map(row=>row.dataset.monitorOrderId).join()';
 const wallOrder='[...document.querySelectorAll(".monitor-tile:not(.monitor-secondary-tile)")].sort((a,b)=>Number(a.style.order)-Number(b.style.order)).map(tile=>tile.dataset.did).join()';
 await until(client,settingsOrder+'==="camera-a,camera-b"');
 const {targetId:orderTab}=await client.call('Target.createTarget',{url:'about:blank'});
 const orderWindow=await connect((await pages(Number(process.env.FEEDBACK_CDP??9444))).find(page=>page.id===orderTab));
 const holdAndDrag=async(peer,source,target,refresh=false)=>{
  await peer.call('Page.bringToFront');
  const points=await peer.evaluate(`(()=> {
   const source=document.querySelector(${JSON.stringify(source)}),target=document.querySelector(${JSON.stringify(target)});
   target.scrollIntoView({block:'nearest'});
   const center=node=>{const {x,y,width,height}=node.getBoundingClientRect();return {x:x+width*.5,y:y+height*.45};};
   return [center(source),center(target)];
  })()`);
  const [start,end]=points;
  const mouse=(type,point,extra={})=>peer.call('Input.dispatchMouseEvent',{type,...point,...extra});
  await mouse('mouseMoved',start);
  await mouse('mousePressed',start,{button:'left',buttons:1,clickCount:1});
  try{
   if(refresh)await peer.evaluate('monitorFixture.emit("application-settings-changed",null)');
   await delay(350);
   await check(refresh?'settings retains a mouse hold through an application refresh':'the Windows-style mouse hold lifts a monitor tile',peer,
    '!!document.querySelector("[data-monitor-dragging=true]")');
   await mouse('mouseMoved',end,{button:'left',buttons:1});
   await check(refresh?'dragging from camera artwork keeps the settings gesture':'moving over a monitor tile keeps the mouse captured',peer,
    '!!document.querySelector("[data-monitor-dragging=true]")');
  }finally{
   await mouse('mouseReleased',end,{button:'left',buttons:0,clickCount:1});
  }
 };
 const alt=(peer,selector,key)=>peer.evaluate(`(() => {
  const node=document.querySelector(${JSON.stringify(selector)});node.focus();
  node.dispatchEvent(new KeyboardEvent('keydown',{altKey:true,key:${JSON.stringify(key)},bubbles:true,cancelable:true}));
 })()`);
 try{
  await orderWindow.call('Page.enable');
  await prepare(orderWindow,'monitor-order-fixture');
  await orderWindow.call('Page.navigate',{url:address+'/monitor.html?order-test'});
  await until(orderWindow,wallOrder+'==="camera-a,camera-b"');
  await orderWindow.evaluate('window.orderedVideo=document.querySelector("[data-did=camera-a] video")');
  await holdAndDrag(client,'[data-monitor-order-id=camera-a] img','[data-monitor-order-id=camera-b]',true);
  await check('releasing after a mouse drag saves the settings order and retains the hidden lens',client,
   'monitorFixture.calls.some(c=>c.command==="change_monitor_order"&&c.args.request.deviceIds.join()==="camera-b,camera-a,@lens:10:camera-b")');
  await orderWindow.call('Page.bringToFront');
  await until(orderWindow,wallOrder+'==="camera-b,camera-a"');
  await check('a settings reorder updates the independent monitor without replacing its video',orderWindow,
   'orderedVideo===document.querySelector("[data-did=camera-a] video")&&monitorFixture.calls.filter(c=>c.command==="create_monitor_all").length===1&&!monitorFixture.calls.some(c=>c.command==="stop_monitor_all")');
  await holdAndDrag(orderWindow,'[data-did=camera-b] video','[data-did=camera-a]');
  await client.call('Page.bringToFront');
  await until(client,settingsOrder+'==="camera-a,camera-b"');
  await check('the independent monitor uses the settings confirmation revision',orderWindow,
   'monitorFixture.calls.find(c=>c.command==="change_monitor_order").args.request.baseRevision===1');
  await alt(client,'[data-monitor-order-id=camera-a] input','ArrowDown');
  await orderWindow.call('Page.bringToFront');
  await until(orderWindow,wallOrder+'==="camera-b,camera-a"');
  await check('settings uses the revision broadcast in the other direction',client,
   'monitorFixture.calls.filter(c=>c.command==="change_monitor_order").map(c=>c.args.request.baseRevision).join()==="0,2"');
  await client.call('Page.bringToFront');
  await client.evaluate('monitorFixture.orderWriteFails=true');
  await alt(client,'[data-monitor-order-id=camera-b] input','ArrowDown');
  await until(client,settingsOrder+'==="camera-b,camera-a"&&monitorFixture.calls.filter(c=>c.command==="change_monitor_order").length===3');
  await check('a failed order save silently returns to the cross-window committed order',client,
   '!document.querySelector(".settings-error,.toast")&&'+settingsOrder+'==="camera-b,camera-a"');
  await client.evaluate('monitorFixture.orderWriteFails=false;document.querySelector("[data-focus-key=monitor-split-lenses]").click()');
  await until(client,settingsOrder+'==="camera-b,camera-a,@lens:10:camera-b"');
  await orderWindow.evaluate('monitorFixture.desk.monitorSplitLenses=true;monitorFixture.emit("desktop-monitor-split-lenses",true)');
  await until(orderWindow,'!!document.querySelector(".monitor-secondary-tile video")');
  await orderWindow.evaluate('window.fixedOrderVideo=document.querySelector(".monitor-secondary-tile video")');
  await holdAndDrag(orderWindow,'.monitor-secondary-tile video','[data-did=camera-b]:not(.monitor-secondary-tile)');
  await client.call('Page.bringToFront');
  await until(client,settingsOrder+'==="@lens:10:camera-b,camera-b,camera-a"');
  await check('moving only the fixed lens on the wall saves independently and updates the settings list',orderWindow,
   'monitorFixture.calls.findLast(c=>c.command==="change_monitor_order").args.request.baseRevision===3&&fixedOrderVideo===document.querySelector(".monitor-secondary-tile video")&&orderedVideo===document.querySelector("[data-did=camera-a] video")&&monitorFixture.calls.filter(c=>c.command==="create_monitor_all").length===1');
 }finally{
  orderWindow.close();await client.call('Target.closeTarget',{targetId:orderTab});
  await client.evaluate('localStorage.removeItem("mijia-monitor-order-browser-fixture")');
 }

}

function cameraOverlayFades(setHover) {
 return `(async()=>{
  const card=document.querySelector('.camera-card-preview[data-preview-state=playing]');
  const layers=['.camera-card-header','.camera-card-tools','.camera-card-shade'].map(selector=>card.querySelector(selector));
  if(card.contains(document.activeElement))document.activeElement.blur();
  const hover=hovered=>{${setHover};};
  const fades=()=>layers.map(layer=>layer.getAnimations().find(a=>a.transitionProperty==='opacity'));
  hover(true);
  await Promise.all(fades().map(fade=>fade?.finished));
  for(const hovered of [false,true,false]){
   hover(hovered);
   const animations=fades();
   if(!animations.every(animation=>{
    const timing=animation?.effect.getTiming(),frames=animation?.effect.getKeyframes();
    return timing?.delay===0&&timing.duration>0&&frames.map(frame=>Number(frame.opacity)).join()===[Number(!hovered),Number(hovered)].join();
   }))return false;
   await Promise.all(animations.map(animation=>animation.finished));
   if(layers.some(layer=>Number(getComputedStyle(layer).opacity)!==Number(hovered)))return false;
  }
  return card.dataset.previewState==='playing';
 })()`;
}

try{
 await client.call('Page.enable');
 await client.call('Page.bringToFront');
 await client.call('Emulation.setFocusEmulationEnabled',{enabled:true});
 // The list-edge fixture explicitly uses an entirely visible settings list.
 // Reset the narrow device emulation left by the preceding scenarios.
 await client.call('Emulation.setDeviceMetricsOverride',{width:1280,height:800,deviceScaleFactor:1,mobile:false});
 await client.call('Page.navigate',{url:address+'/scripts/monitor-catalog-fixture.html'});
 await until(client,'typeof runMonitorChecks==="function"',600);
 const focused=process.env.MIJIA_DUAL_CAMERA_ONLY==='1';
 if(focused&&(!fixturePath||!secondaryPath))throw Error('Two offline video fixtures are required');
 const report=focused
  ?await client.evaluate(`runDualCameraChecks(${JSON.stringify(packets)},${JSON.stringify(secondaryPackets)})`)
  :await client.evaluate(`runMonitorChecks(${JSON.stringify(secondaryPackets.map(packet=>({...packet,lensId:0})))})`);
 if(!focused&&report.complete)try{await checkWindows(report.checks);}catch(error){report.complete=false;report.error=String(error);}
 await fs.mkdir(path.dirname(path.resolve(out)),{recursive:true});
 await fs.writeFile(out,JSON.stringify(report,null,2));
 console.log(JSON.stringify(report));
 if(!report.complete)process.exitCode=1;
}finally{client.close();}
