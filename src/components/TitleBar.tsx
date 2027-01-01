import { useEffect, useState, type ReactNode } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { Copy, Minus, Square, X } from "lucide-react";
import Logo from "./Logo";

const appWindow = getCurrentWindow();

interface WindowButtonProps {
  label: string;
  onClick: () => Promise<void>;
  danger?: boolean;
  children: ReactNode;
}

function WindowButton({ label, onClick, danger, children }: WindowButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      data-tooltip={label}
      onClick={() => onClick().catch(console.error)}
      className={`grid w-12 place-items-center -outline-offset-2 ${
        danger ? "hover:bg-[#c42b1c] hover:text-white" : "hover:bg-hover"
      }`}
    >
      {children}
    </button>
  );
}

export default function TitleBar() {
  const [title, setTitle] = useState("Omnify");
  const [maximized, setMaximized] = useState(false);

  useEffect(() => {
    const update = () => appWindow.isMaximized().then(setMaximized, console.error);
    appWindow.title().then(setTitle, console.error);
    update();
    const unlisten = appWindow.onResized(update);
    return () => {
      unlisten.then((stop) => stop(), console.error);
    };
  }, []);

  // Dragging and double-click to maximize come from data-tauri-drag-region.
  return (
    <header data-tauri-drag-region className="frame flex h-10 shrink-0 items-stretch justify-between">
      <span className="pointer-events-none flex items-center gap-2.5 pl-4.5 text-sm font-semibold">
        <Logo className="size-5" />
        {title}
      </span>
      <div className="flex">
        <WindowButton label="Minimize" onClick={() => appWindow.minimize()}>
          <Minus size={16} strokeWidth={1.5} />
        </WindowButton>
        <WindowButton
          label={maximized ? "Restore" : "Maximize"}
          onClick={() => appWindow.toggleMaximize()}
        >
          {maximized ? (
            <Copy size={14} strokeWidth={1.5} className="-scale-x-100" />
          ) : (
            <Square size={13} strokeWidth={1.5} />
          )}
        </WindowButton>
        <WindowButton label="Close to tray" danger onClick={() => appWindow.close()}>
          <X size={17} strokeWidth={1.5} />
        </WindowButton>
      </div>
    </header>
  );
}
