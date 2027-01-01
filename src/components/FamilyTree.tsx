import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { Maximize, Minus, Plus } from "lucide-react";
import { describeAge, type Person } from "../lib/family";
import { CARD_HEIGHT, CARD_WIDTH, layoutTree } from "../lib/familyTree";
import Avatar from "./Avatar";

const MIN_SCALE = 0.2;
const MAX_SCALE = 1.6;
const MARGIN = 32;
const ZOOM_STEP = 1.25;

interface View {
  x: number;
  y: number;
  scale: number;
}

const limit = (scale: number) => Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale));

interface Props {
  people: Person[];
  selectedId: string | undefined;
  onSelect: (id: string) => void;
}

/** Drag to move, and use the mouse wheel to zoom. */
export default function FamilyTree({ people, selectedId, onSelect }: Props) {
  const tree = useMemo(() => layoutTree(people), [people]);
  const container = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<View | null>(null);
  const [dragging, setDragging] = useState(false);

  const fit = useCallback(() => {
    const element = container.current;
    if (!element) return;
    const { clientWidth, clientHeight } = element;
    const scale = Math.min(
      1,
      Math.max(
        MIN_SCALE,
        Math.min(
          (clientWidth - MARGIN * 2) / tree.width,
          (clientHeight - MARGIN * 2) / tree.height,
        ),
      ),
    );
    setView({
      x: (clientWidth - tree.width * scale) / 2,
      y: Math.max(MARGIN, (clientHeight - tree.height * scale) / 2),
      scale,
    });
  }, [tree]);

  // Only at first. Later changes leave the view where the user put it.
  const placed = view !== null;
  useEffect(() => {
    if (!placed) fit();
  }, [placed, fit]);

  /** Zooms around a point in the container, or its middle. */
  const zoom = useCallback((factor: number, x?: number, y?: number) => {
    const element = container.current;
    if (!element) return;
    const centerX = x ?? element.clientWidth / 2;
    const centerY = y ?? element.clientHeight / 2;
    setView((current) => {
      if (!current) return current;
      const scale = limit(current.scale * factor);
      const change = scale / current.scale;
      return {
        x: centerX - (centerX - current.x) * change,
        y: centerY - (centerY - current.y) * change,
        scale,
      };
    });
  }, []);

  useEffect(() => {
    const element = container.current;
    if (!element) return;
    // React's own wheel listener can't stop the page from zooming.
    const handleWheel = (event: WheelEvent) => {
      event.preventDefault();
      const { left, top } = element.getBoundingClientRect();
      zoom(Math.exp(-event.deltaY / 500), event.clientX - left, event.clientY - top);
    };
    element.addEventListener("wheel", handleWheel, { passive: false });
    return () => element.removeEventListener("wheel", handleWheel);
  }, [zoom]);

  /** Moves the view if the card is not completely visible, for the keyboard and searches. */
  const show = useCallback(
    (id: string) => {
      const element = container.current;
      const card = tree.cards.get(id);
      if (!element || !card) return;
      // The browser scrolls to what gets the focus, which would shift everything.
      element.scrollTo(0, 0);
      setView((current) => {
        if (!current) return current;
        const left = current.x + card.x * current.scale;
        const top = current.y + card.y * current.scale;
        const inside =
          left >= 0 &&
          top >= 0 &&
          left + CARD_WIDTH * current.scale <= element.clientWidth &&
          top + CARD_HEIGHT * current.scale <= element.clientHeight;
        if (inside) return current;
        return {
          ...current,
          x: element.clientWidth / 2 - (card.x + CARD_WIDTH / 2) * current.scale,
          y: element.clientHeight / 2 - (card.y + CARD_HEIGHT / 2) * current.scale,
        };
      });
    },
    [tree],
  );

  // After the panel has opened, which makes the tree narrower.
  useEffect(() => {
    if (!selectedId) return;
    const frame = requestAnimationFrame(() => show(selectedId));
    return () => cancelAnimationFrame(frame);
  }, [selectedId, show]);

  function startDrag(event: PointerEvent<HTMLDivElement>) {
    if (event.button || (event.target as Element).closest("button")) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(true);
  }

  const controls = [
    { label: "Zoom in", Icon: Plus, onClick: () => zoom(ZOOM_STEP) },
    { label: "Zoom out", Icon: Minus, onClick: () => zoom(1 / ZOOM_STEP) },
    { label: "Show everyone", Icon: Maximize, onClick: fit },
  ];

  return (
    <div
      ref={container}
      role="group"
      aria-label="Family tree"
      className={`relative min-w-0 flex-1 touch-none overflow-hidden bg-chrome ${
        dragging ? "cursor-grabbing" : "cursor-grab"
      }`}
      onPointerDown={startDrag}
      onPointerMove={({ movementX, movementY }) => {
        if (!dragging) return;
        setView(
          (current) => current && { ...current, x: current.x + movementX, y: current.y + movementY },
        );
      }}
      onLostPointerCapture={() => setDragging(false)}
    >
      {view && (
        <div
          className="absolute top-0 left-0 origin-top-left"
          style={{
            width: tree.width,
            height: tree.height,
            transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})`,
          }}
        >
          <svg
            width={tree.width}
            height={tree.height}
            className="absolute overflow-visible"
            aria-hidden="true"
          >
            {tree.lines.map(({ path, dashed }) => (
              <path
                key={path}
                d={path}
                fill="none"
                stroke="var(--line-strong)"
                strokeWidth={1.5}
                strokeDasharray={dashed ? "5 4" : undefined}
              />
            ))}
          </svg>
          {people.map((person) => {
            const card = tree.cards.get(person.id);
            return (
              <button
                key={person.id}
                type="button"
                aria-current={selectedId === person.id ? "true" : undefined}
                onClick={() => onSelect(person.id)}
                onFocus={() => show(person.id)}
                style={{ left: card?.x, top: card?.y, width: CARD_WIDTH, height: CARD_HEIGHT }}
                className={`absolute flex items-center gap-2.5 rounded-xl border bg-surface px-2.5 text-left shadow-xs ${
                  selectedId === person.id
                    ? "border-ink outline-1 outline-ink"
                    : "border-line hover:border-line-strong"
                }`}
              >
                <Avatar person={person} size={38} />
                <span className="min-w-0">
                  <span className="line-clamp-2 text-sm leading-tight font-medium">
                    {person.name}
                  </span>
                  <span className="block truncate text-xs text-muted">{describeAge(person)}</span>
                </span>
              </button>
            );
          })}
        </div>
      )}
      <div className="absolute right-3 bottom-3 flex flex-col rounded-lg border border-line bg-surface p-0.5 shadow-md">
        {controls.map(({ label, Icon, onClick }) => (
          <button
            key={label}
            type="button"
            aria-label={label}
            data-tooltip={label}
            className="grid size-8 place-items-center rounded-md text-muted hover:bg-hover hover:text-ink"
            onClick={onClick}
          >
            <Icon size={16} />
          </button>
        ))}
      </div>
    </div>
  );
}
