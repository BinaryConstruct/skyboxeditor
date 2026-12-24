---
task: Implement procedural space environment authoring
status: complete within requested scope
progress: Godot handoff verified, 64³ and 128³ volumes experimental, Unreal rendering excluded
created: 2026-12-23
updated: 2026-12-24
---

# E10. Phased implementation plan

[Product requirements](2026-12-23-2219-prd-space-environments.md) · [Roadmap](../EPIC-LIST.md) · [Verification instructions](../Instructions/VERIFICATION.md)

See [verification results and limits](../Research/2026-12-24-0018-sky-authoring.md). Checked tasks have implementation evidence. Unchecked tasks include partially verified requirements. Estimates are relative engineering effort. Large phases include graphics research or cross-application validation. Keep E8 as the current focus. Coordinate changes to shared generator parameters with [E8](2026-07-16-prd-layer-pcg-consolidation.md) and reuse its parameter definitions as they land.

## Delivery sequence

| Phase | Result | Requires | Effort | Requirements |
| --- | --- | --- | --- | --- |
| 0 | Reproducible visual baseline and export prototype | Existing editor | Small | R6, R7 |
| 1 | Modern stars and two starter scenes | 0 | Medium | R1, R5 |
| 2 | Linear rendering and display finishing | 0 | Medium | R4 |
| 3 | Sculpted, lit gas and dust | 1, 2 | Large | R1, R2 |
| 4 | Composition and locked variations | 0, 1 | Medium | R3, R7 |
| 5 | Eight finished presets and first-run review | 2, 3, 4 | Medium | R5 |
| 6 | Layer and texture packages | 0–4 | Large | R6, R7 |
| 7 | Optional 3D density assets | 3, 6 | Large | R8 |

Release the starter scenes after phase 1. Phases 2 and 4 can proceed independently once their prerequisites pass. Start the package reader in phase 0 so export constraints influence the shaders. Phase 6 can ship independently of preset selection. Phase 7 never blocks visual or package releases.

## Phase 0. Establish the baseline and prove the export model

- [x] Record the commit, browser, GPU, driver, viewport, field of view, camera directions, seed, and output sizes. Capture `purple-nebula-complex`, `dusty-galactic-band`, a positional object, and a lensed scene. Include six faces, a panorama, and a close crop across a seam.
- [x] Measure time to first preview, adjustment latency, frame time while panning, bake time, and peak allocated texture bytes at 512 and 2048 pixels per face. Record a 4096 stress case only after a memory estimate. Test a desktop GPU and a constrained browser profile.
- [x] Prototype a tiny sky, a translucent local sprite, and a foreground dust mask. Export a base, aligned alternative, local texture, and manifest. Build a separate reader that uses only the files. Check axis markers, poles, pivot, draw order, and alpha against a reference.
- [x] Trace project data through `src/core/io.ts`, the Script tab, `src/export/projectBundle.ts`, and `src/export/batch.ts`. Define stable layer IDs and independent seed streams. Keep unchanged v2 scenes writable as v2. Use a new project version for fields that older readers would silently drop. Version the package separately.

**Gate.** Check in small fixtures and a comparison procedure. Demonstrate that switching between aligned and local representations preserves placement. Publish measured budgets and fixture tolerances before tuning. If the prototype fails, retain flat export and isolate the failing representation.

## Phase 1. Improve the star field first

- [x] Extend `src/core/points.ts` and the point shaders in `src/render/noiseGlsl.ts` behind an opt-in profile. Reuse blackbody conversion and magnitude power. Sample clustered and sparse populations with separate seeds. Keep catalog values independent of optics.
- [x] Normalize point energy across pixel footprints. Compare subpixel filtering with supersampling at bake time. Drive small halos and rare spikes from brightness. Keep each optical contribution separately selectable. Preserve existing sprites and legacy RNG calls.
- [x] Build early Deep Interstellar and Galactic Frontier scenes from existing gas layers. Compare at fixed exposure with the two baseline skies. Leave the current default intact.

**Gate.** Compare catalog and rendered brightness distributions, integrated isolated-star energy at two resolutions, and camera sweeps for flicker. Toggle optics and confirm identical intrinsic data. Release the two scenes when the stars remain legible without repeated halos.

## Phase 2. Separate light from display effects

- [x] Audit `PreviewScene.ts`, `NoiseCubemap.ts`, `src/export/exporter.ts`, and `hdr.ts` with a known linear ramp. Locate clamping, transfer conversions, and precision loss before changing the pipeline.
- [x] Preserve linear light in supported half-float targets. Branch off lighting and raw export before exposure, bloom, grading, filmic mapping, and display encoding. Let artists exclude foreground objects and optics from lighting.
- [x] Share display settings between preview and baked PNG. Sample across face boundaries for bloom. Test a bright source crossing edges, corners, and the panorama wrap. Provide a lower-cost preview and report unsupported HDR capabilities explicitly.

**Gate.** Decode exports independently. Test 0, 0.18, 1, 4, and 16 radiance levels, saturated colors, and near-black gradients. Check raw output invariance across display settings and compare the matched preview with PNG. Verify that lighting excludes selected elements.

## Phase 3. Build the nebula renderer in three increments

- [x] **Shape.** Prototype a bounded density sampler in `noiseGlsl.ts`. Separate large cavities and shells, directional domain warping, ridges, and fine erosion. Anchor detail in 3D coordinates. Keep macrostructure stable when quality changes.
- [x] **Light.** Add embedded emitters and short light marches for shadows. Compare a cached lighting field with direct sampling. Integrate linear emission and RGB transmittance along the view ray. Preserve both outputs for phase 6. Use stronger blue attenuation for reddening.
- [x] **Cost.** Add preview and final sampling tiers, bounded light counts, early ray termination, and cancellable face or tile bakes. Cache unchanged density inputs. Estimate memory before allocation and dispose of intermediate targets.

**Gate.** Render the same pillar with illumination from opposite sides. Verify unchanged density, reversed edge lighting, and occlusion of background stars only. Test empty, uniform, and opaque volumes against analytic transmission. Compare preview and final silhouettes. If shadow cost exceeds budget, offer final-bake shadows with a labeled approximate preview.

## Phase 4. Compose a whole sky

- [x] Define an oriented plane, landmark directions, angular falloff, quiet regions, and depth groups in scene space. Resolve overlaps in order of manually locked objects, reserved regions for generated content, then stochastic population.
- [x] Feed shared directional weights to star placement and gas generation. Use existing spherical placement and locks. Let artists reroll one group or the entire unlocked scene. Persist overrides through save, undo, Script, project bundles, and batch export.
- [x] Derive seeds from stable IDs and purpose. Keep random streams independent of list order. Preserve the layer order used for compositing.

**Gate.** Run ten recorded seeds. Check locked transforms and unchanged group data exactly. Measure bright-feature counts inside a reserved cone with and without suppression. Inspect a cone crossing a cube seam and one centered at a pole. Reopen an exported variation and reproduce it.

## Phase 5. Finish the visual collection

- [x] Tune the two starter scenes and create Stellar Nursery, Cold Void, Supernova Remnant, Galactic Core, Cinematic Expanse, and Alien Sector. Use the [art direction table](2026-12-23-2219-prd-space-environments.md#art-direction) for review.
- [x] Produce contact sheets for the authored seed and two variants per look. Include a full panorama, a gameplay view with the same ship silhouette, and a grayscale thumbnail. Review focal hierarchy, dark space, depth, color separation, and visible repetition.
- [x] Compare Galactic Frontier with the existing first-run scene at desktop and narrow widths. Change `DEFAULT_PRESET` in `src/App.tsx` only after visual and startup review. Retain old names, links, and project behavior. Update gallery images and usage guidance.

**Gate.** Record a decision and any rejected crops for each look. Require identifiable structure beyond palette changes. Keep the existing default if the candidate misses performance or composition goals. Ship accepted looks separately.

## Phase 6. Export reusable layers and textures

- [x] **6A. Plan the package.** Extend `perLayer.ts` and the export dialog with a per-source eligibility table. Define the manifest schema and validate paths, unique IDs, dependencies, and one active representation per included contribution. Support flat-only, layered, and mixed packages. Show resulting files and estimated size.
- [x] **6B. Bake aligned layers.** Preserve projection and face order. Split the base around extracted elements. Write grouped linear emission, RGB transmittance, intrinsic stars, optional optics, and lighting. Keep original blend operations where required. Bake background-dependent lensing with its inputs and explain the dependency.
- [x] **6C. Bake local textures.** Reuse PCG source bakers before projection. Preserve aspect ratio, padded transparent edges, pivot, orientation, angular dimensions, and source resolution. Export coverage and emission where defined. Offer bounded dust cutouts. Disable standalone output for unbounded fields without a defined local projection.
- [x] **6D. Integrate data.** Reuse JSON and CSV star data. Include seeds, transform conventions, relative light parameters, active assets, and inactive alternatives. Validate each batch variant independently. Prevent duplicate filenames. Abort incomplete archives cleanly on cancellation.
- [x] **6E. Validate handoff.** Extend the independent reader to reconstruct the PRD example. Test texture versus layer substitution, overlapping translucent objects, an omitted object, a lensed group, and missing or malformed files. Document import in Godot and Unreal with axis, exposure, and alpha examples. Record engine versions and evidence for each tested path.

**Gate.** Rebuild the reference without editor state. Confirm one planet, one star population, correct dust order, no halos from transparent borders, and no double bloom. Compare linear pixels before display mapping. Import a mixed package in at least one engine and inspect reflections and alignment. Mark other engine workflows unverified until tested. Retain existing flat, per-layer, and catalog exports.

## Phase 7. Prove optional volume export

- [x] Sample a bounded region of the same density field used in phase 3. Start with a 64³ scalar grid. Export lossless numbered slices plus dimensions, axis order, voxel spacing, bounds, transform, normalization range, and sampling convention.
- [x] Reassemble the slices in a standalone viewer and one engine. Check an asymmetric axis fixture, then a real cloud. Compare an orthographic projection and an offset camera view. Document placement relative to the distant sky and how to exclude the corresponding baked gas.
- [x] Measure file size, peak memory, and decode time before allowing larger grids. Add optional emission channels only after the density path passes. Keep the volume option off by default.

**Gate.** Require correct bounds, slice order, density range, and visible parallax in the consumer. If the import or memory budget fails, keep the prototype experimental and publish the measured limitation. Leave the 2D package available.

## Planetary skies and day cycles

- [x] Add Earth daylight, sunset, desert and methane ocean presets with editable atmosphere, terrain, and solar controls.
- [x] Keep static exports available and add a disk-free linear day cycle with time keys, solar direction and relative intensity.
- [x] Verify the runtime shader against a linear crossfade of two exported maps.

## Verification and release policy

- Run `npm test`, `npm run build`, and `npm run lint` for implementation changes. Regenerate the scene schema after field-table changes with `npx vitest run src/core/schema.test.ts -u`. Review schema diffs and broken-input diagnostics.
- Serve the production build and inspect Playwright captures. Compare seeded data exactly. Compare GPU output with fixture-specific tolerances. Record mean and worst errors, seam crops, and bright-source positions. Do not use a whole-image average alone for sparse stars.
- Start with proposed targets of ≤1 output pixel of landmark displacement at 2048 per face, ≤1% isolated-star energy drift between bake sizes, and ≤10% regression in legacy preview and export times on the same machine. Calibrate against phase 0 and document any revision. Keep artistic review separate from numerical tests.
- Bound each graphics experiment to two approaches and each automated capture to two attempts of up to five minutes. Save logs, source scene, screenshots, and timings. Classify failures as product defects, harness defects, missing evidence, or authority blockers. Continue independent phases. Leave unproven gates open.
- Keep each new path opt-in until its gate passes. Roll back by restoring the previous default or disabling the affected export choice. Preserve readers for saved projects. Record metrics, visual decisions, unresolved gaps, and release status in the roadmap.
