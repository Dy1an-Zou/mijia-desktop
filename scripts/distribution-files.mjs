// Public documentation shared by the installer and portable distribution.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';

export const windowsHardwareBroker = 'mijia-hardware-broker.exe';

export function copyWindowsHardwareBroker(destination, executable) {
  const payload = fs.readFileSync(path.join(path.dirname(executable), windowsHardwareBroker));
  const digest = createHash('sha256').update(payload).digest('hex');
  if (!fs.readFileSync(executable).includes(digest)) {
    throw Error('Windows broker does not match the embedded digest.');
  }
  fs.writeFileSync(path.join(destination, windowsHardwareBroker), payload);
}


export function verifyWindowsTelemetryPayload(directory, executable) {
  const manifest = fs.readFileSync(path.join(directory, 'manifest.json'));
  const digest = createHash('sha256').update(manifest).digest('hex');
  if (!fs.readFileSync(executable).includes(digest)) {
    throw Error('Windows telemetry payload does not match the embedded digest.');
  }
  const {format, framework, pawnIoUrl, pawnIoSha256, serviceFiles} = JSON.parse(manifest);
  const check = (name, expected) => {
    if (!/^[a-z0-9][a-z0-9._-]{0,127}$/i.test(path.basename(name)) ||
        !/^[0-9a-f]{64}$/.test(expected) ||
        createHash('sha256').update(fs.readFileSync(path.join(directory, name))).digest('hex') !== expected) {
      throw Error('Invalid telemetry payload SHA-256.');
    }
  };
  if (format !== 2 || framework !== 'net472' ||
      pawnIoUrl !== 'https://github.com/namazso/PawnIO.Setup/releases/download/2.2.0/PawnIO_setup.exe' ||
      pawnIoSha256 !== '1f519a22e47187f70a1379a48ca604981c4fcf694f4e65b734aaa74a9fba3032' ||
      !serviceFiles || !Object.hasOwn(serviceFiles, 'mijia-telemetry-service.exe') ||
      fs.existsSync(path.join(directory, 'PawnIO_setup.exe'))) {
    throw Error('Windows telemetry payload is incomplete.');
  }
  const expectedNames = Object.keys(serviceFiles).sort();
  if (fs.readdirSync(path.join(directory, 'service')).sort().join() !== expectedNames.join()) {
    throw Error('Unexpected Windows telemetry payload files.');
  }
  for (const name of expectedNames) {
    if (path.basename(name) !== name || name.includes('\\') ||
        /^(?:System\.Private\.|System\.Text\.Json|System\.Management|Microsoft\.Bcl\.|PawnIO_setup|coreclr|hostfxr|hostpolicy)/i.test(name)) {
      throw Error('Invalid telemetry payload filename.');
    }
    check(path.join('service', name), serviceFiles[name]);
  }
  return {digest, framework, serviceSha256: serviceFiles['mijia-telemetry-service.exe'], pawnIoUrl, pawnIoSha256};
}


export const distributionDocuments = Object.freeze([
  'LICENSE', 'README.md', 'README.en.md', 'CHANGELOG.md',
  'docs/screenshots/home-overview.png', 'docs/screenshots/home-overview-dark.png', 'docs/screenshots/settings-appearance.png',
  'docs/APP_UPDATES.md', 'docs/PLATFORMS.md', 'docs/DESKTOP_WIDGETS.md', 'docs/DEVICE_COVERAGE.md',
  'docs/PERFORMANCE.md', 'docs/LOCAL_FIRST_CONTROLS.md',
  'docs/VIDEO_PLAYBACK.md',
  'docs/MCP.md', 'docs/MCP_REFERENCE.md', 'docs/mcp-guide.json',
  'docs/skills/device-collaboration/SKILL.md', 'docs/CLOUD_ASSISTANT.md',
  'docs/THIRD_PARTY_NOTICES.md', 'docs/DEPENDENCY_LICENSES.md',
]);

export const licenseDirectories = Object.freeze(['camera', 'cargo', 'fonts', 'mijia-assets', 'npm', 'references']);
export const licenseFiles = Object.freeze(['dependency-inventory.json', 'github-octicons-LICENSE', 'README.md', 'supplemental-sources.json']);
export const telemetrySourceDirectory = 'licenses/sources/hardware-telemetry';

export function copyDistributionFiles(destination, source = process.cwd()) {
  const sourceDirectory = path.join(source, telemetrySourceDirectory);
  const publicSources = fs.readdirSync(sourceDirectory).filter(name => name.endsWith('.txt') || name === 'sources.json');
  for (const name of [...distributionDocuments, ...licenseFiles.map(name => 'licenses/' + name),
    ...publicSources.map(name => telemetrySourceDirectory + '/' + name)]) {
    const target = path.join(destination, name);
    fs.mkdirSync(path.dirname(target), {recursive: true});
    fs.copyFileSync(path.join(source, name), target);
  }
  for (const directory of licenseDirectories) {
    const name = 'licenses/' + directory;
    fs.cpSync(path.join(source, name), path.join(destination, name), {recursive: true});
  }
}
