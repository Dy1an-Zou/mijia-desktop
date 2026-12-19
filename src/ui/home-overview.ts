import {environmentReadings,groupTitles,overviewGroup,overviewKind,type OverviewGroup} from '../home-overview';
import {deviceTabId,sceneTabId} from '../room-tab-order';
import type {Device,HomeCardEntry,HomeCardStatus,Room} from '../types';
import {element} from './dom';
import {overviewButton,overviewIcon} from './overview-icons';

function setText(node:Element|null,text:string){
  if(node&&node.textContent!==text)node.textContent=text;
}

export function mountOverview(main:HTMLElement,top:HTMLElement,content:HTMLElement,rooms:HTMLElement,
    picker:HTMLElement,account:HTMLElement,layout:HTMLElement,settings:()=>void){
  main.classList.add('home-overview');
  main.dataset.overviewTheme=overviewTheme();
  const label=picker.querySelector('span')!;
  label.classList.add('overview-home-name');
  picker.replaceChildren(element('span','overview-home-symbol',overviewIcon('home')),
    element('span','overview-home-label',label,element('small','overview-total')),overviewIcon('down'));
  account.append(element('span','overview-account-label','我的账号'));
  const footer=element('div','overview-footer',account,layout,overviewButton('settings','设置',settings));
  top.append(rooms,footer);
  const title=rooms.querySelector('.room-tab.active')?.textContent??'全屋';
  function metric(kind:'temperature'|'humidity',name:string){
    const chip=element('span','overview-metric '+kind,overviewIcon(kind),name,element('b'));
    chip.hidden=true;
    return chip;
  }
  const head=element('header','overview-heading',
    element('div','overview-intro',element('h1','',title),element('p','overview-summary')),
    element('div','overview-metrics',metric('temperature','室内'),metric('humidity','湿度')));
  content.prepend(head);
  const grid=content.querySelector<HTMLElement>('.device-grid');
  if(grid){
    grid.classList.add('overview-grid');
    for(const [rank,node] of [...grid.children].entries())(node as HTMLElement).dataset.layoutOrder=String(rank);
    groupOverviewCards(grid);
  }
}

export function overviewTheme(){
  try{return localStorage.getItem('mijia.overview.theme')==='dark'?'dark':'light';}
  catch{return 'light';}
}

export function changeOverviewTheme(main:HTMLElement){
  const theme=main.dataset.overviewTheme==='dark'?'light':'dark';
  main.dataset.overviewTheme=theme;
  try{localStorage.setItem('mijia.overview.theme',theme);}catch{/* A session without persistent storage still gets the chosen colors. */}
}

export function overviewArtwork(device:Device){
  const kind=overviewKind(device);
  const icon=element('span','device-artwork overview-art',overviewIcon(kind));
  icon.dataset.overviewKind=kind;
  if(kind==='camera')icon.append(element('span','overview-camera-status',device.online?'在线':'离线'));
  return icon;
}

// Do not move a power switch out from under a second tap. Project the switch,
// counters and dependent controls immediately, but let the pointer settle.
const positions=new WeakMap<HTMLElement,{timer:ReturnType<typeof setTimeout>,group?:OverviewGroup,expanded?:boolean}>();
const moving=new WeakSet<HTMLElement>();
const effectiveGroup=(card:HTMLElement)=>positions.get(card)?.group??card.dataset.group;

function placeCard(card:HTMLElement,group:OverviewGroup,expanded:boolean){
  if(group===card.dataset.group&&expanded===card.classList.contains('overview-expanded'))return false;
  card.dataset.group=group;
  card.classList.toggle('overview-expanded',expanded);
  if(card.isConnected)moving.add(card);
  return true;
}

export function keepOverviewPosition(card:HTMLElement){
  card.addEventListener('pointerdown',event=>{
    if(!(event.target as Element).closest('button.device-shortcut'))return;
    const old=positions.get(card);
    clearTimeout(old?.timer);
    const timer=setTimeout(()=>{
      const hold=positions.get(card);
      positions.delete(card);
      const grid=card.parentElement;
      if(hold?.group&&grid?.classList.contains('overview-grid')&&grid.isConnected&&
        placeCard(card,hold.group,!!hold.expanded&&card.classList.contains('has-card-template')))groupOverviewCards(grid);
    },650);
    positions.set(card,{...old,timer});
  },{capture:true});
}

// Reuse the original controls, keyboard shortcuts and access checks. The overview only groups them.
export function updateOverviewCard(card:HTMLElement,device:Device,state?:HomeCardEntry){
  const expanded=card.classList.contains('has-card-template')&&device.online;
  const header=expanded?card.querySelector('.card-template-header .card-control-power')?.getAttribute('aria-pressed'):null;
  const group=overviewGroup(device,state,header==='true'||header==='false'?header==='true':undefined);
  const featured=expanded&&group!=='idle'&&group!=='security';
  const hold=positions.get(card);
  if(!hold)return placeCard(card,group,featured);
  const changed=group!==effectiveGroup(card);
  hold.group=group;hold.expanded=featured;
  return changed;
}

const groups=Object.keys(groupTitles) as OverviewGroup[];
export function groupOverviewCards(grid:HTMLElement){
  const cards=[...grid.querySelectorAll<HTMLElement>(':scope > .device-card')];
  const monitor=grid.querySelector<HTMLElement>(':scope > .home-monitor-card');
  const rank=(card:HTMLElement)=>Number(card.dataset.layoutOrder??0);
  const expanded=(card:HTMLElement)=>Number(card.classList.contains('overview-expanded'));
  const ordered:HTMLElement[]=[];
  for(const group of groups){
    const members=cards.filter(c=>(c.dataset.group??'other')===group);
    const gallery=group==='security'?monitor:null;
    let heading=grid.querySelector<HTMLElement>('[data-section="'+group+'"]');
    if(!members.length&&!gallery){heading?.remove();continue;}
    if(!heading){
      heading=element('h2','overview-section',groupTitles[group],element('span'));
      heading.dataset.section=group;
    }
    const count=group==='security'?members.filter(c=>!c.classList.contains('offline')).length+' 路在线':
      String(cards.filter(c=>(effectiveGroup(c)??'other')===group).length);
    setText(heading.querySelector('span'),count);
    ordered.push(heading);
    if(gallery)ordered.push(gallery);
    members.sort((a,b)=>expanded(b)-expanded(a)||rank(a)-rank(b));
    ordered.push(...members);
  }
  const focus=document.activeElement instanceof HTMLElement&&grid.contains(document.activeElement)?document.activeElement:undefined;
  const parent=grid as HTMLElement&{moveBefore?:(child:Node,before:Node|null)=>void};
  const move=(child:HTMLElement,at:Element|null)=>{
    if(parent.moveBefore&&child.parentElement===grid)parent.moveBefore(child,at);
    else grid.insertBefore(child,at);
  };
  // Place changed cards first so a single toggle never relocates every card after it.
  for(let i=ordered.length-1;i>=0;i--){
    const card=ordered[i],next=ordered[i+1]??null;
    if(moving.delete(card)&&card.nextElementSibling!==next&&(!next||next.parentElement===grid))move(card,next);
  }
  for(let i=0;i<ordered.length;i++){
    const child=ordered[i],at=grid.children[i]??null;
    if(child!==at)move(child,at);
  }
  if(focus?.isConnected&&document.activeElement!==focus)focus.focus({preventScroll:true});
}

interface OverviewData {
  room:string; rooms:Room[]; devices:Device[]; roomDevices:Device[]; visible:Device[]; scenes:number;
  state:(d:Device)=>HomeCardEntry|undefined;
  status:(d:Device)=>HomeCardStatus|undefined;
}

export function updateOverview(main:HTMLElement,data:OverviewData){
  const {devices,visible,rooms,room,scenes}=data;
  const names=new Map(rooms.map(r=>[r.id,r.name]));
  const counts=new Map<string,number>(),active=new Set<string>();
  const mounted=new Map([...main.querySelectorAll<HTMLElement>('.overview-grid > .device-card')].map(c=>[c.dataset.deviceId,effectiveGroup(c)]));
  const group=(d:Device)=>mounted.get(d.did)??overviewGroup(d,data.state(d));
  for(const device of data.roomDevices){
    const key=names.has(device.roomId)?device.roomId:'?';
    counts.set(key,(counts.get(key)??0)+1);
    if(group(device)==='running')active.add(key);
  }
  const total=main.querySelector<HTMLElement>('.overview-total');
  const text=devices.length+' 台设备';
  if(total&&total.dataset.total!==text){
    total.dataset.total=text;
    total.setAttribute('aria-hidden','true');
    total.closest('button')?.setAttribute('aria-description',text);
  }
  counts.set('*',devices.length);counts.set(sceneTabId,scenes);
  for(const tab of main.querySelectorAll<HTMLElement>('.room-tab')){
    const id=tab.dataset.roomId!;
    const value=id===deviceTabId?'':String(counts.get(id)??0);
    if(tab.dataset.count!==value)tab.dataset.count=value;
    tab.classList.toggle('overview-running',active.has(id));
    if(id===room)setText(main.querySelector('.overview-heading h1'),tab.textContent??'全屋');
  }
  const running=visible.filter(d=>group(d)==='running').length;
  const cameras=visible.filter(d=>d.online&&group(d)==='security').length;
  const summary=room===sceneTabId?scenes+' 个场景':[
    running?running+' 台设备在运行':visible.length+' 台设备',
    cameras?cameras+' 路摄像头在线':''
  ].filter(Boolean).join('  ·  ');
  setText(main.querySelector('.overview-summary'),summary);
  const readings=environmentReadings(visible,data.status);
  for(const key of ['temperature','humidity'] as const){
    const chip=main.querySelector<HTMLElement>('.overview-metric.'+key);
    if(!chip)continue;
    const value=readings[key];
    if(chip.hidden!==(value==null))chip.hidden=value==null;
    if(value!=null)setText(chip.querySelector('b'),value+(key==='temperature'?'°':'%'));
  }
}
