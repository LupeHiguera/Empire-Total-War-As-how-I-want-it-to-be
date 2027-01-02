# The grenadier’s throw

Open the [private 3D study](../../../local/showcase/grenadier-motion/index.html) with a WebGL 2 browser that supports DecompressionStream. Select **Hold** and **Hand** to inspect the right palm. Step with the left and right arrows. Select **Full**, then **Last visible** and **Grenade hidden** to compare the two adjacent samples. Switch to **Patch** to see the other recording in the same uniform.

Drag to orbit, Shift-drag to pan and scroll or pinch to zoom. **Reset** restores the camera. The camera follows the hips horizontally in full view. A long musket may leave the frame. Turn it off to inspect the hand alone.

### Compare the coat

The viewer opens on **A**, the actual 1775 showcase. Choose **Coat** and **Front**, then toggle **B** to inspect the [yellow collar and breast facings](../../../local/showcase/grenadier-motion/study.png). B is a gallery study outside the battle pack. Switching treatments keeps the current motion, frame, camera and playback. The [static uniform gallery](../../../local/showcase/grenadiers/index.html) compares both body patterns. This motion study uses the first pattern.

The builder calls the same fitting function as the static gallery. Its report records matching diffuse and gloss hashes and block counts in the materials field. The textures and studyTextures arrays hold the original and proposed hashes in diffuse, normal, gloss order. The normal map stays identical. Only two small regions of the in-memory viewer textures are updated when switching looks. The browser check compares the chest pixels before, during and after the switch, and verifies camera and playback continuity.

## What the two clips establish

The two installed archives contain the same animation key. The DarthMod musket fragments examined here associate that key with the grenade action. Which clip the game resolves and whether the unit uses the action in battle remain untested.

| Measurement | Original in `anim.pack` | Version in `patch.pack` |
| --- | --- | --- |
| Poses at 20 Hz | 109 over 5.40 s | 133 over 6.60 s |
| Grenade attachment tags | On at 1.30 s, off at 3.10 s | Absent |
| Fire marker | 3.12 s, between two samples | 3.50 s, frame 70 |
| Highest right wrist sample | 3.15 s | 3.30 s |
| Attachment after cue | Remains stationary | Continues with the hand |

The viewer interprets the original visibility interval as inclusive at the start and exclusive at the end. The native grenade is drawn from frame 26 through frame 61. It disappears at frame 62. Frame 63 is the first sampled pose after the fire cue. Sample numbers start at zero. In the patch view the ring follows the recorded attachment point. No grenade is drawn because the visibility markers are absent. Neither view includes a simulated release, flight or impact.

The wrist readout measures the distance between the right hand and Weapon3 joint origins in millimetres. Skin contact and physical clearance cannot be inferred from this number. The materials, head 03 and cap 01 follow the pinned showcase selection. The native musket and plug bayonet are mounted for reference. Optional backpack and belt accessories are omitted.

## Follow the steps and the order

[Compare both foot paths](../../../local/coordination/orders/index.html#steps) after running `node research/showcase/orders/check.cjs`. At the final walking cue on the matching path, the original has 0.272 m of combined horizontal foot travel remaining and the patch has 1.044 m. Another cue list ends later, but no paired motion was found for it. The [order check](../orders/README.md#could-the-grenadiers-throw) distinguishes the shared animation from the disabled throw flag on all four exhibition wings. No evidence yet ties a game release, sound or impact to the recorded tag.

## Rebuild and verify

Use the same Node environment, installed game data and canvas dependency as the main showcase. For the headless test, Playwright needs a local Chromium browser. Set `CHROME_PATH` if necessary.

```powershell
node research/showcase/grenadier-motion/build.cjs
node research/showcase/grenadier-motion/check.cjs
node research/showcase/grenadier-motion/check-view.cjs
```

The builder verifies the pinned kit and compares reserved face and hand texture blocks against stock. It shares the command viewer’s geometry, texture and WebGL routines. The first check regenerates the page in memory, verifies the hashes, then independently computes all 41 joint matrices for every pose with the studio solver. Both solvers normalize the local quaternions.

The second check runs an offline headless browser. It checks draw calls on either side of the visibility boundaries, the alternate clip, controls, playback, camera angles and small screens. It produces the [cover](../../../local/showcase/grenadier-motion/cover.png), [hand close-up](../../../local/showcase/grenadier-motion/hold.png), [desktop view](../../../local/showcase/grenadier-motion/still.png) and [phone view](../../../local/showcase/grenadier-motion/phone.png).

The generated HTML includes derived private motion, geometry and material buffers. Keep all generated files under `local/showcase/grenadier-motion/`. Only this source directory belongs in version control.
