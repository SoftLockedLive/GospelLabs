import { describe, expect, it } from "vitest";
import {
  activeNavHref,
  CONNECT_ITEM,
  HOME_ITEM,
  INVESTIGATE_ITEM,
  isNavItemActive,
  NAV_GROUPS,
  NAV_ITEMS,
  SETTINGS_ITEM,
  STUDY_ITEM,
  TAB_ITEMS,
} from "./nav-items";

const sidebarItems = NAV_GROUPS.flatMap((group) => group.items);

describe("navigation", () => {
  it("has four tabs, Home · Connect · Study · Notebook, and no puzzle or Settings tab", () => {
    expect(TAB_ITEMS.map((item) => item.shortLabel ?? item.label)).toEqual(["Home", "Connect", "Study", "Notebook"]);
    expect(TAB_ITEMS.map((item) => item.href)).toEqual(["/", "/connect", "/study", "/notebook"]);
    expect(TAB_ITEMS.some((item) => item.href === SETTINGS_ITEM.href || item.href.startsWith("/daily"))).toBe(false);
  });

  it("matches Home on the dashboard and the puzzle pages only", () => {
    const home = TAB_ITEMS[0];
    expect(isNavItemActive(home, "/")).toBe(true);
    expect(isNavItemActive(home, "/daily")).toBe(true);
    expect(isNavItemActive(home, "/daily/history")).toBe(true);
    expect(isNavItemActive(home, "/investigate")).toBe(false);
    expect(isNavItemActive(HOME_ITEM, "/daily")).toBe(false);
  });

  it("matches nested routes and extra prefixes", () => {
    expect(isNavItemActive(INVESTIGATE_ITEM, "/investigate/one-by-one")).toBe(true);
    expect(isNavItemActive(INVESTIGATE_ITEM, "/investigations/view")).toBe(false);
  });

  it("marks Study as the current tab on every study mode", () => {
    for (const path of ["/study", "/study/personal", "/investigate/one-by-one", "/explore", "/character/meekness", "/questions", "/map", "/library", "/investigations/view"]) {
      expect(activeNavHref(TAB_ITEMS, path), path).toBe(STUDY_ITEM.href);
    }
    expect(activeNavHref(TAB_ITEMS, "/connect")).toBe(CONNECT_ITEM.href);
    expect(activeNavHref(TAB_ITEMS, "/notebook")).toBe("/notebook");
    expect(activeNavHref(TAB_ITEMS, "/settings")).toBeUndefined();
  });

  it("marks one sidebar item: the mode's own, not Study as well", () => {
    expect(activeNavHref(sidebarItems, "/investigate/one-by-one")).toBe(INVESTIGATE_ITEM.href);
    expect(activeNavHref(sidebarItems, "/study")).toBe(STUDY_ITEM.href);
    expect(activeNavHref(sidebarItems, "/study/personal")).toBe("/study/personal");
    expect(activeNavHref(sidebarItems, "/explore/the-prodigal-son")).toBe(STUDY_ITEM.href);
    expect(activeNavHref(sidebarItems, "/study/puzzles")).toBe("/study/puzzles");
    expect(activeNavHref(sidebarItems, "/study/cases/why-parables")).toBe("/study/cases");
    expect(activeNavHref(TAB_ITEMS, "/study/cases/why-parables")).toBe(STUDY_ITEM.href);
    // My research's retired pages count as Study.
    expect(activeNavHref(sidebarItems, "/library")).toBe(STUDY_ITEM.href);
    expect(activeNavHref(sidebarItems, "/daily")).toBe("/");
  });

  it("starts the sidebar with the four tabs, then the four ways to study", () => {
    expect(NAV_GROUPS[0].items).toEqual(TAB_ITEMS);
    expect(NAV_GROUPS[1].items.map((item) => item.href)).toEqual(["/study/puzzles", "/investigate", "/study/cases", "/study/personal"]);
    expect(NAV_GROUPS[1].items.map((item) => item.label)).toEqual(["Puzzles", "Guided studies", "Case files", "Read & reflect"]);
  });

  it("lists every destination once, with Settings outside the sidebar groups, and no My research (retired in 4.2)", () => {
    const hrefs = NAV_ITEMS.map((item) => item.href);
    expect(new Set(hrefs).size).toBe(hrefs.length);
    expect(sidebarItems.map((item) => item.href)).not.toContain(SETTINGS_ITEM.href);
    expect(hrefs).toContain(SETTINGS_ITEM.href);
    expect(hrefs.some((href) => href === "/library" || href.startsWith("/investigations"))).toBe(false);
  });
});
