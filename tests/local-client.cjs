// Start the normal Windows entry point or its Python source. Keep all test
// books in a fresh directory, independent of the operator's two real books.
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { createInterface } = require('node:readline');
const { join, resolve } = require('node:path');
const { existsSync } = require('node:fs');

async function local(directory, exe) {
  const root = resolve(__dirname, '..');
  assert(!existsSync(directory), 'A fresh directory is required');
  const binary = exe ? resolve(exe) : process.env.PYTHON || 'python';
  const args = [
    ...(exe ? [] : ['-B', join(root, 'server.py')]),
    '--data-dir',
    directory,
    '--no-browser',
    '--stdin-stop',
    '--lang',
    'sk',
    '--book',
    'sample',
  ];
  const child = spawn(binary, args, {
    cwd: root,
    windowsHide: true,
    stdio: ['pipe', 'pipe', 'inherit'],
  });
  const exited = once(child, 'exit');
  const stdio = createInterface({ input: child.stdout });
  const url = await Promise.race([
    once(stdio, 'line').then(([value]) => value),
    exited.then(([status]) => {
      throw Error('Local app exited with code ' + status);
    }),
  ]);
  assert.match(url, /^http:\/\/127\.0\.0\.1:\d+\/\?lang=sk&book=sample$/);
  return {
    url,
    async close() {
      child.stdin.end('stop\n');
      const [status] = await exited;
      assert.equal(status, 0);
    },
  };
}
module.exports = { local };
