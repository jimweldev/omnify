import { invoke } from "@tauri-apps/api/core";
import type { Phase } from "./pomodoro";

export type Theme = "light" | "dark";

export interface ChimeSettings {
  work: boolean;
  break: boolean;
  /** Percent, 0 to 100. */
  volume: number;
}

export interface Settings {
  theme: Theme;
  chimes: ChimeSettings;
  shortcut: string;
  defaultShortcut: string;
  shortcutError: string | null;
  autostart: boolean;
  autostartSupported: boolean;
  startMaximized: boolean;
  notifications: boolean;
}

export const getSettings = () => invoke<Settings>("get_settings");
export const saveTheme = (theme: Theme) => invoke<void>("set_theme", { theme });
export const saveChimes = (chimes: ChimeSettings) => invoke<void>("set_chimes", { chimes });
/** Resolves when the chime ends. */
export const previewChime = (phase: Phase) => invoke<void>("preview_chime", { phase });
export const saveShortcut = (keys: string) => invoke<void>("set_shortcut", { keys });
export const saveAutostart = (enabled: boolean) => invoke<void>("set_autostart", { enabled });
/** Used the next time Omnify starts. */
export const saveStartMaximized = (enabled: boolean) =>
  invoke<void>("set_start_maximized", { enabled });
/** Whether to show desktop notifications. */
export const saveNotifications = (enabled: boolean) =>
  invoke<void>("set_notifications", { enabled });

/** Resolves to the backup's path, or null if cancelled. */
export const backupDatabase = () => invoke<string | null>("backup_database");
/** Restarts the app on success, so it resolves only if cancelled. */
export const restoreDatabase = () => invoke<void>("restore_database");
export const setShowOnNextStart = (show: boolean) =>
  invoke<void>("set_show_on_next_start", { show });
