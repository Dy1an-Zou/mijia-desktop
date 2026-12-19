// App card renderer with local mock IPC. Timing covers synchronous JS work, not device latency.
import {writeFile} from 'node:fs/promises';
import {connect, pages, until} from './cdp.mjs';

const target = (await pages(Number(process.env.MIJIA_BROWSER_CDP??9444))).find(page => page.id === process.env.MIJIA_FIXTURE_TARGET);
if (!target) throw Error('Run through scripts/check-browser.mjs');
const client = await connect(target);
try {
  await client.call('Emulation.setDeviceMetricsOverride', {width: 1260, height: 900, deviceScaleFactor: 1, mobile: false});
  const url = 'http://127.0.0.1:1421/scripts/card-template-fixture.html?motion&local=1&count=100';
  await client.call('Page.navigate', {url});
  await until(client, `location.href===${JSON.stringify(url)} && !!window.templateFixture &&
    !!document.querySelector('[data-device-id=a].has-card-template .card-template-header button')`);
  const result = await client.evaluate(`(async () => {
    await document.fonts.ready;
    window.templateFixture.setDelay(5000);
    const grid = document.querySelector('.device-grid');
    const card = grid.querySelector('[data-device-id=a]');
    const button = card.querySelector('.card-template-header button');
    const brightness = card.querySelector('input');
    const observer = new MutationObserver(() => {});
    observer.observe(grid, {attributes: true, childList: true, subtree: true, characterData: true});
    button.click();
    const unrelated = new Set();
    for (const {target} of observer.takeRecords()) {
      const other = (target.parentElement ?? target).closest('[data-device-id]');
      if (other && other !== card) unrelated.add(other.dataset.deviceId);
    }
    observer.disconnect();
    const samples = [];
    let immediate = button.getAttribute('aria-pressed') === 'false' && brightness.disabled;
    for (let i = 0; i < 100; i++) {
      const start = performance.now();
      button.click();
      samples.push(performance.now() - start);
      const on = i % 2 === 0;
      immediate &&= button.getAttribute('aria-pressed') === String(on) && brightness.disabled === !on;
    }
    samples.sort((a,b) => a-b);
    return {cards: grid.querySelectorAll('[data-device-id]').length, immediate,
      unrelatedCardsChanged: unrelated.size, samples: samples.length,
      totalMs: samples.reduce((a,b) => a+b, 0), medianMs: samples[49], p95Ms: samples[94]};
  })()`);
  const checks = [
    {name: '100 cards mounted', passed: result.cards === 100},
    {name: 'Power and brightness follow every local reversal synchronously', passed: result.immediate},
    {name: 'A single template edit leaves every other card untouched', passed: result.unrelatedCardsChanged === 0},
  ];
  const report = JSON.stringify({checks, result}, null, 2);
  await writeFile(process.argv[2], report);
  console.log(report);
  if (checks.some(check => !check.passed)) process.exitCode = 1;
} finally {
  client.close();
}
