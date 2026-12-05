import test from 'node:test';
import assert from 'node:assert/strict';
import { daily, padBeat } from './daily.ts';
import {
  benchmark,
  frequencies,
  nextProfile,
  activeStreak,
} from './benchmark.ts';
import {
  mean,
  median,
  reactionPoints,
  apexPoints,
  gradeOf,
  bracketOf,
  scoreRun,
  formatScorecard,
} from './scoring.ts';
import { validateSubmission, type Submission } from './wire.ts';

const c = daily(1);
function run(): Submission {
  return {
    edition: 1,
    mode: 'daily',
    runId: '6eb3fe5b-8311-41f0-92cd-52a45cb74f36',
    telemetry: {
      reaction: [180, 120, 150],
      falseStarts: 0,
      picks: c.grids.map((g) => g.index),
      pads: c.sequences.map((s) => [...s]),
      hits: c.targets.map((p) => ({ ...p, ms: 350 })),
      misses: 0,
    },
  };
}
void test('reaction uses the median and original tape endpoints; aim discounts misses', () => {
  const values = [2000, 150, 245];
  assert.equal(median(values), 245);
  assert.deepEqual(values, [2000, 150, 245]);
  assert.equal(median([3, 4]), 3.5);
  assert.equal(mean([400, 600]), 500);
  assert.deepEqual(
    [100, 150, 200, 250, 300, 350, 400, 2000].map((v) => reactionPoints(v, 0)),
    [250, 250, 200, 150, 100, 50, 0, 0]
  );
  assert.equal(reactionPoints(250, 2), 130);
  assert.equal(reactionPoints(300, 50), 0);
  assert.deepEqual(
    [350, 450, 550, 650, 750].map((v) => apexPoints(v, 0)),
    [250, 188, 125, 63, 0]
  );
  assert.equal(apexPoints(350, 8), 125);
});

void test('all four stages sum to 1000 with partial credit and grade boundaries', () => {
  const p = run();
  assert.deepEqual(scoreRun(c, p.telemetry).stages, [250, 250, 250, 250]);
  assert.equal(scoreRun(c, p.telemetry).score, 1000);
  p.telemetry.picks[0] = (c.grids[0]!.index + 1) % 9;
  p.telemetry.pads[1]![1] = (c.sequences[1]![1]! + 1) % 9;
  p.telemetry.misses = 8;
  p.telemetry.falseStarts = 1;
  const r = scoreRun(c, p.telemetry);
  assert.deepEqual(r.stages, [240, 188, 233, 125]);
  assert.equal(r.score, 786);
  assert.equal(r.accuracy, 50);
  assert.deepEqual(
    [0, 449, 450, 649, 650, 799, 800, 899, 900, 1000].map(gradeOf),
    ['C', 'C', 'B', 'B', 'A', 'A', 'S', 'S', 'S+', 'S+']
  );
});

void test('wire accepts only complete raw observations and derives a minimum wall time', () => {
  const p = run(),
    v = validateSubmission(p);
  assert.ok(v);
  assert.equal(v.minimumMs, 5179 + 450 + 8 * 350 + 15 * padBeat);
  p.mode = 'practice';
  p.telemetry.reaction = [100, 2000, 101];
  p.telemetry.hits[0]!.ms = 80;
  assert.ok(validateSubmission(p));
  for (const bad of [
    null,
    [],
    {},
    { ...p, score: 1001 },
    { ...p, stages: [251, 250, 250, 250] },
    { ...p, username: 'elsewhere' },
    { ...p, runId: 'x' },
    { ...p, edition: 0 },
    { ...p, edition: 1.4 },
    { ...p, mode: 'official' },
  ])
    assert.equal(validateSubmission(bad), null);
});
void test('wire rejects bad timings, lengths, grid and pad indices, target geometry and claimed scores', () => {
  const valid = run().telemetry;
  const bad = [
    { reaction: [79, 200, 200] },
    { reaction: [99, 200, 200] },
    { reaction: [2001, 200, 200] },
    { reaction: [200, 200] },
    { reaction: [200, 200.5, 200] },
    { reaction: ['200', 200, 200] },
    { falseStarts: -1 },
    { falseStarts: 1001 },
    { picks: [9, 0, 0, 0] },
    { picks: [0, 0, 0, 36] },
    { picks: [] },
    { pads: [[], [], []] },
    { pads: [[9, 0, 0, 0], ...valid.pads.slice(1)] },
    { pads: [valid.pads[1], valid.pads[0], valid.pads[2]] },
    { hits: valid.hits.slice(1) },
    { misses: -1 },
    { misses: 1001 },
    { stages: [0, 0, 0, 251] },
  ];
  for (const hit of [
    { ms: 79 },
    { ms: 60001 },
    { ms: NaN },
    { x: 0, y: 0 },
    { x: 1.1 },
    { y: -1 },
    { ms: 80.25 },
    { accuracy: 100 },
  ])
    bad.push({ hits: [{ ...valid.hits[0]!, ...hit }, ...valid.hits.slice(1)] });
  for (const change of bad)
    assert.equal(
      validateSubmission({ ...run(), telemetry: { ...valid, ...change } }),
      null,
      JSON.stringify(change)
    );
  assert.equal(validateSubmission({ ...run(), edition: 2 }), null);
});

void test('streak shows yesterday, expires after a gap, crosses a year and preserves personal best', () => {
  const first = nextProfile(null, 27, 800);
  assert.deepEqual(first, { last: 27, streak: 1, best: 800 });
  const next = nextProfile(first, 28, 700);
  assert.equal(next.streak, 2);
  assert.equal(next.best, 800);
  assert.equal(activeStreak(next, 28), 2);
  assert.equal(activeStreak(next, 29), 2);
  assert.equal(activeStreak(next, 30), 0);
  assert.deepEqual(nextProfile(next, 30, 850), {
    last: 30,
    streak: 1,
    best: 850,
  });
  assert.equal(activeStreak(null, 1), 0);
});

void test('frequency tables return exact odd/even medians and five inclusive-end histogram bins', () => {
  assert.deepEqual(benchmark({}), {
    runners: 0,
    median: null,
    stages: [null, null, null, null],
    histogram: [0, 0, 0, 0, 0],
  });
  assert.deepEqual(
    [0, 199, 200, 399, 400, 599, 600, 799, 800, 999, 1000].map(bracketOf),
    [0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 4]
  );
  const fields: Record<string, string> = {};
  const r = scoreRun(c, run().telemetry);
  for (const score of [0, 200, 600, 1000]) {
    for (const key of frequencies({
      ...r,
      score,
      stages: Array(4).fill(score / 4),
    }))
      fields[key] = String(Number(fields[key] ?? 0) + 1);
  }
  assert.deepEqual(benchmark(fields), {
    runners: 4,
    median: 400,
    stages: [100, 100, 100, 100],
    histogram: [1, 1, 0, 1, 1],
  });
  for (const key of frequencies(r))
    fields[key] = String(Number(fields[key]) + 1);
  assert.equal(benchmark(fields).median, 600);
  assert.deepEqual(benchmark(fields).histogram, [1, 1, 0, 1, 2]);
});

void test('share card contains only aggregate measurements; practice is explicitly labelled', () => {
  const r = scoreRun(c, run().telemetry);
  assert.equal(
    formatScorecard(r),
    '🏁 BlinkGauge Daily · Edition #001\n\nGrade S+ · 1000/1000\n\nGantry 150 ms · Chroma 4/4 · Pit 15/15 · Apex 350 ms (100% hits)'
  );
  assert.match(formatScorecard(r, true), /Practice/);
});
