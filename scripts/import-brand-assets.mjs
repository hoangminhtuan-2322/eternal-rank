import { createHash } from 'node:crypto';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const expectedBranch = 'feature/brand-experience-polish';
const entries = [
 ['eternal-rank-original.png', 'branding/eternal-rank-original.png', 'ea4ca16d6334240e325066487fce9234ee77484b6be91dae46329732f0e98a1f'],
 ['eternal-rank-logo.webp', 'apps/client/src/art/eternal-rank-logo.webp', 'b84faa6faff24425a6078e4b46e8d8c648a9e0724ec3d1940c9e04c59e99fc0d'],
 ['eternal-rank.ico', 'desktop/eternal-rank.ico', '73b36316ffeccd6b142dc5fb9fdd3e1ad7c9a81980ae5aa0477f0f615d24156f'],
];
// Read-only verification also works in source archives without Git metadata.
const root = fileURLToPath(new URL('../', import.meta.url));
const git = (...args) => execFileSync('git', args, { encoding: 'utf8', cwd: root }).trim();
const check = process.argv[2] === '--check';
const source = process.argv[2];
if (!source) throw Error('Usage: node scripts/import-brand-assets.mjs <asset folder | --check>');
if (!check && git('branch', '--show-current') !== expectedBranch) throw Error('Switch to '+expectedBranch+' before importing.');
const pending = [];
for (const [name, target, sha] of entries) {
 const path = resolve(root, target);
 const bytes = await readFile(check ? path : resolve(source, name));
 if (createHash('sha256').update(bytes).digest('hex') !== sha) throw Error('SHA-256 mismatch: '+name);
 pending.push({ path, bytes });
}
if (!check) {
 for (const {path, bytes} of pending) {
  await mkdir(dirname(path), {recursive: true});
  await writeFile(path, bytes);
 }
}
console.log(check ? 'All three official brand assets verified.' : 'Official assets imported. Review git diff; nothing was committed or deployed.');
