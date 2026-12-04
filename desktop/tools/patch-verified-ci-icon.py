"""Offline icon repair for one verified, unsigned ETERNAL RANK CI executable.
Does not modify code, headers, or other resources; refuses unknown inputs.
"""
import argparse
import hashlib
import shutil
import struct
from pathlib import Path

BASE = '7fb7d579869061b0c0324d91fb9049774ff4a89d10a0161366ef8a392acd18fc'
ICON = '73b36316ffeccd6b142dc5fb9fdd3e1ad7c9a81980ae5aa0477f0f615d24156f'


def sha(path):
    with path.open('rb') as f:
        return hashlib.file_digest(f, 'sha256').hexdigest()


def patch(source, icon, output):
    if output.exists() or sha(source) != BASE or sha(icon) != ICON:
        raise ValueError('Unknown input or output already exists')
    b = icon.read_bytes()
    if struct.unpack_from('<HHH', b) != (0, 1, 7):
        raise ValueError('Unexpected ICO layout')
    raw, rva = 0xedeea00, 0xef4e000
    start, end, group = 0xe784, 0x246f0, 0x248b4
    data = bytearray()
    descriptors = bytearray()
    new_group = bytearray(b[:6])
    for i in range(7):
        entry = struct.unpack_from('<BBBBHHII', b, 6 + i*16)
        size, offset = entry[-2:]
        if offset + size > len(b) or b[offset:offset+8] != b'\x89PNG\r\n\x1a\n':
            raise ValueError('Invalid icon image')
        descriptors += struct.pack('<IIII', rva + start + len(data), size, 0, 0)
        new_group += struct.pack('<BBBBHHIH', *entry[:-1], i+1)
        data += b[offset:offset+size]
        data += b'\0' * (-len(data) % 4)
    if len(data) > end-start:
        raise ValueError('Icons exceed original resource region')
    data += b'\0' * (end-start-len(data))
    # Fixed offsets are safe only for the byte-exact pinned executable above.
    edits = [(raw+0x8d0, descriptors), (raw+start, data), (raw+group, new_group)]
    with source.open('rb') as src:
        src.seek(0x3c)
        pe = struct.unpack('<I', src.read(4))[0]
        src.seek(pe+24+112+4*8)
        if src.read(8) != b'\0'*8:
            raise ValueError('Signed executable not supported')
        src.seek(raw+group)
        if struct.unpack('<HHH', src.read(6)) != (0,1,7):
            raise ValueError('Unexpected PE icon group')
    shutil.copyfile(source, output)
    try:
        with output.open('r+b') as dst:
            for offset, payload in edits:
                dst.seek(offset)
                dst.write(payload)
        # Re-read every resource and ensure all other bytes are unchanged.
        with source.open('rb') as src, output.open('rb') as dst:
            previous = 0
            for offset, payload in edits:
                remaining = offset-previous
                while remaining:
                    n = min(remaining, 1024*1024)
                    if src.read(n) != dst.read(n):
                        raise ValueError('Unexpected executable change')
                    remaining -= n
                src.seek(len(payload), 1)
                if dst.read(len(payload)) != payload:
                    raise ValueError('Icon resource write mismatch')
                previous = offset+len(payload)
            while chunk := src.read(1024*1024):
                if chunk != dst.read(len(chunk)):
                    raise ValueError('Unexpected executable change')
            if dst.read(1):
                raise ValueError('Unexpected executable size')
    except Exception:
        output.unlink(missing_ok=True)
        raise
    print('PE icon resources updated; all other bytes unchanged:', sha(output))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ('source', 'icon', 'output'):
        parser.add_argument(name, type=Path)
    args = parser.parse_args()
    patch(args.source, args.icon, args.output)
