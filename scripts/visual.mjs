// Build with npx vite build --mode verification. Output stays under ignored samples/.
import { preview } from 'vite';
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const dir = 'samples/' + (process.env.RUN || 'baseline');
mkdirSync(dir, { recursive: true });
const server = await preview({ preview: { host: '127.0.0.1', port: 4392 } });
const browser = await chromium.launch({
  args: process.env.HARDWARE ? ['--use-angle=d3d11'] : ['--enable-unsafe-swiftshader'],
});
const names = process.argv.slice(2);
if (!names.length) names.push('purple-nebula-complex', 'dusty-galactic-band', 'binary-haven', 'gargantua');
try {
  for (const name of names) {
    const timer = setTimeout(() => {
      console.error('Capture timeout', name);
      process.exit(2);
    }, 290000);
    const page = await browser.newPage({ viewport: { width: process.env.NARROW ? 560 : 1080, height: 540 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    // Account for 2D and cube texture storage. Exclude driver overhead and renderbuffers.
    await page.addInitScript(() => {
      const gl = WebGL2RenderingContext.prototype;
      const sizes = new Map();
      let used = 0;
      window.peakBytes = 0;
      const bind = gl.bindTexture,
        alloc = gl.texStorage2D,
        free = gl.deleteTexture;
      const bound = new Map();
      gl.bindTexture = function (target, texture) {
        bound.set(target, texture);
        return bind.call(this, target, texture);
      };
      gl.texStorage2D = function (target, levels, format, w, h) {
        const tex = bound.get(target);
        const bpp = format === this.RGBA16F ? 8 : format === this.RGBA32F ? 16 : 4;
        let bytes = 0;
        for (let i = 0; i < levels; i++) bytes += Math.max(1, w >> i) * Math.max(1, h >> i) * bpp;
        bytes *= target === this.TEXTURE_CUBE_MAP ? 6 : 1;
        used += bytes - (sizes.get(tex) || 0);
        sizes.set(tex, bytes);
        window.peakBytes = Math.max(window.peakBytes, used);
        return alloc.call(this, target, levels, format, w, h);
      };
      const upload = gl.texImage2D;
      gl.texImage2D = function (...args) {
        const [target, level, format, w, h] = args;
        const face = target >= this.TEXTURE_CUBE_MAP_POSITIVE_X && target <= this.TEXTURE_CUBE_MAP_NEGATIVE_Z;
        const tex = bound.get(face ? this.TEXTURE_CUBE_MAP : target);
        if (!level && args.length >= 9 && tex && typeof w === 'number' && typeof h === 'number') {
          const bpp = format === this.RGBA16F ? 8 : format === this.RGBA32F ? 16 : 4;
          const bytes = w * h * bpp * (face ? 6 : 1);
          used += bytes - (sizes.get(tex) || 0);
          sizes.set(tex, bytes);
          window.peakBytes = Math.max(window.peakBytes, used);
        }
        return upload.apply(this, args);
      };
      gl.deleteTexture = function (tex) {
        used -= sizes.get(tex) || 0;
        sizes.delete(tex);
        return free.call(this, tex);
      };
    });
    await page.goto(server.resolvedUrls.local[0] + '?preset=' + name);
    await page.waitForFunction(() => window.stack?.().length);
    const stats = await page.evaluate(async () => {
      const gl = sky.renderer.getContext();
      const frame = () => new Promise((r) => requestAnimationFrame(r));
      await frame();
      await frame();
      const start = performance.now();
      const gpu = gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL);
      const seeds = stack().map((l) => l.seed);
      const pan = [];
      for (let i = 0; i < 6; i++) {
        let t = performance.now();
        sky.camera.position.applyAxisAngle({ x: 0, y: 1, z: 0 }, i < 3 ? 0.01 : -0.01);
        await frame();
        pan.push(performance.now() - t);
      }
      const t = performance.now();
      sky.updateLayer(0, stack()[0]);
      await frame();
      await frame();
      return {
        gpu,
        seeds,
        start,
        pan,
        adjust: performance.now() - t,
        fov: sky.camera.fov,
        viewport: [gl.drawingBufferWidth, gl.drawingBufferHeight],
      };
    });
    const save = (suffix, data) => writeFileSync(dir + '/' + name + suffix, data);
    await page.locator('.viewport canvas').screenshot({ path: dir + '/' + name + '.png', timeout: 20000 });
    if (process.env.VARIANTS) {
      for (const k of [1, 2]) {
        const roll = page.getByRole('button', { name: 'Reroll all', exact: true });
        if (!(await roll.isVisible())) await page.getByText('Seed variations', { exact: true }).click();
        await roll.click();
        await page.locator('.viewport canvas').screenshot({ path: dir + '/' + name + '-v' + k + '.png' });
      }
      await page.reload();
      await page.waitForFunction(() => window.stack?.().length);
    }
    for (const size of (process.env.SIZES || '512').split(',').map(Number)) {
      if (!size) continue;
      const result = await page.evaluate(async (size) => {
        const t = performance.now();
        const {
          faces,
          equirect: eq,
          displayPixels,
        } = await sky.bakeExport(
          stack().filter((l) => l.visible !== false),
          size,
          true,
          false,
          true,
          true,
        );
        const ms = performance.now() - t;
        function png(data, w, h, width) {
          const c = document.createElement('canvas');
          c.width = w;
          c.height = h;
          const ctx = c.getContext('2d'),
            im = ctx.createImageData(w, h);
          for (let i = 0; i < data.length; i += 4) {
            for (let j = 0; j < 3; j++) im.data[i + j] = data[i + j] * 255;
            im.data[i + 3] = 255;
          }
          ctx.putImageData(im, 0, 0);
          const b = document.createElement('canvas');
          b.width = width;
          b.height = (width * h) / w;
          const g = b.getContext('2d');
          g.translate(0, b.height);
          g.scale(1, -1);
          g.drawImage(c, 0, 0, width, b.height);
          return b.toDataURL().split(',')[1];
        }
        return {
          ms,
          images: [
            png(displayPixels ?? eq.data, eq.width, eq.height, 1024),
            ...faces.map((f) => png(f, size, size, 256)),
          ],
        };
      }, size);
      stats[size] = result.ms;
      stats['peakMiB' + size] = await page.evaluate(() => Math.round(window.peakBytes / 1048576));
      result.images.forEach((v, i) => save('-' + size + '-' + i + '.png', Buffer.from(v, 'base64')));
    }
    Object.assign(stats, {
      commit: execFileSync('git', ['rev-parse', '--short', 'HEAD']).toString().trim(),
      browser: browser.version(),
      errors,
    });
    save('.json', JSON.stringify(stats, null, 2));
    console.log(name, JSON.stringify(stats));
    if (errors.length) process.exitCode = 1;
    await page.close();
    clearTimeout(timer);
  }
} finally {
  await browser.close();
  server.httpServer.close();
}
