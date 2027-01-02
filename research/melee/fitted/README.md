# Bayonet 01 on the Uppland musketeer

[Compare the arm motion](../../../local/melee/thrust/index.html#arm), [inspect the blade tip](../../../local/melee/thrust/index.html#fit) or [watch the return to guard](../../../local/melee/thrust/index.html#guard) after `node research/melee/thrust/check.cjs`. These fitted pictures still depict take A. The [new tests](../thrust/README.md) measure how B changes the elbow, C clears the line coat and D accommodates the grenadier coat. The active exhibition remains unchanged.

Run these from the repository root with Node 24 and a finished local showcase build.

```powershell
node research/melee/fitted/build.cjs
node research/melee/fitted/check.cjs
```

Open [the offline player](../../../local/melee/fitted/index.html). Select **Play** to begin from guard, or click one of the seven poses. Use ← and → for 50 ms increments. **Hands & coat** keeps the same clock and shows the opposite side of the grip.

Both commands accept a path to the local showcase manifest and then a path to Empire's data directory. Defaults are `local/coordination/showcase/manifest.json` and the usual Steam installation. Each build resolves the active revision and verifies the pack digest, the rank material digests, the original 41-bone Bayonet 01 performance, and the native mesh checks from the uniform project. Run both commands again after wardrobe changes. The checker rejects an older preview against a newer manifest.

## Rendering

- The weighted rank mesh uses LOD 1, the first native head and plain tricorn mesh, the first coat, legs, arms and belt, and the stock hands. The diffuse, normal and gloss maps come directly from the showcase rank materials. No heads are generated.
- Empire's European musket 01 and plug bayonet 01 are a selected preview combination. The stock equipment atlas and rigid attachments come from the local models pack. The attachments follow Weapon1 without a manual offset. Equipment selection during an actual battle can differ.
- A single CPU process renders the 41 authored poses from two fixed cameras at 704 × 536 pixels. The viewer reads flattened PNGs and a pair of scalar measurements per frame. Geometry, source textures and the animation tracks stay in memory. All output goes to `local/melee/fitted/`.
- The readout uses forward travel along the rig's Z axis from the first pose. The left ankle advances 39 cm and the tip of the fitted plug bayonet advances 83 cm at 0.75 s. These values describe the rendered motion. They cannot establish a hit, range in combat, timing of the engine's blend, or animation selection.
- Lighting, blue dye response and ground shadows are approximations. Scrub through the close view to inspect the sleeve underside, coat seams, grip and wrist placement. Material boundaries or hand intersections can remain visible.

For an optional offline interface check with Playwright and Chrome or Chromium, run `node research/melee/fitted/check-view.cjs`. Set `CHROME_PATH` to choose an executable. The headless check tests all seven poses, the view switch, playback and responsive widths. It saves `desktop.png` and `phone.png` beside the player.

## Studio equipment for stills

`equipment.cjs` exposes `studioKit(dataDirectory)`. Create one instance when loading the dressing room, then call `equip(faces, role, rig)` after reflecting the body into the plate coordinates. A true return means that native equipment triangles have been added. A false return leaves the plate ready for the original studio props. The equipment atlas is sampled in memory via the material callback in the shared showcase rasterizer.

The reader verifies the actual bone number embedded in each rigid part. The ranker, corporal and grenadier share a musket and plug bayonet on Weapon1. The pikeman uses Weapon3. The drummer uses hip and hand attachments. The flute sits in the right hand. For these static poses, the assembly is adjusted as a rigid object to clear the tricorn and sleeve. The drum is shifted forward 7 cm and the flute 2 cm to clear the coat and face. None of these corrections apply to the moving Bayonet 01 performance.

The standing campaign officer pose leaves the Weapon2 sword attachment away from the hands, and a flagpole alone would lose the ensign's cloth. These three roles keep their studio props.

With the showcase dependencies available, including `@napi-rs/canvas`, run `node research/melee/fitted/check-equipment.cjs`. It reads the active studio resource path, checks surface crossings against the selected body parts and writes [rank and pike](../../../local/melee/fitted/primary.png), [grenadier and corporal](../../../local/melee/fitted/corps.png) and [musicians](../../../local/melee/fitted/band.png) proofs. The test permits crossings at the hands. It cannot measure grip pressure, hidden enclosed surfaces or fit in another pose.
