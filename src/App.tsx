import { useEffect, useState } from "react";
import { APP_BODY_ID } from "./components/Dialog";
import Sidebar, { type Page } from "./components/Sidebar";
import TitleBar from "./components/TitleBar";
import Toaster from "./components/Toaster";
import Tooltips from "./components/Tooltips";
import { useActionItems } from "./lib/actionItems";
import { getSettings, type Settings } from "./lib/settings";
import { useUpdater } from "./lib/useUpdater";
import ActionItemsPage from "./pages/ActionItemsPage";
import DailyPage from "./pages/DailyPage";
import NotesPage from "./pages/NotesPage";
import PomodoroPage from "./pages/PomodoroPage";
import SettingsPage from "./pages/SettingsPage";
import TodoPage from "./pages/TodoPage";
import VaultPage from "./pages/VaultPage";

export default function App() {
  const [page, setPage] = useState<Page>("pomodoro");
  const [settings, setSettings] = useState<Settings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const updater = useUpdater();
  const actionItems = useActionItems();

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
    <div className="flex h-screen flex-col bg-frame text-ink">
      <TitleBar />
      {settings ? (
        <div id={APP_BODY_ID} className="flex min-h-0 flex-1">
          <Sidebar
            page={page}
            onNavigate={setPage}
            updateAvailable={updater.state.status === "available"}
            actionItems={actionItems.items?.length ?? 0}
          />
          <main
            className={`min-w-0 flex-1 rounded-tl-xl bg-surface ${
              page === "notes" || page === "todo" ? "overflow-hidden" : "overflow-y-auto p-8"
            }`}
          >
            {page === "pomodoro" && <PomodoroPage />}
            {page === "todo" && <TodoPage />}
            {page === "daily" && <DailyPage />}
            {page === "actions" && <ActionItemsPage {...actionItems} />}
            {page === "notes" && <NotesPage />}
            {page === "vault" && <VaultPage />}
            {page === "settings" && (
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
        <p role="alert" className="flex-1 bg-surface p-8">
          Omnify couldn't load your settings: {error}
        </p>
      )}
      {settings && <Toaster theme={settings.theme} />}
      <Tooltips />
    </div>
  );
}
