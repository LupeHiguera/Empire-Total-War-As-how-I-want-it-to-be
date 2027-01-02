# Will the six cards load?

**1712 has the stronger precedent.** An [earlier build reached deployment with six 200-man cards](../README.md). The Late roster pairs unusually small wings with a very wide centre. The figures below describe the two presets at the tested unit scale. Actual placement, depth and movement need an in-game check.

| Preset | Swedish cards per battalion | Files requested | Sweden funds left, fields 4 / 5 | Russia funds left, fields 4 / 5 |
| --- | --- | --- | --- | --- |
| Early 1712 | 200 / 200 / 200 | 50 / 50 / 50 | 7,768 / 7,916 | 7,420 / 7,600 |
| Late 1775 | 48 / 504 / 48 | 16 / 168 / 16 | 7,058 / 7,116 | 7,420 / 7,600 |

Each Swedish battalion totals 600 men. Both presets request 1,200 for Sweden and 1,140 for Russia. A file is a column of men from front to back. Dividing each card’s strength by the requested depth gives the file counts above. The [formation audit](../formations/README.md) explains why the roster order alone cannot guarantee placement.

Both preset headers give each army 10,000. Both price columns pass. A [previous Late setup](../../paired/README.md) showed the first price in the menu. The twelve unique Swedish IDs use explicit Swedish permission. The installed Swedish line also has exclusive permission without a military group. All positive limits cover the requested copies. Zero limits follow the stock line and horse rows.

The v3 unit reader folds the optional region flag into the region. Adjacent PFM schemas agree on Early at index 18 and Late at 20. Index 19 remains unnamed. The 100 and 011 patterns match the installed pikemen and grenadiers. Russia’s rows use 111. Never infer a hard infantry headcount cap from the unnamed battle setup numbers.

## Where the uncertainty lies

- Of 496 DarthMod infantry rows, 329 have the Late flag. Seven Late line rows have exactly 500 men, all four deep. All twelve three-deep Late lines have 300. The proposed 168-file centre is the unusual combination.
- Late grenadiers range from 200 to 300. The only 48-man land row is artillery. The small wings have the weakest size precedent.
- The officer, flutist and standard-bearer combination has twelve matching line examples and one grenadier example. The comparison matches roles, behavior and equipment. It cannot certify the new meshes or animation.

## If loading fails

First distinguish missing menu cards from a battlefield crash. Check the period and the six [numbered weapon badges](../markers/README.md) for that roster. Look for pike centres in Early and grenade wings in Late. A [previous Uppland test](../../uppland/README.md) displayed a blank name on a working unit. Try manual selection before blaming the preset.

For a Late battlefield failure, compare one centre and one wing separately against the same opponent. If only the 504 fails, test four ranks before reducing size. Splitting each centre into two 252s preserves 1,200 and the 16 / 168 / 16 frontage before gaps, at the cost of eight independent commands. If only the 48s fail, a diagnostic 200 / 200 / 200 at four ranks keeps six cards and 1,200 with different role proportions. These are proposed controls.

## Reproduce the offline comparison

From the project root, run the read-only checks against the installed data and the private build listed in `local/coordination/showcase/manifest.json`.

~~~powershell
node research/showcase/compat/read.cjs
node research/showcase/compat/check.cjs
~~~

The reader reports the revision and compares the pack and both presets with the [reviewed session signature](../session.cjs). A signature mismatch gives a failing exit status even if the roster checks pass. The checks cover all twelve badge references, both image sizes and their masks, plus the unit names in the localization file. Only a live check can confirm what the menu displays.
