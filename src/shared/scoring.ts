import { editionLabel, type Course, type Point } from './daily.ts';

export type Hit = Point & { ms: number };
export type Telemetry = {
  reaction: number[];
  falseStarts: number;
  picks: number[];
  pads: number[][];
  hits: Hit[];
  misses: number;
};
export const emptyTelemetry = (): Telemetry => ({
  reaction: [],
  falseStarts: 0,
  picks: [],
  pads: [],
  hits: [],
  misses: 0,
});
export function median(values: number[]) {
  if (!values.length) throw new RangeError('Median requires a sample');
  const s = [...values].sort((a, b) => a - b);
  return (
    (s[Math.floor((s.length - 1) / 2)]! + s[Math.floor(s.length / 2)]!) / 2
  );
}
export const mean = (values: number[]) =>
  values.reduce((a, b) => a + b, 0) / values.length;
// Original tape endpoints extrapolate the outer bands by the neighbouring band's width.
const tapePoints = (ms: number, low: number, high: number) =>
  250 * (1 - Math.max(0, Math.min(1, (ms - low) / (high - low))));
export const reactionPoints = (ms: number, falseStarts: number) =>
  Math.max(0, Math.round(tapePoints(ms, 150, 400)) - 10 * falseStarts);
export const apexPoints = (ms: number, misses: number) =>
  Math.round((tapePoints(ms, 350, 750) * 8) / (8 + misses));
export const gradeOf = (score: number) =>
  score >= 900
    ? 'S+'
    : score >= 800
      ? 'S'
      : score >= 650
        ? 'A'
        : score >= 450
          ? 'B'
          : 'C';
export const bracketOf = (score: number) =>
  Math.min(4, Math.floor(score / 200));

export function scoreRun(course: Course, t: Telemetry) {
  const reactionMs = t.reaction.length ? median(t.reaction) : 0;
  const correctColors = t.picks.filter(
    (p, i) => p === course.grids[i]?.index
  ).length;
  const correctPads = t.pads.reduce(
    (sum, row, i) =>
      sum + row.filter((p, j) => p === course.sequences[i]?.[j]).length,
    0
  );
  const meanHitMs = t.hits.length ? mean(t.hits.map((h) => h.ms)) : 0;
  const stages = [
    t.reaction.length ? reactionPoints(reactionMs, t.falseStarts) : 0,
    Math.round((250 * correctColors) / 4),
    Math.round((250 * correctPads) / 15),
    t.hits.length ? apexPoints(meanHitMs, t.misses) : 0,
  ];
  const score = stages.reduce((a, b) => a + b, 0);
  return {
    edition: course.edition,
    score,
    grade: gradeOf(score),
    stages,
    reactionMs,
    correctColors,
    correctPads,
    meanHitMs: Math.round(meanHitMs),
    accuracy: t.hits.length
      ? Math.round((100 * t.hits.length) / (t.hits.length + t.misses))
      : 0,
    falseStarts: t.falseStarts,
    misses: t.misses,
  };
}
export type Result = ReturnType<typeof scoreRun>;
export function formatScorecard(r: Result, practice = false) {
  return [
    '🏁 BlinkGauge Daily · Edition ' +
      editionLabel(r.edition) +
      (practice ? ' · Practice' : ''),
    'Grade ' + r.grade + ' · ' + r.score + '/1000',
    'Gantry ' +
      r.reactionMs +
      ' ms · Chroma ' +
      r.correctColors +
      '/4 · Pit ' +
      r.correctPads +
      '/15 · Apex ' +
      r.meanHitMs +
      ' ms (' +
      r.accuracy +
      '% hits)',
  ].join('\n\n');
}
