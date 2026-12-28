"""Build-specific, read-only checks of firing waits and formation geometry."""
from __future__ import annotations

import argparse
import math
from pathlib import Path
import struct

from audit import DEFAULT, Empire, audit, check, ordered
from mechanics import body_geometry, volley_flag

ATTACK = 0x1084AF8
VOLLEY = 0x1082C74
RANK = 0x1084E38
PLATOON = (0x1084F08, 0x1084F68, 0x1084FC8)


def branch(e, op, position):
    return op + " " + hex(e.address(position))


def points(e, start, length, destination):
    check(destination in e.jumps(e.code(start, length)), f"call at {start:x}")


def constant(e, ins):
    return struct.unpack_from("<f", e.data, e.filepos(ins.operands[-1].mem.disp))[0]


def pending_actions(e):
    """Compare a full-list turn, a current-group wait and a per-soldier skip."""
    attack = e.state_table(ATTACK, 12, 11)
    groups = e.state_table(RANK, 12, 7)
    check(attack["TURN_ENTITIES_TO_FACE_STATE"] == (0x1F1240, 0x1F1220), "turn callbacks")
    points(e, 0x1F1220, 32, 0x1F2A20)
    ordered(e.code(0x1F2A62, 66), "[eax + 0x18]", "[eax + 0x1c]", "[ecx + esi*4]",
            "[edi + 0x154]", "[eax + 0xbc]", "call eax", "add esi, 1", branch(e, "jb", 0x1F2A70))
    ordered(e.code(0x1F1240, 48), "mov edi, dword ptr [esi + 4]", branch(e, "call", 0x1E99E0),
            "test al, al", branch(e, "je", 0x1F126B), "[eax + 0x4c]", "call edx", "xor eax, eax")
    check(list(attack)[0x4C // 4 - 12] == "FIRE_STATE", "turn to fire")
    # One soldier turn implementation puts a pending order into the active slot.
    # Its other branch is outside the model. The completion bit can change later.
    turn = e.ptr(0x1098260 + 0xBC)
    ordered(e.code(turn, 132), "add esi, 0x2b8", "[esi + 0x8f]", "lea eax, [esi + 8]",
            "push eax", "mov ecx, esi", branch(e, "call", 0x3835F0))
    ordered(e.code(0x3835F0, 64), branch(e, "call", 0x415BF0), "mov dword ptr [esi], " + hex(e.address(0x1094AE8)))
    ordered(e.code(0x415BF0, 85), "xor edx, edx", "[eax + 0x10], dl", "[ecx + 0x8f], 1")
    check(0x2B8 + 0x8F == 0x347 and 0x2B8 + 8 == 0x2C0 and 0x2C0 + 0x10 == 0x2D0, "order flags")
    ordered(e.code(e.ptr(0x1094AE8 + 8), 26), "[ecx + 0xc]", "[eax + 0x9c]", "[eax + 0xc]",
            "[ecx + 0x10], al", "mov al, 1", "[ecx + 0x10], al")
    # This method accepts some nonzero states even with an unfinished order.
    exc = e.code(e.ptr(0x1094AE8 + 0x24), 36)
    ordered(exc, "add eax, -1", "cmp eax, 0x12", branch(e, "ja", 0x415CDF),
            "movzx eax, byte ptr", "jmp dword ptr", "mov al, 1", "xor al, al")
    offsets = e.filepos(exc[4].operands[1].mem.disp)
    labels = e.filepos(exc[5].operands[0].mem.disp)
    jumps = [e.ptr(labels + 4 * e.data[offsets + k]) for k in range(19)]
    check(set(jumps) == {0x415CDA, 0x415CDF} and jumps.count(0x415CDA) == 7, "exception list")

    check(groups["WAIT_FOR_GROUP_ALL_LOADED_AND_READY_STATE"][0] == 0x1F1990, "readiness state")
    ordered(e.code(0x1F1990, 45), branch(e, "call", 0x1FDC10), "test al, al", branch(e, "je", 0x1F19B6),
            "[eax + 0x3c]", "call edx", "xor eax, eax")
    check(list(groups)[3] == "ORDER_GROUP_FIRE_STATE", "next firing state")
    ordered(e.code(0x1FDC10, 40), "[eax + 0x18]", "[eax + 0x1c]", "[eax + esi*4]", "[eax + 0x1f0]",
            "[edi + 0x48]", "[edx + ecx*4]", "[edi + 0x40]", branch(e, "jne", 0x1FDC6B))

    # The two waits fail on the first blocker. In volley collection the same
    # two false branches advance the candidate index and bypass insertion.
    for base, length, advance, reject in [(0x1E9A02, 52, 0x1E9A36, 0x1E9A4E),
                                          (0x1FDC37, 52, 0x1FDC6B, 0x1FDC7A),
                                          (0x1FF29D, 64, 0x1FF2DD, 0x1FF370)]:
        ordered(e.code(base, length), "+ 0x347], bl", branch(e, "jne", advance),
                "+ 0x2d0], bl", branch(e, "je", advance), "+ 0x210]", "test ", branch(e, "je", reject),
                "+ 0x347], bl", branch(e, "jne", advance), "+ 0x2c0]", "+ 0x24]", "call ",
                "test al, al", branch(e, "je", reject))
    ordered(e.code(0x1E99E0, 118), "[edi + 0x18]", "[edi + 0x1c]", "mov bl, 1",
            "add esi, 4", branch(e, "jne", 0x1E9A00), "mov al, bl", "ret ", "xor al, al", "ret ")
    ordered(e.code(0x1FDC10, 111), "xor esi, esi", "lea ebx, [esi + 1]", "add esi, ebx",
            branch(e, "jb", 0x1FDC20), "mov al, bl", "ret ", "xor al, al", "ret ")
    ordered(e.code(0x1FF260, 295), branch(e, "call", 0x1FF740), "xor ebp, ebp", "lea ebx, [ebp + 1]",
            "push esi", branch(e, "call", 0x3779F0), "add ebp, ebx", branch(e, "jb", 0x1FF290))
    # A distinct registered wait uses the reload countdown in group zero.
    # Registration does not show it runs on the normal group advance.
    points(e, groups["WAIT_FOR_FIRST_GROUP_LOADED_STATE"][0], 48, 0x1FDD30)
    ordered(e.code(0x1FDD30, 70), "[ecx + 0x1f0]", "[edi + 0x48]", "[eax + edx*4], 0",
            branch(e, "jne", 0x1FDD63), "[edx + 0xd8]", "call eax", branch(e, "je", 0x1FDD72))
    timer = e.code(e.ptr(0x1098260 + 0xD8), 27)
    ordered(timer, "[ecx + 0x350]", "comiss ", "ja ", "mov eax, 1", "xor eax, eax")
    check(constant(e, timer[1]) == 0, "reload predicate")


def spacing(e):
    """Connect the two land pitches to the default rectangular row calculation."""
    check("unit_stats_land_tables" in e.literals(e.code(0xBC1C60, 88), "mov"), "land table")
    tail = e.code(0xBC137C, 0xBC1C30 - 0xBC137C)
    fields = [op.operands[0].mem.disp for op in tail if op.mnemonic in ("mov", "fstp", "lea")
              and op.op_str.startswith(("byte ptr [ebp +", "dword ptr [ebp +"))]
    check(fields == [*range(0xBC, 0xD8, 4), 0xDC, *range(0xE0, 0xEE), 0xF0, 0xF4, 0xF8,
                     *range(0xFC, 0x10A)], "land fields from 44 onward")
    ordered(e.code(0xBC317F, 58), "[ebx + 0xbc]", "[esi + 0x84]", "[ebx + 0xc0]", "[esi + 0x88]")
    ordered(e.code(0x1C4D2B, 45), "[edi]", "[eax + 0x84]", "[ebp + 0x264]", "[edi]",
            "[eax + 0x88]", "[ebp + 0x268]")
    # Initial extent is twice the selected maximum member measurement.
    for begin, length in [(0x1C51FC, 40), (0x1C5393, 40), (0x1C54A5, 45)]:
        ordered(e.code(begin, length), "+ 0x58]", "[ebp + 0x260]", "comiss xmm1, xmm0",
                "lea eax, [ebp + 0x260]", "ja ", "fld dword ptr", "fstp dword ptr [eax]")
    scale = e.code(0x1C5560, 39)
    ordered(scale, "[ebp + 0x260]", "mulss ", "[ebp + 0x26c]", "[ebp + 0x270]", branch(e, "call", 0x1C8050))
    check(constant(e, scale[1]) == 2, "extent multiplier")
    for caller, length, target in [(0x1C8050, 256, 0x1C7FF0), (0x1C7FF0, 82, 0x20DF30),
                                   (0x20DFAB, 14, 0x1E8AD0)]:
        points(e, caller, length, target)
    ordered(e.code(0x1E8AD0, 358), "[edi + 0x50c], eax", "eax, dword ptr [edi + 0x50c]",
            "[eax + 0x268]", "[eax + 0x264]", "[eax + 0x270]", "[eax + 0x26c]",
            "fxch st(3)", "fstp dword ptr [esp + 0xc]", "fxch st(1)", "fstp dword ptr [esp + 8]",
            "fstp dword ptr [esp + 4]", "fstp dword ptr [esp]", branch(e, "call", 0x1E9420))
    index = e.code(0x1E9420, 52)[-1]
    check(e.ptr(e.filepos(index.operands[0].mem.disp)) == 0x1E9454, "rectangular layout")
    ordered(e.code(0x1E9454, 71), "[esp + 0x20]", "xmm0, dword ptr [esp + 0x14]",
            "sub esp, 0xc", "[esp + 8]", "[esp + 0x28]", "[esp + 4]", "[esp + 0x24]",
            "fstp dword ptr [esp]", branch(e, "call", 0x3E3DE0))
    ordered(e.code(0x3E3DE0, 88), "[eax + 8], xmm0", "[esp + 0x14]", "[eax + 0xc], xmm0",
            "[esp + 0x18]", "[eax + 0x10], xmm0", "[esp + 0x1c]", "[eax + 0x14], xmm0")
    ordered(e.code(e.ptr(0x1097290 + 0x10), 54), "[ecx + 0x10]", "[esp + 4]", "[esp + 4]",
            "[ecx + 8]", "fstp dword ptr [esp]", branch(e, "call", 0x3E4380),
            "cmp eax, dword ptr [esp + 8]", "jb ", "mov eax, dword ptr [eax]")
    formula = e.code(0x3E4380, 108)
    ordered(formula, "addss xmm0,", "subss xmm0, dword ptr [ebp + 8]", "divss xmm0, dword ptr [ebp + 0xc]",
            "fist ", "fisub ", "test ecx, ecx", "js ", "add edx, 0x7fffffff", "sbb eax, 0", "add eax, 1",
            "cmp eax, 1", "jb ", "mov eax, dword ptr [eax]")
    check(math.isclose(constant(e, formula[2]), .001, rel_tol=1e-6), "width adjustment")


def rank_cycle(e):
    """Follow the rank-only final-group balance comparison to the end state."""
    groups = e.state_table(RANK, 12, 7)
    check(groups["ADVANCE_GROUP_STATE"] == (0x1F1AE0, 0x1F1A90), "advance callbacks")
    check(e.ptr(RANK + 4) == 0x1FE180 and e.ptr(RANK + 0x50) == 0x1FE3D0, "rank methods")
    ordered(e.code(0x1FE1E0, 273), "[edi + 0x18]", "[edi + 0x624]", "add eax, -1",
            "[edx + 0x2c]", "call eax", "add eax, 1", "cmp eax, 3", "ja ", "mov eax, dword ptr [eax]",
            "mov dword ptr [esp + 0x3c], eax", branch(e, "call", 0x1FDA80),
            "[ebx + 0x18], " + hex(e.address(0x1084EF8)), "[edi + 0x624]",
            "[edx + 0x10]", "call eax", "[ebx + 0x54], eax")
    ordered(e.code(0x1FDA80, 122), "lea edi, [ebp + 0x24]", "mov ecx, 7", "rep movsd",
            "mov dword ptr [ebp + 0x40], ebx")
    ordered(e.code(0x1FE140, 60), "[ecx + 0x1f0]", "[edi + 0x48]", "lea ebx, [eax + edx*4]",
            "[edx + 0x50]", "push esi", "call eax", "mov dword ptr [ebx], eax", "add esi, 1")
    ordered(e.code(0x1FE3D0, 47), "[eax + 0x18]", "[eax + 0x624]", "[eax + 0x2f8]",
            "[eax + 0x24]", "[eax + 0x2c]", "push edx", "[esp + 8]", "push edx", "call eax")
    # Layout zero derives rank membership by integer division. volley_window
    # in audit.py independently checks that the width calculation is shared.
    row = e.code(e.ptr(0x1097290 + 0x2C), 67)
    ordered(row, branch(e, "call", 0x3E4380), "cmp esi, eax", "jb ", "mov eax, dword ptr [esp + 4]",
            "xor edx, edx", "div dword ptr [ecx]")
    ordered(e.code(0x1F1A90, 32), "add dword ptr [eax + 0x28], 1", "add dword ptr [eax + 0x40], 1")
    end = e.getter(e.ptr(0x1084EF8 + 8))
    ordered(e.code(0x1F1AE0, 51), "[eax + 0x4c]", "call edx", "test al, al", branch(e, "je", 0x1F1B06),
            "mov eax, " + hex(end), "ret ", "[eax + 0x38]", "call edx")
    check(list(groups)[2] == "WAIT_FOR_GROUP_ALL_LOADED_AND_READY_STATE", "continue state")
    ordered(e.code(0x1FE180, 87), branch(e, "call", 0x99F030), "test al, al", "sete cl", "[edi + 0xc], cl")
    ordered(e.code(0x99F030, 68), "[eax + 0xc]", "call edx", "[esi + 4], edi", "[eax + 4]", "call edx",
            "mov al, 1", "ret ", "[esi]", "[eax + 8]", "call edx", "cmp dword ptr [esi + 4], eax", "xor al, al")
    check(e.ptr(RANK + 0x4C) == 0x1FE330, "rank cycle check")
    check(all(e.ptr(t + 0x4C) != 0x1FE330 for t in PLATOON), "do not generalize to platoons")
    # The three group counters are stack locals. Popping EDI moves the last
    # two counters one slot down before the second non-empty test.
    fail = 0x1FE3B9
    ordered(e.code(0x1FE330, 145), "[ecx + 0x40]", "cmp eax, dword ptr [ecx + 0x38]", branch(e, "jne", fail),
            "[esi + 0x18]", "[ecx + 0x54]", "cmp edx, eax", branch(e, "jbe", fail), "shr eax, 1",
            "mov ebx, eax", "push edi", "[ecx + 0x48]", "[esi + 0x1c]", "[eax + 0x1f0]",
            "[edi + eax*4]", "cmp eax, 3", branch(e, "jae", 0x1FE38A), "add dword ptr [esp + eax*4 + 0xc], 1",
            branch(e, "jne", 0x1FE371), "mov ecx, dword ptr [esp + 0x10]", "test ecx, ecx", "pop edi",
            branch(e, "je", fail), "mov eax, dword ptr [esp + 0x10]", "test eax, eax", branch(e, "je", fail),
            "cmp dword ptr [esp + 8], ebx", branch(e, "jae", 0x1FE3B1), "mov al, 1",
            "cmp ecx, ebx", branch(e, "jb", 0x1FE3A9), "cmp eax, ebx", branch(e, "jb", 0x1FE3A9), "xor al, al")


def volley_quorum(e, prior):
    issue = e.code(e.ptr(VOLLEY + 0x38), 795)
    check(e.ptr(VOLLEY + 0x30) == 0x1FF260, "volley collector")
    ordered(issue, "[edi + 4]", "[eax + 0x18]", "fild ", "fmul ", "fstp ", "fld ", "fistp ",
            "mov ebp, 1", "cmp eax, ebp", "lea eax, [esp + 0x18]", "jb ", "lea eax, [esp + 0x14]",
            "mov esi, dword ptr [eax]", "[edx + 0x30]", "push ", "call eax", "], esi",
            branch(e, "jb", 0x1FFB41), branch(e, "call", 0x213390), branch(e, "call", 0x3F6D10))
    container = e.code(0x1FF904, 5)[0].operands[0].imm
    count = e.code(0x1FF90D, 6)[0].operands[0].mem.disp
    check(count == container + 12, "same candidate vector")
    ordered(e.code(0x377A88, 20), "[edi + 0xc]", "[edi + 0x10]", "[edx + ecx*4], eax", "[edi + 0xc], 1")
    factor = constant(e, next(op for op in issue if op.mnemonic == "fmul"))
    check(math.isclose(factor, 0.025, rel_tol=1e-6), "volley candidate proportion")
    # This is an offset to the individual AIM_STATE comparison, independent of
    # the reload clock. audit.shooting checks the shared copies and comparison.
    ordered(issue, "imul eax, eax, 0x343fd", "add eax, 0x269ec3", "shr eax, 0x10", "cvtsi2ss xmm0, eax",
            "mulss xmm0,", "mulss xmm0,", "movss dword ptr [esp + 0x54], xmm0",
            "lea edx, [esp + 0x28]", "push edx", branch(e, "call", 0x3F6D10), branch(e, "jne", 0x1FFA00))
    constants = [constant(e, op) for op in issue if op.mnemonic == "mulss" and "xmm0, dword ptr [0x" in op.op_str]
    check(len(constants) == 2 and math.isclose(65535 * math.prod(constants), 0.5, abs_tol=1e-6),
          "per-soldier volley aim offset")
    for table in (RANK, *PLATOON):
        ordered(e.code(e.ptr(table + 0x58), 174), "lea eax, [esp]", "xorps xmm0, xmm0",
                "movss dword ptr [esp + 0x2c], xmm0", branch(e, "call", 0x3F6D10))
    check(prior["shooting"]["massAimVariationRawMax"] == 0.4, "mass fire offset")


def study(file):
    prior = audit(file)
    e = Empire(file)
    volley_flag(e)
    check(body_geometry(e)["radiusField"] == 12, "member measurement")
    pending_actions(e)
    spacing(e)
    rank_cycle(e)
    volley_quorum(e, prior)
    return ("Verified turn, group and volley waits, land field 44 and rectangular file capacity, "
            "the rank-only half-width condition, "
            "the 2.5% candidate test and aim offsets on six drill paths. No runtime timing inferred.")


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("file", type=Path, nargs="?", default=DEFAULT)
    print(study(cli.parse_args().file))
