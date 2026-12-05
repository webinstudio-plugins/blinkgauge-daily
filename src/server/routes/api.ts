import { randomUUID } from 'node:crypto';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { context, redis, reddit } from '@devvit/web/server';
import { dateOf, editionAt } from '../../shared/daily';
import { formatScorecard, scoreRun } from '../../shared/scoring';
import {
  editionNumber,
  editionRequest,
  validateSubmission,
} from '../../shared/wire';
import type {
  DailyState,
  FinishResponse,
  StartResponse,
} from '../../shared/api';
import {
  leaderboard,
  officialSlip,
  recordOfficial,
  stampKey,
  stateFor,
  ticketKey,
} from '../core/timing';

export const api = new Hono();
api.use('*', bodyLimit({ maxSize: 8192 }));
api.use('*', async (c, next) => {
  c.header('Cache-Control', 'no-store');
  await next();
});
const available = (e: number, today: number) => e <= 30 || e <= today;
api.get('/state', async (c) => {
  const today = editionAt(),
    query = c.req.query('edition');
  const e = query === undefined ? today : Number(query);
  if (!editionNumber.safeParse(e).success || !available(e, today))
    return c.json({ error: 'Unknown edition' }, 400);
  const [metrics, username] = await Promise.all([
    stateFor(e, today, context.userId),
    reddit.getCurrentUsername(),
  ]);
  return c.json<DailyState>({
    today,
    date: dateOf(today),
    edition: e,
    username: username ?? null,
    subreddit: context.subredditName,
    ...metrics,
  });
});

api.post('/start', async (c) => {
  const input = editionRequest.safeParse(await c.req.json().catch(() => null));
  if (!input.success || input.data.edition !== editionAt())
    return c.json(
      { error: 'A new UTC edition is on the grid. Reload to start.' },
      409
    );
  if (!context.userId)
    return c.json({ error: 'Sign in to enter the daily standings.' }, 401);
  const runId = randomUUID(),
    now = Date.now();
  await redis.set(
    ticketKey(input.data.edition, context.userId, runId),
    String(now),
    { expiration: new Date(now + 86400000) }
  );
  return c.json<StartResponse>({ runId });
});

api.post('/submit', async (c) => {
  const parsed = validateSubmission(await c.req.json().catch(() => null));
  if (!parsed) return c.json({ error: 'Invalid stage telemetry' }, 400);
  const { data, course, minimumMs } = parsed;
  const result = scoreRun(course, data.telemetry),
    today = editionAt();
  if (!available(data.edition, today))
    return c.json({ error: 'Unknown edition' }, 400);
  if (data.mode === 'practice')
    return c.json<FinishResponse>({ official: false, result });
  const id = context.userId;
  if (!id) return c.json({ error: 'Sign in for an official run' }, 401);
  const previous = await officialSlip(data.edition, id);
  if (previous?.runId === data.runId)
    return c.json<FinishResponse>({ official: true, result: previous.result });
  const started = await redis.get(ticketKey(data.edition, id, data.runId));
  if (!started || Date.now() - Number(started) < minimumMs - 16)
    return c.json(
      { error: 'Daily start or elapsed time could not be verified' },
      400
    );
  if (previous || data.edition !== today)
    return c.json<FinishResponse>({ official: false, result });
  const name = await reddit.getCurrentUsername();
  if (!name) return c.json({ error: 'Reddit username unavailable' }, 401);
  return c.json(await recordOfficial(id, name, data.runId, result));
});

api.get('/leaderboard', async (c) => {
  const today = editionAt(),
    date = c.req.query('date') ?? dateOf(today);
  const e = editionAt(Date.parse(date + 'T00:00:00Z'));
  if (
    !editionNumber.safeParse(e).success ||
    !available(e, today) ||
    dateOf(e) !== date
  )
    return c.json({ error: 'Unknown UTC date' }, 400);
  return c.json(await leaderboard(e, context.userId));
});

api.post('/share-comment', async (c) => {
  const input = editionRequest.safeParse(await c.req.json().catch(() => null));
  if (!input.success) return c.json({ error: 'Unknown edition' }, 400);
  const { userId, postId } = context;
  if (!userId || !postId)
    return c.json({ error: 'Open the Reddit post to stamp your run' }, 401);
  const slip = await officialSlip(input.data.edition, userId);
  if (!slip) return c.json({ error: 'Finish an official daily first' }, 409);
  const key = stampKey(input.data.edition, postId);
  if (!(await redis.hSetNX(key, userId, 'pending'))) {
    const status = await redis.hGet(key, userId);
    return status === 'posted'
      ? c.json({ posted: true })
      : c.json(
          { error: 'Stamp already attempted. Copy your card instead.' },
          409
        );
  }
  try {
    await reddit.submitComment({
      id: postId,
      text: formatScorecard(slip.result),
      runAs: 'USER',
    });
    await redis.hSet(key, { [userId]: 'posted' });
    return c.json({ posted: true });
  } catch {
    // An ambiguous Reddit response may already have created the comment. Keep the claim.
    return c.json(
      { error: 'Reddit could not confirm the stamp. Copy your card instead.' },
      502
    );
  }
});
