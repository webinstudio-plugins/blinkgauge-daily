import type { Benchmark } from './benchmark.ts';
import type { Result } from './scoring.ts';

export type DailyState = {
  username: string | null;
  subreddit: string;
  today: number;
  date: string;
  edition: number;
  official: Result | null;
  streak: number;
  best: number | null;
  community: Benchmark;
};
export type StartResponse = { runId: string };
export type FinishResponse = { official: boolean; result: Result };
export type Leaderboard = {
  entries: {
    username: string;
    score: number;
    grade: string;
    reactionMs: number;
    accuracy: number;
  }[];
  rank: number | null;
  percentile: number | null;
  total: number;
};
