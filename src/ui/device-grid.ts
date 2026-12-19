import {applyCardMetrics} from './card-metrics';
import {cancelCardMotion,captureCardHeader,cardResizeTiming,measureCardMotion} from './card-size-motion';
import {deviceColumnCount} from '../home-grid';
import {cardSize,packCards,CARD_GAP,type CardSize,type CardSlot} from '../card-size';
import {groupOverviewCards} from './home-overview';

const motions=new WeakMap<HTMLElement,Animation>();
export const deviceGridCardSelector=':is(.device-card,.home-monitor-card)';
// This key is used only for grid layout, outside the device ID namespace.
export const homeMonitorCardId='\0home-monitor';
export function deviceGridCardId(card:HTMLElement):string{
 return card.classList.contains('home-monitor-card')?homeMonitorCardId:card.dataset.layoutId??card.dataset.deviceId!;
}
export function deviceGridTracks(grid:HTMLElement,columns=deviceColumnCount(innerWidth)){
 const width=(grid.clientWidth-CARD_GAP*(columns-1))/columns;
 return {columns,width,height:Math.min(width*.8,224)};
}
export function sizeDeviceGrid(grid:HTMLElement,ids?:readonly string[],changes?:ReadonlyMap<HTMLElement,CardSize>|false,packed?:CardSlot[],trackColumns?:number):void{
 if(!grid.isConnected||!grid.clientWidth)return;
 const cards=[...grid.querySelectorAll<HTMLElement>(`:scope > ${deviceGridCardSelector}`)];
 if(grid.classList.contains('overview-grid')){
  const columns=Math.max(1,Math.min(3,Math.floor((grid.clientWidth+14)/308)));
  const width=(grid.clientWidth-14*(columns-1))/columns;
  const order=ids&&new Map(ids.map((id,index)=>[id,index]));
  grid.style.setProperty('--overview-columns',String(columns));
  grid.classList.toggle('single-column',columns===1);
  for(const [index,card] of cards.entries()){
   const rank=order?.get(deviceGridCardId(card))??card.dataset.layoutOrder??index;
   if(card.dataset.layoutOrder!==String(rank))card.dataset.layoutOrder=String(rank);
   const size=(changes&&changes.get(card))||cardSize(card.dataset.cardSize);
   if(card.dataset.cardSize!==size)card.dataset.cardSize=size;
   applyCardMetrics(card,Math.min(190,width/2),148,size,false,{width,height:260});
   if(!card.classList.contains('has-card-template'))card.classList.remove('overview-expanded');
  }
  groupOverviewCards(grid);
  return;
 }
 const media=matchMedia('(prefers-reduced-motion: reduce)');
 const {columns,width,height}=deviceGridTracks(grid,trackColumns);
 const before=changes&&!media.matches?new Map(cards.map(card=>[card,card.getBoundingClientRect()])):undefined;
 const headers=new Map<HTMLElement,ReturnType<typeof captureCardHeader>>();
 // Repacking also interrupts a neighbour's in-flight resize. Capture both
 // headers before cancelling either frame, even if only one size was edited.
 if(changes&&before)for(const card of cards){
  if(changes.has(card)||card.classList.contains('card-resizing'))headers.set(card,captureCardHeader(card));
 }
 for(const card of cards){
  const current=motions.get(card);
  if(current){current.cancel();motions.delete(card);}
  cancelCardMotion(card);
 }
 if(changes)for(const [card,size]of changes)card.dataset.cardSize=size;
 grid.style.setProperty('--grid-columns',String(columns));grid.style.gridAutoRows=`${(height-CARD_GAP)/2}px`;
 const order=ids??cards.sort((a,b)=>Number(a.dataset.layoutOrder??0)-Number(b.dataset.layoutOrder??0)).map(deviceGridCardId);
 const sizes=Object.fromEntries(cards.map(c=>[deviceGridCardId(c),cardSize(c.dataset.cardSize)])) as Record<string,CardSize>;
 const slots=packed??packCards(order,sizes,columns),visual=[...slots].sort((a,b)=>a.row-b.row||a.column-b.column);
 const nodes=new Map(cards.map(card=>[deviceGridCardId(card),card]));
 const ranks=new Map(visual.map((slot,index)=>[slot.id,index]));
 const placeholder=grid.querySelector<HTMLElement>(':scope > .device-drag-slot');
 for(const [index,slot]of slots.entries()){
  const id=slot.id,card=nodes.get(id);if(!card)continue;
  if(card.dataset.layoutOrder!==String(index))card.dataset.layoutOrder=String(index);
  if(card.dataset.visualOrder!==String(ranks.get(id)))card.dataset.visualOrder=String(ranks.get(id));
  if(!packed&&(!changes||changes.has(card)))applyCardMetrics(card,width,height,sizes[id],!!before);
  const target=placeholder?.dataset.dragFor===id?placeholder:card;
  const column=`${slot.column+1} / span ${slot.columns}`,row=`${slot.row+1} / span ${slot.rows}`;
  if(target.style.gridColumn!==column)target.style.gridColumn=column;
  if(target.style.gridRow!==row)target.style.gridRow=row;
  if(target===card&&!changes){card.style.height='100%';card.style.aspectRatio='auto';card.style.maxHeight='none';}
 }
 // DOM order also defines Tab order, while data-layout-order retains the saved intent.
 if(!grid.querySelector('.device-drag-ghost')){
  const parent=grid as HTMLElement & {moveBefore?:(node:Node,child:Node|null)=>void};
  const focus=document.activeElement instanceof HTMLElement&&grid.contains(document.activeElement)?document.activeElement:undefined;
  visual.forEach((slot,index)=>{
   const card=nodes.get(slot.id),at=grid.children[index]??null;
   if(!card||card===at)return;
   if(parent.moveBefore)parent.moveBefore(card,at);else parent.insertBefore(card,at);
  });
  if(focus?.isConnected&&document.activeElement!==focus)focus.focus({preventScroll:true});
 }
 if(!before)return;
 // Measure every destination before starting any animation, so reads do not flush successive writes.
 const destinations=cards.map(card=>card.getBoundingClientRect());
 const play=[...headers].map(([card,from])=>from&&measureCardMotion(card,from));
 const visible=(r:DOMRect)=>r.top<innerHeight&&r.bottom>0&&r.left<innerWidth&&r.right>0;
 const running:Animation[]=[];
 for(const start of play)start?.();
 for(const [index,card] of cards.entries()){
  const first=before.get(card)!,last=destinations[index];
  if(Math.abs(first.x-last.x)+Math.abs(first.y-last.y)+Math.abs(first.width-last.width)+Math.abs(first.height-last.height)<.5)continue;
  const resized=Math.abs(first.width-last.width)+Math.abs(first.height-last.height)>.5;
  if(!resized&&!visible(first)&&!visible(last))continue;
  const moved=Math.abs(first.x-last.x)+Math.abs(first.y-last.y)>.01;
  const frames:PropertyIndexedKeyframes={};
  if(moved)frames.translate=[`${first.x-last.x}px ${first.y-last.y}px`,'none'];
  if(resized){
   frames.width=[`${first.width}px`,`${last.width}px`];
   frames.height=[`${first.height}px`,`${last.height}px`];
  }
  const animation=card.animate(frames,cardResizeTiming);
  motions.set(card,animation);
  running.push(animation);
 }
 const reduce=()=>{if(media.matches)for(const animation of running)animation.cancel();};
 media.addEventListener('change',reduce);
 void Promise.allSettled(running.map(a=>a.finished)).then(()=>media.removeEventListener('change',reduce));
}
