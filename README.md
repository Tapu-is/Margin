# Margin

A dark-only study tracker for a CBSE Class 11–12 student preparing for NEET, JEE or both. Log weekly papers, see which chapters are actually weak, and keep revision on a schedule. Everything stays in this browser: no account, no server, no analytics.

Margin is a static React app that works offline as a PWA and deploys to GitHub Pages.

## What it does

- **Goals without data loss.** Choose NEET (PCB), JEE (PCM) or Both (PCMB), plus your active class. Switching goals only changes which subjects and chapters are in view; papers, notes and chapter history are kept.
- **CBSE/NCERT chapter list.** 106 seed chapters across Class 11 and 12 Physics, Chemistry, Mathematics and Biology (Botany and Zoology parts for Biology). Add your own subjects and chapters when your school follows a different split.
- **Paper logging.** Record marks per section, optional question counts (total, attempted, correct), mistake counts (concept, silly, calculation, guess, time) and optional per-chapter results with marks, max marks and a main mistake. Templates for a weekly paper, NEET full mock (Physics, Chemistry, Botany, Zoology) and JEE Main full mock (Physics, Chemistry, Mathematics) prefill sections only; you still enter your marks manually.
- **Charts and readings.** Progression over time, subject comparison, accuracy vs attempt rate, mistake causes, time per question (labelled as an upper estimate), syllabus completion, weakest-first chapter performance and rule-based insights with the evidence shown. Filters (subject, class, exam track) narrow the readings without changing the data.
- **Syllabus checklist.** Mark coverage as not started, learning or completed, and retention as re-learn, revise or solid. Weak chapters are flagged automatically from paper results, and a manual rating overrides the automatic one until you reset it.
- **Revision queue.** Due dates are grouped into overdue, today, soon and later. Marking a pass logs the revision and pushes the next date out, or mark a chapter solid to clear it from the queue.
- **Rule-based feedback.** No AI. Each week's focus list is built from your record with an evidence line, priorities, and at most one action per group (repair, habits, schedule, data). On sparse data the app says there is not enough evidence instead of inventing a trend. Ticks are kept for the current week and reset each Monday.
- **Private backup.** Export everything as a JSON file and import it back with a summary confirmation first. The database is IndexedDB in this browser.
- **Offline PWA.** Installable on desktop and mobile; the production build caches its assets and fonts.

## Rules used by the app

All rules live in `src/lib/progress.ts` and `src/lib/feedback.ts` and are covered by unit tests.

### Automatic retention from paper results

For each chapter with at least one chapter result:

| Condition | Retention |
| --- | --- |
| Weighted chapter score below 50%, or latest score below 40% | Re-learn |
| Concept mistake flagged on a weak result and weighted score below 65% | Re-learn |
| Weighted score below 75%, or a concept mistake flagged | Revise |
| Weighted score at least 75% across 2 or more checks | Solid |
| One good result | Revise (not enough checks yet for Solid) |

Automatic results also move a chapter from not started to learning, and delete/edit paper results recompute automatic states. Manual ratings are never overwritten.

### Revision schedule

- A chapter rated **Re-learn** gets its first check **1 day** later.
- A chapter rated **Revise**, or marked **Completed**, gets its first check **3 days** later (completing an unrated chapter sets it to Revise).
- Each revision pass increases the gap through **3, 7, 14, 30, then 60 days**.
- Marking a chapter **Solid** clears its due date and removes it from the queue.
- Marking coverage back to **Not started** resets that chapter's tracking, keeping its note.

Clear or missed dates are not silently guessed: a tracked chapter without a scheduled date is shown in today's queue.

### Feedback and empty states

Insights and actions are ordered by priority. They cover subject balance, trend, concept errors, weak chapters, attempt accuracy, pace, overdue revision and missing coverage data. Some readings need a minimum number of papers or question counts; until then the app shows what is missing instead of a conclusion. The Performance page's study focus drops pace and revision actions so it only talks about papers.

## Run locally

Requires Node.js 22 or newer.

```bash
npm install
npm run dev        # Vite dev server
npm run build      # type-check and production build
npm run preview    # serve the production build on 127.0.0.1:4173
```

### Checks

```bash
npm run lint       # oxlint
npm test           # Vitest unit tests
npm run test:e2e   # Playwright desktop + mobile browser tests
npm run check      # lint, unit tests and build
```

The first time you run browser tests, install Chromium with `npx playwright install chromium`. If Chromium is already cached elsewhere, point Playwright at it:

```bash
PLAYWRIGHT_CHROMIUM_EXECUTABLE=/path/to/chrome npm run test:e2e
```

The detector from `unslop-anything` can be run locally:

```bash
npx --yes unslop-anything@4.1.0 detect src/ --platform web
```

## Deploy to GitHub Pages

The repository includes two GitHub Actions workflows:

- `.github/workflows/ci.yml` runs lint, unit tests, the unslop-anything detector, Playwright browser tests and a production build on pushes to `main` and on pull requests.
- `.github/workflows/deploy.yml` runs the same checks on pushes to `main` or manual dispatch, builds with `BASE_PATH=/<repository-name>/`, and deploys `dist` to GitHub Pages.

To publish:

1. Create a GitHub repository and push this project's `main` branch.
2. In the repository, open **Settings → Pages** and set **Source** to **GitHub Actions**.
3. Push to `main` (or run the deploy workflow from the Actions tab). The site is served at `https://<user>.github.io/<repository-name>/`.

The app uses hash routing (`/#/papers`), so deep links work on Pages without any 404 rewrite. The Vite base path is set from the repository name by the workflow; for a user site or custom domain, set `BASE_PATH` to `/` before building.

## Privacy and backup

Margin stores its database (profile, papers, chapter progress and settings) in IndexedDB in your browser. Nothing is sent anywhere: there is no backend, login, analytics or third-party script. The fonts and icons are bundled in the build.

Data is tied to this browser profile and device. Clearing site data, using private browsing, or resetting the app erases it, so export a backup from **Settings** regularly. Import validates the file and shows what will be replaced before you confirm. Sample data is clearly marked and can be cleared from the banner without touching your profile or your own papers.

## Project structure

```text
src/
  lib/         dates, metrics, progress/retention, feedback rules, backup schema
  data/        CBSE 11–12 seed chapters, paper templates, sample record
  state/       Dexie database and app context (persistence and actions)
  components/  shell, dialogs, toasts, charts, logo, rows
  pages/       Onboarding, Dashboard, Papers, Paper detail/form, Performance, Syllabus, Settings
  index.css    dark theme tokens and component styles
  test/        unit test setup and fixtures
e2e/           Playwright desktop and mobile flows
public/        favicon and PWA icons
scripts/       icon generator
.github/       CI and GitHub Pages deploy workflows
.unslop-anything/  detector configuration
```

## Credits and licences

- Design direction was shaped with the **unslop** skill by Damir Sokolovsky ([heydamir/unslop](https://github.com/heydamir/unslop), CC BY 4.0) and its design principles.
- Static checks use **unslop-anything** by Erkam Yaman ([erkamyaman/unslop-anything](https://github.com/erkamyaman/unslop-anything), MIT), including the `@v4.1.0` GitHub Action.
- Built with [React](https://react.dev), [Vite](https://vite.dev), [Tailwind CSS](https://tailwindcss.com), [Dexie](https://dexie.org), [Zod](https://zod.dev), [Recharts](https://recharts.org), [lucide-react](https://lucide.dev), [vite-plugin-pwa](https://vite-pwa-org.netlify.app), [Vitest](https://vitest.dev) and [Playwright](https://playwright.dev).
- Typefaces: Bricolage Grotesque and Atkinson Hyperlegible, self-hosted through Fontsource under the SIL Open Font License.
- The CBSE chapter list is a study aid based on the NCERT/CBSE senior secondary syllabus; always check your school's current syllabus for any local changes.
