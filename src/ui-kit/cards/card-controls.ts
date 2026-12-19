import {brightnessPercent} from '../controls/brightness-value';
import {missingReadingText} from '../layout/readings';
import {button,element} from '../dom';
import {bindRangeInteraction,brightnessSurface,curtainSliderSurface,setRangeReadout,temperatureSurface,type CurtainOpening} from '../controls/adjustment-surfaces';
import {controlHeading} from '../controls/control-heading';
import {captureLateTemplate} from './card-size-motion';
import type {CardControlBounds} from './card-metrics';

export type CardValue = number | boolean | string | null | CardValue[] | { [key:string]:CardValue };
type Activate=(id:string,value:CardValue)=>void;
export type CardGraphic = (purpose:'power'|'minus'|'plus'|'light'|'sun')=>Node;
export interface CardControl {
 id:string;
 kind:'toggle'|'action'|'choices'|'stepper'|'slider'|'reading';
 appearance?:'temperature'|'white-brightness'|'rgb-brightness'|'curtain-position'|'sensor-reading';
 curtainOpening?:CurtainOpening;
 currentOpening?:number;
 label:string;
 value:CardValue;
 enabled:boolean;
 options:{label:string;value:CardValue}[];
 range:{min:number;max:number;step:number;unit:string}|null;
 pending?:string;
}
export interface CardPresentation {
 templateId:string;
 headerControl:string|null;
 rows:string[][];
 controls:CardControl[];
}
export interface CardReading {text:string;source?:string}
interface ControlNode {root:HTMLElement;update:(control:CardControl,activate:Activate,reading?:CardReading)=>void;cancel:()=>void}
interface Mounted {header:HTMLElement;body:HTMLElement;key:string;nodes:Map<string,ControlNode>;presentation?:CardPresentation;interactive:boolean;activate:Activate;size?:string;awaitingLargeHeader?:boolean}
const mounted=new WeakMap<HTMLElement,Mounted>(),sizes=new WeakMap<HTMLElement,CardControlBounds>();
// The size menu has already verified a dedicated layout. Reserve just the
// header while the first reading is in flight, never a speculative control.
const expected=new WeakSet<HTMLElement>();
export function expectCardTemplate(card:HTMLElement){expected.add(card);}
export function settleCardTemplate(card:HTMLElement){
 const bounds=sizes.get(card);
 if(bounds&&expected.delete(card)&&card.classList.contains('card-template-waiting'))fitCardControls(card,bounds);
}
const equal=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
const numberText=(v:unknown,unit='')=>typeof v==='number'&&Number.isFinite(v)?`${Number(v.toFixed(3))}${unit}`:undefined;
const hasTrack=(control:CardControl|undefined)=>control?.kind==='slider'||control?.appearance==='temperature';

/** Fit against the grid or host bounds. Measure the visible header only when its layout changes during a resize. */
export function fitCardControls(card:HTMLElement,bounds:CardControlBounds,animateSize=false):void{
 sizes.set(card,bounds);const state=mounted.get(card);if(!state)return;
 const p=state.presentation;
 const {width,height,trackHeight,bottomInset,headerHeight,compactHeaderHeight}=bounds;
 const bottom=p?.rows.at(-1)?.map(id=>p.controls.find(control=>control.id===id))??[];
 const bottomTrack=bottom.some(hasTrack);
 const bottomReadings=bottom.length>0&&bottom.every(control=>control?.kind==='reading');
 const fits=(compact:boolean)=>{
  if(!p?.rows.length||p.rows.length>3)return false;
  const gap=compact?4:8,pad=compact?8:12,row=compact?32:44;
  const header=compact&&bottomTrack?compactHeaderHeight+2:headerHeight+gap;
  let required=pad+(bottomTrack||bottomReadings?bottomInset:pad)+header+(p.rows.length-1)*gap;
  for(const ids of p.rows){
   let w=Math.max(0,ids.length-1)*gap,h=row;
   for(const id of ids){
    const c=p.controls.find(c=>c.id===id);
    const temperature=c?.appearance==='temperature';
    w+=c?.kind==='choices'?Math.max(1,c.options.length)*44+Math.max(0,c.options.length-1)*4:temperature?Math.max(112,2*trackHeight+(compact?12:24)+32):c?.kind==='stepper'||c?.kind==='slider'?112:64;
    if(hasTrack(c))h=Math.max(h,trackHeight+(compact?16:20));
    if(c?.kind==='reading')h=Math.max(h,trackHeight);
   }
   if(w>width-pad*2)return false;
   required+=h;
  }
  return height>=required;
 };
 const normal=fits(false),compact=!!p&&!normal;
 const shown=card.dataset.cardSize==='large'&&(normal||fits(true));
 const header=shown&&state.header.querySelector('.device-shortcut')!==null;
 const size=card.dataset.cardSize,previous=state.size;
 if(previous!==size)state.awaitingLargeHeader=animateSize&&size==='large';
 state.size=size;
 // The template can arrive after the resize has started. Capture its old position just before swapping layouts.
 if(size!=='large'||p)expected.delete(card);
 const waiting=expected.has(card);
 const completing=shown||(!waiting&&card.classList.contains('card-template-waiting'));
 const moveHeader=completing&&previous===size&&state.awaitingLargeHeader ? captureLateTemplate(card,bounds) : undefined;
 card.classList.toggle('card-template-waiting',waiting);
 if(shown)state.awaitingLargeHeader=false;
 card.classList.toggle('has-card-template',shown);card.classList.toggle('has-template-header',header);card.classList.toggle('card-template-compact',compact);
 card.classList.toggle('has-template-track',shown&&bottomTrack);
 card.classList.toggle('has-template-readings',shown&&bottomReadings);
 state.header.hidden=!header;state.body.hidden=!shown;
 moveHeader?.();
 state.header.inert=state.body.inert=!shown||!state.interactive;
 if(!shown||!state.interactive)for(const node of state.nodes.values())node.cancel();
}
function createControl(graphic:CardGraphic,header=false):ControlNode{
 const root=element('div','card-control');root.dataset.cardControl='';let model:CardControl,activate:Activate;
 let structure='';
 let range:HTMLInputElement|undefined,valueNode:HTMLElement|undefined,readingSource:HTMLElement|undefined,gesture:ReturnType<typeof bindRangeInteraction>|undefined;
 let setRangeCaption:((text?:string|HTMLElement)=>void)|undefined;
 let setRangeTitle:((text:string)=>void)|undefined;
 let steps:HTMLButtonElement[]=[];
 const cancel=()=>gesture?.cancel();
 const showRange=(value:number|null=range?Number(range.value):null,preview=false)=>{
  if(!range||!model.range)return;
  if(model.appearance==='curtain-position'&&root.closest('[data-overview-kind=curtain]')){
   const actual=model.currentOpening,showActual=actual!==undefined&&(!model.pending&&!preview||actual===value);
   if(showActual)value=actual;
   setRangeTitle?.(showActual?'当前开度':'目标开度');
  }
  const fill=value===null?0:100*(value-model.range.min)/(model.range.max-model.range.min);
  const displayed=value!==null && model.appearance?.endsWith('brightness') && model.range.unit==='%'
    ?brightnessPercent(value,model.range.min,model.range.max):value;
  const caption=numberText(displayed,model.range.unit);
  if(caption&&model.appearance&&root.closest('[data-overview-kind]')){
   const value=element('span','overview-number',numberText(displayed));
   value.append(element('small','',model.range.unit));
   setRangeCaption?.(value);
  }else setRangeCaption?.(caption);
  setRangeReadout(range,caption);
  range.style.setProperty('--fill',`${fill}%`);
  root.style.setProperty('--control-progress',`${fill}%`);
  if(model.appearance==='curtain-position')root.style.setProperty('--curtain-progress',`${fill}%`);
 };
 const canActivate=()=>model.enabled&&(!(model.kind==='toggle'||model.kind==='choices')||model.value!==null);
 const send=(value:CardValue)=>{if(canActivate()&&root.isConnected)activate(model.id,value);};
 for(const name of ['pointerdown','pointerup','click','dblclick','contextmenu','keydown'] as const)root.addEventListener(name,e=>e.stopPropagation());
 const update=(next:CardControl,nextActivate:Activate,reading?:CardReading)=>{
  model=next;activate=nextActivate;root.dataset.controlId=model.id;root.dataset.controlKind=model.kind;
  const key=JSON.stringify([model.kind,model.appearance,model.options]);
  if(key!==structure){cancel();structure=key;root.replaceChildren();range=undefined;gesture=undefined;valueNode=undefined;readingSource=undefined;setRangeCaption=undefined;steps=[];
   root.dataset.appearance=model.appearance??'';
   if(model.kind==='toggle'||model.kind==='action'){
    const classes=model.kind==='toggle'&&header?'device-status device-shortcut card-control-power':`card-control-button${model.kind==='toggle'?' card-control-power':''}`;
    const b=button('',classes,()=>send(model.kind==='toggle'?!Boolean(model.value):model.value),model.kind==='toggle'?graphic('power'):undefined);
    if(model.kind==='action')b.append(element('span','card-control-action-label',model.label));
    if(model.kind==='toggle'&&!header)b.append(element('span','card-control-toggle-label',model.label));root.append(b);
   }else if(model.kind==='reading'){
    const label=element('span','card-control-label',model.label);
    if(model.appearance==='sensor-reading'){readingSource=element('span','card-control-reading-source');label.append(readingSource);}
    valueNode=element('strong','card-control-value');root.append(label,valueNode);
   }else if(model.kind==='choices'){
    for(const option of model.options)root.append(button(option.label,'card-control-choice',()=>send(option.value)));
   }else if(model.kind==='stepper'&&model.appearance!=='temperature'){
    const label=element('span','card-control-label',model.label);valueNode=element('strong','card-control-value');
    const step=(direction:number)=>{const r=model.range,v=model.value;if(!r||typeof v!=='number')return;send(Number(Math.max(r.min,Math.min(r.max,v+direction*r.step)).toFixed(8)));};
    const minus=button('','card-control-step',()=>step(-1),graphic('minus')),plus=button('','card-control-step',()=>step(1),graphic('plus'));minus.setAttribute('aria-label','降低目标温度');plus.setAttribute('aria-label','升高目标温度');
    root.append(label,element('div','card-control-stepper',minus,valueNode,plus));
   }else{
    const temperature=model.appearance==='temperature',brightness=model.appearance?.endsWith('brightness'),curtain=model.appearance==='curtain-position';
    range=element('input',temperature||brightness||curtain?'':'card-control-slider');range.type='range';range.setAttribute('aria-label',model.label);
    const heading=controlHeading(model.label,{className:'card-control-slider-heading',titleClass:'card-control-label',valueClass:'card-control-value'});
    setRangeCaption=heading.setValue;
    setRangeTitle=heading.setTitle;
    root.append(heading.root);
    if(temperature){
     const surface=temperatureSurface(range,null,direction=>{
      if(!model.range||typeof model.value!=='number')return;
      const value=Number((model.value+direction*model.range.step).toFixed(8));
      if(value>=model.range.min&&value<=model.range.max)send(value);
     },['降低目标温度','升高目标温度'],direction=>graphic(direction<0?'minus':'plus'));
     steps=surface.buttons;root.append(surface.root);
    }else if(brightness)root.append(brightnessSurface(range,model.appearance==='rgb-brightness'?'rgb':'white',[graphic('light'),graphic('sun')]));
    else if(!curtain)root.append(range);
    const slider=range;
    gesture=bindRangeInteraction(slider,root,{preview:input=>showRange(Number(slider.value),input),commit:()=>send(Number(slider.value))});
    if(curtain)root.append(curtainSliderSurface(slider,gesture.allowed,model.curtainOpening));
   }
  }
  root.setAttribute('aria-busy','false');root.classList.toggle('is-pending',!!model.pending);root.classList.toggle('is-on',model.kind==='toggle'&&model.value===true);
  for(const b of root.querySelectorAll<HTMLButtonElement>('button'))b.disabled=!canActivate();
  if(model.kind==='toggle'){const b=root.querySelector('button')!;b.classList.toggle('is-on',model.value===true);b.setAttribute('aria-label',`${model.value===true?'关闭':'打开'}${header?'设备':model.label}`);b.setAttribute('aria-pressed',model.value===null?'mixed':String(model.value===true));}
  if(model.kind==='action')root.querySelector('.card-control-action-label')!.textContent=model.label;
  if(model.kind==='reading'&&valueNode){
   valueNode.textContent=reading?.text??missingReadingText;
   valueNode.classList.toggle('reading-unavailable',valueNode.textContent===missingReadingText);
   if(readingSource)readingSource.textContent=reading?.source?` · ${reading.source}`:'';
  }
  if(model.kind==='choices')for(const [i,b]of [...root.querySelectorAll<HTMLButtonElement>('button')].entries()){const selected=equal(model.value,model.options[i].value);b.classList.toggle('is-selected',selected);b.setAttribute('aria-pressed',String(selected));}
  if(model.kind==='stepper'&&!range){
   if(valueNode)valueNode.textContent=numberText(model.value,model.range?.unit)??'';
   const bs=root.querySelectorAll<HTMLButtonElement>('button'),v=model.value,r=model.range;
   bs[0].disabled=!model.enabled||typeof v!=='number'||!r||v<=r.min;bs[1].disabled=!model.enabled||typeof v!=='number'||!r||v>=r.max;
  }
  if(range){
   if(model.appearance==='curtain-position'){
    const track=range.parentElement!;
    const opening=model.curtainOpening??'double';
    if(track.dataset.curtainOpening!==opening){cancel();track.dataset.curtainOpening=opening;}
   }
   const r=model.range,value=typeof model.value==='number'&&Number.isFinite(model.value)?model.value:null;
   range.disabled=!model.enabled||!r||value===null;
   if(range.disabled&&gesture?.active)cancel();
   if(!gesture?.active&&r){
    const shown=model.appearance==='curtain-position'&&!model.pending?(model.currentOpening??value):value;
    range.min=String(r.min);range.max=String(r.max);range.step=String(r.step);range.value=String(shown??r.min);showRange(shown);
   }
   for(const [i,step] of steps.entries()){
    const next=value===null||!r?null:Number((value+(i===0?-1:1)*r.step).toFixed(8));
    step.disabled=range.disabled||!r||next===null||next<r.min||next>r.max;
   }
  }
 };
 return {root,update,cancel};
}
/** Patch controls in place, including after a size round trip or live readback. */
export function updateCardControls(card:HTMLElement,presentation:CardPresentation|undefined,activate:Activate,graphic:CardGraphic,interactive=true,reading:(id:string)=>CardReading|undefined=()=>undefined):void{
 if(card.dataset.batteryOnly==='true')presentation=undefined;
 let state=mounted.get(card);
 if(!state){const content=card.querySelector('.device-card-content');if(!content)return;
  state={header:element('div','card-template-header'),body:element('div','card-template-controls'),key:'',nodes:new Map(),interactive,activate};content.append(state.header,state.body);mounted.set(card,state);
 }
 state.presentation=presentation;state.interactive=interactive;state.activate=activate;
 const key=presentation?JSON.stringify([presentation.templateId,presentation.headerControl,presentation.rows]):'';
 if(key!==state.key){for(const node of state.nodes.values())node.cancel();state.header.replaceChildren();state.body.replaceChildren();state.nodes.clear();state.key=key;
  if(presentation){
   for(const c of presentation.controls)state.nodes.set(c.id,createControl(graphic,c.id===presentation.headerControl));
   if(presentation.headerControl){const node=state.nodes.get(presentation.headerControl);if(node)state.header.append(node.root);}
   for(const row of presentation.rows){const line=element('div','card-control-row');for(const id of row){const node=state.nodes.get(id);if(node)line.append(node.root);}state.body.append(line);}
  }
 }
 for(const c of presentation?.controls??[])state.nodes.get(c.id)?.update({...c,enabled:c.enabled&&interactive},activate,reading(c.id));
 const bounds=sizes.get(card);if(bounds)fitCardControls(card,bounds);
}
export function cancelCardControls(card:HTMLElement){for(const node of mounted.get(card)?.nodes.values()??[])node.cancel();}
