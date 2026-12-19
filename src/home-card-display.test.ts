import {describe,it,expect,vi} from 'vitest';
import {confirmGroupCaption,projectCardStatus,retainConfirmedStatus,liveCurtainPosition} from './home-card-display';
import {PropertyOperations} from './property-operations';
import {CardControlSession} from './card-control-session';
import {SwitchGroupSession} from './switch-group-session';
import type {HomeCardStatus,HomeCardStatusField,HomeCardPresentation,HomeCardEntry,Json} from './types';
const ticks=async()=>{for(let n=0;n<40;n++)await Promise.resolve();};
const field=(id:string,value:Json,text:string,rest:Partial<HomeCardStatusField>={}):HomeCardStatusField=>({id,value,text,writable:true,visible:true,live:true,format:{kind:'boolean',label:'',options:[],unit:'',precision:null,min:null,max:null,integral:false,percentage:false},gates:[],...rest});
const status=(fields:HomeCardStatusField[]):HomeCardStatus=>({did:'d',text:fields.filter(f=>f.visible).map(f=>f.text).join(' '),revision:1,readStartedAt:Date.now(),fields});
const numeric=(id:string,value:number,text:string,unit='%',writable=true)=>field(id,value,text,{writable,format:{kind:'number',label:'',options:[],unit,precision:0,min:0,max:100,integral:true,percentage:false}});

describe('curtain readout',()=>{
 const position=(n:number)=>{
  const f=numeric('2:3',n,n>=98?'全开':'全关','%',false);
  f.format.kind='position';
  return f;
 };
 it.each([[0,'全关'],[1,'打开1%'],[2,'打开2%'],[98,'打开98%'],[99,'打开99%'],[100,'全开']] as const)('keeps a reported %i%% exact', (n,text)=>{
  const s=status([position(n)]);
  expect(projectCardStatus(s,[])).toBe(text);
  expect(liveCurtainPosition(s,'2:4')).toBe(n);
 });
 it('never promotes a stale, hidden, writable, invalid or unrelated reading to a live opening',()=>{
  const p=position(99);
  for(const bad of [{live:false,liveAt:100},{visible:false},{writable:true},{value:null},{value:101},{value:-1},{id:'3:3'},{id:'2:4'}])
   expect(liveCurtainPosition(status([{...p,...bad}]),'2:4')).toBeUndefined();
  expect(liveCurtainPosition(status([p,{...p,id:'2:5'}]),'2:4')).toBeUndefined();
  expect(liveCurtainPosition(status([p]),undefined)).toBeUndefined();
  expect(liveCurtainPosition(status([numeric('2:3',99,'99%','%',false)]),'2:4')).toBeUndefined();
 });
 it('accepts fractional openings only when the device allows them',()=>{
  const p=position(72.5);
  expect(liveCurtainPosition(status([p]),'2:4')).toBeUndefined();
  p.format.integral=false;
  expect(liveCurtainPosition(status([p]),'2:4')).toBe(72.5);
  expect(projectCardStatus(status([p]),[])).toBe('打开72.5%');
 });
});
describe('one display state for captions and controls',()=>{
 it('never scales a raw meter baseline in place when the power gate changes',()=>{
  const watts=numeric('5:6',1600,'','W',false);
  Object.assign(watts.format,{max:6553500,precision:null,divisor:100});
  watts.gates=[{enable:[{field:'2:1',value:true}],disable:null,unknown:false}];
  const snapshot=status([field('2:1',false,'关'),watts]);
  expect(projectCardStatus(snapshot,[{fieldId:'2:1',value:true,order:1}])).toBe('开 16W');
  expect(watts.value).toBe(1600);
  expect(projectCardStatus(snapshot,[])).toBe(snapshot.text);
 });
 it('settles the group caption from the same live samples as the button without changing protected or missing fields',()=>{
  const original=status([field('2:1',true,'开'),field('3:1',true,'开'),field('4:1',true,'开')]);
  const card:HomeCardEntry={did:'d',kind:'power',selected:false,enabled:true,visible:true,highlight:false,reason:null,binding:{siid:2,piid:1},action:'on',cardType:1,group:{id:'group',revision:3,members:[{id:'2:1',selected:false},{id:'3:1',selected:null}]}};
  const next=confirmGroupCaption(original,card)!;
  expect(next.text).toBe('关 开 开');expect(original.text).toBe('开 开 开');
  expect(retainConfirmedStatus(next,original)).toBe(next);
 });
 it('rolls back cross-window dependent projections without undoing a later independent intention',()=>{const session=new CardControlSession(()=>new Promise(()=>{}),()=>{}),p:HomeCardPresentation={did:'d',templateId:'t',revision:1,headerControl:'p',rows:[['b']],controls:[{id:'p',fieldId:'2:1',kind:'toggle',label:'电源',value:false,enabled:true,reason:null,options:[],range:null},{id:'b',fieldId:'2:2',kind:'slider',label:'亮度',value:40,enabled:false,reason:null,options:[],range:{min:1,max:100,step:1,unit:'%'}}],projections:[{controlId:'p',value:true,effects:[{fieldId:'2:1',value:true}],controls:[{id:'b',enabled:true,value:null,label:'亮度'}]}]};session.accept(p);session.reflect(['p'],true,1);session.reflect(['b'],80,2);expect(projectCardStatus(status([field('2:1',false,'关'),numeric('2:2',40,'40%')]),session.displayIntents)).toBe('开 80%');session.rejectNative('2:1',1);expect(session.displayIntents).toEqual([]);expect(session.presentation?.controls[1]).toMatchObject({value:40,enabled:false});session.reflect(['p'],true,3);session.rejectNative('2:1',1);expect(session.presentation?.controls[0].value).toBe(true);session.dispose();});
 it('projects only operated normal keys and preserves a protected channel and order',()=>{const s=status([field('2:1',true,'开'),field('3:1',true,'开'),field('4:1',true,'开')]),before=structuredClone(s);expect(projectCardStatus(s,[{fieldId:'2:1',value:false,order:1},{fieldId:'3:1',value:false,order:1}])).toBe('关 关 开');expect(s).toEqual(before);});
 it('keeps the order of unknown and known keys in confirmed and projected captions',()=>{
  expect(projectCardStatus(status([field('3:1',true,'开')]),[{fieldId:'3:1',value:false,order:1}])).toBe('关');
  const mixed=status([field('2:1',null,'未读取'),field('3:1',true,'开')]);
  expect(projectCardStatus(mixed,[])).toBe('— 开');
  expect(projectCardStatus(mixed,[{fieldId:'3:1',value:false,order:1}])).toBe('— 关');
  expect(mixed.fields?.[0].value).toBeNull();
 });
 it('uses the latest order for the same field and retains unrelated numbers',()=>{const s=status([numeric('2:2',40,'40%'),numeric('7:1',24,'24℃','℃',false)]);expect(projectCardStatus(s,[{fieldId:'2:2',value:70,order:2},{fieldId:'2:2',value:50,order:1},{fieldId:'7:1',value:90,order:3}])).toBe('70% 24℃');});
 it('honors power dependencies and original enum/number formatting',()=>{const power=field('2:1',false,'',{visible:false}),brightness=numeric('2:2',40,'');brightness.gates=[{enable:null,disable:[{field:'2:1',value:false}],unknown:false}];const s=status([power,brightness]);expect(projectCardStatus(s,[{fieldId:'2:1',value:true,order:1}])).toBe('40%');expect(projectCardStatus(s,[{fieldId:'2:1',value:true,order:1},{fieldId:'2:2',value:65,order:2}])).toBe('65%');expect(projectCardStatus(s,[{fieldId:'2:1',value:false,order:3}])).toBe('');});
 it('formats device enums from real values rather than their index',()=>{const f=field('3:2',7,'打开',{format:{kind:'enum',label:'',options:[{value:7,text:'打开'},{value:8,text:'暂停'},{value:9,text:'关闭'}],unit:'',precision:null,min:null,max:null,integral:true,percentage:false}});expect(projectCardStatus(status([f]),[{fieldId:'3:2',value:9,order:1}])).toBe('关闭');});
 it('does not replace localized prose, unknown templates or invalid values',()=>{const s={did:'d',text:'原始描述'};expect(projectCardStatus(s,[{fieldId:'2:1',value:true,order:1}])).toBe('原始描述');const n=status([numeric('2:2',40,'40%')]);expect(projectCardStatus(n,[{fieldId:'2:2',value:101,order:1}])).toBe('40%');});
 it('does not invent actual curtain position, sensor readings or completion',()=>{const s=status([numeric('2:3',25,'25%','%',false)]);expect(projectCardStatus(s,[{fieldId:'2:3',value:100,order:1}])).toBe('25%');});
 it('can project a bound action effect without modifying the read-only snapshot',()=>{const f=field('2:1',0,'待机',{writable:false,format:{kind:'enum',label:'',options:[{value:0,text:'待机'},{value:1,text:'清扫中'},{value:2,text:'已暂停'}],unit:'',precision:null,min:null,max:null,integral:true,percentage:false}}),s=status([f]);expect(projectCardStatus(s,[{fieldId:'2:1',value:1,order:1,effect:true}])).toBe('清扫中');expect(f.value).toBe(0);});
 it('cache fallback retains the previous live value and remains marked non-live',()=>{const a=status([numeric('2:2',40,'40%')]),b={...status([numeric('2:2',90,'90%')]),revision:2};b.fields![0].live=false;expect(retainConfirmedStatus(a,b).fields![0]).toMatchObject({value:40,text:'40%',live:false});expect(retainConfirmedStatus(b,a)).toBe(b);});
 it('repeated passive failures cannot renew the last live reading',()=>{
  vi.useFakeTimers();try{
   const fresh=status([numeric('2:2',40,'40%')]);
   const missing=(revision:number)=>({...status([{...fresh.fields![0],value:null,text:'',live:false}]),revision});
   expect(retainConfirmedStatus(fresh,status([field('2:2',null,'',{live:false})])).text).toBe('');
   expect(retainConfirmedStatus(fresh,{...missing(2),did:'other'}).text).toBe('');
   vi.advanceTimersByTime(20000);
   const carried=retainConfirmedStatus(fresh,missing(2));expect(carried.text).toBe('40%');
   vi.advanceTimersByTime(10001);
   expect(retainConfirmedStatus(carried,missing(3)).fields?.[0].value).toBe(null);
  }finally{vi.useRealTimers();}
 });
 it('first read error rolls captions and values back together, cancelling dependent projections',async()=>{vi.useFakeTimers();try{const ops=new PropertyOperations(async()=>({outcome:'pending',message:''}),async()=>{throw Error('read failed');},()=>{}),s=status([field('2:1',false,'关'),numeric('2:2',40,'40%')]);ops.write('2:1',true,false);ops.write('2:2',80,40,[{key:'2:1',revision:ops.get('2:1')!.revision}]);const display=()=>projectCardStatus(s,ops.entries().filter(([,p])=>p.pending).map(([fieldId,p])=>({fieldId,value:p.target,order:p.displayOrder!})));expect(display()).toBe('开 80%');await ticks();await vi.advanceTimersByTimeAsync(1001);expect(display()).toBe('关 40%');expect(ops.pendingCount).toBe(0);ops.reset();}finally{vi.useRealTimers();}});
 it('a late confirmation failure cannot roll back a newer value or a new account',async()=>{let reject!:(e:unknown)=>void;const ops=new PropertyOperations(async()=>({outcome:'pending',message:''}),()=>new Promise((_,r)=>reject=r),()=>{},async()=>{});ops.write('2:2',50,40);await ticks();ops.write('2:2',80,40);reject(Error('old read'));await ticks();expect(ops.get('2:2')?.target).toBe(80);ops.reset();expect(ops.entries()).toEqual([]);});
 it('template effects and numeric values feed captions in the same interaction frame',()=>{const p:HomeCardPresentation={did:'d',templateId:'t',revision:1,headerControl:'p',rows:[['b']],controls:[{id:'p',fieldId:'2:1',kind:'toggle',label:'电源',value:false,enabled:true,reason:null,options:[],range:null},{id:'b',fieldId:'2:2',kind:'slider',label:'亮度',value:40,enabled:false,reason:null,options:[],range:{min:1,max:100,step:1,unit:'%'}}],projections:[{controlId:'p',value:true,effects:[{fieldId:'2:1',value:true}],controls:[{id:'b',enabled:true,value:null,label:'亮度'}]}]},session=new CardControlSession(()=>new Promise(()=>{}),()=>{}),s=status([field('2:1',false,'关'),numeric('2:2',40,'40%')]);session.accept(p);session.write('p',true);session.write('b',75);expect(projectCardStatus(s,session.displayIntents)).toBe('开 75%');session.dispose();});
 it('a group read failure removes only failed member projections',async()=>{vi.useFakeTimers();try{const c:HomeCardEntry={did:'d',kind:'power',selected:false,enabled:true,visible:true,highlight:false,reason:null,binding:{siid:2,piid:1},action:'on',cardType:1,group:{id:'g',revision:1,members:[{id:'2:1',selected:false},{id:'3:1',selected:false}]}},s=status([field('2:1',false,'关'),field('3:1',false,'关'),field('4:1',true,'开')]);const session=new SwitchGroupSession(async(_,on,requestId,confirmOnly)=>({homeId:'h',requestId,sequence:1,target:on,card:{...c,group:{...c.group!,revision:confirmOnly?2:1,readStartedAt:Date.now()}},failed:confirmOnly?['2:1']:[],readback:!!confirmOnly}),()=>{});session.accept(c);session.write(true);await ticks();await vi.advanceTimersByTimeAsync(1001);expect(projectCardStatus(s,session.displayIntents)).toBe('关 开 开');session.dispose();}finally{vi.useRealTimers();}});
});
