import type {
  DailyState,
  FinishResponse,
  Leaderboard,
  StartResponse,
} from '../../shared/api';
import type { Submission } from '../../shared/wire';

async function request<T>(path: string, body?: unknown): Promise<T> {
  const response = await fetch(
    '/api/' + path,
    body === undefined
      ? {}
      : {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }
  );
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new Error(
      typeof data?.error === 'string'
        ? data.error
        : 'Timing desk unavailable. Try again.'
    );
  }
  return response.json();
}
export const getState = (edition?: number) =>
  request<DailyState>('state' + (edition ? '?edition=' + edition : ''));
export const startDaily = (edition: number) =>
  request<StartResponse>('start', { edition });
export const submitRun = (body: Submission) =>
  request<FinishResponse>('submit', body);
export const getBoard = (date: string) =>
  request<Leaderboard>('leaderboard?date=' + date);
export const stamp = (edition: number) =>
  request<{ posted: boolean }>('share-comment', { edition });
export const messageOf = (e: unknown) =>
  e instanceof Error ? e.message : 'Please try again.';
