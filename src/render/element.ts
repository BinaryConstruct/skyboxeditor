import * as T from 'three';
import { halfBufferToFloat } from '../export/hdr';

// Render the actual galaxy at its authored tilt. Fit a tangent plane around the
// projected cloud instead of stretching an equirectangular crop at the poles.
export function galaxyElement(
  renderer: T.WebGLRenderer,
  group: T.Group,
  dir: T.Vector3,
  radius: number,
  size: number,
) {
  const camera = new T.PerspectiveCamera(90, 1, 0.01, radius * 5);
  camera.lookAt(dir);
  camera.updateMatrixWorld();
  group.updateMatrixWorld();
  const point = new T.Vector3();
  let half = 0.001;
  for (const obj of group.children) {
    if (!(obj instanceof T.Points || obj instanceof T.Mesh) || !obj.visible) continue;
    const pos = obj.geometry.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      point.fromBufferAttribute(pos, i).applyMatrix4(obj.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
      if (point.z >= -0.01)
        throw Error('The galaxy spans more than one hemisphere. Export an aligned layer.');
      half = Math.max(half, Math.max(Math.abs(point.x), Math.abs(point.y)) / -point.z);
    }
  }
  half *= 1.08;
  camera.fov = (2 * Math.atan(half) * 180) / Math.PI;
  camera.updateProjectionMatrix();
  const scene = new T.Scene();
  scene.add(group);
  const fill = new T.Mesh(
    new T.BoxGeometry(2, 2, 2),
    new T.MeshBasicMaterial({ side: T.BackSide, depthWrite: false }),
  );
  scene.add(fill);
  const target = new T.WebGLRenderTarget(size, size, { type: T.HalfFloatType, depthBuffer: false });
  const prior = renderer.getRenderTarget();
  function capture(white: boolean) {
    fill.visible = white;
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    const data = new Uint16Array(size * size * 4);
    renderer.readRenderTargetPixels(target, 0, 0, size, size, data);
    return halfBufferToFloat(data);
  }
  try {
    const light = capture(false),
      through = capture(true);
    for (let i = 0; i < light.length; i++) through[i] = i % 4 === 3 ? 1 : through[i] - light[i];
    const matrix = camera.matrixWorld.clone().setPosition(dir.multiplyScalar(radius));
    return {
      light,
      through,
      transform: matrix.toArray(),
      quad: [2 * radius * half, 2 * radius * half],
      radius,
      width: size,
      height: size,
    };
  } finally {
    renderer.setRenderTarget(prior);
    target.dispose();
    fill.geometry.dispose();
    fill.material.dispose();
  }
}
