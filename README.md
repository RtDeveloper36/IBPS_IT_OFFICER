# ITPrep – IBPS SO IT Officer study app

A study app for the IBPS SO IT Officer exam, built from the HomeoPrep code (Vue 3 + Vite + Tailwind,
Dexie/IndexedDB, installable PWA, works offline). All progress stays on the device.

**Features:** Home dashboard (streak, daily goal, countdown, subject strength, activity) · Question Bank
(subject-wise and topic-wise practice, custom sets, full mock) · Test Series (full tests on a real exam
screen: palette, mark for review, timer, auto-save and resume) · Result and review · Error & Skip lists
with spaced revision (1, 3, 7, 15, 30 days) · My Tests · Bookmarks with notes · Search · Settings (theme,
text size, backup/restore, offline save, install).

## Run it

```bash
npm install
python3 tools/build_content.py   # content-src/ → public/content/
npm run dev                      # http://localhost:5173
npm test                         # unit tests
npm run build                    # type-check + production build into dist/
```

## Where things are

| What | File |
| --- | --- |
| **App name, exam, marking, seconds per question, mock size** | `src/config.ts` ← change only this for another exam |
| **Your questions (you edit these)** | `content-src/` – see below |
| Converter: text files → app JSON | `tools/build_content.py` |
| Built question files (generated, don't edit) | `public/content/` |
| Home | `src/views/Dashboard.vue` |
| Question Bank | `src/views/ExpectedView.vue` (route `/bank`) + `src/components/SetBuilder.vue` |
| Test Series | `src/views/SeriesView.vue` |
| Exam screen / practice screen | `src/views/ExamRunner.vue`, `src/views/PracticeRunner.vue` |
| Result, review, Error & Skip lists | `ResultView.vue`, `ReviewView.vue`, `ReviseView.vue`, `src/lib/progress.ts` |
| My Tests, Bookmarks, Search, Settings | `TestsHistory.vue`, `BookmarksView.vue`, `SearchView.vue`, `SettingsView.vue` |
| Menu (side bar + bottom bar on tablets/phones) | `src/components/AppShell.vue` |
| Loading content, scoring, sessions, backup | `src/lib/content.ts`, `scoring.ts`, `sessions.ts`, `backup.ts` |
| Device database | `src/db/index.ts` |
| App icons (replace with your own PNGs, same sizes) | `public/icons/`, `public/favicon.svg` |

Inside the code the Question Bank is still called "expected" (`loadExpected`, ids `exp-<subject>-NNN`)
and Test Series questions have ids `ts-<test>-<n>`. Users never see these names.

## Adding questions

1. **Subjects** – `content-src/subjects.json` (ids are lowercase with dashes; the mock weights in
   `src/config.ts` use these ids).
2. **Question Bank** – one file per subject: `content-src/bank/<subject-id>.txt`
   ```
   ## dbms | Database Management Systems        <- topic id | topic title
   Q: Which normal form removes partial dependency?
   A) 1NF
   B) 2NF *                                      <- correct option ends with ' *'  (or write  ANS: B)
   C) 3NF
   D) BCNF
   E) 4NF                                        <- 4 or 5 options
   EXP: Explanation shown after answering (optional, can be several lines).
   ```
   A question's text can run over several lines before the first option. Lines starting with `//` are comments.
3. **Test Series** – one file per test: `content-src/tests/001.txt`, `002.txt`, …
   ```
   TITLE: Computer Awareness – Test 1
   SUBJECT: computer-awareness          <- a subject id, or  mixed  for a full mock
   DATE: 2026-12-06                     <- optional
   Q: ...
   ```
   In a `mixed` test, put `## <subject-id>` before each subject's questions.
4. Run `python3 tools/build_content.py`. It lists every problem with file and line number (missing `*`,
   wrong option count, unknown topic or subject, duplicate questions) and writes nothing until all are fixed.

Question numbers come from the order in the file. Adding questions at the end keeps everyone's progress;
re-ordering or deleting questions in the middle changes the numbers of the questions after them.

## Deploy (free, auto-deploy from GitHub)

Push to a GitHub repo, then in Cloudflare: Workers & Pages → Create → Import a repository.
Build command `npm run build`, deploy command `npx wrangler deploy` (config in `wrangler.jsonc`, worker name
`itprep`). Every push to `main` redeploys. Commit `public/content/` too, because the build does not run the
Python converter.
