# Author a space environment

[Compare the presets](../images/environment-looks.png). Each row shows a panorama, a ship silhouette against the authored sky, two variations, and a grayscale crop.

## Compose a scene

1. Open Galactic Frontier. Select the distant field. Under **Composition and display**, adjust **Roll**. Set the gas and dust layers to the same roll to rotate the entire band.
2. Set **Quiet radius** to 30° and aim the cone with longitude and latitude. Apply the same values to each generated field you want to dim. Placed objects keep their original brightness.
3. Select a point layer. Enable **Stellar profile**. Choose blackbody color, set the temperature range, and increase magnitude power to favor dim stars. Use **Clusters** on unmasked populations. Adjust halo and spikes on the bright population.
4. Select a volumetric layer. Enable **Sculpted gas**. Choose a shape. Set stretch and erosion, then move the embedded light with **Light X** and **Light Y**. Adjust shadow, emission, and absorption. Each layer has one emitter. Stack fields for additional illuminated regions.
5. Put distant stars below the dust and foreground stars above it. Depth groups control variations. Layer order controls visibility.
6. Enable **Keep seed** on a landmark. Lock its position separately in the layer list. Use **Seed variations** to reroll one group or the whole sky. **Undo reroll** restores the previous stack until another edit.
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

Select **Layer** for sculpted gas. Enable **Density slices**. Load each numbered PNG as linear red-channel data. Flip rows to put +Y at the top of the field and increase Z in file order. Sample voxel centers in the cube from −1 to 1 at intervals of 1/32. Rotate about Z by the recorded roll. Apply your own world scale, extinction, and lighting. Replace the corresponding gas and transmission maps together to avoid double absorption.

The 64³ grid contains base density. Directional erosion, quiet regions, shadows, and display effects are separate render operations. A volume can differ from the finished sky when viewed from another position.
