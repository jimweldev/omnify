import { useEffect, useLayoutEffect, useRef, useState } from "react";

const DELAY = 400;
/** Moving on to another button within this time shows its tooltip at once. */
const WARM_TIME = 300;
const GAP = 9;
const MARGIN = 8;
/** Keeps the arrow clear of the rounded corners. */
const ARROW_INSET = 12;
/** A shortcut at the end of the text, such as "Bold (Ctrl+B)". */
const SHORTCUT = /^(.+) \((.+)\)$/;

interface Shown {
  text: string;
  anchor: DOMRect;
}

/**
 * Shows the `data-tooltip` text of whatever is pointed at, or reached with the keyboard.
 * One for the whole app, outside the part that dialogs block. It is hidden from screen
 * readers, so the element also needs a label.
 */
export default function Tooltips() {
  const [shown, setShown] = useState<Shown | null>(null);
  const bubble = useRef<HTMLDivElement>(null);
  const arrow = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    let current: HTMLElement | null = null;
    let timer: number | undefined;
    let visible = false;
    let hiddenAt = -Infinity;

    const hide = () => {
      clearTimeout(timer);
      if (visible) hiddenAt = performance.now();
      visible = false;
      setShown(null);
    };

    const show = (element: HTMLElement) => {
      const text = element.dataset.tooltip;
      if (!text || !element.isConnected) return;
      visible = true;
      setShown({ text, anchor: element.getBoundingClientRect() });
    };

    const findElement = (target: EventTarget | null) =>
      target instanceof Element ? target.closest<HTMLElement>("[data-tooltip]") : null;

    const handleOver = (event: PointerEvent) => {
      const element = findElement(event.target);
      // After a click it stays hidden until the pointer has been somewhere else.
      if (element === current) return;
      hide();
      current = element;
      // A pressed button means that something is being dragged.
      if (!element || event.buttons || event.pointerType === "touch") return;
      const warm = performance.now() - hiddenAt < WARM_TIME;
      timer = window.setTimeout(() => show(element), warm ? 0 : DELAY);
    };

    const handleFocus = (event: FocusEvent) => {
      const element = findElement(event.target);
      if (!element?.matches(":focus-visible")) return;
      hide();
      show(element);
    };

    const handleLeave = () => {
      hide();
      current = null;
    };

    const root = document.documentElement;
    document.addEventListener("pointerover", handleOver);
    document.addEventListener("focusin", handleFocus);
    root.addEventListener("pointerleave", handleLeave);
    window.addEventListener("blur", handleLeave);
    // Capture, so nothing in the app can keep these from hiding it.
    document.addEventListener("pointerdown", hide, true);
    document.addEventListener("keydown", hide, true);
    document.addEventListener("focusout", hide, true);
    document.addEventListener("scroll", hide, true);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("pointerover", handleOver);
      document.removeEventListener("focusin", handleFocus);
      root.removeEventListener("pointerleave", handleLeave);
      window.removeEventListener("blur", handleLeave);
      document.removeEventListener("pointerdown", hide, true);
      document.removeEventListener("keydown", hide, true);
      document.removeEventListener("focusout", hide, true);
      document.removeEventListener("scroll", hide, true);
    };
  }, []);

  // Placed once its size is known: below the button, or above it if there is no room.
  useLayoutEffect(() => {
    const element = bubble.current;
    if (!shown || !element || !arrow.current) return;
    const { anchor } = shown;
    // Not getBoundingClientRect, which would include the animation.
    const { offsetWidth: width, offsetHeight: height } = element;
    const center = anchor.left + anchor.width / 2;
    const left = Math.max(
      MARGIN,
      Math.min(center - width / 2, window.innerWidth - width - MARGIN),
    );
    const below = anchor.bottom + GAP;
    const fits = below + height + MARGIN <= window.innerHeight;
    element.style.left = `${left}px`;
    element.style.top = `${fits ? below : anchor.top - GAP - height}px`;
    element.dataset.side = fits ? "below" : "above";
    const tip = Math.max(ARROW_INSET, Math.min(center - left, width - ARROW_INSET));
    arrow.current.style.left = `${tip}px`;
  }, [shown]);

  if (!shown) return null;
  const [, label = shown.text, shortcut] = SHORTCUT.exec(shown.text) ?? [];
  return (
    <div
      ref={bubble}
      aria-hidden="true"
      data-tooltip-bubble
      className="tooltip group pointer-events-none fixed top-0 left-0 z-50 flex w-max max-w-64 items-center gap-2 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs text-ink shadow-lg"
    >
      <span
        ref={arrow}
        className="absolute size-2 -translate-x-1/2 rotate-45 border-line bg-surface group-data-[side=above]:-bottom-[5px] group-data-[side=above]:border-r group-data-[side=above]:border-b group-data-[side=below]:-top-[5px] group-data-[side=below]:border-t group-data-[side=below]:border-l"
      />
      {label}
      {shortcut && (
        <span className="flex gap-1">
          {shortcut.split("+").map((key) => (
            <kbd
              key={key}
              className="rounded border border-line bg-chrome px-1 font-sans text-[0.6875rem] text-muted"
            >
              {key}
            </kbd>
          ))}
        </span>
      )}
    </div>
  );
}
