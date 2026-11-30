/**
 * The daily puzzle's content: one Zod schema for every puzzle type. Each
 * puzzle has the same frame (id, date, type, difficulty, explanation,
 * context, references, reflection, related study, review status, and the
 * sources it shows) plus a `content` and an `answer` whose shape depends on
 * its type. Adding a type means adding a schema entry here, a checker in
 * this folder, and a component in src/components/daily/.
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
import { containsLonger, countWord, mentions } from "./words";

export const DAILY_TYPES = ["who-am-i", "verse-wordle"] as const;
export type DailyType = (typeof DAILY_TYPES)[number];

/** What learners see. "Verse Wordle" is only the type's id: the puzzle has its own name and look. */
export const DAILY_TYPE_LABELS: Record<DailyType, string> = {
  "who-am-i": "Who am I?",
  "verse-wordle": "Missing word",
};

/** About how long each type takes, for the Home card. */
export const DAILY_TYPE_MINUTES: Record<DailyType, number> = {
  "who-am-i": 3,
  "verse-wordle": 4,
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

/** Missing word: a real verse with one five-letter word hidden; each wrong guess opens one more verse around it. */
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
  }),
  answer: z.strictObject({
    word: z.string().regex(/^[a-z]{5}$/, { error: "Five lowercase letters" }),
  }),
});

/** A daily puzzle is a puzzle on a date: the local calendar date it is today's puzzle on. */
const dated = { date: dateKeySchema };
export const whoAmISchema = whoAmIPuzzleSchema.extend(dated);
export const verseWordleSchema = verseWordlePuzzleSchema.extend(dated);

const puzzleUnion = z.discriminatedUnion("type", [whoAmISchema, verseWordleSchema]);
const undatedPuzzleUnion = z.discriminatedUnion("type", [whoAmIPuzzleSchema, verseWordlePuzzleSchema]);

/** A puzzle of either type, without a date: what the games, the result screen and puzzle packs need. */
export type WhoAmIPuzzle = z.infer<typeof whoAmIPuzzleSchema>;
export type VerseWordlePuzzle = z.infer<typeof verseWordlePuzzleSchema>;
export type Puzzle = WhoAmIPuzzle | VerseWordlePuzzle;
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

/** The checks across a puzzle's fields, shared by daily puzzles and puzzle packs; `prefix` starts every source id. */
const puzzleChecks = (prefix: string) => (puzzle: Puzzle, ctx: z.RefinementCtx) => {
  const sources = new Map(puzzle.sources.map((source) => [source.id, source]));
  if (sources.size !== puzzle.sources.length) ctx.addIssue({ code: "custom", path: ["sources"], message: "Source ids must be unique" });
  puzzle.sources.forEach((source, index) => {
    if (!source.id.startsWith(prefix)) ctx.addIssue({ code: "custom", path: ["sources", index, "id"], message: `Source ids here start with "${prefix}"` });
  });
  const used = [
    ...puzzle.references.map((id, index) => ({ id, path: ["references", index] })),
    ...(puzzle.type === "who-am-i"
      ? puzzle.content.clues.map((clue, index) => ({ id: clue.sourceId, path: ["content", "clues", index, "sourceId"] }))
      : [{ id: puzzle.content.sourceId, path: ["content", "sourceId"] }]),
  ];
  for (const { id, path } of used) {
    if (!sources.has(id)) ctx.addIssue({ code: "custom", path, message: `Unknown source "${id}"` });
  }
  const issues = puzzle.type === "who-am-i" ? whoAmIIssues(puzzle, sources) : wordleIssues(puzzle, sources);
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
