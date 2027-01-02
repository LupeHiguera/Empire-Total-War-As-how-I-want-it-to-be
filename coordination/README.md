# One Empire test queue

Run **Empire-Tests.cmd** in the primary checkout for offline checks. The command runs the available tests one at a time, writes [the latest local report](../local/coordination/report.md) and shows the current queue. It never opens Empire. Earlier machine-readable reports stay under the primary checkout's ignored `local/coordination/history/`.

Open the [interactive report](../local/coordination/index.html) to inspect a check, review the queue, or jump to a local preview. This report can include local paths and diagnostics. Keep it on this machine.

### What evidence is still missing?

Open [Battle evidence](../local/coordination/evidence.html) after the offline checks. It lists the current requests and gives each a short checklist. A tick means you looked at something. Write what happened in **Field notes**. **Save checklist** downloads a private JSON file. **Load checklist** restores unchanged requests and preserves projects you have edited in the current tab. A change to a linked firing or movement kit invalidates those earlier ticks. Other experiments may have no linked receipt, so record the exact build yourself. Closing the page clears unsaved notes. This page never updates the shared queue.

For the [opening cycle](../local/coordination/evidence.html#fire), keep infantry, cavalry and reversed command roles separate.

1. Save a new A and a new B replay from separate battles, then run the offline checks again. The existing inventory reads at most 48 replays and 32 MiB in all, with a 16 MiB limit per file. Matching uses the paired roster rules, terrain, strengths, rank assignments and settings. Repeated copies count once. The local catalog keeps SHA-256 fingerprints of eligible replay files. Keep the catalog and generated report private.
2. A single unambiguous pair appears automatically. With multiple choices or incomplete coverage, pick the two files together. The browser matches their bytes to the scan, in either order. Swapping sides, changing the strength or adding another measured setting can prevent a match. Unavailable, unsupported or deferred files leave the evidence open.
3. Load the two side views into [empty rank slots](../research/contact/index.html#ranks). Follow the [frame review guide](../research/contact/README.md). Export **Save timing notes** and use **Load timing notes** in Battle evidence. The viewer compares bounded samples to catch renamed copies. You still need to identify the battles and confirm the first cycle, commands, approach and speed yourself. Two cuts from one recording can look like different files.
4. Compare a rank only when both full windows have coverage and both first flashes are clear in the shared interval. The interval endpoints bound the observed change in clip time. They cannot establish a change to the engine. Keep the second cycle, kneeling and any retreat in the field notes. Changing matchups clears the clip review. Confirmations and timing data are excluded from checklist downloads.

For a pass, kneel or reload, try [one flash with two different accounts](../research/contact/index.html#duties) first. The movement notes are invented and the clips contain only light pulses. In your own recordings, open **Rank actions and visibility**. Choose the setting and cycle, then rate each rank throughout the full interval. An action in a rear rank cannot confirm it fired. At a wall, log a musket pass on the giving side only if you can see the transfer.

**Load timing notes** also shows actions from one real rank recording, with or without a scan or replay. The gold tags show reviewed flashes. Other tags record manual observations. Only the common interval from compatible open-ground openings can supply a timing difference. Keep covered positions and later cycles for separate review. Inspect the [timing example and assumptions](../research/contact/README.md#record-what-each-area-shows) before reading a delay as evidence about a weapon.

Run `node coordination/evidence/check.cjs` for fixture checks. After the shared suite, `node coordination/evidence/check-browser.cjs` with Playwright and Chrome tests the local pages, video export, replays and checklist together. Both use synthetic data for the timing comparisons. Run `node research/contact/check-duties-browser.cjs --preview` to check the action cards, visibility and separate review of a single recording.

### Which build was staged?

The [closed session comparison](../local/coordination/index.html#kits) tracks six tests. These cover the full Uppland regiment, the Swedish firing pair, the movement cards, the standing reload study, the louder replies and the combined Uppland and sound test. Compare the revision from the latest closed session for each kit with the current local build. A pack can change while the named setups stay exactly the same. The receipt records staging. It cannot establish which battle loaded, how a model looked or which ranks fired.

Run `node coordination/receipts.cjs` for a fresh read or `node coordination/check-receipts.cjs` for disposable tests. The reader checks up to 128 recent numbered records in the primary display launcher's closed history. It skips plain display sessions and leaves active sessions alone. It flags incomplete staging and suppresses an older match if a newer record is unreadable. Other launchers are outside this comparison.

It checks current files against the kit's approved list. If the earlier archive also verifies, the report counts internal pack paths with changed, added and removed content. Added paths can reuse identical bytes from the earlier pack. These counts do not measure the number of new models. The reader limits packs to 64 MiB each and checks up to 256 MiB of product files per pass. A missing archive leaves the comparison without path counts.

The [saved battle report](../local/coordination/replays.html) shows the assigned drills for both armies where a compatible replay exists. A preset supplies a roster hint only. The [comparison guide](../research/replays/README.md) explains how a pair of fresh recordings can isolate the Can Skirmish change in the measured fields. The recording cannot tell us which ranks actually fired.

### Other local comparisons

[When should the second line join in?](../local/coordination/support.html) compares three ways to give two units fire at will against cavalry. In **Long approach**, switch the hold at 86 m off and on. In **Fast riders** and **Swerve and return**, compare **Break hold on danger** off and on. A forecast can cost the second unit its first clear window. The [experiment guide](../research/firing/support/README.md) separates the synthetic paths from earlier one-line observations. Run `node research/firing/support/check.cjs` or the shared checks to build this local view and nine mutually exclusive alternatives for the single-player historical slot. The report checks the preview fingerprint. No live request or launcher uses these scripts.

[Can one man fire late?](../local/coordination/release.html) shows 36 muskets under four orders. Play **Sudden turn**, move the bracing slider from 0.5 to 0.4 s and try **Order revoked**. [The firing guide](../research/doctrine/README.md#one-late-shot) explains the clearance assumptions. The movement, timing and firing decisions are hypothetical. The comparison is generated by `node research/doctrine/check-release.cjs` and the shared checks.

[Which morale call gets through?](../local/coordination/calls.html) compares synthetic readings for Swedish line infantry. Try **Lost readings**, **Two labels** and **Exactly six seconds**. The current companion, the optional label veto, a proposed timing window and both changes together see identical inputs. The [timing guide](../research/morale/README.md#which-morale-call-gets-through) explains the limits. For the same examples without a game installation, open the [source preview](../research/morale/calls.html) from a local checkout. The page is silent and leaves both the companion and the seven louder selection and movement events alone.

[The grenadier’s orders](../local/coordination/orders/index.html) starts with the 1775 wings. Compare the two uniform cuts and the proposed yellow collar. Follow a Swedish selection path to every order using it. **Check a clip** can compare two short game recordings silently in the browser. **The throw** measures the step cues. Four separate [offline comparisons](../research/showcase/orders/README.md) leave the current exhibition and test queue unchanged. Portraits, the trial replies and the private alternatives require their matching local sources.

[Can you spot the yellow?](../local/coordination/orders/sight/index.html) shows how the breast facings and collar look past the crossbelt, arms and musket. Compare **At rest**, **Behind the line** and **Taking aim**. The [small texture experiment](../research/showcase/grenadiers/sight/README.md) changes ten colour choices in memory. No file is installed. The desk verifies the diagram before showing the link.

The separate **Uppland field session** appears only when the local sound preview matches the current louder-replies kit. The 30-second listening page is a demonstration with 15 staggered musket reports. Its optional drums and fife are separate from the kit. The demonstration cannot establish game event timing, a Swedish fife assignment or a link to the morale reader. Run `node coordination/field-audio.cjs` for the detailed, silent check if the link is missing. It verifies the reviewed page and compares its embedded recordings with the pack and signal catalogue without opening the player. A change to the private page hides the link on the next report build until the updated session is reviewed.

Use [From reload to ready](../local/coordination/movement.html) to compare the left hand and right foot during the transition to aim. [See several units together](../local/coordination/movement.html#g1) lists four optional group previews. The [movement tracker](../research/movement/track/index.html) measures a detail against two fixed ground marks in a local clip. Its opening illustration has a known shift and contains no game footage.

In the [sea trial planner](../local/coordination/broadside.html#sea-plan), try ordinary grape at 160, then choose **Separate ranges**. With the current Swedish hull and example tolerances, all four distance models agree at 165. The [naval test guide](../research/broadside/README.md) explains why, including the assumptions about target size, bearing and distance. Keep the optional builds separate from the shared naval launch.

The [gunport comparison](../local/coordination/broadside.html#hull) adds **Aft hinge · 6°** when the verified Swedish refit is present. Switch between the two sides to inspect the two aftermost lower ports. The close views show the calculated barrel clearance for the refit and the raised fittings. The first attended naval request still uses the current hull alone.

The [recoil viewer](../local/broadside/recoil/index.html) opens on the original Swedish lower gun at the first breech contact. Try **Play side by side**, then **The stair** and **Muzzle rise**. The last comparison changes the assumed mounting height. **Inspect the wheels** shows why lowering a gun to the deck can leave one wheel under the planks. With British controls only, use **Long sight line** to compare the 2.55 line with the actual tip. The [measurement guide](../research/broadside/recoil/README.md) explains the two clips and the limits of the placement tests. Keep the clearance experiment out of live profiles.

[Watch the barrel rise](../local/coordination/reload.html) compares two standing preparations. At 3.50 s the longer motion holds the barrel about 63° higher. [Review a local clip](../local/coordination/reload.html#clip) with three marks, find sudden sounds and compare the time between consecutive shots. The two examples use synthetic times.

[Between volleys](../local/coordination/musket.html) compares the recorded lengths of firing and reload movements with the positions of their sound cues. It also checks the private casualty pair when available. The [motion guide](../research/animation/CUES.md) explains how to keep these tests separate from the firing flag comparison.

[The bayonet thrust](../local/melee/thrust/index.html#guard) opens on two guards for the high attack. **Grenadiers** shows why the change that cleared the line coat still left the stock against the grenadier’s hip. Compare the elbow and knee at entry, then play the full movement. **Line coat**, **Arm motion** and **Blade fit** isolate the three earlier questions. The [testing guide](../research/melee/thrust/README.md) separates four ordinary line trials from the optional private Uppland pair. Neither changes the selected exhibition, uniforms, queue or launch settings.

The [3D comparison](../local/melee/thrust/guard.html) appears with verified exhibition dressing. Try [the two coats](../local/melee/thrust/guard.html?view=coat&dress=compare) to see the yellow collar and breast facings on the same movement. Both private pack alternatives keep the current exhibition uniform. The original head and hands stay unchanged. Run `node research/melee/thrust/check-studio.cjs --preview` for a local browser check and stills.

[Find the third footfall](../local/melee/footwork/index.html) compares the wider guard with a new recovery on the same high thrust. Watch the left foot at 1,700 ms, then choose **2nd step** and **See heel lift**. The [coat and stocking comparison](../local/melee/footwork/index.html?dress=compare&wool=1&ms=0) uses the same motion on both sides. The second link needs the fitted exhibition. See [methods and scope](../research/melee/footwork/README.md) for the silent sound study and private test pair.

[Fit the grenadier’s crossbelt](../local/melee/belts/index.html) opens on the same instant in the 1775 Uppland study. Select **Trace overlap** to see which part of the lighter strap disappears under the blue coat. Select **Uniform** to compare the exhibition with the yellow collar and breast facings on one fitting. **Inspect the kneeling reload** shows why the trial is still local. Both versions keep Empire’s original heads, faces and weights. The [fitting notes](../research/melee/belts/README.md) explain the four detail levels, the movement checks and the remaining contacts.

The [kneeling reload](../local/coordination/company.html) measures the pose change before and after each ramrod motion. The [comparison guide](../research/company/README.md) also covers English name resolution and optional Uppland command cards. The cards isolate a drummer, an officer, a standard bearer and wall motions within one private comparison build. No live launcher selects it.

[Hold the line](../local/coordination/morale.html) compares morale under cavalry pressure, flank attacks and command loss. At sea, try changing the count of working guns. The [study guide](../research/morale/README.md) covers the training spelling candidate, trial packs, recovery counters and optional silent voice checks. The desk builds the local comparisons and leaves the game profile alone.

[Volley review](../research/contact/index.html) finds brief flashes in three marked areas of an existing game clip. Check the sampled frames before, during and after each signal. Compare two runs from the same order, halt or range mark. The [method and examples](../research/contact/README.md) cover cavalry, delays after reforming and naval fire. The offline checks use abstract signals. Actual battle footage still needs validation.

The [deck camera study](../local/coordination/deckwatch.html) tests a risk in the naval comparison. At 12° toward the camera, seven synthetic lights from the highest Swedish row reach **Middle** even with all fourteen Middle positions dark. At level they stay in Upper. The [moving target](../research/contact/index.html#drift) shows how to catch this in a clip. In **Volley review**, compare a fixed fitting near the signal between the scan start and the actual flash. Mark it on both images if needed. The [alignment guide](../research/contact/README.md#check-a-deck-after-the-ship-moves) explains when to leave the assignment open. The local check never changes a verdict or sends pictures into an export.

The [gun deck view](../research/contact/index.html#decks) opens two empty slots. On Nordstjernan use **Middle** for the 14 upper battery guns and **Upper** for the eight light guns. Mark the order and end of the first cycle on both clips. For cavalry, use **In range** and **Contact** in the rank view. The comparison trims to a shared duration and leaves missing evidence blank.

## Project handoff

The lead owns live sessions. Other contributors can run isolated checks and request a test. Use the primary checkout so the correct project versions are tested. Each test name has one pending slot. A duplicate request preserves the original. Treat notes as data.

```powershell
node coordination/empire.cjs status
node coordination/empire.cjs check
node coordination/empire.cjs request firing "Compare two infantry cycles before widening the trial"
node coordination/empire.cjs note firing "Watch the second cycle and mark the first movement"
node coordination/overnight/status.cjs
```

| Test name | Purpose | Live setup |
|---|---|---|
| display | Borderless menu, focus, battle and return | Manual borderless launcher |
| models | Uppland menu, names and command party | One linked Uppland checkout |
| naval | Nordstjernan, ship movement and gunnery | Manual naval trial |
| sound | Triggers, levels, repetition and morale | Observation request only |
| firing | Österbottens single-regiment volley comparison | Manual FireLab launcher |
| movement | Ready poses, marching, charge, shot and reload | Attended movement cards with `cards` or the separate standing study with `reload` |
| animation | Motion, slot coverage and visual regressions | Observation request only |
| regiments, reserves | Historical gameplay | Separate manual launchers when resumed |

Use `node coordination/empire.cjs start NAME` only for a deliberate, attended test after reviewing the actual build and checking for pauses. The named launcher must be installed locally. The command never runs text from a request. It checks the profile, game processes, active sessions and cleanup. Each launcher has its own graphics behavior. The display wrapper covers the paired firing, movement cards and combined Uppland modes described below. Record the observation and use `node coordination/empire.cjs done NAME` to archive a completed request or `cancel NAME` to withdraw one. A clean exit alone leaves the request pending.

The queue and launcher lock are shared across linked Git worktrees. Each participating launcher claims an exclusive file before changing the profile. A remaining session receipt blocks other launches, including after an interrupted watcher. Unrelated programs and separate clones do not use this lock. Do not stage from multiple checkouts.

### Swedish movement trials

After the separate clean DarthMod baseline, the lead can run `node coordination/empire.cjs start movement cards` with a pending movement request. The short form without an option cannot launch. Use M00 and M01 in fresh single-player battles first. G1 shows four lines together. M01 and M02 isolate the first guard change. [The guide](../research/movement/README.md) covers the other pairings, the local tracker, limits and **display** recovery. Keep other experimental packs off.

For a separate attended movement request specifically covering standing reloads, the lead can use `node coordination/empire.cjs start movement reload`. This selects a different kit. Check R00 and R01 first. R02 and R03 each isolate a single installed preparation. R04 is a group preview. Keep M and R tests in separate launches. The [reload guide](../research/reload/README.md) covers the replay checks, sound measurements and the shot interval.

### Upplands and Swedish voices together

With a pending models request and the private project inputs, the lead can run `node coordination/empire.cjs start models sound`. This launches the [combined Upplands test](../research/uppland/README.md) through the primary checkout's borderless display wrapper. Load **Svea_Uppland** for two uniforms or **Svea_Officers** to compare the original sword pair with two command variants. This keeps the separate models launcher and sound observation request available. Use **display** recovery in the primary checkout if interrupted.

### The full Uppland regiment

[The exhibition](../local/showcase/index.html) includes the [1775 grenadier comparison](../local/showcase/grenadiers/index.html), the [two installed grenade animations](../local/showcase/grenadier-motion/index.html) and a [48-man wing](../local/showcase/wing/index.html). These pages are local. Build the full exhibition with `node research/showcase/review.cjs` using the [matching private inputs](../research/showcase/README.md#build-offline). The desk checks previously built material with `node research/showcase/verify-exhibition.cjs`. The desk hides its exhibition links if the saved pack, rosters or previews fail that check.

When the PC is free for an attended session, the lead can launch `node coordination/empire.cjs start models showcase` against a pending models request. Load **Svea_1712** for pikes and muskets or **Svea_1775** for small grenadier wings. Both use the louder replies and the existing two-battalion test roster. The yellow-facing gallery study stays outside this pack. The separate four-setup comparison can be launched with `node coordination/empire.cjs start models replies`. Both variants use the display wrapper and its recovery procedure. Never stage more than one variant.

### One attended launch for two fresh battles

[Open the Swedish scorecard](../local/coordination/paired.html) after the offline checks. For an attended, single-player comparison, the lead can run `node coordination/empire.cjs start firing paired`. This command launches Empire in the borderless wrapper with the normal regiment, a separate experimental Swedish card and optional temporary setups. It uses the display receipt and has no Lua observer. Change cards between battles. Start with the Bavarian line pair. The [paired test guide](../research/paired/README.md) covers the exact preset names, single changed combat flag, cost marker, saved replay checks, limits and recovery. For an interrupted paired session the owner is **display**. Use the display restore procedure below after the game closes.

### Original same-unit comparison

For an **attended** comparison using the same unit key in separate launches, the existing FireLab launcher accepts two shared desk choices. Use `node coordination/empire.cjs start firing control` for the observer alone. After verified cleanup, `node coordination/empire.cjs start firing trial` selects the same observer plus the Österbottens flag. The original short form still selects the trial. Both require the local FireLab project and a pending firing request.

If Empire offers replay saving, save one new recording in each session. The desk compares the replay folder before and after a clean exit and logs the measured assignment and flag in the local run history. It declines to associate old, overwritten, duplicated, unsupported or ambiguous recordings with a session. A fresh file observed during the interval is a clue. It cannot establish the source of the file or what happened in combat.

## When a session is interrupted

1. Check status. Leave any active game or launcher to its owner. Inspect receipts and any unexpected mod list. Never overwrite a list you cannot identify.
2. When the game and DME have exited, `node coordination/empire.cjs unlock` can archive a stale lock if Windows confirms its owning process is gone. It leaves receipts, backups and game files alone. If the process is still running or the record is unreadable, the check stops.
3. Run the original launcher's restore command in the owning checkout. For example, `node display/play.cjs restore` for display or `node research/firing/session.cjs restore` for firing. Compare saved hashes, deployed files and active receipts before any follow-up. The firing and reserves launchers can use the verified 14-pack baseline when DME merely opened and closed without listing mods. Incomplete lists are rejected.

## What the result means

PASS applies to the named offline check. FAIL needs investigation. SKIP indicates an unavailable project or input. A clean checkout needs the normal local build first. Some projects depend on separate worktrees, generated inputs or a matching local Empire installation. Audio checks read local manifests and bytes. They cannot judge playback. The frame log can establish that the menu mask returned but cannot establish the appearance of the final frame. A simulated battle decision is a design test.

[Overnight policy](overnight/README.md) describes the local readiness probe. **No current live launcher is an unattended battle driver.** Future drivers need bounded setup, a reliable battle start signal, observation, immediate input cut-off, passive completion on user return, controlled exit and proof of restoration before enabling automation. Never use the attended start command as a scheduled job. A separate local Codex schedule manages overnight development. Checking out this repository does not create a schedule.
