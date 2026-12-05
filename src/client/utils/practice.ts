import { useState } from 'react';

type History = Record<string, { count: number; best: number }>;
export function usePractice(namespace: string) {
  const key = 'blinkgauge:practice:v1:' + namespace;
  const [history, setHistory] = useState<History>(() => {
    try {
      return JSON.parse(localStorage.getItem(key) ?? '{}') ?? {};
    } catch {
      return {};
    }
  });
  function save(edition: number, stage: number | null, score: number) {
    const bucket = edition + '/' + (stage ?? 'full');
    const current = history[bucket];
    const next = {
      ...history,
      [bucket]: {
        count: (current?.count ?? 0) + 1,
        best: Math.max(current?.best ?? 0, score),
      },
    };
    setHistory(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      /* Keep session statistics in memory. */
    }
  }
  return { history, save };
}
