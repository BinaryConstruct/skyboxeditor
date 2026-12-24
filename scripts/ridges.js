import * as T from 'three';
import { buildAtmosphere } from '../src/render/atmosphere';
import { Display } from '../src/render/display';
import { defaultNoiseLayer } from '../src/core/layers';
import sunset from '../presets/earth-sunset.json';

export function run() {
  const r = new T.WebGLRenderer({ preserveDrawingBuffer: true });
  const w = 720,
    h = 270;
  r.setSize(w, h);
  const camera = new T.PerspectiveCamera(17, w / h, 0.1, 100);
  camera.rotation.y = -0.35;
  const scene = new T.Scene();
  const display = new Display();
  const layer = { ...defaultNoiseLayer(), ...sunset.layers[0], bloom: 0 };
  function render(clouds, terrain) {
    const sky = buildAtmosphere({ ...layer, clouds, terrain }, 0, 10);
    scene.add(sky.group);
    display.draw(r, scene, camera, layer);
    const gl = r.getContext();
    const pixels = new Uint8Array(w * h * 4);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    scene.remove(sky.group);
    sky.dispose();
    return pixels;
  }
  const empty = render(0, 0);
  const clear = render(0, 1);
  const cloudy = render(layer.clouds, 1);
  const images = { ridges: r.domElement.toDataURL() };
  // Identify ridge interiors independently using the clear render, excluding
  // the water and partially covered antialiased silhouette pixels.
  const delta = (a, b, i) => Math.max(...[0, 1, 2].map((c) => Math.abs(a[i + c] - b[i + c])));
  let covered = 0,
    leaks = 0,
    changedSky = 0;
  for (let y = h / 2 + 4; y < h - 5; y++) {
    for (let x = 0; x < w; x++) {
      const i = 4 * (y * w + x);
      const changed = delta(clear, cloudy, i);
      if (delta(clear, empty, i + 16 * w) > 12) {
        covered++;
        if (changed > 1) leaks++;
      } else if (delta(clear, empty, i) === 0 && changed > 8) changedSky++;
    }
  }
  display.dispose();
  r.dispose();
  return {
    images,
    stats: { covered, leaks, changedSky },
    pass: covered > 1000 && !leaks && changedSky > 500,
  };
}
