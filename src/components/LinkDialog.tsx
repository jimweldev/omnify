import { z } from "zod";
import { buttonClass, primaryButtonClass } from "./buttons";
import Dialog from "./Dialog";
import { required, submitWith, useAppForm, validationLogic } from "./form";

/** Lets people leave out https:// and mailto:. */
function toUrl(text: string) {
  const trimmed = text.trim();
  if (/^(https?:\/\/|mailto:|tel:)/i.test(trimmed)) return trimmed;
  return /^[^\s/:@]+@[^\s/:@]+$/.test(trimmed) ? `mailto:${trimmed}` : `https://${trimmed}`;
}

const SCHEMA = z.object({
  url: required("Enter a link").refine(
    (text) => !/\s/.test(text.trim()) && URL.canParse(toUrl(text)),
    "Enter a link, such as https://example.com",
  ),
});

interface Props {
  /** The link to edit, or an empty string to add one. */
  url: string;
  onSave: (url: string) => void;
  onRemove: () => void;
  onClose: () => void;
}

export default function LinkDialog({ url, onSave, onRemove, onClose }: Props) {
  const form = useAppForm({
    defaultValues: { url },
    validationLogic,
    validators: { onDynamic: SCHEMA },
    onSubmit: ({ value }) => onSave(toUrl(value.url)),
  });

  return (
    <Dialog title={url ? "Edit link" : "Add link"} onClose={onClose}>
      <form noValidate onSubmit={submitWith(form)}>
        <div className="px-6 pb-6">
          <form.AppField name="url">
            {(field) => (
              <field.Input
                label="Link"
                placeholder="https://"
                data-autofocus
                autoComplete="off"
                spellCheck={false}
              />
            )}
          </form.AppField>
        </div>
        <div className="flex gap-2 border-t border-line px-6 py-4">
          <button type="submit" className={primaryButtonClass}>
            Save
          </button>
          <button type="button" className={buttonClass} onClick={onClose}>
            Cancel
          </button>
          {url && (
            <button
              type="button"
              className={`ml-auto text-work-text ${buttonClass}`}
              onClick={onRemove}
            >
              Remove link
            </button>
          )}
        </div>
      </form>
    </Dialog>
  );
}
