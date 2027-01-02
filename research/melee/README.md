# Bayonet 01 • Swedish line infantry

A musketeer loads his weight over the right boot, steps forward with the left, drives the point high, retracts it and returns to guard. This original two-second performance fits the single on-foot `ATTACK_1` slot labelled `rifle_bayonet` in the checked musket configuration.

[Open the four-take comparison](../../local/melee/thrust/index.html#guard) after running `node research/melee/thrust/check.cjs`. A reproduces this trial. B smooths the elbow. C clears the sampled line coat surfaces. D alters the guard to clear both line and grenadier coats. The [measurement guide](thrust/README.md) explains the 730 ms cue, compares three installed bayonets and covers the separate private Uppland pair. Run any future battle comparisons one pack at a time. The [3D study](../../local/melee/thrust/guard.html) uses the fitted grenadier from the local exhibition gallery.

## Build and inspect

Run `node research/melee/check.cjs` from the project root with Node 22 or later. An optional first argument selects the installed Empire data folder. This uses the existing project pack readers and the 41-bone animation codec. No Blender session, graphics package, network, deployment or game launch is needed.

Open `local/melee/review.html`. Rotate by dragging, choose a view or action, use the arrow keys for single samples and adjust playback speed. The self-contained review draws an original faceted figure with positions from the encoded motion. The weapon dimensions, costume and grip geometry are visual estimates. An optional UI smoke test uses Playwright and headless Chrome via `node research/melee/check-view.cjs`. It writes two screenshots under `local/melee/`.

| Time | Read |
|---|---|
| 0.00–0.30 s | The left shoulder leads, the point dips and the weight shifts back. |
| 0.30–0.70 s | The rear leg drives the body forward as the lead foot advances 0.39 in Z and 0.11 in X. |
| 0.73 s | The original attack metadata marks impact. The closest authored sample is at 0.75 s. |
| 0.80–1.15 s | The blade withdraws while both feet stay planted. |
| 1.15–1.50 s | The left boot returns. The rear boot stays in place throughout. |
| 1.50–2.00 s | The shoulders and point settle back into guard. |

## What the builder verifies

The builder reads the installed hierarchy, one transition pose for joint axes, segment lengths and grip offsets, and the two impact markers. A new set of shape-preserving curves drives the pelvis, trunk, head, boot, weapon root and hands. Two-segment inverse kinematics solves the limbs. The supporting palm stays against the fore-end as the stock slides 0.149 through the hand. The trigger hand pivots around its grip. The decoder checks parentage, all channels, unit quaternions and the 41 samples at 20 Hz.

The trial keeps the source duration and impact time and position. The review point is 1.57 along Weapon1's local X axis from the pivot. Its interpolated error at the stored impact time is about 0.011 in clip coordinates, or 1.1 cm if the scale is metres. The newer [blade comparison](../../local/melee/thrust/index.html#fit) measures a 38.8 mm gap to the cue with a fitted plug and 127.8 mm with a socket. The active blade in a real battle remains unknown. Ankle targets, toe heights, both palm anchors, available reach and torso-axis clearance are checked for all samples. These tests do not simulate cloth, uneven ground, weapon collision, hit determination, opponent animation, or playback blending.

The private event table uses the four compiled patch triggers at 716, 770, 1519 and 1913 ms. The base sound trigger archive has a different ID at 770 ms. Verify the equipment rattle and late footsteps by ear. No sound samples are bundled.

## Isolated scope

The generated `Svea_Bayonet_Control_TEST.pack` and `Svea_Bayonet_Trial_TEST.pack` are **mutually exclusive**. Both route the ordinary Swedish line infantry key `euro_line_infantry_sweden` through a private animation table in land field 9. Every instance sharing that row can be affected. The control references the original clips. The trial changes only the `ATTACK_1` filename among the 475 musket commands and adds the new clip and trigger table. Both use private virtual paths. The installed files remain untouched.

To use a separate showcase card, omit the experiment’s entire database fragment. For a new `man_musket` card, route only the new row to `svea_bayonet_01` and include the four private animation entries from the trial. For a card with its own animation table, update only the private table’s `musket_fragment` reference to `svea_bayonet_01_fragment` and include that fragment, the clip and trigger table. Keep other private fragments intact. Check that the card uses a compatible human rig and musket, and that another fragment does not override the same action. Keep generated packs local.

The launch coordinator owns deployment and rollback. Compare Control and Trial separately on a flat single-player field. Watch for guard-to-thrust snapping, foot drift, hands leaving the stock, blade recoil and contact alignment. Check at least one side view and a view down the line. Leave a trial inconclusive if the engine never selects this action. The change does not issue melee orders, select opponents, force paired combat, move waiting soldiers into contact or edit damage rules.
