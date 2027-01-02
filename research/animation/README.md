# Infantry animation audit

Run `node research/animation/check.cjs` from the main project directory. Node.js 22 or later uses the same installed DarthMod core and database reader as `build.cjs`. The script opens game packs read-only. It writes `report.md` and `report.json` under the ignored `local/animation/line-audit/` directory.

The first optional argument is the Empire data directory. A second argument can select the directory containing a local `Uppland_Menu.pack`. Without it, the audit looks in linked Git worktrees and skips the wall comparison when the pack is absent. More than one matching worktree requires a selection.

## Findings for the checked build

- **March variety.** Each of the first three trained musket walk slots has five distinct references in stock Empire and two in DarthMod. The other trained walking slots and the first trained run retain five each. The action count does not establish how often the engine chooses alternatives.
- **Charge and contact.** Five charge references remain in the same order. The recorded charge blend changes from 0.50 to 0.25. All 89 numbered combat commands, six charge combat commands and two attack commands match after normalization. All three charge pairs have equal frame counts and sample rates within each pair. This cannot verify approach speed, alignment or synchronization in battle.
- **Firing.** The standing and kneeling shot clips have different embedded fire position Y values, 1.65 and 1.18. The shot clips have no fire time tag. A zero fire time tag also appears in preparation and reload clips. Establish actual shot timing from battle evidence. Blend values and clip lengths alone cannot predict reload speed.
- **Officer movement.** Three normalized definitions of `personality_officer` appear across the compared files. The core uses the dedicated officer movement fragment. UnitsPack includes both that fragment and the ordinary swordsman movement fragment in different definitions. Runtime selection is unknown. The officer's trained idle clips include captain gestures. Their largest hip Y range is 0.03315 in clip coordinates. The lower ankle estimate varies by at most 0.00842. A visible jump could also occur during a transition, formation correction or terrain adjustment.
- **Uppland.** Cards 692 and 696 share the captain animation table. The captain, musician and standard-bearer records all change. The musician slot switches from a sword guard to a drummer. During the custom front wall thrust the guard clip carries an impact time of 0.66 and the front line clip 0.36. These are data markers. Damage timing and whether these motions play together remain open.

## Test design

Start with Österbottens on flat ground. Keep the map, unit scale, terrain, drill and camera constant. Record these times within one uninterrupted game-window clip.

| Action | Frames to mark | Question |
|---|---|---|
| Turn, halt, then fire | Order, most files aligned, last straggler stops, first aim, first discharge | Does the delay precede the aim animation? |
| Charge on level ground | Order, acceleration, charge stance, contact, first paired attack | Is the awkward pause on approach or after contact? |
| Officer idle, turn and halt | Character and command slot, both boots, torso and terrain, start and end of movement | Is the movement in one idle loop or at a transition? |
| Uppland wall | Guard and adjacent soldier standing, wall activation, first thrust | Does the same character jump outside wall mode? |

For a controlled follow-up, change only the musician slot on a copy of card 692. Keep the captain and colours identical. The [private motion trials](TRANSITIONS.md) compare walk variety, charge and shot blends and the two kneeling reload references. The [cue study](CUES.md) checks which sound markers fit within those clips. These offline studies leave the game unchanged.

## Method and limits

The audit compares selected fragments from the animation archive, main and numbered patches against DarthMod core and UnitsPack. For matching virtual paths the model prefers later patches and then the core. It reports conflicting animation table definitions separately. Both DarthMod musket fragments must be byte-identical. Commands are compared case-insensitively after removing comments and normalizing whitespace and path separators.

The reader checks the human clip header, parent ordering, frame count, timing and transform bounds. For standing actions it composes joint translations and normalized rotations down both leg chains. It tracks the lower of two ankle heights. The last three transform fields, terrain, weapon effects, mesh deformation, bone scaling and engine blending are outside this approximation. The report records ranges and frame-to-frame maxima only. It exports no model, animation track or sound data.

The project’s Fall 01 experiment is independent. This audit leaves that pack untouched.
