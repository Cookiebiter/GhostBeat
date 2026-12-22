# GhostBeat

*When the beat disappears, can you keep it alive?*

## [⬇ Download GhostBeat for Windows](https://github.com/Cookiebiter/GhostBeat/releases/latest/download/GhostBeat.html)

Double-click **`GhostBeat.html`** in your Downloads folder, then click **Play**. The game runs offline in Edge, Chrome or Firefox. No installation or ZIP extraction is needed.

[**Play online**](https://cookiebiter.github.io/GhostBeat/) · [**GitHub Releases**](https://github.com/Cookiebiter/GhostBeat/releases) · [MIT license](LICENSE)

Eight clicks teach you a tempo. The ghost disappears, the clicks stop, and you keep tapping. When the beat comes back, a chart shows where each tap landed and whether you sped up or slowed down.

[![GhostBeat home screen with a headphone-wearing ghost and the default 120 BPM setup](docs/home.png)](https://cookiebiter.github.io/GhostBeat/)

## Your first round

1. Choose **Play** and count down from three. The default is Standard at 120 BPM on Normal.
2. Tap along with the eight clicks using **Space**, **Z**, **X**, a primary mouse click or a touch anywhere in the play area. These beats are free.
3. Keep tapping once per beat in silence. The brighter return click ends the sequence. You can tap on it without penalty.
4. Inspect any beat on the chart by touch, hover, or the arrow keys. Copy the result, save a PNG scorecard, or try the same challenge again.

Press **Esc** or choose **Exit** to restart or quit. Switching tabs, losing focus or an audio interruption discards the attempt. For a new audio device, try **Settings → Timing → Start calibration**.

| Guided beats | Timing breakdown |
| --- | --- |
| ![The ghost pulsing during the opening eight beats](docs/guided.png) | ![A completed round with signed tap errors and drift](docs/results.png) |

[Phone layout](docs/phone.png) · Playwright captured these screens from the production build. The results came from timed keyboard events in an actual Web Audio round. Run `npm run screenshots` to capture a new set.

## Modes

| Mode | Challenge | Personal best |
| --- | --- | --- |
| Standard | Pick a tempo from 60 to 240 BPM and a difficulty. | Highest score for that tempo and length |
| Practice | Optionally keep seeing the pulses during silence. | Unranked |
| Endless | Clear 4, 8, 16, then 32 silent beats. Repeat 32 until the first miss. Each stage starts with eight guided beats. | Longest streak at that tempo |
| Daily | Everyone gets the same tempo and length for the UTC date. | Best for that day |

Easy has 4 silent beats, Normal has 8, Hard has 16 and Insane has 32. The daily challenge uses the UTC day number to select from a fixed list of tempos and difficulties.

Open the menu for the last 100 rounds, achievements and themes. Finish a round for Sunset, earn S or S+ for Aurora, and complete Hard for Supernova. There’s also a secret achievement.

Preferences, progress and records stay in browser storage. No account, tracking service or game server is required. The hosted site and a local file can have separate saves. **Reset settings** leaves scores intact. **Clear history and personal bests** requires confirmation and keeps unlocked rewards.

## Read your results

**Offset** is the average signed error of your hits. Negative is early and positive is late. **Mean absolute error** measures the average distance from the beat, so early and late taps don't cancel each other out.

**Tempo drift** is the slope of a line fitted to signed error against the original beat numbers. The game needs four hits for this calculation. A positive slope means you slowed down, a negative slope means you sped up, and anything below 2 ms per beat in magnitude is steady. Missed beats stay as gaps. A dash means there wasn’t enough data.

For example, tapping 35 ms late every time gives a +35 ms offset with steady tempo. Errors of 0, +10, +20 and +30 ms give a drift of +10 ms per beat.

### Scoring

| Absolute error | Grade | Points |
| --- | --- | ---: |
| Up to 20 ms | Perfect | 100 |
| Over 20 through 40 ms | Great | 80 |
| Over 40 through 70 ms | Good | 50 |
| Over 70 through 100 ms | Bad | 20 |
| Over 100 ms, missing or multiple taps | Miss | 0 |

Accuracy is the mean of the silent beat points, displayed as a percentage. The score is accuracy × 1,000, rounded once. A miss ends the combo. Ranks use the unrounded percentage.

| S+ | S | A | B | C | D | F |
| --- | --- | --- | --- | --- | --- | --- |
| ≥98% | ≥95% | ≥90% | ≥80% | ≥70% | ≥60% | <60% |

### Timing and calibration

At 120 BPM, each interval lasts 500 ms. Measured from the first click, the eighth is at 3.5 s. Normal’s silent targets run from 4.0 through 7.5 s and the return lands at 8.0 s.

- The game schedules a whole stage on the Web Audio clock. It maps input timestamps to output time using [getOutputTimestamp](https://developer.mozilla.org/en-US/docs/Web/API/AudioContext/getOutputTimestamp) when available. Animation frames only render the display.
- The saved offset is subtracted before nearest-beat matching. Midpoints go to the later beat. Only silent slots score. At very fast tempos, taps within 20 ms of the actual last guide or return are protected from a large offset moving them into an adjacent scoring slot.
- Calibration uses four warm-up clicks and 16 measured clicks at 100 BPM, ignoring the previous offset. At least 12 clicks must receive exactly one tap. Review the median signed error before applying it. The estimate includes your own timing as well as device latency.
- Mute keeps the visual guide. If a browser lacks Web Audio, the game identifies visual-only play and uses the performance clock. Audio calibration requires Web Audio.

## Run locally

Use Node.js 24 and npm. The game uses React, TypeScript, Vite, Tailwind CSS, Framer Motion and the Web Audio API.

```sh
git clone https://github.com/Cookiebiter/GhostBeat.git
cd GhostBeat
npm ci
npm run dev
```

For a production build, run `npm run build` and then `npm run preview`. The build produces a static site in `dist/` and a self-contained `dist/GhostBeat.html` that you can open directly. The single file includes the artwork, font, styles, JavaScript and license notices.

## Verify a change

```sh
npm test
npm run build
npx playwright install chromium firefox webkit
npm run test:e2e
```

On Linux, use `npx playwright install --with-deps chromium firefox webkit` if browser libraries are missing. For a quicker run, use `npm run test:e2e -- --project=chromium`.

The Pages workflow tests each browser on its own Linux runner. Only Firefox gets a virtual PulseAudio output to start its native audio clock.

- [Rules and session tests](tests) exercise score boundaries, tempo drift, calibration, interruption cleanup and record separation. The [timing engine](src/game) has no React dependency.
- [Browser tests](e2e) exercise the production build under `/GhostBeat/`, including touch, silence, settings, chart navigation, accessibility and offline export. They use a controlled clock for exact scoring cases and native Web Audio for real-time rounds and interruption checks. The two native audio cases skip on engines without that API.
- For a hardware check, try a phone speaker and headphones, recalibrate after changing devices, switch apps mid-round, and verify that the return click and ghost line up. Emulation cannot establish physical output latency.

## Deploy a fork

1. Push the repository to GitHub with `main` as the default branch.
2. Under **Settings → Pages → Build and deployment**, select **GitHub Actions** as the source.
3. Run **Test and deploy GhostBeat** from Actions or push a change to `main`. The [workflow](.github/workflows/pages.yml) installs from the lockfile, tests, builds, checks the production app in three browser engines, then publishes `dist/`. Pull requests run the checks without deploying.
4. Open the URL reported by the deployment. Vite uses a relative base, so a renamed repository or custom domain works without editing asset URLs. Update the links at the top of this README for your fork.

See the [GitHub Pages workflow guide](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages) for deployment permissions.

## License

GhostBeat’s code, ghost illustration and synthesized sounds are available under the [MIT license](LICENSE). Space Grotesk is distributed under the SIL Open Font License. Lucide icons and other dependencies retain their own licenses. The build includes the notices in `dist/licenses.txt`.
