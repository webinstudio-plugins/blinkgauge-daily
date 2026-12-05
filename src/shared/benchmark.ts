import { bracketOf, type Result } from './scoring.ts';

export type Profile = { last: number; streak: number; best: number };
export const activeStreak = (p: Profile | null, today: number) =>
  p && today - p.last <= 1 ? p.streak : 0;
export function nextProfile(
  p: Profile | null,
  edition: number,
  score: number
): Profile {
  return {
    last: edition,
    streak: p?.last === edition - 1 ? p.streak + 1 : 1,
    best: Math.max(p?.best ?? 0, score),
  };
}
// One bounded frequency table per metric. Each field counts official results with exactly this value.
export function frequencies(r: Result) {
  return ['total.' + r.score, ...r.stages.map((s, i) => i + '.' + s)];
}
export function benchmark(fields: Record<string, string>) {
  const tables = [
    new Uint32Array(1001),
    ...Array.from({ length: 4 }, () => new Uint32Array(251)),
  ];
  const histogram = [0, 0, 0, 0, 0];
  let runners = 0;
  for (const [field, raw] of Object.entries(fields)) {
    const [metric, value] = field.split('.');
    const score = Number(value),
      count = Number(raw);
    if (metric === 'total') {
      runners += count;
      const bin = bracketOf(score);
      histogram[bin] = histogram[bin]! + count;
    }
    tables[metric === 'total' ? 0 : Number(metric) + 1]![score] = count;
  }
  function middle(table: Uint32Array) {
    if (!runners) return null;
    const left = Math.floor((runners - 1) / 2),
      right = Math.floor(runners / 2);
    let seen = 0,
      first = 0;
    for (const [score, count] of table.entries()) {
      if (seen <= left && seen + count > left) first = score;
      seen += count;
      if (seen > right) return (first + score) / 2;
    }
    throw new Error('Incomplete benchmark');
  }
  return {
    runners,
    median: middle(tables[0]!),
    stages: tables.slice(1).map(middle),
    histogram,
  };
}
export type Benchmark = ReturnType<typeof benchmark>;
