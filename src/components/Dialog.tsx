import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

/** Everything below the title bar. Set in App. */
export const APP_BODY_ID = "app-body";

interface Props {
  title: string;
  /** Keeps the top edge in place when the content changes height, instead of centering. */
  atTop?: boolean;
  /** Called when Escape is pressed or the area outside is clicked. */
  onClose: () => void;
  className?: string;
  children: ReactNode;
}

/**
 * A modal that leaves the title bar usable. A native modal <dialog> would block it, and
 * the window could no longer be moved or closed. The element marked `data-autofocus`
 * gets the focus. A dialog taller than the window scrolls with the area around it.
 */
export default function Dialog({ title, atTop = false, onClose, className = "", children }: Props) {
  const titleId = useId();
  const panel = useRef<HTMLDivElement>(null);
  // Selecting text and letting go outside the dialog must not close it.
  const pressedOutside = useRef(false);
  const [opener] = useState(() => document.activeElement);

  useEffect(() => {
    const body = document.getElementById(APP_BODY_ID);
    body?.toggleAttribute("inert", true);
    panel.current?.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    return () => {
      body?.toggleAttribute("inert", false);
      if (opener instanceof HTMLElement) opener.focus();
    };
  }, [opener]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.isComposing) onClose();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  return createPortal(
    <div className="fixed inset-x-0 top-10 bottom-0 overflow-y-auto overscroll-contain bg-black/50 text-ink">
      <div
        className={`grid min-h-full justify-items-center px-6 pb-6 ${
          atTop ? "items-start pt-[10vh]" : "items-center pt-6"
        }`}
        onMouseDown={(event) => {
          pressedOutside.current = event.target === event.currentTarget;
        }}
        onClick={(event) => {
          if (pressedOutside.current && event.target === event.currentTarget) onClose();
        }}
      >
        <div
          ref={panel}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          className={`w-full max-w-lg rounded-xl border border-line bg-surface shadow-xl ${className}`}
        >
          <h2 id={titleId} className="px-6 pt-5 pb-4 font-display text-xl font-semibold">
            {title}
          </h2>
          {children}
        </div>
      </div>
    </div>,
    document.body,
  );
}
