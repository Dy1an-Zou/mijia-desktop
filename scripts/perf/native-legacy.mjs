// 1440x930 includes the legacy 40-unit caption. The native client uses a
// system caption and 1440x890 of content. Neither window is shown.
// Build a private copy of the legacy front end without touching dist or the
// installed program. No application commands are registered.
import {spawn,spawnSync} from 'node:child_process';
import {once} from 'node:events';
import {setTimeout as pause} from 'node:timers/promises';
import path from 'node:path';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {build} from 'vite';

export async function legacy({env,run,out,cargoTarget,target,manifest}) {
  run(process.execPath,['node_modules/typescript/bin/tsc','--noEmit']);
  const dist=path.join(out,'web-fixture');
  const spec=fs.readFileSync('scripts/check-home-overview.mjs','utf8');
  const fixture=spec.slice(spec.indexOf('function fixture()'),spec.indexOf('const target=')).trim();
  assert.ok(fixture.startsWith('function fixture()') && fixture.endsWith('}'));
  await build({logLevel:'error',build:{outDir:dist,emptyOutDir:false}});
  for(const item of fs.readdirSync(dist,{recursive:true})){
    if(!item.endsWith('.js'))continue;
    const file=path.join(dist,item);
    fs.writeFileSync(file,fs.readFileSync(file,'utf8').replaceAll('__TAURI_INTERNALS__','__OFFLINE_MIJIA__'));
  }
  fs.writeFileSync(path.join(dist,'fixture.js'),'('+fixture.replaceAll('__TAURI_INTERNALS__','__OFFLINE_MIJIA__')+')();\n('+legacyProbe.toString()+')();');
  const index=path.join(dist,'index.html');
  fs.writeFileSync(index,fs.readFileSync(index,'utf8').replace('<head>','<head><script src="/fixture.js"></script>'));
  // An absolute drive letter parses as a URL scheme in FrontendDist.
  // Tauri resolves a relative directory against the manifest directory.
  const frontendDist=path.relative(path.resolve(path.dirname(manifest)),dist);
  assert.ok(!path.isAbsolute(frontendDist),'place the temporary build on the same drive as the manifest');
  const config=JSON.stringify({build:{frontendDist,devUrl:null},app:{windows:[]},identifier:'io.mijiadesktop.offline.compare'});
  run('cargo',['build','--locked','--manifest-path',manifest,'--target',target,'--release',
    '--features','tauri/custom-protocol','--example','windows-baseline'],false,{TAURI_CONFIG:config});
  const exe=path.join(cargoTarget,target,'release','examples','windows-baseline.exe');
  const reports=[];
  const dir=path.join(out,'legacy-offline');
  fs.mkdirSync(dir,{recursive:true});
  const host=path.join(dir,'windows-baseline.exe');
  fs.copyFileSync(exe,host);
  const final=path.join(dir,'finish'),file=path.join(dir,'comparison.json');
  for(let i=0;i<5;i++){
    // Only the two disposable signals from the previous trial.
    if(i){fs.unlinkSync(final);fs.unlinkSync(file);}
    const started=performance.now();
    const proc=spawn(host,[],{windowsHide:true,cwd:dir,env,stdio:'ignore'});
    const exited=once(proc,'exit');
    try{
      let report;
      while(performance.now()-started<20000 && proc.exitCode===null){
        if(fs.existsSync(file)){
          const text=fs.readFileSync(file,'utf8');
          if(text.endsWith('}')){report=JSON.parse(text);break;}
        }
        await pause(10);
      }
      const progress=path.join(dir,'progress.json');
      if(!report && fs.existsSync(progress))console.error(fs.readFileSync(progress,'utf8'));
      assert.ok(report,'legacy fixture did not mount, exit code '+proc.exitCode);
      assert.equal(report.pid,proc.pid);
      assert.equal(report.updated,100,'preview values did not render');
      await pause(1200);
      const ps='$ids=@('+proc.pid+');$all=Get-CimInstance Win32_Process -Property ParentProcessId,ProcessId,Name;'+
        'for($level=0;$level -lt 6;$level++){$more=@($all | Where-Object { $_.ParentProcessId -in $ids -and $_.ProcessId -notin $ids -and $_.Name -eq "msedgewebview2.exe" } | Select-Object -ExpandProperty ProcessId);if(!$more){break};$ids+=$more};'+
        '$procs=Get-Process -Id $ids -ErrorAction SilentlyContinue;$born=[DateTimeOffset]((Get-Process -Id $ids[0]).StartTime);[pscustomobject]@{started=$born.ToUnixTimeMilliseconds();count=@($procs).Count;privateBytes=($procs|Measure-Object PrivateMemorySize64 -Sum).Sum;working=($procs|Measure-Object WorkingSet64 -Sum).Sum}|ConvertTo-Json -Compress';
      const memory=spawnSync('pwsh.exe',['-NoProfile','-NonInteractive','-Command',ps],{encoding:'utf8',windowsHide:true,timeout:20000});
      assert.equal(memory.status,0);
      const stat=JSON.parse(memory.stdout),ready=report.ready-stat.started;
      const sample={...report,fixtureCards:report.count,readyMs:ready,...stat};
      assert.ok(ready>0 && ready<20000);
      assert.ok(sample.count>=2 && sample.privateBytes>0);
      reports.push(sample);
      console.log('Legacy sample',i,'startup',Math.round(ready),'ms, private',Math.round(sample.privateBytes/1048576),'MiB, processes',sample.count);
    } finally {
      fs.writeFileSync(final,'');
      const [code]=await exited;
      assert.equal(code,0);
    }
  }
  fs.writeFileSync(path.join(out,'legacy-benchmark.json'),JSON.stringify(reports,null,2));
}
// Invoked in the isolated HTML fixture, after the normal browser UI has
// mounted. No debug port and no native account or device commands.
function legacyProbe(){
  const fixtureStart=Date.now();
  let sent=false;
  // Simulate a foreground page for the old app's display scheduling only.
  // The OS window remains hidden for the entire measurement.
  Object.defineProperty(document,'hidden',{get:()=>false});
  Object.defineProperty(document,'visibilityState',{get:()=>'visible'});
  // A hidden WebView may never deliver intersection or frame events.
  // Use the app's built-in all-visible fallback for its card scheduler.
  window.IntersectionObserver=undefined;
  const report=data=>{document.title='FIXTURE:'+JSON.stringify(data);};
  document.addEventListener('DOMContentLoaded',()=>report({progress:[0]}));
  const diagnostic=setInterval(()=>{
    if(sent)return;
    const progress=['.home-screen','.overview-grid [data-device-id]','.overview-grid .has-card-template','.scene-task','[data-device-id="lamp"] input[type=range]']
      .map(selector=>document.querySelectorAll(selector).length);
    report({progress:[...progress,window.calls.length,window.errors.length]});
  },2000);
  const check=(wake)=>{
    if(sent || document.querySelectorAll('.overview-grid .has-card-template').length!==3 ||
       document.querySelectorAll('.scene-task').length!==4) return;
    const count=new Set(Array.from(document.querySelectorAll('.overview-grid [data-device-id]')).map(el=>el.dataset.deviceId)).size;
    const field=document.querySelector('[data-device-id="lamp"] input[type=range]');
    if(!field || count!==17 || field.getBoundingClientRect().width<=0)return;
    const ready=Date.now();
    clearInterval(diagnostic);
    clearInterval(ticker);
    sent=true;
    const start=performance.now();
    const timings=[];
    let updated=0;
    const heading=field.closest('[data-device-id]').querySelector('.card-control-slider-heading');
    field.dispatchEvent(new PointerEvent('pointerdown',{pointerId:17,bubbles:true,pointerType:'mouse',button:0}));
    for(let k=0;k<100;k++){
      const before=performance.now();
      field.value=String(1+(k%99));
      field.dispatchEvent(new Event('input',{bubbles:true}));
      timings.push(performance.now()-before);
      if(heading?.textContent.replace(/\s+/g,'').includes(field.value+'%'))updated++;
    }
    field.dispatchEvent(new PointerEvent('pointercancel',{pointerId:17,bubbles:true,pointerType:'mouse'}));
    const previewMs=performance.now()-start;
    report({count,ready,updated,wake,fixtureStart,timings:timings.map(n=>Math.round(n*1000)/1000),previewMs});
    observer.disconnect();
  };
  const ticker=setInterval(()=>check(1),16);
  const observer=new MutationObserver(()=>check(2));
  observer.observe(document,{subtree:true,childList:true,attributes:true});
  document.addEventListener('DOMContentLoaded',()=>check(3));
  window.addEventListener('load',()=>check(4));
}
