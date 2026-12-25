#!/usr/bin/env python3
"""Pure-Python ELF64 (PIE/NX/Full-RELRO/RPATH) and PE32/PE32+ (ASLR/DEP/HIGH_ENTROPY_VA) parsers."""
from __future__ import annotations

import struct
from typing import Any

ELF_MAGIC, ELFCLASS64, ET_DYN = b"\x7fELF", 2, 3
PT_LOAD, PT_DYNAMIC, PT_GNU_STACK, PT_GNU_RELRO, PF_X = 1, 2, 0x6474E551, 0x6474E552, 0x1
DT_NULL, DT_STRTAB, DT_RPATH, DT_BIND_NOW, DT_RUNPATH, DT_FLAGS, DT_FLAGS_1 = (
    0, 5, 15, 24, 29, 30, 0x6FFFFFFB,
)
DF_BIND_NOW, DF_1_NOW = 0x8, 0x1

PE_MAGIC_32, PE_MAGIC_32PLUS = 0x10B, 0x20B
DLLCHAR_HIGH_ENTROPY_VA, DLLCHAR_DYNAMIC_BASE, DLLCHAR_NX_COMPAT, DLLCHAR_GUARD_CF = 0x0020, 0x0040, 0x0100, 0x4000


def _is_unsafe_rpath_entry(entry: str) -> bool:
    if entry == "" or entry == "." or entry.startswith("./"):
        return True
    if entry in {"/tmp", "/var/tmp"} or entry.startswith(("/tmp/", "/var/tmp/")):
        return True
    if not entry.startswith(("/", "$ORIGIN", "${ORIGIN}")):
        return True
    return False


def _vaddr_to_offset(vaddr: int, load_segs: list[tuple[int, int, int]], data_len: int) -> int | None:
    for seg_vaddr, seg_off, seg_filesz in load_segs:
        if seg_vaddr <= vaddr < seg_vaddr + seg_filesz:
            off = seg_off + (vaddr - seg_vaddr)
            if 0 <= off < data_len:
                return off
    if not load_segs and 0 <= vaddr < data_len:
        return vaddr
    return None


def _read_cstr(data: bytes, offset: int) -> str:
    if offset < 0 or offset >= len(data):
        return ""
    end = data.find(b"\x00", offset)
    raw = data[offset:] if end == -1 else data[offset:end]
    return raw.decode("utf-8", errors="replace")


def analyze_elf_bytes(data: bytes, label: str, enforce: bool = True) -> dict[str, Any]:
    res: dict[str, Any] = {
        "target": label, "format": "ELF64", "enforced": enforce,
        "passed": False, "violations": [], "telemetry": {},
    }
    if len(data) < 64 or data[:4] != ELF_MAGIC:
        res["violations"].append("Not a valid ELF binary")
        return res
    if data[4] != ELFCLASS64:
        res["violations"].append(f"Unsupported ELF class {data[4]} (expected ELF64)")
        return res
    endian = "<" if data[5] == 1 else ">" if data[5] == 2 else None
    if endian is None:
        res["violations"].append(f"Invalid ELF endianness marker: {data[5]}")
        return res

    e_type = struct.unpack_from(f"{endian}H", data, 16)[0]
    e_phoff = struct.unpack_from(f"{endian}Q", data, 32)[0]
    e_phentsize, e_phnum = struct.unpack_from(f"{endian}HH", data, 54)

    pie = e_type == ET_DYN
    has_gnu_stack, stack_nx, has_relro, has_bind_now = False, False, False, False
    load_segs: list[tuple[int, int, int]] = []
    dyn_seg: tuple[int, int] | None = None

    if e_phnum > 0 and e_phentsize >= 56:
        for i in range(e_phnum):
            off = e_phoff + i * e_phentsize
            if off + 56 > len(data):
                res["violations"].append("Truncated ELF program header table")
                break
            p_type, p_flags, p_offset, p_vaddr, _paddr, p_filesz, _memsz, _align = struct.unpack_from(
                f"{endian}IIQQQQQQ", data, off
            )
            if p_type == PT_LOAD:
                load_segs.append((p_vaddr, p_offset, p_filesz))
            elif p_type == PT_DYNAMIC:
                dyn_seg = (p_offset, p_filesz)
            elif p_type == PT_GNU_STACK:
                has_gnu_stack = True
                stack_nx = (p_flags & PF_X) == 0
            elif p_type == PT_GNU_RELRO:
                has_relro = True

    rpaths: list[str] = []
    unsafe_rpaths: list[str] = []
    if dyn_seg is not None:
        dyn_off, dyn_sz = dyn_seg
        strtab_vaddr: int | None = None
        rpath_offsets: list[int] = []
        pos = dyn_off
        end = min(dyn_off + dyn_sz, len(data))
        while pos + 16 <= end:
            d_tag, d_val = struct.unpack_from(f"{endian}qQ", data, pos)
            pos += 16
            if d_tag == DT_NULL:
                break
            if d_tag == DT_STRTAB:
                strtab_vaddr = d_val
            elif d_tag in (DT_RPATH, DT_RUNPATH):
                rpath_offsets.append(d_val)
            elif d_tag == DT_BIND_NOW:
                has_bind_now = True
            elif d_tag == DT_FLAGS and (d_val & DF_BIND_NOW):
                has_bind_now = True
            elif d_tag == DT_FLAGS_1 and (d_val & DF_1_NOW):
                has_bind_now = True
        if strtab_vaddr is not None and rpath_offsets:
            strtab_off = _vaddr_to_offset(strtab_vaddr, load_segs, len(data))
            if strtab_off is not None:
                for roff in rpath_offsets:
                    val = _read_cstr(data, strtab_off + roff)
                    rpaths.append(val)
                    for entry in val.split(":"):
                        if _is_unsafe_rpath_entry(entry):
                            unsafe_rpaths.append(entry)

    if not pie:
        res["violations"].append(f"PIE missing: e_type={e_type} (expected ET_DYN=3)")
    if not has_gnu_stack:
        res["violations"].append("NX missing: PT_GNU_STACK program header not found")
    elif not stack_nx:
        res["violations"].append("NX disabled: PT_GNU_STACK has PF_X executable stack flag")
    if not has_relro:
        res["violations"].append("RELRO missing: PT_GNU_RELRO program header not found")
    elif not has_bind_now:
        res["violations"].append("Full RELRO missing (partial RELRO only): PT_DYNAMIC lacks BIND_NOW/DF_1_NOW")
    if unsafe_rpaths:
        res["violations"].append(f"Unsafe DT_RPATH/DT_RUNPATH entries detected: {unsafe_rpaths}")

    res["telemetry"] = {
        "e_type": e_type, "pie": pie, "nx": has_gnu_stack and stack_nx,
        "relro": has_relro, "bind_now": has_bind_now, "full_relro": has_relro and has_bind_now,
        "rpaths": rpaths, "unsafe_rpaths": unsafe_rpaths,
    }
    res["passed"] = (not res["violations"]) or (not enforce)
    return res


def analyze_pe_bytes(data: bytes, label: str, enforce: bool = True) -> dict[str, Any]:
    res: dict[str, Any] = {
        "target": label, "format": "PE", "enforced": enforce,
        "passed": False, "violations": [], "telemetry": {},
    }
    if len(data) < 64 or data[:2] != b"MZ":
        res["violations"].append("Not a valid PE binary (missing MZ header)")
        return res
    e_lfanew = struct.unpack_from("<I", data, 0x3C)[0]
    if e_lfanew + 24 > len(data) or data[e_lfanew : e_lfanew + 4] != b"PE\x00\x00":
        res["violations"].append("Invalid PE signature at e_lfanew")
        return res
    opt_size = struct.unpack_from("<H", data, e_lfanew + 20)[0]
    opt_off = e_lfanew + 24
    if opt_size < 72 or opt_off + 72 > len(data):
        res["violations"].append("PE optional header too small to read DllCharacteristics")
        return res
    magic = struct.unpack_from("<H", data, opt_off)[0]
    if magic not in (PE_MAGIC_32, PE_MAGIC_32PLUS):
        res["violations"].append(f"Unsupported PE optional header magic: 0x{magic:x}")
        return res
    dll_chars = struct.unpack_from("<H", data, opt_off + 70)[0]
    aslr = bool(dll_chars & DLLCHAR_DYNAMIC_BASE)
    dep = bool(dll_chars & DLLCHAR_NX_COMPAT)
    high_entropy_va = bool(dll_chars & DLLCHAR_HIGH_ENTROPY_VA)
    guard_cf = bool(dll_chars & DLLCHAR_GUARD_CF)

    if not aslr:
        res["violations"].append("ASLR missing: DllCharacteristics lacks DYNAMIC_BASE (0x0040)")
    if not dep:
        res["violations"].append("DEP/NX missing: DllCharacteristics lacks NX_COMPAT (0x0100)")
    if magic == PE_MAGIC_32PLUS and not high_entropy_va:
        res["violations"].append("High-Entropy ASLR missing: PE32+ lacks HIGH_ENTROPY_VA (0x0020)")

    res["format"] = "PE32+" if magic == PE_MAGIC_32PLUS else "PE32"
    res["telemetry"] = {
        "dll_characteristics": f"0x{dll_chars:04x}", "aslr": aslr, "dep_nx": dep,
        "high_entropy_va": high_entropy_va, "guard_cf": guard_cf,
    }
    res["passed"] = (not res["violations"]) or (not enforce)
    return res
