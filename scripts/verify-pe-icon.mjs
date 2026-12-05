import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';

const [exePath, icoPath] = process.argv.slice(2);
assert.ok(exePath && icoPath, 'Usage: node scripts/verify-pe-icon.mjs <exe> <ico>');
const exe = readFileSync(exePath), ico = readFileSync(icoPath);
const u16 = (b, o) => b.readUInt16LE(o);
const u32 = (b, o) => b.readUInt32LE(o);
const digest = b => createHash('sha256').update(b).digest('hex');
assert.equal(digest(ico), '73b36316ffeccd6b142dc5fb9fdd3e1ad7c9a81980ae5aa0477f0f615d24156f');
assert.equal(exe.subarray(0, 2).toString(), 'MZ');
const pe = u32(exe, 60);
assert.equal(exe.subarray(pe, pe + 4).toString('hex'), '50450000');
assert.equal(u16(exe, pe + 4), 0x8664, 'Expected AMD64');
const optional = pe + 24;
assert.equal(u16(exe, optional), 0x20b, 'Expected PE32+');
const sectionTable = optional + u16(exe, pe + 20);
const sections = Array.from({ length: u16(exe, pe + 6) }, (_, i) => {
  const p = sectionTable + i * 40;
  return { va: u32(exe, p + 12), size: u32(exe, p + 16), raw: u32(exe, p + 20) };
});
function fileOffset(rva, size = 1) {
  const s = sections.find(s => rva >= s.va && rva - s.va + size <= s.size);
  assert.ok(s, 'Resource RVA outside file-backed sections');
  const p = s.raw + rva - s.va;
  assert.ok(p + size <= exe.length, 'Truncated resource');
  return p;
}
const resourceRva = u32(exe, optional + 112 + 16);
const resourceSize = u32(exe, optional + 112 + 20);
const root = fileOffset(resourceRva, resourceSize);
function entries(rel) {
  assert.ok(rel + 16 <= resourceSize, 'Truncated directory');
  const p = root + rel;
  const count = u16(exe, p + 12) + u16(exe, p + 14);
  assert.ok(rel + 16 + count * 8 <= resourceSize, 'Truncated entries');
  return Array.from({ length: count }, (_, i) => [u32(exe, p + 16 + i * 8), u32(exe, p + 20 + i * 8)]);
}
function directory(v) { assert.ok(v >= 0x80000000); return v & 0x7fffffff; }
const resources = [];
for (const [type, dir] of entries(0)) {
  if (type !== 3 && type !== 14) continue;
  for (const [id, sub] of entries(directory(dir))) {
    for (const [language, leaf] of entries(directory(sub))) {
      assert.ok(leaf < 0x80000000 && leaf + 16 <= resourceSize);
      const size = u32(exe, root + leaf + 4);
      const p = fileOffset(u32(exe, root + leaf), size);
      resources.push({ type, id, language, data: exe.subarray(p, p + size) });
    }
  }
}
assert.equal(u16(ico, 0), 0); assert.equal(u16(ico, 2), 1);
const frameCount = u16(ico, 4);
assert.ok(frameCount > 0 && 6 + 16 * frameCount <= ico.length);
const expected = [];
for (let i = 0; i < frameCount; i++) {
  const p = 6 + i * 16, size = u32(ico, p + 8), offset = u32(ico, p + 12);
  assert.ok(size > 0 && offset + size <= ico.length);
  expected.push(digest(ico.subarray(offset, offset + size)));
}
const groups = resources.filter(r => r.type === 14);
assert.ok(groups.length > 0, 'No RT_GROUP_ICON');
for (const group of groups) {
  const b = group.data;
  assert.equal(u16(b, 0), 0); assert.equal(u16(b, 2), 1);
  assert.equal(u16(b, 4), frameCount);
  assert.equal(b.length, 6 + 14 * frameCount);
  const actual = [];
  for (let i = 0; i < frameCount; i++) {
    const p = 6 + i * 14, id = u16(b, p + 12);
    const matches = resources.filter(r => r.type === 3 && r.id === id && r.language === group.language);
    assert.equal(matches.length, 1, 'Missing or ambiguous RT_ICON');
    assert.equal(matches[0].data.length, u32(b, p + 8));
    actual.push(digest(matches[0].data));
  }
  assert.deepEqual(actual.sort(), [...expected].sort(), 'Embedded icon does not match official ICO');
}
console.log(`Verified ${groups.length} PE icon group(s), ${frameCount} matching frames per group, AMD64.`);
