# Gospel Labs

**Search the scriptures. Know Him.**

Gospel Labs is a private, Christ-centered scripture-study app for youth and adults of The Church of Jesus Christ of Latter-day Saints. It turns real gospel questions into interactive investigations: you examine verified scriptures and teachings, connect evidence, compare interpretations against the sources, and reach an understanding you can see in a growing Discovery Notebook and Discovery Map. Quiet five-minute sessions, a Character of Christ Builder, a Scripture Explorer, and Personal Study sit alongside it. The original research projects (My research) were retired in 4.2; research saved on a device stays there and can still be exported.

Gospel Labs never claims religious authority, grades testimony, or measures how spiritual anyone is. Nothing about your faith, testimony, or reflections is ever graded, and nobody is ranked. The daily puzzle may show today's result and a streak (which you can hide); Connect with Christ, reflections, and the Journal are never scored. Every explanation says where it comes from: scripture, an official Church resource, a speaker's teaching, scholarship, Gospel Labs' own suggestion, or your interpretation. It is an independent study tool, not an official Church product.

Versions are MAJOR.MINOR.CONTENT.PATCH (major update, improvements and fixes, new content, and small one-off fixes that deploy quietly); see [docs/VERSIONING.md](docs/VERSIONING.md) and the changelog in `src/content/changelog.json`. Version 2.0 is documented in [docs/GOSPEL_LABS_2.0_RELEASE.md](docs/GOSPEL_LABS_2.0_RELEASE.md) (release report), [docs/2.0/ARCHITECTURE.md](docs/2.0/ARCHITECTURE.md), [docs/2.0/CONTENT_GUIDE.md](docs/2.0/CONTENT_GUIDE.md), [docs/2.0/LEARNER_QUESTIONS.md](docs/2.0/LEARNER_QUESTIONS.md), and [docs/2.0/DOCTRINAL_REVIEW.md](docs/2.0/DOCTRINAL_REVIEW.md). The original specification is [PROJECT_SPEC.md](PROJECT_SPEC.md).

## Study modes (2.0)

- **Daily puzzle (4.0):** a short puzzle each day, the same for everyone on the same local date, at the top of Home and at `/daily`: **Who am I?** (verse clues from hardest to easiest; fewer clues shown as clue dots), **Missing word** (a real verse with one five-letter word hidden; each wrong guess opens one more verse of the passage), and, from 4.5, **Verse detective** (a paraphrase, then the real passage: tap the marked phrase it says; fewer taps shown as dots) and **Groups of three** (nine tiles, three groups of three, up to three mistakes; each group found opens its verse). Solving means reading the verse. Afterwards: the verses with the Church link, one short labeled explanation, a question to think about, Save as a Discovery Card, a spoiler-free share (as text, or as a 1080×1920 story image made on the device, never the answer or the streak), and one short step to keep going. Today's result leads on with one **Next** into a Connect with Christ moment (the one the puzzle is paired with, else today's); opened that way (`/connect?from=today`) the moment ends with **Done**, back Home. A streak with one grace day a week (Settings › Study › Hide my streak), quiet milestones, and Past puzzles (`/daily/history`) for practice and personal bests. Puzzles are JSON in `src/content/daily/` (`puzzles.json`, and `schedule.json` for which type each weekday gets); every one is an AI draft (`reviewStatus: "ai-draft"`) until the owner reviews it.
- **Navigation (4.1):** four tabs, Home, Connect, Study, and Notebook, with Settings behind an icon in the corner (and a sidebar on large screens). Every older address still works.
- **Study modes (4.4):** **Study** (`/study`) offers four ways to study, named by what you do, each with its own screen: **Puzzles** (`/study/puzzles`: today's puzzle, past puzzles, and puzzle packs), **Guided studies** (the investigations, `/investigate`), **Case files** (`/study/cases`), and **Read & reflect** (Personal Study). The older tools sit inside the way they belong to: Character of Christ in Guided studies; Scripture Explorer, the Question Bank, and the Map in Read & reflect.
  - **Puzzle packs:** topic sets of puzzles to play any time (Miracles of Jesus, Book of Mormon prophets, Christmas), with the daily puzzle's games and result screen. They never change the streak or the daily history, and are never shared; only which pack puzzles you solved is kept (one Exploration per pack, `puzzle-pack:<id>`). A pack puzzle never reuses a daily puzzle's answer (a build check). JSON in `src/content/puzzle-packs/`, one pack per file.
  - **Case files:** one question, three to five passages you read and mark (the sources support it / don't say it / contradict it), then Put it together and Your conclusion, ending on a Discovery Card. About 10–15 minutes each (worked out from the content). Progress is one Exploration per case file (`case-file:<id>`). JSON in `src/content/case-files/`, validated with the rest of the study content.
- **Personal Study (4.2):** a start page at `/study/personal`. Pick a topic (the Scripture Explorer passages' themes) to narrow the list, then a passage; it opens in Scripture Explorer, where you highlight, add a note, Save to Notebook, and Write in your journal (linked to the passage). Everything lands in the Notebook and Journal; the page itself stores nothing.
- **Home (4.5, puzzles first):** a greeting (by name, if you set one in Settings › Profile) and the date, today's puzzle as the big first card with Home's one primary button (Play), and once it's done More puzzles (three pack puzzles you haven't solved, a pack you've started first); then today's Connect with Christ moment, the study to pick up or start next (a row), Recommended guided studies, your recent discoveries (once you have any), and What's new. From December 1 to January 6 (your own date) the puzzle card wears a small star.
- **Investigations:** eight guided investigations on the themes learners asked about most (see [docs/2.0/LEARNER_QUESTIONS.md](docs/2.0/LEARNER_QUESTIONS.md)); no survey response is quoted in the app. Each has one path of about 15 minutes (since 4.3 there's no quick or deep version). Each follows Question → Evidence → Discovery → Understanding through interactive activities: Evidence Connections, Clue Investigations, Build the Principle, Compare Perspectives, Scripture Connections, Vocabulary Matching, Sort It Out, Find It in the Text, and optional reflection.
  - **Four difficulty levels** change the kind of reasoning: Easy (spot it in the verses), Medium (connect the pieces), Hard (weigh what the sources say), Complex (put it all together). New learners start at Easy, and the level you last chose is remembered. Change level any time without losing finished steps; light suggestions are optional.
  - **Reading is the puzzle:** each step opens on its question, with the verses to answer it open right under it; the step's introduction and other sources are a tap away below the activity.
  - **Incorrect answers** get feedback that points back to the evidence, then progressively clearer hints; a verse they name opens, marked, with one tap. "Skip this step" is always there (a skipped step can be tried later), and after two tries, or one once the hints are used, you can see the answer. Nobody gets stuck, and nothing is punished.
  - **Side questions** branch off the main path and return you where you were. Progress saves automatically and survives refreshes and updates.
  - Each investigation names the **primary question** it rests on, and steps are tagged with **methods of learning**, following Elder Lawrence E. Corbridge's BYU devotional "Stand Forever" (2019).
- **Discovery Notebook:** finishing an investigation creates a Discovery Card automatically (sources, concepts, connections, a labeled summary, optional notes), clearly separating what *you discovered* from what *Gospel Labs suggested*. Search, filter, revisit, and manage cards; your 1.x research discoveries appear too.
- **Journal (3.0):** the Notebook's second tab. Write a thought, a question, or a tender mercy, and see everything you've written anywhere in the app (reflections, card notes, private notes, highlight notes, Map connections, research notes) in one feed, each linked back to where you wrote it. A study step can send a thought here, linked to that step.
- **Discovery Map:** a personal knowledge network computed only from your discoveries — scriptures, concepts, questions, attributes, vocabulary, and investigations — where every connection shows its evidence. Add, revise, or remove your own connections (always labeled "Your interpretation"). Pan, zoom, keyboard navigation, and an accessible list view.
- **Scripture Explorer:** eight short passages shown verbatim with links to the full chapter: highlight phrases (touch or keyboard), tag themes, read sourced meanings of key words, compare related scriptures side by side, investigate context, and save to the Notebook and Map.
- **Character of Christ Builder:** nine Christlike attributes (charity, humility, patience, meekness, mercy, compassion, obedience, forgiveness, long-suffering), each with an official definition, vocabulary, easily confused contrasts (such as meekness vs. weakness), scriptures, accounts from the Savior's life, relationships, and activities. It tracks what you've explored, never how Christlike you are.
- **Connect with Christ:** quiet, roughly five-minute moments in three rotating formats (See Christ, Understand Christ, Reflect on Christ), with Previous and Next to step through them. Each moment is a painting where one fits, a passage, one phrase to stay with, and one question; the rest of the session waits under "Go deeper". In See Christ, the details worth noticing open by tapping their phrases in the verses. No timer, no counters, no reports of feelings; prayer and notes are optional.
- **A Christ-centered look (3.0):** white pages, public-domain paintings of the Savior (credited in Settings › About), scripture set like the printed scriptures (Literata, bold verse numbers, italic headnotes, highlighter marks), plain lists, and one ink-blue accent. See [docs/DESIGN.md](docs/DESIGN.md).
- **Themes and preferences:** Daylight (the default), Parchment, Evening, and Lab themes (WCAG 2.2 AA contrast), motion (follow device, full, subtle, off), default difficulty, and activity options, on short Settings pages.
- **Optional AI boundary:** Gospel Labs works fully without AI. A clean interface exists for a future, clearly labeled, server-side assistant; the shipped implementation is a local, non-AI helper built from curated content. No AI service, API key, or network call is included.
- **Welcome and What's new:** new learners get a short welcome and tour (with a theme choice), shown below the first study so the main action stays on the first screen; returning learners see what changed since their last visit. Settings › About lists every release.
- **Backups:** export and import everything (research projects, study progress, Discovery Cards, journal entries, map connections, explorations, preferences) as versioned JSON (format 5), with validation, previews, merge or replace, and atomic, all-or-nothing imports. See [docs/BACKUPS.md](docs/BACKUPS.md).

## My research (retired in 4.2)

The original five-stage research project (Question, Hypothesis, Research, Analysis, Conclusion; "research notebook" in **My Library** before 3.1, then **My research**) was retired in 4.2: the owner didn't use it, and Personal Study is the simpler way to study on your own. What changed:

- **Gone from the app:** Study, Home, the navigation, the Notebook (its "From your research projects" list and search), the Journal, the Question Bank ("Start a research project"), and the install shortcuts. Its editor (`src/components/workspace/`, `library/`) and the e2e specs that drove it were deleted.
- **Old addresses still open:** `/library`, `/investigations/new`, and `/investigations/view` show a short notice and, only when the device has saved research, **Export your old research** (the full backup export). On a device with saved research, the Notebook ends with one line: "Your old research is still saved here. Export it".
- **Saved research is never deleted:** the `investigations` table, its schema (`src/domain/investigation.ts`), the repository with its validation and safety-copy recovery, and the backup format are unchanged. Full backups still export and import it, old backups (formats 1–5) still import, and Settings › Backup and data still counts research projects.
- The 1.x feature docs ([EVIDENCE_CONNECTIONS.md](docs/EVIDENCE_CONNECTIONS.md), [REFLECTION_AND_DISCOVERIES.md](docs/REFLECTION_AND_DISCOVERIES.md), [RESEARCH_CHALLENGES.md](docs/RESEARCH_CHALLENGES.md), [DISCOVERY_TRAILS.md](docs/DISCOVERY_TRAILS.md)) describe the data those records hold.

Still here from 1.x:

- **Question bank:** 13 curated questions with search, topic and difficulty filters, random selection, verified links to official Church scripture and Gospel Topics pages, study prompts, and (for one) a discovery trail's steps. Suggested references are starting points, never automatic evidence. A question's page offers Start Personal Study.
- **Backups:** export everything as versioned JSON; import with merge or replace, with validation, a preview, and safeguards. See [docs/BACKUPS.md](docs/BACKUPS.md).
- **Installable and offline:** a Progressive Web App that keeps working without a connection after the first visit.
- **Accessible:** keyboard operable throughout, screen-reader labels and announcements, WCAG 2.2 AA contrast in dark and light themes, reduced-motion support.


## Privacy

- No accounts, analytics, advertising, tracking, cookies, AI, or cloud services.
- Research notebooks, study progress, Discovery Cards, map connections, and explorations are stored only in this browser's IndexedDB. Theme and study preferences are stored in `localStorage`. Backups include all of them.
- The app makes no requests to other sites. Fonts are bundled at build time, and a Content Security Policy (set by the server) limits scripts, styles, fonts, images, and connections to the app's own origin.
- To notice updates, open copies of the app read `/version.json` from their own site now and then (when opened, when the tab is shown again, and every 30 minutes). It sends nothing about the user.
- If a page closes before its last edits are saved, a temporary copy of those edits is kept in this browser's `localStorage` until it's saved.
- Links to ChurchofJesusChrist.org and BYU Speeches open in a new tab only when you choose them, and send no referrer.
- Only developer scripts contact external sites (`npm run verify:references`, `npm run verify:study`); they never run in the app.

## Getting started

Requirements: Node.js 22 and npm 10 or newer.

```bash
npm install
npm run dev          # http://localhost:3000
```

The service worker (offline support) is only active in production builds. To try the installable, offline app locally:

```bash
npm run build
npm start            # http://localhost:3000
```

### Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Development server with hot reload |
| `npm run build` | Production build (validates all curated content; invalid content fails the build), then checks `out/` contains none of the content editor |
| `npm start` | Serve the static build in `out/` the way it's served in production (`scripts/serve-out.mjs`) |
| `npm run deploy` | Run the unit tests, then build and publish to Atlas ([docs/HOSTING.md](docs/HOSTING.md)). Any failing test stops it, including the runway alarm: fewer than 21 daily puzzle days written after today (with the calendar ending 2027-01-31, it starts failing ~Jan 11). For a deliberate hotfix before more days are written: `SKIP_RUNWAY=1 npm run deploy` |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript (run `build` or `dev` once first so route types exist) |
| `npm test` | Unit and integration tests (Vitest; IndexedDB via fake-indexeddb), including content validation |
| `npm run test:e2e` | End-to-end tests in Chromium, desktop and mobile (Playwright); run `npm run build` first |
| `npm run verify:production` | After a deployment: check the live site's security headers, update manifest, caching, clean URLs, and 404 page (read-only; needs network) |
| `npm run verify:references` | Check every 1.x question-bank and trail link and quotation, then all 2.0 study content (needs network) |
| `npm run verify:study` | Check every 2.0 source link, scripture verse, excerpt, and quotation word for word against the original (`-- --only <file>` for one file; needs network) |
| `npm run learner-questions -- "<xlsx>"` | Import the learner-question survey verbatim into git-ignored `data/private/` |
| `npm run times` | Print every investigation's and Connect moment's time estimate, worked out from the content (`src/domain/study/time-estimates.ts`), to compare with a stopwatch |
| `npm run editor` | Private content editor on this computer only (http://127.0.0.1:4100): the review queue of AI drafts, Mark reviewed, and rewriting text; see below |
| `node scripts/review-notes.mjs` | Regenerate [docs/2.0/DOCTRINAL_REVIEW.md](docs/2.0/DOCTRINAL_REVIEW.md) from content review notes |
| `node scripts/scripture.mjs verses\|text\|find\|title <url>` | Content-authoring helper: copy exact verse text, find a quotation, or check a link |
| `npm run questions:schema` | Regenerate the question bank's JSON Schema after changing its Zod schema |

End-to-end tests need a Chromium browser: run `npx playwright install chromium` once, or set `CHROMIUM_PATH` to an existing Chromium or Chrome executable.

> **npm 9 note:** Debian's packaged npm 9.2 crashes when adding packages to this project (`Cannot read properties of null (reading 'edgesOut')`). Installing from the lockfile works. Use npm 10 or newer to add or update packages, for example `npx npm@10 install <package>`.

## Hosting

Gospel Labs is a static export served by Caddy on Atlas, a self-hosted server, at <https://gospellabs.softlockedlive.com>. There's no server-side code, database, or environment variable: `npm run build` writes the whole site to `out/`, and `npm run deploy` uploads it and swaps it in, keeping the previous build for a quick rollback. Security headers (Content-Security-Policy and others) are set by Caddy, not by this repository.

Investigations stay in each visitor's browser (IndexedDB) and are never uploaded, so deploying or rolling back can't delete them, and Atlas has no copy to restore.

See **[docs/HOSTING.md](docs/HOSTING.md)** for building, testing, deploying, rolling back, and how Atlas serves the site.

## Offline behavior

After one online visit, the service worker caches the app shell: the dashboard, every investigation, Scripture Explorer passage, and Character of Christ page, Connect with Christ, the Notebook, the Map, the question bank, the library, settings, and the static files they need. Offline you can study, keep notes, explore, open your Notebook and Map, and export or import backups (including old research).

- Links to ChurchofJesusChrist.org and BYU Speeches need a connection. Gospel Labs never caches other sites, and shows a notice while offline saying so.
- A page that was never cached shows an "isn't available offline" page instead of a browser error.
- Pages are fetched from the network first when online, so updates appear right away. The cache is the fallback.

## Adding content

All curated content is JSON validated by Zod at build time; no code changes are needed to edit it.

**Content editor (owner only, local):** `npm run editor`, then open <http://127.0.0.1:4100> (`-- --port <n>`, and `-- --app <url>` for where Preview opens; it defaults to `npm run dev` at http://localhost:3000, which also shows drafts). It opens on the review queue, every `ai-draft` item; **Mark reviewed** sets `ceo-reviewed`, and **Edit** rewrites an item's text in place. A save validates the item with its file schema and the build's cross-file checks, checks new “quotations” against the sources, and writes nothing if anything fails. Scripture fields are read-only until unlocked, and a changed one is checked word for word against the original (needs network). Saves change only the edited text in the JSON file, so `git diff` shows exactly what changed; the editor never commits. It listens on 127.0.0.1 only and is never part of the site (`scripts/editor/`, checked after every build). Content types are listed in `scripts/editor/registry.ts`. Run `npm test` after a session of edits.

**Hosted mode (editor.softlockedlive.com):** `npm run editor -- --hosted --host editor.softlockedlive.com --listen unix:/run/editor/api.sock` with `EDITOR_USERS=softlocked` serves the same editor behind Caddy + Authelia: it needs the configured Host and an allowed `Remote-User` on every request (except `/healthz`), commits each save to the `content` branch (never pushes), and refuses a dirty working tree. Env, the git workflow, and why its port must never be published: `scripts/editor/HOSTING.md`.

- **Puzzle packs and case files (4.4):** `src/content/puzzle-packs/` and `src/content/case-files/` (one file per item, listed in each folder's `index.ts`); see [docs/2.0/CONTENT_GUIDE.md](docs/2.0/CONTENT_GUIDE.md).
- **Investigations, attributes, passages, Connect sessions:** `src/content/` (one file per item, listed in each folder's `index.ts`). Follow [docs/2.0/CONTENT_GUIDE.md](docs/2.0/CONTENT_GUIDE.md): copy scripture with `node scripts/scripture.mjs`, never from memory, and run `npm run verify:study` and `npm test`. Mark anything interpretive in the file's `review` notes.
- **Shared concepts** (Discovery Map nodes): `src/content/concepts.json`.
- **1.x questions and discovery trails:** [`src/data/`](src/data/); see [docs/QUESTION_BANK.md](docs/QUESTION_BANK.md) and [docs/DISCOVERY_TRAILS.md](docs/DISCOVERY_TRAILS.md).

## Feedback

Bug reports and ideas go to **[gospellabs@proton.me](mailto:gospellabs@proton.me)**. In the app, **Settings › Send feedback** opens your email app with a short template, and the error page links to the same address. Nothing is sent automatically, and investigations are never attached.

## Project structure

```
src/
  app/                        Routes (App Router); every page is exported as static HTML
    page.tsx                  Dashboard
    investigate/, investigate/[id]   Guided investigations
    explore/, explore/[id]    Scripture Explorer
    character/, character/[id]  Character of Christ Builder
    connect/                  Connect with Christ
    notebook/, map/           Discovery Notebook and Discovery Map (personal data via ?card= / ?node=)
    study/personal/           Personal Study start page (4.2)
    study/puzzles/, study/cases/   Puzzles (packs, past puzzles) and Case files (4.4)
    questions/                1.x question bank
    library/, investigations/ My research, retired in 4.2: a notice and "Export your old research"
    settings/, offline/
  components/
    study/                    2.0 features: activities/, player/, explorer/, character/, connect/,
                              notebook/, map/, dashboard/, shared/ (sources, provenance labels)
    ui/                       Primitives: Button, Card, Dialog, Tabs, Sheet, SegmentedControl, …
    layout/                   App shell and navigation
    questions/, settings/, investigations/, pwa/   (1.x and shared; investigations/ holds the retired-research notice)
  content/                    2.0 curated content (JSON) and learner-question families
  data/                       1.x question bank, research challenges, discovery trails
  domain/
    study/                    2.0 pure logic and schemas: vocabulary, content schema and registry,
                              user data, engine/, activities/ (answer checking), cards/, graph,
                              suggestions, connect rotation
    …                         1.x investigation model, reducer, question bank, trails
  persistence/                Dexie database (v2), repositories, autosave, backups, React hooks
  lib/                        Utilities, preferences, theme, routes, study-content loader, assist/
public/                       sw.js (service worker), PWA icons
e2e/                          Playwright end-to-end tests
scripts/                      deploy, local server, security headers, verification and content tools
docs/                         2.0/ (architecture, content guide, learner questions, doctrinal review),
                              release reports, hosting, backups, 1.x feature docs
```

### Architecture notes

See [docs/2.0/ARCHITECTURE.md](docs/2.0/ARCHITECTURE.md) for the full design. In brief:

- **Content is data.** Curated content lives in `src/content/` and is validated (schemas plus cross-file checks: every source, concept, and Map node exists; highlight passages match their verses exactly) when the app builds.
- **Study data** lives in four IndexedDB tables added in database version 2 (`studyProgress`, `discoveries`, `personalConnections`, `explorations`), beside the untouched 1.x `investigations` table. The Notebook and Map read the same Discovery Cards, so they can't disagree.
- **The engine is pure.** Progression, difficulty, hints, and branching are a deterministic reducer (`src/domain/study/engine/`); answer checking is pure per activity type (`src/domain/study/activities/`). Both are unit-tested against all real content.
- **1.x research notebook (My research, retired in 4.2; the data layer is kept so saved research stays readable, exportable, and importable):**
  - **Data model:** one self-contained IndexedDB record per investigation; evidence cards, claims, evidence connections, discoveries, challenge responses, trail notes, and reflections inside it reference each other by id. New data is added as new fields with defaults, so older records load without a migration, and fields added by newer versions are preserved rather than dropped. Zod schemas in `src/domain/investigation.ts` define the types and validate records on every read, write, and import.
  - **Persistence:** `src/persistence/investigation-repository.ts` validates data, maps browser storage failures to clear messages, refuses to overwrite changes made elsewhere, and runs multi-record operations in a single transaction. Safety copies the retired editor left in `localStorage` are saved into the database on the next visit by `src/persistence/recovery.ts` (a copy that conflicts becomes a separate "… (recovered)" project), and Delete all data and Replace clear them.

## Testing

- **Unit and integration tests (Vitest):** the 1.x suite plus the 2.0 schemas and content registry (all shipped content validated, every activity's revealed answer checked correct), answer checking for every activity type, the progression engine (difficulty changes, hints, branching, persistence, a playthrough of every investigation), Discovery Card builders, the Map graph and deterministic layout, Notebook search, suggestions, Connect rotation, study repositories, database version-2 upgrade and rollback safety, and backup formats 3 and 4 (round trips, migrations from formats 1 and 2, atomic rollback, merge rules, preferences).
- **End-to-end tests (Playwright; desktop and mobile Chromium):** run under the production security headers. The 1.x regression suite (since 4.2: backups, upgrades, and the retired-research notice and export), plus 2.0 flows; see [docs/GOSPEL_LABS_2.0_RELEASE.md](docs/GOSPEL_LABS_2.0_RELEASE.md) for the current list and results.
- **Content verification:** `npm run verify:study` checks every source, verse, excerpt, and quotation in 2.0 content against the original.

## Known limitations

- **One browser, one device.** There is no sync (the data model is ready for it: stable ids, timestamps, version stamps). Use export and import to move study between browsers or devices.
- **Clearing site data deletes everything stored.** Regular backups are the safeguard. The browser may grant "persistent storage" (Settings), but that is its decision.
- **Study progress is last-write-wins** across tabs.
- **Scripture text is limited to short passages** (at most 12 verses per source); everything else links to the original.
- **Overlapping verse ranges** cited by different content (e.g. John 15:9–15 and John 15:13–15) appear as separate Map nodes.
- **Doctrinal review:** all quotations are verified and every interpretive note has a recorded resolution (qualified, corrected, or withheld to `docs/2.0/withheld/`), but 17 items still await the owner's personal review; see [docs/2.0/DOCTRINAL_REVIEW.md](docs/2.0/DOCTRINAL_REVIEW.md).
- **Safety copies** of unsaved edits live in `localStorage`. Where it's unavailable (some private modes), a page closed within a moment of an edit can still lose that edit in browsers that abandon database writes during unload (Firefox does).
- **Discovery trails** exist for one question so far, and since 4.2 its steps are listed on the question's page only.
- **Reference verification** uses the content service behind the Church's Gospel Library website, which isn't a documented public API. The check may need updating if that service changes. It runs only as a developer script.
- **Content Security Policy** allows inline scripts, which Next.js and the theme script need. It still blocks all third-party requests.
- **Offline support starts after the first online visit**, is active only in production builds, and never includes external websites.
- **Browser testing:** see the release report. WebKit/Safari, real phones, and screen readers haven't been tested.
- **English only.**

## License

See [LICENSE](LICENSE).
