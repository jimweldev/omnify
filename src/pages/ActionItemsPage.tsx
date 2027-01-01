import { useState, type ReactNode } from "react";
import { AlarmClock, CircleCheck, Cookie, HardDrive, X, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { buttonClass, iconButtonClass } from "../components/buttons";
import CredentialDialog from "../components/CredentialDialog";
import type { ActionItem, ActionItems } from "../lib/actionItems";
import { chooseBackupFolder, setAutoBackup } from "../lib/backup";
import { describeLastRun, dismissDaily, runDailyNow, type DailyTask } from "../lib/daily";
import { showError, showReplies } from "../lib/toast";
import { describeExpiry, getCredential, type Credential } from "../lib/vault";

interface RowProps {
  Icon: LucideIcon;
  title: string;
  detail: string;
  children: ReactNode;
}

function Row({ Icon, title, detail, children }: RowProps) {
  return (
    <li className="flex items-center gap-4 py-3">
      <Icon size={18} className="shrink-0 text-muted" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{title}</p>
        <p className="text-sm break-words text-work-text select-text">{detail}</p>
      </div>
      <div className="flex shrink-0 items-center gap-2">{children}</div>
    </li>
  );
}

export default function ActionItemsPage({ items, error, reload }: ActionItems) {
  const [editing, setEditing] = useState<{ id: string; credential: Credential } | null>(null);
  const [running, setRunning] = useState<string | null>(null);

  async function attempt(action: () => Promise<void>) {
    try {
      await action();
    } catch (reason) {
      showError(String(reason));
    }
    await reload();
  }

  async function run({ id, name }: DailyTask) {
    setRunning(id);
    await attempt(async () => showReplies(name, await runDailyNow(id)));
    setRunning(null);
  }

  const cookiesButton = (id: string, name: string) => (
    <button
      type="button"
      aria-label={`Update cookies for ${name}`}
      className={buttonClass}
      onClick={() =>
        attempt(async () => setEditing({ id, credential: await getCredential(id) }))
      }
    >
      Update cookies
    </button>
  );

  const row = (item: ActionItem) => {
    if (item.type === "backup") {
      return (
        <Row key="backup" Icon={HardDrive} title="Automatic backup failed" detail={item.error}>
          <button
            type="button"
            className={buttonClass}
            onClick={() => attempt(chooseBackupFolder)}
          >
            Folder…
          </button>
          <button
            type="button"
            className={buttonClass}
            onClick={() => attempt(() => setAutoBackup(true))}
          >
            Try again
          </button>
        </Row>
      );
    }
    if (item.type === "cookies") {
      const { id, name, expires } = item;
      return (
        <Row key={id} Icon={Cookie} title={name} detail={describeExpiry(expires)}>
          {cookiesButton(id, name)}
        </Row>
      );
    }
    const { task, cookiesId } = item;
    return (
      <Row key={task.id} Icon={AlarmClock} title={task.name} detail={describeLastRun(task.lastRun)}>
        {cookiesId && cookiesButton(cookiesId, task.name)}
        <button
          type="button"
          aria-label={`Run ${task.name} again`}
          className={buttonClass}
          disabled={running !== null}
          onClick={() => run(task)}
        >
          Run again
        </button>
        <button
          type="button"
          aria-label={`Dismiss ${task.name}`}
          data-tooltip="Dismiss"
          className={iconButtonClass}
          onClick={() => attempt(() => dismissDaily(task.id))}
        >
          <X size={17} />
        </button>
      </Row>
    );
  };

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="font-display text-3xl font-semibold">Action items</h1>
      {!!items?.length && (
        <p className="mt-2 text-sm text-muted">They go away by themselves once they're fixed.</p>
      )}
      {error && (
        <p role="alert" className="mt-3 text-sm text-work-text select-text">
          {error}
        </p>
      )}

      {items?.length === 0 && (
        <div className="mt-20 flex flex-col items-center text-center">
          <CircleCheck size={36} strokeWidth={1.5} className="text-muted" aria-hidden="true" />
          <h2 className="mt-4 font-display text-lg font-semibold">Nothing to fix</h2>
          <p className="mt-1 max-w-sm text-sm text-muted">
            Daily tasks with API requests that failed or were missed show up here, and cookies in
            the vault that are about to expire. So do automatic backups that failed.
          </p>
        </div>
      )}

      {!!items?.length && (
        <ul className="mt-5 divide-y divide-line rounded-xl border border-line px-5">
          {items.map(row)}
        </ul>
      )}

      {editing && (
        <CredentialDialog
          editing={editing}
          onDone={(done) => {
            setEditing(null);
            if (!done) return;
            toast.success(done);
            reload();
          }}
        />
      )}
    </div>
  );
}
