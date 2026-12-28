"""Trace the database startup and unit title lookup on the supported installation.

This inspects the file on disk. No process, injected code or modifications.
"""
import argparse
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "firing" / "engine"))
from audit import DEFAULT, Empire, check, ordered  # noqa: E402


def verify(e):
    def sequence(start, stop, *parts):
        ordered(e.code(start, stop - start), *parts)

    def call(destination):
        return "call " + hex(e.address(destination))

    def string(offset, value):
        addr = e.address(offset)
        check(e.string(addr) == value, "lookup string")
        return hex(addr)

    vfs = 0x10E23F0
    check([e.ptr(vfs + i) for i in (8, 24, 108)] == [0xA18690, 0xA195E0, 0xA19F40], "VFS methods")
    sequence(0xA1EF34, 0xA1EF50, call(0xA17DC0), "[0x17c5970], eax")
    sequence(0xA17DE6, 0xA17DFA, "[eax], " + hex(e.address(vfs)))
    sequence(0x102D8, 0x102ED, call(0xA1EEF0), "esi, eax", "[esp + 0x40], esi")
    sequence(0x104E6, 0x105B4, "esi, dword ptr [esp + 0x40]", "edx, dword ptr [esi]",
             "[edx + 8]", "call eax", "test al, al", "push esi", call(0x112E0))
    # This pass groups 1, 2 and 4 separately. The next two loops here are for
    # the first and third groups. No inference about which duplicate path wins.
    sequence(0xA187A5, 0xA18830, "[edi + 0x14]", "cmp eax, 1", call(0x27A0),
             "cmp eax, 2", call(0x27A0), "cmp eax, 4", "[esp + 0x50]", call(0x27A0))
    sequence(0xA1887C, 0xA1897C, "edi, dword ptr [esp + 0x58]", call(0xA123B0),
             "[esp + 0x54]", "edi + ecx*4", "esi, edi", "[esi]", call(0xA123B0))
    sequence(0x11357, 0x11361, "[ebp + 8]", "push ecx", "push eax", call(0xABA860))
    sequence(0xABAF62, 0xABB004, "eax, dword ptr [esp + 0x24]", "[edi + 0x62c], eax",
             "ecx, edi", call(0xADB680))
    sequence(0xADB70A, 0xADB787, "eax, " + string(0x10F4FE0, "text/localisation.loc"),
             call(0x9D49F0), call(0xA0DAD0), "[esi + 0x628], eax",
             string(0x10F4FF8, "Opened stringtable"), "[esi + 0x62c]", "[eax + 0x18]", "call edx",
             string(0x10F5020, "Done m_vfs.load_mods"))
    sequence(0xA19668, 0xA19687, "edi, 3", "[ecx + 8], edi", call(0xA132C0))
    sequence(0xA19738, 0xA197B5, "cmp byte ptr [0x17c596c]", "je " + hex(e.address(0xA198AE)),
             "[eax + 0x14], edi", call(0xA123B0))
    sequence(0xA198AE, 0xA198CD, "[0x169856c]", "[0x1698570]", "push esi", call(0xA123B0))

    # The constructor opens the named resource, tests the LOC v1 header and
    # inserts exactly the declared row count into its lookup table.
    sequence(0xA0DAFF, 0xA0DB2C, call(0xA0C260), "esi, eax", "eax, esi")
    seq = 0x10E2030
    sequence(0xA0C299, 0xA0C2D1, "[ebp], " + hex(e.address(seq)), "ebp + 0x54", call(0xA5AF00))
    sequence(0xA0C3E8, 0xA0C4EB, call(0xA1EEF0), "edx, dword ptr [eax]", "[edx + 0x6c]", "call edx", "0x434f4c",
             call(0x951C10), "[esp + 0x18], edi", call(0x951C10), "[ebp + 4], eax")
    sequence(0xA0C652, 0xA0C6D4, "ebp + 0x54", call(0xA5AFA0), "add ebx, 1",
             "cmp ebx, dword ptr [ebp + 4]", "jb " + hex(e.address(0xA0C4F0)))

    # Follow the stored string table through the unit row builder. The title
    # uses field zero, while the short and long descriptions use another key.
    sequence(0xADB770, 0xADBB61, "call edx", call(0xACCE90))
    sequence(0xACCF06, 0xACCFDA, "edi, dword ptr [esi + 0x628]", "push edi", call(0xBC7120))
    sequence(0xBC713F, 0xBC7185, string(0x11120CC, "units_tables"), "[esp + 0x38]",
             "[esp + 0x20], edx", call(0xC25D90))
    sequence(0xC25E77, 0xC25E8B, "[esp + 0x34]", "[esp + 0x30]", "push ecx", call(0xC32530))
    sequence(0xC325B0, 0xC325E4, "[eax + ecx*4]", "ecx, dword ptr [ebx + 0xc]",
             "push esi", "push edx", call(0xBC6220))
    sequence(0xBC623A, 0xBC62E3, "ebp, dword ptr [esp + 0x3c]",
             string(0x11129FC, "units_on_screen_name_%S"), "esi, ecx", "[ebp]", "[eax]",
             call(0x48CB0), "[esi]", "[edx + 8]", "ecx, esi", "call eax", "[esp + 0x24], eax",
             string(0x1112A14, "unit_description_texts_description_text_%S"))
    sequence(0xBC6378, 0xBC6396, string(0x1112A40, "unit_description_texts_long_description_text_%S"),
             "[ebp + 0x34]")
    check(e.ptr(seq + 8) == 0xA0CD30, "title lookup")
    sequence(0xA0CD4F, 0xA0CDA5, "ecx + 0x54", call(0x917760), "eax + 0x10", "xor esi, esi")
    sequence(0xA0CDC5, 0xA0CE23, "[0x19ec804], eax", call(0x9D2FF0),
             "test esi, esi", "eax, esi", "jne " + hex(e.address(0xA0CE23)), "eax, 0x19ec804")
    sequence(0x9D303D, 0x9D3059, call(0x9E4230), "[esi + 0x38], eax", "add eax, 0x38")
    sequence(0x9E4269, 0x9E4273, string(0x1071773, ""), call(0x9D49F0))
    sequence(0xBC6500, 0xBC654E, "edx, dword ptr [esp + 0x24]", "test edx, edx", "push edx", call(0xBC6590))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("exe", type=Path, nargs="?", default=DEFAULT)
    verify(Empire(parser.parse_args().exe))
    print("Verified startup order, named LOC v1 reader, unit name formatting and empty default.")
    print("The text catalogue opens before the database mod pass. Runtime file priority remains unverified.")
