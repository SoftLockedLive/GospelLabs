/**
 * Connect with Christ rotation. Formats rotate by day (See, Understand,
 * Reflect); within a format the session opened least recently comes first.
 * Nothing here counts sessions, measures time, or tracks streaks.
 */
import type { ConnectFormat, ConnectSession } from "./content-schema";
import { CONNECT_FORMATS, noticeText } from "./content-schema";

/** Whole days since 1970-01-01 in local time, so the format changes at local midnight. */
export function localDayIndex(date: Date): number {
  return Math.floor((date.getTime() - date.getTimezoneOffset() * 60_000) / 86_400_000);
}

export function formatForDay(date: Date): ConnectFormat {
  return CONNECT_FORMATS[localDayIndex(date) % CONNECT_FORMATS.length];
}

/**
 * The session to offer. `lastOpened` maps session id → ISO time it was last
 * opened (from explorations). Never-opened sessions come first, in an order
 * that shifts by day so the first session isn't always the same. If every
 * session in the format is excluded, the excluded one is returned; callers
 * offering "a different one" should check for that.
 */
export function pickConnectSession<T extends Pick<ConnectSession, "id" | "format">>(
  sessions: readonly T[],
  options: { date: Date; format?: ConnectFormat; lastOpened?: ReadonlyMap<string, string>; exclude?: string },
): T | undefined {
  const format = options.format ?? formatForDay(options.date);
  const candidates = sessions.filter((session) => session.format === format && session.id !== options.exclude);
  if (candidates.length === 0) return sessions.find((session) => session.format === format);
  const day = localDayIndex(options.date);
  const offset = day % candidates.length;
  const rotated = [...candidates.slice(offset), ...candidates.slice(0, offset)];
  const opened = (session: T) => options.lastOpened?.get(session.id);
  return [...rotated].sort((a, b) => {
    const ta = opened(a);
    const tb = opened(b);
    if (!ta && !tb) return 0;
    if (!ta) return -1;
    if (!tb) return 1;
    return Date.parse(ta) - Date.parse(tb);
  })[0];
}

/**
 * How long a session takes when read the way it asks to be read: unhurried, at 120 words a minute (slower
 * than the 180 used for investigations), plus time to stay with each phrase and question, the optional
 * pause, and the prayer. Counts what the session shows by default: the setting, its scripture and another
 * witness, what to notice (including the details that open from their phrases, since the session asks for
 * each to be tapped) or what the sources show, the phrases, and the questions. Sources behind
 * "Read the other sources" aren't counted. Used to keep sessions at about 8–10 minutes.
 */
export const CONNECT_READING_WPM = 120;
export const CONNECT_SECONDS = { phrase: 30, ponder: 30, pause: 60, prayer: 60 } as const;

type VerseSource = { verses?: readonly { text: string }[] };

const wordCount = (text: string) => (text.match(/[\p{L}\p{N}’']+/gu) ?? []).length;

export function connectMinutes(
  session: Pick<ConnectSession, "sourceId" | "intro" | "question" | "notice" | "insights" | "phrases" | "witness" | "ponder" | "prayer">,
  sources: ReadonlyMap<string, VerseSource> | Readonly<Record<string, VerseSource>>,
): number {
  const get = (id: string): VerseSource | undefined =>
    sources instanceof Map ? sources.get(id) : (sources as Readonly<Record<string, VerseSource>>)[id];
  const verses = (id: string | undefined) => (id ? (get(id)?.verses ?? []).map((verse) => verse.text) : []);
  const texts = [
    session.intro,
    session.question ?? "",
    ...session.notice.map(noticeText),
    ...session.insights.map((insight) => insight.text),
    ...verses(session.sourceId),
    ...session.phrases.flatMap((phrase) => [phrase.phrase, phrase.prompt]),
    session.witness?.note ?? "",
    ...verses(session.witness?.sourceId),
    ...session.ponder,
    session.prayer ?? "",
  ];
  const words = texts.reduce((sum, text) => sum + wordCount(text), 0);
  const seconds =
    (words / CONNECT_READING_WPM) * 60 +
    session.phrases.length * CONNECT_SECONDS.phrase +
    session.ponder.length * CONNECT_SECONDS.ponder +
    CONNECT_SECONDS.pause +
    (session.prayer ? CONNECT_SECONDS.prayer : 0);
  return seconds / 60;
}
