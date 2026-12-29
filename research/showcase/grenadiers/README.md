# The 1775 Uppland grenadier

[Compare both uniforms](../../../local/showcase/grenadiers/index.html) · [Comparison plate](../../../local/showcase/grenadiers/comparison.png) · [Grenade throw in 3D](../../../local/showcase/grenadier-motion/index.html)

**The current grenadier has a plausible general silhouette. Its regimental details remain provisional.** The four wings in `Svea_1775` use the installed Swedish grenadier outfit on Empire’s European grenadier geometry, with original head pieces and protected skin. Each wing has 48 men. The tactical arithmetic and the dress evidence answer separate questions. `Svea_1712` fields musketeers and pikes. That design makes no claim about the absence of grenadiers from the historical army.

## What can we defend?

| Detail | Evidence | How the fitting treats it |
| --- | --- | --- |
| Blue coat, yellow at the breast | [Högman, Swedish Army uniforms, m/1765](https://www.hhogman.se/uniformer_armen_17.htm) names Uppland among regiments with yellow breast facings sewn onto the coat. The same account describes medium blue for the regiment’s coat family. | The two views share the installed dark blue ground. A shows separate gold tabs. B adds continuous yellow facings. Shade, seam, dimensions and button spacing remain design choices. |
| The regiment and year | [Jacob Gillberg’s Uppland plate](https://commons.wikimedia.org/wiki/File:Upplands_regemente_1765.jpg) depicts privates in the m/1765 uniform. [The archive’s soldier with firearm](https://commons.wikimedia.org/wiki/File:Uplands_Regemente._Soldat_med_gev%C3%A4r.jpg) also lacks a grenadier designation. | This supports a regimental starting point. An ordinary soldier’s hat cannot resolve the grenadier’s cap. The [next uniform model, m/1779](https://www.hhogman.se/uniforms-army-sweden-1700s.htm), postdates this battle. |
| Tall cap with front plate | [The history of Närke and Värmland](https://sv.wikisource.org/wiki/V%C3%A4rmlands_regementes_historia/del_1/1719%E2%80%941812) records a 1775 issue of tall pointed grenadier caps with a front plate. The equipment belonged to that regiment. The [Södermanland example at Armémuseum](https://commons.wikimedia.org/wiki/File:Grenadj%C3%A4rm%C3%B6ssa_f%C3%B6r_menig_vid_S%C3%B6dermanlands_regemente.jpg) carries its own heraldry. | These are comparisons. Both fittings retain the same installed cap. The badge, material, rear construction, exact profile and issue to Uppland in 1775 are unresolved. |
| Cuffs, shoulder ornaments, leather and hose | The [general clothing account](https://www.hhogman.se/uniforms-army-sweden-1700s.htm) distinguishes the enlisted stocking and knee strap from officers’ gaiters. | The retained knee straps are plausible. No specific Uppland grenadier issue has been established for these colours, decorations or belts. The studio omits some equipment. |
| Officer or drummer paintings | The [order-mark credits](../markers/CREDITS.md) identify the source pictures and adaptations. | The flame identifies the weapon role. The wing portraits show a musketeer or drummer from a different date. |

The next historical evidence worth seeking is an Uppland clothing return, cap plate, muster inspection or dated grenadier illustration for 1765–78. A regulation alone cannot establish when a regiment received a new issue. Keep any reconstruction visibly labelled.

## Inspect the difference

Choose **Stitching** and **Slider**, then move the divider across the chest. Switch to **Coat 2** to see the alternate pockets and shoulder. In the [motion study](../grenadier-motion/README.md), change the coat while paused. The original and patch animations have different timing and visibility data. The preview cannot tell which one the game selects.

Only **A** ships in the temporary test kit. **B** is a local visual proposal. The study never installs a texture or writes a pack. The script traces the two mirrored chest patterns on the grenadier’s own UV layout. The old button positions remain. Colour and gloss change together so the original tabs do not shine through the wool. Independent checks trace the reserved pieces at all four model distances and verify alpha and the small texture levels. The additional B changes pass the broader sampling checks too. That finding applies only to the differences between A and B. See the [full outfit audit](../identity/README.md) for the limits on comparing A with the stock game.

## Build and check

Run the [complete local review](../README.md#build-offline) or use these commands after producing a verified showcase. The browser check needs the linked motion page.

```powershell
node research/showcase/grenadiers/check.cjs
node research/showcase/grenadiers/build.cjs
node research/showcase/grenadier-motion/build.cjs
node research/showcase/grenadier-motion/check.cjs
node research/showcase/grenadier-motion/check-view.cjs
node research/showcase/grenadiers/check-view.cjs
```

The graphics, game-derived surfaces and browser reports stay under `local/`. Only code and guides belong in the review branch.
