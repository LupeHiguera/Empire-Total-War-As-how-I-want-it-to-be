# A line that reacts in time

[Try the short third rank](formation.html) · [Read the engine checks](FORMATION.md)

When cavalry closes, a few men dressing the line should not hold up every loaded musket. That is the design target. The tests separate the time spent moving, forming, aiming and making contact. A reduction in one interval can leave the others unchanged.

## What is ready

From the project root run `node research/responsiveness/build.cjs` on the matching DarthMod installation. The command creates 19 **alternative** single-player diagnostic packs and a manifest in `local/responsiveness/`. The optional first argument is a Steam data folder. `node research/responsiveness/check.cjs` rebuilds in a disposable directory, checks every field in each row, rejects a damaged pack and tests the timing calculations. Both commands leave Empire alone.

**Do not stack these packs.** They reuse the same virtual paths. No trial has established that Empire accepts the new entity name, which row wins at runtime or whether any distance affects the behavior in question. An exposed field name alone cannot establish its behavior. Zero may have a special meaning.

## Movement and melee

Run `node research/animation/check-transition.cjs` and `node research/responsiveness/compatibility.cjs` after building. The local conflict report compares paths and complete land row keys across the available trials. It includes only the isolated casualty pair if the separate casualty project is present. A change to the animation table and a change to firing eligibility can still replace the same regiment record. Keep the packs separate even if their filenames differ. A missing conflict does not prove compatibility.

Three hundred Österbottens infantry in Late on flat terrain start facing the same opponent. Keep formation depth, difficulty, speed, frame rate, angle, range, fatigue, officer complement and orders fixed. Start a fresh battle for each recording. Separate a short advance and halt into firing range from an explicit infantry bayonet charge. Keep the cavalry target test separate too.

| Trial | Only intervention | Comparison |
|---|---|---|
| Control | Give Österbottens a private copy of its existing medium infantry entity | Unmodified DarthMod |
| Begin | Distance to begin charge, 0 → 20 | Control |
| Stance | Distance to adopt charge stance, 25 → 15 | Control |
| Target | Distance to pick charge target, 5 → 10 | Control |
| Brake | Deceleration, 0.65 → 0.8 | Control |
| Training | Trained → well trained using the original entity | Unmodified DarthMod |
| Spacing | Space between files, 0.85 → 1.10 at the original rank spacing | Unmodified DarthMod |

The local Patch 2 record supplies the alternate movement values. The local DarthMod editor labels fields 8 through 11 in the battle entities schema. The common entity appears in 383 land records. The first five experiments point one regiment to a separate copy to keep the other units unchanged. The training and spacing comparisons each leave entity data alone. No pack changes weapon damage, reload, charge bonuses, melee skill, model or animation.

The Spacing comparison takes the file spacing from the Patch 5 Swedish line. Only four bytes in the Österbottens land row can differ from the core. Watch formation width, rank count, wheel time, firing lanes and the gap between cycles. Wider gaps can mean more ranks on the same frontage and a longer line at the same depth. See [the comparison protocol](FORMATION.md#the-spacing-pack).

Start with the control. If movement, appearance, startup or basic combat changes unexpectedly, stop the private-entity series. Test each variable independently before trying combinations. Look for feet sliding, sudden speed changes, men walking past contact, unintended retreat, broken squares, friendly obstruction, missed second volleys and frame-time spikes. Treat any of these as regressions even when the first shot comes sooner.

## Cross-nation firing comparison

Twelve separate alternatives set Can Skirmish on one line record each. The Swedish payload is compared to the prior Österbottens trial when its file is available. In the two recorded Swedish cavalry openings the player observed all three ranks participating. Exact shot synchronization and subsequent cycles remain open.

The candidates cover Sweden, Russia, Britain, France, Prussia, Austria, Spain, Poland–Lithuania, the Netherlands, the United States, the Ottoman Empire and the Maratha faction. The last two rely on military grouping records. The Ottoman candidate is Nizam-I Cedit Infantry. The Maratha candidate is Bargir Infantry with a matchlock and no direct rank-fire link. Compare that case separately. Group links and unit records do not guarantee eligibility in a particular period or lobby. The manifest lists the actual IDs and drill evidence.

Start with Late Österbottens against Bavarian Line Infantry for the known infantry control. Observe the first two cycles, kneeling and any retreat with the flag off and on. Repeat against Russian Regiment of Horse at the halt and charging in separate battles. Confirm the firing unit stays in line, identify the unit from the tooltip and score each rank from the side. Repeat with the AI controlling the firing unit. Only widen the comparison after checking for accidental retreat and interference with normal infantry drill. Automatic retreat should be a player choice.

## Measuring a recording

Use clips recorded at normal speed with a constant frame rate and no cuts, pause or speed changes. Label order acceptance, main line settled (use 90% of surviving files consistently), final arrival, first aim, first visible discharge, start of charge, first physical contact, first visible strike, visible break and first flight. Use a continuous view of the same unit. Omit observations you cannot see. Record occlusion and casualties separately. Camera distance and playback speed must be comparable.

Pass a local JSON file to `node research/responsiveness/timing.cjs local/response-clips.json`. This synthetic example shows the format.

```json
{
  "Control, halt, take 1": [
    {"fps":60,"order":0,"mainLine":90,"lastMan":180,"aim":110,"fire":150}
  ],
  "Control, charge, take 1": [
    {"fps":60,"order":0,"charge":140,"contact":250,"strike":280}
  ]
}
```

Group comparable takes together. The command reports sample counts and median seconds. Positive shotLead means fire preceded the last arrival. A negative readyToAim means aiming began while the line was forming. Missing data stays unknown. The tool scores annotated frames, with no automatic identification of people or shots. A visible pause can suggest where to investigate without proving that the engine imposes a formation gate.
