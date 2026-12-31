import { invoke } from "@tauri-apps/api/core";

export type Theme = "light" | "dark";

export interface Settings {
  theme: Theme;
  shortcut: string;
  defaultShortcut: string;
  shortcutError: string | null;
  autostart: boolean;
  autostartSupported: boolean;
}

export const getSettings = () => invoke<Settings>("get_settings");
export const saveTheme = (theme: Theme) => invoke<void>("set_theme", { theme });
export const saveShortcut = (keys: string) => invoke<void>("set_shortcut", { keys });
export const saveAutostart = (enabled: boolean) => invoke<void>("set_autostart", { enabled });

/** Resolves to the backup's path, or null if cancelled. */
export const backupDatabase = () => invoke<string | null>("backup_database");
/** Restarts the app on success, so it resolves only if cancelled. */
export const restoreDatabase = () => invoke<void>("restore_database");
export const setShowOnNextStart = (show: boolean) =>
  invoke<void>("set_show_on_next_start", { show });
