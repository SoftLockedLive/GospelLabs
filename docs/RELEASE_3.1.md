# Gospel Labs 3.1

A **minor** release under [VERSIONING.md](VERSIONING.md): app text and study content change together. The goal is less to read. AI-written apps over-explain, with helper lines that describe the button beside them and the same reassurance on every screen. Learners are 14–15 and on phones, so every line has to earn its place, but nobody should be left confused.

**Live since October 29, 2026, about 00:03 MDT:** commit `c01539f`, tag `v3.1.0.0`, build `20261029060253`. The owner reviewed the first pass's before/after screenshots, asked for more trimming, and approved deploying once the second pass was tested.

## How the text was chosen

Two passes, each checked by testers with different points of view, reading at different depths:

1. **First pass.** Six agents audited every screen, and the owner reviewed before/after phone screenshots of 31 screens and approved the result.
2. **Second pass.** Eight testers read the first pass's build, each in a persona:
   - a 14-year-old who gives each screen three seconds;
   - a 15-year-old for whom English is a second language;
   - a seminary teacher checking the content and its doctrine;
   - a senior UX writer sweeping every string in the code;
   - a QA tester on a brand-new profile;
   - a skeptical parent;
   - a VoiceOver user;
   - a two-month daily user.

   Their findings were merged: a cut was made when the screen still said the same thing elsewhere, and a line stayed when any tester needed it. The same eight then reviewed the new build. That caught two content slips and one screen-reader regression, which were fixed before release.

Scripture, quotations, sources, review notes, doctrinal caveats, safety text and data-loss warnings are unchanged, except where noted under Content below.

## What changed

### Rules
- **Each reassurance lives in one place.**
  - Privacy: tour step 6, the Journal composer, Settings › Privacy and Backup, the sidebar/More footer, and the reflection step.
  - "Not graded": tour step 1, the reflection step, the Character landing, and the research Challenges intro.
  - Form fields keep their "Optional" badge.
  - Autosave just says "Saved". A blank research project says "Saves when you start typing".
- **Names:**
  - **My research** and **research project** (it was "My Library" and "research notebook"), so it isn't confused with the Notebook; **Key points** (stored as claims).
  - "Show me the answer" and "Skip this step" (it was "Continue anyway"); a skipped step is "skipped" everywhere.
  - Compare verdicts: "The sources support it / don't say it / contradict it".
  - "Activities" on Character pages, and "Discovery Card" everywhere (never "Notebook card").
  - "Your note" for every note box.
  - Concepts a learner didn't work out are "Shown along the way". "Suggested by Gospel Labs" stays on explanations Gospel Labs wrote.
- Routes, storage keys and data fields are unchanged.

### App
- **Home:**
  - A brand-new visitor's first screen shows the title and the Start button. The welcome card, now shorter, sits below the first study.
  - The Quick/Deep helper line is gone.
  - What's new loses its version line and highlight list.
- **Wrong answers:**
  - One callout ("Not yet. Try another answer."), plus the option's own feedback.
  - Gone: "Look again at the evidence." and "Change your answer, then check again."
  - Find It no longer adds a line per wrong phrase.
- **Clues:** "0 of 4 opened" and "Open every clue to answer." (it was "examined").
- **Screen readers:**
  - Nothing is announced twice: step position ("current"), a source's reference in its link, the side-question landmark.
  - Match buttons name their item, and the card's Delete button names what it deletes.
- **Map:** the description and the second List link are gone. The note on a "rests on" link now correctly says "The question beneath this investigation."
- **My research:** a project with no title is named by its question.
- **Fix:** a first visit straight to Connect, a passage or an attribute no longer shows "What's new in 3.1". Opening those pages records a visit at once, and that record made the device look like a returning 2.0 learner's. Records made during the current page load no longer count (`earlierExplorations` in `src/lib/release-state.ts`).
- **Link previews:** Open Graph and Twitter tags, plus `src/app/opengraph-image.png`, so shared links show a card.

### Content
- **236 trims in the eight investigations in the first pass, and about 60 more in the second, now including the Explorer passages and Character attributes.** They remove lines that repeat the prompt, the correct option or the step insight on the same screen; "Many people wonder…" openers; and sort prompts that spell out their bins.
- **Match explanations** explain the leftover card instead of re-listing every match.
- **Recognizing the Spirit** reads more simply, for example "a strong feeling you can't miss" and "weak and easy to ignore".
- **One by One:** the intro's preview of the three questions is gone (owner-approved).
- **Restored after the first pass cut too much:**
  - Families Beyond the Veil again says that spirits in prison "may progress as they learn gospel principles and follow them";
  - three spots a first-pass cut left wrong are fixed: "this same comparison" (now "question"), "Sort each line." (three cards aren't lines; now "item"), and "This branch" (now "This side question").
- Quick estimates for Christ at the Center and Fear God, Friend are 10 minutes.

## Checks
- typecheck, lint, 1,502 unit tests, and `npm run verify:study`: 351 sources, 2,648 quotations, 0 failures.
- 249 browser tests (3 skipped), on Brave headless.
- Across the 31 shot screens, about 5,300 px less scrolling than 3.0, or about six phone screens.
