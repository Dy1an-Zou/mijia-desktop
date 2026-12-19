import type {CardControl, Device, HomeCardEntry, HomeCardStatus} from './types';
import type {SceneShortcutLayout} from './scene-shortcut-preferences';
import {thermometer, type HomeScene} from './home-scenes';
import {monitorEligible} from './monitor';

export const groupTitles={
  running:'正在运行', security:'安防', idle:'已关闭 · 待机', other:'其他设备', offline:'离线'
} as const;
export type OverviewGroup=keyof typeof groupTitles;

// These hints choose artwork only. Capabilities and command bindings always come from the native card.
export function overviewKind(device:Device) {
  const type=device.specType?.split(':')[3] || device.model.split('.')[1];
  if(monitorEligible(device))return 'camera';
  if(thermometer(device))return 'sensor';
  switch(type){
    case 'light': case 'lamp': case 'ceiling-light': case 'bulb': return 'light';
    case 'air-conditioner': case 'air-condition-outlet': case 'acpartner': case 'aircondition': return 'climate';
    case 'curtain': case 'roller-shutter': return 'curtain';
    case 'fan': case 'ceiling-fan': return 'fan';
    case 'switch': case 'relay': case 'control-panel': return 'switch';
    case 'television': case 'tv': return 'tv';
    case 'washer': case 'washer-dryer': return 'washer';
    case 'airer': return 'airer';
    default:return 'device';
  }
}

export function overviewGroup(device:Device,card?:HomeCardEntry,headerPower?:boolean):OverviewGroup {
  if(monitorEligible(device))return 'security';
  if(!device.online)return 'offline';
  if(headerPower!==undefined&&card?.kind!=='curtain'&&!card?.group)
    return headerPower?'running':'idle';
  if(!card)return 'other';
  if(card.kind==='curtain' && card.action==='pause')return 'running';
  if(card.group?.members.some(m=>m.selected===true))return 'running';
  if(card.selected==null)return 'other';
  return card.selected?'running':'idle';
}

// At most one expanded card of each kind, in the user's own room order.
export function featuredDevices(devices:readonly Device[],read:(d:Device)=>HomeCardEntry|undefined) {
  const chosen=new Map<string,{id:string;active:boolean}>();
  for(const device of devices){
    if(!device.online||device.sharedReadOnly)continue;
    const kind=overviewKind(device);
    if(!['light','climate','curtain'].includes(kind)||chosen.get(kind)?.active)continue;
    const active=overviewGroup(device,read(device))==='running';
    if(active||!chosen.has(kind))chosen.set(kind,{id:device.did,active});
  }
  return new Set([...chosen.values()].map(item=>item.id));
}

export function environmentReadings(devices:readonly Device[],read:(d:Device)=>HomeCardStatus|undefined){
  const result:{temperature?:number;humidity?:number}={};
  for(const device of devices){
    if(!device.online||!thermometer(device))continue;
    for(const field of read(device)?.fields??[]){
      if(!field.live||!field.visible||field.writable||typeof field.value!=='number')continue;
      const {label,unit,divisor,binding}=field.format;
      // Native status formats may suppress the translated label entirely.
      const property=binding?.match(/(?:^|:)([^:]+):[^:]+:[^:]*(?::(?:true|false))?$/)?.[1];
      if(divisor!=null&&(!Number.isFinite(divisor)||divisor<=0))continue;
      const v=field.value/(divisor??1);
      if((property?property==='temperature':/^(环境|室内|当前)?温度$/.test(label))&&/^(℃|°C|celsius)$/i.test(unit)&&v>=-60&&v<=100)
        result.temperature??=Math.round(v*10)/10;
      if((property?property==='relative-humidity':/^(相对|环境|室内|当前)?湿度$/.test(label))&&unit==='%'&&v>=0&&v<=100)
        result.humidity??=Math.round(v*10)/10;
    }
    if(result.temperature!==undefined&&result.humidity!==undefined)break;
  }
  return result;
}

export function overviewScenes(scenes:readonly HomeScene[],room:string,saved?:SceneShortcutLayout):SceneShortcutLayout {
  if(saved)return saved;
  const defaults=room==='*'?[...scenes.filter(s=>s.common),...scenes.filter(s=>!s.common)]:[];
  return {sceneIds:defaults.slice(0,4).map(s=>s.id),hiddenSceneIds:[]};
}

// Presentation only. A preset always sends an exact supported Kelvin step.
// Keep the unsnapped reading in the session for confirmations and rollback.
export function overviewControl(control:CardControl):CardControl {
  if(control.kind!=='slider'||control.label!=='色温'||control.range?.unit!=='K')return control;
  const {min,max,step}=control.range;
  if(![min,max,step].every(Number.isSafeInteger)||step<=0||min<1000||max>20000)return control;
  const n=Math.floor((max-min)/step);
  if(n<2)return control;
  const stops=[min,min+Math.round(n/2)*step,min+n*step];
  const options=['暖光','自然','冷白'].map((label,i)=>({label,value:stops[i]}));
  const current=control.value;
  const value=typeof current==='number'&&current>=min&&current<=max
    ?stops.reduce((a,b)=>Math.abs(current-b)<Math.abs(current-a)?b:a):null;
  return {...control,kind:'choices',value,options,range:null};
}
