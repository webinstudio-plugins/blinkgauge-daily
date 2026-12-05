import { useEffect, useState } from 'react';
import { canRunAsUser, showToast } from '@devvit/web/client';
import type { DailyState, Leaderboard } from '../shared/api';
import { dateOf, editionLabel, shortNames, stageNames } from '../shared/daily';
import { bracketOf, formatScorecard, type Result } from '../shared/scoring';
import { getBoard, getState, stamp } from './utils/api';

export function Standings({
  edition,
  back,
}: {
  edition: number;
  back: () => void;
}) {
  const [board, setBoard] = useState<Leaderboard | null>(null);
  const [error, setError] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let live = true;
    void getBoard(dateOf(edition))
      .then((b) => {
        if (live) {
          setBoard(b);
          setError(false);
        }
      })
      .catch(() => {
        if (live) setError(true);
      });
    return () => {
      live = false;
    };
  }, [edition, attempt]);
  return (
    <section className="desk">
      <div className="eyebrow">
        Edition {editionLabel(edition)} · Official timing
      </div>
      <h1>Leaderboard</h1>
      <div className="tablewrap">
        <table>
          <thead>
            <tr>
              {['Pos', 'Driver', 'Pts', 'Grade', 'Gantry', 'Hit %'].map((s) => (
                <th key={s}>{s}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {board?.entries.map((r, i) => (
              <tr key={r.username}>
                <td>{i + 1}</td>
                <td title={'u/' + r.username}>u/{r.username}</td>
                <td>
                  <b>{r.score}</b>
                </td>
                <td>{r.grade}</td>
                <td>{r.reactionMs} ms</td>
                <td>{r.accuracy}%</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!board && !error && <p>Reading the timing board…</p>}
        {error && (
          <button onClick={() => retry((n) => n + 1)}>Retry standings</button>
        )}
        {board?.total === 0 && (
          <p>Grid open. The first finisher sets the benchmark.</p>
        )}
      </div>
      {board && (
        <div className="race-foot">
          {board.rank
            ? 'Your rank #' +
              board.rank +
              ' / ' +
              board.total +
              ' · Percentile ' +
              board.percentile
            : board.total + ' official runners'}
        </div>
      )}
      <button className="secondary" onClick={back}>
        ← Back
      </button>
    </section>
  );
}

type CardProps = {
  result: Result;
  official: boolean;
  warmup: number | null;
  initial: DailyState;
  garage: () => void;
  board: () => void;
};
export function Finish({
  result: r,
  official,
  warmup,
  initial,
  garage,
  board,
}: CardProps) {
  const [community, setCommunity] = useState(
    initial.edition === r.edition ? initial.community : null
  );
  const [message, setMessage] = useState('');
  const [manual, setManual] = useState(false),
    [posting, setPosting] = useState(false),
    [posted, setPosted] = useState(false);
  useEffect(() => {
    let live = true;
    void getState(r.edition)
      .then((s) => {
        if (live) setCommunity(s.community);
      })
      .catch(() => {
        if (live) setMessage('Community timing unavailable.');
      });
    return () => {
      live = false;
    };
  }, [r.edition]);
  const full = warmup === null;
  const card = full
    ? formatScorecard(r, !official)
    : 'BlinkGauge · Practice ' +
      editionLabel(r.edition) +
      ' · ' +
      stageNames[warmup] +
      ' · ' +
      r.stages[warmup] +
      '/250';
  async function copy(afterStamp = false) {
    try {
      await navigator.clipboard.writeText(card);
      setManual(false);
      const note = afterStamp
        ? 'Stamp unavailable · telemetry copied'
        : 'Telemetry copied';
      setMessage(note);
      showToast(note);
    } catch {
      setManual(true);
      setMessage('Select and copy your telemetry.');
    }
  }
  async function post(event: Event) {
    setPosting(true);
    try {
      if (!(await canRunAsUser(event))) {
        await copy(true);
        return;
      }
      await stamp(r.edition);
      setManual(false);
      setPosted(true);
      setMessage('Stamped to this post.');
    } catch {
      await copy(true);
    } finally {
      setPosting(false);
    }
  }
  const hist = community?.histogram ?? [0, 0, 0, 0, 0];
  const metrics = [
    r.reactionMs + ' ms',
    r.correctColors + '/4',
    r.correctPads + '/15',
    r.meanHitMs + ' ms',
  ];
  return (
    <section className="finish">
      <div className="eyebrow">
        {official ? 'Official daily' : 'Practice'} · Edition{' '}
        {editionLabel(r.edition)}
      </div>
      <div className="finish-title">
        <div>
          <h1>{full ? 'Finish telemetry' : stageNames[warmup]}</h1>
          <strong>{full ? r.score : r.stages[warmup]}</strong>
          <span> / {full ? '1000' : '250'}</span>
        </div>
        {full && (
          <b className="grade" aria-label={'Grade ' + r.grade}>
            {r.grade}
          </b>
        )}
      </div>
      <div className="split-head">
        <span>Stage splits</span>
        <span>
          <i /> Subreddit median · pts
        </span>
      </div>
      <div className="splits">
        {shortNames.map((s, i) => {
          if (!full && i !== warmup) return null;
          const m = community?.stages[i],
            pts = r.stages[i]!;
          return (
            <div className="split" key={s}>
              <b>{s}</b>
              <span>{metrics[i]}</span>
              <div className="tape">
                <i style={{ width: pts / 2.5 + '%' }} />
                {m != null && <b style={{ left: m / 2.5 + '%' }} />}
              </div>
              <span>
                {pts} / {m ?? '—'}
              </span>
            </div>
          );
        })}
      </div>
      {(full || warmup === 0 || warmup === 3) && (
        <p className="penalties">
          {(full || warmup === 0) &&
            `${r.falseStarts} false start${r.falseStarts === 1 ? '' : 's'}`}
          {full && ' · '}
          {(full || warmup === 3) &&
            `${r.misses} apex miss${r.misses === 1 ? '' : 'es'} · ${r.accuracy}% hits`}
        </p>
      )}
      {full && !manual && (
        <div className="distribution">
          <div className="split-head">
            <span>Score distribution</span>
            <span>{community?.runners ?? '—'} runners</span>
          </div>
          <div className="bins">
            {hist.map((n, i) => (
              <div
                key={i}
                className={bracketOf(r.score) === i ? 'here' : ''}
                title={n + ' runners'}
              >
                <div className="barbox">
                  <i
                    style={{
                      height: Math.max(1, (18 * n) / Math.max(1, ...hist)),
                    }}
                  />
                  <b>{n}</b>
                </div>
                <small>
                  {i * 200}–{i === 4 ? 1000 : i * 200 + 199}
                </small>
              </div>
            ))}
          </div>
        </div>
      )}
      <div className="card-actions">
        {official && (
          <button
            className="primary"
            disabled={posting || posted}
            onClick={(e) => void post(e.nativeEvent)}
          >
            {posted ? 'Stamped ✓' : posting ? 'Stamping…' : 'Stamp to Comments'}
          </button>
        )}
        <button onClick={() => void copy()}>Copy Telemetry</button>
        <button onClick={board}>Leaderboard</button>
        <button onClick={garage}>Practice Past Editions</button>
      </div>
      {message && (
        <div role="status" className="notice">
          {message}
        </div>
      )}
      {manual && (
        <textarea
          aria-label="Telemetry to copy"
          readOnly
          value={card}
          onFocus={(e) => e.target.select()}
        />
      )}
    </section>
  );
}
