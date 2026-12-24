# Epic List

High-level goals, status, and current focus. Update whenever a goal is
added, completed, blocked, materially descoped, or superseded.

**Current focus:** E8 layer consolidation.
[Environment verification and limitations](Research/2026-12-24-0018-sky-authoring.md)

## Shipped

- **E1 — Spacescape rewrite core** ✅ Layer stack (nebula, volumetric,
  stars, flares), legacy `.xml` import with byte-exact determinism, `.sspj`
  native format, cubemap/equirect/HDR/EXR export.
  [Design/ARCHITECTURE-MODERNIZATION.md](Design/ARCHITECTURE-MODERNIZATION.md),
  [Blog/2026-07-16-execution-modern-look.md](Blog/2026-07-16-execution-modern-look.md)
- **E2 — PCG workbench** ✅ Parameterized star/galaxy/nebula/planet/anomaly
  generators, bake modes (color/lightness/dark), bake-to-sprites.
  [Plans/2026-07-16-prd-pcg-workbench.md](Plans/2026-07-16-prd-pcg-workbench.md),
  [Plans/2026-07-16-pcg-stellar-styles.md](Plans/2026-07-16-pcg-stellar-styles.md)
- **E3 — Positional celestial layers** ✅ Sun/planet/sprite quads with
  spherical placement, drag-to-place, lock; black-hole lens layer.
  [Plans/2026-07-16-prd-positional-celestial-layers.md](Plans/2026-07-16-prd-positional-celestial-layers.md)
- **E4 — Exports** ✅ Per-layer + data export, flattened composite,
  deterministic batch variations.
  [Plans/2026-07-16-prd-per-layer-data-export.md](Plans/2026-07-16-prd-per-layer-data-export.md),
  [Plans/2026-07-16-prd-batch-seed-export.md](Plans/2026-07-16-prd-batch-seed-export.md)
- **E5 — Geodesic black holes** ✅ Planar Schwarzschild integrator; PCG
  sprite traced per pixel; lens layer with deflection LUT + analytic disc
  (Luminet double-loop anatomy, Doppler min/max color).
  [Research/2026-07-16-blackhole-geodesics.md](Research/2026-07-16-blackhole-geodesics.md)
- **E6 — AI-authorable scenes** ✅ Script tab (live two-way JSON,
  line-precise errors), published JSON schema, scene-authoring skill.
- **E7 — Ship it** ✅ BinaryConstruct branding, MIT license, AI policy,
  GitHub (`BinaryConstruct/skyboxeditor`) with `verify` CI gate + ruleset,
  Cloudflare Workers deploy — live at skyboxeditor.binaryconstruct.workers.dev.
  Remaining: attach the skyboxeditor.com custom domain (dashboard).

- **E9 — Mobile / narrow-view usability** ✅ Collapsible sidebar (single
  floating toggle; slide-in drawer overlay below 760px, starts collapsed),
  scene-lock button (drags always pan, quads not grabbable), two-finger
  pinch zoom on the viewport (continuous FOV, OrbitControls-safe).

## In progress / next

- **E8 — Layer/PCG consolidation** 🔜 Positional layers gain full generator
  parity (16 sun styles, 6 galaxy morphologies, planet styles, new anomaly
  layer type), spec-driven from one param table.
  [Plans/2026-07-16-prd-layer-pcg-consolidation.md](Plans/2026-07-16-prd-layer-pcg-consolidation.md)

- **E10 — Procedural space environment authoring.** Implemented across phases 0–7.
  Galactic Frontier opens by default. The package supports aligned layers,
  movable textures, catalogs, and experimental 64³ or 128³ density and emission slices.
  Scene composition aligns stars and gas and places landmarks. Four planetary
  presets support a disk-free HDR day cycle and GLSL blending. Godot import
  and reflections verified. Native catalog and planet reconstruction passed.
  Unreal texture import passed. Scene rendering was excluded from verification.
  [PRD](Plans/2026-12-23-2219-prd-space-environments.md) ·
  [Phased implementation plan](Plans/2026-12-23-2219-task-space-environments.md)

## Backlog / ideas

- PCG component-layer refactor follow-ups:
  [Plans/2026-07-16-prd-pcg-component-refactor.md](Plans/2026-07-16-prd-pcg-component-refactor.md)
- Stellar content expansion:
  [Plans/2026-07-16-prd-stellar-content.md](Plans/2026-07-16-prd-stellar-content.md)
- Bundle-size code-splitting (vite warns at ~1 MB main chunk).
