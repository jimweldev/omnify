import { useCallback, useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { buttonClass, iconButtonClass, primaryButtonClass } from "../components/buttons";
import Dialog from "../components/Dialog";
import { ITEM_ICON, ITEM_LABEL } from "../components/itemKind";
import { showError } from "../lib/toast";
import {
  clearOldTrash,
  daysLeft,
  deleteForever,
  KEPT_DAYS,
  listTrash,
  onRestored,
  restore,
  type TrashItem,
} from "../lib/trash";

function describe({ kind, deletedAt }: TrashItem) {
  const days = daysLeft(deletedAt);
  const left = days === 1 ? "1 day left" : `${days} days left`;
  return `${ITEM_LABEL[kind]}, ${left}`;
}

export default function TrashPage() {
  const [items, setItems] = useState<TrashItem[] | null>(null);
  /** What to delete for good, once confirmed. */
  const [deleting, setDeleting] = useState<TrashItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    () =>
      listTrash().then(
        (found) => {
          setItems(found);
          setError(null);
        },
        (reason) => setError(`Couldn't load the trash: ${reason}`),
      ),
    [],
  );

  useEffect(() => {
    clearOldTrash().catch(console.error).finally(load);
    return onRestored(load);
  }, [load]);

  async function attempt(action: () => Promise<void>) {
    try {
      await action();
    } catch (reason) {
      showError(String(reason));
    }
    await load();
  }

  return (
    <div className="mx-auto max-w-2xl">
      <div className="flex items-center justify-between">
        <h1 className="font-display text-3xl font-semibold">Trash</h1>
        {!!items?.length && (
          <button type="button" className={buttonClass} onClick={() => setDeleting(items)}>
            Empty trash
          </button>
        )}
      </div>
      {!!items?.length && (
        <p className="mt-2 text-sm text-muted">
          Everything here is deleted for good after {KEPT_DAYS} days.
        </p>
      )}
      {error && (
        <p role="alert" className="mt-3 text-sm text-work-text select-text">
          {error}
        </p>
      )}

      {items?.length === 0 && (
        <div className="mt-20 flex flex-col items-center text-center">
          <Trash2 size={36} strokeWidth={1.5} className="text-muted" aria-hidden="true" />
          <h2 className="mt-4 font-display text-lg font-semibold">The trash is empty</h2>
          <p className="mt-1 max-w-sm text-sm text-muted">
            Notes, todos, daily tasks and family members you delete stay here for {KEPT_DAYS} days.
            Vault credentials don't: deleting one is permanent.
          </p>
        </div>
      )}

      {!!items?.length && (
        <ul className="mt-5 divide-y divide-line rounded-xl border border-line px-5">
          {items.map((item) => {
            const Icon = ITEM_ICON[item.kind];
            return (
              <li key={item.id} className="flex items-center gap-4 py-3">
                <Icon size={18} className="shrink-0 text-muted" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{item.title}</p>
                  <p className="text-sm text-muted">{describe(item)}</p>
                </div>
                <button
                  type="button"
                  aria-label={`Restore ${item.title}`}
                  className={buttonClass}
                  onClick={() => attempt(() => restore(item))}
                >
                  Restore
                </button>
                <button
                  type="button"
                  aria-label={`Delete ${item.title} forever`}
                  data-tooltip="Delete forever"
                  className={iconButtonClass}
                  onClick={() => setDeleting([item])}
                >
                  <Trash2 size={17} />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {deleting && (
        <Dialog
          title={deleting.length === 1 ? "Delete this forever?" : `Delete ${deleting.length} items forever?`}
          onClose={() => setDeleting(null)}
        >
          <p className="px-6 pb-6 text-sm wrap-anywhere">
            {deleting.length === 1 ? `"${deleting[0].title}" can't` : "They can't"} be restored after
            this, except from a backup.
          </p>
          <div className="flex gap-2 border-t border-line px-6 py-4">
            <button
              type="button"
              className={primaryButtonClass}
              onClick={() => {
                setDeleting(null);
                attempt(() => deleteForever(deleting));
              }}
            >
              Delete forever
            </button>
            <button
              type="button"
              data-autofocus
              className={buttonClass}
              onClick={() => setDeleting(null)}
            >
              Cancel
            </button>
          </div>
        </Dialog>
      )}
    </div>
  );
}
