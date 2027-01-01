import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { APP_BODY_ID } from "./Dialog";

interface Props {
  src: string;
  caption: string;
  onClose: () => void;
}

/** Shows an image as large as the window allows. Leaves the title bar usable, like Dialog. */
export default function ImageViewer({ src, caption, onClose }: Props) {
  const closeButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const body = document.getElementById(APP_BODY_ID);
    body?.toggleAttribute("inert", true);
    closeButton.current?.focus();
    return () => {
      body?.toggleAttribute("inert", false);
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={caption || "Image"}
      className="fixed inset-x-0 top-10 bottom-0 flex flex-col items-center justify-center gap-3 bg-black/85 p-10 text-white"
      onClick={onClose}
    >
      <img src={src} alt={caption || "Image"} className="min-h-0 max-w-full object-contain" />
      {caption && <p className="shrink-0 text-sm">{caption}</p>}
      <button
        ref={closeButton}
        type="button"
        aria-label="Close"
        data-tooltip="Close"
        className="absolute top-2 right-2 grid size-9 place-items-center rounded-lg outline-white hover:bg-white/15"
        onClick={onClose}
      >
        <X size={18} />
      </button>
    </div>,
    document.body,
  );
}
