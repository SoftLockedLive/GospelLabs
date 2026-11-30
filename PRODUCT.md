# Product

<!-- impeccable:product-schema 1 -->

<!-- DRAFT written without an interview: facts come from README.md, PROJECT_SPEC.md, docs/ and the owner's notes. Lines marked "(inferred — confirm)" were not confirmed by the owner. -->

## Platform

web

## Users

- **Primary: youth of The Church of Jesus Christ of Latter-day Saints, mostly 14–15 years old, on phones.** They have little patience for clutter. Every screen must make sense to them on a first read.
- **Also: adults** studying the scriptures on their own, and the parents and teachers who judge whether the app is trustworthy (a skeptical parent and a seminary teacher are two of the owner's standing test personas).
- Their job: take a real gospel question, look at the scriptures and teachings themselves, and come away with an understanding of Jesus Christ they reached on their own.

## Product Purpose

Gospel Labs is a private, Christ-centered scripture-study app ("Search the scriptures. Know Him."). It turns real gospel questions into short interactive investigations (Question → Evidence → Discovery → Understanding), and keeps what the learner finds in a Discovery Notebook, a Journal and a Discovery Map. Around that sit Connect with Christ (quiet five-minute sessions), the Character of Christ Builder, the Scripture Explorer, and Personal Study. The original "My research" projects were retired in 4.2 (the owner's decision of 2026-11-29); saved research stays on the device and exportable.

Success means a learner finishes a session having read the verses themselves and found something, without feeling graded, rushed, or lost; and comes back by choice. The daily puzzle's streak is an invitation, never a penalty: missing a day is never shown as failure, and it can be hidden.

## Positioning

The learner does the discovering. Gospel Labs never supplies the conclusion, never grades testimony, and labels the origin of every explanation (scripture, an official Church resource, a speaker, scholarship, Gospel Labs' own suggestion, or the learner's interpretation). It is fully private and works offline with no accounts. A general study app or chatbot that answers for you cannot honestly make that claim.

## Operating Context

- Mostly phones, installed as a Progressive Web App or in the browser; works offline after the first visit. Large screens get a sidebar.
- Short sessions: each investigation has one path of about 15 minutes (no quick or deep version since 4.3, the owner's decision of 2026-11-29); Connect with Christ is about five minutes.
- Launching on Instagram, so the first screen and shared-link previews are a first impression.
- Hosted as a static site at gospellabs.softlockedlive.com; it is also listed on the owner's home site as "In progress".
- Links out only to ChurchofJesusChrist.org and BYU Speeches, and only when the learner chooses them.

## Capabilities and Constraints

- Next.js static export (`output: "export"`, no trailing slashes because the service worker precaches extensionless paths). Server features would break hosting. Security headers live in the server config, not the app.
- All data stays in the browser (IndexedDB + localStorage); export/import backups as versioned JSON. No accounts, analytics, ads, tracking, cookies, AI or cloud services. The app makes no requests to other sites.
- Optional AI boundary exists in code but ships as a local, non-AI helper; no AI service is included.
- Four difficulty levels, eight guided investigations, 13 curated research questions, nine Christlike attributes, eight Explorer passages (counts per README.md; re-check before quoting).
- Versioning is MAJOR.MINOR.CONTENT.PATCH; current release 4.4.0.0 "Four ways to study" (2026-11-29).
- **Terminology (binding):**
  - "Personal Study" for studying on your own (`/study/personal`); the button into it is "Start Personal Study". On the Study tab (4.4) its mode is called "Read & reflect".
  - Study's four modes (4.4), named by what you do: "Puzzles", "Guided studies" (the investigations), "Case files", "Read & reflect".
  - "My research" is retired (4.2): use the name only on its old pages ("My research was retired") and for the export ("Export your old research", "Your old research is still saved here."). Never offer to start or open a research project. Settings › Backup and data still counts "research projects", since backups hold them.
  - "Show me the answer"; "Skip this step", and a skipped step is "skipped".
  - Compare verdicts: "The sources support it / don't say it / contradict it".
  - "Discovery Card", never "Notebook card"; "Your note" for every note box.
  - Concept chips: "You discovered" / "Shown along the way"; "Suggested by Gospel Labs" stays on explanations Gospel Labs wrote.
- **Open decisions (owner's):** naming the maker on About; whether the end screen says "You finished" after skipped steps; the Map's place in the navigation; how the passage word-buttons read to screen readers.

## Brand Commitments

- Name "Gospel Labs", tagline "Search the scriptures. Know Him."; "Labs" refers to Alma 32:27–28, "an experiment upon my words".
- Independent study tool, not an official Church product, and must never pass for one; Settings says so.
- Never claims religious authority, grades testimony, or measures how spiritual anyone is. Nothing about faith, testimony or reflections is ever graded, and nobody is ranked. The daily puzzle may show today's result and a streak (with grace days, and "Hide my streak"); Connect with Christ, reflections and the Journal stay unscored. No points or leaderboards. (Changed in 4.0, the owner's decision of 2026-11-29.)
- **Copy voice (owner's rules):**
  - Never over-explain. Text must not repeat itself or describe a button next to the button, but must never confuse a 14–15-year-old on a phone.
  - Each reassurance lives in one place: privacy (tour step 6, Journal composer, Settings › Privacy and Backup, sidebar footer, reflection step); "Not graded" (tour step 1, reflection step, Character landing).
  - Keep "Optional" badges on fields. Autosave says "Saved".
  - Content edits never touch scripture, quotes, sources, review notes or doctrinal-review caveats: flag those to the owner instead.
- Copy changes are tested with the owner's persona panel before and after (a 3-second skimmer, an ESL reader, a seminary teacher, a UX writer, a first-run QA tester, a skeptical parent, a VoiceOver user, a daily user).

## Evidence on Hand

- Learner questions survey summarised in `docs/2.0/LEARNER_QUESTIONS.md`; no survey response is quoted in the app, and none should be.
- Doctrinal review notes in `docs/2.0/DOCTRINAL_REVIEW.md`; content guide in `docs/2.0/CONTENT_GUIDE.md`.
- Release reports in `docs/RELEASE_*.md` and the changelog in `src/content/changelog.json`.
- Public-domain paintings listed in `src/content/art.json` with credits.
- No user counts, testimonials, ratings or press exist. Do not invent any.

## Product Principles

1. **Christ first.** Words about Jesus Christ come before features.
2. **The learner discovers; Gospel Labs never concludes for them.** Every explanation says where it comes from.
3. **Nobody gets stuck, nothing is punished.** Hints, "Skip this step" and "Show me the answer" are always there; nothing about faith is graded.
4. **Say it once.** Each reassurance has one home; no text explains the control beside it.
5. **Private by construction.** Nothing leaves the device unless the learner exports it.

## Accessibility & Inclusion

- WCAG 2.2 AA in every theme, keyboard operable throughout, screen-reader labels and announcements, reduced motion respected, touch targets at least 44px.
- Readable for ESL readers and young teens; sentence-case labels (no capitals read letter by letter).
