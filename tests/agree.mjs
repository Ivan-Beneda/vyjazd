import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { Issue, applyDemo, demo, inventory, moveDate, openings, nextStep } from '../web/dispatch.mjs';
const cat = JSON.parse(readFileSync(new URL('../web/catalog.json', import.meta.url)));
const norm = (v) =>
  Array.isArray(v)
    ? v.map(norm)
    : v && typeof v === 'object'
      ? Object.fromEntries(
          Object.keys(v)
            .sort()
            .map((k) => [k, norm(v[k])]),
        )
      : v;
const digest = (s) =>
  createHash('sha256')
    .update(JSON.stringify(norm(s)))
    .digest('hex');
const [dest, amount] = process.argv.slice(2);
assert(dest, 'Choose a new test directory');
let total = 0,
  accepted = 0;
const traces = [];
for (let seed = 1; seed <= (Number(amount) || 6); seed++) {
  let rnd = seed;
  const roll = (n) => {
    rnd = (Math.imul(rnd, 1664525) + 1013904223) >>> 0;
    return Math.floor((rnd * n) / 4294967296);
  };
  const pick = (arr) => arr[roll(arr.length)];
  let s = demo(cat);
  const trace = { seed, initial: digest(s), cases: [] };
  const run = (command) => {
    const event = { command, stamp: 1800000000 + total };
    try {
      s = applyDemo(cat, s, command, event.stamp);
      accepted++;
    } catch (e) {
      if (!(e instanceof Issue)) throw e;
      event.error = e.code;
    }
    event.after = digest(s);
    trace.cases.push(event);
    for (const i of inventory(s).values()) assert.ok(i.free >= 0);
    assert.equal(s.events.length, s.rev);
    total++;
  };
  for (let n = 0; n < 230; n++) {
    const id = pick(s.jobs).id,
      crew = 1 + roll(4),
      date = moveDate(s.base, roll(3));
    const job = pick(s.jobs.filter((j) => j.state !== 'done'));
    const issue = pick(cat.issues);
    const parts = roll(2) ? issue.parts : [[roll(12) + 1, 1 + roll(4)]];
    const limits = {
      priority: 1 + roll(3),
      date,
      earliest: 360 + 15 * roll(14),
      latest: 780 + 15 * roll(24),
      duration: issue.duration,
    };
    const choice = roll(14);
    if (choice <= 2 && job) {
      const choices = openings(cat, s, job);
      if (choices.length) {
        const p = pick(choices);
        run({ op: 'plan', id: job.id, crew: p.crew, at: p.at });
        continue;
      }
    }
    if (choice === 3 || choice === 4 || choice === 5) {
      const work = pick(
        s.jobs.filter((j) => ['planned', 'travel', 'active'].includes(j.state) && nextStep(s, j)?.op),
      );
      if (work) {
        const step = nextStep(s, work);
        run(
          step.op === 'finish'
            ? { op: 'finish', id: work.id, result: 1 + roll(3), parts: roll(2) ? work.parts : parts }
            : { op: step.op, id: work.id },
        );
        continue;
      }
    }
    if (choice === 6) run({ op: 'absence', crew, date, off: !!roll(2) });
    else if (choice === 7) run({ op: 'parts', id, parts });
    else if (choice === 8) run({ op: 'window', id, ...limits });
    else if (choice === 9)
      run(roll(2) ? { op: 'release', id } : { op: 'defer', id, reason: 1 + roll(3) });
    else if (choice === 10 || choice === 11)
      run({ op: 'new', ...limits, parts, site: 1 + roll(15), issue: issue.id });
    else if (choice === 12)
      run({ op: 'stock', item: 1 + roll(12), qty: 1 + roll(3), reason: 1 + roll(3) });
    else run({ op: 'plan', id, crew, at: 360 + 15 * roll(53) });
  }
  traces.push(JSON.stringify(trace));
}
const proc = spawnSync(
  process.env.PYTHON || 'python',
  ['-B', '-X', 'utf8', fileURLToPath(new URL('./agree.py', import.meta.url)), dest],
  {
    input: traces.join('\n') + '\n',
    encoding: 'utf8',
    timeout: 300000,
  },
);
if (proc.error) throw proc.error;
if (proc.status) throw Error(proc.stderr);
console.log(proc.stdout.trim(), accepted + ' accepted', total - accepted + ' refused');
