import type {CardControl,HomeCardPresentation,HomeCardStatus,Json} from '../types';
import {icon} from '../icons';
import {reportCardLayout} from './card-metrics';
import {overviewControl} from '../home-overview';
import {liveCurtainPosition} from '../home-card-display';
import {updateCardControls as paint,type CardReading} from '../ui-kit/cards/card-controls';
export {fitCardControls,cancelCardControls,expectCardTemplate,settleCardTemplate} from '../ui-kit/cards/card-controls';

function cardReading(control:CardControl,status?:HomeCardStatus|null):CardReading|undefined{
 if(control.kind!=='reading')return;
 const unit=control.readingUnit;
 if(control.appearance!=='sensor-reading'||unit===undefined)return control.state?{text:control.state}:undefined;
 const {value,hourlyReading}=control;
 const valid=(n:unknown):n is number=>typeof n==='number' && Number.isFinite(n) && (unit!=='%' || n>=0 && n<=100);
 if(valid(value))return {text:`${value.toFixed(1)}${unit}`};
 if(hourlyReading && valid(hourlyReading.low) && valid(hourlyReading.high) && hourlyReading.low<=hourlyReading.high){
  const low=hourlyReading.low.toFixed(1),high=hourlyReading.high.toFixed(1);
  return {text:low===high?`${high}${unit}`:`${low}–${high}${unit}`};
 }
 const field=status?.fields?.find(field=>field.id===control.fieldId&&field.visible&&!field.writable);
 if(field?.text && field.format?.unit?.trim()===unit.trim() && field.format.divisor==null &&
    valid(field.value)){
  return {text:`${field.value.toFixed(1)}${unit}`,source:field.live||field.liveAt!=null?'上次读取':'云端记录'};
 }
}

export function updateCardControls(card:HTMLElement,presentation:HomeCardPresentation|undefined,activate:(id:string,value:Json)=>void,interactive=true,reported?:HomeCardStatus|null):void{
 const status=reported?.did===presentation?.did?reported:undefined;
 const readings=new Map(presentation?.controls.filter(control=>control.kind==='reading').map(control=>[control.id,cardReading(control,status)]));
 let shown=presentation;
 if(presentation&&card.dataset.overviewKind==='light'){
  shown={...presentation,controls:presentation.controls.map(overviewControl)};
 }else if(presentation&&card.dataset.overviewKind==='curtain'){
  shown={...presentation,controls:presentation.controls.map(c=>{
   if(c.appearance!=='curtain-position'||c.range?.unit!=='%')return c;
   const current=liveCurtainPosition(status??undefined,c.fieldId);
   return {...c,currentOpening:current};
  })};
 }
 paint(card,shown,activate,icon,interactive,id=>readings.get(id));
 reportCardLayout(card);
}
