import { useCallback, useState } from "react";
import { relaunch } from "@tauri-apps/plugin-process";
import { check, type Update } from "@tauri-apps/plugin-updater";
import { setShowOnNextStart } from "./settings";

export type UpdaterState =
  | { status: "idle" | "checking" | "current" }
  | { status: "available"; update: Update }
  | { status: "installing"; percent: number | null }
  | { status: "error"; message: string };

export type Updater = ReturnType<typeof useUpdater>;

export function useUpdater() {
  const [state, setState] = useState<UpdaterState>({ status: "idle" });

  /** Resolves to true if the update server answered. */
  const checkForUpdate = useCallback(async () => {
    setState({ status: "checking" });
    try {
      const update = await check({ timeout: 15_000 });
      setState(update ? { status: "available", update } : { status: "current" });
      return true;
    } catch (error) {
      setState({ status: "error", message: String(error) });
      return false;
    }
  }, []);

  const install = useCallback(async (update: Update) => {
    let total = 0;
    let received = 0;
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
    }
  }, []);

  return { state, checkForUpdate, install };
}
