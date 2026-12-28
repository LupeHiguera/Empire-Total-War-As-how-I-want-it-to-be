# Which guns are in range?

Run `node research/broadside/check.cjs` from the project root, then open the [broadside study](../../local/coordination/broadside.html). The tool reads a matching local Empire and DarthMod installation with Node 22 or newer. It does not start the game. The [field report](../../local/coordination/index.html) links here after `node coordination/empire.cjs check`. For an alternate installation, pass the data directory as the first argument to the study command.

Choose **Grape** and compare distances **150**, **160** and **170**. Then try **Improved grape**. If only the installed ships are available, select the generic third rate. A compatible local Swedish build adds Nordstjernan, three alternative fittings, a hull clearance study and the build identity. The earlier Baltic trial appears separately when its local pack and register are available.

## Why a broadside may look incomplete

The standard and long-range 12-pounders use the same ordinary grape projectile. Its range reads 150. Other ordinary naval grape entries inspected here reach 170. A ship can therefore carry a battery with different limits by deck. The 150 value also appears in the base game, Patch 1, Patch 2 and Patch 5.

The reader resolves each station's deck slot against the naval unit record. It checks the two sides for equal counts, excludes empty mounts, bow and stern markers and special weapons, and counts one side. It finds the 12-pounder grape link at 427 positions across 47 of 132 records in the supported installation. This includes flagships and other variants. A count of records cannot establish the number of ships available to a nation.

For the Swedish trial the light, upper and lower batteries have 8, 14 and 13 guns on one side. The table predicts the following at a common distance of 160.

| Fitting | Light | Upper | Lower | In range with ordinary grape |
|---|---:|---:|---:|---:|
| Current hull or private Control | 8 × 9 | 14 × 12 | 13 × 24 | 21 of 35 |
| Private Range trial | 8 × 9 | 14 × 12 | 13 × 24 | 35 of 35 |
| Mass trial | 8 × 9 | 14 × 9 | 13 × 24 | 35 of 35 |

The numbers are **table eligibility at a common distance**. Empire may choose a different ammunition entry, use one ship-wide decision, wait for another battery or evaluate a different distance from each mount. The first live question is whether the centre row actually falls silent. Improved grape has other differences, including pellet count. Its observed effects would be a poor stand-in for a single-field range test.

## Reproducible controls

With a verified local Nordstjernan source pack and its receipt in `local/naval`, run `node research/broadside/ship.cjs` to build three standalone alternatives. The output stays in a content-specific subfolder of `local/broadside/`. Run the study again to verify the files and display their receipt. The builder preserves changed or unexpected files and stops on an inconsistent build. It never writes to the source hull or the game.

| Independent build | What changes |
|---|---|
| Svea_Sea_Control_TEST.pack | The Swedish captain and admiral use a private 12-pounder. Its five projectile links retain their original assignments except that ordinary grape uses a private copy with the original values. |
| Svea_Sea_Range_TEST.pack | The Control's private ordinary grape range rises from 150 to 170. The two complete archives must differ by a single byte. |
| Svea_Sea_Mass_TEST.pack | Compared with the original hull, only the upper gun type in each Swedish naval record changes to the existing 9-pounder. This replaces a complete gun type, so it changes more than range. |

Keep **one pack per session**. The current custom hull, every derivative and the Baltic comparison share the same two Swedish ship keys. The derivatives include the original local custom hull. No extra pack is needed. No launch, pack staging, or unattended driver is provided here. Keep these experiments out of campaigns.

First verify the untouched custom hull with a captain and an admiral, on an open map against a single stationary side-on target. Hold experience, technology, wind, heading, target and distance constant. Use the same broadside. Try ordinary grape before improved grape is available. If the order or ammunition is absent, record that instead of scoring a failure.

Compare the unmodified hull with Control. A missing ship, missing gun, changed model, unavailable order or unexpected loadout invalidates the pair. If they agree, repeat Control and Range separately just inside 150, around 160 and just beyond 170. Mark the first and second discharges by deck, whether the entire ship waits, which guns fire, and any turn or change of target. Check the opposite side in fresh runs. Preserve game-only captures and report uncertain distances.

The Mass trial asks a different question. Multiply the game labels by 0.45359237 to compare full round-shot broadsides with the source project's dated kilogram reference. The result says nothing about in-game damage. The lighter upper battery brings the sum closer while losing a distinct gun type. The historical fit and interpretation remain in the local naval project's design notes.

## Hull clearance

The optional geometry check reads exact floating-point carriage positions and the custom display triangles. A horizontal reference axis starts 0.60 units above each mount, extends 2.55 units and has a rounded envelope. Light, upper and lower radii are 0.14, 0.16 and 0.18. Positive heel lowers the selected side. Positive bearing points toward the bow. The grid samples both angles independently from −16° to +16° in steps of 2°. The diagram orders mounts by longitudinal position with a lane per deck.

For each sample the test clips the line against the prism above and below a triangle, then measures the distance to its three edges. It distinguishes centre line contact from the thicker envelope touching the hull. The checks include tangency, reversed winding, degenerate edges and 600 comparisons with a slower independent convex search. It cannot establish whether the game turns a gun this far, moves it back, blocks a shot or allows the barrel to clip through a fitting. No animated rig, crew, sea state or collision mesh is included.

## Reading uncertain results

The report keeps shot assignment separate from the gun rating. Patch 2 has five cross-calibre rifled links absent from the earlier patch. An unfamiliar link may be intentional. An ambiguous or missing same-calibre choice receives no range score. The tool does not pick a winner, edit shared ammunition records or infer unlock priority.

The control reader checks the installed core identity, table versions, weapon counts and finished pack contents. Local output contains game-specific observations. Keep it private. The optional `node research/broadside/check-browser.cjs` uses an existing Playwright and Chrome installation in offline mode. The geometry tests also run independently with `node research/broadside/check-math.cjs`.
