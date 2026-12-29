# Forty-eight grenadiers

[Open the local wing](../../../local/showcase/wing/index.html) after the [offline build](../README.md#build-offline). It opens on the 1775 battle coat, A. Switch to **Down the line**, then press **B** to see the proposed yellow collar and breast facings on the same men in the same light. Return to **A** to check the separate gold tabs. The [historical comparison](../grenadiers/README.md) distinguishes what is known about Uppland from the design choices.

Select a rank and a numbered file to see one man. **Cap 1** and **Cap 2** switch the entire line between the two ornaments available on the installed mesh. Neither plate is identified as an Uppland issue. Drag or use the arrow keys on the focused view to orbit. Zoom with the wheel, a pinch, the controls or the plus and minus keys. Home resets the current camera. **Overhead** shows the spacing.

## What the line represents

The four grenadier rows for 1775 have the same settings. The reader checks the private keys at slots 1, 3, 4 and 6 against the reviewed pack. The zero-based columns below refer to this project's Empire table reader.

| Field | Value | Use in this illustration |
| --- | --- | --- |
| 1 | 48 | Positions for rank and file |
| 11 | 3 | Ranks, giving 16 files |
| 44 | 0.85 | Horizontal pitch |
| 45 | 2.00 | Pitch between ranks |

Treating those values as centre distances gives **12.75 × 4.00 game units** between the outermost centres. The footprint of a soldier extends beyond the centre. Empire decides where everyone finally stands. This illustration omits the lieutenant, ensign and fifer. It cannot establish exact historical spacing or in-game head counts. See [the two-battalion audit](../formations/README.md) for the command parties.

The viewer distributes four original heads, two coat patterns and twelve sampled standing poses evenly over 48 places. This is a reproducible selection for comparison. Both coats use identical head shapes, positions and equipment. B changes the colour and gloss of the breast and collar in memory only. The musket and plug bayonet use the same display adapter as the [fitted melee study](../../melee/fitted/README.md). The selected stills were checked for hand contact and intersections with the other body parts. The feet are set on one plane. The [separate grenade study](../grenadier-motion/README.md) covers both throw clips.

## Rebuild just this view

From the project root with the matching reviewed pack, game archives, Playwright and a WebGL 2 browser available, run the following commands. The last check also verifies the link to the [cap comparison](../../../local/showcase/grenadiers/index.html#caps). Build that page first with `node research/showcase/grenadiers/build.cjs` if it is missing.

```powershell
node research/showcase/wing/build.cjs
node research/showcase/wing/check.cjs
node research/showcase/wing/check-view.cjs
```

The first command writes a local offline page and a report. The second checks all 1,128 pairs of positions for clearance, compares 492 bone matrices against a second reconstruction from six native clips and rejects six inconsistent roster examples. The last command checks rendered pixels for both coats and caps, rank and file controls, rotation, zoom and eight viewport sizes from 320 through 3840 pixels. It writes local reference images. These tests do not launch Empire or change the profile.

Keep the generated page, images and reports local. They contain material from the installed game and mods.
