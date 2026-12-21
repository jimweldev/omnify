import { useEffect, useState } from "react"
import { getCurrentWindow, type Window } from "@tauri-apps/api/window"
import { cn } from "cn"

/** The app window, or null outside Tauri (e.g. the plain browser preview). */
function appWindow(): Window | null {
  try {
    return getCurrentWindow()
  } catch {
    return null
  }
}

/**
 * Replaces the native title bar (the window has `decorations: false`).
 * Drag anywhere that isn't a button to move the window; double-click to
 * maximize or restore. Close hides to the tray, like the native button did.
 */
export function TitleBar({ title }: { title?: string }) {
  const [maximized, setMaximized] = useState(false)
  const [focused, setFocused] = useState(true)

  useEffect(() => {
    const win = appWindow()
    if (!win) return
    const sync = () => void win.isMaximized().then(setMaximized, () => {})
    sync()
    const unlisten = [
      win.onResized(sync),
      win.onFocusChanged(({ payload }) => setFocused(payload)),
    ]
    return () => {
      for (const p of unlisten) void p.then((off) => off())
    }
  }, [])

  function onMouseDown(event: React.MouseEvent) {
    if (event.button !== 0) return
    if ((event.target as Element).closest("button, a, input, [data-no-drag]")) return
    const win = appWindow()
    if (!win) return
    if (event.detail === 2) void win.toggleMaximize()
    else void win.startDragging()
  }

  return (
    <header
      onMouseDown={onMouseDown}
      className={cn(
        "relative flex h-9 flex-none items-center border-b bg-sidebar select-none",
        !focused && "text-muted-foreground",
      )}
    >
      <div className="flex items-center gap-2 pl-3">
        <div
          className={cn(
            "flex size-5 items-center justify-center rounded-md bg-primary text-[11px] font-bold text-primary-foreground transition-opacity",
            !focused && "opacity-60",
          )}
        >
          o
        </div>
        <span className="text-xs font-semibold tracking-tight">omnify</span>
        {import.meta.env.DEV && (
          <span
            title="Development build, with its own database and settings"
            className="rounded bg-warning/25 px-1.5 py-px text-[10px] font-semibold tracking-wide text-amber-800 uppercase dark:text-warning"
          >
            dev
          </span>
        )}
      </div>

      {title && (
        <span className="pointer-events-none absolute inset-x-0 text-center text-xs text-muted-foreground">
          {title}
        </span>
      )}

      <div className="relative ml-auto flex h-full">
        <WindowButton label="Minimize" onClick={() => void appWindow()?.minimize()}>
          <svg viewBox="0 0 10 10" className="size-2.5">
            <path d="M0 5h10" stroke="currentColor" strokeWidth="1" />
          </svg>
        </WindowButton>
        <WindowButton
          label={maximized ? "Restore" : "Maximize"}
          onClick={() => void appWindow()?.toggleMaximize()}
        >
          {maximized ? (
            <svg viewBox="0 0 10 10" className="size-2.5" fill="none" stroke="currentColor">
              <path d="M2.5 2.5V.5h7v7h-2" />
              <rect x=".5" y="2.5" width="7" height="7" />
            </svg>
          ) : (
            <svg viewBox="0 0 10 10" className="size-2.5" fill="none" stroke="currentColor">
              <rect x=".5" y=".5" width="9" height="9" />
            </svg>
          )}
        </WindowButton>
        <WindowButton
          label="Close to tray"
          onClick={() => void appWindow()?.close()}
          className="hover:bg-[#c42b1c] hover:text-white active:bg-[#c42b1c]/80"
        >
          <svg viewBox="0 0 10 10" className="size-2.5" stroke="currentColor">
            <path d="M.5.5l9 9M9.5.5l-9 9" />
          </svg>
        </WindowButton>
      </div>
    </header>
  )
}

function WindowButton({
  label,
  onClick,
  className,
  children,
}: {
  label: string
  onClick: () => void
  className?: string
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      tabIndex={-1}
      onClick={onClick}
      className={cn(
        "flex h-full w-11 items-center justify-center text-foreground/80 transition-colors hover:bg-foreground/8 active:bg-foreground/12",
        className,
      )}
    >
      {children}
    </button>
  )
}
