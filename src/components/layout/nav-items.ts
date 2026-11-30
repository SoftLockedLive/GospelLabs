import {
  BookOpen,
  BookOpenText,
  Compass,
  FileSearch,
  GraduationCap,
  HandHeart,
  House,
  NotebookPen,
  PenLine,
  Puzzle,
  Settings,
  Sunrise,
  Waypoints,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  /** A shorter label for the phone tab bar, when the full label is long. */
  shortLabel?: string;
  icon: LucideIcon;
  /** Additional path prefixes that should highlight this item. */
  matches?: string[];
  /** One line about the place (the Study hub uses its own wording). */
  description?: string;
}

export interface NavGroup {
  id: "main" | "study";
  label: string;
  items: readonly NavItem[];
}

export const HOME_ITEM: NavItem = { href: "/", label: "Home", icon: House };

/** Puzzles (4.4): puzzle packs and past daily puzzles. */
export const PUZZLES_ITEM: NavItem = {
  href: "/study/puzzles",
  label: "Puzzles",
  icon: Puzzle,
  description: "Solve a puzzle by reading the verses",
};

/** Case files (4.4). */
export const CASE_FILES_ITEM: NavItem = {
  href: "/study/cases",
  label: "Case files",
  icon: FileSearch,
  description: "Mark the evidence, then decide what it shows",
};

/** The guided investigations, called Guided studies since 4.4. */
export const INVESTIGATE_ITEM: NavItem = {
  href: "/investigate",
  label: "Guided studies",
  icon: Compass,
  description: "A real question, step by step",
};

/** Read & reflect (Personal Study in 4.2): pick a passage, highlight it, and write. */
export const READ_REFLECT_ITEM: NavItem = {
  href: "/study/personal",
  label: "Read & reflect",
  icon: PenLine,
  description: "Pick a passage, highlight it, and write",
};

export const EXPLORER_ITEM: NavItem = {
  href: "/explore",
  label: "Scripture Explorer",
  shortLabel: "Explore",
  icon: BookOpenText,
  description: "Read a passage closely, phrase by phrase",
};

export const CHARACTER_ITEM: NavItem = {
  href: "/character",
  label: "Character of Christ",
  shortLabel: "Character",
  icon: HandHeart,
  description: "Study His attributes and how He showed them",
};

export const CONNECT_ITEM: NavItem = {
  href: "/connect",
  label: "Connect with Christ",
  shortLabel: "Connect",
  icon: Sunrise,
  description: "A few quiet minutes with the Savior",
};

export const NOTEBOOK_ITEM: NavItem = {
  href: "/notebook",
  label: "Notebook",
  icon: NotebookPen,
  description: "Your Discovery Cards and journal",
};

export const MAP_ITEM: NavItem = {
  href: "/map",
  label: "Discovery Map",
  shortLabel: "Map",
  icon: Waypoints,
  description: "How your discoveries connect",
};

export const QUESTION_BANK_ITEM: NavItem = {
  href: "/questions",
  label: "Question Bank",
  icon: BookOpen,
  description: "Questions to research on your own",
};

export const SETTINGS_ITEM: NavItem = {
  href: "/settings",
  label: "Settings",
  icon: Settings,
  description: "Appearance, study preferences, and your data",
};

/** The tools inside Guided studies on the Study hub: Character of Christ's attribute studies. */
export const GUIDED_TOOLS: readonly NavItem[] = [CHARACTER_ITEM];

/** The tools inside Read & reflect on the Study hub. */
export const READ_REFLECT_TOOLS: readonly NavItem[] = [EXPLORER_ITEM, QUESTION_BANK_ITEM, MAP_ITEM];

/** The study tools, each inside one of the four ways on the Study hub. */
export const STUDY_TOOL_ITEMS: readonly NavItem[] = [...GUIDED_TOOLS, ...READ_REFLECT_TOOLS];

/**
 * The four main places (4.0): Home, Connect, Study, and Notebook, in the phone tab bar and at the top of the
 * sidebar. Settings sits apart, behind an icon in the corner. There's no puzzle tab: today's puzzle is the top card
 * on Home, so the puzzle pages count as Home.
 */
export const TAB_ITEMS: readonly NavItem[] = [
  { ...HOME_ITEM, matches: ["/daily"] },
  CONNECT_ITEM,
  {
    href: "/study",
    label: "Study",
    icon: GraduationCap,
    // Every study mode lives under the Study hub, and so did My research (retired in 4.2; its pages say so).
    matches: ["/investigate", "/explore", "/character", "/questions", "/map", "/library", "/investigations"],
    description: "Every way to study",
  },
  NOTEBOOK_ITEM,
];

export const STUDY_ITEM: NavItem = TAB_ITEMS[2];

/** The sidebar's information architecture: the four main places, then the four ways to study (the Study hub's). */
export const NAV_GROUPS: readonly NavGroup[] = [
  { id: "main", label: "Gospel Labs", items: TAB_ITEMS },
  // The tools aren't repeated here: each lights up the way it belongs to (as on the Study hub).
  {
    id: "study",
    label: "Ways to study",
    items: [
      PUZZLES_ITEM,
      { ...INVESTIGATE_ITEM, matches: GUIDED_TOOLS.map((item) => item.href) },
      CASE_FILES_ITEM,
      { ...READ_REFLECT_ITEM, matches: READ_REFLECT_TOOLS.map((item) => item.href) },
    ],
  },
];


/** Every destination with a place in the navigation (kept for code written against 1.x). My research was retired in 4.2. */
export const NAV_ITEMS: readonly NavItem[] = [...NAV_GROUPS.flatMap((group) => group.items), ...STUDY_TOOL_ITEMS, SETTINGS_ITEM];

export function isNavItemActive(item: NavItem, pathname: string): boolean {
  const under = (prefix: string) => (prefix === "/" ? pathname === "/" : pathname === prefix || pathname.startsWith(`${prefix}/`));
  return [item.href, ...(item.matches ?? [])].some(under);
}

/**
 * The one item of a list to mark as current: the item whose own page this is, or else the one whose `matches`
 * include it, the later one if several do (the sidebar lists the ways to study after the tabs, so /explore marks
 * Read & reflect rather than Study). In the sidebar, /investigate marks Investigate, not Study as well.
 */
export function activeNavHref(items: readonly NavItem[], pathname: string): string | undefined {
  // The most specific own page wins: /study/puzzles marks Puzzles, not Study (4.4).
  const own = items
    .filter((item) => isNavItemActive({ ...item, matches: undefined }, pathname))
    .sort((a, b) => b.href.length - a.href.length)[0];
  return (own ?? items.findLast((item) => isNavItemActive(item, pathname)))?.href;
}
