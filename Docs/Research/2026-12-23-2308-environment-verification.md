# Environment implementation and verification

Compare [the baseline](2026-12-23-2237-environment-baseline.md), [the new looks](../images/environment-looks.png), and [the export guide](../Instructions/ENVIRONMENTS.md). The production first run selects Galactic Frontier. The original default remains available by name.

## Rendering evidence

Measurements used Chromium 149.0.7827.55 with a 680 × 540 preview at 80°. The desktop profile used ANGLE D3D11 on a Radeon RX 7900 XTX. Times are milliseconds from a single run. The final two columns estimate high-water 2D and cubemap texture storage in MiB. They exclude renderbuffers, CPU arrays, 3D textures, and driver allocations.

| Scene | First view | Edit | 512 bake | 2048 bake | 512 MiB | 2048 MiB |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Galactic Frontier | 684 | 33 | 365 | 3575 | 91 | 1231 |
| Binary Haven | 724 | 34 | 419 | 3371 | 46 | 466 |
| Dusty Galactic Band | 486 | 32 | 269 | 3514 | 64 | 844 |
| Gargantua | 468 | 34 | 270 | 3193 | 101 | 701 |
| Purple Nebula Complex | 415 | 33 | 352 | 3372 | 353 | 1853 |

The original SwiftShader 2048 bakes took 7.87 s for Binary Haven, 8.07 s for Gargantua, 27.67 s for Purple Nebula Complex, and 173.84 s for Dusty Galactic Band. Skip 4096 in this profile. The six CPU float buffers alone require 1.5 GiB.

All 32 SwiftShader preview, reduced cube-face, and panorama PNGs matched their original 512-run files exactly. A single cold comparison showed a 12% increase for Dusty Galactic Band. An alternating baseline/current/current/baseline comparison with a 64-pixel warmup measured −1.5% for Dusty Galactic Band, +4.7% for Purple Nebula Complex, +2.2% for Binary Haven, and +0.5% for Gargantua. Each mean uses two samples. These checks cover 512 bakes on this host.

## Phase results

| Phase | Evidence and release decision |
| --- | --- |
| 0 | Saved the legacy fixtures and measurements under ignored `samples/`. The independent alpha fixture matches both representations. The manifest carries source IDs and seeds. The editor preserves v2 when no extension value is present. |
| 1 | Measured isolated red-channel energy of 0.594486 and 0.594467 at 128 and 512. Zoom initially changed the output. The regression probe now verifies identical exported samples after zooming. The normalized tent filter replaces a supersampling pass. |
| 2 | Decoded EXR levels 0, 0.180054, 1, 4, and 16. Enabling the display branch left linear samples unchanged. The AgX output for 16 at −2 EV was 0.952. Screen-space and spherical bloom sample different neighborhoods near the viewport edge. |
| 3 | Rejected the smooth first cloud. Added angular turbulence, sharper cavity edges, and a cached light field. Moving the emitter from −0.32 to +0.32 changed the illuminated side without changing the density grid. The zero-density transmission fixture was exactly white. The dust test found 11,308 reddened pixels and 5,098 nearly opaque pixels in a heavier field. |
| 4 | Ten seeded variations kept fixed objects and independent streams stable. Quiet cones reduced bright populations at a face boundary, the panorama wrap, and a pole. Generated gas and stars share cone math. Artists set matching angles per layer. Undo covers the last reroll. |
| 5 | Reviewed eight contact rows, two variants per look, ship contrast, and monochrome crops. Rejected the first dark Frontier lane and filled Remnant center. The revised Frontier has an illuminated ridge and quiet right side at both widths. Deep Interstellar and Cold Void stay sparse. Nursery shows cavities. Core keeps dark rifts. Expanse keeps its planet off-center. Alien Sector uses crossing arcs. |
| 6 | Godot 4.7 loaded the mixed 1024 × 512 asset set. The aligned reconstruction used each alternative once. Its mean maximum RGB error was 0.00000285 and peak was 0.00356. Projected planet coverage differed by 0.00659 on average. The reader checked the 23,000-entry catalog and used its aligned alternative for pixel comparison. The Godot reflection scene showed the gas in the sky and different reflections on two metal spheres. |
| 7 | The 64 PNG slices occupied 85,724 bytes. Godot created an R8 Texture3D, verified every slice sum and all 4096 projected columns, and rendered offset views showing parallax. Decode and validation took 49–71 ms. Keep this option experimental. The raw field occupies 256 KiB. |

On D3D11, a white clear left five faces black in a planet transmission pass. An explicit white backdrop restored the background. Retain the Godot comparison on hardware. Regression checks also cover signed transmission, galaxy dust, a projected galaxy near the pole, locked and uploaded sprites, mixed billboard textures, omission, cancellation between passes, and identical two-variant archives.

## Remaining evidence

On the Radeon, Galactic Frontier also completed a 4096-face linear panorama bake in 3.76 s. The 8192 × 4096 readback retained highlights up to 1.488 red and the WebGL context stayed active. This case excluded six separate face readbacks. Unreal Engine 5.8.2 imported the 1024 × 512 lighting EXR and 768 × 768 planet PNG as Texture2D assets in a disposable project. The commandlet verified dimensions and disabled sRGB on both.

Numerical bloom continuity at every corner, exact preview-to-PNG parity, and fully native particle reconstruction remain unverified. The current light cache supports one embedded emitter per gas layer. Cancellation takes effect between passes and slice blocks. The GPU draw itself runs to completion. The volume check uses an asymmetric real cloud and Godot CPU projections. Larger volumes and Unreal material rendering remain unverified. The following plan comparisons remain open. The implementation uses an energy-normalized filter without a timed supersampling comparison and cached illumination without a direct per-ray benchmark. The volume test checks a real cloud against its source projection. It doesn't include a standalone synthetic axis fixture or a peak-process-memory trace. No larger grid option is enabled. The consumer test uses the aligned star alternative and checks local planet coverage independently. Overlapping translucent quads haven't had a separate pixel test.

## Local artifacts

The ignored `samples` folder contains the `mixed.zip`, the `mixed/rebuilt.png`, and `mixed/offset.png` after running the verification steps. Regenerate them in a new checkout.

## Reproduce

1. Run `npm test`, `npm run build`, and `npm run lint`. Build the instrumented bundle with `npx vite build --mode verification`.
2. Run `node scripts/visual.mjs` for the baseline set. Use `$env:HARDWARE='1'` for D3D11. Set `$env:SIZES='512,2048'` and choose a new folder with `$env:RUN`. Run `node scripts/compare.mjs` for the paired software bake comparison with the instrumentation commit d669b83.
3. Set `RUN` to `looks`, `SIZES` to `256`, and `VARIANTS` to `1`. Pass the eight preset slugs to `node scripts/visual.mjs` in contact-sheet order. Run `./scripts/contact.ps1`.
4. Run `node scripts/probe.mjs`, `node scripts/lighting.mjs`, and `node scripts/elements.mjs`. Inspect the lamp images and galaxy crop.
5. Set `$env:VOLUME='1'` and run `node scripts/package.mjs`. Run Godot with `--headless --path scripts/godot --script check.gd`. Run the reflection check with `--path scripts/godot --script reflection.gd` on a graphics device. Inspect `samples/mixed/rebuilt.png`, `offset.png`, and `reflection.png`.
6. In a disposable Unreal project with PythonScriptPlugin enabled, run UnrealEditor-Cmd with `-run=pythonscript`, the absolute path of `scripts/import_probe.py` as the `-script` argument, and `-nullrhi -unattended -nop4`. Check the log for `SKY_PROBE_OK`.
7. Run `npm run build` to restore the production bundle.
