import { useEffect, useState } from "react";
import Sidebar, { type Page } from "./components/Sidebar";
import TitleBar from "./components/TitleBar";
import { getSettings, type Settings } from "./lib/settings";
import { useUpdater } from "./lib/useUpdater";
import PomodoroPage from "./pages/PomodoroPage";
import SettingsPage from "./pages/SettingsPage";

export default function App() {
  const [page, setPage] = useState<Page>("pomodoro");
  const [settings, setSettings] = useState<Settings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const updater = useUpdater();

  useEffect(() => {
    getSettings().then(setSettings, (reason) => setError(String(reason)));
  }, []);

  const theme = settings?.theme;
  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
  }, [theme]);

  // Render nothing until the theme is known, so the wrong one never flashes.
  if (!settings && !error) return null;

  return (
    <div className="flex h-screen flex-col bg-chrome text-ink">
      <TitleBar />
      {settings ? (
        <div className="flex min-h-0 flex-1">
          <Sidebar page={page} onNavigate={setPage} />
          <main className="min-w-0 flex-1 overflow-y-auto rounded-tl-xl border-t border-l border-line bg-surface p-8">
            {page === "pomodoro" ? (
              <PomodoroPage />
            ) : (
              <SettingsPage
                settings={settings}
                onChange={(changes) =>
                  setSettings((current) => current && { ...current, ...changes })
                }
                updater={updater}
              />
            )}
          </main>
        </div>
      ) : (
        <p role="alert" className="p-8">
          Omnify couldn't load your settings: {error}
        </p>
      )}
    </div>
  );
}
