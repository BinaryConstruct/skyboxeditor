# Environment baseline

Build commit 417c994 with the verification hook. Run `npx vite build --mode verification`, then `node scripts/visual.mjs`. Set `RUN` to a separate output folder and `SIZES` to a comma-separated list of face sizes. The script saves a preview, six reduced faces, a panorama, and JSON measurements under `samples`. Index 0 is the panorama. Inspect the boundaries at ±45° from the view center and the poles. Use the same preset seeds recorded in each JSON file.

Chromium 149.0.7827.55 on ANGLE SwiftShader, 680 × 540 viewport, 80° FOV, default camera. Times in milliseconds for a single run. Startup includes page navigation and two frames. Adjustment replaces the first layer and waits two frames.

| Preset | Startup | Pan frame | Adjustment | 512 bake |
| --- | ---: | ---: | ---: | ---: |
| purple-nebula-complex | 5651 | 51–53 | 144 | 2540 |
| dusty-galactic-band | 3349 | 17–19 | 99 | 9745 |
| binary-haven | 751 | 16–17 | 278 | 685 |
| gargantua | 1069 | 22–25 | 485 | 621 |

The purple ridge has repeated blue highlights. Dusty has lower local contrast. Binary Haven shows distinct discs and rings. Gargantua lenses the background around the disc. Compare against these controls before changing the default.

Use the plan's 10% legacy regression budget on matched hardware, 1% energy tolerance and one-pixel placement tolerance. A 4096 RGBA float face set alone requires 1.5 GiB of readback storage. Skip this stress case on the constrained profile. Software timings do not establish hardware performance or GPU peak memory.

The reconstruction fixture tests straight alpha, top-down placement, and attenuation after the sprite. The project bundle and Script editor share the JSON layer codec. Keep v2 for unextended layers, introduce v3 for environment fields, and keep the export manifest version independent. Use persistent IDs for variations and preserve original legacy streams.
