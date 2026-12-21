import { useCallback, useEffect, useState } from "react"
import { invoke } from "@tauri-apps/api/core"

const SHORTCUT_KEY = "settings:show-shortcut"

export const PLACEMENTS = ["center", "maximized", "left", "right", "last"] as const
export type Placement = (typeof PLACEMENTS)[number]

export const PLACEMENT_LABELS: Record<Placement, string> = {
  center: "Centered",
  maximized: "Maximized",
  left: "Left half",
  right: "Right half",
  last: "Where I left it",
}

const isPlacement = (value: unknown): value is Placement =>
  PLACEMENTS.includes(value as Placement)

export const DEFAULT_SHORTCUT = "Ctrl+Shift+Space"

const MODIFIER_CODES = new Set([
  "ControlLeft",
  "ControlRight",
  "ShiftLeft",
  "ShiftRight",
  "AltLeft",
  "AltRight",
  "MetaLeft",
  "MetaRight",
  "OSLeft",
  "OSRight",
])

/**
 * The shortcut for a key press, in the format the Rust side parses
 * (e.g. "Ctrl+Shift+Space", "Alt+KeyO"). `null` while only modifiers are
 * held, or when no modifier is held (a bare key would block normal typing).
 */
export function shortcutFromEvent(event: KeyboardEvent): string | null {
  if (MODIFIER_CODES.has(event.code) || !event.code) return null
  const parts: string[] = []
  if (event.ctrlKey) parts.push("Ctrl")
  if (event.altKey) parts.push("Alt")
  if (event.shiftKey) parts.push("Shift")
  if (event.metaKey) parts.push("Super")
  const isFunctionKey = /^F\d{1,2}$/.test(event.code)
  if (parts.length === 0 && !isFunctionKey) return null
  parts.push(event.code)
  return parts.join("+")
}

/** The shortcut's keys for display: "Ctrl+Shift+KeyO" → ["Ctrl", "Shift", "O"]. */
export function shortcutKeys(shortcut: string): string[] {
  return shortcut.split("+").map((part) =>
    part
      .replace(/^Key([A-Z])$/, "$1")
      .replace(/^Digit(\d)$/, "$1")
      .replace(/^Arrow/, "")
      .replace(/^Super$/, "Win"),
  )
}

function loadShortcut(): string | null {
  const saved = localStorage.getItem(SHORTCUT_KEY)
  if (saved === null) return DEFAULT_SHORTCUT
  return saved || null // "" means turned off
}

export interface AppSettings {
  /** The show/hide shortcut, or null when off. */
  shortcut: string | null
  /** Error from registering the saved shortcut, e.g. another app owns it. */
  shortcutError: string | null
  /** Registers and saves a new shortcut (null turns it off). Resolves to an error message, or null. */
  setShortcut: (shortcut: string | null) => Promise<string | null>
  /** Start on login; null until known. */
  autostart: boolean | null
  setAutostart: (enabled: boolean) => Promise<void>
  /** Where the window goes each time it opens; null until known. */
  placement: Placement | null
  setPlacement: (placement: Placement) => Promise<void>
}

/** Use once, at the app root, so the shortcut is registered at launch. */
export function useAppSettings(): AppSettings {
  const [shortcut, setShortcutState] = useState<string | null>(loadShortcut)
  const [shortcutError, setShortcutError] = useState<string | null>(null)
  const [autostart, setAutostartState] = useState<boolean | null>(null)
  const [placement, setPlacementState] = useState<Placement | null>(null)

  useEffect(() => {
    invoke("set_show_shortcut", { shortcut: loadShortcut() }).then(
      () => setShortcutError(null),
      (error) => setShortcutError(String(error)),
    )
    invoke<boolean>("get_autostart").then(setAutostartState, () => {})
    invoke<string>("get_window_placement").then(
      (value) => setPlacementState(isPlacement(value) ? value : "center"),
      () => {},
    )
  }, [])

  const setShortcut = useCallback(async (next: string | null) => {
    try {
      await invoke("set_show_shortcut", { shortcut: next })
    } catch (error) {
      // Put the previous shortcut back so it keeps working.
      void invoke("set_show_shortcut", { shortcut: loadShortcut() }).catch(() => {})
      return String(error)
    }
    localStorage.setItem(SHORTCUT_KEY, next ?? "")
    setShortcutState(next)
    setShortcutError(null)
    return null
  }, [])

  const setAutostart = useCallback(async (enabled: boolean) => {
    setAutostartState(enabled)
    try {
      setAutostartState(await invoke<boolean>("set_autostart", { enabled }))
    } catch {
      setAutostartState(await invoke<boolean>("get_autostart").catch(() => !enabled))
    }
  }, [])

  const setPlacement = useCallback(async (next: Placement) => {
    setPlacementState(next)
    await invoke("set_window_placement", { placement: next }).catch(() => {})
  }, [])

  return {
    shortcut,
    shortcutError,
    setShortcut,
    autostart,
    setAutostart,
    placement,
    setPlacement,
  }
}
