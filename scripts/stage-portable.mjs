// Local Windows portable build. Keep signing, installers and the optional
// telemetry service out of this path. Do not install or launch the program.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync,spawnSync} from 'node:child_process';
import {copyDistributionFiles, copyWindowsHardwareBroker, windowsHardwareBroker} from './distribution-files.mjs';
import {copyMediaDecoder, verifyMediaDecoder} from './media-decoder-files.mjs';

const target=process.env.CARGO_TARGET_DIR??'src-tauri/target';
const release=path.resolve(target,'x86_64-pc-windows-msvc/release');
const binary=path.join(release,'mijia-desktop.exe');
const stage=path.join(release,'portable');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');

function verifyExecutable(file){
  const bytes=fs.readFileSync(file);
  const header=bytes.readUInt32LE(0x3c);
  if(bytes.toString('ascii',0,2)!=='MZ'||bytes.readUInt32LE(header)!==0x4550||bytes.readUInt16LE(header+4)!==0x8664)
    throw Error('Expected a Windows x64 executable at '+file);
  return sha(bytes);
}
const expected=verifyExecutable(binary);
if(fs.existsSync(stage))throw Error('An earlier portable directory exists. Use an empty build target.');
fs.mkdirSync(stage);
const app=path.join(stage,path.basename(binary));
fs.copyFileSync(binary,app);
copyWindowsHardwareBroker(stage,binary);
copyDistributionFiles(stage);
copyMediaDecoder(stage);
verifyMediaDecoder(path.join(stage,'media-decoder'));
if(verifyExecutable(app)!==expected)throw Error('Portable executable differs from the local build.');
const broker=verifyExecutable(path.join(stage,windowsHardwareBroker));
fs.writeFileSync(path.join(stage,'.mijia-desktop-portable'),'1\n');
execFileSync(process.execPath,['scripts/check-production-boundary.mjs','--dist','--binary',app],
  {stdio:'inherit',windowsHide:true});
// This Windows-only query returns before Tauri, accounts, and hardware are initialized.
// A portable build without a bundled telemetry service exits with code 2 by design.
const probe=spawnSync(app,['--telemetry-build-digest'],{windowsHide:true,timeout:15000});
const expectedExit=fs.existsSync('src-tauri/telemetry-payload/manifest.json')?0:2;
if(probe.error||probe.status!==expectedExit)throw probe.error??Error('Windows loader check failed: '+probe.status);
console.log('Windows loader check passed (no UI).');
console.log(JSON.stringify({portable:stage,sha256:expected,broker}));
