import { preview } from 'vite';
import { chromium } from 'playwright';
import { EXRLoader } from 'three/addons/loaders/EXRLoader.js';
import { FloatType } from 'three';
import assert from 'node:assert/strict';
const server = await preview({ preview: { host: '127.0.0.1' } });
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
const timer = setTimeout(() => process.exit(2), 90000);
try {
  const page = await browser.newPage();
  await page.goto(server.resolvedUrls.local[0] + '?preset=binary-haven');
  await page.waitForFunction(() => window.stack?.().length);
  const result = await page.evaluate(async () => {
    const noise = stack().find((l) => l.type === 'noise');
    const samples = [];
    for (const level of [0, 0.18, 1, 4, 16]) {
      const layer = {
        ...noise,
        hdrMultiplier: level,
        innerColor: { r: 1, g: 1, b: 1, a: 1 },
        outerColor: { r: 1, g: 1, b: 1, a: 1 },
        exposure: -2,
        bloom: 0.3,
      };
      const raw = await sky.bakeExport([layer], 16, true, false, false);
      const out = await sky.bakeExport([layer], 16, true, true, false, true);
      samples.push({
        level,
        unchanged: raw.equirect.data.every((x, i) => x === out.equirect.data[i]),
        display: out.displayPixels[0],
        bytes: Array.from(out.exr),
      });
    }
    const star = {
      ...stack().find((l) => l.type === 'points'),
      type: 'points',
      numPoints: 1,
      seed: 23,
      stellar: true,
      pointSize: 1,
      pointSizeMax: 0,
      maskEnabled: false,
      nearColor: { r: 1, g: 1, b: 1, a: 1 },
      farColor: { r: 1, g: 1, b: 1, a: 1 },
      sourceBlendFactor: 'one',
      destBlendFactor: 'one',
    };
    const energy = [];
    for (const size of [128, 512]) {
      const { faces } = await sky.bakeExport([star], size, false);
      energy.push(faces.reduce((sum, f) => f.reduce((n, x, i) => (i % 4 ? n : n + x), sum), 0));
    }
    const before = await sky.bakeExport([star], 64, true, false, false);
    sky.setFov(20);
    const after = await sky.bakeExport([star], 64, true, false, false);
    const stable = before.equirect.data.every((x, i) => x === after.equirect.data[i]);
    return { samples, energy, stable };
  });
  for (const { level, bytes, display, unchanged } of result.samples) {
    const value = new EXRLoader().setDataType(FloatType).parse(new Uint8Array(bytes).buffer).data[0];
    console.log({ level, value, display, unchanged });
    assert(unchanged && Math.abs(value - level) < 0.001 && display >= 0 && display <= 1);
  }
  console.log(result.energy, result.stable);
  assert(result.stable, 'Camera zoom changed the exported star field');
  assert(result.energy[0] > 0 && Math.abs(result.energy[0] / result.energy[1] - 1) < 0.01);
} finally {
  clearTimeout(timer);
  await browser.close();
  server.httpServer.close();
}
