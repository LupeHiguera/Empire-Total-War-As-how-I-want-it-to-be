"""Optional read-only format cross-check for one Empire build. Never starts the game."""
import argparse
import hashlib
import json
import os
import struct
from pathlib import Path

from capstone import Cs, CS_ARCH_X86, CS_MODE_32

EXPECTED = "aaf070b108bb3f320300b16696272061d2a85f574f5a7d54c0f988da2e9614a2"
HERE = Path(__file__).resolve().parent


def check(value, message):
    if not value:
        raise ValueError("Unsupported replay layout: " + message)


def verify(exe, layout):
    data = exe.read_bytes()
    check(hashlib.sha256(data).hexdigest() == EXPECTED, "Empire build")
    check(layout["statsVersion"] == 2 and layout["eligibilitySlot"] == 27, "field index")
    pe = struct.unpack_from("<I", data, 60)[0]
    base = struct.unpack_from("<I", data, pe + 52)[0]
    start = pe + 24 + struct.unpack_from("<H", data, pe + 20)[0]
    sections = []
    for k in range(struct.unpack_from("<H", data, pe + 6)[0]):
        rva, size, pos = struct.unpack_from("<III", data, start + 40 * k + 12)
        sections.append((pos, size, base + rva))

    def address(pos):
        return next(va + pos - off for off, size, va in sections if off <= pos < off + size)

    decoder = Cs(CS_ARCH_X86, CS_MODE_32)
    decoder.detail = True

    def read(begin, end):
        seq = list(decoder.disasm(data[begin:end], address(begin)))
        check(seq and sum(op.size for op in seq) == end - begin, "unreadable field access")
        return seq

    def call(pos, target):
        ins = read(pos, pos + 5)
        check(len(ins) == 1 and ins[0].mnemonic == "call" and
              ins[0].operands[0].imm == address(target), "record method")

    # Anchor both directions on the record names. All offsets are file positions.
    for name, pos in [(b"BATTLE_SETUP_UNIT", 0x1A8BE6), (b"LAND_UNIT_RECORD::STATS", 0xBC20D6),
                      (b"UNIT_CAPABILITIES", 0x1A75F6)]:
        ins = read(pos, pos + 5)[0]
        check(ins.mnemonic == "mov" and ins.operands[1].imm == address(data.index(name + b"\0")), "record name")
    for site, target in [(0x1A8C46, 0x1A8BB0), (0x1A8D8F, 0x1A8BB0),
                         (0x1A8C6F, 0xBC27E0), (0x1A8DA1, 0xBC22F0),
                         (0xBC2803, 0xBC20A0), (0xBC232A, 0xBC20A0), (0xBC234C, 0xBC20A0),
                         (0x1A8C78, 0x1A7790), (0x1A8DB2, 0x1A7630),
                         (0x1A7673, 0x1A75C0), (0x1A77B2, 0x1A75C0),
                         (0x1A769E, 0x84DB0), (0x1A77DE, 0x84CE0),
                         (0x1C4B6E, 0x48260), (0x1B17FC, 0x1A7950)]:
        call(site, target)
    check(read(0xBC27FF, 0xBC2801)[0].op_str == "2", "record version")

    # The decoded land row ends with 7 floats, 1 integer, 14 flags, 3 floats and 15 flags.
    tail = read(0xBC137C, 0xBC1C2D)
    offsets = [op.operands[0].mem.disp for op in tail if op.mnemonic in ("mov", "fstp", "lea")
               and op.op_str.startswith(("byte ptr [ebp +", "dword ptr [ebp +"))]
    check(offsets == [*range(0xBC, 0xD8, 4), 0xDC, *range(0xE0, 0xEE), 0xF0, 0xF4, 0xF8,
                      *range(0xFC, 0x10A)], "land record tail")
    # The copy constructor assigns three adjacent flags to the embedded stats.
    copies = read(0xBC21F0, 0xBC220E)
    check(len(copies) == 6, "boolean copies")
    for i in range(3):
        src, dst = copies[2 * i:2 * i + 2]
        check(src.mnemonic == "movzx" and dst.mnemonic == "mov" and
              src.reg_name(src.operands[1].mem.base) == "ebx" and dst.reg_name(dst.operands[0].mem.base) == "edi" and
              (src.reg_name(src.operands[0].reg), dst.reg_name(dst.operands[1].reg)) ==
              [("eax", "al"), ("ecx", "cl"), ("edx", "dl")][i] and
              src.operands[1].mem.disp == offsets[52 + i - 44] and
              dst.operands[0].mem.disp == 0x4C + i, "flag mapping")

    # Check the full type sequence against independent, straight-line read and write paths.
    for begin, end, base_reg, primitives in [
        (0xBC2367, 0xBC255F, "ebx", {1: 0x181EC0, 4: 0x212440, 8: 0x84DB0, 10: 0x2124C0}),
        (0xBC2837, 0xBC2A2F, "esi", {1: 0x181E70, 4: 0x2122B0, 8: 0x84CE0, 10: 0x212300}),
    ]:
        seq = read(begin, end)
        check(not any(op.mnemonic.startswith(("j", "ret")) for op in seq), "conditional fields")
        indices = [i for i, op in enumerate(seq) if op.mnemonic == "call"]
        types = {address(v): k for k, v in primitives.items()}
        check([types.get(seq[i].operands[0].imm) for i in indices] == layout["types"], "field types")
        for k in range(26, 39):
            i = indices[k]
            ref, arg = seq[i - 3:i - 1]
            check(ref.mnemonic == "lea" and arg.mnemonic == "push" and
                  ref.operands[0].reg == arg.operands[0].reg and
                  ref.reg_name(ref.operands[1].mem.base) == base_reg and
                  ref.operands[1].mem.disp == 0x4C + k - 26, "serialized flag offset")
    # The capabilities record begins with one uint32, followed by two counted lists.
    # Both setup paths use the same embedded field. The unit constructor copies its
    # first word to the configured drill read by both the alliance query and attack.
    def sequence(begin, end, expected):
        instructions = iter(op.mnemonic + " " + op.op_str for op in read(begin, end))
        check(all(part in instructions for part in expected), "configured drill mapping")

    sequence(0x1A8C62, 0x1A8C78, ["lea ecx, [ebx + 0x74]", "push ecx", "push ecx",
                                  "lea ecx, [ebx + 4]", "add esp, 8", "push eax"])
    sequence(0x1A8DAE, 0x1A8DB2, ["lea eax, [esi + 0x74]", "push eax"])
    sequence(0x1A77AA, 0x1A77DE, ["mov ebp, dword ptr [esp + 0x3c]", "mov ecx, dword ptr [ebp]",
                                  "lea edx, [esp + 0x44]", "push edx", "mov dword ptr [esp + 0x48], ecx"])
    sequence(0x1A7691, 0x1A76B2, ["lea eax, [esp + 0x18]", "push eax", "mov ecx, dword ptr [esp + 0x18]",
                                  "mov edx, dword ptr [esp + 0x7c]", "mov dword ptr [edx], ecx"])
    sequence(0x1C4B63, 0x1C4B6E, ["lea ecx, [edi + 0x74]", "push ecx", "lea edx, [ebp + 0x134]", "push edx"])
    sequence(0x48277, 0x4828C, ["mov ebx, dword ptr [esp + 0x1c]", "mov eax, dword ptr [ebx]",
                                "push esi", "mov esi, dword ptr [esp + 0x1c]", "mov dword ptr [esi], eax"])
    sequence(0x1B182B, 0x1B1831, ["cmp dword ptr [ebx + 0x134], eax"])
    sequence(0x1F311A, 0x1F3120, ["mov eax, dword ptr [ecx + 0x134]"])
    types = read(0x1A79D0, 0x1A7A16)
    names = [address(data.index(name.encode("ascii") + b"\0")) for name in layout["drills"]]
    check(len(names) == 6 and types[0].op_str == "eax, eax" and
          [op.operands[1].imm for op in types if op.mnemonic == "cmp"] == [1, 2, 3, 4, 5] and
          [op.operands[1].imm for op in types if op.mnemonic == "mov"][:-1] == names and
          [op.operands[1].imm for op in read(0x1A7950, 0x1A79CF)
           if op.mnemonic == "mov" and op.op_str.startswith("edx, ")] == names, "drill identifiers")
    return ("Verified 45 fields in both directions. Land field 53 maps to setup stats field 27 (zero-based). "
            "Verified six configured drills in the first capabilities field.")


if __name__ == "__main__":
    steam = Path(os.environ.get("ProgramFiles(x86)", "")) / "Steam/steamapps/common/Empire Total War"
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("exe", nargs="?", type=Path, default=steam / "Empire.exe")
    print(verify(parser.parse_args().exe, json.loads((HERE / "layout.json").read_text(encoding="utf-8"))))
