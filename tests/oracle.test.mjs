// Independent tiny-instance oracle. It enumerates every crew/start tuple and
// every skip. It does not import any routing, stock or feasibility helper from
// the production search or dispatch modules.
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  comparePlans,
  firstBooking,
  capImpact,
  tradeFor,
  bookingImpact,
} from '../web/comparison.mjs';
import { proposal, search } from '../web/optimizer.mjs';

const day = '2026-06-11',
  other = '2026-06-12',
  catalog = {
    issues: [
      { id: 1, skill: 1 },
      { id: 2, skill: 2 },
    ],
  };
function compare(a, b) {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i];
  return 0;
}
function score(candidate, mode) {
  const { rank, drive, wait, p1Wait, slots } = candidate;
  return [
    -rank[0],
    -rank[1],
    -rank[2],
    ...(mode === 1 ? [p1Wait, wait, drive] : [drive, p1Wait, wait]),
    ...slots.flatMap(([id, c, t]) => [id, t, c]),
  ];
}
function enumerate(s) {
  // Floyd–Warshall and a scan of all possible continuous departure minutes.
  const n = s.stops.length + 1;
  const time = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, k) => (k === i ? 0 : Infinity)),
  );
  for (const { a, b, time: d } of s.roads) time[a][b] = time[b][a] = d;
  for (let k = 1; k < n; k++)
    for (let i = 1; i < n; i++)
      for (let j = 1; j < n; j++) time[i][j] = Math.min(time[i][j], time[i][k] + time[k][j]);
  const open = s.jobs
    .filter((j) => j.date === day && j.state === 'waiting')
    .sort((a, b) => a.id - b.id);
  const fixed = s.crews.map((c) => s.jobs.filter((j) => j.date === day && c.id === j.crew));
  const fits = (crew, x, y) => !crew.rest || x === y || y <= crew.rest || x >= crew.rest + 30;
  function drive(routeIndex, orders) {
    const crew = s.crews[routeIndex];
    let site = 1,
      ready = crew.start,
      total = 0;
    for (const j of [
      ...orders.sort((a, b) => a.at - b.at),
      { site: 1, at: crew.end, duration: 0 },
    ]) {
      if (j.at + j.duration > crew.end || !fits(crew, j.at, j.at + j.duration)) return Infinity;
      const d = time[site][j.site];
      let possible = false;
      for (let departure = ready; departure + d <= j.at; departure++) {
        if (fits(crew, departure, departure + d)) {
          possible = true;
          break;
        }
      }
      if (!possible) return Infinity;
      total += d;
      ready = j.at + j.duration;
      site = j.site;
    }
    return total;
  }
  const current = fixed.map((jobs, i) => drive(i, jobs)).reduce((a, b) => a + b, 0);
  assert.ok(Number.isFinite(current));
  const free =
    s.moves.reduce((a, m) => a + m.delta, 0) -
    s.jobs
      .filter((j) => ['planned', 'active', 'travel'].includes(j.state))
      .reduce((a, j) => a + (j.parts[0]?.[1] || 0), 0);
  const routes = fixed.map((f) => [...f]);
  const result = [new Map(), new Map()];
  function schedule(i, reserve, mask, rank, p1Wait, wait, slots) {
    if (i === open.length) {
      let minutes = -current;
      for (let c = 0; c < routes.length; c++) minutes += drive(c, [...routes[c]]);
      if (!Number.isFinite(minutes)) return;
      for (const mode of [1, 2]) {
        const tuple = score({ rank, drive: minutes, p1Wait, wait, slots }, mode);
        const best = result[mode - 1].get(mask);
        if (!best || compare(tuple, best) < 0) result[mode - 1].set(mask, tuple);
      }
      return;
    }
    const j = open[i];
    schedule(i + 1, reserve, mask, rank, p1Wait, wait, slots);
    const held = reserve + (j.parts[0]?.[1] || 0);
    if (held > free) return;
    for (let c = 0; c < s.crews.length; c++) {
      const crew = s.crews[c];
      if (
        !crew.skills.includes(j.issue) ||
        s.absences.some((o) => o.date === day && o.crew === crew.id)
      )
        continue;
      for (let t = j.earliest; t + j.duration <= j.latest; t += 15) {
        if (fixed[c].some((o) => o.state !== 'planned' && o.at + o.duration > t)) continue;
        const next = rank.slice();
        next[j.priority - 1]++;
        routes[c].push({ ...j, at: t });
        schedule(
          i + 1,
          held,
          mask | (1 << i),
          next,
          p1Wait + (j.priority === 1 ? t - j.earliest : 0),
          wait + t - j.earliest,
          [...slots, [j.id, crew.id, t]],
        );
        routes[c].pop();
      }
    }
  }
  schedule(0, 0, 0, [0, 0, 0], 0, 0, []);
  return result;
}
function problem(seed) {
  let x = seed;
  const pick = (n) => {
    x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
    return Math.floor((x * n) / 2 ** 32);
  };
  // Keep the original three- and four-job cases. Narrower windows let us
  // enumerate all skips, crews and starts up to the six-job UI limit too.
  let count = seed % 13 === 0 ? 4 : 3;
  if (seed > 640) count = seed <= 960 ? 6 : 5;
  const crews = [1, 2].map((id) => ({
    id,
    start: 360,
    end: 525 + pick(3) * 15,
    rest: pick(5) ? 420 : 0,
    skills: [[1], [2], [1, 2], [1, 2]][pick(4)],
  }));
  const stops = [1, 2, 3, 4].map((id) => ({ id })),
    roads = [];
  for (let a = 1; a < 4; a++)
    for (let b = a + 1; b <= 4; b++) roads.push({ a, b, time: 1 + pick(23) });
  const absences = [],
    jobs = [];
  for (const crew of crews) {
    if (pick(7) === 0) absences.push({ crew: crew.id, date: day });
    else if (pick(4))
      jobs.push({
        id: 900 + crew.id,
        crew: crew.id,
        state: ['planned', 'active', 'travel', 'done'][pick(4)],
        at: 390,
        duration: 15,
        date: day,
        parts: [],
        site: 2 + pick(3),
      });
    if (seed % 8 === 0 && !absences.some((a) => a.crew === crew.id))
      jobs.push({
        id: 800 + crew.id,
        crew: crew.id,
        state: 'planned',
        at: 480,
        duration: 15,
        date: day,
        parts: [],
        site: 2 + pick(3),
      });
  }
  jobs.push({
    id: 700,
    date: other,
    crew: 1,
    state: 'planned',
    site: 3,
    at: 405,
    duration: 30,
    parts: [[1, 1]],
  });
  for (let i = 1; i <= count; i++) {
    const earliest = 360 + pick(11) * 15,
      duration = 15 * (1 + pick(3));
    jobs.push({
      id: i,
      site: 1 + pick(4),
      date: day,
      earliest,
      latest: earliest + duration + 15 * pick(count > 4 ? 3 : 5),
      duration,
      issue: 1 + pick(2),
      priority: 1 + pick(3),
      state: 'waiting',
      crew: 0,
      at: 0,
      parts: pick(3) ? [[1, 1 + pick(2)]] : [],
    });
  }
  return {
    book: 'own',
    rev: 0,
    items: [{ id: 1, price: 239 }],
    moves: [{ item: 1, delta: 1 + pick(8) }],
    crews,
    stops,
    roads,
    absences,
    jobs,
  };
}
test('Exact Pareto labels and priority trade-offs agree with full grid enumeration', () => {
  let compared = 0,
    proposals = 0;
  const fixtures = 1280;
  for (let seed = 1; seed <= fixtures; seed++) {
    const s = problem(seed);
    const ids = s.jobs.filter((j) => j.state === 'waiting').map((j) => j.id);
    const actual = search(catalog, s, day, ids.reverse());
    const expected = enumerate(s);
    for (const mode of [1, 2]) {
      const rows = actual.options[mode - 1],
        wanted = expected[mode - 1];
      const label = 'seed ' + seed + ' mode ' + mode;
      assert.equal(rows.length, wanted.size, label);
      for (const row of rows) {
        assert.deepEqual(score(row, mode), wanted.get(row.mask), label + ' mask ' + row.mask);
        compared++;
      }
      for (const cap of mode === 1 ? [0] : [0, 8, 19, 41, 98]) {
        const desired = [...wanted.values()]
          .filter((r) => mode === 1 || r[3] <= cap)
          .sort(compare)[0];
        const chosen = proposal(actual, mode, cap);
        assert.deepEqual(
          score({ ...chosen, drive: chosen.extra }, mode),
          desired,
          label + ' cap ' + cap,
        );
        proposals++;
      }
    }
  }
  assert.ok(compared > 8000);
  assert.equal(proposals, fixtures * 6);
  console.log(
    fixtures,
    'fixtures,',
    compared,
    'optimal subset/strategy pairs,',
    proposals,
    'selected plans',
  );
});

test('Caps, actual winners, job swaps and driving differences match independent search', () => {
  const counts = {
    plans: 0,
    capWarnings: 0,
    sameTotal: 0,
    sameCrewMinutes: 0,
    neverChosen: 0,
    laterChoice: 0,
    earlierWithLoss: 0,
    swaps: 0,
  };
  for (let seed = 1; seed <= 1280; seed++) {
    const s = problem(seed);
    const open = s.jobs
      .filter((j) => j.state === 'waiting')
      .map((j) => j.id)
      .sort((a, b) => a - b);
    const matrix = search(catalog, s, day, open);
    const [setA, setB] = enumerate(s);
    const expectedA = [...setA].sort((a, b) => compare(a[1], b[1]))[0];
    const byRank = [...setB].sort((a, b) => compare(a[1], b[1]));
    const last = Math.max(...byRank.map(([, r]) => r[3]));
    const everyMinute = Array.from({ length: last + 1 }, (_, m) =>
      byRank.find(([, r]) => r[3] <= m),
    );
    const a = proposal(matrix, 1);
    for (const cap of [0, 8, 19, 41, 98]) {
      const b = proposal(matrix, 2, cap),
        picked = everyMinute[Math.min(cap, last)];
      const compareResult = comparePlans(a, b);
      const note = 'seed ' + seed + ' cap ' + cap;
      assert.equal(compareResult.drive, expectedA[1][5] - picked[1][3], note);
      assert.equal(
        compareResult.drive,
        compareResult.crews.reduce((n, r) => n + r.drive, 0),
        note,
      );
      assert.equal(compareResult.original, matrix.baseline, note);
      if (!compareResult.drive) {
        assert.deepEqual(a.slots, b.slots, note);
        assert.equal(compareResult.jobs.length, 0, note);
        counts.sameTotal++;
      }
      if (
        compareResult.jobs.some(
          (j) =>
            j.key > 0 &&
            compareResult.crews.some((v) => !v.drive && [j.a?.crew, j.b?.crew].includes(v.crew.id)),
        )
      ) {
        counts.sameCrewMinutes++;
      }
      counts.plans++;
      for (const [id, reason] of b.excluded) {
        const bit = 1 << open.indexOf(id);
        const first = everyMinute.findIndex(([mask], m) => m > cap && mask & bit);
        assert.equal(firstBooking(matrix, b, id), first < 0 ? null : first, note + ' id ' + id);
        const offer = capImpact(matrix, b, id);
        if (!offer) continue;
        const withJob = byRank.filter(([mask]) => mask & bit);
        const withAll = withJob.filter(([mask]) => (mask & picked[0]) === picked[0]);
        const req = Math.min(...(withAll.length ? withAll : withJob).map(([, r]) => r[3]));
        assert.equal(offer.required, req, note);
        assert.equal(offer.over, req - cap, note);
        assert.ok(offer.over > 0, note);
        if (first < 0) counts.neverChosen++;
        if (first > req) counts.laterChoice++;
        const both = everyMinute.findIndex(
          ([mask], m) => m > cap && mask & bit && (mask & picked[0]) === picked[0],
        );
        const expectedDrops =
          first < 0
            ? []
            : open.filter((_, k) => picked[0] & (1 << k) && !(everyMinute[first][0] & (1 << k)));
        const impact = bookingImpact(matrix, b, id);
        assert.equal(impact.together, both < 0 ? null : both, note);
        assert.deepEqual(impact.dropped, expectedDrops, note);
        if (first >= 0 && first < req) {
          assert.ok(expectedDrops.length, note);
          counts.earlierWithLoss++;
        }
        const trial = tradeFor(matrix, b, id);
        if (trial) {
          const mask = trial.omit.reduce((v, k) => v | (1 << open.indexOf(k)), 0);
          const alt = byRank.find(([jobs, r]) => !(jobs & mask) && r[3] <= cap);
          assert.equal(alt[1][3], trial.extra, note);
          assert.ok((alt[0] & bit) !== 0, note);
          const actual = proposal(search(catalog, s, day, trial.keep), 2, cap);
          assert.deepEqual(score({ ...actual, drive: actual.extra }, 2), alt[1], note);
          assert.equal(reason.code, 'together');
          counts.swaps++;
        }
        counts.capWarnings++;
      }
    }
  }
  assert.equal(counts.plans, 6400);
  assert.ok(
    counts.capWarnings > 100 &&
      counts.neverChosen &&
      counts.swaps &&
      counts.sameTotal &&
      counts.sameCrewMinutes &&
      counts.earlierWithLoss,
  );
  console.log('Reconciled', counts);
});
