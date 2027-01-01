import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

/** Resolves to the backup's path, or null if cancelled. */
export const backupDatabase = () => invoke<string | null>("backup_database");
/** Restarts the app on success, so it resolves only if cancelled. */
export const restoreDatabase = () => invoke<void>("restore_database");

export interface AutoBackup {
  enabled: boolean;
  folder: string;
  isDefaultFolder: boolean;
  /** Unix milliseconds, or null if there is no automatic backup in the folder. */
  lastSaved: number | null;
  error: string | null;
}

export const getAutoBackup = () => invoke<AutoBackup>("auto_backup_status");
/** Switching it on also saves today's backup, if there is none yet. */
export const setAutoBackup = (enabled: boolean) => invoke<void>("set_auto_backup", { enabled });
/** Asks for a folder. Nothing changes if cancelled. */
export const chooseBackupFolder = () => invoke<void>("choose_backup_folder");
export const openBackupFolder = () => invoke<void>("open_backup_folder");
/** Called when an automatic backup was saved or failed. */
export const onBackupChanged = (handler: () => void) => listen("backup-changed", handler);
