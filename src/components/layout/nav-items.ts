import {
  BookOpen,
  BookOpenText,
  Compass,
  GraduationCap,
  HandHeart,
  House,
  Library,
  NotebookPen,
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

export const INVESTIGATE_ITEM: NavItem = {
  href: "/investigate",
  label: "Investigate",
  icon: Compass,
  description: "Guided investigations of gospel questions",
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

export const LIBRARY_ITEM: NavItem = {
  href: "/library",
  label: "My research",
  icon: Library,
  matches: ["/investigations"],
  description: "Your research projects",
};

export const SETTINGS_ITEM: NavItem = {
  href: "/settings",
  label: "Settings",
  icon: Settings,
  description: "Appearance, study preferences, and your data",
};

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
    // Every study mode lives under the Study hub.
    matches: ["/investigate", "/explore", "/character", "/questions", "/map", "/library", "/investigations"],
    description: "Every way to study",
  },
  NOTEBOOK_ITEM,
];

export const STUDY_ITEM: NavItem = TAB_ITEMS[2];

/** The sidebar's information architecture: the four main places, then the study modes. */
export const NAV_GROUPS: readonly NavGroup[] = [
  { id: "main", label: "Gospel Labs", items: TAB_ITEMS },
  { id: "study", label: "Ways to study", items: [INVESTIGATE_ITEM, EXPLORER_ITEM, QUESTION_BANK_ITEM, MAP_ITEM, CHARACTER_ITEM] },
];

/**
 * Every destination with a place in the navigation or on the Study hub (kept for code written against 1.x).
 * My research is only on the Study hub, under a quiet link, until it's retired.
 */
export const NAV_ITEMS: readonly NavItem[] = [...NAV_GROUPS.flatMap((group) => group.items), LIBRARY_ITEM, SETTINGS_ITEM];

export function isNavItemActive(item: NavItem, pathname: string): boolean {
  const under = (prefix: string) => (prefix === "/" ? pathname === "/" : pathname === prefix || pathname.startsWith(`${prefix}/`));
  return [item.href, ...(item.matches ?? [])].some(under);
}

/**
 * The one item of a list to mark as current: the item whose own page this is, or else the one whose `matches`
 * include it. In the sidebar, /investigate marks Investigate, not Study as well.
 */
export function activeNavHref(items: readonly NavItem[], pathname: string): string | undefined {
  const own = items.find((item) => isNavItemActive({ ...item, matches: undefined }, pathname));
  return (own ?? items.find((item) => isNavItemActive(item, pathname)))?.href;
}
