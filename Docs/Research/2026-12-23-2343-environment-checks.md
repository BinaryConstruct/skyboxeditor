# Environment export checks

The mixed package passed the Godot 4.7 handoff. Keep the 64³ density option experimental and off by default. Unreal scene rendering was excluded from this run. The [earlier import test](2026-12-23-2308-environment-verification.md) covers texture import only.

## Preview and export

The original bloom filter produced a maximum preview-to-PNG difference of 140 out of 255 and an edge difference of 12. The preview and export now use the same direction samples on two rings around each ray.

- On D3D11, the six matched 256 × 256 views had zero channel differences after PNG decoding with bloom on and off. All 3,048 edge comparisons and eight corner groups matched. Bloom changed 9,953 channels. SwiftShader differed by at most one level. These are matched 90° views of a symmetric test field.
- Above a projected face size of 1,024 pixels the preview samples the visible framebuffer. At 10° the test star's bloom radius dropped from 13.5 to 4.5 pixels. Light outside this viewport can disappear near the screen edge. Exports always sample the surrounding cube.
- The Radiance decoder measured a maximum relative red-channel error of 0.393% across eight levels from zero through 128. EXR preserved the raw values when display grading changed.
- A 128-pixel star bake took 65.7 ms. A 512-pixel bake with a 4 × 4 flux sum took 134.2 ms. The centroids differed by 0.089 pixels. Maximum integrated energy drift across both resolutions and eight small rotations was 0.051%. Keep the normalized tent filter. These single-run timings include readback and CPU resolution.
- At 680 × 540 on the Radeon RX 7900 XTX, Galactic Frontier opened in 749 ms and baked at 512 in 389 ms. Estimated texture storage rose from 91 to 110 MiB. Cinematic Expanse took 572 ms and 387 ms respectively. Both panned at about 16.7 ms per frame. The ridge retained its dark channel, and the planet kept a clear silhouette against the teal gas.

## Package reconstruction

The Godot reader projected 23,000 single-pixel stars from the catalog and the planet from its local PNG and transform. It combined these with the aligned gas, transmission and foreground. The planet covered 3,369 pixels above 90% opacity. The reader rejects missing files, invalid JSON and inconsistent catalog lengths. Clamping the sampling footprint restored edge and corner star flux from 0.5 and 0.25 to 1.

Across 524,288 pixels the mean maximum absolute RGB error was 0.0000602. The peak was 0.142 and 46 pixels exceeded 0.05. Mean lighting error was 0.00000573. This fixture tests a CPU reconstruction with one-pixel catalog entries. Use the aligned alternatives for closer pixel matching.

Two overlapping half-opacity quads produced the expected red and blue values of 0.25 and 0.5 across 772 pixels. Interior error peaked at 0.000119. The peak at antialiased edges was 0.0248. Filtering after composition and compositing filtered alpha produce different edge values. Mean absolute channel error was 0.0000212.

A cancellation posted on the first face previously allowed all six raw faces to finish. The package now stops after one face. The next two-variant package matched the original bytes. The 81-file mixed export retained the same reference EXR. In-flight GPU draws, cloud preparation and lens captures still run to completion.

## Density and lighting

The browser recovered three asymmetric markers and all 262,144 real voxel values exactly. Godot created the R8 texture, verified 4,096 projected columns and showed parallax in the offset views. The slices occupied 85,724 bytes. Decode and validation took 60 ms. Peak working set for the entire headless Godot process was 158.7 MiB, including engine startup and the 2D checks. The raw grid alone occupies 256 KiB.

For 262,488 occupied-cell samples, direct 12-step light marches took 58.9 ms. Building the cache took 9.7 ms and lookup took 5.4 ms. Maximum absolute error was 0.001961, within half a quantization step. This CPU comparison measures repeated voxel-center evaluations. Each gas layer supports one emitter. Uniform transmission at densities 0, 2 and 32 differed from exponential attenuation by at most 0.000640.

## Reproduce

1. Run `npx vite build --mode verification`, then `node scripts/probe.mjs` and `node scripts/elements.mjs`.
2. Set `$env:HARDWARE='1'` and `$env:VOLUME='1'`. Run `node scripts/package.mjs`.
3. Run `node scripts/browser-check.mjs seams volume-check`. Inspect the projections under `samples/checks/`. Set `$env:SOFTWARE='1'` for the SwiftShader comparison.
4. Run Godot with `--headless --path scripts/godot --script check.gd`, then repeat with `native.gd`. Inspect `samples/mixed/native.png` and `offset.png`. For memory measurements sample the engine process's peak working set every 20 ms. Exclude the console wrapper.
5. Run `npm test`, `npm run build` and `npm run lint`. The build restores the production bundle.
