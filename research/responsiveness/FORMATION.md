# The short third rank

[Open the formation study](formation.html) and switch from **120 files** to **121 files**. The example keeps 300 entries, the same weapon and no casualties. A file is one position across the front. At 120 files, rank III has 60 entries. At 121 it has 58. Both widths have the same cutoff of 60.

The inspected rank-fire action has a decision after advancing past its final group. A small change in frontage can send it to its end state. **The next attack might start right away.** The size of any visible delay, whether the formation reorganizes and how its parent order responds are questions for live tests.

## Three different waits

| Point in the ordinary attack | Scope | What one outstanding order can do |
|---|---|---|
| Turning soldiers to face the target | Whole formation list | Hold the transition to FIRE_STATE |
| Waiting for the current firing group | Entries assigned to that group | Hold the group's order to fire |
| Collecting ordinary volley candidates | Eligible part of the list | Skip that entry while continuing the scan |

The first two checks use similar logic. An active, incomplete order can block the check, subject to state-specific exceptions. The collector can skip that soldier individually. Try moving the example blocker from rank III to rank I. Hold the current group at I. The group result changes while the whole-formation result stays the same. The page shows the same blocker at separate points in time for comparison.

The position of a man in a recording cannot tell us whether his internal order is outstanding. Other routes can avoid the turn state altogether. A first-group reload check also exists in the registered states and reads the individual reload timer. The ordinary advance transition examined here returns to the current-group wait or the end state. Registration alone cannot establish that the first-group timer check runs on every cycle.

## The rank-only decision

The inspected rectangular layout computes group membership from each list index divided by the file capacity, rounded down. The rank action uses at most three groups. When its group index reaches the group count, one branch tests all of the following.

1. The current formation list exceeds the capacity recorded by the action.
2. The second and third groups are both nonempty.
3. At least one of the three groups contains fewer entries than half the recorded capacity, rounded down.

When these conditions hold, the advance callback chooses the end state. The same branch is absent from the three platoon implementations examined. This is a specific end-of-cycle check. It cannot explain an opening front-rank volley against cavalry.

| Example frontage | Initial groups for 300 | Half, rounded down | This end condition |
|---|---|---|---|
| 100 | 100 + 100 + 100 | 50 | No |
| 120 | 120 + 120 + 60 | 60 | No |
| 121 | 121 + 121 + 58 | 60 | Yes |
| 149 | 149 + 149 + 2 | 74 | Yes |
| 150 | 150 + 150 | 75 | No third group |

The diagram assumes fresh, contiguous assignments. In play, the list can change, a group can lose soldiers and the formation can move. The stored width and group map may predate those changes. The unit card need not equal the number of firing entries. The illustrated **100–120 files** band describes the arithmetic for a fresh 300-entry list. It is not a validated optimal formation or a requirement to count every man on screen.

## The spacing pack

The local build now includes `Svea_Response_Spacing.pack`. It changes field 44 of the Österbottens land row from 0.85 to 1.10 using the Patch 5 Swedish line as a reference. Field 45, the depth spacing, stays at 2. The comparison is against the unmodified core. Keep all other experimental packs off, including the private entity control and the Can Skirmish experiment.

The static check follows the two values from the land row into the initial rectangular layout. For a nonnegative span the inspected calculation is approximately

```text
files = min(entries, 1 + floor((frontage + 0.001 − body width) / file spacing))
```

The calculator uses single-precision steps. The initial width allowance is twice a maximum member measurement. Assuming that measurement is 0.28 in this example, 300 entries on a frontage of 110 give two different layouts.

| Spacing | Files | Counts | Half-width condition |
|---|---|---|---|
| DarthMod 0.85 | 129 | 129 + 129 + 42 | Reached |
| Swedish reference 1.10 | 100 | 100 + 100 + 100 | Clear |

The frontage and width are illustrative internal distances. The installed lineup, deployment controls and command party can change the measurements. The same nominal drag may also change the number of entries per row. Compare two pairs of fresh battles. Hold the visible frontage constant for the first pair, then hold rank depth constant for the second pair. Report an unexpected change in footprint or turn speed even if the second cycle improves. The replay drill and Can Skirmish fields alone cannot verify this spacing change. There is no live result for the pack.

## What changes in a volley

Against mounted troops, the ordinary attack can select volley fire before it consults the assigned drill. For the infantry case studied, the Can Skirmish flag expands the candidate window from the first row to the whole list. After collection, a separate test compares the list of candidates to **2.5% of the whole formation**, converted to an integer and clamped to at least one. For 300, that is seven or eight depending on the active rounding mode. For 400, it is ten.

This is a minimum to continue toward target allocation. The engine can still defer work and individual men can lose their shot to obstruction, aim or other checks. The number passing this test is not a projectile count.

The firing paths also differ in the extra timing offset placed in each soldier's aim order.

| Selected action | Extra offset in the inspected order |
|---|---|
| Ordinary volley | Per soldier, from 0 up to 0.5 |
| Mass fire | Per soldier, from 0 up to 0.4 |
| Rank fire and the three platoon paths | Zero in this field |

These are raw timer values. They leave room for different aim start times, separate group releases and other delays. Expanding the volley window cannot remove this variation. The reload countdown is a separate mechanism.

## Useful comparison

Use the Late Österbottens infantry comparison on flat terrain against Bavarian line infantry. Keep the native rank drill and the same opponent. First compare a full third rank against a visibly short one without any formation or movement experiment. Use separate battles and let the line face forward and settle before the enemy enters range. Compare the first two cycles. Then repeat the same depth with a turn before firing to isolate the earlier whole-formation wait. Retain game-only footage where available. A fresh [saved setup](../replays/README.md) can confirm the assigned drill and flag.

For the cavalry comparison, record how many ranks fire, whether discharges are spread out and whether the line moves. A mass of smoke or several visible ranks firing does not establish one simultaneous shot. Keep the infantry and cavalry conclusions separate.

## Reproduce the checks

From the project root, the JavaScript arithmetic needs Node 22 or later. The browser test optionally uses Playwright and Chrome. The read-only diagnostic uses Python with Capstone 5 and checks the local Empire executable fingerprint before examining any game logic. Supply the executable path as an argument for a custom installation.

```powershell
node research/responsiveness/check-formation.cjs
node research/responsiveness/check-browser.cjs
python research/firing/engine/formation.py
```

[Formation checks](../firing/engine/formation.py) follow the state callbacks, order flags, group mapping, cycle comparison and volley candidate count. The [firing audit](../firing/engine/audit.py) checks selection, the rectangular formation and the shared route to the aim timer. The calculations are conditional predictions from this build. The tests never issue orders to Empire or modify the executable.
