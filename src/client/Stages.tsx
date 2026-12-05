import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { onTarget, padBeat, targetRadius, type Course } from '../shared/daily';
import type { Hit, Telemetry } from '../shared/scoring';
import { tone } from './utils/sound';

type StageProps = { course: Course; done: (patch: Partial<Telemetry>) => void };
function Caption({
  text,
  round,
  total,
}: {
  text: string;
  round: number;
  total: number;
}) {
  return (
    <div className="caption">
      <b>{text}</b>
      <span>
        {String(round).padStart(2, '0')} / {String(total).padStart(2, '0')}
      </span>
    </div>
  );
}

export function Reaction({ course, done }: StageProps) {
  const [splits, setSplits] = useState<number[]>([]);
  const [falseStarts, setFalseStarts] = useState(0);
  const [cycle, setCycle] = useState(0);
  const [phase, setPhase] = useState<'hold' | 'go'>('hold');
  const [note, setNote] = useState('Tap as soon as the lamps turn green.');
  const signal = useRef<number | null>(null);
  const locked = useRef(false);
  useEffect(() => {
    let timer = 0,
      frame = 0;
    function arm() {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      signal.current = null;
      locked.current = false;
      setPhase('hold');
      if (document.hidden) return;
      tone(220);
      timer = window.setTimeout(() => {
        frame = requestAnimationFrame(() => {
          flushSync(() => setPhase('go'));
          signal.current = performance.now();
          tone(880, 0.13);
          timer = window.setTimeout(() => {
            setNote('Signal expired. Retrying this split.');
            arm();
          }, 2000);
        });
      }, course.holds[splits.length]);
    }
    arm();
    document.addEventListener('visibilitychange', arm);
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      document.removeEventListener('visibilitychange', arm);
    };
  }, [course, cycle, splits.length]);
  function press() {
    if (locked.current || document.hidden) return;
    locked.current = true;
    const elapsed =
      signal.current === null
        ? 0
        : Math.round(performance.now() - signal.current);
    setPhase('hold');
    signal.current = null;
    if (elapsed < 100 || elapsed > 2000) {
      if (elapsed < 100) {
        setFalseStarts((n) => Math.min(n + 1, 1000));
        setNote('False start · −10 pts. Retrying this split.');
        tone(110, 0.15);
      } else setNote('Signal expired. Retrying this split.');
      setCycle((c) => c + 1);
      return;
    }
    const next = [...splits, elapsed];
    if (next.length === 3) done({ reaction: next, falseStarts });
    else {
      setNote('Split ' + (splits.length + 1) + ' · ' + elapsed + ' ms');
      setSplits(next);
    }
  }
  return (
    <>
      <Caption text="Tap on green" round={splits.length + 1} total={3} />
      <button
        className={'gantry ' + phase}
        autoFocus
        onPointerDown={(e) => {
          if (e.button === 0) press();
        }}
        onClick={(e) => {
          if (e.detail === 0) press();
        }}
      >
        <div className="lamps" aria-hidden="true">
          {[0, 1, 2, 3, 4].map((i) => (
            <i key={i} />
          ))}
        </div>
        <strong>{phase === 'go' ? 'TAP!' : 'HOLD'}</strong>
      </button>
      <p className="stage-note" role="status">
        {note}
      </p>
    </>
  );
}

export function Chroma({ course, done }: StageProps) {
  const [picks, setPicks] = useState<number[]>([]);
  const grid = course.grids[picks.length]!;
  function pick(i: number) {
    tone(i === grid.index ? 740 : 250, 0.09);
    const next = [...picks, i];
    if (next.length === 4) done({ picks: next });
    else setPicks(next);
  }
  return (
    <>
      <Caption text="Find the odd tile" round={picks.length + 1} total={4} />
      <div className="arena">
        <div
          className="tiles"
          style={{ gridTemplateColumns: 'repeat(' + grid.size + ',1fr)' }}
          key={grid.size}
        >
          {Array.from({ length: grid.size ** 2 }, (_, i) => (
            <button
              key={i}
              aria-label={'Tile ' + (i + 1)}
              style={{
                background:
                  'rgb(' +
                  (i === grid.index ? grid.odd : grid.base).join(' ') +
                  ')',
              }}
              onClick={() => pick(i)}
            />
          ))}
        </div>
      </div>
      <p className="stage-note">
        {grid.size} × {grid.size} grid · One pick per board
      </p>
    </>
  );
}

function PadRound({
  sequence,
  complete,
}: {
  sequence: number[];
  complete: (row: number[]) => void;
}) {
  const [lit, setLit] = useState(-1);
  const [ready, setReady] = useState(false);
  const [entry, setEntry] = useState<number[]>([]);
  useEffect(() => {
    const timers: number[] = [];
    function replay() {
      timers.splice(0).forEach(clearTimeout);
      setReady(false);
      setLit(-1);
      setEntry([]);
      if (document.hidden) return;
      sequence.forEach((pad, i) => {
        timers.push(
          window.setTimeout(
            () => {
              setLit(pad);
              tone(300 * 2 ** (pad / 12), 0.22);
            },
            450 + i * padBeat
          )
        );
        timers.push(
          window.setTimeout(() => setLit(-1), 450 + i * padBeat + 330)
        );
      });
      timers.push(
        window.setTimeout(() => setReady(true), 450 + sequence.length * padBeat)
      );
    }
    replay();
    document.addEventListener('visibilitychange', replay);
    return () => {
      timers.forEach(clearTimeout);
      document.removeEventListener('visibilitychange', replay);
    };
  }, [sequence]);
  function tap(pad: number) {
    if (!ready) return;
    tone(300 * 2 ** (pad / 12), 0.11);
    const next = [...entry, pad];
    if (next.length === sequence.length) complete(next);
    else setEntry(next);
  }
  return (
    <>
      <div className="arena">
        <div className="pads">
          {Array.from({ length: 9 }, (_, i) => (
            <button
              key={i}
              className={lit === i ? 'lit' : ''}
              disabled={!ready}
              onClick={() => tap(i)}
              aria-label={'Pad ' + (i + 1)}
            >
              {i + 1}
            </button>
          ))}
        </div>
      </div>
      <p className="stage-note" role="status">
        {ready
          ? 'Your turn · ' + entry.length + ' / ' + sequence.length + ' pads'
          : 'Watch the ' + sequence.length + ' flashes'}
      </p>
    </>
  );
}
export function Sequence({ course, done }: StageProps) {
  const [rows, setRows] = useState<number[][]>([]);
  const seq = course.sequences[rows.length]!;
  return (
    <>
      <Caption text="Replay the pad order" round={rows.length + 1} total={3} />
      <PadRound
        key={rows.length}
        sequence={seq}
        complete={(row) => {
          const next = [...rows, row];
          if (next.length === 3) done({ pads: next });
          else setRows(next);
        }}
      />
    </>
  );
}

export function Apex({ course, done }: StageProps) {
  const [hits, setHits] = useState<Hit[]>([]);
  const [misses, setMisses] = useState(0);
  const [note, setNote] = useState('Tap the centre of each target.');
  const start = useRef<number | null>(null);
  const target = course.targets[hits.length]!;
  useLayoutEffect(() => {
    const reset = () => {
      start.current = document.hidden ? null : performance.now();
    };
    reset();
    document.addEventListener('visibilitychange', reset);
    return () => document.removeEventListener('visibilitychange', reset);
  }, [hits.length]);
  return (
    <>
      <Caption text="Hit each apex" round={hits.length + 1} total={8} />
      <div className="arena">
        <div
          className="trackbox"
          role="application"
          aria-label="Apex sprint precision target field"
          onPointerDown={(e) => {
            if (e.button !== 0 || start.current === null) return;
            const rect = e.currentTarget.getBoundingClientRect();
            const p = {
              x: (e.clientX - rect.left) / rect.width,
              y: (e.clientY - rect.top) / rect.height,
            };
            if (!onTarget(p, target)) {
              setMisses((m) => Math.min(1000, m + 1));
              setNote('Off target · tap the ring');
              tone(150);
              return;
            }
            const ms = Math.round(performance.now() - start.current);
            if (ms < 80) {
              setNote('Anticipated hit · tap again');
              return;
            }
            if (ms > 60000) {
              start.current = performance.now();
              setNote('Timing resumed · tap again');
              return;
            }
            const next = [...hits, { ...p, ms }];
            start.current = null;
            tone(980, 0.035);
            if (next.length === 8) done({ hits: next, misses });
            else {
              setNote(ms + ' ms · last hit');
              setHits(next);
            }
          }}
        >
          <span
            className="target"
            style={{
              left: target.x * 100 + '%',
              top: target.y * 100 + '%',
              width: targetRadius * 200 + '%',
            }}
          >
            {hits.length + 1}
          </span>
        </div>
      </div>
      <p className="stage-note">
        {note} <b>{misses} misses</b>
      </p>
    </>
  );
}
