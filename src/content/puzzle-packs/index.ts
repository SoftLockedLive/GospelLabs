/**
 * Every puzzle pack (4.4): puzzles to play any time from Study › Puzzles. Add new files here; the file name is the
 * pack's id. Validated in src/lib/puzzle-packs.ts.
 */
import miraclesOfJesus from "./miracles-of-jesus.json";
import bookOfMormonProphets from "./book-of-mormon-prophets.json";
import christmas from "./christmas.json";

export const PUZZLE_PACK_FILES: Record<string, unknown> = {
  "miracles-of-jesus": miraclesOfJesus,
  "book-of-mormon-prophets": bookOfMormonProphets,
  christmas,
};
