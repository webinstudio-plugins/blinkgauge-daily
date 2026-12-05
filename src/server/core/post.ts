import { reddit } from '@devvit/web/server';

export const createPost = async () => {
  return await reddit.submitCustomPost({
    title: 'BlinkGauge Daily — 60s Trackside Benchmark (Ported from blinkgauge.com)',
  });
};
