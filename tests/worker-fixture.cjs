// Isolated workerd fixture. Bundle the exact route with the two shared source
// paths supplied by prepare.mjs. D1 here is local, in a fresh test directory.
const { Miniflare } = require('miniflare');
const { build } = require('esbuild');
const assert = require('node:assert/strict');
const { readFileSync, readFile, mkdtempSync } = require('node:fs');
const { join, resolve, extname } = require('node:path');
const { createServer } = require('node:http');
const root = resolve(__dirname, '..');
// Point at a fresh prepare.mjs output to check the actual import paths and
// served files. The database is always a separate local test instance.
const stage = process.env.VYJAZD_STAGE && resolve(process.env.VYJAZD_STAGE);
const client = stage ? join(stage, 'public/play/vyjazd') : join(root, 'web');
async function fixture() {
  const bundle = await build({
    stdin: {
      contents:
        "import { GET, POST } from './app/api/vyjazd/route.ts';export default { fetch:r=>r.method==='GET'?GET():POST(r) }",
      resolveDir: stage || join(root, 'integration'),
    },
    bundle: true,
    external: ['cloudflare:workers'],
    platform: 'browser',
    format: 'esm',
    write: false,
    plugins: stage ? [] : [
      {
        name: 'shared-logic',
        setup(host) {
          host.onResolve({ filter: /\/vyjazd\/(dispatch\.mjs|catalog\.json)$/ }, (arg) => ({
            path: join(client, arg.path.split('/').pop()),
          }));
        },
      },
    ],
  });
  const mf = new Miniflare({
    // Never request or cache Cloudflare location metadata in local tests.
    cf: false,
    modules: true,
    script: bundle.outputFiles[0].text,
    compatibilityDate: '2026-05-15',
    d1Databases: { DB: 'sample' },
    // On Windows a long default temporary path can exceed the SQLite VFS limit.
    // Always use a new child, never a developer's existing D1 database.
    ...(process.env.VYJAZD_D1_ROOT
      ? { d1Persist: mkdtempSync(join(process.env.VYJAZD_D1_ROOT, 'v')) }
      : {}),
  });
  try {
    const db = await mf.getD1Database('DB');
    const schema = readFileSync(join(root, 'integration/drizzle/0005_vyjazd.sql'), 'utf8').replace(
      /^--.*$/gm,
      '',
    );
    const parts = schema
      .split(';')
      .map((s) => s.trim())
      .filter(Boolean);
    const migrate = async () => {
      for (const sql of parts) await db.prepare(sql).run();
    };
    await migrate();
    await migrate();
    assert.equal((await db.prepare('SELECT count(*) AS n FROM vyjazd_desks').first()).n, 0);
    return { mf, db };
  } catch (error) {
    await mf.dispose();
    throw error;
  }
}
async function host() {
  const { mf, db } = await fixture();
  const mime = {
    '.woff2': 'font/woff2',
    '.mjs': 'text/javascript',
    '.js': 'text/javascript',
    '.json': 'application/json',
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css',
    '.svg': 'image/svg+xml',
    '.txt': 'text/plain',
  };
  const server = createServer(async (req, res) => {
    const origin = 'http://127.0.0.1:' + server.address().port;
    try {
      const url = new URL(req.url, origin);
      if (url.pathname === '/api/vyjazd') {
        const data = [];
        for await (const buf of req) data.push(buf);
        const out = await mf.dispatchFetch(url.href, {
          method: req.method,
          headers: req.headers,
          body: data.length ? Buffer.concat(data) : undefined,
        });
        res.writeHead(out.status, {
          'content-type': 'application/json',
          'cache-control': 'no-store',
        });
        return res.end(Buffer.from(await out.arrayBuffer()));
      }
      if (url.pathname === '/') {
        res.writeHead(302, { location: '/play/vyjazd/?lang=sk' });
        return res.end();
      }
      const filename = url.pathname.replace(/^\/play\/vyjazd\//, '') || 'index.html';
      if (!/^(fonts\/)?[A-Za-z0-9._-]+$/.test(filename) || !mime[extname(filename)]) {
        res.writeHead(404);
        return res.end();
      }
      readFile(join(client, filename), (err, bytes) => {
        res.writeHead(err ? 404 : 200, { 'content-type': mime[extname(filename)] });
        res.end(err ? undefined : bytes);
      });
    } catch {
      res.writeHead(500);
      res.end();
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return {
    url: 'http://127.0.0.1:' + server.address().port,
    db,
    async close() {
      await new Promise((resolve) => server.close(resolve));
      await mf.dispose();
    },
  };
}
module.exports = { fixture, host };
if (require.main === module)
  host()
    .then(({ url, close }) => {
      console.log(url);
      process.once('SIGINT', close);
      process.stdin.on('data', async (data) => {
        if (data.toString().trim() === 'stop') {
          process.stdin.pause();
          await close();
        }
      });
    })
    .catch((e) => {
      console.error(e);
      process.exitCode = 1;
    });
