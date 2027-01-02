# At bayonet range

Run `node research/melee/pair/check.cjs` from the project root, then open [the local study](../../../local/melee/pair/index.html). The generated page works offline. It opens paused at a deflection. Select **Guard** and press Play to see the full approach. Drag the view to orbit, pick a timed pose, or use the left and right arrows to step 50 ms at a time.

## What to compare

| Exchange | Duration | What to watch |
| --- | --- | --- |
| Turn the point | 2.45 s | From above, follow the shafts between Meet and Deflect. |
| Give ground | 2.45 s | Watch the defender's rear foot lead the withdrawal. The shafts stay apart. |
| Answer the attack | 4.55 s | Slow to quarter speed and compare the first deflection with the return thrust. |

The two figures share a clock. Each hand has a target on the musket. Fixed-length limbs are solved between those targets, the moving shoulders and hips, and the ankles. Contact uses the closest points on two finite shaft axes with illustrative 20 mm radii. The marker reports this geometry only. The figures, choreography and timing are original studies. They do not establish historical drill, game animation compatibility, in-game pairing, damage or AI behavior.

## Checks and rebuilds

- `node research/melee/pair/build.cjs` assembles the standalone page. It reads only local source, including the existing geometry and rendering helpers in `../view.js`.
- `node research/melee/pair/check.cjs` also writes `local/melee/pair/checks.json` with spacing, reach and contact measurements. The check samples every 5 ms across all three exchanges. It checks planted feet and grip geometry, joint reach, speed, shaft separation and recovery. This samples simplified shapes and cannot certify full-body collision clearance between frames.
- Optional `node research/melee/pair/check-view.cjs` needs Playwright and Chromium or Chrome. Set `CHROME_PATH` to choose a browser executable. The offline headless smoke test exercises navigation, playback, orbit and narrow layouts. Its screenshots stay in `local/melee/pair/`.

No Empire installation or separate web server is needed. This tool writes no game files.
