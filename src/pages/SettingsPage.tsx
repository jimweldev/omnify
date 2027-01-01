import { useEffect, useState, type ReactNode } from "react";
import { getVersion } from "@tauri-apps/api/app";
import { Moon, Sun, Volume2, type LucideIcon } from "lucide-react";
import { buttonClass } from "../components/buttons";
import Segmented from "../components/Segmented";
import ShortcutInput from "../components/ShortcutInput";
import Switch from "../components/Switch";
import VolumeSlider from "../components/VolumeSlider";
import type { Phase } from "../lib/pomodoro";
import {
  backupDatabase,
  previewChime,
  restoreDatabase,
  saveAutostart,
  saveChimes,
  saveNotifications,
  saveShortcut,
  saveStartMaximized,
  saveTheme,
  type ChimeSettings,
  type Settings,
  type Theme,
} from "../lib/settings";
import type { Updater, UpdaterState } from "../lib/useUpdater";

const THEMES: { value: Theme; label: string; Icon: LucideIcon }[] = [
  { value: "light", label: "Light", Icon: Sun },
  { value: "dark", label: "Dark", Icon: Moon },
];

const CHIMES: { phase: Phase; title: string; description: string }[] = [
  { phase: "work", title: "Work chime", description: "Three rising notes when work starts." },
  { phase: "break", title: "Break chime", description: "Two falling notes when a break starts." },
];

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
  const [backupPath, setBackupPath] = useState<string | null>(null);
  const [dataBusy, setDataBusy] = useState(false);
  const [chimePlaying, setChimePlaying] = useState(false);
  const { state, lastChecked, checkForUpdate, install } = updater;
  const updateBusy = state.status === "checking" || state.status === "installing";

  useEffect(() => {
    getVersion().then(setVersion, console.error);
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

  const changeChimes = (row: string, changes: Partial<ChimeSettings>) =>
    attempt(row, async () => {
      const chimes = { ...settings.chimes, ...changes };
      await saveChimes(chimes);
      onChange({ chimes });
    });

  async function playChime(phase: Phase) {
    setChimePlaying(true);
    await attempt(phase, () => previewChime(phase));
    setChimePlaying(false);
  }

  async function changeData(action: () => Promise<void>) {
    setDataBusy(true);
    setBackupPath(null);
    await attempt("data", action);
    setDataBusy(false);
  }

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
          <Switch
            label="Start automatically"
            checked={settings.autostart}
            disabled={!settings.autostartSupported}
            onChange={(autostart) =>
              attempt("autostart", async () => {
                await saveAutostart(autostart);
                onChange({ autostart });
              })
            }
          />
        </Row>

        <Row
          title="Start maximized"
          description="The window fills the screen the next time Omnify starts. Otherwise it opens in the center."
          error={errors.startMaximized}
        >
          <Switch
            label="Start maximized"
            checked={settings.startMaximized}
            onChange={(startMaximized) =>
              attempt("startMaximized", async () => {
                await saveStartMaximized(startMaximized);
                onChange({ startMaximized });
              })
            }
          />
        </Row>

        <Row
          title="Desktop notifications"
          description="For daily tasks and requests that fail. The daily task alarm still plays when this is off."
          error={errors.notifications}
        >
          <Switch
            label="Desktop notifications"
            checked={settings.notifications}
            onChange={(notifications) =>
              attempt("notifications", async () => {
                await saveNotifications(notifications);
                onChange({ notifications });
              })
            }
          />
        </Row>

        <Row title="Theme" error={errors.theme}>
          <Segmented
            label="Theme"
            value={settings.theme}
            options={THEMES}
            onChange={(theme) =>
              attempt("theme", async () => {
                await saveTheme(theme);
                onChange({ theme });
              })
            }
          />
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

      <Section title="Pomodoro">
        {CHIMES.map(({ phase, title, description }) => (
          <Row key={phase} title={title} description={description} error={errors[phase]}>
            <button
              type="button"
              aria-label={`Play the ${title.toLowerCase()}`}
              className={`mr-2 flex items-center gap-2 ${buttonClass}`}
              disabled={chimePlaying}
              onClick={() => playChime(phase)}
            >
              <Volume2 size={15} strokeWidth={2} aria-hidden="true" />
              Play
            </button>
            <Switch
              label={title}
              checked={settings.chimes[phase]}
              onChange={(enabled) => changeChimes(phase, { [phase]: enabled })}
            />
          </Row>
        ))}
        <Row title="Chime volume" error={errors.volume}>
          <VolumeSlider
            value={settings.chimes.volume}
            onCommit={(volume) => changeChimes("volume", { volume })}
          />
        </Row>
      </Section>

      <Section title="Data">
        <Row
          title="Backup"
          description={
            backupPath
              ? `Saved to ${backupPath}`
              : "Restoring replaces all current data and restarts Omnify. Vault credentials in a backup can only be read by your Windows account on this PC."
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
        >
          <button
            type="button"
            className={buttonClass}
            disabled={updateBusy}
            onClick={() => (state.status === "available" ? install(state.update) : checkForUpdate())}
          >
            {state.status === "available" ? "Install and restart" : "Check for updates"}
          </button>
        </Row>
      </Section>
    </div>
  );
}
