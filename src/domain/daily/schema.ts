/**
 * The daily puzzle's content: one Zod schema for every puzzle type. Each
 * puzzle has the same frame (id, date, type, difficulty, explanation,
 * context, references, reflection, related study, review status, and the
 * sources it shows) plus a `content` and an `answer` whose shape depends on
 * its type. Adding a type means adding a schema entry here, a checker in
 * this folder, and a component in src/components/daily/ (wired up in
 * puzzle-game.tsx), plus its result, share line and best (results.ts,
 * share.ts, streak.ts).
 *
 * Accuracy rules, as in all Gospel Labs content (see content-schema.ts):
 * every verse is copied word for word from the linked edition and checked by
 * `npm run verify:study`; nothing in a puzzle changes scripture. A puzzle may
 * hide a word while it is played, but always shows the verse whole at the end.
 */
import { z } from "zod";
import { reviewStatusSchema } from "../review-status";
import { contentIdSchema, sourceSchema, type Source } from "../study/content-schema";
import { isDateKey } from "./date";
import { containsLonger, countWord, meaningfulWords, mentions, mentionsAnyForm, plainLetters, sameOrPlural, sharesRun, verseTokens } from "./words";

export const DAILY_TYPES = ["who-am-i", "verse-wordle", "verse-detective", "connections", "escape-room"] as const;
export type DailyType = (typeof DAILY_TYPES)[number];

/**
 * What learners see. "Verse Wordle" and "connections" are only the types' ids: each puzzle has its own name
 * and look (never another game's name or colours).
 */
export const DAILY_TYPE_LABELS: Record<DailyType, string> = {
  "who-am-i": "Who am I?",
  "verse-wordle": "Mystery word",
  "verse-detective": "Verse detective",
  connections: "Groups of three",
  "escape-room": "Escape room",
};

/** About how long each type takes, for the Home card. */
export const DAILY_TYPE_MINUTES: Record<DailyType, number> = {
  "who-am-i": 3,
  "verse-wordle": 4,
  "verse-detective": 3,
  connections: 4,
  "escape-room": 8,
};

export const DAILY_DIFFICULTIES = ["easy", "medium", "hard"] as const;
export type DailyDifficulty = (typeof DAILY_DIFFICULTIES)[number];


export const dateKeySchema = z.string().refine(isDateKey, { error: 'Must be a date written "YYYY-MM-DD"' });

const text = (max: number) => z.string().trim().min(1, { error: "Must not be empty" }).max(max);

/** The fields every puzzle has, daily or in a puzzle pack (4.4). A daily puzzle adds its `date`. */
const frame = {
  id: contentIdSchema,
  difficulty: z.enum(DAILY_DIFFICULTIES),
  /** A short line for the Home card and history that doesn't give the answer away, e.g. "A New Testament person". */
  title: text(60),
  /** Where and when, in a sentence or two. Shown with the explanation as one paragraph. */
  context: text(320),
  /** Why the answer matters, in plain words for a 14-year-old. Labeled as suggested by Gospel Labs. */
  explanation: text(420),
  /** The sources shown with the answer (verse text and the Church link), by id. */
  references: z.array(contentIdSchema).min(1).max(2),
  /** One optional question to think about. Never answered to anyone. */
  reflection: text(200).optional(),
  /** "Keep going": one short related step. Without it, one is chosen by shared concepts. */
  related: z.strictObject({ kind: z.enum(["passage", "connect"]), id: contentIdSchema }).optional(),
  /** Concepts from concepts.json the puzzle touches. */
  concepts: z.array(contentIdSchema).max(4).default([]),
  /** Every source the puzzle shows, declared inline like other content. Ids start with "daily-". */
  sources: z.array(sourceSchema).min(1).max(8),
  /** Who has read it (shared with all curated content; see review-status.ts). Every puzzle starts as "ai-draft". */
  reviewStatus: reviewStatusSchema,
  /** Doctrinal review notes: anything the owner should check (interpretive choices, sensitive topics). */
  review: z.strictObject({
    notes: z.array(text(500)).default([]),
  }),
};

const optionSchema = z.strictObject({
  id: contentIdSchema,
  text: text(80),
  /** Shown when this option is guessed: points back to the clues, never names the answer. */
  feedback: text(200).optional(),
});

/** Who am I?: clues from hardest to easiest, each a verse to read, then pick who (or what) it is. */
export const whoAmIPuzzleSchema = z.strictObject({
  type: z.literal("who-am-i"),
  ...frame,
  content: z.strictObject({
    category: z.enum(["person", "place", "event", "object"]),
    /** "Who is it?", "What happened?" */
    prompt: text(80),
    clues: z
      .array(
        z.strictObject({
          id: contentIdSchema,
          /** A scripture source with verses: the clue is the verse itself. */
          sourceId: contentIdSchema,
          /** Optional framing before the verse ("Someone's brothers say:"). Never names the answer. */
          lead: text(160).optional(),
        }),
      )
      .min(3)
      .max(5),
    options: z.array(optionSchema).min(3).max(5),
  }),
  answer: z.strictObject({
    optionId: contentIdSchema,
    /** Words that would give the answer away; no clue may contain them. */
    names: z.array(text(60)).min(1),
  }),
});

/**
 * Mystery word (4.10; "Missing word" before): guess a five-letter word with nothing but the letters' marks. The verse it
 * comes from, with the word hidden, is the hint; after the hint each wrong guess opens one more verse around it.
 */
export const verseWordlePuzzleSchema = z.strictObject({
  type: z.literal("verse-wordle"),
  ...frame,
  content: z.strictObject({
    /** A scripture source whose verses hold the verse and the passage around it. */
    sourceId: contentIdSchema,
    /** The verse with the hidden word. */
    verse: z.number().int().positive(),
    /** Verses of the passage opened one per wrong guess, in this order. None may contain the word. */
    reveal: z.array(z.number().int().positive()).max(5),
    /** How the word points to Jesus Christ: the payoff, shown with the answer. Every daily word from 2026-12-05 has one. */
    connection: text(220).optional(),
  }),
  answer: z.strictObject({
    word: z.string().regex(/^[a-z]{5}$/, { error: "Five lowercase letters" }),
  }),
});

/** How many verses a Verse detective passage has: enough to search, short enough for a phone. */
export const DETECTIVE_VERSES = { min: 2, max: 6 } as const;

/**
 * Verse detective (4.5): a paraphrase in plain words, then the real passage with a few phrases marked; tap the
 * one the paraphrase says. A wrong tap rules that phrase out. The reward is needing fewer taps, shown as dots.
 * Every marked phrase is in its verse exactly once, as written, and none overlap (the same rule as the details
 * marked in a See Christ moment).
 */
export const verseDetectivePuzzleSchema = z.strictObject({
  type: z.literal("verse-detective"),
  ...frame,
  content: z.strictObject({
    /** The paraphrase: what one phrase says, in plain words for a 14-year-old. Never quotes the phrase. */
    paraphrase: text(200),
    /** A scripture source with 2–6 verses: the passage to search. */
    sourceId: contentIdSchema,
    /** The phrases marked in the passage, 3–6 of them, one of them the answer. */
    phrases: z
      .array(
        z.strictObject({
          id: contentIdSchema,
          verse: z.number().int().positive(),
          /** Exactly as written in that verse. */
          phrase: text(160),
          /** Shown when this phrase is tapped and isn't the one: points back to the paraphrase, never gives the answer. */
          feedback: text(200).optional(),
        }),
      )
      .min(3)
      .max(6),
  }),
  answer: z.strictObject({
    /** The phrase the paraphrase says. */
    phraseId: contentIdSchema,
  }),
});

/** Groups of three (type id "connections", 4.5): nine tiles, three groups, each group's verse. */
export const CONNECTIONS_SHAPE = { groups: 3, size: 3 } as const;

/**
 * Groups of three: nine tiles (words, names or short phrases) to sort into three groups of three. Each group
 * cites the verse it comes from, shown when the group is found. To keep it fair, every tile belongs to exactly
 * one group, and no tile is named in another group's verse.
 */
export const connectionsPuzzleSchema = z.strictObject({
  type: z.literal("connections"),
  ...frame,
  content: z.strictObject({
    /** The nine tiles. Their order on screen is shuffled (the same for everyone), so it can be any order here. */
    tiles: z
      .array(z.strictObject({ id: contentIdSchema, text: text(32) }))
      .length(CONNECTIONS_SHAPE.groups * CONNECTIONS_SHAPE.size),
  }),
  answer: z.strictObject({
    groups: z
      .array(
        z.strictObject({
          id: contentIdSchema,
          /** What the three have in common, shown when it's found: "Gifts the wise men brought". */
          label: text(60),
          /** The group's three tiles, by id. */
          tileIds: z.array(contentIdSchema).length(CONNECTIONS_SHAPE.size),
          /** A scripture source with verses: where the group comes from. */
          sourceId: contentIdSchema,
        }),
      )
      .length(CONNECTIONS_SHAPE.groups),
  }),
});

export const ESCAPE_SCENES = ["den", "prison", "town", "ark"] as const;
export const ESCAPE_PROPS = ["scroll", "tablet", "chest", "window", "door", "lamp", "chains", "jar", "basket", "star", "stone"] as const;

/** Escape room (4.10): things to look at and locks to open (escape-room.ts). */
export const escapeRoomPuzzleSchema = z.strictObject({
  type: z.literal("escape-room"),
  ...frame,
  content: z.strictObject({
    scene: z.enum(ESCAPE_SCENES),
    /** Where you are and what you want, in a sentence or two. */
    intro: text(200),
    objects: z
      .array(
        z.strictObject({
          id: contentIdSchema,
          label: text(24),
          prop: z.enum(ESCAPE_PROPS),
          /** Its middle in the room, in percent. */
          x: z.number().min(12).max(88),
          y: z.number().min(12).max(88),
          /** What it says, beside or instead of a verse. Line breaks are kept. */
          note: text(300).optional(),
          sourceId: contentIdSchema.optional(),
          /** The lock on it. */
          lockId: contentIdSchema.optional(),
          /** Hidden until this lock is open. */
          after: contentIdSchema.optional(),
        }),
      )
      .min(4)
      .max(9),
    locks: z
      .array(
        z.strictObject({
          id: contentIdSchema,
          kind: z.enum(["code", "word", "order"]),
          prompt: text(160),
          /** "order" locks: the things to put in order, listed in another order. */
          items: z.array(z.strictObject({ id: contentIdSchema, text: text(48) })).min(3).max(6).optional(),
          /** Each says more than the one before; the last all but opens it. */
          hints: z.array(text(200)).min(2).max(3),
          /** What happens when it opens. */
          opened: text(160),
          /** Why that was the answer, shown on the result. */
          solution: text(200),
        }),
      )
      .min(2)
      .max(5),
  }),
  answer: z.strictObject({
    /** What opens each lock: digits, lowercase letters, or item ids, one by one. */
    locks: z.array(z.strictObject({ id: contentIdSchema, sequence: z.array(z.string().min(1)).min(3).max(8) })).min(2),
  }),
});

/** A daily puzzle is a puzzle on a date: the local calendar date it is today's puzzle on. */
const dated = { date: dateKeySchema };
export const whoAmISchema = whoAmIPuzzleSchema.extend(dated);
export const verseWordleSchema = verseWordlePuzzleSchema.extend(dated);
export const verseDetectiveSchema = verseDetectivePuzzleSchema.extend(dated);
export const connectionsSchema = connectionsPuzzleSchema.extend(dated);

export const escapeRoomSchema = escapeRoomPuzzleSchema.extend(dated);

const puzzleUnion = z.discriminatedUnion("type", [whoAmISchema, verseWordleSchema, verseDetectiveSchema, connectionsSchema, escapeRoomSchema]);
const undatedPuzzleUnion = z.discriminatedUnion("type", [whoAmIPuzzleSchema, verseWordlePuzzleSchema, verseDetectivePuzzleSchema, connectionsPuzzleSchema, escapeRoomPuzzleSchema]);

/** A puzzle of any type, without a date: what the games, the result screen and puzzle packs need. */
export type WhoAmIPuzzle = z.infer<typeof whoAmIPuzzleSchema>;
export type VerseWordlePuzzle = z.infer<typeof verseWordlePuzzleSchema>;
export type VerseDetectivePuzzle = z.infer<typeof verseDetectivePuzzleSchema>;
export type ConnectionsPuzzle = z.infer<typeof connectionsPuzzleSchema>;
export type EscapeRoomPuzzle = z.infer<typeof escapeRoomPuzzleSchema>;
export type Puzzle = WhoAmIPuzzle | VerseWordlePuzzle | VerseDetectivePuzzle | ConnectionsPuzzle | EscapeRoomPuzzle;
/** A daily puzzle: a puzzle with its date. */
export type DailyPuzzle = z.infer<typeof puzzleUnion>;

type Issue = { path: (string | number)[]; message: string };

const versesOf = (source: Source | undefined) => source?.verses ?? [];

function whoAmIIssues(puzzle: WhoAmIPuzzle, sources: Map<string, Source>): Issue[] {
  const issues: Issue[] = [];
  const { clues, options } = puzzle.content;
  const optionIds = options.map((option) => option.id);
  if (new Set(optionIds).size !== optionIds.length) issues.push({ path: ["content", "options"], message: "Option ids must be unique" });
  if (!optionIds.includes(puzzle.answer.optionId)) issues.push({ path: ["answer", "optionId"], message: `"${puzzle.answer.optionId}" isn't an option` });
  clues.forEach((clue, index) => {
    const source = sources.get(clue.sourceId);
    if (!source) return;
    if (source.kind !== "scripture" || !source.verses?.length) {
      issues.push({ path: ["content", "clues", index, "sourceId"], message: "A clue must be a scripture source with verses" });
    }
    const shown = [clue.lead ?? "", ...versesOf(source).map((verse) => verse.text)].join(" ");
    for (const name of puzzle.answer.names) {
      if (mentions(shown, name)) issues.push({ path: ["content", "clues", index], message: `Clue gives the answer away: it says "${name}"` });
    }
  });
  for (const name of puzzle.answer.names) {
    if (mentions(puzzle.title, name)) issues.push({ path: ["title"], message: `The title gives the answer away: it says "${name}"` });
  }
  return issues;
}

function wordleIssues(puzzle: VerseWordlePuzzle, sources: Map<string, Source>): Issue[] {
  const issues: Issue[] = [];
  const { sourceId, verse, reveal } = puzzle.content;
  const source = sources.get(sourceId);
  if (!source) return issues;
  const verses = versesOf(source);
  const target = verses.find((item) => item.number === verse);
  if (!target) {
    issues.push({ path: ["content", "verse"], message: `Verse ${verse} isn't in ${sourceId}` });
    return issues;
  }
  const word = puzzle.answer.word;
  if (countWord(target.text, word) === 0) issues.push({ path: ["answer", "word"], message: `"${word}" isn't a word in verse ${verse}` });
  if (containsLonger(target.text, word)) issues.push({ path: ["answer", "word"], message: `Another word in verse ${verse} contains "${word}"` });
  if (new Set(reveal).size !== reveal.length) issues.push({ path: ["content", "reveal"], message: "Each verse can be opened only once" });
  reveal.forEach((number, index) => {
    const item = verses.find((candidate) => candidate.number === number);
    if (number === verse) issues.push({ path: ["content", "reveal", index], message: "The puzzle's own verse is always shown" });
    else if (!item) issues.push({ path: ["content", "reveal", index], message: `Verse ${number} isn't in ${sourceId}` });
    else if (item.text.toLowerCase().replace(/æ/g, "ae").replace(/[^a-z]/g, " ").includes(word)) {
      issues.push({ path: ["content", "reveal", index], message: `Verse ${number} contains "${word}"` });
    }
  });
  if (puzzle.title.toLowerCase().includes(word)) issues.push({ path: ["title"], message: `The title gives the word away` });
  return issues;
}

function detectiveIssues(puzzle: VerseDetectivePuzzle, sources: Map<string, Source>): Issue[] {
  const issues: Issue[] = [];
  const { sourceId, phrases, paraphrase } = puzzle.content;
  const ids = phrases.map((phrase) => phrase.id);
  if (new Set(ids).size !== ids.length) issues.push({ path: ["content", "phrases"], message: "Phrase ids must be unique" });
  const answer = phrases.find((phrase) => phrase.id === puzzle.answer.phraseId);
  if (!answer) issues.push({ path: ["answer", "phraseId"], message: `"${puzzle.answer.phraseId}" isn't a marked phrase` });
  const source = sources.get(sourceId);
  if (!source) return issues;
  const verses = versesOf(source);
  if (source.kind !== "scripture" || verses.length < DETECTIVE_VERSES.min || verses.length > DETECTIVE_VERSES.max) {
    issues.push({ path: ["content", "sourceId"], message: `The passage must be a scripture source with ${DETECTIVE_VERSES.min}–${DETECTIVE_VERSES.max} verses` });
  }
  const spans: { verse: number; start: number; end: number; index: number }[] = [];
  phrases.forEach((item, index) => {
    const text = verses.find((verse) => verse.number === item.verse)?.text;
    if (text === undefined) {
      issues.push({ path: ["content", "phrases", index, "verse"], message: `Verse ${item.verse} isn't in ${sourceId}` });
      return;
    }
    const start = text.indexOf(item.phrase);
    if (start < 0) issues.push({ path: ["content", "phrases", index, "phrase"], message: `"${item.phrase}" isn't in verse ${item.verse} exactly as written` });
    else if (text.indexOf(item.phrase, start + 1) >= 0) issues.push({ path: ["content", "phrases", index, "phrase"], message: `"${item.phrase}" is in verse ${item.verse} more than once` });
    else spans.push({ verse: item.verse, start, end: start + item.phrase.length, index });
  });
  for (const a of spans) {
    for (const b of spans) {
      if (a.index < b.index && a.verse === b.verse && a.start < b.end && b.start < a.end) {
        issues.push({ path: ["content", "phrases", b.index, "phrase"], message: `"${phrases[b.index].phrase}" overlaps another marked phrase in verse ${b.verse}` });
      }
    }
  }
  if (answer) {
    if (mentions(paraphrase, answer.phrase) || sharesRun(paraphrase, answer.phrase, 3)) {
      issues.push({ path: ["content", "paraphrase"], message: "The paraphrase quotes the answer (three or more words in a row): put it in other words" });
    }
    if (mentions(puzzle.title, answer.phrase)) issues.push({ path: ["title"], message: "The title gives the answer away" });
  }
  return issues;
}

function connectionsIssues(puzzle: ConnectionsPuzzle, sources: Map<string, Source>): Issue[] {
  const issues: Issue[] = [];
  const { tiles } = puzzle.content;
  const { groups } = puzzle.answer;
  const tileIds = tiles.map((tile) => tile.id);
  if (new Set(tileIds).size !== tileIds.length) issues.push({ path: ["content", "tiles"], message: "Tile ids must be unique" });
  const texts = tiles.map((tile) => plainLetters(tile.text));
  texts.forEach((text, index) => {
    if (texts.indexOf(text) !== index) issues.push({ path: ["content", "tiles", index, "text"], message: `Two tiles say "${tiles[index].text}"` });
  });
  const groupIds = groups.map((group) => group.id);
  if (new Set(groupIds).size !== groupIds.length) issues.push({ path: ["answer", "groups"], message: "Group ids must be unique" });
  // Every tile in exactly one group.
  const owner = new Map<string, number[]>();
  groups.forEach((group, groupIndex) =>
    group.tileIds.forEach((id, index) => {
      if (!tileIds.includes(id)) issues.push({ path: ["answer", "groups", groupIndex, "tileIds", index], message: `"${id}" isn't a tile` });
      owner.set(id, [...(owner.get(id) ?? []), groupIndex]);
    }),
  );
  tiles.forEach((tile, index) => {
    const count = owner.get(tile.id)?.length ?? 0;
    if (count === 0) issues.push({ path: ["content", "tiles", index], message: `"${tile.text}" isn't in any group` });
    if (count > 1) issues.push({ path: ["content", "tiles", index], message: `"${tile.text}" is in more than one group` });
  });
  // Each group cites a verse, and no tile is named in another group's verse (it could belong there too).
  const tileText = new Map(tiles.map((tile) => [tile.id, tile.text]));
  groups.forEach((group, groupIndex) => {
    const source = sources.get(group.sourceId);
    if (!source) return;
    if (source.kind !== "scripture" || !source.verses?.length) {
      issues.push({ path: ["answer", "groups", groupIndex, "sourceId"], message: "A group must cite a scripture source with verses" });
      return;
    }
    const shown = versesOf(source).map((verse) => verse.text).join(" ");
    groups.forEach((other, otherIndex) => {
      if (otherIndex === groupIndex) return;
      for (const id of other.tileIds) {
        const text = tileText.get(id);
        if (text && mentionsAnyForm(shown, text)) {
          issues.push({ path: ["answer", "groups", otherIndex, "tileIds"], message: `"${text}" could belong to "${group.label}" too: its verse says it` });
        }
      }
    });
    const titleWords = verseTokens(puzzle.title).map((token) => token.letters).filter(Boolean);
    const named = meaningfulWords(group.label).find((word) => titleWords.some((other) => sameOrPlural(other, word)));
    if (named) issues.push({ path: ["title"], message: `The title gives a group away: it says "${named}" from "${group.label}"` });
  });
  return issues;
}

function escapeIssues(puzzle: EscapeRoomPuzzle): Issue[] {
  const issues: Issue[] = [];
  const { objects, locks } = puzzle.content;
  const lockIds = locks.map((lock) => lock.id);
  if (new Set(lockIds).size !== lockIds.length) issues.push({ path: ["content", "locks"], message: "Lock ids must be unique" });
  if (new Set(objects.map((object) => object.id)).size !== objects.length) issues.push({ path: ["content", "objects"], message: "Object ids must be unique" });
  if (puzzle.answer.locks.map((lock) => lock.id).sort().join() !== [...lockIds].sort().join()) issues.push({ path: ["answer", "locks"], message: "Every lock needs exactly one answer" });
  objects.forEach((object, index) => {
    const path = ["content", "objects", index];
    if (!object.note && !object.sourceId && !object.lockId) issues.push({ path, message: "An object needs a note, a verse or a lock" });
    for (const id of [object.lockId, object.after]) if (id && !lockIds.includes(id)) issues.push({ path, message: `Unknown lock "${id}"` });
  });
  // Every lock can be reached: open whatever is in sight until nothing new appears.
  const open = new Set<string>();
  for (let grew = true; grew; ) {
    const next = objects.filter((object) => object.lockId && !open.has(object.lockId) && (!object.after || open.has(object.after)));
    next.forEach((object) => open.add(object.lockId!));
    grew = next.length > 0;
  }
  locks.forEach((lock, index) => {
    const path = ["content", "locks", index];
    if (!open.has(lock.id)) issues.push({ path, message: "This lock can't be reached" });
    const sequence = puzzle.answer.locks.find((item) => item.id === lock.id)?.sequence ?? [];
    if (lock.kind === "order") {
      const items = (lock.items ?? []).map((item) => item.id);
      if ([...items].sort().join() !== [...sequence].sort().join()) issues.push({ path, message: "The order must use every item once" });
      else if (items.join() === sequence.join()) issues.push({ path, message: "The items are listed in the answer's order" });
    } else if (!sequence.every((value) => (lock.kind === "code" ? /^[0-9]$/ : /^[a-z]$/).test(value))) {
      issues.push({ path, message: lock.kind === "code" ? "A code is single digits" : "A word is single lowercase letters" });
    }
  });
  return issues;
}

/** Every source id a puzzle uses while it's played, with where. */
function sourcesUsed(puzzle: Puzzle): { id: string; path: (string | number)[] }[] {
  switch (puzzle.type) {
    case "who-am-i":
      return puzzle.content.clues.map((clue, index) => ({ id: clue.sourceId, path: ["content", "clues", index, "sourceId"] }));
    case "verse-wordle":
    case "verse-detective":
      return [{ id: puzzle.content.sourceId, path: ["content", "sourceId"] }];
    case "connections":
      return puzzle.answer.groups.map((group, index) => ({ id: group.sourceId, path: ["answer", "groups", index, "sourceId"] }));
    case "escape-room":
      return puzzle.content.objects.flatMap((object, index) => (object.sourceId ? [{ id: object.sourceId, path: ["content", "objects", index, "sourceId"] }] : []));
  }
}

function typeIssues(puzzle: Puzzle, sources: Map<string, Source>): Issue[] {
  switch (puzzle.type) {
    case "who-am-i":
      return whoAmIIssues(puzzle, sources);
    case "verse-wordle":
      return wordleIssues(puzzle, sources);
    case "verse-detective":
      return detectiveIssues(puzzle, sources);
    case "connections":
      return connectionsIssues(puzzle, sources);
    case "escape-room":
      return escapeIssues(puzzle);
  }
}

/** The checks across a puzzle's fields, shared by daily puzzles and puzzle packs; `prefix` starts every source id. */
const puzzleChecks = (prefix: string) => (puzzle: Puzzle, ctx: z.RefinementCtx) => {
  const sources = new Map(puzzle.sources.map((source) => [source.id, source]));
  if (sources.size !== puzzle.sources.length) ctx.addIssue({ code: "custom", path: ["sources"], message: "Source ids must be unique" });
  puzzle.sources.forEach((source, index) => {
    if (!source.id.startsWith(prefix)) ctx.addIssue({ code: "custom", path: ["sources", index, "id"], message: `Source ids here start with "${prefix}"` });
  });
  const used = [...puzzle.references.map((id, index) => ({ id, path: ["references", index] })), ...sourcesUsed(puzzle)];
  for (const { id, path } of used) {
    if (!sources.has(id)) ctx.addIssue({ code: "custom", path, message: `Unknown source "${id}"` });
  }
  const issues = typeIssues(puzzle, sources);
  for (const issue of issues) ctx.addIssue({ code: "custom", ...issue });
};

/** One schema for every daily puzzle, with checks across its fields. Daily source ids start with "daily-". */
export const dailyPuzzleSchema = puzzleUnion.superRefine(puzzleChecks("daily-"));

/** A puzzle in a puzzle pack (4.4): a daily puzzle without a date. Its source ids start with "pack-". */
export const packPuzzleSchema = undatedPuzzleUnion.superRefine(puzzleChecks("pack-"));

/** The weekly rotation: weekday → type, with per-date overrides. Kept in src/content/daily/schedule.json. */
export const dailyScheduleSchema = z.strictObject({
  note: z.string().optional(),
  /** Puzzle #1's date. */
  startDate: dateKeySchema,
  weekdays: z.strictObject({
    sunday: z.enum(DAILY_TYPES),
    monday: z.enum(DAILY_TYPES),
    tuesday: z.enum(DAILY_TYPES),
    wednesday: z.enum(DAILY_TYPES),
    thursday: z.enum(DAILY_TYPES),
    friday: z.enum(DAILY_TYPES),
    saturday: z.enum(DAILY_TYPES),
  }),
  /** "2026-12-25": "who-am-i" */
  overrides: z.record(dateKeySchema, z.enum(DAILY_TYPES)).default({}),
});
export type DailySchedule = z.infer<typeof dailyScheduleSchema>;

export const dailyContentSchema = z.strictObject({
  note: z.string().optional(),
  puzzles: z.array(dailyPuzzleSchema),
});
