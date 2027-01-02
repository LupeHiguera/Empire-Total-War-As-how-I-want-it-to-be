"""Read-only check of two skirmish defaults and the separate order path.

The existing Empire reader checks the local installation fingerprint. Nothing
runs in the game, edits its files, writes a pack or requires a running process.
"""
import argparse
import json
from pathlib import Path
import re
import struct

from capstone.x86_const import X86_OP_IMM

from audit import BUILD, DEFAULT, Empire, check, labels, ordered
from mechanics import branch, call, volley_flag


def direct_calls(e, target):
    """Direct relative calls in this build only. No assumptions about virtual calls."""
    _, start, size = e.sections[b".text"]
    hits = []
    for m in re.compile(b"\xe8").finditer(e.data, start, start + size - 4):
        i = m.start()
        if i + 5 + struct.unpack_from("<i", e.data, i + 1)[0] == target:
            check(e.jumps(e.code(i, 5)) == [target], "relative call")
            hits.append(i)
    return hits


def classify(e):
    # Both named condition queries read the same indirection used by the
    # automatic path. Cross-check class-name conversion in both directions.
    for reg, handler, name in ((0xFDC630, 0x1AED00, "BattlePlayerUnitClass"),
                               (0xFDC930, 0x1B0A60, "BattleEnemyUnitClass")):
        entry = e.code(reg, 20)
        check(entry[0].operands[0].imm == e.address(handler)
              and e.literals(entry, "push") == [name] and e.jumps(entry) == [0xAE6440], name)
        ordered(e.code(handler, 230), "[eax + 0x24]", call(e, 0xBC5B00), "mov esi, eax",
                "cmp esi, dword ptr [edx + 0x10]", "sete cl")
    klass = {}
    for at, back in [(0xBC5B29, 0xBC5F57), (0xBC5C5D, 0xBC6029), (0xBC5C73, 0xBC6038),
                     (0xBC5C89, 0xBC6047), (0xBC5CE1, 0xBC6083)]:
        parsing, reverse = e.code(at, 22), e.code(back, 15)
        ordered(parsing, "mov edx,", call(e, 0x9D5FC0), "test al, al", branch(e, "je", at + 22),
                "mov eax,", "ret ")
        ordered(reverse, "cmp eax,", branch(e, "jne", back + 15), "mov eax,", branch(e, "jmp", 0xBC61CD))
        value = parsing[-2].operands[1].imm
        check(reverse[0].operands[1].imm == value, "class ID round trip")
        names = e.literals(parsing, "mov", "edx")
        check(len(names) == 1 and names == e.literals(reverse, "mov", "eax"), "class name round trip")
        klass[names[0]] = value
    check(klass == {"artillery_horse": 2, "infantry_irregulars": 16, "infantry_light": 17,
                    "infantry_line": 18, "infantry_skirmishers": 22}, "class identities")
    return klass


def defaults(e, categories, skills, klass):
    check(categories["artillery"] == 1 and categories["infantry"] == 2, "category identities")
    check(skills["dismount"] == 15 and skills["unlimber"] == 16, "ability identities")
    # Same constructor as the existing formation/flag study, followed by
    # a mode reset. Every failing guard feeds the same write of zero.
    ordered(e.code(0x1C4AB0, 0x450), "xor ebx, ebx", "mov byte ptr [ebp + 0xccf], bl")
    ordered(e.code(0x1C5AF6, 0x1c), "mov eax, ebp", call(e, 0x1C9AE0))
    init = e.code(0x1C9AE0, 0xB7)
    ordered(init, "mov esi, eax", "mov edi, dword ptr [esi + 0x24]",
            "[esi + 0xce0], 0xf", "[esi + 0x111], 0", "[esi + 0xce4], 0xe",
            "cmp dword ptr [edi + 0xc], 1", "mov edi, 0x10", call(e, 0x1CBF50),
            "test al, al", "[esi + 0xce0], edi", "mov edx, dword ptr [esi + 0x24]",
            "cmp dword ptr [edx + 0x10], 2", "mov eax, 1", "[esi + 0xccf], al", "ret ",
            "xor eax, eax", "[esi + 0xccf], al", "ret ")
    guards = [i for i in init if e.filepos(i.address) >= 0x1C9B36 and i.mnemonic.startswith("j")]
    check([i.mnemonic for i in guards] == ["je", "je", "je", "jne", "je", "je", "jne"]
          and all(i.operands[0].imm == e.address(0x1C9B8B) for i in guards), "initialization branches")
    # Distinguish class ID 18 from the adjacent light-infantry ID 17.
    auto = e.code(0x32B076, 0x37)
    ordered(auto, "mov ecx, dword ptr [esi + 0x24]", "mov eax, dword ptr [ecx + 0x10]",
            "cmp eax, 0x10", branch(e, "je", 0x32B08B), "cmp eax, 0x11", branch(e, "je", 0x32B08B),
            "cmp eax, 0x16", branch(e, "jne", 0x32B0AD), "[esi + 0xce0], 0xf", branch(e, "je", 0x32B0AD),
            "[esi + 0x111], 0", branch(e, "je", 0x32B0AD), "[esi + 0xccf], 0", branch(e, "jne", 0x32B0AD),
            "push 1", call(e, 0x1CE7F0))
    allowed = {i.operands[1].imm for i in auto if i.mnemonic == "cmp" and i.op_str.startswith("eax,")}
    body = e.code(0x32AE30, 0x2A7)
    check(e.filepos(body[-1].address) >= 0x32B0D1, "selection routine extent")
    for i in body:
        if not i.mnemonic.startswith("j"):
            continue
        check(i.operands[0].type == X86_OP_IMM, "unresolved automatic branch")
        if e.address(0x32B076) < i.operands[0].imm < e.address(0x32B0AD):
            check(e.filepos(i.address) in (0x32B07F, 0x32B084), "class filter bypass")
    check(klass["infantry_line"] not in allowed, "line excluded")
    return sorted(name for name, value in klass.items() if value in allowed)


def commands(e):
    # Validate the UI registration, dispatch slots and command payload.
    reg = e.code(0xFD8190, 26)
    check(e.literals(reg, "push")[-1] == "Current_Selection_Enable_Skirmish"
          and reg[2].operands[0].imm == e.address(0xDC810), "HUD skirmish command")
    ordered(e.code(0xDC810, 109), "cmp byte ptr [esp + 7], 0", branch(e, "je", 0xDC85F),
            "push 0x18", call(e, 0xD34C0), "push 0x19", call(e, 0xD34C0))
    ordered(e.code(0xD3D45, 22), "[ebp + 0xc]", "add eax, -0xc", "cmp eax, 0x3e",
            "jmp dword ptr [eax*4 + " + hex(e.address(0xD4F64)))
    for code, mode in ((24, 1), (25, 0)):
        dest = e.ptr(0xD4F64 + 4 * (code - 12))
        ordered(e.code(dest, 44), f"push {mode}", "push edi", call(e, 0xB06F0), call(e, 0x186F80))
    method = e.methods(0x128BC10, 43)["skirmish"]
    controller = e.code(method, 0x100)
    check("expecting bool argument" in e.literals(controller, "push"), "script parameter")
    ordered(controller, "setne cl", "[esp + 0x10], cl", "push edx", call(e, 0xB06F0), call(e, 0x186F80))
    check(direct_calls(e, 0x186F80) == [0xD41C0, 0xD4219, 0x263DB7], "selection senders")
    ordered(e.code(0xB06F0, 76), "mov dword ptr [esi], " + hex(e.address(0x107F798)),
            "mov dl, byte ptr [esp + 0x1c]", "mov byte ptr [esi + 0x48], dl")
    ordered(e.code(e.ptr(0x107F798), 56), "cmp byte ptr [edi + 0x48], 0", "push 1", "setne cl", call(e, 0x86F80))
    registration = e.code(0xFD6F40, 26)
    check(e.literals(registration, "mov", "ecx") == ["BCQ_MULTIPLE_SELECTION_ORDER_CHANGE_SKIRMISH"]
          and registration[1].operands[0].imm == e.address(0xB0C80), "selection command identity")
    channel = registration[3].operands[1].imm
    ordered(e.code(0x186F80, 120), "mov ecx, dword ptr [" + hex(channel) + "]", "mov eax, dword ptr [esi]",
            "mov edx, dword ptr [eax]", "mov ecx, esi", "call edx")
    ordered(e.code(0xB0CDC, 58), "mov edx, 1", call(e, 0x86DB0), "setne bl", "[esp + 0x60], bl",
            "[esp + 0x60]", "push ecx", "push edx", call(e, 0x2DA7C0))
    ordered(e.code(0x2DA7C0, 168), "[esp + 0x18]", "push eax", call(e, 0x1CE7F0),
            "[esp + 0x14]", "mov esi, dword ptr [edi]", "push eax", call(e, 0x1CE7F0))
    check(direct_calls(e, 0x1CE7F0) == [0x2DA80B, 0x2DA84E, 0x32B0A8], "mode setter sites")
    # The setter can return early. Check which field its successful route changes.
    setter = e.code(0x1CE7F0, 121)
    ordered(setter, "mov bl, byte ptr [esp + 0x14]", branch(e, "je", 0x1CE862), "[esi + 0xccf], bl")
    check(not any("0x111]" in i.op_str for i in setter), "setter separate from volley flag")


def interrupt(e):
    # Cross-check the debug label independently, then follow the two gates
    # reading the active mode. Zero in the cached slot has no distance meaning.
    check("\nSKIRMISHING" in e.literals(e.code(0x336AC0, 314), "mov"), "skirmishing label")
    ordered(e.code(0x336B60, 20), "[ebx + 0xccf], 0", branch(e, "je", 0x336B74),
            "mov edi, " + hex(e.address(0x109086C)))
    check(e.literals(e.code(e.ptr(0x108241C), 6), "mov") == ["SKIRMISH_INTERRUPT_STATE"], "state name")
    ordered(e.code(e.ptr(0x1082410), 12), call(e, 0x1D0890))
    ordered(e.code(0x1D08EE, 48), "cmp dword ptr [edi + 0x20], 1", call(e, 0x1D1EF0),
            "[edi + 0x26], 1", "[edi + 0x26], 0")
    ordered(e.code(e.ptr(0x1082414), 5), branch(e, "jmp", 0x1D0950))
    check(0x1D0C60 in e.jumps(e.code(0x1D0950, 0x280)), "state update")
    ordered(e.code(0x1D0C60, 244), call(e, 0x1D18D0), "[esi + 0x20], eax", "[esi + 0x20], 0",
            call(e, 0x1D1890), branch(e, "jne", 0x1D0D50), "[esi + 0x20], 0")
    ordered(e.code(0x1D18D0, 56), "[esi + 0x10]", "mov cl, byte ptr [eax + 0xccf]", "test cl, cl",
            branch(e, "je", 0x1D1E85))
    ordered(e.code(0x1D1E85, 25), "xor eax, eax", "ret 4")
    ordered(e.code(0x1D1890, 15), "[eax + 0x10]", "[eax + 0xccf], 0",
            branch(e, "jne", 0x1D189F), "xor al, al", "ret ")


def verify(path=DEFAULT):
    e = Empire(path)
    flag = volley_flag(e)
    _, categories, skills = labels(e)
    klass = classify(e)
    classes = defaults(e, categories, skills, klass)
    commands(e)
    interrupt(e)
    return {"build": BUILD, "eligibleField": flag["unitStatsLandField"],
            "initialModeRequires": ["artillery", "artillery_horse", "additional requirements"],
            "automaticClassFilter": classes, "lineIncluded": "infantry_line" in classes,
            "configuredInputs": ["Current_Selection_Enable_Skirmish", "controller.skirmish"],
            "limits": "Static paths only. No live selection, AI order, movement or shot measured."}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("exe", nargs="?", type=Path, default=DEFAULT)
    print(json.dumps(verify(parser.parse_args().exe), indent=2))
