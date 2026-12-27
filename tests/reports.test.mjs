import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { demo, applyDemo } from '../web/dispatch.mjs';
import { report, csv, table, cell } from '../web/reports.mjs';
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
