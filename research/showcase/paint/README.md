# Uppland • stock head painting kit

[Compare fitted heads](../../../local/showcase/paint/index.html) · [Guide sheet](../../../local/showcase/paint/preview.png) · [Layered Photoshop template](../../../local/showcase/paint/Stock-Heads.psd) · [Transparent overlay](../../../local/showcase/paint/UV-guide.png)

The playable showcase keeps Empire’s original head shapes and face textures. The painting template contains four empty painting layers, selection masks and reference lines. The separate local viewer shows fitted portraits rendered from the installed models. Keep those portraits private.

## Inspect a head

Open `index.html` and choose any front or profile portrait. Click either image in the comparison to magnify both. Move the pointer to compare the same area or tap the area you want to enlarge. The standard and tailored uniforms use the same head at each detail level. Braid selects the tailored corporal’s tricorn.

Use **1–4** for detail level, **U** for uniform and **B** for braid. In the comparison, use **←** or **→** for the next head, **V** for the other angle, **Z** for zoom and **Escape** to close. The most distant mesh has just 32 triangles per head. This fitting shows it close up under studio lighting.

## First brushstroke

1. **Save a working copy** of `Stock-Heads.psd`. Keep the canvas at 1024 × 1024, RGB, 8 bits per channel. The faces occupy the upper right strip. Never resize the sheet to the cropped preview.
2. Turn on **Backdrop** for contrast, or place your own local reference beneath the paint layers at its original size. In the Layers palette, **Ctrl-click the thumbnail** of `Select 01 - safe blocks` to load its transparency as a selection. Keep the selection layer hidden.
3. Click `Paint 01 - blank`. Use a round brush, the eyedropper and short strokes at low opacity. Start with broad warm and cool values. Inspect at 100% before adding a few one-pixel creases. Keep an untouched copy underneath so you can toggle the effect. Repeat with each matching layer.
4. Toggle one cyan **Wire** layer at a time to compare viewing distances. Gold marks boundaries on the closest mesh. Coral marks the separate eye patches and a deliberately conservative band over the eyelids. The two eyes share nearly the same texture space. A change can affect both eyes.
5. **Before exporting a working copy**, hide Backdrop, every Wire, Seams, Protect and Select layer. Keep the original layered document. This kit has no installer and makes no game changes.

| Head | X range | Y range |
|---|---|---|
| 01 | 704–1023 | 0–191 |
| 02 | 704–1023 | 192–383 |
| 03 | 704–1023 | 384–575 |
| 04 | 704–1023 | 576–767 |

Coordinates start at the upper left. The green preview shows selection masks, which are white on transparent pixels in the actual files. The masks include only complete 4 × 4 compression blocks inside all four mesh levels, clear of UV borders and protected areas. They reduce edge bleed. Lower mip levels still blend neighbouring colours.

## DDS and historical notes

The installed `models.pack` Swedish line diffuse header identifies **DXT1 / BC1**, 1024 × 1024 and **10 stored mip levels**. Preserve its one-bit cutouts elsewhere on the sheet. Some exporters generate 11 levels down to 1 × 1, so check the count before any comparison. Do not flatten the transparent template alone into a replacement texture. Keep normal and gloss maps separate.

The shared normal and gloss maps use **DXT5 / BC3**, also 1024 × 1024 with 10 stored mip levels. Those headers identify compression and size. They do not describe how Empire interprets individual channels.

Eight shipped flag, terrain and fence documents record **Adobe Photoshop CS2 Windows** in XMP metadata. Seven creation dates fall in 2008 and one in 2007. Six files use 8-bit RGB and two use 16-bit grayscale. The software and brushes used on the original faces remain unknown.

The template uses simple PSD v1 raster layers, 8-bit RGB and a fourth channel for composite transparency. Pillow verified the composite and every layer individually. Photoshop CS2 and in-game texture replacement remain untested.

## Repeat the checks

Run `node research/showcase/paint/evidence.cjs` to inspect metadata in `models.pack`, `battleterrain.pack` and `testdata.pack`. The check reads headers and image resources without extracting artwork.

After the template and local showcase pack are built, run `node research/showcase/paint/loupe.cjs` with `@napi-rs/canvas` available to rebuild the local viewer. Run `node research/showcase/paint/check-loupe.cjs` with Playwright and headless Chromium installed to test it offline. Set `PLAYWRIGHT_CHROMIUM_EXECUTABLE` if the headless browser is outside the default location.

From the project root, run `node research/showcase/paint/build.cjs` followed by `node research/showcase/paint/check.cjs`. Both accept an optional Empire data directory. The builder preserves changed templates. Use `python research/showcase/paint/verify-psd.py` with Pillow for the independent decode and `node research/showcase/paint/preview.cjs` with `@napi-rs/canvas` available for the labelled reading copy. Local outputs live in `local/showcase/paint`.
