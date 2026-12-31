import { useCallback, useEffect, useState } from "react";
import { getVersion } from "@tauri-apps/api/app";
import { getSetting, setSetting } from "./lib/db";
import { useUpdater, type UpdaterState } from "./lib/useUpdater";

const LAST_CHECK_KEY = "updater.last_checked_at";

function updaterMessage(state: UpdaterState): string {
  switch (state.status) {
    case "idle":
      return "Not checked yet";
    case "checking":
      return "Checking for updates…";
    case "current":
      return "Omnify is up to date";
    case "available":
      return `Version ${state.update.version} is available`;
    case "installing":
      return state.percent === null
        ? "Downloading update…"
        : `Downloading update… ${state.percent}%`;
    case "error":
      return `Update failed: ${state.message}`;
  }
}

export default function App() {
  const [version, setVersion] = useState("");
  const [database, setDatabase] = useState("Connecting…");
  const [lastChecked, setLastChecked] = useState<string | null>(null);
  const { state, checkForUpdate, install } = useUpdater();

  useEffect(() => {
    getVersion().then(setVersion, console.error);
    getSetting(LAST_CHECK_KEY).then(
      (value) => {
        setLastChecked(value);
        setDatabase("Connected");
      },
      (error) => setDatabase(`Failed: ${error}`),
    );
  }, []);

  const handleCheck = useCallback(async () => {
    if (!(await checkForUpdate())) return;
    const now = new Date().toISOString();
    try {
      await setSetting(LAST_CHECK_KEY, now);
      setLastChecked(now);
    } catch (error) {
      setDatabase(`Failed: ${error}`);
    }
  }, [checkForUpdate]);

  const busy = state.status === "checking" || state.status === "installing";

  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center gap-6 p-8">
      <h1 className="text-3xl font-semibold">
        Omnify{" "}
        {version && <span className="text-base font-normal text-zinc-400">v{version}</span>}
      </h1>

      <section className="rounded-lg border border-zinc-800 p-4">
        <h2 className="font-medium">Database</h2>
        <p className="mt-1 text-sm break-words text-zinc-400">{database}</p>
      </section>

      <section className="rounded-lg border border-zinc-800 p-4">
        <h2 className="font-medium">Updates</h2>
        <p role="status" className="mt-1 text-sm break-words text-zinc-400">
          {updaterMessage(state)}
        </p>
        {lastChecked && (
          <p className="mt-1 text-sm text-zinc-400">
            Last checked {new Date(lastChecked).toLocaleString()}
          </p>
        )}
        <button
          type="button"
          disabled={busy}
          onClick={() => (state.status === "available" ? install(state.update) : handleCheck())}
          className="mt-4 rounded-md bg-sky-700 px-4 py-2 text-sm font-medium text-white hover:bg-sky-600 disabled:opacity-50"
        >
          {state.status === "available" ? "Install and restart" : "Check for updates"}
        </button>
      </section>
    </main>
  );
}
