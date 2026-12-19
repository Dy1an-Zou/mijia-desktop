import {deviceCardFrame} from '../ui-kit/cards/card-frame';
import {applyCardMetrics} from './card-metrics';
import type {Device,HomeCardEntry,HomeCardIntent,HomeCardPresentation,HomeCardStatus,Json} from '../types';
import {updateCardControls} from './card-controls';
import {cardActive,type CardCaption} from '../home-cards';
import {batteryOnlyCleaner} from '../cleaner-battery';
import {element} from './dom';
import {homeShortcut} from './home-shortcut';
import {officialIcon} from '../icons';
import {cardSize,type CardSize} from '../card-size';

export { deviceCardFrame };

export function updateDeviceCaption(card:HTMLElement,caption:CardCaption):void {
 const line=card.querySelector<HTMLElement>('.device-room');
 if(!line)return;
 if(typeof caption==='string'){
  if(line.childElementCount || line.textContent!==caption)line.textContent=caption;
  line.classList.remove('router-summary');
  return;
 }
 const {room,primary,extra}=caption;
 const text=[room,primary].filter(Boolean).join(' | ')+(extra?' · '+extra:'');
 if(line.classList.contains('router-summary') && line.textContent===text)return;
 const lead=element('span','router-lead');
 if(room)lead.append(element('span','router-room',room));
 lead.append(element('span','router-primary',(room?' | ':'')+primary));
 line.classList.add('router-summary');
 line.replaceChildren(lead);
 if(extra)line.append(element('span','router-extra',' · '+extra));
}

/** Desktop card markup, independent of arrangement, drag, account, and IPC. */
export function deviceCardView(o:{size?:CardSize;device:Device;shortcut:HomeCardEntry|undefined;pending:boolean;artwork:HTMLElement;caption:CardCaption;selected:boolean;open:()=>void;activate:(intent:HomeCardIntent)=>void;presentation?:HomeCardPresentation;status?:HomeCardStatus;activateControl?:(id:string,value:Json)=>void}):HTMLElement {
 const {device,shortcut}=o;
 const label=`${device.name}，${device.online?'在线':'离线'}，查看设备功能`;
 const card=deviceCardFrame({id:device.did,name:device.name,caption:typeof o.caption==='string'?o.caption:'',artwork:o.artwork,
  entranceLabel:label,open:o.open,size:o.size,shortcut:homeShortcut(device,shortcut,o.pending,o.activate)});
 if(o.artwork.dataset.overviewKind)card.dataset.overviewKind=o.artwork.dataset.overviewKind;
 if(typeof o.caption!=='string')updateDeviceCaption(card,o.caption);
 card.classList.toggle('offline',!device.online);
 card.classList.toggle('is-active',cardActive(shortcut,device));
 card.dataset.focusKey=`device-${device.did}`;card.tabIndex=-1;
 if(batteryOnlyCleaner(device))card.dataset.batteryOnly='true';
 card.setAttribute('aria-label',label);
 card.setAttribute('aria-pressed',String(o.selected));card.setAttribute('aria-description',device.unsupportedReason?`${device.name}：${device.unsupportedReason}`:device.name);
 const selected=element('span','device-select-indicator',officialIcon('home:selected'));selected.setAttribute('aria-hidden','true');card.append(selected);
 updateCardControls(card,o.presentation,o.activateControl??(()=>{}),true,o.status);applyCardMetrics(card,240,192,cardSize(o.size));return card;
}
