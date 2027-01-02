# Can the six cards deploy themselves?

**The two custom battle presets preserve card order. Exact placement and facing are still unverified.** The installed group templates can express relative positions and preferences for classes of troops. I found no private link from an Uppland preset to a specific template. Replacing the shared formation file could affect unrelated battles.

## The smallest useful game test

Keep the [field study](../tactics.html?stage=0) open on the second monitor. Select **Deploy** and the appropriate year. In a future attended custom battle, pause at deployment and compare the untouched line first. Keep the same view behind the Swedes, with the enemy ahead.

1. Read the names on the cards and check their positions on the ground. The desired order from the soldiers’ left is I left, I centre, I right, II left, II centre, II right. Verify all six arrows or front ranks face the enemy. A mirrored arrangement can look identical by troop type.
2. If it differs, try selecting the first battalion’s three cards and dragging one straight frontage in the deployment area. Repeat for the second battalion. Check centre identity, left and right identities, number of ranks and facing after each drag.
3. In a separate comparison try grouping one battalion and requesting Single Line. The installed stock defaults assign **G** to toggle group and **Alt+4** to Single Line. Personal bindings and availability in deployment may differ. Check whether issuing the command changes card order or frontage.

These are proposed comparisons. No test here launched Empire, sent an order or touched a profile.

| Year | Left / centre / right per battalion | Requested ranks | Files occupied | Centres across the whole regiment in nominal file slots |
| --- | --- | ---: | --- | --- |
| 1712 | 200 muskets / 200 pikes / 200 muskets | 4 | 50 / 50 / 50 | −125, −75, −25, +25, +75, +125 |
| 1775 | 48 grenadiers / 504 muskets / 48 grenadiers | 3 | 16 / 168 / 16 | −192, −100, −8, +8, +100, +192 |

The centre offsets assume zero gaps and an origin midway between the battalions. They are a ruler for the diagram. The private land rows request file spacing 0.85 and rank spacing 2. Converting file slots to an actual drag width needs calibration. The game may include end margins, impose width caps, change rank counts, or handle command personnel separately.

## Evidence from this installation

- **Saved battle setup.** The [preset reader](../../replays/reader.cjs) consumes each generated candidate through its final byte. The Early and Late candidates are 1,029 and 1,027 bytes. Each includes six distinct Swedish IDs in [plan order](../plan.cjs) followed by the Russian roster. Every unit ID has the same seven opaque bytes after it. Neither candidate provides a distinguishable per-card position, facing or width there. Parts of the shared settings header remain opaque. This conclusion covers these two candidates only.
- **Group formations.** The [existing decoder](../../reserves/formations.cjs) round-trips the installed base, patch, patch5 and DarthMod tables byte for byte. They have 53, 54, 49 and 52 records respectively. All four include a Sweden-only **Swedish Pike and Musket** record. Its priority goes from 1 in patch5 to 0 in DarthMod. Its other fields are identical between those two. It has 19 blocks, with a root preference for category 19 and the first two relative blocks preferring 0, 1 and 2. Priority alone cannot establish selection, eligibility or player access.
- **Class matching.** The zero-based order of the installed unit class table suggests 19 means melee infantry and 0–2 are artillery. The six early classes are 18, 19, 18, 18, 19, 18 and the late ones are 15, 18, 15, 15, 18, 15. Single Line Standard gives 15, 18 and 19 equal preference in its central block. Multiple Selection Drag Out Land has one block with preference 46, outside the 45-entry class table. Its meaning remains unresolved. There are 4! × 2! = 48 ways to assign named cards to six slots even with every class in the right place. This counts assignments sharing the same class pattern. The engine may have its own tie-breaking rule.
- **Historical battle XML.** All 100 unit records in the three checked single-player land scenarios in the installed patch contain a unit type, position, orientation in radians and width in metres. I compared eight signed sine/cosine axis conventions against the direction from each unit to the opposing roster’s mean position. The forward vector (sin θ, cos θ) put that mean in the forward half-plane for 94 of 100 units. The next best scored 67. This is a testable hypothesis. A reserve or flanking unit can intentionally look elsewhere.

The XML route is the strongest evidence for exact positions. A future experiment needs a proven, isolated route to register and load a separate scenario, a valid map and deployment area, and measured widths for each formation. The earlier Brandywine preview crashes make it a poor slot to overwrite. The current reader creates no XML or override pack.

## Reproduce offline

Run these checks from the repository root on this installation after building the private showcase.

~~~powershell
node research/showcase/formations/read.cjs
node research/showcase/formations/check.cjs
node research/showcase/formations/layout.cjs
~~~

The first two commands require the pinned installed formats and private manifest. They stop on unsupported data. They read the private pack and presets under the project’s local coordination directory without writing files. The third needs only the source plan. It prints nominal file offsets.

The pure `project` function in [layout.cjs](layout.cjs) accepts a year and an explicit centre, target, six measured widths and two gaps in the same coordinate system. It returns parallel positions and a candidate facing. It has no map, terrain, collision, boundary or engine checks. Its output is for comparison only.
