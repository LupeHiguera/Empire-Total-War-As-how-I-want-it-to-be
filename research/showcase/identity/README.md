# Tracing which faces Empire can draw

These Node checks only read local files. They never install packs, inspect the active profile, or start Empire. Run them from the project root with the installed game and DarthMod available. No arguments are needed.

```powershell
node research/showcase/identity/audit.cjs
```

The first command rebuilds the **source candidate in memory**. For the assembled pack, use its actual location. This example picks the revision named by the local manifest and prints the digest of the bytes actually read. Compare that digest against the build record.

```powershell
$root = 'local/coordination/showcase'
$revision = (Get-Content -Raw "$root/manifest.json" | ConvertFrom-Json).revision
$env:SVEA_IDENTITY_PACK = (Resolve-Path "$root/$revision/Svea_Uppland_Showcase_TEST.pack").Path
node research/showcase/identity/audit.cjs
node research/showcase/identity/comparison.cjs
Remove-Item Env:SVEA_IDENTITY_PACK
```

Set `SVEA_IDENTITY_PREVIOUS` to an older local showcase pack if available for the hand comparison. The scripts accept only trusted local inputs. The default in-memory run checks models and maps. Use the assembled run for the complete unit, personality, animation and material routes.

## What the checks cover

- The auditor independently reads the mesh stream. It compares slot names and order, material parameters, vertices, weights, triangle indices and LOD paths against the installed models. It permits disconnected trim on the designated tricorn and on the captain and ensign coats. No native vertex or index may change.
- It checks the seven role mappings, 28 LOD entries and all 21 private maps. The assembled check follows the 12 units through five command personalities. It checks the one melee clip against the 41-bone reference and rejects extra animation files. It searches a fixed stock and DarthMod archive set for conflicting model paths, private identifiers in four relevant table families, and overrides of the weighted shader or the unmodified shared meshes.
- Every head triangle contributes an area to a compressed-block mask using separating-axis tests with UV wrap. The masks cover the first six mip levels. The entire remaining tail and the original DDS headers must match. The checker uses its own sampling code independent of the clothing generator.
- Each group of digits gives the native head suffix order in one LOD. `bilinear` counts changed blocks in the footprint with a half-texel margin. A nonzero count fails. `roundedUV` repeats that test after rounding vertex UVs to binary16. `wide3` and `wide7` enlarge the margin to 1.5 and 3.5 texels. Both `bilinear` and `roundedUV` must be zero. The two wider columns report possible contacts under deliberately broader filtering. They do not simulate a particular GPU or prove a visible artifact.

## Earlier failures

The older test packs reviewed here used custom heads and custom mapping onto the atlas. At closest range, the Muster model had 16 head options. Its first head had 293 vertices driven entirely by the head joint. The early pike outfit had three options and 544 vertices on its first head, again on one joint. The stock line infantry's first head has 232 vertices with influences from spine, neck, head, brow, eyes and jaw. Rigid binding loses the stock facial movement. The old topology and UV projection also changed where the artwork landed. The evidence does not isolate a single cause for the reported distortion.

The installed-file census found at most four head pieces and five pieces in any family grouped by a common name before trailing digits. It read 1,161 version-one mesh headers across the stock models, patches and two DarthMod archives. Another 234 headers were outside that format. Both the early 16-head experiment and the intermediate 16-hat arrangement exceeded that observed range. The scan cannot establish an engine limit or selection probabilities.

The earlier private animation controller was another variable. Under the same first frame from six shipped trained musket stand and idle clips, the old hand vertex centroids differed from stock by at most 0.01204 model units. The native revision gave zero displacement. This simple pose check offers little support for a large drop of the arms from wrist changes alone. It cannot verify the actual controller, blends, equipment attachment or weapon grip used at deployment.

## Reference run

The first revised five-hat pack examined offline passed the native comparisons across 109 head entries and 23,044 triangles. Its ordinary and half-precision sampling tests both returned zero. The 1.5-texel stress margin found 417 changed blocks, all in the 256-pixel mip. The 3.5-texel margin found 3,181 across all materials. Rerun for later revisions, especially after changing the garment reserve.

The later kit `ff777f4044e49d23` preserves both ordinary and rounded head samples on all 21 maps, with zero changed hand blocks in the independent pack check. Its broader margins count 713 and 2,863 contacts. The garment mask now uses the actual mesh footprints in the 128, 64 and 32 pixel maps, leaving a larger margin where that space is unused. This keeps more of the coat and waistcoat visible at a distance. Native BC3 diffuse opacity and every level below 32 pixels are preserved. Compare the [six texture levels](../../../local/showcase/livery/distance.png). The studio holds the camera fixed and changes just the texture resolution.

The separate [grenadier comparison](../grenadiers/README.md) uses A as the reference for B. Its two edited surfaces have zero additional contacts with any non-body part, even in both wider tests. This does not eliminate the original A-versus-stock contacts.

Empire's stock grenadiers use a single head at LOD4. Distant drummer heads 03 and 04 share a UV array. The stock rank tricorn order is 12345, 21345, 34521 and 1 in LOD order. The cord follows the named hat 01 in the first three levels. The farthest level is the plain original. Slot order alone cannot predict whether a particular soldier retains the cord as the camera moves.

A live test is still needed for the actual archive load order, material suffix resolution, shader selection, visual transitions, hardware filtering, and which stock variants and idle poses the engine selects.
