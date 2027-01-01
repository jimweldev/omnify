import { toast } from "sonner";
import { z } from "zod";
import { showError } from "../lib/toast";
import { exportVault, importVault } from "../lib/vault";
import { buttonClass, primaryButtonClass } from "./buttons";
import Dialog from "./Dialog";
import { submitWith, useAppForm, validationLogic } from "./form";

const MIN_PASSWORD = 12;

const EXPORT_SCHEMA = z
  .object({
    password: z.string().min(MIN_PASSWORD, `Use at least ${MIN_PASSWORD} characters`),
    repeated: z.string(),
  })
  .refine(({ password, repeated }) => password === repeated, {
    path: ["repeated"],
    message: "The passwords don't match",
    // Also when the password is too short.
    when: () => true,
  });

const IMPORT_SCHEMA = z.object({ password: z.string().min(1, "Enter the password") });

/** Such as "2 credentials and 1 person". */
const describe = ({ credentials, people }: { credentials: number; people: number }) =>
  [
    credentials && `${credentials} ${credentials === 1 ? "credential" : "credentials"}`,
    people && `${people} ${people === 1 ? "person" : "people"}`,
  ]
    .filter(Boolean)
    .join(" and ");

interface ButtonsProps {
  submit: string;
  busy: boolean;
  onClose: () => void;
}

function Buttons({ submit, busy, onClose }: ButtonsProps) {
  return (
    <div className="flex gap-2 border-t border-line px-6 py-4">
      <button type="submit" className={primaryButtonClass} disabled={busy}>
        {submit}
      </button>
      <button type="button" className={buttonClass} onClick={onClose}>
        Cancel
      </button>
    </div>
  );
}

/** Asks for a password, then where to save the vault file. */
export function ExportVaultDialog({ onClose }: { onClose: () => void }) {
  const form = useAppForm({
    defaultValues: { password: "", repeated: "" },
    validationLogic,
    validators: { onDynamic: EXPORT_SCHEMA },
    onSubmit: async ({ value }) => {
      try {
        const saved = await exportVault(value.password);
        if (!saved) return;
        toast.success(`${describe(saved)} exported`, {
          description: saved.unreadable
            ? `Saved to ${saved.path}. ${saved.unreadable} from another PC couldn't be included.`
            : `Saved to ${saved.path}`,
        });
        onClose();
      } catch (reason) {
        showError(String(reason));
      }
    },
  });

  return (
    <Dialog title="Export the vault" onClose={onClose}>
      <form noValidate onSubmit={submitWith(form)}>
        <div className="space-y-4 px-6 pb-6">
          <p className="text-sm text-muted">
            Saves every credential and family member in a file protected by a password, so you can
            open it on another PC. Keep the password somewhere safe: without it, nobody can open the file.
          </p>
          <form.AppField name="password">
            {(field) => (
              <field.Input
                label="Password"
                type="password"
                data-autofocus
                autoComplete="new-password"
              />
            )}
          </form.AppField>
          <form.AppField name="repeated">
            {(field) => (
              <field.Input label="Repeat the password" type="password" autoComplete="new-password" />
            )}
          </form.AppField>
        </div>
        <form.Subscribe selector={(state) => state.isSubmitting}>
          {(busy) => <Buttons submit="Choose where to save…" busy={busy} onClose={onClose} />}
        </form.Subscribe>
      </form>
    </Dialog>
  );
}

interface ImportProps {
  /** The chosen vault file. */
  path: string;
  onClose: () => void;
}

export function ImportVaultDialog({ path, onClose }: ImportProps) {
  const form = useAppForm({
    defaultValues: { password: "" },
    validationLogic,
    validators: { onDynamic: IMPORT_SCHEMA },
    onSubmit: async ({ value }) => {
      try {
        const { kept, ...added } = await importVault(path, value.password);
        const imported = describe(added);
        toast.success(imported ? `${imported} imported` : "Nothing new to import", {
          description: kept ? `${kept} already in Omnify, left as they are.` : undefined,
        });
        onClose();
      } catch (reason) {
        showError(String(reason));
      }
    },
  });

  return (
    <Dialog title="Import a vault" onClose={onClose}>
      <form noValidate onSubmit={submitWith(form)}>
        <div className="space-y-4 px-6 pb-6">
          <p className="text-sm break-words text-muted">
            Enter the password that was chosen when {path.split(/[\\/]/).pop()} was exported.
            Credentials and people that are already in Omnify stay as they are.
          </p>
          <form.AppField name="password">
            {(field) => (
              <field.Input label="Password" type="password" data-autofocus autoComplete="off" />
            )}
          </form.AppField>
        </div>
        <form.Subscribe selector={(state) => state.isSubmitting}>
          {(busy) => <Buttons submit="Import" busy={busy} onClose={onClose} />}
        </form.Subscribe>
      </form>
    </Dialog>
  );
}
