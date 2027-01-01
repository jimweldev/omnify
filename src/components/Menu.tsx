import {
  useEffect,
  useLayoutEffect,
  useRef,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { Check, type LucideIcon } from "lucide-react";

const GAP = 4;
const MARGIN = 8;

interface MenuProps {
  label: string;
  /** What the menu opens from. */
  anchor: DOMRect;
  onClose: () => void;
  /** How many items are next to each other, for the arrow keys. */
  columns?: number;
  className?: string;
  children: ReactNode;
}

/** A menu next to what opened it. Closes when something else is clicked or scrolled. */
export default function Menu({
  label,
  anchor,
  onClose,
  columns = 1,
  className = "",
  children,
}: MenuProps) {
  const menu = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);

  useEffect(() => {
    close.current = onClose;
  }, [onClose]);

  // Below the anchor, or above it if there is no room.
  useLayoutEffect(() => {
    const element = menu.current;
    if (!element) return;
    const { offsetWidth: width, offsetHeight: height } = element;
    const left = Math.min(anchor.left, window.innerWidth - width - MARGIN);
    const below = anchor.bottom + GAP;
    const top =
      below + height + MARGIN <= window.innerHeight ? below : anchor.top - GAP - height;
    element.style.left = `${Math.max(MARGIN, left)}px`;
    element.style.top = `${Math.max(MARGIN, top)}px`;
  }, [anchor]);

  useEffect(() => {
    menu.current?.querySelector<HTMLElement>("button:enabled")?.focus({ preventScroll: true });
    const closeOutside = ({ target }: Event) => {
      if (!(target instanceof Node && menu.current?.contains(target))) close.current();
    };
    const closeAlways = () => close.current();
    document.addEventListener("pointerdown", closeOutside, true);
    document.addEventListener("scroll", closeOutside, true);
    window.addEventListener("resize", closeAlways);
    return () => {
      document.removeEventListener("pointerdown", closeOutside, true);
      document.removeEventListener("scroll", closeOutside, true);
      window.removeEventListener("resize", closeAlways);
    };
  }, []);

  function handleKeyDown(event: KeyboardEvent) {
    if (event.key === "Escape" || event.key === "Tab") {
      event.preventDefault();
      onClose();
      return;
    }
    const step = { ArrowDown: columns, ArrowUp: -columns, ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step || !menu.current) return;
    event.preventDefault();
    const items = [...menu.current.querySelectorAll<HTMLElement>("button:enabled")];
    const index = items.findIndex((item) => item === document.activeElement);
    items[index + step]?.focus();
  }

  return createPortal(
    <div
      ref={menu}
      role="menu"
      aria-label={label}
      onKeyDown={handleKeyDown}
      className={`fixed top-0 left-0 z-40 min-w-48 rounded-lg border border-line bg-surface p-1 text-ink shadow-lg ${className}`}
    >
      {children}
    </div>,
    document.body,
  );
}

interface ItemProps {
  label: string;
  Icon: LucideIcon;
  onClick: () => void;
  disabled?: boolean;
  /** Only for something that can be on or off. */
  checked?: boolean;
  danger?: boolean;
}

export function MenuItem({ label, Icon, onClick, disabled, checked, danger }: ItemProps) {
  return (
    <button
      type="button"
      role={checked === undefined ? "menuitem" : "menuitemcheckbox"}
      aria-checked={checked}
      disabled={disabled}
      onClick={onClick}
      className={`flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left text-sm -outline-offset-2 enabled:hover:bg-hover disabled:opacity-40 ${
        danger ? "text-work-text" : ""
      }`}
    >
      <Icon size={15} className={danger ? "" : "text-muted"} aria-hidden="true" />
      {label}
      {checked && <Check size={15} className="ml-auto" aria-hidden="true" />}
    </button>
  );
}

export const MenuSeparator = () => <div role="separator" className="my-1 border-t border-line" />;
