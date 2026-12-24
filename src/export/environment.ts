import { isSky, hours, sun, cycleShader } from '../core/atmosphere';
import { getSpriteAsset } from '../assets/spriteStore';
import { slices } from './volume';
import { DataTexture, FloatType, HalfFloatType, RGBAFormat } from 'three';
import { EXRExporter } from 'three/addons/exporters/EXRExporter.js';
import { strToU8, zipSync } from 'fflate';
import { toJsonString } from '../core/io';
import type { Layer } from '../core/layers';
import type { PreviewScene } from '../render/PreviewScene';
import { loadFlareTexture } from '../render/flareTextures';
import { variantLayers } from './batch';
import { plan, packageSummary } from './plan';
import { starDataCsv, starDataJson } from './perLayer';
import { floatToPngBlob } from './exporter';

const json = (v: unknown) => strToU8(JSON.stringify(v, null, 2));
const bytes = async (b: Blob) => new Uint8Array(await b.arrayBuffer());
const unlit = (l: Layer): Layer => (l.type === 'points' ? { ...l, halo: 0, spikes: 0 } : l);
async function exr(data: Float32Array, size: number, width = 2 * size) {
  const texture = new DataTexture(data, width, size, RGBAFormat, FloatType);
  try {
    return await new EXRExporter().parse(texture, { type: HalfFloatType });
  } finally {
    texture.dispose();
  }
}

export async function environmentPackage(
  scene: PreviewScene,
  stack: Layer[],
  size: number,
  count: number,
  signal: AbortSignal,
  progress: (s: string) => void,
  volumes: boolean | 64 | 128 = false,
  emitVolume = false,
  cycle = false,
) {
  const summary = packageSummary(stack, size, count, volumes, emitVolume, cycle);
  if (summary.error) throw Error(summary.error);
  const archive: Record<string, Uint8Array> = {};
  let total = 0;
  for (let k = 0; k < count; k++) {
    const layers = variantLayers(stack, k);
    const { sources, segments, cutoff } = plan(layers);
    const prefix = count === 1 ? '' : 'v' + String(k + 1).padStart(2, '0') + '/';
    const inventory: string[] = [];
    const add = (name: string, content: Uint8Array) => {
      signal.throwIfAborted();
      if (archive[prefix + name]) throw Error('Duplicate file ' + name);
      total += content.byteLength;
      if (total > 512 * 1024 ** 2) throw Error('Package exceeds memory budget. Reduce output size.');
      archive[prefix + name] = content;
      inventory.push(name);
      return name;
    };
    const included = layers.filter((_, i) => sources[i].mode !== 'omit');
    const refs = new Set(
      included.flatMap((l) =>
        l.type === 'billboards'
          ? [l.texture, ...(l.textureMix ?? [])]
          : l.type === 'sprite'
            ? [l.texture]
            : [],
      ),
    );
    const occludes: string[] = [];
    for (const id of refs) {
      if (!id.startsWith('user:')) continue;
      const asset = getSpriteAsset(id);
      if (!asset || !asset.fileName || /[\\/:]/.test(asset.fileName) || /^\.{1,2}$/.test(asset.fileName))
        throw Error('Missing or invalid sprite asset ' + id);
      add('assets/' + asset.fileName, asset.data);
      if (asset.occludes) occludes.push(asset.fileName);
    }
    if (occludes.length) add('assets-meta.json', json({ occludes }));
    for (const l of included) {
      const textures =
        l.type === 'billboards'
          ? !l.dataFile && l.textureMix && l.textureMix.length >= 2
            ? l.textureMix
            : [l.texture]
          : l.type === 'sprite'
            ? [l.texture]
            : [];
      for (const name of textures) {
        if (!name || !(await loadFlareTexture(name))) throw Error('Missing texture for ' + l.name);
      }
    }
    const bake = async (
      group: Layer[],
      pass: 'both' | 'emission' | 'transmission' = 'both',
      white = false,
      finish = false,
    ) => {
      await new Promise((r) => setTimeout(r, 0));
      signal.throwIfAborted();
      const result = await scene.bakeExport(group, size, true, false, false, finish, pass, white, signal);
      return { pixels: result.equirect!.data, display: result.displayPixels };
    };
    progress(k + 1 + '/' + count + ' reference');
    const ref = await bake(included, 'both', false, true);
    add('reference.exr', await exr(ref.pixels, size));
    add('preview.png', await bytes(await floatToPngBlob(ref.display ?? ref.pixels, 2 * size, size)));
    const lighting = included.filter((l) => l.lighting !== false).map(unlit);
    add('lighting.exr', await exr((await bake(lighting)).pixels, size));
    const dayCycles = [];
    if (cycle) {
      for (const [i, l] of included.entries()) {
        if (!isSky(l)) continue;
        const frames = [];
        for (const hour of hours) {
          progress('Sky ' + l.name + ' · ' + hour + ' h');
          const sky = await bake([{ ...l, hour, sunDisk: false }]);
          const path = add(
            'sky-' + i + '-' + String(hour * 60).padStart(4, '0') + '.exr',
            await exr(sky.pixels, size),
          );
          frames.push({ hour, path, ...sun(hour, l.heading) });
        }
        dayCycles.push({
          layer: i,
          periodHours: 24,
          headingDegrees: l.heading ?? 0,
          sunDisk: false,
          sourceId: sources[layers.indexOf(l)].id,
          blend: [l.sourceBlendFactor, l.destBlendFactor],
          frames,
        });
      }
      if (dayCycles.length) add('day-cycle.glsl', strToU8(cycleShader));
    }
    const fields = [];
    if (volumes) {
      for (const [i, l] of layers.entries()) {
        if (l.type === 'volumetric' && l.sculpted && sources[i].mode !== 'omit') {
          if (sources[i].mode === 'bake' || i <= cutoff)
            throw Error('Select layer for ' + l.name + ' to separate volume data from the background.');
          progress('Density slices · ' + l.name);
          fields.push(
            await slices(
              l,
              included.indexOf(l),
              signal,
              add,
              volumes === 128 ? 128 : 64,
              emitVolume ? exr : undefined,
            ),
          );
        }
      }
    }
    const recipe = [];
    for (const [i, segment] of segments.entries()) {
      const group = segment.indices.map((j) => layers[j]);
      const ids = segment.indices.map((j) => sources[j].id);
      const name = 'part-' + String(i + 1).padStart(3, '0');
      const l = group[0];
      const mode = segment.mode;
      progress(k + 1 + '/' + count + ' · ' + name);
      const part: Record<string, unknown> = { ids, active: mode === 'both' ? 'texture' : mode };
      if (l.type === 'sun' && group.length === 1)
        part.light = { longitude: l.dirLonDeg, latitude: l.dirLatDeg, kelvin: l.kelvin, glow: l.glow };
      if ((mode === 'texture' || mode === 'both') && l.type === 'galaxy') {
        const { light, through, ...meta } = await scene.localGalaxy(l, Math.min(size, 2048));
        part.texture = {
          ...meta,
          pivot: [0.5, 0.5],
          uv: [0, 0, 1, 1],
          path: add(name + '-local.exr', await exr(light, meta.height, meta.width)),
          transmission: add(name + '-local-through.exr', await exr(through, meta.height, meta.width)),
          channels: 'linear RGB, light + through * background',
        };
      } else if (mode === 'texture' || mode === 'both') {
        const { png, ...meta } = await scene.localTexture(l);
        part.texture = {
          ...meta,
          path: add(name + '.png', await bytes(png)),
          pivot: [0.5, 0.5],
          uv: [0, 0, 1, 1],
          channels: 'linear RGB and coverage A',
          blend: [l.sourceBlendFactor, l.destBlendFactor],
        };
      }
      if (mode === 'data') {
        const data = await scene.layerStarData(l);
        if (!data) throw Error('Cannot extract ' + l.name);
        part.catalog = add(name + '.json', strToU8(starDataJson(l.name, data)));
        part.csv = add(name + '.csv', strToU8(starDataCsv(data)));
      }
      // Aligned alternatives are mutually exclusive with a local asset or catalog.
      if (mode !== 'texture') {
        const cloud = group.length === 1 && l.type === 'volumetric' && l.sculpted;
        const pixels = (await bake(group, cloud ? 'emission' : 'both')).pixels;
        part.emission = add(name + '-light.exr', await exr(pixels, size));
        if (i > 0 || cloud || mode !== 'bake') {
          if (cloud) {
            part.transmission = add(
              name + '-through.exr',
              await exr((await bake(group, 'transmission')).pixels, size),
            );
          } else if (
            !group.every(
              (x) =>
                x.sourceBlendFactor === 'one' &&
                x.destBlendFactor === 'one' &&
                x.type !== 'volumetric' &&
                x.type !== 'galaxy',
            )
          ) {
            // For affine blending F(B)=E+T*B, T=F(white)-F(black).
            const white = (await bake(group, 'both', true)).pixels;
            for (let p = 0; p < white.length; p++) white[p] = p % 4 === 3 ? 1 : white[p] - pixels[p];
            part.transmission = add(name + '-through.exr', await exr(white, size));
          }
        }
        if (l.type === 'points' && l.stellar && (l.halo || l.spikes) && group.length === 1) {
          const intrinsic = (await bake([unlit(l)])).pixels;
          part.intrinsic = add(name + '-stars.exr', await exr(intrinsic, size));
          for (let p = 0; p < pixels.length; p++)
            if (p % 4 !== 3) pixels[p] = Math.max(0, pixels[p] - intrinsic[p]);
          part.optics = add(name + '-optics.exr', await exr(pixels, size));
        }
      }
      recipe.push(part);
    }
    add('project.json', strToU8(toJsonString(included)));
    const sourceInfo = sources.map((source, i) => ({
      ...source,
      layer: included.indexOf(layers[i]),
      name: layers[i].name,
      seed: layers[i].seed,
      originalSeed: stack[i].seed,
      lighting: layers[i].lighting !== false && source.mode !== 'omit',
    }));
    add(
      'import.txt',
      strToU8(
        'Start at black. For each recipe entry in order choose ONE representation. For aligned images use light + through * background in linear RGB (through defaults to 1). Catalog and local texture entries may include aligned alternatives. Apply display effects once. Use lighting.exr for reflections only.' +
          (dayCycles.length
            ? ' Replace the corresponding sky layer with its disk-free day cycle. Blend neighboring frames in linear RGB before grading. Wrap the last frame to hour 24 using frame zero. See day-cycle.glsl. Render one sun and scale its light by smoothstep(-0.005, 0.115, direction.y). The reference and lighting images show the authored hour.'
            : ''),
      ),
    );
    add(
      'environment.json',
      json({
        version: 1,
        generator: 'skyboxeditor/e10.2',
        variation: k,
        project: 'project.json',
        projection: 'equirectangular',
        width: 2 * size,
        height: size,
        rows: 'top down',
        axes: 'right-handed +Y up, center -Z, east +X',
        color: 'linear sRGB EXR, ignore alpha',
        transform: 'column-major, quad dimensions in local units',
        reference: 'reference.exr',
        preview: 'preview.png',
        lighting: 'lighting.exr',
        sources: sourceInfo,
        cutoff,
        recipe,
        inventory,
        volumes: fields,
        ...(dayCycles.length ? { dayCycles } : {}),
      }),
    );
  }
  signal.throwIfAborted();
  const zip = zipSync(archive, { level: 0, mtime: new Date(2000, 0, 1) });
  return new Blob([zip.buffer as ArrayBuffer], { type: 'application/zip' });
}
