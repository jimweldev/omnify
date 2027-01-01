import { useCallback, useEffect, useState } from "react";
import { APP_BODY_ID } from "./components/Dialog";
import SearchDialog from "./components/SearchDialog";
import Sidebar, { type Page } from "./components/Sidebar";
import TitleBar from "./components/TitleBar";
import Toaster from "./components/Toaster";
import Tooltips from "./components/Tooltips";
import { useActionItems } from "./lib/actionItems";
import { getSettings, type Settings } from "./lib/settings";
import { clearOldTrash, type TrashRef } from "./lib/trash";
import { useUpdater } from "./lib/useUpdater";
import ActionItemsPage from "./pages/ActionItemsPage";
import ChessPage from "./pages/ChessPage";
import CubePage from "./pages/CubePage";
import DailyPage from "./pages/DailyPage";
import FamilyPage from "./pages/FamilyPage";
import NotesPage from "./pages/NotesPage";
import PomodoroPage from "./pages/PomodoroPage";
import SettingsPage from "./pages/SettingsPage";
import TodoPage from "./pages/TodoPage";
import TrashPage from "./pages/TrashPage";
import VaultPage from "./pages/VaultPage";

/** These fill the window and scroll their own parts. */
const FULL_PAGES: Page[] = ["notes", "todo", "family", "chess", "cube"];
const PAGE_OF = { note: "notes", todo: "todo", daily: "daily", person: "family" } as const;

export default function App() {
  const [page, setPage] = useState<Page>("pomodoro");
  const [settings, setSettings] = useState<Settings | null>(null);
  const [searching, setSearching] = useState(false);
  /** What the page should show after a search. */
  const [found, setFound] = useState<TrashRef | null>(null);
  const [error, setError] = useState<string | null>(null);
  const updater = useUpdater();
  const actionItems = useActionItems();

  useEffect(() => {
    getSettings().then(setSettings, (reason) => setError(String(reason)));
  }, []);

  useEffect(() => {
    clearOldTrash().catch(console.error);
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!event.ctrlKey || event.altKey || event.shiftKey || event.key.toLowerCase() !== "k") return;
      event.preventDefault();
      // Not on top of another dialog.
      if (!document.getElementById(APP_BODY_ID)?.hasAttribute("inert")) setSearching(true);
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, []);

  const closeSearch = useCallback(() => setSearching(false), []);

  function navigate(next: Page, item: TrashRef | null = null) {
    setPage(next);
    setFound(item);
  }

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
            onNavigate={navigate}
            onSearch={() => setSearching(true)}
            updateAvailable={updater.state.status === "available"}
            actionItems={actionItems.items?.length ?? 0}
          />
          <main
            className={`min-w-0 flex-1 rounded-tl-xl bg-surface ${
              FULL_PAGES.includes(page) ? "overflow-hidden" : "overflow-y-auto p-8"
            }`}
          >
            {page === "pomodoro" && <PomodoroPage />}
            {page === "todo" && <TodoPage found={found} />}
            {page === "daily" && <DailyPage found={found} />}
            {page === "actions" && <ActionItemsPage {...actionItems} />}
            {page === "notes" && <NotesPage found={found} />}
            {page === "family" && <FamilyPage found={found} />}
            {page === "chess" && <ChessPage />}
            {page === "cube" && <CubePage />}
            {page === "vault" && <VaultPage />}
            {page === "trash" && <TrashPage />}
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
      {searching && (
        <SearchDialog
          onClose={closeSearch}
          onOpen={(item) => {
            setSearching(false);
            // A new object, so finding the same thing again shows it again.
            navigate(PAGE_OF[item.kind], { ...item });
          }}
        />
      )}
      {settings && <Toaster theme={settings.theme} />}
      <Tooltips />
    </div>
  );
}
