import { preview } from 'vite';
import { chromium } from 'playwright';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { EXRLoader } from 'three/addons/loaders/EXRLoader.js';
import { FloatType } from 'three';
import { unzipSync } from 'fflate';
import assert from 'node:assert/strict';
const timer = setTimeout(() => process.exit(2), 180000);
const server = await preview({ preview: { host: '127.0.0.1' } });
const browser = await chromium.launch({ args: ['--use-angle=d3d11'] });
try {
  const dir = 'samples/cycle/';
  mkdirSync(dir, { recursive: true });
  const p = await browser.newPage({ viewport: { width: 1320, height: 960 } });
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await p.goto(server.resolvedUrls.local[0] + '?preset=earth-sunset');
  await p.waitForFunction(() => window.stack?.().length);
  await p.getByTitle('Bake and export the skybox').click();
  await p.getByLabel('Environment package', { exact: true }).check();
  await p.locator('.export-panel select').first().selectOption('512');
  await p.getByLabel('Day cycle', { exact: false }).check();
  const download = p.waitForEvent('download', { timeout: 110000 });
  await p.getByRole('button', { name: 'Bake environment package' }).click();
  await (await download).saveAs('samples/cycle.zip');
  const files = unzipSync(readFileSync('samples/cycle.zip'));
  const manifest = JSON.parse(new TextDecoder().decode(files['environment.json']));
  const { frames, sunDisk } = manifest.dayCycles[0];
  assert.equal(sunDisk, false);
  assert.equal(frames.length, 14);
  const shader = new TextDecoder().decode(files['day-cycle.glsl']);
  assert(shader.includes('sampleDayCycle'));
  const log = await p.evaluate((src) => {
    const gl = document.createElement('canvas').getContext('webgl2');
    const s = gl.createShader(gl.FRAGMENT_SHADER);
    gl.shaderSource(
      s,
      '#version 300 es\nprecision highp float;\n' +
        src +
        '\nuniform sampler2D a,b;out vec4 o;void main(){o=vec4(sampleDayCycle(a,b,directionToSun(12.,0.),11.,vec2(10.,12.)),1.);}',
    );
    gl.compileShader(s);
    return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? '' : gl.getShaderInfoLog(s);
  }, shader);
  assert.equal(log, '');
  const means = {};
  for (const { hour, path, direction } of frames) {
    assert(Math.abs(Math.hypot(...direction) - 1) < 1e-6);
    assert(manifest.inventory.includes(path));
    const { data, width, height } = new EXRLoader().setDataType(FloatType).parse(files[path].slice().buffer);
    assert(width === 1024 && height === 512);
    let sum = 0;
    for (let i = 0; i < data.length; i += 4) sum += data[i] + data[i + 1] + data[i + 2];
    means[hour] = sum / (width * height * 3);
    assert(Number.isFinite(means[hour]) && means[hour] > 0);
    writeFileSync(dir + path, files[path]);
  }
  console.log(means, errors);
  assert(means[12] > means[0] * 10);
  assert.deepEqual(errors, []);
  for (const hour of [0, 6, 12, 17.63]) {
    await p.evaluate((hour) => sky.setLayers([{ ...stack()[0], hour }]), hour);
    await p.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true)))),
    );
    await p.locator('.viewport canvas').screenshot({ path: dir + hour + '.png' });
  }
} finally {
  clearTimeout(timer);
  await browser.close();
  server.httpServer.close();
}
