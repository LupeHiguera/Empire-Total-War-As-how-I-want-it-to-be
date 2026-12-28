# Overnight readiness

Run these commands from the primary checkout.

```powershell
node coordination/overnight/status.cjs
node coordination/overnight/status.cjs --json
node coordination/overnight/check.cjs
node coordination/overnight/check-attempts.cjs
```

The status command reads the shared requests, run history, launcher state and local machine. A successful status command means it produced a report. **Every current game launcher still requires a person.** This component cannot start a game, send inputs, record a screen, change settings or remove captures. It never schedules work. The checks use simulated measurements only.

## Reading the report

- Windows reports elapsed time since the last input in the current session. The probe checks that the active local console is on its ordinary desktop. It never reads which keys were pressed. The report keeps whole idle minutes. If Windows blocks the probe or process inspection, the decision stays offline.
- The work window runs from 10 PM to 9 AM Phoenix time. Initial engineering defaults reserve the last 15 minutes for cleanup, require 4 GiB of free memory, preserve 10 GiB of disk after the capture budget and allow at most 35% CPU use in a short sample. The CPU reading is a snapshot. An automated driver still needs its own resource limits during play.
- A project needs at least 30 minutes idle, fresh checks, a clear profile and no active Empire, DarthMod, reservation or recovery record. Live work needs a bounded duration for the entire test. An earlier finish can be supplied to the policy as an absolute millisecond deadline.
- The order favors projects served least recently. Reserves and regiments share one project. Within each project the least recently served request type goes first, with the oldest request breaking ties. Manual runs count for rotation. Writing another request cannot turn on automation.

## Integration contract

`snapshot()` returns a serializable report. `summary(report)` returns one line. Both are exported by `status.cjs`. A candidate is only a suggestion. The lead must hold the shared reservation and repeat checks with verified ownership before starting. A future automated driver must prove isolation, automatic setup and completion, rollback, timeouts, quiet operation and game-window-only capture. Original saves must remain untouched. Campaign tests require a verified copy. Keep all captures locally until review.

The pure policy accepts an injected registry for tests. Its production registry is empty. Once a driver exists, its supervisor must call `watch` before each action with a fresh foreground, reservation and input check. Any input change or loss of focus permanently ends input for the run. Only passive completion can continue. Lock loss, deadline or a missing watchdog stops further work. Do not force-close the user's game.

## Recovering from an interruption

The attempt journal shares the desk's local history. It never edits a queued request. Every trial has a pair of checksummed records. The writer creates each exclusively and flushes it to disk. Legacy manual runs still count toward rotation.

1. Under the matching reservation, a future driver calls `journal(desk).begin(...)` before touching the profile. The default registry has no eligible driver. A test registry is supplied only by the disposable fixtures.
2. A start without a matching finish blocks every project across restarts. `inspect(desk).open` identifies the unfinished attempt. Unreadable history, torn files and mismatched pairs also block further trials.
3. After rollback, the driver or recovery process must own the reservation, verify that all game processes and receipts are gone and supply explicit proof to `finish(...)`. The manifest SHA-256 must match the original. Temporary packs must be withdrawn and original saves untouched. If verification fails, the start stays open.
4. Only a known crash or stall can earn one retry of the same request after verified cleanup and a fresh idle check. An unexplained interruption is recorded as interrupted. It cannot trigger a retry.

The child-process fixture exits partway through a trial in a temporary directory. The parent reopens the records, tests recovery and removes only that fixture. The journal records evidence supplied by a future supervisor. It cannot perform rollback or drive Empire itself.
