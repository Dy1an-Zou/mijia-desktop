import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import path from 'node:path';import os from 'node:os';import net from 'node:net';
const out=path.resolve(process.argv[2]??'.cache/browser-regression');
const production=process.env.MIJIA_BROWSER_DIST==='1';
const productionScripts=['scripts/check-home-overview.mjs','scripts/check-production-ui.mjs'];
const selected=(process.env.MIJIA_BROWSER_SCRIPTS??'').split(',').filter(Boolean);
if(production&&selected.some(script=>!productionScripts.includes(script)))throw Error('Development fixtures require the dev server');
if(production)await fs.access('dist/index.html');
await fs.mkdir(out,{recursive:true});
const port=Number(process.env.MIJIA_BROWSER_CDP??9444);
const free=port=>new Promise((resolve,reject)=>{const server=net.createServer();server.once('error',()=>reject(Error('Required fixture port is in use: '+port)));server.listen(port,'127.0.0.1',()=>server.close(resolve));});
await free(1421);await free(port);
const candidates=[process.env.CHROME_PATH,path.join(process.env.PROGRAMFILES??'','Google/Chrome/Application/chrome.exe'),path.join(process.env['PROGRAMFILES(X86)']??'','Google/Chrome/Application/chrome.exe'),path.join(process.env.PROGRAMFILES??'','Microsoft/Edge/Application/msedge.exe'),'/usr/bin/google-chrome','/usr/bin/chromium'];
let browserPath;for(const candidate of candidates.filter(Boolean)){try{await fs.access(candidate);browserPath=candidate;break;}catch{}}if(!browserPath)throw Error('Set CHROME_PATH to an installed Chrome or Edge executable');
const profile=await fs.mkdtemp(path.join(os.tmpdir(),'mijia-offline-browser-'));
const viteLog=await fs.open(path.join(out,'vite.log'),'w');
const vite=spawn(process.execPath,['node_modules/vite/bin/vite.js',...(production?['preview']:[]),'--host','127.0.0.1','--port','1421','--strictPort'],{windowsHide:true,stdio:['ignore',viteLog.fd,viteLog.fd]});
await viteLog.close();
const browser=spawn(browserPath,['--headless=new','--disable-extensions','--disable-sync','--disable-background-networking','--no-first-run','--no-default-browser-check','--remote-debugging-address=127.0.0.1','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1','--remote-debugging-port='+port,'--user-data-dir='+profile,'about:blank'],{windowsHide:true,stdio:'ignore'});

import {pages,connect} from './perf/cdp.mjs';
const filters=new Set(production&&!selected.length?productionScripts:selected);
const entries=[
 ['scripts/check-home-overview.mjs',path.join(out,'home-overview.json'),path.join(out,'home-overview.json')],
 ['scripts/perf/check-home-render.mjs',path.join(out,'home-render.json'),path.join(out,'home-render.json')],
 ['scripts/check-camera-mini.mjs',path.join(out,'camera-mini.json'),path.join(out,'camera-mini.json')],
 ['scripts/check-touch.mjs',path.join(out,'touch.json'),path.join(out,'touch.json')],
 ['scripts/check-production-ui.mjs',path.join(out,'production-ui.json'),path.join(out,'production-ui.json')],
 ['scripts/check-compat-media.mjs',path.join(out,'compat-media-browser.json'),path.join(out,'compat-media-browser.json')],
 ['scripts/check-monitor-catalog.mjs',path.join(out,'monitor-catalog-browser.json'),path.join(out,'monitor-catalog-browser.json')],
 ['scripts/check-assistant.mjs','.tools/assistant-browser-results.json'],
 ['scripts/check-card-captions.mjs','.tools/card-captions-browser-results.json'],
 ['scripts/check-card-interactions.mjs','.tools/card-interaction-browser-results.json'],
 ['scripts/check-card-motion.mjs',path.join(out,'card-motion.json'),path.join(out,'card-motion.json')],
 ['scripts/check-card-sizes.mjs','.tools/card-size-browser-results.json'],
 ['scripts/check-card-style.mjs','.tools/card-style-browser-results.json'],
 ['scripts/check-card-templates.mjs','.tools/card-templates-browser-results.json'],
 ['scripts/check-local-first.mjs','.tools/local-first-browser-results.json'],
 ['scripts/check-settings-style.mjs',path.join(out,'settings-style/results.json'),path.join(out,'settings-style')],
 ['scripts/check-plugins-ui.mjs',path.join(out,'plugins-ui.json'),String(port)],
 ['scripts/check-plugin-updates-ui.mjs',path.join(out,'plugin-updates-ui.json'),String(port)],
 ['scripts/check-desktop-grid.mjs','.tools/desktop-grid-browser-results.json'],
 ['scripts/perf/check-widget-browser.mjs',path.join(out,'widget-browser.json'),path.join(out,'widget-browser.json')],
 ['scripts/perf/check-lifecycle-browser.mjs',path.join(out,'lifecycle-browser.json'),String(port),'http://127.0.0.1:1421',path.join(out,'lifecycle-browser.json')],
].filter(([script])=>!filters.size||filters.has(script));
const results=[];
let browserConnection;
try{
if(filters.size&&entries.length!==filters.size)throw Error('Unknown browser check');
const probe=production?'http://127.0.0.1:1421/':'http://127.0.0.1:1421/scripts/compat-media-fixture.ts';
for(let n=0;n<100;n++){try{if((await pages(port)).length&&(await fetch(probe,{signal:AbortSignal.timeout(5000)})).ok)break;}catch{}if(n===99)throw Error('Browser fixture startup timed out');await new Promise(r=>setTimeout(r,200));}
const version=await fetch('http://127.0.0.1:'+port+'/json/version',{signal:AbortSignal.timeout(5000)});
browserConnection=await connect(await version.json());
for(const [script,resultPath,...args]of entries){
 await fs.mkdir(path.dirname(resultPath),{recursive:true});
 const targets=await pages(port);
 const {targetId}=await browserConnection.call('Target.createTarget',{url:'about:blank'});
 await browserConnection.call('Target.activateTarget',{targetId});
 for(const target of targets){
   try{await browserConnection.call('Target.closeTarget',{targetId:target.id});}
   catch(error){if((await pages(port)).some(page=>page.id===target.id))throw error;}
 }
 const newPage=(await pages(port)).find(target=>target.id===targetId);
 if(!newPage)throw Error('New browser fixture target is missing');
 if(!results.length){
   const active=await connect(newPage);
   try{console.log(JSON.stringify({mockBrowserEnvironment:{prefersReducedMotion:await active.evaluate('matchMedia("(prefers-reduced-motion: reduce)").matches')}}));}
   finally{active.close();}
 }
 const run=await new Promise(resolve=>{const child=spawn(process.execPath,[script,...args],{windowsHide:true,stdio:['ignore','pipe','pipe'],env:{...process.env,FEEDBACK_CDP:String(port),SETTINGS_CDP:String(port),MIJIA_FIXTURE_TARGET:targetId}});let output='';child.stdout.on('data',d=>output+=d);child.stderr.on('data',d=>output+=d);const timer=setTimeout(()=>child.kill(),180000);child.on('close',code=>{clearTimeout(timer);resolve({code,output});});});
 const name=script.split('/').at(-1).replace('.mjs','');await fs.writeFile(path.join(out,`${name}.log`),run.output);
 const pluginCheck=name==='check-plugins-ui'||name==='check-plugin-updates-ui';
 let report;try{
   report=pluginCheck?JSON.parse(run.output.trim().split('\n').at(-1)):JSON.parse(await fs.readFile(resultPath,'utf8'));
   await fs.writeFile(path.join(out,`${name}.json`),JSON.stringify(report,null,2));
 }catch{}
 if(pluginCheck){
   const count=Number.isInteger(report?.checks)&&report.checks>0?report.checks:0;
   const item={script,exitCode:run.code,checks:count,passed:run.code===0?count:0,complete:run.code===0&&count>0};
   results.push(item);console.log(JSON.stringify(item));
   if(!item.complete)console.error(run.output.slice(-16000));
   await fs.writeFile(path.join(out,'results.json'),JSON.stringify({mockOnly:true,deviceWrites:0,results},null,2));
   continue;
 }
 const checks=report?.checks??[];const item={script,exitCode:run.code,checks:checks.length,passed:checks.filter(c=>c.passed).length,complete:run.code===0&&checks.length>0&&checks.every(c=>c.passed)};results.push(item);console.log(JSON.stringify(item));
 if(!item.complete){console.error(JSON.stringify({script,failures:checks.filter(c=>!c.passed)}));console.error(run.output.slice(-16000));}
 await fs.writeFile(path.join(out,'results.json'),JSON.stringify({mockOnly:true,deviceWrites:0,results},null,2));
}
if(results.some(r=>!r.complete))process.exitCode=1;

}finally{
 try{await browserConnection?.call('Browser.close');}catch{}
 browserConnection?.close();
 for(const child of[browser,vite])if(child.exitCode===null)child.kill();
}
