"""Cross-check authored orders and all nine scripts using Lupa's Lua 5.1 VM.

Run check.cjs first. Neither installation scripts nor logs are executed.
"""
import json
from pathlib import Path
import subprocess

from lupa import lua51

HERE = Path(__file__).resolve().parent
if not __debug__:
    raise SystemExit("Run with Python assertions enabled")


def node(js, payload=None):
    result = subprocess.run(
        ["node", "-e", "const c=require('./check.cjs');" + js],
        input=payload, cwd=HERE, capture_output=True, encoding="utf-8",
        timeout=60, check=False,
    )
    if result.returncode:
        raise RuntimeError(result.stderr)
    return json.loads(result.stdout)


def runtime():
    lua = lua51.LuaRuntime(register_eval=False, register_builtins=False)
    assert lua.eval("_VERSION") == "Lua 5.1"
    lua.execute("""
        python=nil os=nil io=nil debug=nil package=nil require=nil
        load=nil loadfile=nil dofile=nil loadstring=nil module=nil
    """)
    return lua


def compare(data):
    lua = runtime()
    create = lua.execute(data["rules"])
    checked = 0
    for k, case in enumerate(data["scenarios"]):
        axis = lua.table_from(case["axis"], recursive=True)
        cfg = lua.table_from(case["settings"], recursive=True)
        samples = [lua.table_from(row, recursive=True) for row in case["samples"]]
        for j, mode in enumerate(data["modes"]):
            step = create(mode, axis, cfg)
            for t, frame in enumerate(samples):
                rows = step(frame)
                for i in range(2):
                    r = rows[i + 1]
                    got = [r.state, r.risk, r.signal, r.open, r.settled, r.gate]
                    wanted = case["expected"][j][t][i]
                    assert got == wanted, (k, mode, t + 1, i + 1, wanted, got)
                    checked += 1
    for field, value in (("tick", 0), ("tick", 2), ("rider", {}), ("lines", [])):
        case = data["scenarios"][0]
        step = create("S", lua.table_from(case["axis"]), lua.table_from(case["settings"]))
        altered = dict(case["samples"][0], **{field: value})
        try:
            step(lua.table_from(altered, recursive=True))
        except lua51.LuaError:
            step(lua.table_from(case["samples"][0], recursive=True))
        else:
            raise AssertionError("Invalid sample accepted")
    return checked


def exercise(data, index, case, options, ticks):
    lua = runtime()
    mock = lua.execute(data["mock"])
    convert = lambda v: lua.table_from(v, recursive=True)
    result = mock(convert(data["roster"]), convert(case["samples"]), convert(options))
    lua.execute(data["scripts"][index])
    result.deploy()
    if result.phase:
        result.drive(ticks)
    assert not result.bad, (options, result.bad)
    return result


def take(v):
    return [v[i + 1] for i in range(len(v))]


def logs(r):
    return "\n".join(take(r.log))


def normal(data):
    recordings = []
    for j, mode in enumerate(data["modes"]):
        examples = data["scenarios"][:data["primary"]]
        for n, case in enumerate(examples + examples[:1]):
            long = n == len(examples)
            count = 480 if long else len(case["samples"])
            failure = {} if long else {"fault": "routing", "actor": 3, "at": count + 1}
            options = {**failure, "reenter": True, "outer": 3 if long else None}
            r = exercise(data, j, case, options, count + 5)
            assert (r.phase, r.registered, r.removed, r.read) == (1, 1, 1, 2 * count)
            assert len(r.actors) == 35
            for i, a in enumerate(take(r.actors), 1):
                assert (a.added, a.taken, a.released, a.held, a.enabled) == (1, 1, 1, False, True)
                assert a.off == a.on == int(i != 3)
                assert a.halt == int(i > 3)
                assert a.moved == int(i <= 3)
                assert a.queued == a.guard == int(i < 3)
                assert a.attacked == int(i == 3)
                if i < 3:
                    expected = case["expected"][j]
                    t = next((k for k, s in enumerate(expected, 1) if s[i - 1][2]), count + 1)
                    assert a.time == t
                    start, end = data["march"][str(i)]
                    assert (a.start.x, a.start.z) == (start["x"], start["z"])
                    assert (a.final.x, a.final.z) == (end["x"], end["z"])
                if i == 3:
                    p = data["march"]["approach"]
                    assert (a.start.x, a.start.z) == (p["x"], p["z"])
            assert len(r.log) == count + 3
            assert r.log[1] == "SveaSupport," + mode + ",loaded," + data["id"]
            ending = "480,limit,0" if long else str(count + 1) + ",inactive,0"
            assert r.log[len(r.log)].endswith(",end," + ending)
            recordings.append({"mode": mode, "key": "limit" if long else case["key"], "value": logs(r)})
    code = "console.log(c.replay(JSON.parse(require('node:fs').readFileSync(0,'utf8'))));"
    assert node(code, json.dumps(recordings)) == len(recordings)
    return len(recordings)


def faults(data):
    case = next(row for row in data["scenarios"] if row.get("key") == "front")
    attempts = 0

    def trial(**options):
        nonlocal attempts
        attempts += 1
        r = exercise(data, 2, case, options, 485)
        if "fault" in options:
            assert r.faults > 0, options
        return r

    for opt in ({"no_engine": True}, {"no_vector": True}, {"conflict": True},
                {"fault": "phase"}, {"missing": "register_battle_phase_handler"}):
        r = trial(**opt)
        assert r.phase == 0 and len(r.actors) == 0
    for opt in ({"count": True}, {"no_unit": 12}, {"repeat_unit": 8}, {"repeat_controller": 35},
                {"outer": 1}, {"outer": 2}, {"missing": "count"}, {"missing": "register_repeating_timer"},
                {"missing": "release_control", "actor": 35}, {"missing": "guard_mode", "actor": 2},
                {"missing": "unit_in_range", "actor": 1}, {"missing": "attack_unit_q", "actor": 3},
                {"fault": "controller", "actor": 25}, {"fault": "routing", "actor": 2, "at": 0}):
        r = trial(**opt)
        assert logs(r).endswith("end,0,setup_error,0")
        assert not any(a.added or a.taken for a in take(r.actors))
    for key, actor in (("add", 8), ("take", 12), ("off", 2), ("halt", 35), ("guard", 1),
                       ("timer", None), ("move", 2), ("queue", 1), ("attack", 3)):
        for throws in (True, False):
            r = trial(fault=key, actor=actor, throw=throws)
            assert logs(r).endswith("end,0,setup_error,0")
            assert r.registered == r.removed
            for a in take(r.actors):
                assert not a.held and a.enabled and a.taken == a.released
    for key, actor, at, reason in (("dead", 3, 1, "inactive"), ("routing", 1, 8, "inactive"),
                                    ("position", 2, 6, "sample_error"), ("range", 1, 5, "sample_error")):
        r = trial(fault=key, actor=actor, at=at)
        assert logs(r).endswith(f"end,{at},{reason},0")
        assert all(a.released == 1 and a.enabled for a in take(r.actors))
        assert r.registered == r.removed == 1
    for key, actor, at in (("on", 1, 5), ("on", 2, 7), ("on", 16, 480),
                           ("release", 34, 480), ("unregister", None, 480)):
        for throws in (True, False):
            r = trial(fault=key, actor=actor, at=at, throw=throws)
            reason = "sample_error" if at < 480 else "limit"
            assert logs(r).endswith(f"end,{at},{reason},1")
            assert all(a.released == 1 for a in take(r.actors))
            assert r.registered == r.removed == 1
    r = trial(missing="game_time")
    assert ",80,80,16,-,free\n" in logs(r)
    r = trial(fault="out", throw=True)
    assert not logs(r) and all(a.released == 1 for a in take(r.actors))
    return attempts


def main():
    data = node("process.stdout.write(JSON.stringify(c.fixtures()))")
    rows = compare(data)
    runs = normal(data)
    failures = faults(data)
    print(f"Lua 5.1 / {data['id']} / {rows:,} line decisions / {runs} round trips / {failures} fault cases")
    print("All comparisons used authored code and simulated units. No game launched.")


if __name__ == "__main__":
    main()
