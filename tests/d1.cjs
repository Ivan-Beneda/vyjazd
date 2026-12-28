const test = require('node:test');
const assert = require('node:assert/strict');
const { fixture } = require('./worker-fixture.cjs');
const origin = 'https://demo.invalid';
const url = origin + '/api/vyjazd';
const key = '0123456789abcdef0123456789abcdef';
const other = '0213456789abcdef0123456789abcdef';
let db, mf;
test.before(async () => {
  ({ db, mf } = await fixture());
});
test.after(async () => {
  await mf?.dispose();
});
async function request(data, headers = {}) {
  const res = await mf.dispatchFetch(url, {
    method: 'POST',
    headers: { origin, 'content-type': 'application/json', 'x-vyjazd': '1', ...headers },
    body: typeof data === 'string' ? data : JSON.stringify(data),
  });
  return { status: res.status, ...(await res.json()) };
}
const read = (workspace = key) => request({ op: 'read', workspace });
const write = (expect, command, workspace = key) =>
  request({ op: 'act', workspace, expect, command });
const assign = { op: 'plan', id: 241, crew: 2, at: 570 };
test('Opening the demo and trying invalid operations leave no stored rows', async () => {
  const info = await (await mf.dispatchFetch(url)).json();
  assert.equal(info.local, false);
  const state = (await read()).state;
  assert.equal(state.rev, 0);
  assert.equal(state.jobs.length, 14);
  assert.equal((await request({ op: 'read', workspace: key }, { 'x-vyjazd': '0' })).status, 403);
  assert.equal(
    (await request({ op: 'read', workspace: key }, { origin: 'https://else.invalid' })).status,
    403,
  );
  assert.equal(
    (await request({ op: 'read', workspace: key }, { 'content-type': 'text/plain' })).status,
    415,
  );
  assert.equal((await request({ op: 'read', workspace: 'bad' })).status, 400);
  assert.equal((await request('['.repeat(2050))).status, 413);
  assert.equal((await write(0, { ...assign, note: 'unused' })).status, 422);
  assert.equal((await write(0, { ...assign, crew: 1 })).error, 'skill');
  assert.equal((await write(0, { op: 'stock', item: 1, qty: 0, reason: 1 })).status, 422);
  assert.equal((await db.prepare('SELECT count(*) AS n FROM vyjazd_desks').first()).n, 0);
});
test('Concurrent new bookings compare against the expected revision inside SQLite', async () => {
  const responses = await Promise.all([write(0, assign), write(0, { ...assign, at: 585 })]);
  assert.deepEqual(responses.map((r) => r.status).sort(), [200, 409]);
  const state = (await read()).state;
  assert.equal(state.rev, 1);
  assert.deepEqual(responses.find((r) => r.status === 409).state, state);
  assert.equal((await read(other)).state.rev, 0);
  assert.equal((await write(0, { op: 'stock', item: 9, qty: 3, reason: 1 }, other)).status, 200);
  assert.equal((await read()).state.rev, 1);
  const rows = await db.prepare('SELECT scope,revision FROM vyjazd_desks').all();
  assert.equal(rows.results.length, 2);
  assert.ok(
    rows.results.every((r) => r.scope.length === 64 && r.scope !== key && r.revision === 1),
  );
});
test('Progress and inventory share one transaction and recover from stale writes', async () => {
  assert.equal((await write(1, { op: 'finish', id: 241, result: 1, parts: [] })).error, 'locked');
  const both = await Promise.all([
    write(1, { op: 'depart', id: 241 }),
    write(1, { op: 'depart', id: 241 }),
  ]);
  assert.deepEqual(both.map((r) => r.status).sort(), [200, 409]);
  assert.equal((await write(2, { op: 'begin', id: 241 })).status, 200);
  assert.equal(
    (await write(3, { op: 'finish', id: 241, result: 1, parts: [[9, 1]] })).error,
    'stock',
  );
  const end = await write(3, {
    op: 'finish',
    id: 241,
    result: 1,
    parts: [
      [5, 3],
      [6, 1],
    ],
  });
  assert.equal(end.state.rev, 4);
  assert.deepEqual(
    end.state.moves.filter((m) => m.job === 241).map((m) => m.delta),
    [-3, -1],
  );
  assert.equal(end.state.events.at(-1).cost, 5460);
  assert.equal((await write(4, { op: 'parts', id: 241, parts: [] })).error, 'locked');
  assert.equal((await read(other)).state.rev, 1);
});
test('Expired rows never surface old data and are reused on demand', async () => {
  await db.prepare('UPDATE vyjazd_desks SET expires=1 WHERE revision=4').run();
  assert.equal((await read()).state.rev, 0);
  assert.equal((await write(4, assign)).status, 409);
  const fresh = await write(0, assign);
  assert.equal(fresh.state.rev, 1);
  assert.equal(fresh.state.moves.filter((m) => m.job === 241).length, 0);
  await db.prepare('UPDATE vyjazd_desks SET expires=1').run();
  const replacement = await write(0, assign, '1123456789abcdef0123456789abcdef');
  assert.equal(replacement.status, 200);
  assert.equal((await db.prepare('SELECT count(*) AS n FROM vyjazd_desks').first()).n, 2);
});

test('Shift settlement is atomic for insert and update races and refuses stale diagrams', async () => {
  const workspace = '3123456789abcdef0123456789abcdef';
  const post = (expect, command) => write(expect, command, workspace);
  const first = {
    op: 'shift',
    book: 'sample',
    base: 0,
    date: '2026-06-11',
    strategy: 1,
    cap: 0,
    slots: [
      [241, 2, 570],
      [242, 1, 600],
      [244, 3, 660],
      [245, 1, 720],
    ],
    extra: 76,
    cost: 11516,
    wait: 240,
  };
  const before = (await read(workspace)).state;
  for (const change of [
    { cap: 75, strategy: 2 },
    { slots: [...first.slots, [243, 3, 660]] },
    { cost: 11515 },
    { extra: 1 },
    { wait: 0 },
    { book: 'own' },
    { base: 1 },
    { arbitrary: 'outside' },
  ]) {
    assert.equal((await post(0, { ...first, ...change })).status, 422);
    assert.deepEqual((await read(workspace)).state, before);
  }
  const race = await Promise.all([post(0, first), post(0, first)]);
  assert.deepEqual(race.map((r) => r.status).sort(), [200, 409]);
  const result = (await read(workspace)).state;
  assert.equal(result.rev, 1);
  assert.deepEqual(result.events[0].slots, first.slots);
  assert.deepEqual(race.find((r) => r.status === 409).state, result);
  assert.deepEqual(before.moves, result.moves);
  for (const [id, crew, at] of first.slots) {
    const j = result.jobs.find((j) => j.id === id);
    assert.deepEqual([j.crew, j.at, j.state], [crew, at, 'planned']);
  }
  const second = '4123456789abcdef0123456789abcdef';
  const receipt = { op: 'stock', item: 9, qty: 1, reason: 1 };
  assert.equal((await write(0, receipt, second)).status, 200);
  assert.equal((await write(1, first, second)).error, 'preview');
  const concurrent = await Promise.all([
    write(1, { ...first, base: 1 }, second),
    write(1, receipt, second),
  ]);
  assert.deepEqual(concurrent.map((r) => r.status).sort(), [200, 409]);
  const saved = (await read(second)).state;
  assert.deepEqual(concurrent.find((r) => r.status === 409).state, saved);
  assert.equal(saved.rev, 2);
  assert.equal(
    saved.jobs.filter((j) => first.slots.some(([id]) => id === j.id) && j.state === 'planned')
      .length,
    saved.events[1].op === 'shift' ? 4 : 0,
  );
});
