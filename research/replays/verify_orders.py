"""Validate order identifiers and saved-tick framing in the supported Empire build.

Checks installed data in memory. No game process, recordings or player profiles
are needed. Only the short list in order-types.json is used by the reader.
"""
import argparse
import json
from pathlib import Path
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "firing" / "engine"))

from audit import DEFAULT, Empire, check, ordered
from mechanics import call, branch
from skirmish import commands


def registry_id(name):
    """Translate a battle order's ASCII registration name into its 32-bit enum."""
    text = name.encode("ascii")
    value = 0
    for current, following in zip(text, text[1:] + b"\0"):
        word = current if not following else (current << 24) + following * 0x010101
        bits = ((word ^ value) + 13) & 31
        value = (((value << (31 - bits)) | (value >> bits)) ^ word) & 0xFFFFFFFF
    return value or 1


def identifiers(e):
    # All 105 registrations call the same enum initializer. Verify both the
    # name pointer and the typed handler before matching the short list.
    reg = {}
    for p in range(0xFD6980, 0xFD7690, 32):
        block = e.code(p, 26)
        ordered(block, "push edi", "push 0x", "mov ecx,", "mov edi,", call(e, 0x87070), "ret ")
        name, = e.literals(block, "mov", "ecx")
        check(name.startswith(("BCQ_", "BNCQ_")) and name not in reg, "battle registration")
        reg[name] = registry_id(name)
    check(len(set(reg.values())) == len(reg) == 105, "unique registered type numbers")
    ordered(e.code(0x87070, 54), "mov esi, ecx", "push esi", "push edi", call(e, 0x93DF60))
    ordered(e.code(0x93DF60, 121), "mov bl, byte ptr [ebp]", "xor edi, edi", "movzx esi, bl",
            "mov bl, byte ptr [ebp]", branch(e, "je", 0x93DF94), "movzx edx, bl", "mov ecx, esi",
            *(["shl ecx, 8", "add ecx, edx"] * 3), "mov esi, ecx", "mov edx, esi", "xor edx, edi",
            "add edx, 0xd", "and edx, 0x1f", "mov ecx, edx", "xor ecx, 0x1f", "mov eax, edi",
            "shl eax, cl", "mov ecx, edx", "shr edi, cl", "or eax, edi", "xor eax, esi",
            "mov edi, eax", branch(e, "jne", 0x93DF71), "mov eax, 1", "mov dword ptr [eax], edi")
    requested = json.loads((HERE / "order-types.json").read_text(encoding="utf-8"))
    for name, code, label in requested:
        check(f'{reg["BCQ_" + name]:08x}' == code and label, "registered order " + name)
    check(len({label for _, _, label in requested}) == len(requested) == 24, "order labels")
    return len(requested)


def wire(e):
    # Reuse the player and scenario paths through the skirmish selection
    # command, then follow the common writer and its length update.
    commands(e)
    ordered(e.code(0x186F80, 140), "mov eax, dword ptr [eax + 4]", "push eax", "push ecx",
            call(e, 0x437B00), "call edx", call(e, 0x86F00))
    ordered(e.code(0x437B00, 83), call(e, 0x86E20))
    ordered(e.code(0x86E20, 251), "[eax + 8], edx", "[eax + 0xc], edx", "[edx], 0", "[edx], 0",
            "mov ebx, dword ptr [esp + 0xc]", "shr edx, 0x18", "[esi], dl", "shr edx, 0x10",
            "[esi], dl", "shr edx, 8", "[esi], dl", "[esi], bl", "[ecx], dl")
    ordered(e.code(0x86F00, 70), "mov dx, word ptr [ecx + 0x5000]", "sub dx, word ptr [eax + 8]",
            "movzx edx, dx", "[ecx + esi], bl", "[ecx + eax + 1], dh")
    # Four counted lists, each with one type marker per 32-bit entry.
    ordered(e.code(0xAC4A0, 0x2D6), "[ebx + 0xc]", "push 4", call(e, 0x86F80),
            "[ebx + 0x1c]", "push 4", call(e, 0x86F80), "[ebx + 0x2c]", "push 4",
            call(e, 0x86F80), "[ebx + 0x3c]", "push 4", call(e, 0x86F80), "push 0x2b",
            "mov edx, 4", call(e, 0x86F80), "[eax], 0x27", "[eax], 0x29", "[eax], 0x28", "ret ")
    ordered(e.code(e.ptr(0x107F798), 56), call(e, 0xAC4A0), "[edi + 0x48], 0", "push 1",
            "setne cl", "mov edx, 1", "[esp + 0x10], cl", call(e, 0x86F80), "ret 4")
    ordered(e.code(0xB0C80, 154), call(e, 0xAC780), "push 1", "mov edx, 1", call(e, 0x86DB0),
            "setne bl", call(e, 0x2DA7C0))


def order_modes(e):
    # HUD pairs for melee and guard reuse the skirmish boolean serializer.
    # Tie each different sender to its registered receiving handler.
    def channel(p, name, sender, handler):
        reg = e.code(p, 26)
        check(e.literals(reg, "mov", "ecx") == ["BCQ_MULTIPLE_SELECTION_ORDER_CHANGE_" + name]
              and reg[1].operands[0].imm == e.address(handler), name)
        field = hex(reg[3].operands[1].imm)
        ordered(e.code(sender, 121), f"mov ecx, dword ptr [{field}]", call(e, 0x437B00), "call edx")

    for start, name, sender, handler, dest in (
            (0xFD6EA0, "MELEE_MODE", 0x186E40, 0xB05C0, 0x2DA870),
            (0xFD6EC0, "GUARD_MODE", 0x186EE0, 0xB0760, 0x2DA5A0)):
        channel(start, name, sender, handler)
        ordered(e.code(handler, 157), call(e, 0xAC780), "push 1", "mov edx, 1",
                call(e, 0x86DB0), "setne ", call(e, dest))
    ordered(e.code(0xD4036, 0x13A),
            "push 1", call(e, 0xB06F0), call(e, 0x186E40), "push 0", call(e, 0xB06F0), call(e, 0x186E40),
            "push 1", call(e, 0xB06F0), call(e, 0x186EE0), "push 0", call(e, 0xB06F0), call(e, 0x186EE0))

    # Fire at will uses a tagged uint32. The script accepts a boolean but
    # encodes true as 0, false as 1. A third HUD path writes 2.
    channel(0xFD6F20, "FIRE_AT_WILL", 0x186620, 0xB0BA0)
    controller = e.code(e.methods(0x128BC10, 43)["fire_at_will"], 0x100)
    check("expecting bool argument" in e.literals(controller, "push"), "fire at will parameter")
    ordered(controller, "test eax, eax", "setne al", "xor ecx, ecx", "test al, al",
            "sete cl", "mov esi, ecx", "push esi", call(e, 0xB1510), call(e, 0x186620))
    ordered(e.code(0xD3584, 0xD2),
            "push 2", call(e, 0xB1510), call(e, 0x186620), "push 0", call(e, 0xB1510), call(e, 0x186620),
            "push 1", call(e, 0xB1510), call(e, 0x186620))
    ordered(e.code(0xB1510, 83), "mov dword ptr [esi], " + hex(e.address(0x107F7AC)),
            "mov edx, dword ptr [esp + 0x1c]", "[esi + 0x48], edx")
    ordered(e.code(e.ptr(0x107F7AC), 52), call(e, 0xAC4A0), "mov ecx, dword ptr [edi + 0x48]",
            "push 7", "mov edx, 4", "[esp + 0x10], ecx", call(e, 0x86F80), "ret 4")
    ordered(e.code(0xB0BA0, 157), call(e, 0xAC780), "push 7", "mov edx, 4",
            call(e, 0x86DB0), call(e, 0x2DA660))
    ordered(e.code(0x2DA660, 0xB0), "cmp dword ptr [ebp + 0xc], 0", "sete al",
            "mov byte ptr [esp + 0xc], al", call(e, 0x1CE720), call(e, 0x1CE720))


def fire_at_will_default(e):
    # Follow the HUD's no-argument branch. Its value 2 differs from an
    # explicit off request even though the land setter takes the same input.
    reg = e.code(0xFD8150, 26)
    check(e.literals(reg, "push")[-1] == "Current_Selection_Enable_Fire_At_Will"
          and reg[2].operands[0].imm == e.address(0xDC710), "fire at will binding")
    ordered(e.code(0xDC710, 134), "mov ecx, dword ptr [esi + 8]", "sub ecx, dword ptr [esi + 0xc]",
            "test ecx, 0xfffffff8", branch(e, "jne", 0xDC742), "push 4", branch(e, "jmp", 0xDC77D),
            call(e, 0xA10A20), "cmp byte ptr [esp + 0xc], 0", branch(e, "je", 0xDC76F),
            "push 5", branch(e, "jmp", 0xDC77D), "push 6", call(e, 0xD34C0))
    ordered(e.code(0xD350E, 28), "mov eax, dword ptr [ebp + 0xc]", "cmp eax, 9", "cmp eax, 8",
            "jmp dword ptr [eax*4 + " + hex(e.address(0xD4EFC)))
    for action, value, dest in [(4, 2, 0xD3584), (5, 0, 0xD35D7), (6, 1, 0xD362A)]:
        check(e.ptr(0xD4EFC + 4 * action) == dest, "fire at will dispatch")
        ordered(e.code(dest, 45), f"push {value}", call(e, 0xB1510), call(e, 0x186620))
    # A single equality comparison supplies both army group and individual
    # selection loops. A zero enum requests true. Nonzero requests false.
    code = e.code(0x2DA660, 0xB0)
    ordered(code, "cmp dword ptr [ebp + 0xc], 0", "sete al", "push ebx", "push esi",
            "mov byte ptr [esp + 0xc], al", "push edi", "mov ecx, dword ptr [esp + 0x10]",
            "push ecx", call(e, 0x1CE720), "mov eax, dword ptr [esp + 0x10]", "push eax",
            call(e, 0x1CE720))
    check(sum("[ebp + 0xc]" in i.op_str for i in code) == 1, "single mode read")
    ordered(e.code(0x1CE720, 80), "mov bl, byte ptr [esp + 0x14]", "cmp eax, 2",
            branch(e, "je", 0x1CE7DA), "cmp eax, 3", branch(e, "je", 0x1CE7DA),
            call(e, 0x1CA260), "test al, al", branch(e, "je", 0x1CE769), "[esi + 0xccd], bl")
    # Reset and later eligibility checks can supply an active value
    # independently of any recorded order.
    ordered(e.code(0x1C9AE0, 26), call(e, 0x1CBE10), "[esi + 0xccd], al")
    ordered(e.code(0x1D0CAC, 27), "[eax + 0xccd], 0", branch(e, "je", 0x1D0CC7),
            call(e, 0x1CBE10), "test al, al", branch(e, "jne", 0x1D0CC7), "[edx + 0xccd], al")
    ordered(e.code(0xD5474, 76), "sub eax, 1", branch(e, "je", 0xD54AA), call(e, 0x1CBE10),
            branch(e, "je", 0xD551F), "[esi + 0xccd], 0")


def saved_ticks(e):
    for address, label in [(0x93FF10, "EMPIRE_REPLAY"), (0x940710, "SAVED_TICK"),
                           (0x940780, "QUEUES"), (0x9408C0, "QUEUES")]:
        check(e.literals(e.code(address, 155), "mov", "edi") == [label], label)
    ordered(e.code(0x940280, 0x167), call(e, 0x93FF10), call(e, 0x940710), call(e, 0x84D30),
            "[esp + 0x12], 0", branch(e, "jne", 0x94036F), call(e, 0x940780),
            call(e, 0x84D30), "movzx ecx, byte ptr [esp + 0x13]", "mov dword ptr [ebp], ecx",
            "add byte ptr [esp + 0x12], 0xff", branch(e, "jne", 0x940390))
    ordered(e.code(0x940780, 0x115), call(e, 0x84D30), call(e, 0x181EC0), branch(e, "je", 0x9408A4),
            call(e, 0xAE2200), call(e, 0xAE3490), call(e, 0x9409C0))
    ordered(e.code(0x94048C, 0x231), call(e, 0x93FF10), call(e, 0x940710), "cmp ecx, 0xff",
            call(e, 0x9408C0), call(e, 0x2000), "lea esi, [eax*4]", call(e, 0xAE56E0))
    ordered(e.code(0x9408C0, 0xDE), call(e, 0x84C90), "seta dl", call(e, 0x181E70),
            branch(e, "je", 0x94099D), call(e, 0xAE2200), call(e, 0x940A30))
    ordered(e.code(0x940A30, 83), call(e, 0x78E070), "[ebx + 0xc]", call(e, 0xAE56E0))
    for p, marker in [(0x78E070, 0x46), (0x2000, 0x48)]:
        ordered(e.code(p, 116), f"[esp + 0x10], {marker:#x}", call(e, 0xAE56E0))


def verify(path=DEFAULT):
    e = Empire(path)
    count = identifiers(e)
    wire(e)
    saved_ticks(e)
    order_modes(e)
    fire_at_will_default(e)
    print(f"Checked {count} battle order types, byte order, four mode requests and saved ticks.")
    print("Read-only build check. No live request, unit response or shot established.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("exe", type=Path, nargs="?", default=DEFAULT)
    verify(parser.parse_args().exe)
