/**
 * Every case file (4.4). Add new files here; the file name is the case file's id. Validated with the rest of the
 * study content in src/domain/study/content-registry.ts.
 */
import whyParables from "./why-parables.json";
import moreThanOurSins from "./more-than-our-sins.json";
import whenTheBurdenStays from "./when-the-burden-stays.json";
import howDidTheyKnow from "./how-did-they-know.json";

export const CASE_FILES: Record<string, unknown> = {
  "why-parables": whyParables,
  "more-than-our-sins": moreThanOurSins,
  "when-the-burden-stays": whenTheBurdenStays,
  "how-did-they-know": howDidTheyKnow,
};
