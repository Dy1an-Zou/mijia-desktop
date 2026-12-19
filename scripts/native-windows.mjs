// Build the native Windows edition independently of Vite and Tauri.
import { spawnSync } from 'node:child_process';
import {randomUUID,createHash} from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';
import assert from 'node:assert/strict';

const mode = process.argv[2] || 'test';
const target = 'x86_64-pc-windows-msvc';
const manifest = 'src-tauri/Cargo.toml';
const cargoTarget = path.resolve(process.env.CARGO_TARGET_DIR || 'src-tauri/target');
const nativeOut = path.join(cargoTarget,'native');
const dotnet = process.env.MIJIA_DOTNET || 'dotnet';
const flags = ['--locked','--manifest-path',manifest,'--target',target,'--no-default-features','--features','native-core'];
const project = 'native/windows/Mijia.Native.csproj';
const env = {...process.env,DOTNET_NOLOGO:'1',DOTNET_CLI_TELEMETRY_OPTOUT:'1',CARGO_TERM_COLOR:'never'};

function run(file,args,capture=false,extra={}) {
  const res=spawnSync(file,args,{env:{...env,...extra},encoding:'utf8',windowsHide:true,stdio:capture?['ignore','pipe','inherit']:'inherit',maxBuffer:8*1024*1024});
  if(res.error) throw res.error;
  if(res.status!==0) throw Error(path.basename(file)+' '+args[0]+' failed: '+res.status);
  return res.stdout;
}
function checkCore(){
  const deps=run('cargo',['tree',...flags,'--prefix','none','-e','normal,build'],true);
  assert.match(deps,/^mijia-desktop v/m);
  assert.doesNotMatch(deps,/^(?:tauri(?:-| )|wry |webview2-|tao )/im);
  assert.match(deps,/^rmcp v/m);
  const crates=Array.from(deps.matchAll(/^([\w.-]+) v([\w.+-]+)/gm),m=>m[1]+'-'+m[2]);
  fs.mkdirSync(nativeOut,{recursive:true});
  fs.writeFileSync(path.join(nativeOut,'core-dependencies.json'),JSON.stringify([...new Set(crates)].sort(),null,2));
  console.log('Core dependency graph verified: MCP present, Tauri, Wry and WebView2 absent.');
}
function testCore() {
  const local=path.join(nativeOut,'isolated-profile');
  fs.mkdirSync(local,{recursive:true});
  run('cargo',['test',...flags,'--lib','--','native::','card_control_ipc_starts','card_control_and_confirmation_futures',
    'switch_group_and_detail_controls','queued_same_field_coalesces','group_excludes_wireless','a_mode_change_is_checked'],
    false,{LOCALAPPDATA:local,APPDATA:local});
}
function testUiModel() {
  const out=path.join(nativeOut,'tests');
  run(dotnet,['build','native/tests/Mijia.Control.Tests.csproj','-c','Release',
    '--artifacts-path',path.join(nativeOut,'test-artifacts'),'-o',out,'--nologo','-p:NuGetAudit=false',
    ...(env.MIJIA_NUGET_SOURCE?['--source',env.MIJIA_NUGET_SOURCE]:[])]);
  run(dotnet,[path.join(out,'Mijia.Control.Tests.dll')]);
}
function buildUi(output,configuration='Release',verify=false){
  run(dotnet,['publish',project,'-p:NativeVerify='+verify,'-c',configuration,'-r','win-x64','--self-contained','false',
    '--artifacts-path',path.join(nativeOut,verify?'verify-artifacts':'artifacts'),'-o',output,'--nologo','-p:NuGetAudit=false','-p:RestoreIgnoreFailedSources=true',...(env.MIJIA_NUGET_SOURCE?['--source',env.MIJIA_NUGET_SOURCE]:[])]);
  for(const file of ['Mijia.Native.exe','Mijia.Native.pri','App.xbf','icon.ico']){
    assert.ok(fs.statSync(path.join(output,file)).size>0,'Missing WinUI resource: '+file);
  }
  assert.deepEqual(fs.readdirSync(output,{recursive:true}).filter(s=>/webview2|msedgewebview/i.test(s)),[]);
}
function verify(release=false, rounds=1) {
  checkCore();
  testUiModel();
  const output=path.join(nativeOut,'verification-ui');
  buildUi(output,'Release',true);
  // Reuse only a pinned standalone fixture build during layout-only checks.
  const input=env.MIJIA_UI_TEST_CORE;
  assert.ok(!release || !input, 'production requires a fresh core');
  const optimized=release || mode==='profile';
  const profile=optimized?'release':'debug';
  if(input){
    assert.equal(createHash('sha256').update(fs.readFileSync(input)).digest('hex'),process.argv[3]);
  } else {
    testCore();
    run('cargo',['build',...flags,'--bin','mijia-core',...(optimized?['--release']:[])]);
  }
  const core=input||path.join(cargoTarget,target,profile,'mijia-core.exe');
  fs.copyFileSync(core,path.join(output,'mijia-core.exe'));
  const results=[];
  for(let round=1;round<=rounds;round++) results.push(...trial(output,round));
  fs.writeFileSync(path.join(nativeOut,'native-benchmark.json'),JSON.stringify(results,null,2));
  if(release){
    const app=path.join(nativeOut,'app');
    buildUi(app);
    fs.copyFileSync(core,path.join(app,'mijia-core.exe'));
    assert.ok(!fs.existsSync(path.join(app,'verification')));
    assert.ok(!fs.readFileSync(path.join(app,'Mijia.Native.dll')).includes(Buffer.from('NativeChecks')));
    console.log('Standalone application ready.');
  }
}
function trial(output,round){
  const fixture=randomUUID().replaceAll('-','');
  const steps=path.join(output,'verification','steps.txt');
  const results=[];
  fs.mkdirSync(path.dirname(steps),{recursive:true});
  fs.writeFileSync(steps, '');
  try {
    for(const phase of ['first','again']){
      const res=spawnSync(path.join(output,'Mijia.Native.exe'),['--verify',fixture],{
        cwd:output,windowsHide:true,timeout:60000,stdio:'ignore',
        env:{...env,MIJIA_NATIVE_PHASE:phase,MIJIA_NATIVE_TRIAL:String(round),WEBVIEW2_BROWSER_EXECUTABLE_FOLDER:path.join(output,'no-runtime')}});
      if(res.error) throw res.error;
      assert.equal(res.status,0,'hidden UI run failed');
      assert.ok(fs.readFileSync(steps,'utf8').includes('finished '+phase));
      const report=JSON.parse(fs.readFileSync(path.join(output,'verification','ready-'+phase+'.json'),'utf8'));
      assert.equal(report.ui,res.pid);assert.equal(report.timings.length,100);
      results.push({phase,round,...report});
    }
    assert.equal(results[0].core,results[1].core);
    assert.notEqual(results[0].ui,results[1].ui);
    assert.doesNotMatch(fs.readFileSync(steps,'utf8'),/invalid capture/);
    for(const r of results) console.log('Native',round,r.phase,'startup',Math.round(r.readyMs),'ms, private',Math.round((r.uiPrivate+r.corePrivate)/1048576),'MiB');
    if(round===3)assert.match(fs.readFileSync(steps,'utf8'),/simulated abrupt UI exit/);
    return results;
  } finally {
    if(fs.existsSync(steps)){
      fs.copyFileSync(steps,path.join(output,'verification','trial-'+round+'.txt'));
      console.log(fs.readFileSync(steps,'utf8'));
    }
  }
}
if(process.platform!=='win32')throw Error('Windows x64 build required');
switch(mode) {
  case 'baseline': {
    const {legacy}=await import('./perf/native-legacy.mjs');
    await legacy({env,run,out:nativeOut,cargoTarget,target,manifest});
    break;
  }
  case 'verify': verify();break;
  case 'profile': verify(false,5);break;
  case 'release': verify(true,5);break;
  case 'probe': {
    checkCore();
    const errors=[];
    for(const task of [testUiModel,()=>buildUi(path.join(nativeOut,'ui')),testCore,()=>run('cargo',['build',...flags,'--bin','mijia-core'])]){
      try{task()}catch(e){errors.push(e.message)}
    }
    if(errors.length)throw Error(errors.join(', '));
    break;
  }
  case 'model':testUiModel();break;
  case 'deps': checkCore();break;
  case 'test':
    checkCore();
    testCore();
    break;
  case 'check': checkCore();run('cargo',['check',...flags,'--bin','mijia-core']);break;
  case 'legacy':run('cargo',['check','--locked','--manifest-path',manifest,'--target',target,'--lib']);break;
  case 'ui':buildUi(path.join(nativeOut,'ui'));break;
  default: throw Error('Unknown native mode');
}
