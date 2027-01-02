"""Further read-only checks of the installed land-battle simulation and HUD."""
import argparse
import json
import math
from pathlib import Path
import struct

from audit import BUILD, DEFAULT, HERE, Empire, audit, check, ordered


def call(e, dest):
    return "call " + hex(e.address(dest))


def branch(e, op, dest):
    return op + " " + hex(e.address(dest))


def volley_flag(e):
    """Follow the land record's second boolean in the run of fourteen."""
    check("unit_stats_land_tables" in e.literals(e.code(0xBC1C60, 88), "mov"),
          "land table identity")
    # Anchor on the end of the schema. Seven floats, an integer and fourteen
    # flags precede three floats and the last fifteen flags. The loader skips
    # an internal gap before the integer. It reads no extra column there.
    tail = e.code(0xBC137C, 0xBC1C30-0xBC137C)
    writes = [i.operands[0].mem.disp for i in tail if i.mnemonic in ("mov","fstp","lea")
              and i.op_str.startswith(("byte ptr [ebp +", "dword ptr [ebp +"))]
    check(writes == [*range(0xBC,0xD8,4), 0xDC, *range(0xE0,0xEE),
                     0xF0, 0xF4, 0xF8, *range(0xFC,0x10A)], "decoded land tail")
    ordered(tail, "[ebp + 0xdc], edx", "mov ebx, 1", "[ebp + 0xe0], dl",
            "add dword ptr [edi + 4], ebx", "mov dl, byte ptr [ecx]",
            "[ebp + 0xe1], dl", "[ebp + 0xe2], dl", "lea eax, [ebp + 0x10a]")
    # Constructor places the stats in an embedded block after the unit data.
    ordered(e.code(0xBC317F, 171), "[ebx + 0xbc]", "[esi + 0x84]", "lea edi, [esi + 0xa4]",
            "[ebx + 0xd4]", "[esi + 0x9c]", "push ebx", call(e, 0xBC2110))
    ordered(e.code(0xBC2110, 442), "mov ebx, dword ptr [esp + 8]",
            "[ebx + 0xe0]", "[edi + 0x4c], al", "[ebx + 0xe1]", "[edi + 0x4d], cl",
            "[ebx + 0xe2]", "[edi + 0x4e], dl", "[ebx + 0xec]", "[edi + 0x58], al")
    # A separate unpack path can retain serialized values. When it uses
    # defaults it copies the same byte at 0xa4+0x4d into the stats block.
    ordered(e.code(0x1A8F95, 16), "mov dword ptr [esi], ecx", "je ", "lea eax, [esi + 4]",
            call(e, 0xBC2710))
    ordered(e.code(0xBC2710, 54), "[eax + 0x6b], 0", branch(e, "jne", 0xBC27DD),
            "[ecx + 0xf1]", "[eax + 0x4d], dl")
    ordered(e.code(0x1C4B2E, 50), "lea eax, [ebp + 0x20]", "push eax", "mov ecx, edi",
            call(e, 0x1A8FD0))
    ordered(e.code(0x1A8FD0, 76), "mov esi, ecx", "mov ecx, dword ptr [esi]", "push ebx",
            call(e, 0xF5180), "add esi, 4", "lea edi, [ebx + 0xa4]", "mov ecx, 0x1c", "rep movsd")
    # Link that specific unit to the formation used by the bounds method.
    ordered(e.code(0x1C5570, 24), "push ebp", call(e, 0x1C8050))
    ordered(e.code(0x1C8050, 256), "mov ebp, dword ptr [esp + 0x18]", "mov eax, ebp",
            call(e, 0x1C7FF0), "mov ebx, eax", "[ebx + 0x50c]", "[ebp + 0xa28], ebx")
    ordered(e.code(0x1C7FF0, 82), "mov dword ptr [esp + 0xc], eax", "lea ecx, [esp + 8]",
            "push ecx", "push eax", call(e, 0x20DF30), "mov esi, eax", "mov eax, esi")
    ordered(e.code(0x20DFAB, 14), "[esp + 0x24]", "push edx", "push esi", call(e, 0x1E8AD0))
    ordered(e.code(0x1E8AD0, 82), "[esp + 0x1c]", "mov eax, dword ptr [ebp + 4]",
            call(e, 0x1E8790), "mov eax, dword ptr [ebp + 4]", "[edi + 0x50c], eax")
    # This check is on the shooting unit, inside fire_volley. It precedes
    # the mounted-shooter exception. The target selector is unchanged.
    flag = 0x20 + 0xA4 + 0x4D
    ordered(e.code(0x1FF740, 46), "[esi + 0x50c]", f"cmp byte ptr [eax + {flag:#x}], 0",
            branch(e, "jne", 0x1FF7AE), "[eax + 0x24]", "[ecx + 0xc]")
    ordered(e.code(0x1FF7AE, 8), "mov eax, dword ptr [esi + 0x18]", "ret ")
    # Independent name check and an observable test for whether the flag
    # reached the unit. The selected/unselected state is a separate byte.
    choice = e.code(0xD2927, 23)
    check(e.literals(choice, "push")==["skirmish"], "skirmish button label")
    ordered(choice, "push 2", call(e, 0xD5440))
    ordered(e.code(0xD5474, 108), "sub eax, 0", "sub eax, 1", "sub eax, 1",
            branch(e,"jne",0xD54D2), "[esi + 0xce0], 0xf", branch(e,"je",0xD551F),
            f"cmp byte ptr [esi + {flag:#x}], al", branch(e,"je",0xD551F),
            "[esi + 0xccf], al", branch(e,"jmp",0xD54CE),
            "[esi + 0x112], 0", "[esi + 0xcce], 0", "xor bl, bl", "add edi, 1")
    ordered(e.code(0xD54DA, 37), "test bl, bl", "setne dl", "lea edx, [edx + edx + 2]",
            "[esi + 4], edx")
    ordered(e.code(0x32B094, 27), "[esi + 0x111], 0", "[esi + 0xccf], 0",
            "push 1", call(e,0x1CE7F0))
    ordered(e.code(0x1CE7F0, 120), "mov bl, byte ptr [esp + 0x14]", "[esi + 0xccf], bl")
    check(not any("0xccf" in i.op_str for i in e.code(0x1FF740,119)),
          "volley limit independent of active skirmish mode")
    return {"unitStatsLandField": 53, "label": "Can Skirmish",
            "hud": "skirmish button eligibility, separate active mode",
            "scope": "ordinary volley, rectangular foot formation, no other exception",
            "off": "limit to one row", "on": "consider full list before eligibility",
            "unverified": ["active record and serialized overrides", "rear releases", "release synchrony"]}


def body_geometry(e):
    # Follow the height and radius from battle_entities to the ordinary
    # soldier's constructor. See audit.aim_arc for the same entity loader.
    ordered(e.code(0xB87A50, 389), "fld dword ptr [edi + 0x30]", "fstp dword ptr [esi + 0x3c]",
            "fld dword ptr [edi + 0x40]", "fstp dword ptr [esi + 0x4c]")
    ordered(e.code(0x1C5197, 60), "mov ecx, dword ptr [ebp + 0x44]", "push esi",
            "push edi", call(e, 0x3F1C10))
    ordered(e.code(0x3F1C10, 210), "mov esi, ecx", "[esi + 0x4c]", "[esp + 4]",
            "[esi + 0x3c]", "fstp dword ptr [esp]", "push ebp", call(e, 0x3AFA60))
    ordered(e.code(0x3AFA60, 75), "[esp + 0x3c]", "[esp + 4]", "[esp + 0x38]",
            "fstp dword ptr [esp]", "push ecx", "push edx", "push esi", call(e, 0x388CB0))
    ordered(e.code(0x388CB0, 236), "[esi + 0x30]", "[ebp + 0x18]", "[esp + 4]",
            "[ebp + 0x14]", "fstp dword ptr [esp]", "push edx", call(e, 0x37F1D0))
    ordered(e.code(0x37F1D0, 121), "[esp + 0xc]", "[eax + 0x24], xmm0",
            "[esp + 8]", "[eax + 0x28], xmm0")
    # Query type 3 takes the flag-4 branch. Only return a radius scale for
    # the basic soldier vtable, whose three exclusion tests all return false.
    ordered(e.code(0x3FB266, 92), "[esp + 0x78], 3", call(e, 0x1BC8E0))
    ordered(e.code(0x1BC8E0, 181), "test bl, 8", call(e, 0x3F05F0))
    check(e.ptr(0x3F0EE0+2*4) == 0x3F09E7, "query type 3")
    ordered(e.code(0x3F0951, 208), "cmp eax, 8", "[ebx + 0xc]", "jmp dword ptr [ecx*4",
            "test byte ptr [esi + 0x34], 4", "mov eax, esi", call(e, 0x38AFB0), "cmp al, 1")
    body = e.code(0x38AFB0, 508)
    ordered(body, "[edi + 0x58]", "[eax + 0x18]", "[edi + 0x54]", "call edx",
            "sub ecx, 1", "sub ecx, 2", call(e, 0x3FF4B0), "cmp al, 1",
            "mulss xmm0, dword ptr [0x", "[esp + 0x4c], xmm0",
            "[edi + 0x48]", "[edi + 0x50]", "[edi + 0x4c]", "addss xmm0, dword ptr [esp + 0x48]",
            call(e, 0x37E890), "[esp + 0x4c]", "mulss xmm3, xmm3", "comiss xmm3, xmm6",
            "comiss xmm4, xmm5", "comiss xmm0, xmm4", "mov al, 1")
    ordered(e.code(0x3FF4B0, 56), "[eax + 0xe8]", "[eax + 0xec]", "[eax + 0xe4]", "mov eax, 1")
    for offset in (0xE8,0xEC,0xE4):
        ordered(e.code(e.ptr(0x1098260+offset), 3), "xor al, al", "ret ")
    scale = next(i for i in body if i.mnemonic=="mulss")
    factor = struct.unpack_from("<f",e.data,e.filepos(scale.operands[1].mem.disp))[0]
    check(math.isclose(factor,0.65,rel_tol=1e-6), "ordinary soldier query scale")
    return {"queryType": 3, "radiusField": 12, "heightField": 16, "radiusScale": round(factor,2),
            "scope": "ordinary soldier in the individual obstruction query, initial dimensions only"}


def line_of_fire(e):
    # An individual FIRE_STATE invokes a virtual handler. Its first test
    # branches around projectile dispatch and the later timer setup on failure.
    states = e.state_table(0x1097BF8, 11, 11)
    ordered(e.code(states["FIRE_STATE"][1], 24), "[eax + 0x64]", "call edx")
    handler = e.ptr(0x1097BF8+0x64)
    ordered(e.code(handler, 355), call(e, 0x4123E0), "cmp al, 1", branch(e, "jne", 0x412C29),
            call(e, 0x2AC660), "cmp al, 1", branch(e, "jne", 0x412C29),
            "add esi, 0xcc", call(e, 0x3FD5A0), "movss dword ptr [esp], xmm0", "call edx")
    ordered(e.code(0x412C29, 20), "pop edi", "ret ")
    # The two endpoints include an entity-local position transformed by facing.
    ordered(e.code(0x4123E0, 225), call(e, 0x382990), "add edi, 0xc4", call(e, 0x3FBAF0),
            "call edx", "[esp + 0x4c], 0x408", "lea ecx, [esp + 0x2c]", call(e, 0x3FAE20))
    ordered(e.code(e.ptr(0x1098260+0xC4), 414), "[eax + 0x74]", "[eax + 0x78]",
            "[edi + 0x64]", "fsincos ", "[edi + 0x48]", "[edi + 0x4c]", "[edi + 0x50]")
    # Check alliance identity by following the registered allied-unit query,
    # then the army -> alliance input to the soldier and base constructors.
    check(e.ptr(0xFDC9D1) == 0x1B1060 and e.string(e.word(0xFDC9D6)) == "BattleUnitIsAllied",
          "allied condition")
    allied = e.code(0x1B1060, 210)
    check("LocalAllianceIndex" in e.literals(allied, "mov"), "local alliance index")
    ordered(allied, "[eax + 0x160]", "[eax + 0xd8]", "[eax + 0x10]", "cmp dword ptr")
    ordered(e.code(0x1C4B78, 45), "[esp + 0x64]", "[ebp + 0x160], ecx")
    ordered(e.code(0x1C5197, 60), "push ebx", "[esp + 0x68]", "mov esi, dword ptr [ecx + 0xd8]",
            "push ebp", "push esi", "push edi", call(e, 0x3F1C10))
    ordered(e.code(0x3F1C10, 250), "mov edi, dword ptr [esp + 0x2c]", "mov ecx, edi",
            "mov edx, edi", call(e, 0x3AFA60))
    ordered(e.code(0x3AFA60, 82), "push ecx", "push edx", "push esi", call(e, 0x388CB0))
    ordered(e.code(0x388CB0, 269), "mov edx, dword ptr [ebp + 0x10]", "lea eax, [esi + 0x30]",
            "push edx", call(e, 0x37F1D0))
    ordered(e.code(0x37F1D0, 84), "mov edx, dword ptr [esp + 4]", "[eax + 0x14], edx")
    # On a fresh spatial query the mask is 8 | 0x400. The bit-one path exists
    # in the shared code but this caller does not enable it.
    fresh = e.code(0x3FB266, 313)
    skip = branch(e, "jne", 0x3FB9E2)
    reject = branch(e, "je", 0x3FBA0B)
    ordered(fresh, "[esi + 0x20]", "push edx", call(e, 0x1BC8E0),
            "cmp dword ptr [eax], 1", "test byte ptr [esi + 0x20], 1",
            "cmp dword ptr [eax], 8", "test byte ptr [esi + 0x20], 8",
            "[eax + 0xc]", "cmp eax, ebx", branch(e, "je", 0x3FB9E2),
            "[eax + 0x44]", "cmp edx, dword ptr [ebx + 0x44]", skip,
            "cmp byte ptr [eax + 0xf0], 1", skip, "[edx + 0x18]", "call eax",
            reject, "[edx + 0x88]", "call eax", reject,
            "[eax + 0x620]", "[eax + 0x624]", "cmp ebx, dword ptr [eax]",
            "mov byte ptr [esp + 0x1b], 1", "cmp byte ptr [esp + 0x1b], 0", reject)
    # The ordinary soldier implementation returns itself, then null, so
    # this type cannot take the exception for an associated member.
    ordered(e.code(e.ptr(0x1098260+0x18), 4), "mov eax, ecx", "ret ")
    ordered(e.code(e.ptr(0x1098260+0x88), 4), "xor eax, eax", "ret ")
    ordered(e.code(0x3FB9BD, 40), "cmp dword ptr [eax], 0x400", "[esi + 0x20], 0x400",
            "[esi + 0x18]", "[esi + 0x1c]", branch(e, "jne", 0x3FBA62))
    ordered(e.code(0x3FBA0B, 134), "[ebx + 0x47c], edx", "[ecx + 0x48]", "[ecx + 0x4c]",
            "[ecx + 0x50]", "[ecx + 0x54]", "[ebx + 0x48c]", branch(e, "jmp", 0x3FBAA0))
    ordered(e.code(0x3FBAA0, 75), "cmp dword ptr [ebx + 0x47c], eax", branch(e, "je", 0x3FBABF),
            branch(e, "jmp", 0x3FB1B4), "mov al, 1", "ret 8")
    ordered(e.code(0x3FB1B4, 26), "xor al, al", "ret 8")
    # A cached entity result invalidates when position or vertical extent changes.
    ordered(e.code(0x3FB00E, 165), "[esi + 0x48]", "[ebx + 0x480]", "[esi + 0x4c]",
            "[ebx + 0x484]", "[esi + 0x50]", "[ebx + 0x488]", "[esi + 0x54]",
            "[ebx + 0x48c]", branch(e, "jp", 0x3FB1F7))
    return {"stage": "individual FIRE_STATE before release", "queryMask": 0x408,
            "freshHit8": "skip self and other alliances, eligible allied hits can prevent release",
            "freshHit1024": "two target exclusions, exact object class unconfirmed",
            "cachedEntity": "position and vertical extent checked again",
            "unverified": ["kneeling changes hit shape", "exact terrain classes", "subsequent projectile collisions"]}


def reload_timer(e, prior):
    # DB projectile field 23 -> compiled projectile -> timer input.
    ordered(e.code(0xC4B280, 589), "fld dword ptr [ebx + 0x58]", "[ebp + 0x64]",
            "mov edx, dword ptr [ebx + 0x5c]", "mov dword ptr [ebp + 0x68], edx",
            "mov eax, dword ptr [ebx + 0x60]", "[ebp + 0x6c], eax")
    # Trace the actual field registrations. The loader converts floats to
    # integers by truncating toward zero. The modifier is added to a score.
    register = e.code(0xC3F0F5, 184)
    fields = {}
    for i, op in enumerate(register):
        if op.mnemonic == "lea" and op.op_str.find("[edi +") >= 0:
            key = e.string(register[i-1].operands[0].imm)
            check(e.jumps(register[i:i+3]) == [0xC58140], key)
            fields[op.operands[1].mem.disp] = key
    check(fields[0x1784] == "fire_and_advance_reload_modifier" and
          fields[0x1868] == "fire_on_walls_reload_modifier", "special reload paths")
    ordered(e.code(0xC58140, 170), "cvttss2si edx, dword ptr [eax + 4]")
    ordered(e.code(0x3FD5A0, 192), "cvtsi2ss xmm0, dword ptr [eax + 0x68]",
            "movss dword ptr [esp + 0xc], xmm0", "mov esi, dword ptr [eax + 0xd0]",
            "cmp dword ptr [ecx + 0xce0], 7", "add eax, 0x1784", "add esi, dword ptr [eax + 0x48]",
            "[edx + 0x1f1]", "add eax, 0x1868", branch(e, "jmp", 0x3FD708))
    check(e.ptr(0x3FD8D0+12) == 0x3FD70F, "column skips drill adjustment")
    ordered(e.code(0x3FD67F, 24), "sub eax, 1", "cmp eax, 4", branch(e, "ja", 0x3FD70F))
    ordered(e.code(0x3FD708, 12), "add esi, dword ptr [eax + 0x48]")
    # There are additional environmental and unit terms before these clamps.
    tail = e.code(0x3FD854, 124)
    ordered(tail, "test esi, esi", "[esp + 0x10], 0", "lea eax, [esp + 8]", "jg ",
            "lea eax, [esp + 0x10]", "mov eax, dword ptr [eax]", "xorps xmm1, xmm1",
            "mov ecx, 0x96", "sub ecx, eax", "cvtsi2ss xmm0, ecx", "mulss xmm0,",
            "comiss xmm0, xmm1", "ja ", "movss xmm0, dword ptr [eax]",
            "mulss xmm0, dword ptr [esp + 0xc]", "movss xmm1,", "comiss xmm0, xmm1",
            "ja ", "movss xmm0, dword ptr [eax]", "ret ")
    factors = [struct.unpack_from("<f", e.data, e.filepos(i.operands[1].mem.disp))[0]
               for i in tail if i.mnemonic in ("mulss","movss") and "ptr [0x" in i.op_str]
    check(len(factors) == 2 and math.isclose(factors[0], 0.01, rel_tol=1e-6) and
          factors[1] == 1, "timer factors")
    # Entity setter, per-update decrement, and reload completion share one float.
    ordered(e.code(e.ptr(0x1098260+0xCC), 18), "[esp + 4]", "[ecx + 0x350], xmm0", "ret 4")
    ordered(e.code(e.ptr(0x1098260+0xC8), 62), "[ecx + 0x350]", "subss ", "comiss ",
            "ja ", "fstp dword ptr [ecx + 0x350]")
    ready = e.code(e.ptr(0x1098260+0xD8), 27)
    ordered(ready, "[ecx + 0x350]", "comiss ", "ja ", "mov eax, 1", "ret ", "xor eax, eax")
    check(e.word(e.filepos(ready[1].operands[1].mem.disp)) == 0, "ready at zero")
    reload_update = e.state_table(0x1097BF8, 11, 11)["RELOAD_STATE"][0]
    ordered(e.code(reload_update, 64), "[eax + 0xd8]", "call edx", "test al, al", "je ",
            "[eax + 0x30]", "call edx")
    keys = prior["shooting"]["reloadKeysByDrillID"]
    return {"projectileField": 23, "scoreIntercept": 150, "scale": 0.01, "floor": 1,
            "byDrill": {name: keys.get(i) for i, name in enumerate(prior["drills"])},
            "advance": fields[0x1784], "walls": fields[0x1868],
            "scope": "raw timer, no claim about time to next discharge"}


def orders(e):
    # The fifth HUD choice is considered after light infantry. The selection
    # walker checks the ability list on each participating unit, not just one.
    buttons = e.code(0xD2830, 634)
    labels = e.literals(buttons, "push")
    check(labels[-2:] == ["light_infantry_behaviour", "fire_and_advance"], "last button candidates")
    ordered(buttons, "xor edi, edi", "[esp + 0x40], 0xd", "[esp + 0x40], 0xe",
            "[esp + 0x40], 0xf", "[esp + 0x40], 0x10", "[esp + 0x2c], 0x11",
            "[edi + 4]", call(e, 0xD50B0), "[edi + 7]", call(e, 0xD50B0))
    ordered(e.code(0xD50B0, 315), "cmp dword ptr [eax], 0x11", "ja ", "[ebp + 0x144]",
            "[ebp + 0x140]", "cmp dword ptr [eax], edi", "je ", "ret 0x10",
            call(e, 0x1CBF50), "[ebp + 0xce0]", "add ebx, 1", "cmp ebx,", "jb ",
            "[esi + 4], 4", "[esi + 4], 2", "[esi + 4], 1")
    ordered(e.code(0x1CC05C, 15), "cmp edi, 7", "jne ", branch(e, "jmp", 0x1CA260))
    ordered(e.code(0x1CA260, 76), "[ecx + 0xce8]", "[edx + 8], 0x13", "[edx + 8], 0x14",
            "[ecx + 0xcd0]", call(e, 0x1C7820), "[ecx + 0xf4]", "[ecx + 0xd34]", "ja ")
    # The same mounted predicate is called on the SHOOTER in the ordinary
    # selector. The target case was checked separately by audit.py.
    ordered(e.code(0x1C7820, 58), "[ecx + 0x24]", "[eax + 0xc]", "test eax, eax",
            "mov edx, 0xf", "je ", "cmp eax, 5", "je ", "cmp eax, 3", "jne ",
            "[ecx + 0xce0], edx", "je ", "[ecx + 0xce0], edx", "je ", "mov eax, 1", "ret ",
            "xor eax, eax", "ret ")
    ordered(e.code(0x1F30F9, 42), call(e, 0x1C7820), "test al, al", branch(e, "jne", 0x1F30CC))
    ordered(e.code(0xDCF10, 112), call(e, 0xA10A20), "cmp byte ptr", "je ", "push 0x47",
            call(e, 0xD34C0), "push 0x48", call(e, 0xD34C0))
    ordered(e.code(0xDC710, 135), "push 4", call(e, 0xA10A20), "push 5", "push 6", call(e, 0xD34C0))
    # Index zero skips the individual advance loop. The formation reference
    # itself advances even on the zero case. An earlier reform may move the line.
    ordered(e.code(0x1FCDC0, 195), "xor eax, eax", "[esi + 0x3c], eax", "[edi + 0x624]",
            "[edx + 0x2c]", "call eax", "add eax, 1", "[esi + 0x40], eax")
    ordered(e.code(0x1FD370, 673), "cmp dword ptr [esi + 0x3c], 0", branch(e, "jbe", 0x1FD600),
            "[ebx + 0x1f0]", "[esi + 0x64]", "cmp edx, dword ptr [esi + 0x3c]", "jne ",
            call(e, 0x398FF0), call(e, 0x3F66F0), call(e, 0x1FD8E0))
    ordered(e.code(0x1FD8E0, 223), "[eax + 0x268]", "[edi + 0x50]", "addss ", "addss ",
            call(e, 0x398FF0), "mov dword ptr [esi], ecx")
    ordered(e.code(0x1FD610, 473), "[eax + 0x1f0]", "[edi + 0x3c]", call(e, 0x3779F0),
            call(e, 0x213390), call(e, 0x3F6D10))
    # Rank action has a distinct follow-up for earlier groups. The final
    # group does not get that same order. Link the stance input through copies.
    wait = e.ptr(e.filepos(e.getter(e.ptr(0x1084E38+16*4))))
    check(e.string(e.getter(e.ptr(wait+16))) == "WAIT_FOR_GROUP_FIRE_COMPLETED_STATE", "group wait")
    check(0x1FE0F0 in e.jumps(e.code(e.ptr(wait+12), 30)), "post-group callback")
    ordered(e.code(0x1FE0F0, 80), "[esi + 0x38]", "sub eax, 1", "[esi + 0x40]", "je ",
            "[eax + 0x1f0]", "[esi + 0x48]", "[esi + 0x40]", "jne ", "push 1",
            "[edx + 0x5c]", "call eax")
    ordered(e.code(e.ptr(0x1084E38+0x5C), 82), "[ecx + 0x44]", "[ecx + 0x38]", "sub ecx, 1",
            "jae ", "push 1", "push 1", "mov edx, 4", call(e, 0x1B5040), call(e, 0x3F6D10))
    ordered(e.code(0x1B5040, 88), "[eax + 0x20], edx", "[esp + 4]", "[eax + 0x24], edx")
    for src in (0x382CA0, 0x2B4A70):
        ordered(e.code(src, 128), "[ecx + 0x24]", "[eax + 0x24]")
    ordered(e.code(0x382DE0, 219), "[esi + 0x44]", "[eax + 0xce0], 4", "[esi + 0x40]",
            "cmp eax, 4", branch(e, "je", 0x382E59), "mov edx, 1", "[esp + 0x24], edx")
    return {"hudOrder": "fire_and_advance", "selectionCheck": "per participating unit",
            "advance": "row zero skips individual step, later rows can move, reference progresses",
            "rank": "distinct stance request for an earlier firing group, final group excluded",
            "mountedShooter": "also checked before reading the configured drill",
            "collisionShapeAfterKneeling": "unverified"}


def study(file):
    prior = audit(file)
    e = Empire(file)
    return {"build": BUILD, "volleyFlag": volley_flag(e), "body": body_geometry(e),
            "lineOfFire": line_of_fire(e), "timer": reload_timer(e, prior),
            "orders": orders(e)}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("file", type=Path, nargs="?", default=DEFAULT)
    result = study(parser.parse_args().file)
    output = HERE.parent/"logs"/"mechanics.json"
    output.parent.mkdir(exist_ok=True)
    output.write_text(json.dumps(result, indent=2)+"\n", encoding="utf8")
    print("Checked volley flag, individual fire eligibility, allied obstruction and reload timing.")
    print("Read-only study:", output)
