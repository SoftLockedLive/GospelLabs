import { currentMotionLevel } from "./preferences";

/**
 * "No": a quick head-shake for a wrong answer (a word that isn't in the list, three tiles that aren't a group, a
 * lock that doesn't open). Transform only, 360ms, so it never moves anything else on the page. Subtle motion shakes
 * half as far; with motion off nothing moves, and the words beside it say it all.
 */
export function shake(element: Element | null | undefined): void {
  if (!element || typeof element.animate !== "function") return;
  const level = currentMotionLevel();
  if (level === "off") return;
  const k = level === "full" ? 1 : 0.6;
  const at = (px: number) => ({ transform: `translateX(${px * k}px)` });
  element.animate([at(0), at(-10), at(10), at(-6), at(6), at(-3), at(0)], { duration: 360, easing: "ease-out" });
}
