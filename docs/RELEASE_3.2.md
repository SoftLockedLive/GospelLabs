# Gospel Labs 3.2

A **minor** release under [VERSIONING.md](VERSIONING.md): app and study content change together. The Discovery Map is rebuilt around Jesus Christ, Connect with Christ sessions give more time with scripture, and a first-time-learner audit fixed several small points of confusion.

## What changed

### Discovery Map
- **Jesus Christ at the center.** Four fixed branches grow from Him:
  - His word: scriptures.
  - His character: attributes.
  - What He taught: concepts and vocabulary.
  - Your questions: questions and investigations.
  
  Each branch fills rings outward in the order things were found, so the earliest discoveries sit nearest Him. A new discovery never moves an old one. The layout is in `src/domain/study/christ-map.ts` and replaces the force layout.
- **Always a way back.** A "Jesus Christ" button stays on the Map and points toward Him when He's out of view. On a keyboard, Tab lands on Him first, and Home returns to Him.
- **Where am I.** Every item's details start with a trail, "Jesus Christ › His word", and each part opens that place. Tapping the center or a branch opens its own panel, which lists what's there. An empty branch says where to find things for it.
- **Kept in step.** The List view and the screen-reader names follow the same structure.
- **Removed.** The kind filters, because the branches do that job now.
- **No data change.** Saved Discovery Cards and personal connections are untouched.
- **At scale.** About 60 discoveries still show without crowding. At rest, connection lines show only when there are 16 or fewer, and labels appear once you zoom in.

### Connect with Christ
- **Two new parts, after the scripture:**
  - **Phrase by phrase:** two to four phrases from the passage, one at a time, each with a short question.
  - **Another witness:** a second short scripture, labeled "Suggested by Gospel Labs".
- **Length.** Sessions run about 8–10 unhurried minutes, up from 5–7. They're timed with `connectMinutes` in `src/domain/study/connect.ts`.
- **Schema and registry.** New optional fields `phrases` and `witness`; ponder questions go up to 4, notice to 6, insights to 5. The registry checks:
  - that each phrase appears word for word in its verse;
  - that a ready session has two to four phrases and a witness from a different passage.
- **The 15 existing sessions:** additions only (phrases, a witness and its source, and one extra ponder question in "A High Priest Who Understands"). None of their text, scripture or sources changed.
- **15 new sessions are drafts.** Learners don't see them in this release. They're for the owner's doctrinal review, and will ship as a content update once approved.
- "Today's pick" labels the day's suggested format. The save line names the session.

### Small fixes from the first-time-learner audit
- The last investigation step's button says "Save your Discovery Card", and the finished screen names the Discovery Card.
- Investigation cards give each length its own step count.
- "Your note" on Discovery Cards and discovery-trail steps, as everywhere else.
- Question Bank: one "Random question" button.
- Journal: the filter for entries written there is "Written here".
- Scripture Explorer's save box: fewer lines.
- The difficulty suggestion no longer promises "next steps".

## Checks
- typecheck, lint, 1,517 unit tests, `npm run verify:study` (0 failures).
- Browser tests on Brave headless.
