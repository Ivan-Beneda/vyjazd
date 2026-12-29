import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { demo, applyDemo } from '../web/dispatch.mjs';
import { comparePlans, capImpact, firstBooking, tradeFor } from '../web/comparison.mjs';
import { comparisonSheet, driveSentence } from '../web/briefing.mjs';
import {
  batch,
  shift,
  editBatch,
  selectedPlan,
  checkSheet,
  sealBatch,
  planStatus,
} from '../web/shift.mjs';
import { report, shiftTable } from '../web/reports.mjs';
import { language } from '../web/ui.mjs';

const cat = JSON.parse(readFileSync(new URL('../web/catalog.json', import.meta.url)));
function context(en = false) {
  language(en);
  return { cat, s: demo(structuredClone(cat)), date: cat.demoDate, en, view: 'shift' };
}

test('Two different questions use two different denominators, including returns', () => {
  const ctx = context(),
    d = batch(ctx);
  const x = d.pair,
    [a, b] = d.options;
  assert.deepEqual(
    [x.original, a.driving, b.driving, x.drive, x.unused, x.materials],
    [179, 255, 208, 47, 31, 3056],
  );
  assert.deepEqual(
    x.crews.map((c) => [c.crew.id, c.a.driving, c.b.driving, c.drive]),
    [
      [1, 101, 54, 47],
      [2, 45, 45, 0],
      [3, 57, 57, 0],
      [4, 52, 52, 0],
    ],
  );
  assert.deepEqual(
    x.jobs.map((c) => [c.key, c.shift, c.a?.leg.minutes, c.b?.leg.minutes]),
    [
      [242, null, 27, undefined],
      [245, 135, 24, 4],
    ],
  );
  assert.deepEqual(
    x.loads.map((c) => [c.crew, c.part, c.a, c.b, c.delta]),
    [
      [1, 1, 1, 0, 1],
      [1, 2, 5, 3, 2],
    ],
  );
  assert.deepEqual(capImpact(d.matrix, b, 242), { group: true, required: 76, over: 16, first: 76 });
  assert.equal(capImpact(d.matrix, b, 243), null);
  assert.ok(tradeFor(d.matrix, b, 242));
  assert.equal(tradeFor(d.matrix, b, 243), null);
  assert.match(planStatus(ctx), /Nad limitom o 16 min/);
  assert.match(planStatus(ctx), /Oproti plánu B o 47 min jazdy viac/);
  assert.match(driveSentence(-8), /8 min jazdy menej/);
  assert.match(driveSentence(0), /Rovnaká/);
});

test('Budget edits preserve the actual difference until the winner changes', () => {
  const ctx = context(true),
    d = batch(ctx);
  for (const [cap, delta, over] of [
    [59, 47, 17],
    [60, 47, 16],
    [75, 47, 1],
    [76, 0, null],
    [77, 0, null],
    [0, 76, 49],
  ]) {
    editBatch(ctx, 'cap', cap);
    const detail = capImpact(d.matrix, d.options[1], 242);
    assert.equal(d.pair.drive, delta);
    assert.equal(detail?.over ?? null, over);
    if (cap === 76) {
      assert.match(shift(ctx), /Same driving time/);
      assert.equal(d.pair.jobs.length, 0);
      assert.equal(d.pair.loads.length, 0);
      assert.ok(!checkSheet(ctx).includes('over the cap'));
    }
  }
  editBatch(ctx, 'cap', 60);
  editBatch(ctx, 'include', 242);
  assert.deepEqual([d.options[0].driving, d.options[1].driving, d.pair.drive], [208, 208, 0]);
  assert.doesNotMatch(shift(ctx), /47 min more|16 min over/);
  editBatch(ctx, 'clear');
  assert.equal(d.pair.drive, 0);
  assert.equal(selectedPlan(ctx).command, null);
  assert.doesNotMatch(shift(ctx), /NaN|undefined|Infinity/);
});

test('A reversible exclusion is local. Review, booking and later groups respect it', () => {
  const ctx = context(),
    orig = structuredClone(ctx.s),
    d = batch(ctx);
  const before = structuredClone(d.options.map((p) => p.command)),
    ids = [...d.ids];
  editBatch(ctx, 'trade', 242);
  assert.deepEqual(d.trade.omit, [244]);
  assert.equal(d.mode, 2);
  assert.equal(d.cap, 60);
  assert.deepEqual([d.options[0].driving, d.options[1].driving, d.pair.drive], [230, 230, 0]);
  assert.ok(!d.ids.includes(244));
  assert.ok(d.options[1].slots.some((x) => x[0] === 242));
  assert.ok(shift(ctx).includes('shift-restore'));
  editBatch(ctx, 'restore');
  assert.deepEqual(d.ids, ids);
  assert.deepEqual(
    d.options.map((p) => p.command),
    before,
  );
  assert.equal(d.mode, 1);
  assert.deepEqual(ctx.s, orig);
  editBatch(ctx, 'strategy', 2);
  editBatch(ctx, 'trade', 242);
  const cmd = selectedPlan(ctx).command;
  assert.deepEqual(
    cmd.slots.map((r) => r[0]),
    [241, 242, 245],
  );
  assert.equal(cmd.extra, 51);
  const state = applyDemo(ctx.cat, ctx.s, cmd, 1234);
  sealBatch(ctx, state);
  ctx.s = state;
  assert.equal(d.trade, null);
  assert.equal(ctx.s.rev, orig.rev + 1);
  assert.equal(ctx.s.jobs.find((j) => j.id === 244).state, 'waiting');
  assert.doesNotMatch(shift(ctx), /data-cmd="shift-(trade|restore|cap)"/);
  editBatch(ctx, 'reset');
  assert.deepEqual(batch(ctx).ids.sort(), [243, 244]);
});

test('A new selection, book revision or date invalidates the previous trial', () => {
  for (const next of ['include', 'revision', 'date', 'clear']) {
    const ctx = context(),
      d = batch(ctx);
    editBatch(ctx, 'trade', 242);
    if (next === 'revision') ctx.s = { ...ctx.s, rev: 1 };
    else if (next === 'date') ctx.date = '2026-06-12';
    else editBatch(ctx, next, 241);
    const refreshed = batch(ctx);
    assert.equal(refreshed.trade, null);
    const before = [...refreshed.ids];
    editBatch(ctx, 'restore');
    assert.deepEqual(refreshed.ids, before);
  }
});

test('Comparator also detects a changed inbound leg for a fixed appointment and a changed return', () => {
  const ctx = context(true),
    d = batch(ctx),
    [a] = d.options;
  const copy = structuredClone(a),
    linked = copy.routes[0].plan,
    fixed = linked.legs.find((r) => r.job === 230);
  fixed.leave--;
  linked.legs.at(-1).leave++;
  const pair = comparePlans(a, copy);
  assert.equal(pair.drive, 0);
  assert.deepEqual(
    pair.jobs.map((c) => [c.key, c.fixed]),
    [
      [230, true],
      [-1, false],
    ],
  );
  assert.match(comparisonSheet(ctx, { ...d, pair }), /Fixed visit/);
  assert.doesNotMatch(comparisonSheet(ctx, { ...d, pair }), /same trips and appointments/);
});

test('Control, comparison, A4 and CSV agree on the selected schedule without leaking markup', () => {
  for (const en of [false, true]) {
    const ctx = context(en);
    ctx.s.crews[0].label = ['<Elektro>', '<Electrical>'];
    ctx.s.items[0].bin = '<E1>';
    ctx.s.stops[3].label = ['Trh & park', 'Market & park'];
    const d = batch(ctx),
      before = structuredClone(ctx.s);
    const over = en ? /16 min over the cap/ : /Nad limitom o 16 min/;
    const difference = en
      ? /47 min more driving than plan B/
      : /Oproti plánu B o 47 min jazdy viac/;
    for (const body of [
      shift(ctx),
      comparisonSheet(ctx, d),
      checkSheet(ctx),
      report(ctx, 'print-diff'),
      report(ctx, 'print-shift'),
    ]) {
      assert.match(body, over);
      assert.match(body, difference);
      assert.doesNotMatch(body, /<(Elektro|Electrical|E1)>/);
    }
    const print = report(ctx, 'print-diff');
    assert.match(print, /&lt;E1&gt;/);
    assert.match(print, /&amp;/);
    assert.doesNotMatch(print, /<button/);
    for (const mode of [1, 2]) {
      editBatch(ctx, 'strategy', mode);
      const rows = shiftTable(ctx);
      assert.ok(rows.every((row) => row.length === 29));
      assert.equal(
        rows.slice(1).reduce((n, r) => n + Number(r[21]), 0),
        selectedPlan(ctx).driving,
      );
    }
    assert.deepEqual(ctx.s, before);
  }
});

test('A cheaper feasible set can lose the B decision at the same cap', () => {
  const matrix = {
    jobs: [{ id: 1 }, { id: 2 }],
    options: [
      [],
      [
        { drive: 75, mask: 3 },
        { drive: 55, mask: 2 },
        { drive: 55, mask: 1 },
        { drive: 0, mask: 0 },
      ],
    ],
  };
  assert.equal(firstBooking(matrix, { cap: 50 }, 1), 75);
  assert.equal(firstBooking(matrix, { cap: 50 }, 2), 55);
  matrix.options[1].shift();
  assert.equal(firstBooking(matrix, { cap: 50 }, 1), null);
  assert.equal(firstBooking(matrix, { cap: 50 }, 99), null);
});
