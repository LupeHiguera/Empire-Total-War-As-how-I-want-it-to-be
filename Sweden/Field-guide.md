# Sweden in the Great Northern War

## The battle we want to play

A Swedish battalion is advancing under fire. Its first decision is whether to stop and return fire or press forward with loaded muskets. A neighboring battalion has fallen behind. Pressing on exposes a flank. Waiting gives the opposing artillery another shot. A steady regiment with support should be able to take the risk. Even the best regiment should be punishable if its timing is poor.

The five [test packs](../README.md) explore parts of this design separately. The following historical interpretation and longer campaign plan go beyond what those packs implement.

## What would a Swedish attack look like?

Einar Lyth’s [study of the fighting at Lesnaya in 1708](https://history.org.ua/LiberUA/978-966-8591-31-0/978-966-8591-31-0.pdf#page=189) draws on accounts from officers of Björneborg’s regiment. In the assault he describes, musketeers operated on either side of a central body of pikemen. The rear ranks delivered one discharge, the front ranks saved theirs until even closer, and the battalion closed. Each musketeer fired once in that sequence. The Russians could break an attack with concentrated fire. This is evidence for one practice in this campaign, not a rule for every regiment or date.

That distinction matters for the cavalry problem. A deliberate attack with two discharges and a stationary defense against horse are different situations. The Swedish sources do not justify forcing all men to fire at once under every condition.

### Playable drill with existing commands

1. Bring two line units, a pike unit and cavalry. Arrange the pikes centrally with muskets on the wings. Empire treats these as separate bodies, so keep gaps small and give them a clear path. This approximates a mixed battalion at a larger scale.
2. Switch off fire at will on approach. Keep a fresh supporting unit a little behind the exposed flank. Close on an isolated part of the opposing line.
3. Halt briefly and release a close volley. Give the melee order promptly. Try staggering the two wings on a second run. This imitates the rhythm with separate units. It cannot order rear ranks to fire first.
4. Compare against holding at range to reload. Record losses before contact, whether the line remained aligned, and whether the enemy broke. Repeat against unshaken defenders and artillery. The attack should sometimes fail badly.

**Svea_GaPa** trades two reload skill points for two charge points on one existing line variant. The numerical trade is a hypothesis. It does not script the AI, impose a range threshold or change motion sequences.

## Regimental clothing and officers

Use a dated issue of clothing for each troop type. Two regiments can share a coat color and still be distinct. Lars-Eric Höglund’s [uniform survey, under the three regimental headings](https://cuttersguide.com/pdf/Military-and-Uniforms/uploads/april2025/pdf/Lars-Eric_Hoglund_-_Uniforms_of_The_Swedish_Army_in_the_Great_Northern_War.pdf) provides these targets for future art. The prototypes reference existing models, whose colors have yet to be checked in battle.

| Unit and evidence date | Private | Command group and limits |
|---|---|---|
| **Dalregementet**, 1700 | Blue coat with yellow cuffs, brass buttons, yellow stockings and a blue cloth cap called a karpus. | Musicians had yellow braid and blue stockings. The recorded NCO wears blue cuffs and a silver-trimmed hat. Keep the NCO distinct from a commissioned captain. |
| **Västmanland**, 1700 | Yellow facings over blue, blue stockings and brass buttons. These stockings help distinguish it from Dalarna. | A silver-trimmed blue karpus and pewter buttons distinguish the NCO. Record the black cap reported in 1706 as a later variant. |
| **Västerbotten**, 1694 issue | White cuffs, pale lower garments, white stockings and pewter buttons contrast with blue cloth. | Blue and white trim for musicians. The 1694 issue is an early reference. A precise 1708 field appearance still needs evidence. |

For a captain, start with a rank-appropriate metal gorget at the throat. A [Swedish study reproducing period officer regulations](https://www.svenskalifcomp.se/artiklar/den-karolinska-officersuniformen-1700-1721/) describes different finishes and devices by rank. Verify the date, rank and field dress before putting elaborate parade trim on everyone. Reissue and losses can justify later variations. Equipment wear should follow a documented setting.

**Implementation.** All three original unit rows use the same officer and musician keys. Svea_Regiments gives each role a separate database identity and routes it to the corresponding regiment’s installed model. Standard-bearer links were already specific and are preserved. This can match the command group’s coats to their soldiers, but belt, drum or sword clipping is possible. The next art pass needs original officer and musician materials with checked model mapping, headwear, trim and distant views. Check walking, firing, wheeling, melee and routing before expanding to more units.

## Research and professional training

The Swedish [allotment system](https://hhogman.se/allotment-system-briefly.htm) tied recruitment to local support. [Allotted and enlisted regiments](https://www.hhogman.se/allotted_vs_enlisted.htm) coexisted. This supports a useful campaign distinction between replacing provincial battalions, funding permanent troops and preserving veterans. The game’s building bonuses are an abstraction of that system.

| Campaign choice | Installed evidence | Direction |
|---|---|---|
| Provincial musters | The three named units have a Drill School row at 0 experience and a one-unit cap each. | **Svea_Drill** keeps their identities scarce and adds better-trained recruitment at advanced buildings. Test whether the cards survive building upgrades. |
| Coordinated advance | Square Formation costs 31 research points. Cadenced Marching costs 114 and has an explicit Square Formation prerequisite. | **Svea_Cadence** attaches the Värmland variant to this research. This is a gameplay abstraction. The historical regiment did not wait for an invention to march. |
| Sustained fire | Fire by Rank costs 148 points. Its effect maps to an enabled drill. | Make sustained fire a useful alternative to closing. Compare the same unit before and after research. |
| Light troops and platoons | Light Infantry Doctrine costs 287. Platoon Firing costs 323 and lists it as a prerequisite. DarthMod’s platoon research lists training and management effects. Both platoon ability mappings say `disable`. | Verify actual behavior before changing anything globally. A later branch could exchange assault specialization for improved sustained fire on selected units. |
| Experienced cadres | DarthMod’s land kill thresholds begin at 70, 300 and 600. The base experience table contains separate reload, morale, melee and accuracy bonuses. | Record how fast a surviving unit reaches each chevron. Prefer adjusting the first steps only if progress is too slow. A global threshold edit also affects opponents. |

The research prototype adds a single recruitment condition within the existing tree. A new illustrated branch, faction-specific interface text, automatic uniform changes and retraining existing units require further work. For the full extracted research list, see `../Research.md`.

## Generalship, opponents and the Baltic

**Command and AI.** The installed morale table contains effects for secure flanks, exposed flanks and a general’s recent death. Start by testing an identical fight with and without a reserve and with the commander near or far. Track time to rout and successful rallies. Compare Swedish and Russian AI in at least five matched battles per side, counting unsupported charges, idle battalions, useful cavalry attacks and reserves committed after the first engagement. Battle personality records used for officers describe models, roles and equipment. They do not supply a new tactical planner. Campaign AI and battle decisions need separate evaluations.

**Sieges.** Record whether defenders man the walls, whether attackers reach breaches and how long units remain stuck at gates. Compare an immediate storm with bombardment followed by an assault. Wall-fire range, artillery effects and morale are candidates for tuning. A navigation failure needs a pathfinding or map investigation before any damage changes.

**A second Swedish era.** The [history of Sveaborg, now Suomenlinna](https://suomenlinna.fi/en/explore/history/) places the decision for the maritime fortress and naval base in 1747. That makes a good later campaign goal. Let coastal fortifications and a local fleet reinforce one another. Compare lighter vessels in confined waters with line ships in open water. Tune damage to rigging, crew losses, gun availability and surrender separately. The existing naval morale data already distinguishes several of these pressures. A new fortress map or linked naval and land battle remains a separate project.

**Success criterion.** Sweden should have a recognizable way to fight and a reason to change it as the campaign develops. Preserve meaningful counters, distinguish battlefield experience from initial training, and keep visual changes independently removable.
