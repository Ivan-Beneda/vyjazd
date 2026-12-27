import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  demo,
  preview,
  path,
  shiftJobs,
  itinerary,
  openings,
  inventory,
  replenishment,
  applyDemo,
  Issue,
  shortage,
  moveDate,
} from '../web/dispatch.mjs';
const cat = JSON.parse(readFileSync(new URL('../web/catalog.json', import.meta.url)));
const initial = () => demo(cat);
const stock = (s, i) => inventory(s).get(i);
const act = (s, c) => applyDemo(cat, s, c, 1000 + s.rev);
const order = (s, id) => s.jobs.find((j) => j.id === id);
const place = (id, crew, at) => ({ op: 'plan', id, crew, at });
const invalid = (s, c, code) => {
  const raw = JSON.stringify(s);
  assert.throws(
    () => act(s, c),
    (e) => e instanceof Issue && e.code === code,
  );
  assert.equal(JSON.stringify(s), raw);
};
test('Stock forecast includes pending materials and minima without counting holds twice', () => {
  let s = initial();
  const slat = replenishment(s).find((i) => i.id === 9);
  assert.equal(slat.shortage, 1);
  assert.equal(slat.needed, 2);
  assert.equal(slat.amount, 6200);
  s = act(s, { op: 'stock', reason: 1, item: 9, qty: 1 });
  assert.equal(replenishment(s).find((i) => i.id === 9).needed, 1);
  const p = openings(cat, s, order(s, 243))[0];
  s = act(s, place(243, p.crew, p.at));
  const held = replenishment(s).find((i) => i.id === 9);
  assert.equal(held.pending, 0);
  assert.equal(held.needed, 1);
  s = act(s, { op: 'stock', reason: 1, item: 9, qty: 1 });
  assert.ok(!replenishment(s).some((i) => i.id === 9));
});
test('Every depot and site pair has a valid shortest travel time', () => {
  const s = initial();
  for (const a of s.stops)
    for (const b of s.stops) {
      const f = path(s, a.id, b.id);
      assert.equal(f.nodes[0], a.id);
      assert.equal(f.nodes.at(-1), b.id);
      assert.equal(f.minutes, path(s, b.id, a.id).minutes);
      const sum = f.nodes.slice(1).reduce((t, k, i) => {
        const n = f.nodes[i];
        return t + s.roads.find((e) => (e.a === k && e.b === n) || (e.a === n && e.b === k)).time;
      }, 0);
      assert.equal(sum, f.minutes);
      for (const via of s.stops)
        assert.ok(f.minutes <= path(s, a.id, via.id).minutes + path(s, via.id, b.id).minutes);
    }
});
test('Emergency underpass dispatch consumes only the quantities actually posted', () => {
  let s = initial();
  const slots = openings(cat, s, order(s, 241));
  assert.equal(slots.length, 5);
  assert.deepEqual(
    slots.slice(0, 1).map((r) => [r.crew, r.at, r.entry.minutes, r.extra]),
    [[2, 570, 9, 2]],
  );
  const start = stock(s, 5);
  s = act(s, place(241, 2, 570));
  assert.equal(stock(s, 5).held, start.held + 4);
  assert.equal(stock(s, 5).onHand, start.onHand);
  invalid(s, { op: 'depart', id: 237 }, 'turn');
  invalid(s, { op: 'begin', id: 241 }, 'locked');
  s = act(s, { op: 'depart', id: 241 });
  invalid(s, place(241, 2, 585), 'locked');
  s = act(s, { op: 'begin', id: 241 });
  invalid(s, { op: 'finish', id: 241, result: 1, parts: [[9, 1]] }, 'stock');
  s = act(s, {
    op: 'finish',
    id: 241,
    result: 1,
    parts: [
      [5, 2],
      [6, 1],
    ],
  });
  assert.equal(stock(s, 5).held, start.held);
  assert.equal(stock(s, 5).onHand, start.onHand - 2);
  assert.equal(s.events.at(-1).cost, 4240);
  invalid(s, { op: 'finish', id: 241, result: 1, parts: [] }, 'locked');
});
test('The preview checks skill, rest, overlap, hard windows, prior and onward travel', () => {
  const s = initial(),
    j = order(s, 241);
  assert.equal(preview(cat, s, j, 1, 570).error, 'skill');
  assert.equal(preview(cat, s, j, 2, 555).error, 'window');
  assert.equal(preview(cat, s, j, 4, 585).error, 'busy');
  const open = { ...j, earliest: 390, latest: 1100 };
  assert.equal(preview(cat, s, open, 2, 465).error, 'past');
  assert.equal(preview(cat, s, open, 2, 555).error, 'travel');
  assert.equal(preview(cat, s, open, 2, 690).error, 'rest');
  assert.equal(preview(cat, s, open, 2, 915).error, 'hours');
  const slot = preview(cat, s, open, 2, 735);
  assert.equal(slot.error, 'busy');
  const urgent = { ...open, site: 8, duration: 45 };
  assert.equal(preview(cat, s, urgent, 2, 735).error, 'travel');
  const late = { ...open, duration: 45 };
  assert.equal(preview(cat, s, late, 2, 915).error, 'return');
});
test('Actual duty can be deferred and booking released without losing the audit trail', () => {
  let s = act(initial(), place(241, 2, 570));
  const held = stock(s, 5).held;
  s = act(s, { op: 'release', id: 241 });
  assert.equal(stock(s, 5).held, held - 4);
  s = act(s, place(241, 2, 585));
  s = act(s, { op: 'depart', id: 241 });
  s = act(s, { op: 'defer', id: 241, reason: 1 });
  assert.equal(order(s, 241).state, 'waiting');
  assert.equal(s.events.at(-1).scheduled, 585);
  assert.equal(stock(s, 5).held, held - 4);
});
test('A receipt clears the shortage and reservations protect units from write-offs', () => {
  let s = initial(),
    j = order(s, 243);
  assert.deepEqual(shortage(s, j), [{ item: 9, need: 1 }]);
  assert.equal(openings(cat, s, j).length, 0);
  s = act(s, { op: 'stock', item: 9, qty: 1, reason: 1 });
  const p = openings(cat, s, j)[0];
  s = act(s, place(243, p.crew, p.at));
  invalid(s, { op: 'stock', item: 9, qty: 1, reason: 3 }, 'held');
  invalid(s, { op: 'parts', id: 243, parts: [[9, 2]] }, 'stock');
  s = act(s, { op: 'parts', id: 243, parts: [] });
  s = act(s, { op: 'stock', item: 9, qty: 1, reason: 3 });
  assert.equal(stock(s, 9).onHand, 0);
});
test('New week, absence and reproducible first legal quarter hour', () => {
  let s = initial(),
    day = moveDate(s.base, 1);
  const cmd = {
    op: 'new',
    issue: 1,
    site: 6,
    date: day,
    priority: 1,
    earliest: 360,
    latest: 960,
    duration: 60,
    parts: [[1, 1]],
  };
  s = act(s, cmd);
  const job = s.jobs.at(-1);
  s = act(s, { op: 'absence', crew: 1, date: day, off: true });
  assert.equal(openings(cat, s, job).length, 0);
  invalid(s, place(job.id, 1, 420), 'absent');
  s = act(s, { op: 'absence', crew: 1, date: day, off: false });
  const pick = openings(cat, s, job)[0];
  assert.equal(pick.at, 360 + Math.ceil(path(s, 1, 6).minutes / 15) * 15);
  s = act(s, place(job.id, pick.crew, pick.at));
  invalid(s, { op: 'absence', crew: 1, date: day, off: true }, 'booked');
  invalid(s, { ...cmd, date: moveDate(s.base, 7) }, 'date');
});
test('Each valid plan has nonoverlapping drive legs, breaks, appointments and depot return', () => {
  const s = initial();
  let checked = 0;
  for (const j of s.jobs.filter((j) => ['waiting', 'planned'].includes(j.state))) {
    for (const z of openings(cat, s, j)) {
      const c = s.crews.find((x) => x.id === z.crew),
        rows = z.plan.jobs;
      const sorted = [
        ...rows.map((o) => [o.at, o.at + o.duration]),
        ...z.plan.legs.filter((l) => l.minutes).map((l) => [l.leave, l.leave + l.minutes]),
        [c.rest, c.rest + 30],
      ].sort((a, b) => a[0] - b[0]);
      let cursor = c.start;
      for (const [a, b] of sorted) {
        assert.ok(a >= cursor);
        cursor = b;
      }
      assert.ok(cursor <= c.end);
      if (j.crew !== z.crew || j.at !== z.at) {
        const result = act(s, place(j.id, z.crew, z.at));
        assert.deepEqual(itinerary(result, c, shiftJobs(result, z.crew, j.date)), z.plan);
      }
      checked++;
    }
  }
  assert.ok(checked > 25);
});
test('Public samples accept codes and quantities only, with bounded lists', () => {
  const s = initial();
  for (const c of [
    { ...place(241, 2, 570), note: 'forbidden' },
    { op: 'parts', id: 241, parts: [[1, true]] },
    {
      op: 'parts',
      id: 241,
      parts: [
        [1, 1],
        [1, 1],
      ],
    },
    { op: 'parts', id: 241, parts: [[2, -5]] },
    { op: 'parts', id: 241, parts: [[2, 1.5]] },
    { op: 'stock', item: 9, qty: 1, reason: 'x' },
    { op: 'stock', item: 9, qty: 1000, reason: 1 },
    { op: 'new_crew', name: 'free' },
  ])
    assert.throws(() => act(s, c), Issue);
  assert.equal(s.rev, 0);
});
