import { useEffect, useRef, useState, type PointerEvent } from "react";
import { NodeViewWrapper, type NodeViewProps } from "@tiptap/react";
import {
  Captions,
  Maximize2,
  TextAlignCenter,
  TextAlignEnd,
  TextAlignStart,
  Trash2,
  type LucideIcon,
} from "lucide-react";
import { getImage } from "../lib/noteImages";
import ImageViewer from "./ImageViewer";

export interface ImageAttributes {
  id: string;
  /** Percent of the space it is in, or null for its own size. */
  width: number | null;
  caption: string;
  /** From the TextAlign extension. Null until it is chosen. */
  textAlign: string | null;
}

/** Marks what the editor must leave alone, such as typing in the caption. */
export const CONTROL_ATTRIBUTE = "data-image-control";
const CONTROL = { [CONTROL_ATTRIBUTE]: "" };

const MIN_WIDTH = 60;

const ALIGNMENTS = [
  { align: "left", label: "Align left", Icon: TextAlignStart },
  { align: "center", label: "Align center", Icon: TextAlignCenter },
  { align: "right", label: "Align right", Icon: TextAlignEnd },
];
const JUSTIFY: Record<string, string> = { left: "justify-start", right: "justify-end" };

interface ButtonProps {
  label: string;
  Icon: LucideIcon;
  active?: boolean;
  onClick: () => void;
}

function ImageButton({ label, Icon, active, onClick }: ButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={active}
      data-tooltip={label}
      onClick={onClick}
      className={`grid size-7 place-items-center rounded-md ${
        active ? "bg-ink text-surface" : "text-muted hover:bg-hover hover:text-ink"
      }`}
    >
      <Icon size={15} aria-hidden="true" />
    </button>
  );
}

/** An image in a note, with its controls, which show when it is pointed at or selected. */
export default function NoteImageView({
  node,
  selected,
  updateAttributes,
  deleteNode,
}: NodeViewProps) {
  const { id, width, caption, textAlign } = node.attrs as ImageAttributes;
  const align = textAlign ?? "center";
  const [src, setSrc] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  /** While a side is dragged. */
  const [draggedWidth, setDraggedWidth] = useState<number | null>(null);
  /** While the caption is edited. */
  const [draft, setDraft] = useState<string | null>(null);
  const [viewing, setViewing] = useState(false);
  const figure = useRef<HTMLElement>(null);
  const captionInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let current = true;
    getImage(id).then(
      (data) => {
        if (!current) return;
        setSrc(data);
        setProblem(data ? null : "This image no longer exists");
      },
      (reason) => {
        if (current) setProblem(`Couldn't load this image: ${reason}`);
      },
    );
    return () => {
      current = false;
    };
  }, [id]);

  /** `side` is 1 for the right edge and -1 for the left one. */
  function startResize(event: PointerEvent<HTMLElement>, side: 1 | -1) {
    const space = figure.current?.parentElement?.clientWidth;
    if (event.button || !figure.current || !space) return;
    const handle = event.currentTarget;
    const startX = event.clientX;
    const startWidth = figure.current.offsetWidth;
    // A centered image grows on both sides, so the edge stays under the pointer.
    const speed = align === "center" ? 2 : 1;
    let result: number | null = null;

    const move = ({ clientX }: globalThis.PointerEvent) => {
      const wanted = startWidth + (clientX - startX) * side * speed;
      result = (Math.min(space, Math.max(MIN_WIDTH, wanted)) / space) * 100;
      setDraggedWidth(result);
    };
    const stop = ({ type }: Event) => {
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", stop);
      handle.removeEventListener("pointercancel", stop);
      setDraggedWidth(null);
      if (type === "pointerup" && result !== null) {
        updateAttributes({ width: Math.round(result * 10) / 10 });
      }
    };
    handle.setPointerCapture(event.pointerId);
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", stop);
    handle.addEventListener("pointercancel", stop);
  }

  function editCaption() {
    setDraft(caption);
    // Once the field exists.
    requestAnimationFrame(() => captionInput.current?.focus());
  }

  const shownWidth = draggedWidth ?? width;
  const controls =
    selected || draggedWidth !== null
      ? "opacity-100"
      : "opacity-0 group-focus-within/image:opacity-100 group-hover/image:opacity-100";
  const resizeHandle = (side: 1 | -1) => (
    <div
      {...CONTROL}
      // Otherwise the browser would drag the image to another place.
      onMouseDown={(event) => event.preventDefault()}
      onPointerDown={(event) => startResize(event, side)}
      data-resize={side}
      className={`absolute inset-y-0 flex w-4 cursor-ew-resize touch-none items-center justify-center ${controls} ${
        side === 1 ? "right-0" : "left-0"
      }`}
    >
      <div className="h-12 max-h-1/2 w-1.5 rounded-full border border-white/80 bg-black/60" />
    </div>
  );

  return (
    <NodeViewWrapper className={`flex ${JUSTIFY[align] ?? "justify-center"}`}>
      <figure
        ref={figure}
        className="group/image relative max-w-full min-w-0"
        style={{ width: shownWidth === null ? undefined : `${shownWidth}%` }}
      >
        {src ? (
          <div className="relative">
            <img
              src={src}
              alt={caption || "Image"}
              draggable={false}
              onDoubleClick={() => setViewing(true)}
              className={`max-w-full rounded-lg ${shownWidth === null ? "" : "w-full"} ${
                selected ? "outline-2 outline-offset-2 outline-ink" : ""
              }`}
            />
            {resizeHandle(-1)}
            {resizeHandle(1)}
            <div
              {...CONTROL}
              role="group"
              aria-label="Image"
              className={`absolute top-1.5 flex gap-0.5 rounded-lg border border-line bg-surface p-0.5 shadow-md ${controls} ${
                align === "left" ? "left-5" : "right-5"
              }`}
            >
              {ALIGNMENTS.map(({ align: side, label, Icon }) => (
                <ImageButton
                  key={side}
                  label={label}
                  Icon={Icon}
                  active={align === side}
                  onClick={() => updateAttributes({ textAlign: side })}
                />
              ))}
              <ImageButton label="Caption" Icon={Captions} onClick={editCaption} />
              <ImageButton label="View large" Icon={Maximize2} onClick={() => setViewing(true)} />
              <ImageButton label="Delete image" Icon={Trash2} onClick={deleteNode} />
            </div>
          </div>
        ) : (
          problem && <p className="text-sm text-work-text">{problem}</p>
        )}
        {(caption || draft !== null) && (
          <input
            {...CONTROL}
            ref={captionInput}
            aria-label="Caption"
            placeholder="Write a caption"
            autoComplete="off"
            value={draft ?? caption}
            onFocus={() => setDraft(caption)}
            onChange={({ target: { value } }) => {
              setDraft(value);
              updateAttributes({ caption: value });
            }}
            onBlur={() => setDraft(null)}
            onKeyDown={({ key, currentTarget }) => {
              if (key === "Enter" || key === "Escape") currentTarget.blur();
            }}
            className="mt-1.5 w-full bg-transparent text-center text-sm text-muted outline-none placeholder:text-muted/70"
          />
        )}
      </figure>
      {viewing && src && (
        <ImageViewer src={src} caption={caption} onClose={() => setViewing(false)} />
      )}
    </NodeViewWrapper>
  );
}
