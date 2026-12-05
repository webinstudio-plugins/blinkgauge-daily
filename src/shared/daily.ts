import { pickTiles } from './oklab.ts';

const epoch = Date.UTC(2026, 11, 5);
const dayMs = 86400000;
export const editionAt = (now = Date.now()) =>
  1 + Math.floor((now - epoch) / dayMs);
export const dateOf = (edition: number) =>
  new Date(epoch + (edition - 1) * dayMs).toISOString().slice(0, 10);
export const editionLabel = (edition: number) =>
  '#' + String(edition).padStart(3, '0');
export const dateLabel = (edition: number) =>
  new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: '2-digit',
    timeZone: 'UTC',
  })
    .format(new Date(dateOf(edition)))
    .toUpperCase() + ' UTC';
export const stageNames = [
  'Gantry Reaction',
  'OKLab Chroma',
  'Pit Sequence',
  'Apex Sprint',
];
export const shortNames = ['Reaction', 'OKLab', 'Sequence', 'Apex'];
export const padBeat = 520;
export const targetRadius = 0.078;
export type Point = { x: number; y: number };
export const onTarget = (point: Point, center: Point) =>
  Math.hypot(point.x - center.x, point.y - center.y) <= targetRadius;

export function daily(edition: number) {
  let seed = Math.imul(edition, 0x9e3779b1) >>> 0;
  const random = () => {
    seed = (seed + 0x6d2b79f5) >>> 0;
    let v = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    v ^= v + Math.imul(v ^ (v >>> 7), 61 | v);
    return ((v ^ (v >>> 14)) >>> 0) / 4294967296;
  };
  const int = (n: number) => Math.floor(random() * n);
  const holds = Array.from({ length: 3 }, () => 1100 + int(1501));
  const grids = [1, 4, 7, 10].map((level, i) => {
    const size = i + 3;
    return {
      size,
      level,
      ...pickTiles(level, random),
      index: int(size * size),
    };
  });
  const sequences = [4, 5, 6].map((length) =>
    Array.from({ length }, () => int(9))
  );
  const targets: Point[] = [];
  while (targets.length < 8) {
    const p = { x: (10 + int(81)) / 100, y: (10 + int(81)) / 100 };
    const previous = targets.at(-1);
    if (!previous || Math.hypot(p.x - previous.x, p.y - previous.y) >= 0.28)
      targets.push(p);
  }
  return { edition, holds, grids, sequences, targets };
}
export type Course = ReturnType<typeof daily>;
