import {describe, expect, it} from 'vitest';
import type {Device, HomeCardEntry, HomeCardStatusField} from './types';
import {environmentReadings, featuredDevices, overviewControl, overviewGroup, overviewScenes} from './home-overview';

const device=(did:string,category='light',online=true):Device=>({
  did, name:did, specType:'urn:miot-spec-v2:device:'+category+':0000', model:'demo.'+category+'.v1',
  online, roomId:'living', roomName:'客厅'
});
const power=(selected:boolean|null):HomeCardEntry=>({
  did:'a', kind:'power', selected, visible:true, enabled:true, highlight:!!selected,
  binding:{siid:2, piid:1}, reason:null, action:selected?'off':'on', cardType:1
});

describe('home overview',()=>{
  it('never equates connectivity with power, or missing reports with off',()=>{
    expect(overviewGroup(device('a'))).toBe('other');
    expect(overviewGroup(device('a'),power(null))).toBe('other');
    expect(overviewGroup(device('a'),power(false))).toBe('idle');
    expect(overviewGroup(device('a'),power(true))).toBe('running');
    expect(overviewGroup(device('a'),undefined,true)).toBe('running');
    expect(overviewGroup(device('a'),power(true),false)).toBe('idle');
    expect(overviewGroup(device('a','light',false),power(true))).toBe('offline');
    expect(overviewGroup(device('a','camera'),power(true))).toBe('security');
    expect(overviewGroup(device('a','curtain'),{...power(null),kind:'curtain',action:'pause'})).toBe('running');
  });
  it('prefers live active devices for the three large controls without auto-starting video',()=>{
    const devices=[device('a'),device('b'),device('c','curtain'),device('d','camera'),device('e','air-conditioner',false),device('f','fan')];
    expect([...featuredDevices(devices,d=>power(d.did==='b'))]).toEqual(['b','c']);
  });
  it('only uses valid live sensor values, never a setpoint or battery percentage',()=>{
    const sensor=device('sensor','temperature-humidity-sensor');
    const field=(label:string,value:number,unit:string,live=true)=>({
      live, visible:true, value, format:{label,unit,kind:'number'}, writable:false
    } as HomeCardStatusField);
    const fields=[field('目标温度',21,'℃'),field('温度',28,'℃',false),field('电量',90,'%'),field('湿度',102,'%'),field('温度',24.6,'℃'),field('相对湿度',48,'%')];
    const status=()=>({did:'sensor',text:'',fields});
    expect(environmentReadings([sensor],status)).toEqual({temperature:24.6,humidity:48});
    expect(environmentReadings([{...sensor,online:false}],status)).toEqual({});
    expect(environmentReadings([device('ac','air-conditioner')],status)).toEqual({});
  });
  it('honours explicitly empty, hidden and room-specific scene selections',()=>{
    const scenes=['a','b','c','d','e'].map(id=>({id,name:id,roomIds:[],common:id==='e',icon:null}));
    const hidden={sceneIds:[],hiddenSceneIds:['a']};
    expect(overviewScenes(scenes,'*').sceneIds).toEqual(['e','a','b','c']);
    expect(overviewScenes(scenes,'*',hidden)).toBe(hidden);
    expect(overviewScenes(scenes,'*',{sceneIds:[],hiddenSceneIds:[]}).sceneIds).toEqual([]);
    expect(overviewScenes(scenes,'living').sceneIds).toEqual([]);
  });
  it('recognizes unlabeled native bindings and preserves zero without accepting a battery metric',()=>{
    const sensor=device('sensor','temperature-humidity-sensor');
    const fields=['temperature:float:celsius','battery-level:uint8:percentage','relative-humidity:uint8:percentage'].map((binding,i)=>({
      live:true, visible:true, writable:false,value:i===1?92:0,
      format:{kind:'number',unit:i?'%':'℃',label:i===1?'湿度':'',binding:sensor.specType+':'+binding+':false'}
    } as HomeCardStatusField));
    expect(environmentReadings([sensor],()=>({did:sensor.did,text:'',fields}))).toEqual({temperature:0,humidity:0});
  });
  it('maps light presets onto the actual device step without modifying confirmed values',()=>{
    const color={id:'color',kind:'slider' as const,label:'色温',value:3310,enabled:true,reason:null,options:[],
      range:{min:2700,max:6500,step:305,unit:'K'}};
    expect(overviewControl(color).options.map(o=>o.value)).toEqual([2700,4530,6360]);
    expect(overviewControl(color).value).toBe(2700);
    expect(overviewControl({...color,value:null}).value).toBeNull();
    expect(overviewControl({...color,range:{...color.range,unit:'%'}}).kind).toBe('slider');
    expect(color.value).toBe(3310);
  });
});
