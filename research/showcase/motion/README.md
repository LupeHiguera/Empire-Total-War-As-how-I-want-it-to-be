# Command in motion

Open the [private 3D player](../../../local/showcase/motion/index.html) in a browser that supports WebGL 2 and DecompressionStream. The generated page loads directly from the local drive. No web server or external resources are required.

Select the captain, the ensign or both. Drag to orbit, Shift-drag to pan and scroll or pinch to zoom. Use the camera buttons to compare fixed angles. **Coat** and **Head** split the paired view so the same landmark stays visible on both figures. Switch off **Equipment** when the flagpole or sword obscures a surface. The full view frames the people. Long weapons can extend beyond it.

Select a drill, press **Play** or drag the timeline. The left and right arrows step one sample. Sample numbers start at zero. Pair playback advances at the recorded 20 Hz. The shorter movement holds its last pose while the other figure finishes. Each actor is centered horizontally at the hips. The comparison positions and timing are local viewing choices.

The **Fitted belt** switch hides the geometry added to the original body. It keeps the same head, pose and cloth. **Highlight** tints the belt for inspection. Comparing belt visibility is useful for checking the edge around the collar and waist. This is not a full comparison of the vanilla wardrobe. Native equipment is offered for scale. The ensign carries an unadorned staff. The display omits cloth simulation, AI, attack pairing, blends and damage.

## Rebuild and verify

Use the same Node and canvas dependencies as the private showcase. The headless browser test also needs Playwright and Chrome or Chromium. Set `CHROME_PATH` if needed.

```powershell
node research/showcase/motion/build.cjs
node research/showcase/motion/check.cjs
node research/showcase/motion/check-view.cjs
```

The builder accepts only the pinned showcase through `archive()`. It reads the captain and ensign LOD 1 meshes and maps and verifies that the native parts, including the selected heads, are unchanged. It uses the same recorded sample reader as the garment fit audit. Each role retains the fitted coat and one selected head, hat and set of limbs. A material mask limits the render buffers to the footprint of those parts plus a small filter margin.

The source check verifies the active revision and pack digest, compares the generated surfaces and material buffers, and checks all 41 bone matrices at every retained sample. The browser check exercises all twelve clips, orbit during playback, camera positions, zoom, belt and equipment switches, and narrow layouts in an offline browser. It also captures the [gallery cover](../../../local/showcase/motion/cover.png), [desktop view](../../../local/showcase/motion/still.png), [head study](../../../local/showcase/motion/close.png) and [phone view](../../../local/showcase/motion/phone.png) from the live renderer.

All outputs stay in `local/showcase/motion/`. The local HTML embeds derived geometry, sampled movement and material buffers. Keep it and its generated views private. Only the build and viewer source belong in the repository.
