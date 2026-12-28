"""Read-only, build-specific study of the land firing path. No game code runs."""
from __future__ import annotations

import argparse
import hashlib
import json
import math
from pathlib import Path
import struct

from capstone import Cs, CS_ARCH_X86, CS_MODE_32
from capstone.x86_const import X86_OP_IMM, X86_OP_MEM


HERE = Path(__file__).resolve().parent
DEFAULT = Path(r"C:\Program Files (x86)\Steam\steamapps\common\Empire Total War\Empire.exe")
BUILD = "aaf070b108bb3f320300b16696272061d2a85f574f5a7d54c0f988da2e9614a2"


def check(condition, label):
    if not condition:
        raise ValueError("Unverified Empire layout: " + label)


class Empire:
    """Offsets here are file positions in one known PE32 build, never process addresses."""

    def __init__(self, file):
        self.data = Path(file).read_bytes()
        check(hashlib.sha256(self.data).hexdigest() == BUILD, "unsupported file hash")
        pe = self.word(60)
        check(self.data[pe:pe+6] == b"PE\0\0L\x01" and self.half(pe+24) == 267, "PE32")
        self.base = self.word(pe+52)
        first = pe + 24 + self.half(pe+20)
        self.sections = {}
        for i in range(first, first+40*self.half(pe+6), 40):
            name = self.data[i:i+8].rstrip(b"\0")
            if name in (b".text", b".rdata", b".data"):
                self.sections[name] = (self.base+self.word(i+12), self.word(i+20), self.word(i+16))
        check(len(self.sections) == 3, "code and data sections")
        self.decoder = Cs(CS_ARCH_X86, CS_MODE_32)
        self.decoder.detail = True

    def word(self, pos):
        return struct.unpack_from("<I", self.data, pos)[0]

    def half(self, pos):
        return struct.unpack_from("<H", self.data, pos)[0]

    def address(self, pos):
        return next(start+pos-off for start, off, size in self.sections.values()
                    if off <= pos < off+size)

    def filepos(self, addr):
        return next(off+addr-start for start, off, size in self.sections.values()
                    if start <= addr < start+size)

    def ptr(self, pos):
        return self.filepos(self.word(pos))

    def string(self, addr):
        pos = self.filepos(addr)
        return self.data[pos:self.data.index(0, pos, pos+128)].decode("ascii")

    def code(self, pos, length):
        _, start, size = self.sections[b".text"]
        check(start <= pos < pos+length <= start+size, "code range")
        return list(self.decoder.disasm(self.data[pos:pos+length], self.address(pos)))

    def jumps(self, code, op="call"):
        return [self.filepos(ins.operands[0].imm) for ins in code
                if ins.mnemonic == op and ins.operands[0].type == X86_OP_IMM]

    def literals(self, code, op, dest=None):
        out = []
        for ins in code:
            if ins.mnemonic != op or ins.operands[-1].type != X86_OP_IMM:
                continue
            if dest and not ins.op_str.startswith(dest+", "):
                continue
            addr = ins.operands[-1].imm
            start, _, size = self.sections[b".rdata"]
            if start <= addr < start+size:
                out.append(self.string(addr))
        return out

    def getter(self, pos):
        a, b = self.code(pos, 6)
        check(a.mnemonic == "mov" and a.op_str.startswith("eax, ") and
              a.operands[1].type == X86_OP_IMM and b.mnemonic == "ret", "constant getter")
        return a.operands[1].imm

    def state_table(self, table, first, count):
        # State getter -> descriptor -> callback table -> name and entry handler.
        out = {}
        for index in range(first, first+count):
            getter = self.ptr(table+index*4)
            callbacks = self.ptr(self.filepos(self.getter(getter)))
            name = self.string(self.getter(self.ptr(callbacks+16)))
            check(name.endswith("_STATE") and name not in out, "state name")
            out[name] = (self.ptr(callbacks), self.ptr(callbacks+4))
        return out

    def methods(self, start, count):
        result = {}
        _, lo, size = self.sections[b".text"]
        for i in range(start, start+count*8, 8):
            key = self.string(self.word(i))
            fn = self.ptr(i+4)
            check(key.isidentifier() and key not in result and lo <= fn < lo+size, "binding")
            result[key] = fn
        check(self.data[start+8*count:start+8*count+8] == bytes(8), "binding terminator")
        return result


def ordered(code, *parts):
    """Match landmarks in order without treating constants elsewhere as evidence."""
    remaining = iter(code)
    for p in parts:
        check(any(p in i.mnemonic+" "+i.op_str for i in remaining), p)


def labels(e):
    # Independent name-to-ID and ID-to-name conversions, plus a diagnostic formatter.
    drills = e.literals(e.code(0x1A7950, 127), "mov", "edx")
    reverse = e.literals(e.code(0x1A79D0, 70), "mov", "eax")
    debug = e.literals(e.code(0x61D895, 78), "mov", "eax")
    check(drills == reverse[:-1] == debug[:-1] and len(drills) == 6, "drill names")
    check(drills[0:2] == ["fire_volley", "mass_fire"] and drills[5] == "rank_fire",
          "drill indices")
    # Each successful land category comparison has its own immediate return.
    categories = {}
    for start in [0xBC5340, 0xBC5356, 0xBC5369, 0xBC537F, 0xBC5395, 0xBC53AB]:
        code = e.code(start, 22)
        name = e.string(code[0].operands[1].imm)
        ordered(code, "mov edx,", "call ", "test al, al", "je ", "ret ")
        ret = next(i for i, ins in enumerate(code) if ins.mnemonic == "ret")
        value = code[ret-1]
        if value.mnemonic == "xor" and value.op_str == "eax, eax":
            categories[name] = 0
        else:
            check(value.mnemonic == "mov" and value.operands[1].type == X86_OP_IMM, name)
            categories[name] = value.operands[1].imm
    check(sorted(categories.values()) == list(range(6)), "land category IDs")
    # The category used by the stock advice compares this same two-member path.
    query = e.code(0x1AEE10, 204)
    check(0xBC5340 in e.jumps(query), "category query")
    ordered(query, "[eax + 0x24]", "cmp esi, dword ptr [edx + 0xc]")
    skills = {e.string(e.word(i)): e.word(i+4) for i in range(0x128EA68, 0x128EAF8, 8)}
    check(len(skills) == 18 and skills.get("dismount") == 15 and skills.get("none") == 17,
          "ability IDs")
    return drills, categories, skills


def target_outcome(e, category, ability):
    """Follow the target-only decisions in the decoded graph with two symbolic inputs.

    Stop at the return-zero block or the later shooter checks. The surrounding
    context, soldier simulation and game functions are never executed.
    """
    graph = {e.filepos(i.address): i for i in e.code(0x1F30D9, 32)}
    p = 0x1F30D9
    for _ in range(6):
        if p == 0x1F30CC:
            return "fallback"
        if p == 0x1F30F9:
            return "continue"
        cond = graph[p]
        branch = graph[p+cond.size]
        if cond.mnemonic == "test" and cond.op_str == "edx, edx":
            equal = category == 0
        elif cond.mnemonic == "cmp" and cond.op_str.startswith("edx, "):
            equal = category == cond.operands[1].imm
        else:
            check(cond.mnemonic == "cmp" and cond.op_str.startswith("dword ptr [eax + 0xce0], "),
                  "target state comparison")
            equal = ability == cond.operands[1].imm
        check(branch.mnemonic in ("je", "jne"), "target choice")
        if equal == (branch.mnemonic == "je"):
            p = e.filepos(branch.operands[0].imm)
        else:
            p += cond.size + branch.size
    raise ValueError("Unexpected target path")


def decision(e, categories, skills):
    code = e.code(0x1F30B0, 114)
    ordered(code, "[eax + 4]", "[edi + 0x50c]", "xor eax, eax", "ret ",
            "mov eax, dword ptr [eax + 0x24]", "[eax + 0x24]", "[edx + 0xc]",
            "[ecx + 0x168]", "call ", "[edi + 0x728]", "[ecx + 0x134]", "ret ")
    ordered(e.code(0x1F30CC, 4), "xor eax, eax", "pop edi", "ret ")
    check(e.jumps(code) == [0x1C7820], "shooter check")
    # Both alliance percentage functions inspect the configured drill separately.
    for p in (0x1AD780, 0x1AFE00):
        check(0x1B17A0 in e.jumps(e.code(p, 300)), "alliance reader")
    alliance = e.code(0x1B17A0, 210)
    check(0x1A7950 in e.jumps(alliance), "alliance drill lookup")
    ordered(alliance, "[ebx + 0x144]", "[ebx + 0x140]", "cmp dword ptr [ebx + 0x134], eax")
    outcomes = {}
    for name, cat in categories.items():
        outcomes[name] = {state: target_outcome(e, cat, skills[state]) for state in ["none", "dismount"]}
        for state in skills:
            expected = "fallback" if name in ("cavalry", "dragoons", "cavalry_camels") and state != "dismount" else "continue"
            check(target_outcome(e, cat, skills[state]) == expected, name+" "+state)
    return outcomes


def dispatch(e, drills):
    states = e.state_table(0x1084AF8, 12, 11)
    check(0x1F2AB0 in e.jumps(e.code(states["FIRE_STATE"][1], 31), "jmp"), "fire entry")
    dispatch_code = e.code(0x1F2C19, 65)
    check(e.jumps(dispatch_code)[0] == 0x1F30B0, "selector call")
    ordered(dispatch_code, "mov edx, eax", "cmp edx, 5", "ja ", "jmp dword ptr [edx*4")
    dest = dispatch_code[-1].operands[0]
    check(dest.type == X86_OP_MEM, "dispatch table")
    table = e.filepos(dest.mem.disp)
    # Follow each arm to its constructor. The zero arm shares a tail with
    # the missing-context case. Cross-check each type's virtual drill getter.
    tables = [0x1082C74, 0x1085064, 0x1084F08, 0x1084F68, 0x1084FC8, 0x1084E38]
    for i, vtable in enumerate(tables):
        arm = e.code(e.ptr(table+4*i), 124)
        if i == 0:
            arm = e.code(e.jumps(arm, "jmp")[0], 52)
        ctor = e.jumps(arm)[0 if i == 0 else 1]
        check(any(ins.mnemonic == "mov" and ins.operands[0].type == X86_OP_MEM and
                  ins.operands[1].type == X86_OP_IMM and ins.operands[1].imm == e.address(vtable)
                  for ins in e.code(ctor, 212)), "constructor "+drills[i])
        fn = e.ptr(vtable+44)
        if not i:
            ordered(e.code(fn, 3), "xor eax, eax", "ret ")
        else:
            check(e.getter(fn) == i, "drill getter")
    for p in (0x1F1F7A, 0x1F2F90):
        check(0x1F30B0 in e.jumps(e.code(p, 82)), "additional selector consumer")
    return list(states)


def volley_window(e):
    """Relate the volley candidate bound to the row calculation for one layout."""
    # The shared arm supplies shooter and target separately to the volley action.
    arm = e.code(0x1F2BE8, 49)
    ordered(arm, "[ebx + 0x24]", "mov edi, dword ptr [ebx + 4]", "call ")
    check(e.jumps(arm) == [0x1FF7C0], "volley object")
    table = 0x1082C74
    update, collect, issue = [e.ptr(table+i) for i in (4, 0x30, 0x38)]
    ordered(e.code(update, 920), "[edx + 0x38]", "call eax")
    release = e.code(issue, 795)
    ordered(release, "[edx + 0x30]", "call eax", "cmp dword ptr", "jb ", "call ")
    check(0x213390 in e.jumps(release) and 0x3F6D10 in e.jumps(release), "volley targeting and order")
    candidates = e.code(collect, 297)
    ordered(candidates, "xor ebp, ebp", "mov dword ptr [esp + 0xc], eax", "jbe ",
            "[eax + 0x1c]", "[ecx + ebp*4]", "push esi", "call ", "add ebp, ebx",
            "cmp ebp, dword ptr [esp + 0x14]", "jb ")
    check(e.jumps(candidates) == [0x1FF740, 0x3779F0], "candidate loop")
    bound = e.code(0x1FF740, 119)
    ordered(bound, "[esi + 0x50c]", "[eax + 0x111]", "jne ", "[eax + 0x24]", "[ecx + 0xc]",
            "test ecx, ecx", "je ", "cmp ecx, 5", "je ", "cmp ecx, 3", "jne ",
            "cmp dword ptr [eax + 0xce0], 0xf", "jne ", "[esi + 0x18]", "[esi + 0x624]",
            "[eax + 0x24]", "[eax + 0x10]", "call edx", "cmp esi, eax", "jb ", "ret ")
    check(e.jumps(bound, "je") == [0x1FF7AE]*2 and
          e.jumps(bound, "jne") == [0x1FF7AE, 0x1FF772, 0x1FF7AE], "shooter exceptions")
    ordered(e.code(0x1FF7AE, 8), "mov eax, dword ptr [esi + 0x18]", "ret ")
    # Layout zero shares the same width calculation between its capacity method
    # and its row method. The latter divides an entity index by the capacity.
    layout = e.code(0x1E9420, 52)
    ordered(layout, "cmp eax, 6", "jmp dword ptr [eax*4")
    first = e.ptr(e.filepos(layout[-1].operands[0].mem.disp))
    check(e.jumps(e.code(first, 76)) == [0x3E3DE0], "first layout constructor")
    ordered(e.code(0x1E95FD, 16), "[esi + 0x624], eax")
    rect = 0x1097290
    ordered(e.code(0x3E3DE0, 112), "mov dword ptr [eax], "+hex(e.address(rect)))
    capacity = e.code(e.ptr(rect+0x10), 54)
    row = e.code(e.ptr(rect+0x2C), 76)
    check(e.jumps(capacity) == e.jumps(row) == [0x3E4380], "common file count")
    ordered(capacity, "[ecx + 0x10]", "[ecx + 8]", "call ", "cmp eax,", "jb ", "ret ")
    ordered(row, "[ecx + 8]", "[ecx + 0x10]", "call ", "cmp esi, eax", "jb ",
            "xor edx, edx", "div dword ptr [ecx]", "ret ")
    ordered(e.code(0x3E4380, 108), "subss ", "divss ", "add eax, 1", "cmp eax, 1")
    ordered(e.code(0x1FE1E0, 252), "[edi + 0x624]", "[edx + 0x2c]", "call eax", "cmp eax, 3",
            "[edi + 0x624]", "[edx + 0x10]", "call eax", "[ebx + 0x54], eax")
    return {"layoutIndex": 0, "boundedCandidateWindow": "one row before eligibility filtering",
            "exceptions": "shooter flag (see mechanics.py volley_flag) or mounted shooter can use the entire list",
            "actualSoldierPositions": "unverified"}


def alternative_order(e, skills):
    # A different action. This comparison precedes the ordinary six-way choice.
    check(skills["fire_and_advance"] == 7, "advance ID")
    advance = e.code(0x1F2B47, 128)
    ordered(advance, "[eax + 0xce0]", "cmp eax, 7", "jne ", "call ")
    check(e.jumps(advance)[-1] == 0x1FCDC0, "row action")
    ordered(e.code(0x1FCDC0, 179), "mov dword ptr [esi], "+hex(e.address(0x1084C40)))
    states = e.state_table(0x1084C40, 12, 8)
    check(0x1FD610 in e.jumps(e.code(states["CURRENT_ROW_FIRE_STATE"][1], 32), "jmp"),
          "current row")
    row = e.code(0x1FD610, 400)
    ordered(row, "[eax + 0x1f0]", "cmp ecx, dword ptr [edi + 0x3c]", "call ")
    check(0x213390 in e.jumps(row), "advance targeting")
    label = "Current_Selection_Enable_Fire_And_Advance"
    check(e.string(e.word(0xFD83B6)) == label and e.ptr(0xFD83BB) == 0xDCF10, "HUD registration")
    check(0xD34C0 in e.jumps(e.code(0xDCF10, 100)), "selected unit order")
    return {"command": label, "states": list(states)}


def geometry(e):
    states = e.state_table(0x1084AF8, 12, 11)
    update, entry = states["PERFORM_CAN_SHOOT_TEST_STATE"]
    check(0x1F2F00 in e.jumps(e.code(entry, 32)), "geometry entry")
    ordered(e.code(0x1F2F00, 132), "[edi + 4]", "[edi + 0x24]", "[eax + 0xa28]",
            "call ", "mov byte ptr [edi + 0x16d], al")
    check(0x1E9FF0 in e.jumps(e.code(0x1F2F00, 132)), "can-shoot geometry")
    calls = e.jumps(e.code(0x1E9FF0, 640))
    check(0x192620 in calls and calls.count(0x3B63F0) == 3, "position comparisons")
    ordered(e.code(0x3B63F0, 170), "subss ", "subss ", "mulss ", "mulss ", "subss ",
            "addss ", "mulss ", "addss ", "comiss ", "jbe ", "xorps xmm0, xmm0")
    ordered(e.code(update, 176), "[edi + 0x16d]", "jne ", "[edx + 0x38]",
            "[edx + 0x40]", "[edx + 0x44]", "[edx + 0x58]", "[edx + 0x4c]")
    return {"stateChoices": [list(states)[index-12] for index in (14, 16, 17, 22, 19)],
            "positionCheckSites": calls.count(0x3B63F0), "individualSightRule": "separate check in mechanics.py"}


def aim_arc(e):
    """Trace a DB angle to the ordinary shooter/target pairing test."""
    # The decoded record contains 21 four-byte fields (strings are references).
    # The third field is the entity type, the fourteenth is the shape.
    check("battle_entities_tables" in e.literals(e.code(0xB87BE0, 60), "mov"), "entity table")
    loader = e.code(0xB87970, 141)
    ordered(loader, "[ebx + 8]", "call ", "[ebx + 0x34]", "mov edi, ebx", "call ")
    check("ellipse" in e.literals(loader, "mov") and 0xB87A50 in e.jumps(loader), "entity loader")
    convert = e.code(0xB87A50, 389)
    ordered(convert, "[edi + 0x24]", "[edi + 0x28]", "[edi + 0x2c]", "[edi + 0x30]",
            "movss xmm1, dword ptr", "[edi + 0x38]", "[edi + 0x3c]", "[edi + 0x40]",
            "[edi + 0x44]", "mulss xmm0, xmm1", "[esi + 0x50], xmm0", "mulss xmm0,",
            "fcos ", "[esi + 0x54], xmm0", "[edi + 0x48]", "[edi + 0x4c]", "[edi + 0x50]")

    def constant(code, op, expected):
        for ins in code:
            if ins.mnemonic != op or ins.operands[-1].type != X86_OP_MEM:
                continue
            mem = ins.operands[-1].mem
            if mem.base or mem.index:
                continue
            value = struct.unpack_from("<f", e.data, e.filepos(mem.disp))[0]
            if math.isclose(value, expected, rel_tol=1e-6):
                return
        raise ValueError("Missing angle scale " + str(expected))

    constant(convert, "movss", math.pi/180)
    constant(convert, "mulss", 0.5)
    # The active entity varies with mount, dismount and artillery state.
    active = e.code(0x1C72B0, 144)
    ordered(active, "[esi + 0xce0], 0x10", "[esi + 0x68]", "[ecx + 0x1e4]",
            "[esi + 0xce0], 0xf", "[esi + 0x58]", "[esi + 0x44]")
    ordered(e.code(0x1C5B10, 20), "call "+hex(e.address(0x1C72B0)), "[ebp + 0xd54], eax")
    check(0x2156E0 in e.jumps(e.code(0x213390, 170)), "common pairing entry")
    pairs = e.code(0x2156E0, 530)
    ordered(pairs, "[eax + 0xce4], 0xe", "jne ", "[eax + 0xd54]", "[eax + 0x50]",
            "mulss xmm0,", "mulss xmm0,", "mov edi, dword ptr [ebx]", "[ebx + 4]",
            "[esi + 0x54]", "mulss xmm0,", "[esi + 0x48]", "[esi + 0x4c]", "[esi + 0x50]",
            "addss xmm0, xmm2", "mov ecx, edi", "call "+hex(e.address(0x1FED40)),
            "test al, al", "je "+hex(e.address(0x2158E4)), "call "+hex(e.address(0x215FA0)),
            "add ebx, 0xc")
    constant(pairs, "mulss", 0.5)
    constant(pairs, "mulss", 65536/math.tau)
    constant(pairs, "mulss", 0.75)
    angle = e.code(0x1FED40, 212)
    ordered(angle, "[ecx + 0x48]", "[ecx + 0x50]", "subss ", "subss ",
            "call "+hex(e.address(0x86350)), "fmul ", "sub dx, word ptr [eax]", "jns ",
            "neg ecx", "cmp ax, 0x8000", "cmp ecx, eax", "setl dl", "ret 8")
    ordered(e.code(0x86350, 22), "fld ", "fld ", "fpatan ", "ret ")
    constant(angle, "fmul", 65536/math.tau)
    return {"table": "battle_entities", "zeroBasedColumn": 17, "input": "degrees",
            "comparison": "absolute wrapped horizontal bearing difference < half arc",
            "scope": "ordinary pair test only", "terrainAndFriendlyObstruction": "see mechanics.py line_of_fire"}


def shooting(e):
    groups = e.state_table(0x1084E38, 12, 7)
    mass = e.state_table(0x1085064, 12, 2)
    individual = e.state_table(0x1097BF8, 11, 11)
    check(0x1FDEC0 in e.jumps(e.code(groups["ORDER_GROUP_FIRE_STATE"][1], 32), "jmp"),
          "rank group entry")
    check(0x203560 in e.jumps(e.code(mass["FIRE_STATE"][1], 32), "jmp"), "mass entry")
    ordered(e.code(0x1FE1E0, 190), "add eax, 1", "cmp eax, 3", "mov dword ptr [esp + 0x14], 3",
            "ja ", "lea eax, [esp + 0x18]", "mov eax, dword ptr [eax]")
    rank_order = e.code(0x1FDEC0, 410)
    mass_order = e.code(0x203560, 558)
    ordered(rank_order, "[eax + 0x1c]", "[eax + 0x1f0]", "[ebx + 0x48]",
            "[edx + ecx*4]", "cmp ecx, dword ptr [ebx + 0x40]", "jne ", "push eax",
            "call ", "add esi, 1", "cmp esi, dword ptr [eax + 0x18]")
    ordered(mass_order, "[eax + 0x1c]", "[eax + esi*4]", "push eax", "call ",
            "add esi, 1", "cmp esi, dword ptr [eax + 0x18]")
    check(all("0x1f0" not in i.op_str for i in mass_order), "mass list has no rank index")
    for order in [rank_order, mass_order]:
        calls = e.jumps(order)
        check(calls.index(0x3779F0) < calls.index(0x213390), "collection and targeting")
    rank_individual = e.ptr(0x1084E38+0x58)
    check(0x3F6D10 in e.jumps(e.code(rank_individual, 173)) and 0x3F6D10 in e.jumps(mass_order),
          "common entity order")

    # In the mass path the random scalar goes to +0x2c in an entity order.
    # Follow the field through two copies to the timed test in AIM_STATE.
    ordered(mass_order, "imul eax, eax, 0x343fd", "add eax, 0x269ec3", "shr eax, 0x10",
            "cvtsi2ss xmm0, eax", "mulss xmm0,", "mulss xmm0,", "lea edx, [esp + 0x30]",
            "push edx", "movss dword ptr [esp + 0x60], xmm0")
    factors = [struct.unpack_from("<f", e.data, e.filepos(i.operands[1].mem.disp))[0]
               for i in mass_order if i.mnemonic == "mulss" and i.op_str.startswith("xmm0, dword ptr [0x")]
    check(len(factors) == 2 and math.isclose(65535*math.prod(factors), 0.4, abs_tol=1e-6),
          "per-order variation")
    for caller, n, callee in [(0x3F6D10, 125, 0x382C40), (0x382C40, 95, 0x382CA0),
                              (0x382D60, 128, 0x382DE0), (0x3F7E30, 115, 0x412C80),
                              (0x412C80, 70, 0x412050), (0x412050, 103, 0x2B4A70)]:
        check(callee in e.jumps(e.code(caller, n)), "entity order path")
    for p in (0x382CA0, 0x2B4A70):
        ordered(e.code(p, 125), "fld dword ptr [ecx + 0x2c]", "fstp dword ptr [eax + 0x2c]")
    ordered(e.code(0x382C40, 90), "lea eax, [esi + 0x20]")
    ordered(e.code(0x382DE0, 304), "movss xmm0, dword ptr [esi + 0x4c]",
            "movss dword ptr [esp + 0x2c], xmm0", "[eax + 0x168]", "call eax")
    check(e.ptr(0x1098260 + 0x168) == 0x3F7E30, "entity virtual order handler")
    ordered(e.code(0x412050, 100), "lea eax, [esi + 0x28]")
    ordered(e.code(individual["AIM_STATE"][0], 80), "[ecx + 0x78]", "fld dword ptr [ecx + 0x74]",
            "fadd dword ptr [ecx + 0x54]", "fcompi ")
    ordered(e.code(individual["AIM_STATE"][1], 59), "[eax + 0x4c]", "sub ecx, 1",
            "mov edx, 0xe", "mov edx, 0xf")
    ordered(e.code(individual["RELOAD_STATE"][1], 48), "[eax + 0x68]", "call edx")
    ordered(e.code(e.ptr(0x1097BF8 + 0x68), 58), "[ecx + 0x4c]", "sub eax, 1",
            "mov edx, 0x10", "mov edx, 0x11")
    check(0x3FD5A0 in e.jumps(e.code(e.ptr(0x1097BF8 + 0x64), 350)), "fire to reload calculation")
    ordered(e.code(0x3FD65C, 60), "[eax + 0x460]", "[eax + ecx*8 + 0x418]",
            "[edx + 0x2c]", "call eax", "sub eax, 1", "cmp eax, 4", "jmp dword ptr")
    modifiers = {}
    for i in (1, 2, 3, 5):
        offset = e.ptr(0x3FD8D0+4*(i-1))
        key = next(ins.operands[1].imm for ins in e.code(offset, 30)
                   if ins.mnemonic == "add" and ins.op_str.startswith("eax, "))
        # Cross-check the modifier against the rule name at its registration.
        reg = e.code(0xC3F0F5, 100)
        slot = next(j for j, ins in enumerate(reg) if ins.mnemonic == "lea" and
                    ins.operands[1].mem.disp == key)
        name = e.string(reg[slot-1].operands[0].imm)
        check(name.startswith("firing_drill_") and name.endswith("_reload_modifier"), "reload field")
        modifiers[i] = name
    animation = {}
    for p in range(0x1058E44, 0x1058F64+1, 24):
        name = e.string(e.word(p))
        animation[name] = e.word(p-4)
    check({"AIM", "KNEEL_AIM", "FIRE", "KNEEL_FIRE", "KNEEL_RELOAD", "RELOAD_1"} <= animation.keys(),
          "animation pairs")
    return {"rankStates": list(groups), "massStates": list(mass), "entityStates": list(individual),
            "animationLabels": animation, "massAimVariationRawMax": round(math.prod(factors)*65535, 6),
            "reloadKeysByDrillID": modifiers}


def bindings(e, drills, skills):
    # Pair the functions under study with the names actually registered.
    for site, handler, name in (
        (0xFDC3F0, 0x1AD580, "BattlePlayerUnitSpecialAbilityActive"),
        (0xFDC410, 0x1AD680, "BattlePlayerUnitSpecialAbilitySupported"),
        (0xFDC430, 0x1AD780, "BattlePlayerAlliancePercentageOfSpecialAbility"),
        (0xFDC830, 0x1AFE00, "BattleEnemyAlliancePercentageOfSpecialAbility"),
        (0xFDC5D0, 0x1AEA30, "BattlePlayerUnitActionStatus"),
        (0xFDC890, 0x1B05A0, "BattleEnemyUnitActionStatus"),
        (0xFDC650, 0x1AEE10, "BattlePlayerUnitCategory"),
    ):
        reg = e.code(site, 20)
        check(reg[0].mnemonic == reg[1].mnemonic == "push" and
              reg[0].operands[0].imm == e.address(handler) and
              e.string(reg[1].operands[0].imm) == name and e.jumps(reg) == [0xAE6440], name)
    unit = e.methods(0x128BA38, 11)
    controller = e.methods(0x128BC10, 43)
    battle = e.methods(0x128BDD8, 25)
    check("expecting bool argument" in e.literals(e.code(controller["fire_at_will"], 280), "push"),
          "fire at will takes a boolean")
    ability = e.code(controller["perform_special_ability"], 16)
    check(0x1A7A20 in e.jumps(e.code(e.jumps(ability)[0], 500)), "controller ability lookup")
    lookup = e.code(0x1A7A20, 53)
    ordered(lookup, "cmp si, 0x12", "mov eax, 0x11")
    check(not set(drills).intersection(skills), "ability/drill separation")
    check(0x1A7A20 in e.jumps(e.code(0x1AD680, 250)), "supported uses ability list")
    active = e.code(0x1AD580, 250)
    ordered(active, "call "+hex(e.address(0x48DC0)), "[esi + 0xce0]", "cmp ecx, 0x11",
            "call "+hex(e.address(0x1A7A60)), "call "+hex(e.address(0x9BD7B0)))
    check("none" in e.literals(active, "mov") and 0xA10B30 not in e.jumps(active),
          "active maps ability ID to name without a name argument")
    for p in (0x1AEA30, 0x1B05A0):
        check(0x1B1C10 in e.jumps(e.code(p, 255)), "action query lookup")
    status = e.literals(e.code(0x1B1C10, 570), "push")
    check("firing" in status and "reloading" not in status, "land status list")
    return {"unit": list(unit), "controller": list(controller), "battle": list(battle),
            "landStatusLiterals": status}


def audit(file):
    e = Empire(file)
    names, categories, skills = labels(e)
    return {"build": BUILD, "drills": names, "categories": categories, "abilities": skills,
            "targetGate": decision(e, categories, skills), "categoryAbilityChecks": len(categories)*len(skills),
            "attackStates": dispatch(e, names), "volley": volley_window(e),
            "shooting": shooting(e), "geometry": geometry(e), "aimArc": aim_arc(e),
            "advance": alternative_order(e, skills),
            "bindings": bindings(e, names, skills)}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("file", type=Path, nargs="?", default=DEFAULT)
    result = audit(parser.parse_args().file)
    output = HERE.parent/"logs"/"engine.json"
    output.parent.mkdir(exist_ok=True)
    output.write_text(json.dumps(result, indent=2)+"\n", encoding="utf8")
    print("Verified six firing paths and", result["categoryAbilityChecks"], "target category/ability cases.")
    print("Mounted fallback:", [k for k, v in result["targetGate"].items() if v["none"] == "fallback"])
    print("Registered methods:", {k: len(result["bindings"][k]) for k in ("unit", "controller", "battle")})
    print("Static evidence only. Local report:", output)
