# From the march

Open [the timing study](../../../local/melee/parade/index.html) or [the silent looping preview](../../../local/melee/parade/preview.webp). The latter shows the By files setting. The full player can move forward or back in 50 ms steps, jump to a cue, or play at normal, half or quarter speed.

The line contains one grenadier and three line soldiers in the current private wardrobe. Each figure is rendered from weighted LOD 1 geometry at each pose, with actual heads, hats and muskets. The musician scene uses two different skeleton performances. All six figures use an articulated 41-bone rig. There are no audio files in this study.

## What the comparison measures

| Setting | Timing arranged for this study | First recoil |
| --- | --- | --- |
| Together | Go straight from the halt into guard | 4.30 s |
| Wait at halt | Play a complete 2.20 s shoulder idle | 6.50 s |
| By files | Pass the command down the line at 0.20 s intervals | 4.30 s, with the fourth recoil at 4.90 s |
| Fife & drum | Play one fife cycle and 18 short drum cycles between raising and lowering | No firing |

For the most direct comparison, select **Close up** in Together and watch the left foot from 2.30 s. Repeat with Wait at halt. The idle clip adds subtle shoulder motion and delays presentation. Its duration is known. Whether Empire inserts it when a regiment is late to form is an open question.

The player uses selected samples from the installed animation archive with no interpolation or speed-up between samples. The 1.00 s trained walk, 1.30 s stop, 1.20 s guard transition, 0.80 s aim and 1.00 s recoil have their native durations. The optional idle and staggered command times are editorial choices. By files uses the first 0, 4, 8 or 12 frames of the idle and then lets earlier shooters settle into an aim cycle. The labels distinguish the first part of recoil from recovery for visual inspection. The firing cue is the start of the recoil clip. It is not a measurement of an engine event.

The builder translates each new clip to match the mean horizontal ankle location at the join and counts shared endpoints once. It checks positions of the hips, weapon, both ankles, head and both hands at each seam. The largest checked displacement is 15.5 mm in the complete line sequence and 19.4 mm with the partial idle cuts. These figures do not measure angular discontinuity, collision clearance or animation quality. The musket follows Weapon1 throughout the movement, including any native contact with the shoulder or tricorn. The drum and flute receive the same small positional adjustments as the still plates.

The selected clips are available locally. Real controller selection, blending, timing, rank eligibility, AI reactions, sound and damage remain unverified. This study does not launch or modify Empire.

## Rebuild

Use Node 24 with the same `@napi-rs/canvas` dependency as the showcase studio. The optional browser check also needs Playwright and Chromium or Chrome. Set `CHROME_PATH` to select a browser if needed.

```powershell
node research/melee/parade/build.cjs
node research/melee/parade/check.cjs
node research/melee/parade/check-view.cjs
```

Both build and content check accept a path to a local showcase manifest and then an Empire data directory. By default they use `local/coordination/showcase/manifest.json` and the usual Steam location. The builder reads the active revision, checks its pack digest and native rank mesh, and uses the costume maps from that pack. Rebuild after changing the revision. The renderer runs sequentially at reduced priority where supported and pauses regularly. Only flattened local stills, the preview animation, timing measurements and the player are written to `local/melee/parade/`. Keep these private. The source contains no models, material maps or animation tracks.
