import { useEffect, useState, type ReactNode } from "react";
import { getVersion } from "@tauri-apps/api/app";
import { Moon, Sun, type LucideIcon } from "lucide-react";
import ShortcutInput from "../components/ShortcutInput";
import { getSetting, setSetting } from "../lib/db";
import {
  backupDatabase,
  restoreDatabase,
  saveAutostart,
  saveShortcut,
  saveTheme,
  type Settings,
  type Theme,
} from "../lib/settings";
import type { Updater, UpdaterState } from "../lib/useUpdater";

const LAST_CHECK_KEY = "updater.last_checked_at";
const THEMES: { value: Theme; label: string; Icon: LucideIcon }[] = [
  { value: "light", label: "Light", Icon: Sun },
  { value: "dark", label: "Dark", Icon: Moon },
];

const buttonClass =
  "rounded-lg border border-line px-3.5 py-2 text-sm font-medium hover:bg-hover disabled:opacity-50";

function updaterMessage(state: UpdaterState): string {
  switch (state.status) {
    case "idle":
      return "Not checked since Omnify started";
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

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-7">
      <h2 className="font-display text-lg font-semibold">{title}</h2>
      <div className="mt-3 divide-y divide-line rounded-xl border border-line px-5">
        {children}
      </div>
    </section>
  );
}

interface RowProps {
  title: string;
  description?: ReactNode;
  error?: string | null;
  children: ReactNode;
}

function Row({ title, description, error, children }: RowProps) {
  return (
    <div className="flex items-center justify-between gap-6 py-4">
      <div className="min-w-0">
        <h3 className="font-medium">{title}</h3>
        {description && (
          <p className="mt-0.5 text-sm break-words text-muted select-text">
            {description}
          </p>
        )}
        {error && (
          <p role="alert" className="mt-0.5 text-sm break-words text-work-text select-text">
            {error}
          </p>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-2">{children}</div>
    </div>
  );
}

interface Props {
  settings: Settings;
  onChange: (changes: Partial<Settings>) => void;
  updater: Updater;
}

export default function SettingsPage({ settings, onChange, updater }: Props) {
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const [version, setVersion] = useState("");
  const [lastChecked, setLastChecked] = useState<string | null>(null);
  const [backupPath, setBackupPath] = useState<string | null>(null);
  const [dataBusy, setDataBusy] = useState(false);
  const { state, checkForUpdate, install } = updater;
  const updateBusy = state.status === "checking" || state.status === "installing";

  useEffect(() => {
    getVersion().then(setVersion, console.error);
    getSetting(LAST_CHECK_KEY).then(setLastChecked, console.error);
  }, []);

  /** Runs an action and shows its error, if any, on the given row. */
  async function attempt(row: string, action: () => Promise<void>) {
    setErrors((current) => ({ ...current, [row]: null }));
    try {
      await action();
    } catch (error) {
      setErrors((current) => ({ ...current, [row]: String(error) }));
    }
  }

  const changeShortcut = (keys: string) =>
    attempt("shortcut", async () => {
      await saveShortcut(keys);
      onChange({ shortcut: keys, shortcutError: null });
    });

  async function changeData(action: () => Promise<void>) {
    setDataBusy(true);
    setBackupPath(null);
    await attempt("data", action);
    setDataBusy(false);
  }

  const checkUpdates = () =>
    attempt("updates", async () => {
      if (!(await checkForUpdate())) return;
      const now = new Date().toISOString();
      await setSetting(LAST_CHECK_KEY, now);
      setLastChecked(now);
    });

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="font-display text-3xl font-semibold">Settings</h1>

      <Section title="General">
        <Row
          title="Start automatically"
          description={
            settings.autostartSupported
              ? "Omnify starts in the tray when you sign in, without opening its window."
              : "Not available in development builds."
          }
          error={errors.autostart}
        >
          <button
            type="button"
            role="switch"
            aria-label="Start automatically"
            aria-checked={settings.autostart}
            disabled={!settings.autostartSupported}
            onClick={() =>
              attempt("autostart", async () => {
                await saveAutostart(!settings.autostart);
                onChange({ autostart: !settings.autostart });
              })
            }
            className={`h-6 w-11 rounded-full p-0.5 transition-colors disabled:opacity-50 ${
              settings.autostart ? "bg-ink" : "bg-line-strong"
            }`}
          >
            <span
              className={`block size-5 rounded-full bg-surface transition-transform ${
                settings.autostart ? "translate-x-5" : ""
              }`}
            />
          </button>
        </Row>

        <Row title="Theme" error={errors.theme}>
          <div
            role="radiogroup"
            aria-label="Theme"
            className="flex rounded-lg border border-line p-1"
          >
            {THEMES.map(({ value, label, Icon }) => (
              <label
                key={value}
                className="flex items-center gap-2 rounded-md px-3 py-1 text-sm font-medium text-muted hover:text-ink has-checked:bg-ink has-checked:text-surface has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink"
              >
                <input
                  type="radio"
                  name="theme"
                  className="sr-only"
                  checked={settings.theme === value}
                  onChange={() =>
                    attempt("theme", async () => {
                      await saveTheme(value);
                      onChange({ theme: value });
                    })
                  }
                />
                <Icon size={15} strokeWidth={2} aria-hidden="true" />
                {label}
              </label>
            ))}
          </div>
        </Row>

        <Row
          title="Open Omnify"
          description="Works from any app. Include Ctrl, Alt or the Windows key."
          error={errors.shortcut ?? settings.shortcutError}
        >
          {settings.shortcut !== settings.defaultShortcut && (
            <button
              type="button"
              className={buttonClass}
              onClick={() => changeShortcut(settings.defaultShortcut)}
            >
              Reset
            </button>
          )}
          <ShortcutInput value={settings.shortcut} onChange={changeShortcut} />
        </Row>
      </Section>

      <Section title="Data">
        <Row
          title="Backup"
          description={
            backupPath
              ? `Saved to ${backupPath}`
              : "Restoring replaces all current data and restarts Omnify."
          }
          error={errors.data}
        >
          <button
            type="button"
            className={buttonClass}
            disabled={dataBusy}
            onClick={() => changeData(restoreDatabase)}
          >
            Restore…
          </button>
          <button
            type="button"
            className={buttonClass}
            disabled={dataBusy}
            onClick={() => changeData(async () => setBackupPath(await backupDatabase()))}
          >
            Back up…
          </button>
        </Row>
      </Section>

      <Section title="Updates">
        <Row
          title={`Omnify ${version}`}
          description={
            <>
              <span role="status">{updaterMessage(state)}</span>
              {lastChecked && (
                <span className="block">
                  Last checked {new Date(lastChecked).toLocaleString()}
                </span>
              )}
            </>
          }
          error={errors.updates}
        >
          <button
            type="button"
            className={buttonClass}
            disabled={updateBusy}
            onClick={() => (state.status === "available" ? install(state.update) : checkUpdates())}
          >
            {state.status === "available" ? "Install and restart" : "Check for updates"}
          </button>
        </Row>
      </Section>
    </div>
  );
}
