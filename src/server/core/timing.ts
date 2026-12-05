import { redis } from '@devvit/web/server';
import {
  activeStreak,
  benchmark,
  frequencies,
  nextProfile,
  type Profile,
} from '../../shared/benchmark';
import { dateOf, editionAt } from '../../shared/daily';
import type { Result } from '../../shared/scoring';
import type { FinishResponse, Leaderboard } from '../../shared/api';

const prefix = (edition: number) => 'bg:v1:' + dateOf(edition);
const slipKey = (e: number, id: string) => prefix(e) + ':run:' + id;
const profileKey = (id: string) => 'bg:v1:driver:' + id;
const boardKey = (e: number) => prefix(e) + ':rank';
const statsKey = (e: number) => prefix(e) + ':freq';
export const stampKey = (e: number, post: string) =>
  prefix(e) + ':stamps:' + post;
export const ticketKey = (e: number, id: string, run: string) =>
  prefix(e) + ':start:' + id + ':' + run;
type Slip = { runId: string; username: string; result: Result };
function decode<T>(value: string | null | undefined): T | null {
  return value ? JSON.parse(value) : null;
}
export const officialSlip = async (e: number, id: string) =>
  decode<Slip>(await redis.get(slipKey(e, id)));

export async function stateFor(e: number, today: number, id?: string) {
  const [slip, profile, fields] = await Promise.all([
    id ? officialSlip(e, id) : null,
    id ? redis.get(profileKey(id)).then(decode<Profile>) : null,
    redis.hGetAll(statsKey(e)),
  ]);
  return {
    official: slip?.result ?? null,
    best: profile?.best ?? null,
    streak: activeStreak(profile, today),
    community: benchmark(fields),
  };
}

export async function recordOfficial(
  id: string,
  username: string,
  runId: string,
  result: Result
): Promise<FinishResponse> {
  const e = result.edition,
    slip = slipKey(e, id),
    profile = profileKey(id);
  for (let attempt = 0; attempt < 4; attempt++) {
    const tx = await redis.watch(slip, profile);
    let committed = false;
    try {
      const [old, p] = await Promise.all([
        officialSlip(e, id),
        redis.get(profile).then(decode<Profile>),
      ]);
      if (old)
        return old.runId === runId
          ? { official: true, result: old.result }
          : { official: false, result };
      if (editionAt() !== e || (p && p.last > e))
        return { official: false, result };
      await tx.multi();
      await tx.set(
        slip,
        JSON.stringify({ runId, username, result } satisfies Slip)
      );
      await tx.set(profile, JSON.stringify(nextProfile(p, e, result.score)));
      await tx.zAdd(boardKey(e), { member: id, score: result.score });
      for (const field of frequencies(result))
        await tx.hIncrBy(statsKey(e), field, 1);
      const replies = await tx.exec();
      committed = replies.length > 0;
      if (committed) return { official: true, result };
    } catch (error) {
      if (attempt === 3) throw error;
    } finally {
      if (!committed) await tx.discard().catch(() => undefined);
    }
  }
  throw new Error('Timing desk busy');
}

export async function leaderboard(
  e: number,
  id?: string
): Promise<Leaderboard> {
  const board = boardKey(e);
  const [top, total, ascending] = await Promise.all([
    redis.zRange(board, 0, 9, { by: 'rank', reverse: true }),
    redis.zCard(board),
    id ? redis.zRank(board, id) : undefined,
  ]);
  const slips = top.length
    ? await redis.mGet(top.map((row) => slipKey(e, row.member)))
    : [];
  const entries = slips.flatMap((s) => {
    const slip = decode<Slip>(s);
    if (!slip) return [];
    const { score, grade, reactionMs, accuracy } = slip.result;
    return [{ username: slip.username, score, grade, reactionMs, accuracy }];
  });
  const rank = ascending == null ? null : Math.max(1, total - ascending);
  return {
    entries,
    total,
    rank,
    percentile:
      rank === null ? null : Math.round((100 * (total - rank + 1)) / total),
  };
}
