// Stage the portfolio pieces in an empty directory for review. No deployment.
import { readFile, mkdir, writeFile, readdir, stat } from 'node:fs/promises';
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
async function copy(src, to) {
  for (const entry of await readdir(src, { withFileTypes: true })) {
    const from = join(src, entry.name),
      file = join(to, entry.name);
    if (entry.isDirectory()) await copy(from, file);
    else {
      assert(entry.isFile() && !entry.isSymbolicLink());
      await stage(from, file);
    }
  }
}
async function stage(from, to) {
  const original = await readFile(from);
  await mkdir(dirname(to), { recursive: true });
  await writeFile(to, original, { flag: 'wx' });
  assert.equal(hash(await readFile(to)), hash(original));
  count++;
}
await copy(join(root, 'integration'), dest);
await copy(join(root, 'web'), join(dest, 'public/play/vyjazd'));
for (const name of ['catalog.json', 'dispatch.mjs'])
  await stage(join(root, 'web', name), join(dest, 'lib/labs/vyjazd', name));
console.log(count + ' files staged and verified');
