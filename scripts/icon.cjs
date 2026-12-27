// Optional regeneration of the native icon from the same original web mark.
// Pass a new output file. PNG-compressed icon images need Windows Vista+.
const { join, resolve } = require('node:path');
const { readFileSync, writeFileSync, existsSync } = require('node:fs');
const assert = require('node:assert/strict');
const sharp = require('sharp');
async function run() {
  const target = resolve(process.argv[2] || '');
  assert(!existsSync(target), 'Provide a new .ico path');
  const mark = readFileSync(join(__dirname, '..', 'web', 'mark.svg'));
  const sizes = [16, 24, 32, 48, 64, 96, 128, 256];
  const dir = Buffer.alloc(6 + 16 * sizes.length);
  dir.writeUInt16LE(1, 2);
  dir.writeUInt16LE(sizes.length, 4);
  let offset = dir.length;
  const files = [];
  for (const [i, n] of sizes.entries()) {
    const bytes = await sharp(mark, { density: 640 }).resize(n, n).png().toBuffer();
    const p = 6 + 16 * i;
    dir[p] = dir[p + 1] = n === 256 ? 0 : n;
    dir.writeUInt16LE(1, p + 4);
    dir.writeUInt16LE(32, p + 6);
    dir.writeUInt32LE(bytes.length, p + 8);
    dir.writeUInt32LE(offset, p + 12);
    files.push(bytes);
    offset += bytes.length;
  }
  const raw = Buffer.concat([dir, ...files]);
  writeFileSync(target, raw, { flag: 'wx' });
  assert.ok(readFileSync(target).equals(raw));
  console.log('Verified ' + sizes.length + ' icon sizes');
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
