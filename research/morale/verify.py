"""Read-only checks for the two morale tables, contact penalties and rally logic."""
import argparse
from pathlib import Path
import struct
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "firing" / "engine"))
from audit import DEFAULT, Empire, check, ordered, labels, decision  # noqa: E402
from mechanics import volley_flag  # noqa: E402

LAND = ["impetuous", "eager", "confident", "steady", "shaken", "wavering", "broken"]
TRAINING = ["mob", "rabble", "poorly_trained", "trained", "well_trained", "elite"]


def call(e, pos):
    return "call " + hex(e.address(pos))


def branch(e, op, pos):
    return op + " " + hex(e.address(pos))


def between(e, start, end, *parts):
    ordered(e.code(start, end-start), *parts)


def bindings(e, ship):
    # Follow the named table all the way to the integer loaded by each comparison.
    table = "kv_naval_morale" if ship else "kv_morale"
    root = 0xADB0F0 if ship else 0xADAFE0
    load = 0x297518 if ship else 0x1E5AF2
    constructor = 0xC3E2E0 if ship else 0xC3DB80
    code = e.code(root, 0xA5)
    check(table+"_table" in e.literals(code, "push"), table)
    check("_"+table+"_tables" in e.literals(code, "mov"), table+" path")
    check(constructor in e.jumps(code), table+" constructor")
    ordered(e.code(load, 8), call(e, root), "[esi + "+("0x3c" if ship else "0x5c")+"], eax")
    between(e, 0xC581BC, 0xC581E0, "cvttss2si edx, dword ptr [eax + 4]",
            "[esp + 0x24], edx", call(e, 0x4DB00))
    ordered(e.code(0x4DB4F, 5), "eax, dword ptr [edx]", "[esi + 0x48], eax")
    code = e.code(constructor, 0x5B0 if ship else 0x5F0)
    out = {}
    for i, ins in enumerate(code[:-3]):
        names = e.literals([ins], "push")
        if not names or e.jumps(code[i+3:i+4]) != [0xC58140]:
            continue
        name = names[0]
        field, arg = code[i+1:i+3]
        if field.mnemonic != "lea" or "[edi +" not in field.op_str:
            continue
        check(arg.mnemonic == "push" and arg.op_str == field.op_str.split(",")[0], name)
        offset = field.operands[1].mem.disp + 0x48
        check(offset not in out and name not in out.values(), name)
        out[offset] = name
    return out


def transition_table(e, ship, keys):
    # The state's jump table supplies the association between named bounds and
    # state numbers. Check both the signed comparison AND the actual write.
    if ship:
        start, table, stop = 0x298CF5, 0x298FA0, 0x298E0A
        names, prefix, state, score, config = LAND[1:], "sms_", "8", "0x10", "0x3c"
        counters, constants = ["0x38", "0x34"], {"ebp": 2, "edi": 3}
    else:
        start, table, stop = 0x1E7A2D, 0x1E7D8C, 0x1E7B7C
        names, prefix, state, score, config = LAND, "ums_", "0x18", "0x20", "0x5c"
        counters, constants = ["0x54", "0x50"], {"edi": 2, "edx": 4}
    n = len(names)
    cell = "dword ptr [esi + "+state+"]"
    ordered(e.code(start, 42), "mov "+list(constants)[0]+", 2", "eax, "+cell, "cmp eax, "+str(n-1),
            "mov "+list(constants)[1]+", "+str(list(constants.values())[1]), branch(e, "ja", stop),
            "jmp dword ptr [eax*4 + "+hex(e.address(table))+"]")
    addresses = [e.ptr(table+4*i) for i in range(n)] + [stop]
    check(all(a < b for a, b in zip(addresses, addresses[1:])), "case order")
    for index, name in enumerate(names):
        code = e.code(addresses[index], addresses[index+1]-addresses[index])
        if index >= n-2:
            ordered(code[:2], "cmp dword ptr [esi + "+counters[index-n+2]+"], 0", branch(e, "jge", stop))
        loads = {i.op_str.split(",")[1].strip(): i.op_str.split(",")[0] for i in code
                 if i.mnemonic == "mov" and ", dword ptr [esi + " in i.op_str}
        base = loads["dword ptr [esi + "+config+"]"]
        value = loads["dword ptr [esi + "+score+"]"]
        edges = []
        for j, ins in enumerate(code):
            if ins.mnemonic == "cmp" and ins.op_str.startswith(value+", dword ptr ["+base+" +"):
                edges.append((keys[ins.operands[1].mem.disp], code[j+1].mnemonic))
                if edges[-1][1] == "jge":
                    check(e.jumps([code[j+1]], "jge") == [stop], name+" lower bound")
                else:
                    check(e.jumps([code[j+1]], "jle") == [next(e.filepos(c.address) for c in code[j+2:]
                          if c.mnemonic == "cmp" and c.op_str.startswith(value+", "))], name+" upper bound")
        stem = prefix+name+"_threshold_"
        check(edges == ([(stem+"upper", "jle")] if index else [])+[(stem+"lower", "jge")], name)
        writes = [i.op_str.split(", ")[1] for i in code if i.mnemonic == "mov" and i.op_str.startswith(cell+",")]
        check([constants[w] if w in constants else int(w) for w in writes] ==
              ([index-1] if index else []) + [index+1], name+" destinations")
    return n


def counters(e, land, sea):
    check([land[i] for i in [0x564, 0x5B0]] == ["waver_base_timeout", "broken_finish_base_timeout"],
          "land counters")
    check([sea[i] for i in [0x11DC, 0x1228]] == ["ship_waver_base_timeout", "ship_broken_finish_base_timeout"],
          "sea counters")
    between(e, 0xF3522, 0xF3537, "movzx eax, byte ptr [ebp + 0xc80]", "mov ecx,", "push eax", "push ecx",
            call(e, 0x4AD10))
    check(e.literals(e.code(0xF3522, 0x15), "mov") == ["Experience"], "experience field")
    between(e, 0x2A8780, 0x2A87A7, "movzx eax, byte ptr [ecx + 0xc80]", "ret ",
            "movzx eax, byte ptr [eax + 0x1e00]", "ret ")
    between(e, 0x1E781B, 0x1E7822, "esi, ecx", call(e, 0x1E7750))
    for pos, end, state, value, first, second in [
            (0x1E776E, 0x1E7799, "0x18", "5", "0x50", "0x54"),
            (0x298A15, 0x298A40, "8", "4", "0x34", "0x38")]:
        between(e, pos, end, "[esi + "+state+"]", "sub eax, "+value, "je ", "sub eax, 1", "jne ",
                "[esi + "+first+"]", "cmp eax, -1", "jle ", "add eax, -1", "[esi + "+first+"], eax",
                "[esi + "+second+"]", "cmp eax, -1", "jle ", "add eax, -1", "[esi + "+second+"], eax")
    between(e, 0x1E7C0B, 0x1E7C38, "cmp edi, ebx", "je ", "cmp edi, 5", "jne ",
            "[eax + 0xc80]", "[esi + 0x5c]", "ecx, [eax + eax*4]", "add ecx, dword ptr [edx + 0x564]",
            "[esi + 0x54], ecx")
    between(e, 0x298E2E, 0x298E58, "cmp ecx, eax", "je ", "cmp ecx, 4", "jne ",
            "[eax + 0x1e00]", "[esi + 0x3c]", "eax, [eax + eax*4]", "add eax, dword ptr [ecx + 0x11dc]",
            "[esi + 0x38], eax")
    for pos, end, route, xp, base, where, count in [
            (0x1E7C46, 0x1E7C8F, "0x1c", "0xc80", "0x5b0", "0x50", "0x48"),
            (0x298E64, 0x298EAA, "0xc", "0x1e00", "0x1228", "0x34", "0x32")]:
        between(e, pos, end, "[esi + "+route+"]", "cmp eax,", "je ", "cmp eax, "+("2" if xp == "0xc80" else "ebp"),
                "jne ", "byte ptr [edx + "+xp+"]", "ecx, [eax + eax*4]", "[eax + "+base+"]",
                "add ecx, ecx", "add ecx, ecx", "sub eax, ecx", "xor ecx, ecx", "test eax, eax",
                "setle cl", "add byte ptr [esi + "+count+"], 1", "sub ecx, 1", "and eax, ecx",
                "[esi + "+where+"], eax")
    # Both have early paths around the normal state comparison.
    between(e, 0x1E7A0A, 0x1E7A25, "[esi + 0x18], 6", "jne ", "[ecx + 0x434]", "jge ", "[esi + 0x18], 7")
    between(e, 0x298B09, 0x298B65, "edx, 6", "[esi + 8], 5", "jne ", "[eax + 0x940]", "jge ", "[esi + 8], edx")
    between(e, 0x298C01, 0x298C36, "[esi + 0x34], ebx", "jge ", "[esi + 8], 4", "[esi + 0xc], ebx",
            "[ecx + 0x1e00]", "[edi + 0x11dc]", "[esi + 0x38], eax")


def training(e):
    # Reuse the independent decoding of the land schema tail and copy path.
    volley_flag(e)
    between(e, 0xBC12CC, 0xBC1311, "[ebp + 0xac]", call(e, 0x281F40), "[ebp + 0xb0]",
            call(e, 0x281F40), "[ebp + 0xb4], edx")
    between(e, 0xBC216A, 0xBC21B0, "[ebx + 0xfe]", "[edi + 0x31], dl",
            "[ebx + 0xff]", "[edi + 0x32], al")
    between(e, 0xBC22CC, 0xBC22E0, "esi, [ebx + 0xb0]", call(e, 0xBC1DF0), "[edi + 0x3c], eax")
    check(e.literals(e.code(0xBC1DF0, 127), "mov", "edx") == TRAINING, "training keys")
    for i in range(6):
        check(e.literals(e.code(e.ptr(0xBC1DCC+i*4), 5), "mov") == [TRAINING[i]], "training ID")
    between(e, 0xBC1D5D, 0xBC1DAB, "cmp eax, 5", branch(e, "ja", 0xBC1DA1), "jmp dword ptr [eax*4 +")
    between(e, 0xBC1E5B, 0xBC1E6F, call(e, 0x9D5FC0), "neg al", "sbb eax, eax", "add eax, 6", "ret ")
    between(e, 0xF508C, 0xF50B0, "add esi, 0xc4", "ecx, 0x1c", "edi, [esp + 0x14]", "rep movsd",
            "[esp + 0x45], 0", "je ", "mov ecx,", call(e, 0xF58F0))
    check(e.literals(e.code(0xF508C, 36), "mov") == ["disciplined"], "discipline label")
    between(e, 0x1E7A77, 0x1E7A92, "[ecx + 0xf0]", "jle ", "[eax + 0xf6], 1", "jne ", "[esi + 0x18], 0")
    between(e, 0x1E7B35, 0x1E7B50, "[eax + 0x39c]", "jge ", call(e, 0x1CA5E0), "test al, al", "je ",
            "[esi + 0x18], 6")


def rally(e, keys):
    check([keys[k] for k in [0xE4C, 0xE98, 0xEE4]] == ["ume_concerned_general_"+suffix for suffix in
          ["dead", "fled_recently", "died_recently"]], "command shock")
    between(e, 0x1E5ED8, 0x1E5F19, "[eax + 0x1b4], 0", "seta cl", "[eax + 0x1b0], 0",
            branch(e, "je", 0x1E6004), "[eax + 0x1b8], 0", "jbe ", "[ecx + 0xe98]", "push 0x12")
    between(e, 0x1E6004, 0x1E6033, "test cl, cl", branch(e, "je", 0x1E6022), "[eax + 0xf5], 0",
            branch(e, "jne", 0x1E6022), "[ecx + 0xee4]", "push 0x10", branch(e, "jmp", 0x1E602E),
            "[eax + 0xe4c]", "push 0x11", call(e, 0x1E76A0))
    between(e, 0x1E7921, 0x1E7971, "add dword ptr [esi + 0x20], edx", "[eax + 0xce0], 1",
            "je ", "[eax + 0xf5], 0", "je ", "[esi + 0x41], 0", "[esi + 0x18], 5", "[eax + 0x39c]",
            "[esi + 0x41], 0", "jne ", "[esi + 0x54], 0", "jle ", "[esi + 0x20], eax")
    # Initial strength, unit template and current living men are separate reads.
    for p, name, field in [(0x128BA68, "initial_number_of_men", "0xb44"),
                           (0x128BA70, "number_of_men_alive", "0x178")]:
        check(e.string(e.word(p)) == name, name)
        ordered(e.code(e.ptr(p+4), 0x55), "[esi + 4]", "[edx + "+field+"]", "fild ")
    between(e, 0x1C54E8, 0x1C5502, "ecx, dword ptr [ebp + 0x178]", "[ebp + 0xb44], ecx")
    between(e, 0xBC08F1, 0xBC0929, "push ebp", call(e, 0x281F40), "[ecx]", "[ebp + 4], edx")
    between(e, 0xBC2DCC, 0xBC2DD2, "edx, dword ptr [ebx + 4]", "[esi + 8], edx")
    between(e, 0xF51D9, 0xF51DF, "edx, dword ptr [esi + 8]", "[ebx + 8], edx")
    between(e, 0x1C4E2C, 0x1C4E4C, "edx, [ebp + 0xb4c]", "push edx", call(e, 0x1E5A50))
    between(e, 0x1E5A70, 0x1E5AE0, "xor ebx, ebx", "[esi + 0x18], 3", "[esi + 0x48], bl")
    between(e, 0x1E7BFA, 0x1E7C0B, "edi, dword ptr [esi + 0x18]", "cmp edi, 7", "sete al",
            "add eax, 2", "[esi + 0x1c], eax")
    between(e, 0x1E7971, 0x1E7992, "edi, 2", "[esi + 0x1c], edi", "jne ", call(e, 0x1E5C30),
            "test al, al", branch(e, "je", 0x1E7A08), "[esi + 0x50], 0", "jge ")
    between(e, 0x1E79FF, 0x1E7A0A, "eax, esi", call(e, 0x1E5E10), "jmp ", "xor bl, bl")
    between(e, 0x1E5C4C, 0x1E5CE8, "ecx, 2", "[edi + 0x1c], ecx", "[edi + 0x48]", "cmp bl, 3",
            branch(e, "jae", 0x1E5CB1), call(e, 0x8A150), "cmp bl, 1", "[eax + 0x178]", "[eax + 0x28]",
            "sar eax, 2", "cmp ecx, eax", "jae ", "xor al, al", "ret ", "cmp bl, 2",
            "[eax + 0x178]", "[eax + 0x28]", "sar eax, 1", "cmp ecx, eax", branch(e, "jb", 0x1E5DF0))
    between(e, 0x1E5CE8, 0x1E5E0A, call(e, 0x195160), "cmp al, 1", "je ", call(e, 0x2D4200),
            "[eax + 0xf5], 0", "je ", "mulss xmm1, dword ptr [0x1463628]",
            "mulss xmm1, dword ptr [0x1559d00]", "comiss xmm1, xmm0", "jbe ", "mov al, 1", "xor al, al")
    for address, num in [(0x1463628, 0.5), (0x1559D00, 1/3)]:
        check(abs(struct.unpack_from("<f", e.data, e.filepos(address))[0]-num) < 0.000001, "rally multiplier")
    between(e, 0x1E5E10, 0x1E5E43, "[eax + 0x18], 5", "[eax + 0x1c], 0", "[eax + 0x44], 1",
            "[eax + 0x50], 0xffffffff", "[ecx + 0xc80]", "[ecx + 0x564]", "[eax + 0x54], edx")
    check(e.literals(e.code(0x1B1E01, 91), "push") == ["rallying", "routing", "wavering"], "status labels")
    between(e, 0x1B1E01, 0x1B1E5C, "[esi + 0xb90], 1", "[esi + 0xb4c]", call(e, 0x1E5C00), "[esi + 0xb64], 5")
    between(e, 0x1E5C00, 0x1E5C2C, "[eax + 0x1c]", "cmp eax, 2", "je ", "cmp eax, 3", "je ")


def contact(e, keys):
    _, categories, skills = labels(e)
    decision(e, categories, skills)
    check(sorted(categories[n] for n in ["cavalry", "cavalry_camels", "dragoons"]) == [0, 3, 5],
          "mounted classes")
    check([skills[n] for n in ["pike_square_formation", "square_formation", "dismount"]] == [0, 1, 15],
          "formation IDs")
    check([keys[i] for i in (0x1144, 0x1190, 0x11DC, 0x1228)] ==
          ["was_attacked_in_front", "was_attacked_in_flank", "was_attacked_in_rear", "fighting_cavalry"],
          "contact keys")
    between(e, 0x1E7880, 0x1E7891, call(e, 0x1E5ED0), call(e, 0x1E6080), call(e, 0x1E6860))
    between(e, 0x1E7270, 0x1E72A0, "[eax + 0xce0]", "cmp ecx, 1", "ja ", "xor eax, eax", "ret ")
    between(e, 0x1E7384, 0x1E74B8, "[0x146421c]", "comiss xmm0, xmm2", branch(e, "ja", 0x1E7284),
            "[esi + 0x640]", call(e, 0x88C90), call(e, 0x88DA0), "comiss xmm0, xmm1", "jb ",
            "comiss xmm6, xmm1", branch(e, "jae", 0x1E7284), "comiss xmm1, xmm0", "jb ",
            "comiss xmm1, xmm4", "mov eax, 2", "jae ", "mov eax, 1")
    check(struct.unpack_from("<f", e.data, e.filepos(0x146421C))[0] == 4, "close distance squared")
    for p, sign in [(0x88C90, "subss"), (0x88DA0, "addss")]:
        ordered(e.code(p, 0x105), "[ecx + 0xc]", "[ecx + 0x10]", "[0x1463628]", "[ecx + 0x1c]",
                "addss xmm2, xmm1", "addss xmm1, xmm4", sign+" xmm2, xmm0", sign+" xmm0, xmm3")
    between(e, 0x1E68AF, 0x1E6A5A, "[esp + 0x17], 0", "jbe ", call(e, 0x1E7270), "cmp ebp, 2",
            "[esp + 0x16], 1", "cmp ebp, 1", "[esp + 0x2c], 1", "cmp esi, dword ptr [eax]",
            branch(e, "je", 0x1E6A5A), "[eax + 0x11dc]", "[ecx + 0x1190]", "[edx + 0x1144]",
            "call eax", "test al, al", "je ", "add ebp, ebp", "[esi + 0x24]", "[ecx + 0xc]", "edx, 0xf",
            "cmp eax, 5", "cmp eax, 3", "[esi + 0xce0], edx", "[eax + 0x100]", "cmp eax, 2", "sub ebp, 2",
            "sub ebp, 4", "push 0x14", call(e, 0x1E76A0), "[ebx + 0x41], 1")
    between(e, 0x1E6A5A, 0x1E6B14, "[ecx + 0xce0]", "cmp eax, 1", "test eax, eax", "mov dl, 1",
            "[ecx + 0x24]", "[eax + 0xc]", "cmp eax, 5", "cmp eax, 3", "[ecx + 0xce0], 0xf",
            "[esi + 0x24]", "[ecx + 0xc]", "cmp eax, 5", "cmp eax, 3", "[esi + 0xce0], 0xf",
            "test dl, dl", "jne ", "[esp + 0x17], 1", "[edx + 0x1190]", call(e, 0x1E76A0),
            "[ecx + 0x11dc]", call(e, 0x1E76A0))
    between(e, 0x1E6B14, 0x1E6B69, "[esp + 0x17], 0", "je ", "[ecx + 0x100]", "cmp ecx, 1",
            "[eax + 0x1228]", "je ", "test ecx, ecx", "je ", "cmp ecx, 2", "jne ", "sar eax, 1",
            "cmp ecx, 3", "jne ", "sar eax, 2", "cmp ecx, 4", "je ", "cmp ecx, 5", "je ",
            "test eax, eax", "push 0x21", call(e, 0x1E76A0))


def ships(e, keys):
    check([keys[k] for k in (0x188, 0x1D4, 0x564, 0x5B0, 0x5FC, 0x648, 0x6E0, 0x778)] == [
          "ship_operational_guns_penalty_40", "ship_operational_guns_penalty_75",
          "sme_concerned_admiral_dead", "sme_concerned_admiral_died_recently",
          "sme_concerned_admiral_fled_recently", "sme_concerned_demasted",
          "sme_concerned_on_fire", "sme_concerned_rear_attacked"], "naval effects")
    between(e, 0x298A82, 0x298AA2, call(e, 0x297620), call(e, 0x297780), call(e, 0x297D50))
    between(e, 0x29765D, 0x297741, "[edx + 0x5fc]", "test cl, cl", "je ",
            "[eax + 0x5b0]", "jmp ", "[edx + 0x564]", call(e, 0x298930))
    between(e, 0x297D7F, 0x297DA3, call(e, 0x298670), "cmp eax, 2", "je ",
            "[edx + 0x778]", "push 0xe", call(e, 0x298930))
    check(e.literals(e.code(0xF4CAF, 0x36), "mov") == ["Guns", "Men"], "ship HUD")
    between(e, 0xF4CAF, 0xF4CE4, call(e, 0x3D2740), "[ebp + 0x480]", "push eax", "mov eax,",
            "push eax", "push ecx", "mov eax,")
    between(e, 0x3D2740, 0x3D27D3, "[eax + 0x480]", "xor edi, edi", "xor ebp, ebp", "ebx, [edi + 1]",
            "[eax + 0xf0], bl", "jne ", "[eax + 0x690]", "[eax + 0x1c]", "add edi, ebx", "cmp esi, eax",
            "jb ", "sub esi, eax", "add ebp, ebx", "cmp edi, ebp", "jb ", "eax, dword ptr [eax]", "ret ")
    between(e, 0x2980FC, 0x29816B, "[eax + 0x23c]", "cvtsi2ss xmm0, dword ptr [ecx + 0x64]",
            "comiss xmm0, dword ptr [0x1463620]", branch(e, "jbe", 0x298140), call(e, 0x3D2740),
            "fild ", "fdiv ", "fld dword ptr [0x1463624]", "fcompi ", branch(e, "jb", 0x29814E),
            "[edx + 0x1d4]", "push 0x1b", "jmp ", "fld qword ptr [0x1559de8]", "fcompi ",
            branch(e, "jb", 0x29816B), "[ecx + 0x188]", "push 0x1a", call(e, 0x298930))
    for addr, fmt, v in [(0x1463620, "<f", 0), (0x1463624, "<f", .25), (0x1559DE8, "<d", .6),
                         (0x1464260, "<f", 75), (0x146360C, "<f", .65)]:
        check(abs(struct.unpack_from(fmt, e.data, e.filepos(addr))[0]-v) < 0.000001, "naval thresholds")
    between(e, 0x29816B, 0x2981C7, "[eax + 0x1cd8]", "[0x1464260]", "jbe ", "[ecx + 0x6e0]",
            call(e, 0x298930), "[eax + 0x268], 0", "jne ", "[eax + 0x269], 0", "jne ",
            "[eax + 0x1cc8]", "[0x146360c]", "jbe ", "[eax + 0x648]", call(e, 0x298930))


def verify(e):
    land, sea = bindings(e, False), bindings(e, True)
    check(transition_table(e, False, land) == 7 and transition_table(e, True, sea) == 6, "state counts")
    counters(e, land, sea)
    training(e)
    rally(e, land)
    contact(e, land)
    ships(e, sea)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("exe", type=Path, nargs="?", default=DEFAULT)
    verify(Empire(parser.parse_args().exe))
    print("Verified 24 threshold reads, 13 ordinary states, timers, discipline, rally, cavalry and ship gun checks.")
    print("File inspection only. Other state changes, live results and real-time durations remain unverified.")
