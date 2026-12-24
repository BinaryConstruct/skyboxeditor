# Author space and planetary skies

[Compare the presets](../images/environment-looks.png). Each row shows a panorama, a ship silhouette against the authored sky, two variations, and a grayscale crop.

## Export a day and night cycle

![Earth Sunset at 17:45, blended from two exported HDR maps](../images/earth-sunset-blend.png)

1. Open `earth-coast`, `earth-sunset`, `ochre-dunes`, or `methane-sea`. To start from a noise layer, select **Planetary sky > Atmosphere**.
2. Adjust **Local hour** from 0 to 24. Sunrise is at 6, noon at 12, and sunset at 18. Set the heading, cloud cover, haze, and ridge height. The horizon, surface, clouds, and stars are part of the distant sky. They stay fixed as the player moves.
3. For a static sky, export at the selected hour. Clear **Draw sun disk** if the engine draws its own sun.
4. For a dynamic sky, open **Export > Environment package**. Start at 512 pixels per face, choose **Layer** for the atmosphere, and enable **Day cycle**. Use source blend One and destination One or Zero. A background-dependent lens must appear below the atmosphere for separate export.
5. Read `dayCycles` in `environment.json`. Each sky has 14 disk-free linear EXRs. The intervals are shorter near sunrise and sunset. Use the recorded hours, independent of filenames. Keep the current pair resident and preload the next map.
6. Use `day-cycle.glsl` as a shader include. Supply a normalized world-space view ray, +Y up and −Z forward. Bind top-down textures with U repeat and V clamp. At 17:45 pass 17.75 and the interval (17.5, 18) to `sampleDayCycle`. The shader blends the two radiance maps equally. Between 20 and midnight use the hour 0 map as hour 24. Wrap the game clock modulo 24.
7. Substitute the result for the sky layer. Preserve the other recipe entries. Apply exposure, grading and bloom once after compositing. Use `directionToSun(hour, headingDegrees)` to place a single disk. Negate the result for the direction light travels. Multiply your light intensity by `smoothstep(-0.005, 0.115, direction.y)`. The keyframes include the same relative intensity.
8. Update the engine's reflection capture or blend prefiltered probes with the same time weight. The packaged `lighting.exr`, reference, and preview describe the selected hour. The cycle contains only the atmosphere layer.

This is an artistic 24-hour model with a 55° peak sun angle. Clouds stay in place during transitions. Low-angle highlights and reflections can soften between frames. The shader helper needs an engine material and a game clock.

## Compose a scene

1. Open Galactic Frontier. Under **Scene composition**, set **Plane roll**, **Plane tilt**, and the quiet cone. Select **Apply composition** to update unlocked point and sculpted gas layers. Then edit individual layers for exceptions.
2. Select **Place unlocked landmarks on apply and reroll** to keep generated positions clear of the cone and other landmarks. The placement search tries up to 96 directions and uses the best clearance it finds. Crowded skies can still overlap. Keep important objects locked.
3. Select a point layer. Enable **Stellar profile**. Choose blackbody color, set the temperature range, and increase magnitude power to favor dim stars. Use **Clusters** on unmasked populations. Adjust halo and spikes on the bright population.
4. Select a volumetric layer. Enable **Sculpted gas**. Choose a shape. Set stretch and erosion, then position the key light with **Light X**, **Light Y**, and **Light Z**. Increase **Fill power** above zero for a second source. Set its coordinates independently. Both lights share the gas density and shadow setting.
5. Put distant stars below the dust and foreground stars above it. Depth groups control variations. Layer order controls visibility.
6. Enable **Keep seed** on a landmark. Lock its position separately in the layer list. Use **Seed variations** to reroll one group or the whole sky. **Undo layout or reroll** restores the previous stack until another edit.
7. Enable AgX on one visible layer. Adjust exposure, bloom, and warmth. The first enabled visible layer sets the display look. Turn off **Include in lighting** on objects that your game draws separately.
8. Save a project ZIP. Use [scene v3](../../public/schema/scene.v3.schema.json) for environment settings. Assign unique `sourceId` values to scripted elements to retain their identity across edits. The editor still accepts v2 JSON and legacy XML.

## Choose the deliverables

For a single sky, use the existing face or panorama export. PNG uses the selected look. EXR and HDR keep scene-linear values. For reusable parts, choose **Export > Environment package**. Select the source resolution, check the estimated size and export order, and choose a mode for each visible source.

| Mode | Result |
| --- | --- |
| Bake | Merge adjacent baked layers. An intervening extracted element starts a new segment. |
| Layer | Keep the full spherical projection. Use the light and transmission maps together. |
| Texture | Place a sun, planet, sprite, or bounded galaxy on its own plane. Use an aligned layer for HDR sprites or a galaxy that crosses the camera plane. |
| Both | Use the plane by default. Substitute the aligned version to match the original view. |
| Data | Use the JSON or CSV particle catalog. The aligned image retains the complete authored appearance, including any effects that a point catalog cannot describe. |
| Omit | Exclude the element from the rendered outputs and packaged project. |

For a bounded dust cutout, select **Dust mask** on a sprite layer. Export it as a texture and multiply the background by one minus its alpha. Full-sphere gas fields use aligned maps or volume slices.

A lens or a destination-dependent nonlinear blend flattens its inputs into one group. Move an independent element above that group to extract it. Use a single variation to reopen the package directly in the editor. For batches, each variant has its own folder. Zip the contents of one folder at the archive root to reopen that variant.

## Reconstruct a package

1. Read `environment.json` version 1. Resolve file paths relative to the manifest. Use `project.json` for the original render settings. Source indices of −1 identify omitted layers.
2. Start with black and walk `recipe` in order. Draw each part once. The reference and lighting images are separate outputs. Select either the active element or its aligned alternative.
3. For aligned parts, combine linear RGB with `result = emission + transmission * result`. Missing transmission means 1. Preserve signed values for HDR blend factors. Ignore EXR alpha. Use the intrinsic star image instead of combined emission if the engine adds star optics.
4. For local textures, apply the column-major transform to a centered XY plane with the recorded quad dimensions. Use the supplied blend factors. A planet with factors `one` and `one_minus_src_alpha` uses `source.rgb + background * (1 - source.a)`. Sample the stored RGB directly. A local galaxy uses its separate transmission texture.
5. Treat the panorama as top-down equirectangular. The center faces −Z. The right quarter faces +X. North is +Y. Evaluate in linear sRGB and apply exposure and display mapping once. Compare against `reference.exr` before display mapping and `preview.png` afterward.

### Godot 4.7

Use a PanoramaSkyMaterial with `lighting.exr` for reflections. In the tested Godot scene, set the sky Y rotation to 180° to face the center of the panorama from a camera looking toward −Z. Start at neutral exposure. Use the reconstructed background for visible scenery. See the [reader](../../scripts/godot/check.gd) and [reflection scene](../../scripts/godot/reflection.gd).

### Unreal Engine 5.8.2

The [import probe](../../scripts/import_probe.py) loaded the lighting EXR and local PNG as Texture2D assets and disabled sRGB conversion. The following material setup still needs a rendered check. Convert source directions to Unreal coordinates with `(X, Y, Z) = (-z, x, y)`. Sample the linear EXR panorama in an unlit sky material with explicit longitude and latitude UVs. Disable sRGB conversion for numerical masks. Start with fixed exposure and bloom disabled. Use the planet blend equation above in the material. Verify the poles, center landmark, and ring edges before enabling game effects.

## Load experimental volumes

Select **Layer** for sculpted gas. Enable **Density slices** and choose 64³ or 128³. The larger field samples the procedural density at eight times as many cell centers. It can resolve different fine detail from the 64³ preview.

Load numbered PNGs as linear red-channel data. Flip rows to put +Y at the top of the field and increase Z in file order. Sample voxel centers in the cube from −1 to 1 at intervals of `2 / grid size`. Apply `tiltDegrees` around X, then `rollDegrees` around Z. Choose your world scale. Replace the aligned gas and transmission together.

Enable **RGB emission slices** to include one linear EXR per density slice. Match the same orientation and index. Each texel stores emitted light per local unit with density and both light contributions included. Integrate along the ray with RGB extinction equal to normalized density × density scale × absorption × (0.72, 1, 1.44). For custom lighting, use the density alone. Directional erosion and quiet regions are view treatments and can differ from the volume.
