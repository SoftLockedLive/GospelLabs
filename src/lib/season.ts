/**
 * The Christmas look (4.5): from December 1 to January 6, by the learner's own local date, Home's puzzle card
 * gets a small star in the warm `season` colour (globals.css, all four themes). Nothing else changes, and
 * outside those dates nothing shows at all.
 */

/** True from December 1 through January 6 (Epiphany), inclusive, on the device's local calendar. */
export function isChristmasSeason(date: Date): boolean {
  const month = date.getMonth();
  const day = date.getDate();
  return month === 11 || (month === 0 && day <= 6);
}
