import { useCallback, useEffect, useRef, useState } from "react";
import { relaunch } from "@tauri-apps/plugin-process";
import { check, type Update } from "@tauri-apps/plugin-updater";
import { getSetting, setSetting } from "./db";
import { setShowOnNextStart } from "./settings";

const LAST_CHECK_KEY = "updater.last_checked_at";
/** Omnify stays open in the tray for days, so opening its window checks again. */
const RECHECK_AFTER = 60 * 60 * 1000;

export type UpdaterState =
  | { status: "idle" | "checking" | "current" }
  | { status: "available"; update: Update }
  | { status: "installing"; percent: number | null }
  | { status: "error"; message: string };

export type Updater = ReturnType<typeof useUpdater>;

export function useUpdater() {
  const [state, setState] = useState<UpdaterState>({ status: "idle" });

  const [lastChecked, setLastChecked] = useState<string | null>(null);
  // Whether the user started a check or an update. An automatic check must not replace it.
  const busy = useRef(false);
  const checkedAt = useRef(0);

  const find = useCallback(async (): Promise<UpdaterState> => {
    const update = await check({ timeout: 15_000 });
    checkedAt.current = Date.now();
    const now = new Date(checkedAt.current).toISOString();
    setLastChecked(now);
    setSetting(LAST_CHECK_KEY, now).catch(console.error);
    return update ? { status: "available", update } : { status: "current" };
  }, []);

  const checkForUpdate = useCallback(async () => {
    busy.current = true;
    setState({ status: "checking" });
    try {
      setState(await find());
    } catch (error) {
      setState({ status: "error", message: String(error) });
    }
    busy.current = false;
  }, [find]);

  // Checks when Omnify starts and when its window is opened later. Failing is fine, for
  // example while offline: the next time the window is opened tries again.
  useEffect(() => {
    getSetting(LAST_CHECK_KEY).then(
      (saved) => setLastChecked((current) => current ?? saved),
      console.error,
    );
    let checking = false;
    async function checkQuietly() {
      if (checking || busy.current || Date.now() - checkedAt.current < RECHECK_AFTER) return;
      checking = true;
      try {
        const found = await find();
        if (!busy.current) setState(found);
      } catch (error) {
        console.error("could not check for updates:", error);
      }
      checking = false;
    }
    checkQuietly();
    window.addEventListener("focus", checkQuietly);
    return () => window.removeEventListener("focus", checkQuietly);
  }, [find]);

  const install = useCallback(async (update: Update) => {
    let total = 0;
    let received = 0;
    busy.current = true;
    setState({ status: "installing", percent: null });
    try {
      await setShowOnNextStart(true);
      // On Windows the app exits here and the installer takes over.
      await update.downloadAndInstall((event) => {
        if (event.event === "Started") {
          total = event.data.contentLength ?? 0;
        } else if (event.event === "Progress") {
          received += event.data.chunkLength;
          setState({
            status: "installing",
            percent: total ? Math.round((received / total) * 100) : null,
          });
        }
      });
      await relaunch();
    } catch (error) {
      await setShowOnNextStart(false).catch(console.error);
      setState({ status: "error", message: String(error) });
      busy.current = false;
    }
  }, []);

  return { state, lastChecked, checkForUpdate, install };
}
