import { preview } from 'vite';
import { chromium } from 'playwright';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { unzipSync } from 'fflate';
import assert from 'node:assert/strict';
const timer = setTimeout(() => process.exit(2), 150000);
const server = await preview({ preview: { host: '127.0.0.1' } });
const browser = await chromium.launch({ args: ['--use-angle=d3d11'] });
try {
  const p = await browser.newPage();
  await p.goto(server.resolvedUrls.local[0] + '?preset=stellar-nursery');
  await p.waitForFunction(() => window.stack?.().length);
  const planet = JSON.parse(readFileSync('presets/cinematic-expanse.json', 'utf8')).layers.find(
    (l) => l.type === 'planet',
  );
  const download = p.waitForEvent('download', { timeout: 120000 });
  await p.evaluate(async (planet) => {
    const [field, gas, near] = stack();
    const layers = [
      { ...defaultLayer('noise'), name: 'Background', seed: 37, hdrMultiplier: 0.012, delivery: 'bake' },
      { ...field, delivery: 'data' },
      { ...gas, delivery: 'layer' },
      { ...defaultLayer('planet'), ...planet, delivery: 'both', lighting: false },
      near,
    ];
    const zip = await environmentPackage(sky, layers, 512, 1, new AbortController().signal, () => {});
    const a = document.createElement('a');
    a.download = 'nursery.zip';
    a.href = URL.createObjectURL(zip);
    a.click();
  }, planet);
  await (await download).saveAs('samples/nursery.zip');
  const files = unzipSync(readFileSync('samples/nursery.zip'));
  mkdirSync('samples/nursery', { recursive: true });
  for (const [file, data] of Object.entries(files)) {
    assert(/^[a-z0-9.-]+$/.test(file));
    writeFileSync('samples/nursery/' + file, data);
  }
  const manifest = JSON.parse(new TextDecoder().decode(files['environment.json']));
  assert.deepEqual(
    manifest.recipe.map((p) => p.active),
    ['bake', 'data', 'layer', 'texture', 'layer'],
  );
  console.log(manifest.width, manifest.height, Object.keys(files).length);
} finally {
  clearTimeout(timer);
  await browser.close();
  server.httpServer.close();
}
