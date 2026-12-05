import { z } from 'zod';
import { daily, onTarget, padBeat } from './daily.ts';

const integer = (min: number, max: number) =>
  z.number().int().min(min).max(max);
export const editionNumber = integer(1, 365000);
const hit = z.strictObject({
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
  ms: integer(80, 60000),
});
const payload = z.strictObject({
  edition: editionNumber,
  mode: z.enum(['daily', 'practice']),
  runId: z.uuid(),
  telemetry: z.strictObject({
    reaction: z.array(integer(100, 2000)).length(3),
    falseStarts: integer(0, 1000),
    picks: z.array(integer(0, 35)).length(4),
    pads: z.array(z.array(integer(0, 8)).min(4).max(6)).length(3),
    hits: z.array(hit).length(8),
    misses: integer(0, 1000),
  }),
});
export type Submission = z.infer<typeof payload>;
export const editionRequest = z.strictObject({ edition: editionNumber });

export function validateSubmission(input: unknown) {
  const parsed = payload.safeParse(input);
  if (!parsed.success) return null;
  const data = parsed.data,
    t = data.telemetry,
    course = daily(data.edition);
  if (
    t.picks.some((pick, i) => pick >= course.grids[i]!.size ** 2) ||
    t.pads.some((row, i) => row.length !== course.sequences[i]!.length) ||
    t.hits.some((point, i) => !onTarget(point, course.targets[i]!))
  )
    return null;
  const minimumMs =
    [...course.holds, ...t.reaction, ...t.hits.map((h) => h.ms)].reduce(
      (a, b) => a + b,
      0
    ) +
    15 * padBeat;
  return { data, course, minimumMs };
}
