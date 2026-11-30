# Gospel Labs 2.0 — Content guide

How to write investigations, Character of Christ attributes, Scripture Explorer
passages, and Connect with Christ sessions. The schema is in
`src/domain/study/content-schema.ts`; a small complete example is
`SAMPLE_INVESTIGATION` in `src/domain/study/test-fixtures.ts`.

## Accuracy and doctrinal integrity (non-negotiable)

1. **Never invent** scripture text, quotations, citations, doctrinal claims, or
   historical facts. If you can't verify it, leave it out or flag it.
2. **Copy, don't type.** Verse text: `node scripts/scripture.mjs verses "<url with id=pX-pY>"`.
   Check a quotation: `node scripts/scripture.mjs find "<url>" "<words>"`.
   Check a link: `node scripts/scripture.mjs title "<url>"` (the canonical URL must equal the request).
3. **Run `npm run verify:study`** before calling content done. Every source,
   verse, excerpt, and quotation must pass.
4. **Keep layers distinct**, and label them with the source `kind`:
   - `scripture` — the standard works (Bible, Book of Mormon, D&C, Pearl of Great Price).
   - `official` — Church-published resources: Gospel Topics, Guide to the Scriptures,
     Bible Dictionary, manuals (e.g. *Preach My Gospel*), proclamations, *The Living Christ*.
   - `speaker` — an individual's talk: General Conference, BYU devotionals. Present as
     "Elder X taught…", not as scripture.
   - `scholarly` — historical or scholarly analysis (use sparingly; prefer Church History
     Topics and the Joseph Smith Papers, which are official).
   - Text the app writes (`insight`, `explanation`, `discovery.summary`) is shown as
     "Suggested by Gospel Labs". Write it as careful observation of the sources
     ("Alma says…", "These verses suggest…"), not as authoritative pronouncement.
5. **State only what sources state.** Where scripture is silent (e.g. *how* the
   Atonement reaches each person), say so plainly. Compare Perspectives activities
   are the place to practice telling "supported" from "goes beyond".
6. **Flag for review** in `review.notes` anything that is interpretive, debated,
   sensitive, or depends on a speaker rather than scripture or official sources.
   Use `review.status: "needs-review"` if any note concerns doctrine itself.
7. **Short quotations only.** Up to 12 verses per scripture source; excerpts from
   talks ≤ ~60 words. Link to the original for everything else.
8. **Links:** Church content must use `https://www.churchofjesuschrist.org/study/...?lang=eng`
   (scripture links with `&id=pX-pY#pX`). BYU speeches: `https://speeches.byu.edu/talks/...`.
9. **Reverence.** Write about the Father, the Son, and the Holy Ghost with care.
   Never imply the app can measure faith, worthiness, or spiritual experiences.
   Never ask learners to report feelings. Reflection is always optional.
10. **Learner privacy.** Never quote or closely paraphrase the learner survey, and never describe an
    individual response ("A learner asked…"). Pose questions in general terms ("Many people wonder…").
    `commonQuestions` lists 1–3 such general questions. `npm run verify:study` fails on any survey text.

## Writing activities that require thinking

Each core step needs four activities (easy / medium / hard / complex) that ask
for **different kinds of reasoning**, not more of the same:

| Level | Reasoning | Good activity types |
| --- | --- | --- |
| Easy | Recognize and identify | `highlight`, `sort`, simple `vocab-match`, `evidence-connect` with clear pairs |
| Medium | Explain and connect | `evidence-connect`, `scripture-connect`, `clue`, `vocab-match` with examples |
| Hard | Compare, analyze, apply | `compare` (supported / goes beyond / contradicted), `scripture-connect`, `clue` with subtle options |
| Complex | Synthesize sources, weigh nuance | `build-principle` across several sources, `compare` with nuanced perspectives, multi-question `scripture-connect` |

- Rotate activity types across steps; don't repeat one type throughout.
- Distractors must be plausible and teach something when chosen (`feedback`/`clue`
  points back to the evidence without giving the answer away).
- `hints`: 2–3, each clearer than the last; the last nearly gives it away. A reference to a
  verse the step shows ("Luke 13:2", or a source's label) becomes a link that opens it, marked;
  so do references in `feedback` and `clue`.
- A step's `intro` is folded below its activity: the question comes first, so the activity must
  make sense without it.
- `explanation`: why the answer is right, citing the evidence.
- Avoid trivia (verse numbers, names) unless it matters for understanding.
- Avoid long typing. Use a `reflect` activity (always optional) for personal application.
- Highlight `chunks` must join (with single spaces) to the exact verse text. Split
  at natural phrase boundaries (commas, semicolons).

## Map connections

Add `connections` to steps for the relationships the step demonstrates. Prefer
few, meaningful edges (2–4 per step at most). Each cites its sources and has a
one-sentence `note`. Don't add connections just to grow the graph.

## Structure of a strong investigation

1. **Question** (phase `question`): open with the learner's question; maybe a quick
   `sort` or `compare` of common assumptions.
2. **Evidence** (`evidence`): 1–2 steps closely reading key passages.
3. **Discovery** (`discover`): connect passages and teachings; build the principle.
4. **Understanding** (`understand`): apply or synthesize; end with an optional reflection
   pointing to Jesus Christ.
5. **Branches**: 1–3 side questions learners actually asked (from the survey family),
   each 1–2 steps, offered at the step where they arise.
6. **Discovery summary**: what the evidence shows, key ideas, how it points to Christ,
   and honest open questions.

**Connect with Christ:** in a See Christ session, tie each `notice` detail to the phrase it
speaks of (`{ "text", "verse", "phrase" }`, the phrase exactly as it appears in that verse), so
it opens by tapping the phrase. A detail that quotes nothing in the passage stays a plain string
and waits under "Go deeper".

A session is shown as a **moment** of about five minutes: its painting (`connect:<id>` in
`src/content/art.json`, only where a painting there fits), title, setting, passage, then what its
`moment` names: the first `phrases` (each with its prompt), the witness if `"witness": true`, and the
first `questions` of `ponder` (without `moment`, one phrase and one question). Everything else
(insights, untied details, the remaining phrases, witness and questions) is folded under "Go deeper",
so put the strongest phrase and question first. Set `moment` so `npm run times` shows 4:30–6:00 (a
test keeps every moment in `CONNECT_MINUTES_RANGE`); a moment that's still short needs another real
phrase or question, never longer prose.

**Seasonal series** (4.5): a few moments read in order, offered first during their season. They're listed by id in
`src/domain/study/connect-series.ts` (the Christmas series, Dec 1–Jan 6 by local date); their sessions are ordinary
sessions in `sessions.json` and stay in their own format's rotation all year. A series' moments may share a chapter.

**Review status:** every item has `reviewStatus`: `ai-draft` (written with AI, not yet read by
the owner), `ceo-reviewed`, or `leader-reviewed`. It is never shown to learners. Anything
written or rewritten with AI goes in as `ai-draft`. The owner reviews drafts in the local content editor
(`npm run editor`; see the README).

**One path** (since 4.3): every step in `steps` is on it, and a study should take about
15 minutes (a test keeps each estimate within `STUDY_MINUTES_RANGE`, 12–18). There's no
quick or deep version. Every main-path step of a ready investigation needs an activity for
each difficulty (or one shared reflection). Minutes aren't written in the file: they're
worked out from the content (`src/domain/study/time-estimates.ts`). Run `npm run times`
after changing steps.

**Taking a step off the path:** remove it from `steps`, raise `contentVersion`, and add it to
`retiredSteps` with its title and `resumeAt`, the nearest earlier step still on the path.
Saved progress on it picks up there, and a note written on it keeps that title in the
Journal. Move any `branchIds` it offered to a step that stays. Leave its `review` notes.

## Daily puzzle types: Verse detective and Groups of three (4.5)

Every daily puzzle (`src/content/daily/puzzles.json`, and pack puzzles without the `date`) has the shared frame:
`type`, `id`, `date`, `difficulty`, `title` (never gives the answer away), `context`, `explanation`, `references` (1–2
source ids shown with the answer), optional `reflection` and `related`, `concepts`, `sources` (ids start with
`daily-`, or `pack-` in a pack), `reviewStatus` (`ai-draft`) and `review.notes`. The type adds `content` (what's shown
while it's played) and `answer`. Two worked examples of each new type are in
`src/domain/daily/fixtures/puzzle-types.json`. Which type each weekday gets is `src/content/daily/schedule.json`
(`"wednesday": "verse-detective"`, `"friday": "connections"`, or a date under `overrides`).

**Verse detective** (`"type": "verse-detective"`): a paraphrase, then the real passage; tap the phrase it says.

```json
"content": {
  "paraphrase": "This happy news isn’t only for a few people. It’s for everyone.",
  "sourceId": "daily-luke-2-8-11",
  "phrases": [
    { "id": "field", "verse": 8, "phrase": "abiding in the field", "feedback": "That says where the shepherds were." },
    { "id": "tidings", "verse": 10, "phrase": "good tidings of great joy, which shall be to all people" }
  ]
},
"answer": { "phraseId": "tidings" }
```

- `sourceId`: a scripture source with 2–6 verses. `phrases`: 3–6 marked phrases (decoys and the answer), each copied
  exactly from its `verse`, found there only once, none overlapping. Decoys should be real, tempting phrases from the
  same passage; their optional `feedback` (≤ 200 characters) points back to the paraphrase and never names the answer.
- `paraphrase` (≤ 200): plain words for a 14-year-old; the build refuses one that quotes the answer phrase.
- The result shows the phrase's verse highlighted; history and the Discovery Card call it by that verse ("Luke 2:10").

**Groups of three** (`"type": "connections"`; learners see "Groups of three", never another game's name or colours):
nine tiles, three groups of three, each group with its verse.

```json
"content": {
  "tiles": [{ "id": "gold", "text": "Gold" }, { "id": "frankincense", "text": "Frankincense" }, "… nine in all"]
},
"answer": {
  "groups": [
    { "id": "gifts", "label": "Gifts the wise men brought", "tileIds": ["gold", "frankincense", "myrrh"], "sourceId": "daily-matt-2-11" },
    "… three in all"
  ]
}
```

- Exactly 9 `tiles` (text ≤ 32 characters, all different) and 3 `groups` of 3 `tileIds`; every tile is in exactly one
  group. Tile order on screen is shuffled the same way for everyone, so write them in any order.
- Each group's `sourceId` is a scripture source with verses, shown when the group is found. `label` (≤ 60) says what
  the three share. To keep it fair, the build refuses a tile named (as a whole word) in another group's verse, and a
  title that names a group. Read the nine aloud and check nothing else fits two groups: the build can't catch every
  overlap of meaning.
- `references` is still required (1–2 ids, usually one of the groups' sources); the result shows every group's verse.
- A pack puzzle may not reuse a daily puzzle's phrase (Verse detective) or the same three tiles as one of its groups.

## Puzzle packs (4.4)

`src/content/puzzle-packs/<id>.json`: `id`, `status`, `reviewStatus`, `title`, a one-line `description`, and 3–12
`puzzles`. Each puzzle is written exactly like a daily puzzle (`src/content/daily/puzzles.json`) but without a `date`,
and its source ids start with `pack-`. The build refuses a pack puzzle whose answer (the option, its names, or the
missing word) is any daily puzzle's answer, and a puzzle id a daily puzzle or another pack uses. Copy every verse with
`node scripts/scripture.mjs verses`. A clue's reference is shown while it's played, so a clue from a book named after
the answer (2 Nephi for Nephi) gives it away.

## Case files (4.4)

`src/content/case-files/<id>.json`: a `question`, a one-line `hook`, a `briefing`, 3–5 `evidence` items, `connect`,
`conclusion`, `concepts`, `discovery` (like an investigation's), `sources`, and `review`.

- Each evidence item is one scripture passage (`sourceId`, declared in the file's `sources`), a short `title` for the
  board, and a `compare` activity whose `sourceIds` is exactly that passage. Write 3–4 statements a careful reader can
  decide from the verses alone. Across the case, use all three verdicts, so “The sources don’t say it” is practiced.
- `connect` is an `evidence-connect` (each finding with its passage); `conclusion` is a `build-principle` whose
  distractors promise more, or less, than the passages do. Both cite only the evidence passages.
- Reuse a passage already in study content by copying its source exactly (shared sources must be identical).
- A case should take 10–15 minutes (`npm run times`; a test keeps each within `CASE_FILE_MINUTES_RANGE`).

Use methods of learning (Corbridge) where they fit: `academic` for close reading,
`analytical` for weighing evidence, `scientific` for "try it" invitations (e.g.
Alma 32), `divine` for prayerful reflection. Not every investigation needs all four.
