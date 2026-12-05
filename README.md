# BlinkGauge Daily

A four-stage, roughly one-minute benchmark played inside a Reddit post. Every driver gets the same gantry delays, colour boards, pad sequences and apex targets for a UTC edition. Edition **#001** opened on **5 December 2026 UTC**. A post stays playable as the date rolls over.

This is the Reddit port of Webin Studio’s browser test suite. The source games are the reaction time test, colour perception test, sequence memory test and aim trainer. The original five-lamp gantry, two-lamp wordmark, condensed Saira display type, Archivo labels and graduated result tape carry through to the feed cover and timing desk. The daily format adds a shared course, a 1,000-point score, subreddit comparisons and comment cards. [Play the original BlinkGauge](https://blinkgauge.com/)

## Judge walkthrough

1. On installation, the app creates **BlinkGauge Daily — 60s Trackside Benchmark (Ported from blinkgauge.com)**. A moderator can create another post with **Post BlinkGauge Daily** in the subreddit menu. Posts in one installation share standings.
2. The feed cover shows the UTC edition, runner count, median and your streak. **Start Daily Run** opens the expanded game. Select **Arm starting gantry** to open your official start ticket and enable the synthesizer. **Sound on/off** is available throughout.
3. Tap green three times. An early press retries that split and costs 10 reaction points. Pick the odd tile on four boards, repeat the three pad sequences, then hit eight numbered rings. Aim uses a square trackbox with proportional target sizes on phones and desktops.
4. The finish card shows your grade and four splits. The green tapes show your points and the black ticks show subreddit medians. The five histogram bars count actual official finishers. Orange marks your bracket. A new installation shows an empty distribution until its first finish.
5. Open **Leaderboard** for the top ten, your position and percentile. **Stamp to Comments** uses your Reddit account and the current post. **Copy Telemetry** produces the same aggregate-only card. If Reddit cannot confirm a stamp, the game tries the clipboard and offers selectable text when clipboard access is unavailable.
6. Open **Practice Past Editions**. Choose any edition from **#001–#030** and either the full benchmark or one stage. Replay the same board to compare practice scores. The garage keeps a count and best for each edition and distance on this device. Signed-out players can practice. Returning signed-in finishers open directly on their official card.

The app exposes the first thirty editions for practice from launch. The official calendar continues past #030. Finishing a ticket across UTC midnight counts as practice. The start of a run and the submission date both come from the server clock.

## What came across from the original

| Stage | Original mechanic | Daily scoring |
| --- | --- | --- |
| Gantry Reaction | Five lamps, signal-frame timing and the median of accepted splits | Three holds of 1,100–2,600 ms. The reaction tape spans 150–400 ms. An early press or a split under 100 ms retries with a 10-point penalty. A 2,000 ms timeout retries without a penalty. |
| OKLab Chroma | Gamut-checked, quantized OKLab tile pairs from the original colour generator | One pick on each of four grids, from 3×3 through 6×6. Points equal `round(250 × correct / 4)`. |
| Pit Sequence | Watch illuminated pads, then reproduce their order | Three 3×3 patterns of 4, 5 and 6 pads. Each matching position earns credit. Points equal `round(250 × correct positions / 15)`. |
| Apex Sprint | Mean hit latency and the ratio of hits to total presses | Eight targets on a shared 350–750 ms tape, using the original pointer bands for all devices. Speed points are multiplied by `8 / (8 + misses)` before rounding. |

The timing curves interpolate linearly along the original band tape. For reaction, the unpenalized value is `250 × (400 − medianMs) / 250`, clamped to 0–250 and rounded. Each false start subtracts ten points down to a floor of zero. For aim, the speed value is `250 × (750 − meanMs) / 400`, clamped to 0–250 before the accuracy adjustment. Four integer stage scores sum to the composite. Grades start at **900** for S+, **800** for S, **650** for A and **450** for B. Lower scores earn C.

### Colour and geometry

The shared colour module ports Björn Ottosson’s OKLab matrices, the piecewise sRGB transfer functions and BlinkGauge’s original gamut rejection. It samples a base with lightness in 0.45–0.75 and chroma 0.1, then samples a direction in three-dimensional OKLab space. The target distance is `max(0.16 × 0.85^(level − 1), 0.01)`. The four daily boards use original levels 1, 4, 7 and 10. The generator converts both colours to 8-bit sRGB and measures their actual Euclidean OKLab distance after quantization. It rejects identical or insufficiently separated tiles.

A seeded integer PRNG generates each course in a fixed order. All positions in the apex field are fractions of its width and height. Each target has a radius of 7.8% of the field width. Target centres stay at least 10% from the edges and successive centres are separated by at least 28% of the width. Browser hit testing and server validation use the same circular distance function.

## Architecture

| Location | Responsibility |
| --- | --- |
| `src/shared/daily.ts`, `oklab.ts` | UTC edition arithmetic, course generation, colour conversion and target geometry |
| `src/shared/scoring.ts`, `benchmark.ts`, `wire.ts` | Stage scoring, share text, weighted medians, streaks and strict request validation |
| `src/server/routes/api.ts`, `core/timing.ts` | Typed Hono endpoints, authenticated Reddit context, installation-scoped Redis and official run commits |
| `src/server/routes/menu.ts`, `routes/triggers.ts`, `core/post.ts` | Moderator and installation post creation |
| `src/client/splash.tsx`, `Brand.tsx` | Inline cover and trusted-click transition to the game entrypoint |
| `src/client/game.tsx`, `Stages.tsx`, `TimingDesk.tsx` | React stage flow, results, leaderboard and practice garage |
| `src/client/utils/sound.ts` | Gesture-activated Web Audio gantry, lock, pad, apex and finish tones |

The manifest pins the app’s Reddit capabilities to installation Redis and user-scoped Reddit access with `SUBMIT_COMMENT`. The default entrypoint is the regular-height inline `splash.html`. Expanded play loads `game.html`. Audio, gameplay components and result screens are imported by the expanded entrypoint. Both pages use bundled fonts. Their SIL Open Font Licenses are under `public/font-licenses/`.

### HTTP contract

| Request | Response or effect |
| --- | --- |
| `GET /api/state?edition=N` | Current UTC edition and date, selected edition, username, official result for that edition, current streak, personal best, runner count, composite and stage medians, and five histogram bins. Defaults to today. |
| `POST /api/start` | Accepts `{edition}` for today and issues a user-bound start ticket with a one-day TTL. |
| `POST /api/submit` | Accepts `{edition, mode, runId, telemetry}` and returns `{official, result}`. Only a signed-in driver with a valid daily ticket can record an official score. |
| `GET /api/leaderboard?date=YYYY-MM-DD` | Top ten, runner count, caller rank and percentile. Defaults to today. Equal scores follow Redis reverse member ordering. Percentile is `round(100 × (total − rank + 1) / total)`. |
| `POST /api/share-comment` | Accepts only the edition, loads the caller’s stored official result and stamps it on the post identified by Devvit context. |

The server derives scores, grade, accuracy and share text. Strict schemas reject unknown fields, client-supplied scores, invalid grid choices, malformed pad lengths, impossible hit positions and non-finite or out-of-range timings. Reaction splits must be 100–2,000 ms and apex splits 80–60,000 ms. The server checks elapsed ticket time against the seeded holds, sequence playback and reported splits. These checks establish plausibility. Browser-reported observations and a public deterministic course cannot prove human input.

### Redis schema and consistency

All keys use the default installation-scoped Devvit Redis client. In the table, `day` means `bg:v1:YYYY-MM-DD`.

| Key | Data |
| --- | --- |
| `day:start:<userId>:<runId>` | Server start timestamp with 24-hour expiry |
| `day:run:<userId>` | Immutable official receipt with run ID, display name and computed result |
| `day:rank` | Sorted set of Reddit user IDs scored by composite |
| `day:freq` | Histogram hash. `total.<score>` and `<stageIndex>.<points>` count exact integer values |
| `bg:v1:driver:<userId>` | Most recent official edition, consecutive UTC days and all-time best |
| `day:stamps:<postId>` | User ID mapped to a pending or confirmed comment claim |

The server watches the receipt and profile, rereads them, then queues the receipt, profile, rank and five frequency increments in one Redis transaction. A concurrent commit causes a retry. Resending the winning ticket retrieves the stored official result. A second completed run returns practice telemetry. An official result from yesterday keeps its streak visible until today ends. A gap starts the next streak at one.

Frequency tables cap the number of possible fields independently of the runner count. Summing them yields exact medians (including the midpoint of an even sample) and the brackets **0–199**, **200–399**, **400–599**, **600–799** and **800–1000**. `HSETNX` reserves each user/post/edition comment before calling Reddit. An ambiguous response retains the claim to prevent an accidental second comment. Clipboard sharing remains available.

## Local verification

Use Node 24 for the repository toolchain and its native TypeScript test runner. Install locked dependencies with `npm ci`. The production target is the Devvit Web server runtime. On Windows, run these from the project root.

```powershell
npm.cmd run test:types
npm.cmd run lint
npm.cmd run test:unit
npm.cmd run build
```

To validate the manifest directly with the parser shipped in Devvit 0.15.6, run the following command. The production build emits both HTML entrypoints under `dist/client` and the Hono bundle at `dist/server/index.cjs`.

```powershell
node --input-type=module -e "import {parseAppConfig} from './node_modules/@devvit/shared-types/schemas/config-file.v1.js'; import fs from 'node:fs'; console.log(parseAppConfig(fs.readFileSync('devvit.json','utf8')).name)"
```

The Node tests pin the edition-one seed, sample 366 courses, verify OKLab distances and RGB round trips, exercise telemetry rejection and score boundaries, and check streaks, medians, histogram edges and the exact public scorecard. The judge walkthrough above also covers the platform-only actions of opening an expanded Reddit post and authorizing a real user comment.
