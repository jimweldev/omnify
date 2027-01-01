/** Scrolls to a todo or daily task and outlines it for a moment, after a search. */
export function reveal(id: string) {
  const element = document.querySelector(`[data-item-id="${CSS.escape(id)}"]`);
  if (!element) return;
  element.scrollIntoView({ block: "center" });
  element.animate(
    [
      { outline: "2px solid var(--ink)", outlineOffset: "2px" },
      { outline: "2px solid var(--ink)", outlineOffset: "2px", offset: 0.7 },
      { outline: "2px solid transparent", outlineOffset: "2px" },
    ],
    2000,
  );
}
