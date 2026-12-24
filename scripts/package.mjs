import { preview } from 'vite';
import { chromium } from 'playwright';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { unzipSync } from 'fflate';
import assert from 'node:assert/strict';
const server = await preview({ preview: { host: '127.0.0.1' } });
const browser = await chromium.launch({
  args: process.env.HARDWARE ? ['--use-angle=d3d11'] : ['--enable-unsafe-swiftshader'],
});
const timer = setTimeout(() => process.exit(2), 270000);
const path = process.env.LARGE ? 'samples/large/' : 'samples/mixed/';
mkdirSync(path, { recursive: true });
try {
  const p = await browser.newPage({ viewport: { width: 1320, height: 960 } });
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  p.on('dialog', async (d) => {
    console.error(d.message());
    await d.dismiss();
  });
  await p.goto(server.resolvedUrls.local[0] + '?preset=cinematic-expanse');
  await p.waitForFunction(() => window.stack?.().length);
  await p.evaluate(() => {
    sky.setLayers([{ type: 'sprite', locked: true, dirLatDeg: 0, dirLonDeg: 0, apparentSize: 0.1 }]);
    sky.setLayers(stack());
  });
  await p.getByTitle('Bake and export the skybox').click();
  await p.getByLabel('Environment package', { exact: true }).check();
  await p.locator('.export-panel select').first().selectOption('512');
  await p.locator('.export-panel select').nth(1).selectOption('data');
  if (process.env.VOLUME || process.env.LARGE) await p.getByLabel('Density slices', { exact: false }).check();
  if (process.env.LARGE) {
    await p.getByLabel('Grid size').selectOption('128');
    await p.getByLabel('RGB emission slices').check();
  }
  await p.screenshot({ path: 'samples/package.png' });
  const download = p.waitForEvent('download', { timeout: 155000 });
  await p.getByRole('button', { name: 'Bake environment package' }).click();
  await (await download).saveAs(process.env.LARGE ? 'samples/large.zip' : 'samples/mixed.zip');
  const files = unzipSync(readFileSync(process.env.LARGE ? 'samples/large.zip' : 'samples/mixed.zip'));
  for (const [file, data] of Object.entries(files)) {
    assert(/^[a-z0-9.-]+$/.test(file));
    writeFileSync(path + file, data);
  }
  const manifest = JSON.parse(readFileSync(path + 'environment.json', 'utf8'));
  assert.deepEqual(
    manifest.recipe.map((p) => p.active),
    ['data', 'layer', 'texture', 'layer'],
  );
  assert(manifest.inventory.every((f) => files[f]));
  assert.deepEqual(errors, []);
  if (process.env.VOLUME) assert.equal(manifest.volumes[0].images.length, process.env.LARGE ? 128 : 64);
  if (process.env.LARGE) assert.equal(manifest.volumes[0].emission.length, 128);
  console.log(Object.keys(files).length, 'files', errors);
} finally {
  clearTimeout(timer);
  await browser.close();
  server.httpServer.close();
}
