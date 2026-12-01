/** True when the player's system asks for less motion (`prefers-reduced-motion: reduce`). Safe where matchMedia is missing (tests, SSR). */
export function prefersReducedMotion(): boolean {
  try {
    return typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}
