# Upplands regemente

Open the [local exhibition](../../local/showcase/index.html) once built. Select **Corporal** and drag to inspect the braid, switch to **Full kit** for the pike, and try **1775** to see how much narrower the two grenadier wings become. The interactive [company roll](tactics.html?view=roll) and [firing drill](drill/index.html) can run from the source checkout alone.

## Which parts are playable?

The lead's attended custom land battle uses one temporary pack and two independent presets. Each puts two Swedish battalions opposite two Russian line regiments of 450 and two Regiments of Horse of 120. The map is a dry Grassy Flatlands battlefield. Costs pass the local 10,000 budget check. The setup assumes the tested unit scale.

| Load in Single Player → Play Battle → Land | Period | I and II, each from the soldier’s left | Intended depth |
|---|---|---|---|
| `Svea_1712` | Early | 200 muskets, 200 pikes, 200 muskets | Four ranks, 50 files per block |
| `Svea_1775` | Late | 48 grenadiers, 504 muskets, 48 grenadiers | Three ranks, 16, 168 and 16 files |

Each block takes orders and loses morale separately. The preset stores the roster in order. Exact placement still needs a player check. See the [formation audit](formations/README.md). Use the badges if names appear blank. Each era has six distinct [order badges](markers/README.md), twelve overall. Read I or II for the battalion, L, C or R for the location and the weapon symbol for the role. The Late flame badges identify grenadiers even where the portrait shows a musketeer or a drummer.

The **original** Early build reached deployment with six 200-man cards. The **revised** build has passed file and recovery checks. Neither the corrected heads in motion nor the Late centre of 504 has been observed in a live battle. The early result does not establish timing, AI decisions or coordinated firing.

### Visual and audio scope

- Both pike centres use the same private blue line outfit as the musketeers, with the original pike controller, pike equipment and ability links. The grenadiers have a distinct installed Swedish outfit. Compare [the 1775 grenadier and a study of Uppland’s 1770 collar and facings](grenadiers/README.md). Version A is in the pack. Version B is available in the [side-by-side views](../../local/showcase/grenadiers/index.html), [48-man wing](../../local/showcase/wing/index.html) and [3D grenade viewer](../../local/showcase/grenadier-motion/index.html). Its precise cut and the cap insignia remain unverified. The original line, grenadier and command meshes supply all heads.
- [Compare all four fittings](../../local/coordination/orders/index.html#plate) after the local checks. The straight coat reaches about 72% of the way from hip to knee at the front. The turned skirt shows a shorter yellow surface, with the back still low. [The grenadier’s orders](orders/README.md) also checks why the wings can sound different from the line and whether their named throw flag is set. The live exhibition stays on A.
- Each battalion has a captain at centre, two lieutenants, three ensigns, a fifer on the left and two drummers. These are six compressed command parties per regiment. They use the normal officer, musician and standard bearer slots. No officer was placed in the second slot to stand in for the drummer.
- A pale cord marks tricorn 01 among five hats at the first three detail levels. The final level retains a single plain native hat. The engine’s selection rate is unknown. There is no counted corporal role, new chain of command or officer-casualty model in this build.
- Every original line head submesh is byte-checked at all four detail levels. The independent [surface audit](check-faces.cjs) maps triangles, bilinear sampling and wrapped blocks on all seven outfits. Face and hand blocks must match the original diffuse, normal and gloss maps at every stored level. The [command fittings](livery/README.md) add a captain’s belt and gorget, an ensign’s red shoulder belt and two musician colour treatments. The [identity audit](identity/README.md) also checks sampling after half-precision rounding. The [optional PSD exercise](paint/README.md) is separate and starts blank.
- The 116 weapon effects include 25 musket paths. The 25 Swedish takes serve 47 voice paths. The louder replies from the [sound comparison](../uppland/README.md) are retained. Seven selection and movement events also affect other nations that use them. Auditioning the files in a browser omits the game’s mix and distance attenuation.
- [Bayonet 01](../melee/README.md) supplies a two-second performance in a single existing high attack slot. The original controllers, triggers and surrounding moves remain. Both the musket and pitchfork fragments can refer to that path. Either side could use it during the session. Engine selection and blending remain open.
- Casualty animations, the paired combat study, the threat-aware firing drill, the skirmishing experiment and naval work are separate. The gallery links them for review. No order issued in a browser controls Empire.

## How the historical numbers were chosen

[The Swedish General Staff table for 1708](https://digital.ub.umu.se/relation/1161165) lists Uppland as two battalions, 1,200. The dates on these presets identify tactical examples. Neither claims to be an actual return of men present on a particular day.

[The company structure](https://www.hhogman.se/stridsformeringar.htm) gives eight companies of 150, each with six groups of 24 soldiers and a corporal. Thus 48 corporal posts fit **inside** the 1,200. Company officers, junior leaders and musicians are additional historical posts. In this prototype each order card uses Empire's command slots. The card headcounts alone cannot establish the exact number of command figures.

[Peter Jonsson’s study, page 11](https://kkrva.se/hot/2023:3/jonsson-peter-arvet-efter-karolinerna.pdf#page=11) describes the early four-rank arrangement and alternatives. We used the central pike division so pikes can keep their actual melee equipment. The [later firing arrangement](https://kkrva.se/hot/2023:3/jonsson-peter-arvet-efter-karolinerna.pdf#page=13) and the [grenadier calculation in the notes](https://kkrva.se/hot/2023:3/jonsson-peter-arvet-efter-karolinerna.pdf#page=35) inform the Late cards. Two 16-file, three-rank wings leave 504 men from 600. Kneeling and ordered firing in that historical description are not guaranteed by setting a depth field.

The source collection contains six menu paintings adapted from Armémuseum material by Einar von Strokirch and Alf Lannerbäck. Five appear in these rosters. The lieutenant portrait is unused. The [two pikemen](https://digitaltmuseum.se/0210116717012) are adapted under [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/), masked, resized and placed against paper. One figure was also flipped and recoloured. The local package and gallery link the complete inherited museum credits. Keep both `Uppland_Plates-CREDITS.md` and [`Order-Marks-CREDITS.md`](markers/CREDITS.md) with the artwork. The source credit calls these optional cards because the badges belong to the optional add-on. Both showcase rosters include them.

## Build offline

Use the primary Windows checkout and the matching private inputs for the [sound project](../uppland/README.md). The linked model checkout supplies the Swedish Companies command pack, the Plates material and credits. Empire, DarthMod and a supported saved Grassy Flatlands preset are required locally. The builder reads the preset header and replaces the roster. Keep build products, exported images, sound files, receipts and local paths out of source control.

Run from the project root with Node.js 22 or later. The first four commands use the installed inputs and do not require a browser.

```powershell
node research/showcase/check.cjs
node research/showcase/check-faces.cjs
node research/showcase/formations/check.cjs
node research/showcase/paint/check.cjs
```

For the full gallery, install or expose `@napi-rs/canvas` and Playwright to Node. Local Chrome or a compatible Playwright Chromium with WebGL 2 is required for the hidden viewer checks. Set `CHROME_PATH` for a nonstandard browser location. Run the following command from the root. It builds the private sources sequentially, preserves edited PSDs, verifies the reconstructed rosters and checks the local viewers. It never starts Empire or installs a pack.

```powershell
node research/showcase/review.cjs
```

Then open [Upplands regemente](../../local/showcase/index.html). To check an existing gallery without rerendering or starting a browser, run `node research/showcase/verify-exhibition.cjs`. For a deeper check, `node research/showcase/check-exhibition.cjs` traces the assembled kit and rejects stale, mismatched or changed examples in memory. The gallery links to other teams’ sound, casualty, morale and fleet pages when those local outputs exist.

For focused work see the [artist kit](paint/README.md), [officers in motion](motion/README.md), [grenadier fitting](grenadiers/README.md), [grenade clips](grenadier-motion/README.md), [48-man wing](wing/README.md), [two-person study](../melee/pair/README.md) and [fitted attack](../melee/fitted/README.md).

The studio renders front, three-quarter, back and portrait views. The turntable uses 24 genuine projections per posed figure. Still poses use fitted game equipment for muskets, pikes and musicians. The musket, drum and flute receive small fit adjustments only for display. The flag and swords are study props. The moving attack retains the weapon mount in the animation. All images in the exhibition are previews, with illustrative lighting. Opening a local page cannot stage files, change game settings or start a battle.

## One attended test

Only the lead runs a live session, with the display profile free, a pending models request and the user ready for an attended run. The following command **launches Empire**.

```powershell
node coordination/empire.cjs start models showcase
```

Start with 1712. Pause at deployment. Find each officer’s feet, check for the restored faces on a pike centre and a wing, inspect the underside of the sleeve and watch the hat edge while zooming out. Compare the two musicians, give individual move orders and then close to bayonet range. Repeat with 1775 to check the 504-man centre and the 48-man wings. The appearance of any single attack depends on the game.

Do not mix in unrelated test packs or save over the temporary setups. Exit normally. The shared display wrapper checks the manifest, file identities and original profile during cleanup. After an interruption use [display recovery](../../coordination/README.md#when-a-session-is-interrupted). A changed file should be inspected before removal.
