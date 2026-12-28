import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  applyDemo,
  demo,
  inventory,
  Issue,
  MAX_DRIVE,
  path,
  shiftJobs,
  SHIFT_LIMIT,
} from '../web/dispatch.mjs';
import { waiting, search, proposal } from '../web/optimizer.mjs';

const cat = JSON.parse(readFileSync(new URL('../web/catalog.json', import.meta.url)));
const day = cat.demoDate,
  selection = (s) => waiting(s, day).map((j) => j.id);
const fixture = () => demo(structuredClone(cat));
const matrix = (s) => search(cat, s, day, selection(s));
const early = (s) => proposal(matrix(s), 1);
const attempt = (s, command) => applyDemo(cat, s, command, 123);
const job = (s, id) => s.jobs.find((j) => j.id === id);
const reject = (s, cmd, code = 'invalid') => {
  const before = structuredClone(s);
  assert.throws(
    () => attempt(s, cmd),
    (e) => e instanceof Issue && e.code === code,
  );
  assert.deepEqual(s, before);
};

test('Both decisions show the cost, postponed stop, attainable cap and the same running work', () => {
  const s = fixture(),
    before = structuredClone(s);
  const q = matrix(s),
    a = proposal(q, 1),
    b = proposal(q, 2);
  assert.deepEqual(s, before);
  assert.equal(q.baseline, 179);
  assert.deepEqual(a.slots, [
    [241, 2, 570],
    [242, 1, 600],
    [244, 3, 660],
    [245, 1, 720],
  ]);
  assert.deepEqual([a.extra, a.cost, a.wait], [76, 11516, 240]);
  assert.deepEqual(b.slots, [
    [241, 2, 570],
    [244, 3, 660],
    [245, 1, 585],
  ]);
  assert.deepEqual([b.extra, b.cost, b.wait], [29, 8460, 75]);
  assert.deepEqual(b.excluded.get(242), { code: 'together', minimum: 49, all: 76, swap: [244] });
  assert.deepEqual(b.excluded.get(243), { code: 'stock', missing: [{ item: 9, need: 1 }] });
  assert.deepEqual(proposal(q, 2, 76).slots, a.slots);
  assert.equal(proposal(q, 2, 75).slots.length, 3);
  assert.equal(proposal(q, 2, 0).command, null);
  for (const p of [a, b]) {
    const next = attempt(s, p.command);
    assert.equal(next.rev, 1);
    assert.deepEqual(next.jobs, p.after.jobs);
    assert.deepEqual(next.moves, s.moves);
    assert.deepEqual(next.events[0].slots, p.slots);
    for (const j of s.jobs.filter((j) => j.state !== 'waiting'))
      assert.deepEqual(job(next, j.id), j);
    assert.equal(inventory(next).get(5).held - inventory(s).get(5).held, 4);
    const rev = structuredClone(p.command);
    rev.slots.reverse();
    assert.deepEqual(attempt(s, rev).jobs, next.jobs);
    reject(next, p.command, 'preview');
  }
});
test('Reject mixed-day, repeated, already booked, unaffordable, conflicting and malformed previews', () => {
  const s = fixture(),
    p = early(s).command;
  const change = (v, code) => reject(s, { ...p, ...v }, code);
  for (const slots of [
    null,
    {},
    [],
    [null],
    [[true, 2, 570]],
    [[241, '2', 570]],
    [[241, 2, 571]],
    [[241, 2]],
    Array(SHIFT_LIMIT + 1).fill([241, 2, 570]),
  ])
    change({ slots });
  change({ note: 'outside vocabulary' });
  change({ extra: p.extra - 1 }, 'preview');
  change({ cost: p.cost - 1 }, 'preview');
  change({ wait: p.wait + 1 }, 'preview');
  change({ book: 'own' }, 'preview');
  change({ date: '2026-06-12' }, 'date');
  change({ date: '2026-06-19' }, 'date');
  change({ cap: 1 });
  change({ strategy: 3 });
  change({ strategy: 2, cap: MAX_DRIVE + 1 });
  change({ strategy: 2, cap: 75 }, 'budget');
  change({ slots: [...p.slots, p.slots[0]] }, 'duplicate');
  change({ slots: [...p.slots, [221, 1, 405]] }, 'locked');
  change({ slots: [...p.slots, [243, 3, 645]] }, 'stock');
  change({ slots: [[241, 1, 570]] }, 'skill');
  change({ slots: [[241, 2, 645]] }, 'window');
  change({ slots: [[242, 1, 570]] }, 'travel');
  change(
    {
      slots: [
        [242, 1, 600],
        [245, 1, 600],
      ],
    },
    'busy',
  );
  change({ slots: [[242, 1, 675]] }, 'rest');
  assert.throws(() => search(cat, s, day, [241, 241]), Issue);
  assert.throws(() => search(cat, s, day, [221]), Issue);
  assert.throws(() => proposal(matrix(s), 2, -1), Issue);
});
test('All holds share stock across dates, P1 outranks lower classes and no unit is issued', () => {
  const s = fixture();
  s.jobs = [];
  s.moves = [{ item: 1, delta: 3 }];
  const sample = {
    ...cat.orders.at(-1),
    state: 'waiting',
    parts: [[1, 1]],
    issue: 1,
    earliest: 405,
    latest: 840,
    duration: 15,
    date: day,
  };
  s.jobs = [
    { ...sample, id: 301, priority: 3 },
    { ...sample, id: 302, priority: 1 },
    {
      ...sample,
      id: 303,
      priority: 1,
      crew: 1,
      at: 420,
      parts: [[1, 2]],
      state: 'planned',
      date: '2026-06-12',
    },
  ];
  const plan = early(s);
  assert.equal(plan.slots[0][0], 302);
  assert.equal(plan.excluded.get(301).code, 'shared');
  reject(s, { ...plan.command, slots: [...plan.slots, [301, 1, 705]] }, 'stock');
  assert.equal(inventory(attempt(s, plan.command)).get(1).free, 0);
});
test('Per-job explanations cover missing skills, days off, return travel and occupied windows', () => {
  const s = fixture();
  s.jobs = [{ ...job(s, 241), site: 7 }];
  const j = s.jobs[0],
    reason = () => early(s).excluded.get(j.id);
  const crew = s.crews[1];
  s.crews = [s.crews[0]];
  assert.equal(reason().code, 'skill');
  s.crews = [crew];
  s.absences = [{ crew: crew.id, date: day }];
  assert.equal(reason().code, 'absent');
  s.absences = [];
  crew.end = j.earliest + j.duration;
  j.latest = crew.end;
  crew.rest = 0;
  assert.equal(reason().trials[0].error, 'return');
  reject(s, { ...early(fixture()).command, slots: [[j.id, 2, j.earliest]] }, 'return');
  crew.end = 960;
  s.jobs.push({ ...j, id: 299, state: 'active', at: j.earliest, crew: 2 });
  assert.equal(reason().trials[0].error, 'past');
  reject(s, { ...early(fixture()).command, slots: [[j.id, 2, j.earliest]] }, 'past');
  s.jobs[1].state = 'planned';
  assert.equal(reason().trials[0].error, 'busy');
});
test('A later stop can split a long trip across a break. Checking only partial routes would lose it', () => {
  const s = fixture(),
    make = job(s, 241);
  s.stops = s.stops.slice(0, 3);
  s.roads = [
    { a: 1, b: 2, time: 45 },
    { a: 2, b: 3, time: 45 },
  ];
  s.crews = [{ ...s.crews[1], start: 360, end: 750, rest: 540 }];
  s.jobs = [
    { ...make, id: 1, site: 2, parts: [], duration: 15, earliest: 525, latest: 540 },
    { ...make, id: 2, site: 3, parts: [], duration: 15, earliest: 615, latest: 630 },
    {
      ...make,
      id: 3,
      site: 1,
      parts: [],
      duration: 15,
      state: 'active',
      crew: 2,
      at: 465,
      earliest: 465,
      latest: 480,
    },
  ];
  assert.equal(path(s, 1, 3).minutes, 90);
  assert.equal(proposal(search(cat, s, day, [2]), 1).command, null);
  const p = early(s);
  assert.deepEqual(p.slots, [
    [1, 2, 525],
    [2, 2, 615],
  ]);
  const result = attempt(s, p.command);
  assert.deepEqual(
    shiftJobs(result, 2, day).map((j) => j.id),
    [3, 1, 2],
  );
  assert.equal(p.routes[0].plan.back, 720);
});
test('A zero detour can meet a zero budget, including work at the same stop', () => {
  const s = fixture();
  s.jobs = [{ ...job(s, 241), site: 1 }];
  const p = proposal(matrix(s), 2, 0);
  assert.equal(p.extra, 0);
  assert.equal(attempt(s, p.command).rev, 1);
});
test('The empty shift is printable but cannot be committed', () => {
  const s = fixture();
  s.jobs = [];
  s.crews = [];
  const p = early(s);
  assert.equal(p.command, null);
  assert.deepEqual(p.routes, []);
});
