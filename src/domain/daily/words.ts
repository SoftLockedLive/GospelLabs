/**
 * Words in verse text, for the missing-word puzzle and for checking that a
 * clue doesn't give its answer away. Comparison ignores case, punctuation,
 * and the æ ligature of the printed King James text ("Zacchæus").
 */

/** Lowercase letters only, with æ read as "ae". */
export const plainLetters = (text: string) =>
  text
    .toLowerCase()
    .replace(/æ/g, "ae")
    .replace(/œ/g, "oe")
    .replace(/[^a-z]/g, "");

export interface VerseToken {
  /** The text exactly as printed: a word with its punctuation, or the space between words. */
  text: string;
  /** The word's letters (empty for spaces). */
  letters: string;
}

/** The verse split into words and the spaces between them. Joined back, the tokens equal the text. */
export function verseTokens(text: string): VerseToken[] {
  return (text.match(/\s+|\S+/g) ?? []).map((part) => ({ text: part, letters: /\s/.test(part) ? "" : plainLetters(part) }));
}

/**
 * Splits a word token into what comes before the letters, the letters, and what comes after
 * ("—Trust," → ["—", "Trust", ","]), so a blank can replace just the word.
 */
export function splitWord(token: string): [string, string, string] {
  const match = /^([^\p{L}]*)([\p{L}’']*\p{L})?(.*)$/u.exec(token);
  if (!match || !match[2]) return [token, "", ""];
  return [match[1], match[2], match[3]];
}

/** How many words in `text` are exactly `word`. */
export const countWord = (text: string, word: string) => verseTokens(text).filter((token) => token.letters === word).length;

/** True if any word in `text` contains `word` without being it ("swelling" for "swell"). */
export const containsLonger = (text: string, word: string) =>
  verseTokens(text).some((token) => token.letters !== word && token.letters.includes(word));

/** True if `name` appears in `text`, ignoring case, punctuation, and spacing ("plates of brass"). */
export function mentions(text: string, name: string): boolean {
  const words = verseTokens(text)
    .map((token) => token.letters)
    .filter(Boolean);
  const target = name
    .split(/\s+/)
    .map(plainLetters)
    .filter(Boolean);
  if (target.length === 0) return false;
  for (let i = 0; i + target.length <= words.length; i++) {
    if (target.every((part, j) => words[i + j] === part || (j === target.length - 1 && words[i + j].startsWith(part)))) return true;
  }
  return false;
}

/** The same word, or one with an "s"/"es" plural ending ("shepherd" and "shepherds", "witness" and "witnesses"). */
export const sameOrPlural = (a: string, b: string) => a === b || a === `${b}s` || b === `${a}s` || a === `${b}es` || b === `${a}es`;

const plainWords = (text: string) =>
  verseTokens(text)
    .map((token) => token.letters)
    .filter(Boolean);

/** True if the words of `name` appear in `text` in order, as whole words, singular or plural. */
export function mentionsAnyForm(text: string, name: string): boolean {
  const words = plainWords(text);
  const target = name.split(/\s+/).map(plainLetters).filter(Boolean);
  if (target.length === 0) return false;
  for (let i = 0; i + target.length <= words.length; i++) if (target.every((part, j) => sameOrPlural(words[i + j], part))) return true;
  return false;
}

/** True if `text` repeats `run` or more words in a row from `phrase` ("great joy, which" from the phrase). */
export function sharesRun(text: string, phrase: string, run = 3): boolean {
  const words = plainWords(text);
  const source = plainWords(phrase);
  for (let i = 0; i + run <= source.length; i++) {
    const window = source.slice(i, i + run);
    for (let j = 0; j + run <= words.length; j++) if (window.every((part, k) => words[j + k] === part)) return true;
  }
  return false;
}

/** Small words that say nothing about a group on their own. */
const STOPWORDS = new Set(
  "a an and are as at be by did do for from had has he her his how i in is it its me my of on or our she so that the their them they this to was we were what when where which who whom why will with you your ye thy thee unto".split(" "),
);

/** The words of a label that carry its meaning: not stopwords, at least three letters. */
export const meaningfulWords = (label: string) => plainWords(label).filter((word) => word.length >= 3 && !STOPWORDS.has(word));
