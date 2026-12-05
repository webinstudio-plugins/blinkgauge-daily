import './index.css';
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { requestExpandedMode } from '@devvit/web/client';
import type { DailyState } from '../shared/api';
import { editionAt } from '../shared/daily';
import { Cover, Header } from './Brand';
import { getState } from './utils/api';

export function Splash() {
  const [state, setState] = useState<DailyState | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    const load = () => {
      void getState()
        .then((s) => {
          if (live) {
            setState(s);
            setError('');
          }
        })
        .catch(() => {
          if (live) setError('Timing desk offline');
        });
    };
    load();
    const timer = setInterval(load, 30000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, []);
  return (
    <main className="sheet">
      <Header />
      <Cover state={state} edition={state?.today ?? Math.max(1, editionAt())}>
        <button
          className="launch"
          onClick={(e) => {
            try {
              requestExpandedMode(e.nativeEvent, 'game');
            } catch {
              setError('Could not open the game. Tap again.');
            }
          }}
        >
          {state?.official ? 'View daily telemetry' : 'Start daily run'}{' '}
          <span>↗</span>
        </button>
        <footer className="origin">
          <span>
            Ported from <b>blinkgauge.com</b>
          </span>
          <span>
            {error || (state?.official ? 'Daily recorded' : 'UTC daily')}
          </span>
        </footer>
      </Cover>
    </main>
  );
}
createRoot(document.getElementById('root')!).render(<Splash />);
