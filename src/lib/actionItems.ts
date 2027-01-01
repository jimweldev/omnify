import { useCallback, useEffect, useState } from "react";
import { getAutoBackup, onBackupChanged } from "./backup";
import { listDaily, onDailyChanged, type DailyTask } from "./daily";
import { expiresSoon, listCredentials, onVaultChanged } from "./vault";

/** Something the user has to fix. It goes away by itself once it is fixed. */
export type ActionItem =
  /** The requests failed or weren't sent. `cookiesId` is a credential that may be the cause. */
  | {
      type: "task";
      task: DailyTask & { lastRun: NonNullable<DailyTask["lastRun"]> };
      cookiesId: string | null;
    }
  | { type: "cookies"; id: string; name: string; expires: number }
  | { type: "backup"; error: string };

export interface ActionItems {
  items: ActionItem[] | null;
  error: string | null;
  reload: () => Promise<void>;
}

/** Cookies expire without any event, so look again now and then. */
const RELOAD_INTERVAL = 60 * 60 * 1000;

function needsAction({ enabled, requests, autoSend, lastRun }: DailyTask) {
  if (!enabled || !requests.length || !lastRun || lastRun.dismissed) return false;
  // A missed reminder is too late to do anything about.
  return lastRun.status === "failed" || (lastRun.status === "missed" && autoSend);
}

async function findItems(): Promise<ActionItem[]> {
  const [tasks, credentials, backup] = await Promise.all([
    listDaily(),
    listCredentials(),
    getAutoBackup(),
  ]);
  const cookies = credentials.flatMap((item) =>
    item.status === "readable" && item.kind === "cookies" ? [item] : [],
  );
  const items: ActionItem[] = [];
  if (backup.enabled && backup.error) items.push({ type: "backup", error: backup.error });
  for (const task of tasks) {
    const { lastRun } = task;
    if (!lastRun || !needsAction(task)) continue;
    const used = Object.values(task.vault);
    const cookiesId =
      lastRun.status === "failed" ? cookies.find(({ id }) => used.includes(id))?.id : null;
    items.push({ type: "task", task: { ...task, lastRun }, cookiesId: cookiesId ?? null });
  }
  for (const { id, name, expires } of cookies) {
    if (expires !== null && expiresSoon(expires)) items.push({ type: "cookies", id, name, expires });
  }
  return items;
}

export function useActionItems(): ActionItems {
  const [items, setItems] = useState<ActionItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(
    () =>
      findItems().then(
        (found) => {
          setItems(found);
          setError(null);
        },
        (reason) => setError(`Couldn't load your action items: ${reason}`),
      ),
    [],
  );

  useEffect(() => {
    reload();
    const listeners = [onDailyChanged(reload), onVaultChanged(reload), onBackupChanged(reload)];
    const timer = setInterval(reload, RELOAD_INTERVAL);
    window.addEventListener("focus", reload);
    return () => {
      for (const unlisten of listeners) unlisten.then((stop) => stop(), console.error);
      clearInterval(timer);
      window.removeEventListener("focus", reload);
    };
  }, [reload]);

  return { items, error, reload };
}
