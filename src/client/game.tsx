import './index.css';
import './game.css';
import { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { DailyState, FinishResponse } from '../shared/api';
import { daily, editionLabel, shortNames, stageNames } from '../shared/daily';
import { emptyTelemetry, scoreRun, type Telemetry } from '../shared/scoring';
import type { Submission } from '../shared/wire';
import { Header, Cover, Edition } from './Brand';
import { Reaction, Chroma, Sequence, Apex } from './Stages';
import { Finish, Standings } from './TimingDesk';
import { getState, messageOf, startDaily, submitRun } from './utils/api';
import { finishChime, muteSound, unlockSound } from './utils/sound';
import { usePractice } from './utils/practice';

const stages = [Reaction, Chroma, Sequence, Apex];
type Page = 'home' | 'garage' | 'race' | 'finish' | 'board' | 'saving';
function Game({ initial }: { initial: DailyState }) {
  const [desk, setDesk] = useState(initial);
  const [page, open] = useState<Page>(initial.official ? 'finish' : 'home');
  const [previous, setPrevious] = useState<Page>('home');
  const [edition, setEdition] = useState(initial.today);
  const [selected, setSelected] = useState(Math.min(30, initial.today));
  const [warmup, setWarmup] = useState<number | null>(null),
    [choice, setChoice] = useState<number | null>(null);
  const [stage, setStage] = useState(0),
    [run, setRun] = useState<Submission | null>(null);
  const [finish, setFinish] = useState<FinishResponse | null>(
    initial.official ? { result: initial.official, official: true } : null
  );
  const [official, setOfficial] = useState(initial.official);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [muted, setMuted] = useState(false);
  const practice = usePractice(
    initial.subreddit + '/' + (initial.username ?? 'guest')
  );
  const course = useMemo(() => daily(edition), [edition]);
  function go(p: Page) {
    setError('');
    open(p);
  }
  function board() {
    setPrevious(page);
    go('board');
  }
  async function begin(e: number, only: number | null, isDaily: boolean) {
    unlockSound();
    setBusy(true);
    setError('');
    try {
      const current = isDaily ? await getState() : desk;
      if (isDaily) {
        setDesk(current);
        setOfficial(current.official);
        e = current.today;
        if (current.official) {
          setEdition(e);
          setWarmup(null);
          setFinish({ official: true, result: current.official });
          go('finish');
          return;
        }
      }
      const ranked = isDaily && !!current.username;
      const runId = ranked ? (await startDaily(e)).runId : crypto.randomUUID();
      setEdition(e);
      setWarmup(only);
      setStage(only ?? 0);
      setRun({
        edition: e,
        mode: ranked ? 'daily' : 'practice',
        runId,
        telemetry: emptyTelemetry(),
      });
      go('race');
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  }
  function display(outcome: FinishResponse, only: number | null) {
    if (outcome.official) setOfficial(outcome.result);
    else
      practice.save(
        outcome.result.edition,
        only,
        only === null ? outcome.result.score : outcome.result.stages[only]!
      );
    setFinish(outcome);
    finishChime();
    go('finish');
  }
  async function submit(payload: Submission) {
    setBusy(true);
    go('saving');
    try {
      display(await submitRun(payload), null);
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  }
  function complete(patch: Partial<Telemetry>) {
    if (!run) return;
    const payload = { ...run, telemetry: { ...run.telemetry, ...patch } };
    setRun(payload);
    if (warmup !== null)
      display(
        { official: false, result: scoreRun(course, payload.telemetry) },
        warmup
      );
    else if (stage === 3) void submit(payload);
    else setStage((n) => n + 1);
  }
  async function home() {
    setBusy(true);
    try {
      const current = await getState();
      setDesk(current);
      setOfficial(current.official);
      setEdition(current.today);
      setWarmup(null);
      go('home');
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  }
  const Stage = stages[stage]!;
  const record = practice.history[selected + '/' + (choice ?? 'full')];
  return (
    <main className="sheet">
      <Header
        right={
          <button
            className="audio"
            aria-pressed={!muted}
            onClick={() => {
              unlockSound();
              muteSound(!muted);
              setMuted(!muted);
            }}
          >
            Sound {muted ? 'off' : 'on'}
          </button>
        }
      />
      {page === 'home' && (
        <Cover state={desk} edition={desk.today}>
          <button
            className="launch"
            disabled={busy}
            onClick={() => void begin(desk.today, null, true)}
          >
            {busy
              ? 'Opening grid…'
              : official
                ? 'View daily telemetry'
                : desk.username
                  ? 'Arm starting gantry'
                  : 'Start practice run'}{' '}
            <span>→</span>
          </button>
          <div className="links">
            <button onClick={() => go('garage')}>Practice Past Editions</button>
            <button onClick={board}>Leaderboard</button>
            <span>
              PB{' '}
              {official
                ? Math.max(official.score, desk.best ?? 0)
                : (desk.best ?? '—')}
            </span>
          </div>
        </Cover>
      )}
      {page === 'garage' && (
        <section className="desk garage">
          <div className="eyebrow">Practice garage</div>
          <h1>Choose your run</h1>
          <label className="selector">
            Edition
            <select
              value={selected}
              onChange={(e) => setSelected(Number(e.target.value))}
            >
              {Array.from({ length: 30 }, (_, i) => i + 1)
                .concat(desk.today > 30 ? [desk.today] : [])
                .map((e) => (
                  <option key={e} value={e}>
                    Edition {editionLabel(e)}
                    {e === desk.today ? ' · Today' : ''}
                  </option>
                ))}
            </select>
          </label>
          <fieldset>
            <legend>Distance</legend>
            {[null, 0, 1, 2, 3].map((i) => (
              <button
                key={i ?? 'all'}
                aria-pressed={choice === i}
                onClick={() => setChoice(i)}
              >
                {i === null ? 'Full benchmark' : stageNames[i]}
              </button>
            ))}
          </fieldset>
          <p className="race-foot">
            {record?.count ?? 0} practice runs · Best {record?.best ?? '—'} /{' '}
            {choice === null ? 1000 : 250}
          </p>
          <button
            className="launch"
            disabled={busy}
            onClick={() => void begin(selected, choice, false)}
          >
            Start practice <span>→</span>
          </button>
          <button
            className="secondary"
            disabled={busy}
            onClick={() => void home()}
          >
            ← Daily grid
          </button>
        </section>
      )}
      {page === 'race' && (
        <section className="race">
          <div className="stage-top">
            <Edition edition={edition} />
            <span>
              {run?.mode === 'daily' ? 'Daily' : 'Practice'} · {stage + 1}/4
            </span>
          </div>
          <nav className="rail" aria-label="Stage progress">
            {shortNames.map((s, i) => (
              <span
                key={s}
                className={i === stage ? 'active' : ''}
                aria-current={i === stage ? 'step' : undefined}
              >
                {s}
              </span>
            ))}
          </nav>
          <h1>{stageNames[stage]}</h1>
          <Stage key={stage} course={course} done={complete} />
        </section>
      )}
      {page === 'saving' && (
        <section className="desk">
          <div className="eyebrow">Timing desk</div>
          <h1>{busy ? 'Checking splits…' : 'Run held'}</h1>
          {!busy && run && (
            <button className="primary" onClick={() => void submit(run)}>
              Retry submission
            </button>
          )}
        </section>
      )}
      {page === 'finish' && finish && (
        <Finish
          result={finish.result}
          official={finish.official}
          warmup={warmup}
          initial={desk}
          garage={() => go('garage')}
          board={board}
        />
      )}
      {page === 'board' && (
        <Standings edition={edition} back={() => go(previous)} />
      )}
      {error && (
        <p className="notice" role="alert">
          {error}
        </p>
      )}
    </main>
  );
}
export function App() {
  const [state, setState] = useState<DailyState | null>(null),
    [error, setError] = useState(''),
    [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    void getState()
      .then((s) => {
        if (live) setState(s);
      })
      .catch((e) => {
        if (live) setError(messageOf(e));
      });
    return () => {
      live = false;
    };
  }, [attempt]);
  return state ? (
    <Game initial={state} />
  ) : (
    <main className="sheet">
      <Header />
      <section className="desk">
        <h1>Timing desk</h1>
        <p role="status">{error || 'Opening today’s grid…'}</p>
        {error && (
          <button
            onClick={() => {
              setError('');
              setAttempt((n) => n + 1);
            }}
          >
            Retry
          </button>
        )}
      </section>
    </main>
  );
}
createRoot(document.getElementById('root')!).render(<App />);
