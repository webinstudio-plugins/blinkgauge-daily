import { dateLabel, editionLabel, shortNames } from '../shared/daily';
import type { DailyState } from '../shared/api';
import type { ReactNode } from 'react';

export function Header({ right }: { right?: ReactNode }) {
  return (
    <header className="mast">
      <div className="wordmark">
        <i className="pod" aria-hidden="true" />
        BlinkGauge<span>Daily</span>
      </div>
      {right ?? <span className="checker" aria-hidden="true" />}
    </header>
  );
}
export function Edition({ edition }: { edition: number }) {
  return (
    <div className="edition">
      Edition {editionLabel(edition)} <b>·</b> {dateLabel(edition)}
    </div>
  );
}
function Circuit() {
  const track =
    'M60 105 L112 53 Q117 48 125 48 H195 Q209 48 212 61 L218 84 Q220 93 230 93 H274 Q286 93 282 106 L270 137 Q267 145 258 145 H199 Q191 145 187 136 L175 114 Q171 106 161 108 L91 130 Q79 134 70 125 L60 116 Q55 111 60 105 Z';
  return (
    <svg
      className="circuit"
      viewBox="28 24 280 142"
      role="img"
      aria-label="Course map with four benchmark sectors"
    >
      <defs>
        <pattern id="grid" width="16" height="16" patternUnits="userSpaceOnUse">
          <path
            d="M16 0 H0 V16"
            fill="none"
            stroke="#c9c4b9"
            strokeWidth=".65"
          />
        </pattern>
      </defs>
      <rect x="28" y="24" width="280" height="142" fill="url(#grid)" />
      <path
        d={track}
        fill="none"
        stroke="#181a1b"
        strokeWidth="13"
        strokeLinejoin="round"
      />
      <path d={track} fill="none" stroke="#ede9df" strokeWidth="6" />
      <path
        d={track}
        fill="none"
        stroke="#e04819"
        strokeWidth="2"
        strokeDasharray="55 400 80 200"
      />
      {[
        [65, 92],
        [176, 43],
        [282, 85],
        [192, 151],
      ].map(([x, y], i) => (
        <g key={i}>
          <circle cx={x} cy={y} r="9" fill={i === 0 ? '#e04819' : '#181a1b'} />
          <text
            x={x}
            y={y! + 3.8}
            textAnchor="middle"
            fill="white"
            fontFamily="monospace"
            fontSize="11"
          >
            {i + 1}
          </text>
        </g>
      ))}
      <path d="M122 118l5 11m-1-12 5 11" stroke="#181a1b" strokeWidth="2" />
    </svg>
  );
}
export function Cover({
  state,
  edition,
  children,
}: {
  state: DailyState | null;
  edition: number;
  children: ReactNode;
}) {
  return (
    <section className="cover">
      <div className="cover-ed">
        <Edition edition={edition} />
        <span className="duration">60 SEC</span>
      </div>
      <div className="hero">
        <h1>
          Trackside
          <br />
          <em>Benchmark</em>
        </h1>
        <Circuit />
      </div>
      <div className="pills">
        {shortNames.map((n, i) => (
          <span key={n}>
            <small>0{i + 1}</small> {n}
          </span>
        ))}
      </div>
      <div className="stats">
        <div>
          <strong>{state?.community.runners ?? '—'}</strong>
          <label>Runners</label>
        </div>
        <div>
          <strong>{state?.community.median ?? '—'}</strong>
          <label>Median / 1000</label>
        </div>
        <div>
          <strong>
            {state?.streak ?? '—'}
            <small> d</small>
          </strong>
          <label>UTC streak</label>
        </div>
      </div>
      {children}
    </section>
  );
}
