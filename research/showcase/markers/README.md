# Reading the Uppland order marks

Both [showcase rosters](../README.md) include numbered weapon badges, six for 1712 and six for 1775. If a name is blank, read the badge on the 66 × 88 icon from left to right.

1. **I** on navy or **II** on light paper identifies the battalion.
2. A diagonal musket, upright pike head or flaming grenade identifies the unit’s role.
3. **L**, **C** or **R** gives its intended position from the soldiers’ point of view.

The 280 × 300 information card also spells out the year and role. For example, **II** with a grenade and **R** identifies the 48-man right wing of the second battalion in 1775. Check its position at deployment. The [preset](../formations/README.md) records the order of the cards without fixing their positions on the field.

| Date | Left | Centre | Right |
| --- | --- | --- | --- |
| 1712 | Musketeer · muskets | Level pike in I, drawn sword with pike in II · pikes | Drummer · muskets |
| 1775 | Musketeer · grenadiers | Captain · muskets | Drummer · grenadiers |

The table pairs each illustration with its assigned role. Five figures from the six reviewed plates appear across the two rosters. The pictures span several regiments and years. Neither wing illustration documents Uppland grenadier dress in 1775. The modern badges identify the cards and leave the battlefield models unchanged. Keep [the badge credits](CREDITS.md) and the original plate credits together.

## How the showcase uses the badges

The [builder](../build.cjs) reads the original plates from the verified replies pack. It includes 48 private TGA files in the showcase pack, one icon, one information image and two matching masks per unit. The [unit tables](../tables.cjs) use the same private name for both image sizes. For example, unit `svea_u1712_1` uses `svea_upl_o1712_1`. In-game visibility under the menu’s own decorations still needs a live check.

To inspect a card in memory from the project root, load the 24 unmodified original files into a Map.

~~~js
const {markers} = require('./research/showcase/markers/index.cjs');
const originalFiles = require('./research/showcase/markers/inputs.cjs').original();
const {files, names, sources} = markers(originalFiles);
const stem = names.get('svea_u1712_1');
const icon = files.get('ui\\units\\icons\\' + stem + '.tga');
~~~

The `markers` function checks the combined source digest, rejects path collisions and copies the original masks. It draws each size on its own grid without a graphics library or font. The returned `names` and `sources` maps identify the output and source plate for each unit. Calling the function leaves the input Map and files on disk untouched.

## Check and preview

Both commands use [the original plate loader](inputs.cjs) and require the verified local replies pack listed in `local/coordination/replies/manifest.json`. Only the PNG preview command needs `@napi-rs/canvas` available to Node.

~~~powershell
node research/showcase/markers/check.cjs
node research/showcase/markers/proof.cjs
~~~

The first command checks source identity, altered and missing inputs, malformed TGA rejection, round trips, unique names and marked images, pixel bounds, colour contrast, all alpha values, byte-identical masks and the exact review digest. The second writes the following transparent PNG strips for **both** years in the ignored `local/showcase/markers` directory. Each filename begins with 1712 or 1775.

| Filename | Dimensions | Use |
| --- | --- | --- |
| YEAR-icons.png | 396 × 88 | Six native 66 × 88 cards |
| YEAR-icons-2x.png | 792 × 176 | Nearest-neighbour inspection |
| YEAR-info.png | 1,680 × 300 | Six native 280 × 300 cards |
| YEAR-info-2x.png | 3,360 × 600 | Nearest-neighbour inspection |
