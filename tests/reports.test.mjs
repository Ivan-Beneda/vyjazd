import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { demo, applyDemo } from '../web/dispatch.mjs';
import { report, csv, table, cell, shiftTable } from '../web/reports.mjs';
import { shift, batch, selectedPlan, checkSheet, editBatch, sealBatch } from '../web/shift.mjs';
import { eventRows } from '../web/records.mjs';
import { language } from '../web/ui.mjs';

const cat = JSON.parse(readFileSync(new URL('../web/catalog.json', import.meta.url)));
const context = (en = false) => {
  language(en);
  return {
    cat,
    s: demo(cat),
    date: cat.demoDate,
    query: '',
    view: 'jobs',
    stage: '',
    allDays: false,
    crewFilter: 0,
    en,
  };
};

test('Spreadsheet text, numeric deltas, line endings and locale separators', () => {
  assert.equal(cell(-6), '-6');
  for (const s of ['=2+2', '@dielne', ' +123', '-3', '＝1', ' \t−1'.replace('−', '-')])
    assert.ok(cell(s).startsWith('"\''));
  assert.equal(cell('Lišta "x";\nB'), '\"Lišta ""x""; B\"');
  language(false);
  assert.equal(
    csv([
      ['Hala A', 'Žiarovky'],
      [1, -2],
    ]),
    '\uFEFF"Hala A";"Žiarovky"\r\n1;-2\r\n',
  );
  language(true);
  assert.equal(csv([['A,b', 'c']]), '\uFEFF"A,b","c"\r\n');
});
test('CSV uses the selected filters and full result set', () => {
  const ctx = context();
  ctx.stage = 'waiting';
  assert.equal(table(ctx).length, 6);
  ctx.query = 'podjazd';
  const output = table(ctx);
  assert.equal(output.length, 2);
  assert.equal(output[1][3], 'Podjazd');
  assert.equal(output[1][12], 6680);
});
test('Printing escapes work notes and names and preserves punctuation', () => {
  const ctx = context(true);
  const j = ctx.s.jobs.find((j) => j.id === 241);
  j.note = 'Meranie <vzorka> & 20°';
  j.asset = 'A "B" 2';
  const result = report(ctx, 'print-job', j.id);
  assert.ok(result.includes('Meranie &lt;vzorka&gt; &amp; 20°'));
  assert.ok(result.includes('A &quot;B&quot; 2'));
  assert.ok(!result.includes('<vzorka>'));
});
test('Packing list groups matching stock and excludes an order after dispatch', () => {
  const ctx = context(true);
  const act = (command) => (ctx.s = applyDemo(cat, ctx.s, command, 1000 + ctx.s.rev));
  act({ op: 'plan', id: 241, crew: 2, at: 570 });
  const picked = report(ctx, 'print-crew', 2);
  assert.match(picked, /V-241 × 4, V-237 × 2/);
  assert.match(picked, />6 m</);
  act({ op: 'depart', id: 241 });
  const next = report(ctx, 'print-crew', 2);
  assert.ok(!next.includes('V-241 × 4'));
  assert.ok(next.includes('V-237 × 2'));
});

test('The schedule reconciles route minutes, reservation totals and approval state in both locales', () => {
  for (const en of [false, true]) {
    const ctx = context(en);
    ctx.s = structuredClone(ctx.s);
    ctx.view = 'shift';
    ctx.s.stops[6].label = ['=Zón<1>', '=Zone<1>'];
    ctx.s.crews[1].label = ['<Vodári>', '<Water>'];
    const draft = selectedPlan(ctx);
    const preview = shiftTable(ctx);
    const reconcile = (rows, p) => {
      assert.ok(rows.every((r) => r.length === rows[0].length));
      assert.equal(
        rows.slice(1).reduce((sum, r) => sum + Number(r[21]), 0),
        p.driving,
      );
      assert.equal(
        rows.slice(1).reduce((sum, r) => sum + Number(r[27]), 0),
        p.cost,
      );
      assert.equal(rows.length, 1 + ctx.s.jobs.length + ctx.s.crews.length);
    };
    reconcile(preview, draft);
    assert.match(csv(preview), /"'=Z/);
    assert.ok(preview.slice(1).every((row) => row[0].startsWith(en ? 'Preview' : 'Náhľad')));
    assert.ok(preview.some((row) => row.at(-1) === (en ? 'Stock' : 'Sklad')));
    assert.ok(!checkSheet(ctx).includes('<1>'));
    editBatch(ctx, 'strategy', 2);
    const limited = selectedPlan(ctx);
    const result = applyDemo(ctx.cat, ctx.s, limited.command, 1200);
    sealBatch(ctx, result);
    ctx.s = result;
    const posted = shiftTable(ctx);
    reconcile(posted, limited);
    assert.ok(
      posted.slice(1).every((row) => row[0] === (en ? 'Confirmed' : 'Potvrdené') && row[2] === 1),
    );
    assert.ok(posted.some((row) => row.at(-1).includes('+76 min')));
    const pages = report(ctx, 'print-shift');
    assert.equal(pages.match(/class="shift-paper"/g).length, 5);
    assert.ok(
      pages.includes('&lt;1&gt;') && !pages.includes('<Water>') && !pages.includes('<Vodári>'),
    );
    ctx.historyId = 245;
    assert.equal(eventRows(ctx).length, 1);
    ctx.historyId = 242;
    assert.equal(eventRows(ctx).length, 0);
  }
});
test('Selection stays bounded on a large own desk and is discarded on external revision', () => {
  const ctx = context(true);
  ctx.s = structuredClone(ctx.s);
  ctx.s.book = 'own';
  ctx.view = 'shift';
  const copy = ctx.s.jobs.find((j) => j.id === 241);
  ctx.s.jobs = Array.from({ length: 6000 }, (_, i) => ({ ...copy, id: i + 1 }));
  const d = batch(ctx);
  assert.equal(d.ids.length, 6);
  assert.ok(!shift(ctx).includes('include-25"'));
  editBatch(ctx, 'page', 24);
  assert.ok(shift(ctx).includes('include-25"'));
  editBatch(ctx, 'include', 25);
  assert.equal(d.ids.includes(25), false);
  editBatch(ctx, 'clear');
  editBatch(ctx, 'include', 25);
  assert.deepEqual(d.ids, [25]);
  const cmd = selectedPlan(ctx).command;
  assert.equal(cmd.slots[0][0], 25);
  ctx.s = { ...ctx.s, rev: 1 };
  assert.notEqual(batch(ctx), d);
  assert.equal(selectedPlan(ctx).command.base, 1);
});
