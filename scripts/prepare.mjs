// Stage the portfolio pieces in an empty directory for review. No deployment.
import { readFile, mkdir, writeFile, lstat, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve, dirname, join, relative, isAbsolute } from 'node:path';
import { createHash } from 'node:crypto';
import { strict as assert } from 'node:assert';
const root = fileURLToPath(new URL('../', import.meta.url));
const input = process.argv[2];
assert(input, 'Pass a new destination directory');
const dest = resolve(input);
const diff = relative(root, dest);
assert(diff.startsWith('..') || isAbsolute(diff), 'Choose a destination outside the repository');
const exists = await stat(dest).catch((e) => {
  if (e.code !== 'ENOENT') throw e;
});
assert(!exists, 'Choose a new destination');
await mkdir(dest, { recursive: true });
const hash = (data) => createHash('sha256').update(data).digest('hex');
let count = 0;
async function stage(from, to) {
  const source = await lstat(from);
  assert(source.isFile() && !source.isSymbolicLink() && source.size > 0);
  const original = await readFile(from);
  assert(
    original.some((octet) => octet !== 0),
    'Empty source data',
  );
  await mkdir(dirname(to), { recursive: true });
  await writeFile(to, original, { flag: 'wx' });
  assert.equal(hash(await readFile(to)), hash(original));
  count++;
}
// The host already has its original D1 table. Neither migrations nor
// incidental files from the checkout are part of the transfer.
for (const rel of ['app/api/vyjazd/route.ts', 'lib/labs/vyjazd/endpoint.mjs'])
  await stage(join(root, 'integration', rel), join(dest, rel));
for (const name of [
  'api.mjs',
  'app.mjs',
  'atlas.mjs',
  'catalog.json',
  'briefing.mjs',
  'chrome.mjs',
  'comparison.mjs',
  'compact.css',
  'dialogs.mjs',
  'dispatch.mjs',
  'drag.mjs',
  'fonts/ibm-plex-mono-OFL.txt',
  'fonts/ibm-plex-mono-latin-400-normal.woff2',
  'fonts/ibm-plex-mono-latin-ext-400-normal.woff2',
  'fonts/ibm-plex-sans-OFL.txt',
  'fonts/ibm-plex-sans-latin-ext.woff2',
  'fonts/ibm-plex-sans-latin.woff2',
  'index.html',
  'ledger.css',
  'mark.svg',
  'optimizer.mjs',
  'plan.mjs',
  'print.css',
  'records.mjs',
  'reports.mjs',
  'roster.css',
  'shift.css',
  'shift.mjs',
  'style.css',
  'ui.mjs',
])
  await stage(join(root, 'web', name), join(dest, 'public/play/vyjazd', name));
for (const name of ['catalog.json', 'dispatch.mjs'])
  await stage(join(root, 'web', name), join(dest, 'lib/labs/vyjazd', name));
console.log(count + ' files staged and verified');
