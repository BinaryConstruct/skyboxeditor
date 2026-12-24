import { preview } from 'vite';
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
const server = await preview({ preview: { host: '127.0.0.1' } });
const browser = await chromium.launch({ args: ['--use-angle=d3d11'] });
const timer = setTimeout(() => process.exit(2), 120000);
try {
  const p = await browser.newPage({ viewport: { width: 960, height: 400 } });
  await p.goto(server.resolvedUrls.local[0] + '?preset=stellar-nursery');
  await p.waitForFunction(() => window.stack?.().length);
  const errors = [];
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  for (const x of [-0.32, 0.32]) {
    await p.evaluate((x) => sky.setLayers(stack().map((l) => (l.sculpted ? { ...l, lightX: x } : l))), x);
    await p.locator('.viewport canvas').screenshot({ path: 'samples/lamp' + x + '.png' });
  }
  await p.evaluate(() =>
    sky.setLayers(
      stack().map((l) =>
        l.sculpted ? { ...l, lightX: 0.32, fillX: -0.32, fillY: -0.1, fillPower: 1.2 } : l,
      ),
    ),
  );
  await p.locator('.viewport canvas').screenshot({ path: 'samples/two-lights.png' });
  await p.getByText('Scene composition', { exact: true }).click();
  await p.locator('.field-row').filter({ hasText: 'Plane tilt' }).locator('input[type=number]').fill('18');
  await p.getByRole('button', { name: 'Apply composition' }).click();
  await p.waitForFunction(() => stack().some((l) => l.sculpted && l.tilt === 18), null, { timeout: 7000 });
  await p.locator('.viewport canvas').screenshot({ path: 'samples/tilted.png' });
  await p.getByText('Seed variations', { exact: true }).click();
  await p.getByRole('button', { name: 'Undo layout or reroll' }).click();
  await p.waitForFunction(() => stack().every((l) => !l.tilt), null, { timeout: 7000 });
  const measures = await p.evaluate(async () => {
    const cloud = stack().find((l) => l.sculpted);
    const transmission = async (l) =>
      (await sky.bakeExport([l], 128, true, false, false, false, 'transmission')).equirect.data;
    const clear = await transmission({ ...cloud, density: 0 });
    const dust = await transmission(cloud);
    const thick = await transmission({ ...cloud, density: 20, absorption: 10 });
    let reddened = 0,
      opaque = 0;
    for (let i = 0; i < dust.length; i += 4) {
      if (dust[i] > dust[i + 2] + 0.01) reddened++;
      if (thick[i] < 0.01) opaque++;
    }
    const poles = [];
    for (const [quietLon, quietLat] of [
      [45, 0],
      [0, 90],
    ]) {
      const field = { ...stack()[0], quietLon, quietLat, quietRadius: 25 };
      const { equirect } = await sky.bakeExport([field], 128, true, false, false);
      poles.push(equirect.data.every(Number.isFinite));
    }
    return { clear: clear.every((x) => x === 1), reddened, opaque, poles };
  });
  console.log(measures, errors);
  assert(
    measures.clear &&
      measures.opaque > 0 &&
      measures.reddened > 0 &&
      measures.poles.every(Boolean) &&
      !errors.length,
  );
} finally {
  clearTimeout(timer);
  await browser.close();
  server.httpServer.close();
}
