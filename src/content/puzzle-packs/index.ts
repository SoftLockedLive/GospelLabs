/**
 * Every puzzle pack (4.4): puzzles to play any time from Study › Puzzles. Add new files here; the file name is the
 * pack's id. Validated in src/lib/puzzle-packs.ts.
 */
import miraclesOfJesus from "./miracles-of-jesus.json";
import bookOfMormonProphets from "./book-of-mormon-prophets.json";
import christmas from "./christmas.json";
import parables from "./parables.json";
import oldTestamentHeroes from "./old-testament-heroes.json";
import womenOfTheScriptures from "./women-of-the-scriptures.json";
import theRestoration from "./the-restoration.json";

export const PUZZLE_PACK_FILES: Record<string, unknown> = {
  "miracles-of-jesus": miraclesOfJesus,
  "book-of-mormon-prophets": bookOfMormonProphets,
  christmas,
  parables,
  "old-testament-heroes": oldTestamentHeroes,
  "women-of-the-scriptures": womenOfTheScriptures,
  "the-restoration": theRestoration,
};
