---
task: Author and export procedural space environments
status: implementation under verification
created: 2026-12-23
updated: 2026-12-23
---

# E10. Procedural space environment authoring

[Phased implementation plan](2026-12-23-2219-task-space-environments.md) · [Product vision](../Design/VISION.md) · [Roadmap](../EPIC-LIST.md)

[Implementation evidence and remaining checks](../Research/2026-12-23-2308-environment-verification.md)

## Product decision

Let an artist design one seeded environment in the browser and use it at three levels of detail. A game can show a single baked sky, composite independent layers, or place reusable textures and star data in its own scene. All three share the same orientation, composition, and lighting intent.

Keep the current quick export. Make the richer package optional. Keep generation local, free, and usable without a plugin. Preserve the existing editor layout and add controls where artists already edit layers and exports.

## Why change the output

In a same-view comparison, `purple-nebula-complex` framed a bright ridge against a dark void, but repeated blue halos made individual stars look stamped. `dusty-galactic-band` showed finer stars with less color repetition, but broad haze reduced depth. Retain the first scene's contrast and the second scene's variation. Keep both presets available unchanged as references.

The editor already supports blackbody colors, magnitude bias, warped noise, volumetric absorption, positional objects, HDR, per-layer images, catalogs, and seeded batches. Build on these capabilities. Prioritize recognizable structures, directional light, and reusable output over adding more noise controls.

## User journeys

- **Game artist.** Open Galactic Frontier, rotate the galactic plane, and reserve a quiet region behind the ship. Lock the bright cluster, reroll the dust, and export a seamless sky.
- **Technical artist.** Keep distant gas baked, export the planet as a transparent texture and the stars as data, and use engine bloom. Verify that the reconstructed view contains each object once.
- **World designer.** Batch-generate neighboring systems with a shared landmark direction. Vary local dust and foreground stars. Reopen any variant from its recorded settings.

## Requirements and acceptance

| ID | Artist capability | Evidence required for acceptance |
| --- | --- | --- |
| R1 | Choose a modern star field. Vary temperature, apparent brightness, core width, cluster density, sparse regions, and halo strength. Reserve spikes for rare bright sources. Separate optics from intrinsic light. | A fixed catalog retains positions and intrinsic flux when optics change. Compare wide and narrow views and two export sizes. Faint stars survive downsampling without oversized dots or a recurring flare pattern. |
| R2 | Build a nebula from large cavities and pillars, stretched filaments, and fine erosion. Vary gas emission and absorbing dust independently. Illuminate gas from embedded sources with self-shadowing. | Moving a source changes illuminated edges and shadows without moving gas. A dust lane reddens and dims distant stars while foreground stars stay clear. Show the same structure at preview and bake quality. |
| R3 | Compose across the sphere. Orient a galactic plane, place one or two landmarks, reserve low-detail directions, and assign distant, middle, and foreground groups. Lock individual features during variations. | A locked landmark stays on the same bearing across ten seeds. The quiet region reduces generated bright features without deleting manually placed objects. Inspect poles and cube edges. |
| R4 | Preview exposure, highlight roll-off, an AgX-style filmic transform, restrained multiscale bloom, and color grading. Choose a display image, linear environment, or lighting output. | A linear test source above 1 survives EXR and RGBE within format precision. Display adjustments leave linear samples unchanged. Display PNG matches the preview at matched quality. No bloom seams. |
| R5 | Start from eight editable looks with intentional differences in composition, palette, and scale. | Review all looks in the same contact sheet and in a ship silhouette test. Save, reopen, and vary each one. Keep legacy presets accessible by name and URL. |
| R6 | Choose how each element ships. Include a flattened image, aligned layers, standalone textures, data, or a combination. | Reconstruct a mixed scene using only the package. Verify orientation, alpha, occlusion, and object counts. A simple sky export still works without package setup. |
| R7 | Reproduce the environment in projects, scripts, and batches. | Restore seeds, overrides, grouping, placement, and export choices. Repeated runs on the same supported configuration reproduce the scene. Existing XML and v2 projects retain their original rendering path. |
| R8 | Optionally export a sampled 3D density field for local engine effects. | A consumer reconstructs the field from documented slices and bounds. Compare a reference projection against the same sampled volume. Standard sky exports work without volume support. |

## Art direction

| Preset | Composition and lighting | Reject if |
| --- | --- | --- |
| Deep Interstellar | Almost black void, sparse pinpoints, distant galaxy smudges | Haze lifts the whole black level |
| Galactic Frontier | Oblique band, branching dust, warm knots, cool stellar field | A uniform stripe spans the sky |
| Stellar Nursery | Backlit pillars around a bright cavity, warm gas and cool rims | Pillars disappear into an even glow |
| Cold Void | Desaturated blue-gray sheets, isolated light, deep gaps | Blue saturation replaces depth |
| Supernova Remnant | Thin torn shell, tangled luminous threads, dim interior | The shell reads as a solid ring |
| Galactic Core | Golden unresolved light, dense clusters, dark foreground cuts | Highlights merge into a white patch |
| Cinematic Expanse | One off-axis landmark, controlled highlights, quiet flight corridor | The sky competes with the ship |
| Alien Sector | Asymmetric structures, unusual complementary colors, local accents | Hue changes are the only difference from another preset |

Use Galactic Frontier as the candidate first-run scene. Compare it with the current default before switching. Keep its initial view legible at laptop and narrow screen sizes.

## Export behavior

An **aligned layer** fills the same sphere as the background. A **texture element** uses local coordinates and can move independently. Let users choose either representation for eligible objects. Offer both for reuse and mark only one as active in the reconstruction recipe.

| Source | Aligned output | Reusable element or data |
| --- | --- | --- |
| Stars and clusters | Intrinsic star light, separate optional halos and spikes | Catalog with direction, brightness, color, size, and optional star profile textures |
| Nebula and dust | Linear emission and RGB transmittance by depth group | Local wisp or dust mask where a bounded source exists, optional volume slices |
| Galaxies, suns, planets, and sprites | Transparent sky layer at authored orientation | Transparent local color, optional emission and coverage maps, pivot, angular extent, rotation |
| Scene lighting | Linear environment for reflections and ambient light | Source directions, colors, and relative intensities where defined |
| Lensing and other background-dependent effects | Baked affected group | Optional isolated source artwork labeled as incomplete without the background |

### Package contract

1. Start with the existing flat export or choose a package. Offer per-element choices for bake, aligned layer, local texture, data, and omit. Show eligible choices, estimated size, and which items remain in the base sky.
2. Keep a complete reference render separate from the reconstruction base. Exclude extracted contributions from the base. Preserve their positions in the original compositing order. If a single base cannot preserve that order, split it into ordered segments or bake the dependent group together with a visible explanation.
3. Write a versioned `environment.json` alongside existing exports. Record generator version, scene settings or project reference, master and derived seeds, stable source IDs, active representations, alternative assets, paths, and draw order. Keep the existing `composite.json` contract available.
4. Describe projection, face names and orientation, axes, handedness, row origin, units, dimensions, channel meanings, transfer function, primaries, alpha convention, and blending. Include local transforms, pivot, angular size, and UV bounds for texture elements. Record dependencies and whether lighting or optics are already baked.
5. Provide linear EXR for radiance, HDR where RGB alone suffices, and PNG for display or explicitly labeled masks and sprites. Preserve transparency without colored fringes. Never apply a display transform to numerical maps. Keep masks lossless. Reuse JSON and CSV catalogs.
6. For an absorbing group, reconstruct linear light as `emission + transmittance × background` per color channel, from far to near. Apply foreground light afterward. Keep legacy blend factors for legacy stacks. Apply display effects once after assembly.
7. Include a file inventory and import notes. Flag missing assets, unsupported splits, and memory limits before writing. Allow cancel and retry at lower resolution. Keep the scene intact after failures.

**Example.** Export Stellar Nursery with a distant background, a star catalog, a dust group, and a foreground planet. Draw the catalog over the background, apply dust transmittance and emission, then place the planet texture. Include its aligned layer as an inactive alternative. Use the separate lighting panorama for reflections. Compare with the reference before enabling engine bloom.

## Boundaries and release criteria

The editor authors assets. The consuming game controls movement, parallax, runtime fog, atmospheric scattering, and animation. Depth groups specify ordering. They imply no physical distance unless the artist supplies bounds. Exclude engine plugins, hosted rendering, and an editor redesign.

Ship the visual improvements independently of the advanced package. Release the package after an independent reconstruction and engine import. Keep volume export experimental until its own import and resource checks pass. The [implementation gates](2026-12-23-2219-task-space-environments.md) define the evidence for each release.
