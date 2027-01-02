# Hold the line

Open the [local study](../../local/coordination/morale.html) after running `node research/morale/check.cjs`. It uses the installed DarthMod and English UPC editions. The report runs locally without audio, network access or a game process. Nothing here starts a battle or installs a pack.

## Try these comparisons

- Set **Horse against square** and change Square to Line. The Russian line is poorly trained in this installation. It has a larger cavalry penalty than trained Österbottens in an otherwise identical situation. Change the contact from Already listed to New entry. Empire uses a different calculation there.
- Set **Flank attack**. Compare a new contact with one already in the list. The same flank term can enter the first update twice. A rear attack can be stronger still. The separate Facing comparison keeps the other DarthMod settings.
- Set **General lost**. Toggle Disciplined on Österbottens. Even with training, experience and men held constant, the recent-death contribution changes from −2 to −7. This is a general’s death. Regiment officers and NCOs need separate evidence.
- Set **Rally attempt**. At 120 men out of an illustrative complement of 300, the first headcount test passes and the second fails. The counter can already be zero. Neither the count nor the counter can promise a rally.
- Select **At sea** and **At 60 percent**. Step from 41 to 42 to 43 operational guns. The middle result is ambiguous. Choose **Admiral lost** to examine a different contribution without gun losses.

## What the installed land data supports

The study checks 794 land records with 792 distinct keys. It uses the same twelve national line representatives as the [response comparisons](../responsiveness/README.md). A representative describes a specific unit. The values do not apply to its entire nation.

There are three separate inputs worth keeping distinct. The training word is field 41, the discipline flag is 71 and the flag tested before promotion to Impetuous is 72. Field numbers start at zero. The corresponding reads in this build use the embedded unit data at +0x100, +0xF5 and +0xF6. The second and third fields have 242 and 104 positive records respectively, with overlap. Ten of the twelve representatives carry the discipline flag. They do not all have the same training.

The branch that selects a drill in response to a mounted target is separate from the contact morale calculation. Both use categories for cavalry, camels and dragoons with an exception for the dismounted state. The [firing study](../firing/engine/audit.py) checks the target condition separately. The morale terms below cannot tell us who leveled a musket.

### One mounted opponent, one infantry defender

For a new opponent that passes the mounted test the defender can receive a flat adjustment to the new direction term. For an opponent already found in the list in the checked branch, the game can instead read `fighting_cavalry`. The table gives only these contributions on a frontal approach. Integer division truncates toward zero.

| Training | New adjustment | Already listed, DME | Already listed, Patch 2 |
|---|---:|---:|---:|
| Mob or rabble | −4 | −7 | −4 |
| Poorly trained | −2 | −3 | −2 |
| Trained | 0 | −1 | −1 |
| Well trained or elite | 0 | 0 | 0 |

The check for a listed opponent skips the cavalry term in square and pike square. A separate direction routine returns front for both shapes and for squared separation under 4. The low-training adjustment on the new-contact path lacks that square exemption. The timing of list membership still needs a battle observation.

The direction test compares two projections of relative position using diagonals derived from the formation. The diagram assumes a rectangular formation in a local right and forward frame. Width, depth, bearing and contact type are inputs for illustration. The marks are schematic. They do not reconstruct a particular moment in a replay.

DarthMod sets the three `was_attacked_in_*` values to zero. Patch 2 has 0, −3 and −6 for front, flank and rear. A new flank or rear contact can add one direction term in the new-contact block and another after the loop. The first term can be doubled under a further engine condition. With a trained foot defender and one new rear opponent, the two terms together can therefore give −12 or −18. The study makes the doubling condition an explicit option. It does not assume that every charge meets it. The separate effects for exposed flanks, fatigue, losses, surprise and other inputs still exist. A zero direct term cannot establish the absence of a tactical penalty.

### General loss and rallying

A dead general with recent-loss status selects one of two values. A disciplined unit takes the ordinary death contribution. The same recently killed general can impose the larger recent-death penalty on an undisciplined unit. These contributions are alternatives. The recently fled branch has a different key. Discipline also changes a multiplier in a nearby-unit comparison from roughly one third to one half. The compared quantities are computed values. Treating them as raw counts of soldiers would be misleading.

A land routing check compares living men with a quarter of the unit template on the first entry and half on the second. These are truncated integer thresholds for positive sizes. On the third entry this path rejects the attempt. The script binding for living men reads +0x178. The comparison uses +0x28 as the denominator source, while the script binding for initial men reads +0xB44. The page illustrates full table sizes. Scaling, saved stats and understrength units warrant separate controls. Other gates include battle status and nearby units. An eligible route back sets Wavering, a separate rallying flag and a fresh counter.

## The ordinary state comparison

The previous state selects the pair of thresholds. A score strictly above the upper bound permits a move up. A score strictly below the lower bound permits a move down. Equality holds. Overlapping ranges let the same score preserve different states. The visible result is one ordinary table visit with selected terms and an adjustable initial score. The game can run other logic, enter the table with a changed score, or bypass it entirely.

- Seven named land states and six naval states appear here. Eager is the top naval state.
- Promotion from Eager on land requires a separate flag. A further land check can block a fall from Wavering to Broken.
- The Wavering and Broken cases skip their ordinary comparisons while their respective counters are nonnegative. There are paths for an early exit from Broken and separate paths for recovery. The extra index beyond Broken has no label assigned in this model.
- The Wavering counter begins at its base plus five times experience. The Broken counter is initialized on a change of routing status to the relevant value. Its initial value is the larger of zero and the base minus twenty times experience.
- On the decrement path, zero still needs one more eligible update to reach −1. The game can skip updates. There is no measured conversion to seconds or animation frames.

| Entry counter | DME land | DME sea | Patch 2, both |
|---|---:|---:|---:|
| Wavering base | 40 | 40 | 40 |
| Broken base | 60 | 150 | 600 |
| Broken at experience 3 | 0 | 90 | 540 |
| Broken at experience 9 | 0 | 0 | 420 |

The optional 180 trial is the smallest multiple of twenty that gives ten distinct initial Broken counts across the experience keys 0 through 9. A larger counter may delay recovery. This is a sensitivity test, without a claim of improved balance.

## What the ship calculation counts

The ship routine calls the same helper as the Guns display. The helper checks individual stations and deducts a per-gun requirement from a shared budget as it counts eligible stations. The comparison uses a separate ship reference value. A one-sided [broadside range calculation](../broadside/README.md) answers a different question. An out-of-range mount is insufficient evidence of a lost gun.

The lower comparison uses a quarter. DarthMod applies −10 there and Patch 2 applies −8. The next comparison uses 0.6 for penalties of −6 and −4. The x87 ratio and the stored binary64 value can round differently at exactly three fifths, so the study shows both outcomes. The interface accepts only positive reference counts. It presents fire, rear and dismasting as already qualified effects. Their full trigger conditions and other sources of ship morale are outside the model.

## Controlled local packs

`node research/morale/build.cjs` produces twelve PFH0 type 3 test packs in a content-addressed folder under `local/morale/`. Each comparison has a matched control with the same internal path and row keys. Every row is parsed back and unchanged fields must retain their exact bytes. The manifest records each old and new value. A tiny table fragment still affects every qualifying unit on its theatre. Runtime precedence against other fragments requires separate validation.

| Family | Compare in separate launches | Scope |
|---|---|---|
| Facing | Control, Flank, Rear, then Both | Restores one or both Patch 2 direction values on land |
| LandCounter | Control vs Separate | One land Broken base, 60 to 180 |
| SeaCounter | Control vs Separate | One naval Broken base, 150 to 180 |
| Oster | Control vs Undisciplined | Only the Österbottens discipline flag, 1 to 0 |
| Highland | Control vs Spelling | Only the independent Highland Infantry training key |

The Highland row contains `well_tained`. It is the only unsupported training word in the core land records. The string converter can return 6 for an unmatched value. The continuous cavalry calculation treats an unrecognized ID differently from IDs 4 and 5. The private spelling candidate inserts the missing letter to make `well_trained`. Whether a particular loaded unit uses this row or an alternate serialized value remains unverified.

Begin with an unchanged DarthMod baseline. Use only one reviewed local candidate per isolated single-player session. The Österbottens row also appears in firing, movement, command and casualty research. Keep the original fire flag comparison separate. The compatibility checker flags duplicate records even at different virtual paths. A clean collision report does not authorize installation.

## Optional sound work

With the matching local observer project, the comparison verifies the English labels, observer cue selection across 95 army entries and 16 banks, the 889 WAV headers, sample lengths and hashes, and the independent Seven event mapping if available. The UK bank lacks a militia role. The observer uses the manually chosen army and role. Its two matching reads and six-second gap can skip short states. Seven uses game orders. A Swedish Wavering cue in that collection follows a withdrawal event. Neither source proves a live connection to the internal score.

`node research/morale/voices.cjs` optionally runs a separate, silent English recognition test on a Windows machine with the matching observer source, .NET Framework 4.8, Windows SDK metadata and the English OCR language. The script checks the observer source hash before compiling only the label, detector, gate, bitmap expansion and reader methods into an in-memory fixture. It draws synthetic labels in memory, checks the actual gate and saves aggregate counts, synthetic label indices and elapsed ticks in `local/morale/label-pairs.json`. It never reads the screen, runs the form, selects a window, listens or plays anything. Rerun the main check to include matching results on the page. A source change requires a fresh review.

[LabelGuard.cs](LabelGuard.cs) is a standalone veto candidate. It keeps the original detector's accepted index unless an additional unsupported English state appears as a separate label. Routing, Shattered, Surrendered and Running amok appear in the installed English catalogue. There is no assumption about which hidden indices generate those words. The guard cannot reject a conflicting word OCR missed. The larger retry in the synthetic probe is a sensitivity comparison only.

### Which morale call gets through?

For a quick preview, open [calls.html](calls.html) directly from a downloaded checkout. Keep its neighboring scripts and stylesheet in place. All seven editable examples and delay comparisons run in the browser without the game or a build. No results from private sources are included in this preview.

For the full local comparison, run `node research/morale/check.cjs` and open `local/coordination/calls.html` or field report item 32. This silent comparison keeps Sweden and Line infantry fixed throughout. The seven English labels stand in for text already recognized. No observer, screen sampling or playback runs. The earlier morale page still lets you choose an army and role.

The companion requests a reading every 520 ms. Two matching readings can start a call. After that, the label must change and at least six seconds must have passed since acceptance. A call blocked during the quiet period is never queued. A new sample must arrive. The timer can skip a request while a read is busy.

* **A · Current** reproduces the companion's pending label, last accepted call and clock. A skipped check leaves the pending reading intact. No label, conflicting regular labels and loss of focus break the pair without clearing call history. Stopping and rearming starts a new session.
* **B · Label veto** tests [LabelGuard.cs](LabelGuard.cs) separately. A line such as Routing alongside Steady can prevent a spurious Steady call.
* **C · Timing** tests [CallWindow.cs](CallWindow.cs). Two matching observations must finish no more than 1.300 seconds apart. The six-second comparison uses elapsed ticks. The proposed rule leaves both the requested polling interval and the minimum time between changes alone.
* **D · Both** applies the veto first and then the proposed timing. All alternatives remain outside the companion. A suppressed call can leave a later, different call eligible.

Choose a row to see the reason in each column. Change an input or the time since the previous reading. Later rows shift to preserve their spacing. Repeat inserts the same input 520 ms later. Remove also removes the interval leading into that row. Use the arrow keys in the table or select a call at the top. Reset restores the example. Edits stay in memory.

| Example | What to look for |
|---|---|
| `#gap` · Lost readings | With no completed readings at 0.520 and 1.040 s, A accepts Steady at 1.560 s. C requires a fresh pair and accepts Broken at 2.600 s. Replace the first skip with a blank reading and compare. |
| `#jitter` · Uneven timing | The first Confident reading finishes at 0.020 s, the second at 1.140 s. Reducing the allowed gap to 1.040 s suppresses the pair. |
| `#mixed` · Two labels | Two Steady and Routing combinations produce Steady in A and C. B and D reject each mixture and keep Wavering at 1.560 s. |
| `#decline` · Changing morale | Steady qualifies at 0.520 s. Several states pass during the six-second interval. Wavering qualifies at 6.760 s. |
| `#boundary` · Exactly six seconds | A call at 2.040 s can defer the 8.040 s change until 8.560 s. C accepts the change at 8.040 s. |
| `#focus` · Return to the game | A second Steady after a loss of focus stays silent. A stop and rearm allows it again. |
| `#both` · Combined problems | A and B accept an old Steady pair. C accepts Shaken alongside Routing. Only D waits for two Wavering readings. |

#### Why 1.300 seconds?

A proposed compromise allows one missed request but rejects two. Nominal completions are 1.040 s apart after one miss and 1.560 s apart after two. Their midpoint allows 260 ms of variation in the difference between the two completion delays. A pair exactly on the limit qualifies.

Each test varies the first and second reading delays independently over seven values, for 49 combinations per label. The narrower series uses 20–260 ms in 40 ms steps. The wider series uses 20–500 ms in 80 ms steps. Each timing is tested on all seven labels. The counts below are per label.

| Reading delay | Pair limit | Accepted with one skipped request | Accepted with two |
|---|---:|---:|---:|
| 20–260 ms | 1.040 s | 28 | 0 |
| 20–260 ms | 1.300 s | 49 | 0 |
| 20–500 ms | 1.300 s | 43 | 6 |
| 20–500 ms | 1.560 s | 49 | 28 |

The wider ranges overlap. A timing rule alone cannot tell what happened between observations. These are deliberately varied input times, with no measured distribution of OCR or battle latency. The window is a proposal until observation can justify a preferred limit.

#### Timing the local reader

When the optional Windows probe has run, the second column in the comparison shows measured work on synthetic images. Run `node research/morale/voices.cjs` once and then `node research/morale/check.cjs`. This is separate from the grid above. It needs an installed English recognition engine and the reviewed companion source. Only the summaries enter the local page.

The fixture makes 112 independent pairs in memory. Each of the seven labels appears on a dark background with a morale prefix and on a light background without one. It measures labels at 16, 12 and 10 px, and a 10 px trial that enlarges a negative read again. Every size is tested both alone and with a separate Routing label. Each warm read includes drawing, enlargement, recognition and filtering. Each duration is recorded in 100 ns units. The displayed percentiles use the nearest rank and separate the 168 ordinary reads from the 56 in the retry condition. The retry condition includes first-pass successes that needed no further enlargement.

Under **Which labels did the reader miss?**, switch between a single label and a crop with Routing. For a label alone, a correct pair identifies the intended state twice before the timing test. With Routing, count the pairs where the same accepted state survives the veto twice. A nonzero count means a repeated recognition error could lead to a false call. Repeating a read on unchanged text is no guarantee that it will self-correct.

Select a gap limit and zero, one or two missed requests. The simulated interval between completions is the number of timer periods times 520 ms plus the duration of the second read minus the first. A pair is unavailable if the first read still occupies the next chosen request. Each cell shows calls divided by available pairs. A call on the wrong label or on a mixed image counts as an error. A missing call on a clear image lowers the numerator. These trials omit the real capture, game load and timer scheduling. A measured duration here cannot establish how long a battle will take to report a change.

#### Nearby text and spelling errors

Two matching samples can reproduce the same reading error. One synthetic 12 px case returned Steady twice despite a separate Routing line. A follow-up tests competing words before any decision about when to play a cue. It leaves the four timing columns unchanged.

* `node research/morale/check-conflicts.cjs --portable` tests the layout of all 1,008 numeric samples, including invalid indices, missing cases, duplicate rows and vetoes that invent a new state. No Windows reader is needed.
* On Windows with the same reviewed source, run `node research/morale/check-conflicts.cjs` for the actual recognition experiment. The optional first argument is the Empire data directory when different from the default. The experiment runs three batches at below-normal priority, one at a time. Each has a 90-second limit for synthetic reading. Only numeric fixture rows and a source fingerprint go into `local/morale/label-conflicts.json`.
* Rebuild with `node research/morale/check.cjs` and choose **Compare label filters** in the report or open `local/coordination/calls.html#conflicts`. If the matching results are absent the page omits the comparison. No game window or observer process is needed.

[ConflictStudy.cs](ConflictStudy.cs) uses Georgia, Times New Roman and Arial on two backgrounds. It renders all seven states in memory at 10, 11, 12 and 16 px. Within each of these 168 cases, one image has a single label, another adds ordinary status text, and the third adds a competing label. The same bitmap goes through the current 2× enlargement and a separate 3× enlargement with high-quality bicubic interpolation. The processing order alternates. Both use the same pinned reader and exact detector. These are synthetic typography tests. They do not establish the game's font, sampling rate or performance during a battle.

The **Alone** and **Context** columns count correct labels out of 168 each. A higher result is better. **False** counts accepted readings on conflicting images out of 168. A lower result is better. A missed competing word can cause a false result even when the main word is identified perfectly. The times include scaling, recognition and all proposed filters. They exclude drawing and any real game capture.

| Filter | How it decides |
|---|---|
| Current | The pinned detector must return a recognized regular state. |
| Exact veto | [LabelGuard.cs](LabelGuard.cs) can reject a second, unsupported state spelled correctly. |
| Spelling veto | [ConflictGuard.cs](ConflictGuard.cs) also checks a different label within one insertion, deletion or substitution. For names of eight or more letters it allows up to two edits. It cannot supply a label or turn a rejection into an acceptance. |
| One line | After the exact veto, require just one nonempty recognized line. This can silence legitimate calls beside ordinary text. |

The last comparison requires both enlargements of each original image to give the same nonnegative result after the spelling veto. The test matches images by font, label, theme, size and surrounding text. Agreement on one image cannot replace the companion's second observation.

The spelling veto can lose a genuine call. For instance, `Rousing` is a single substitution away from `Routing`. The fixture explicitly checks that failure along with clean labels, harmless context, duplicates and damaged spellings. These additional filters and the enlargement comparison are for evaluation only.

#### Exact boundary and source comparison

The local .NET Framework companion subtracts two `TimeSpan.TotalSeconds` values. The original notebook's integer comparison allowed the change from 7.720 s to 13.720 s. The source accepts a matching read at 13.721 s in that fixture. The updated baseline keeps this rounding behavior visible. The candidate compares elapsed ticks and accepts the change at 13.720 s.

At 10,000 acceptance times from 520 to 10,519 ms, the baseline deferred 2,942 changes presented exactly six seconds later. No change passed one millisecond early. All remaining changes passed on the next read one millisecond later. The candidate accepted all 10,000 at exactly six seconds. The test targets this boundary. Ordinary 520 ms sampling rarely lands on the exact timestamp in this model.

`node research/morale/check-calls.cjs` runs the portable rules without the game, installed tables, audio or browser. On Windows with the matching private source, add `--source` to compare 3,082 sequences and 19,254 rows including resets against the actual label and timing methods. The main morale check also makes this comparison when the private bank is available on Windows. The script verifies the observer source hash before compiling only the label list, detector and gate with the two proposals in a temporary .NET Framework fixture. It passes synthetic strings and timestamps through standard input. It never starts the watch application. The comparison is for the tested English vocabulary and times. It does not validate OCR, audible playback or engine triggers.

`node research/morale/check-calls-browser.cjs --preview` checks seven examples, five timing options, editable traces, keyboard navigation and 19 layout widths with local Playwright and Chrome. Use `node research/morale/check-calls-browser.cjs --portable` to test the source preview without generating a report. The primary report can show measured recording lengths where available. A checkout without the optional library shows the portable timing model and leaves the lengths unavailable.

## Verification

```powershell
node research/morale/check.cjs
python -B research/morale/verify.py
node research/morale/check-browser.cjs
node coordination/empire.cjs check
```

The Node checks include all 16,848 ordinary state combinations across the two table sources, two theatres, named states, scores −40 through 40 and eight gate settings. They also cover malformed archives, invalid labels and timing boundaries. The optional browser pass requires Playwright and Chrome. [verify.py](verify.py) uses Capstone 5, the installed build hash guard and read-only file decoding. An alternate supported executable can be given as the last argument. It checks named keys, integer conversion, case destinations, special gates, counters, unit fields, contact calculations and ship gun thresholds. No game process or executable changes are involved.
