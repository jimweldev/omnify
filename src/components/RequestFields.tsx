import { useId, useRef } from "react";
import { Trash2 } from "lucide-react";
import { METHODS, type ApiRequest, type Reply } from "../lib/daily";
import { insertGroups, type InsertGroup, type InsertOption } from "../lib/requestValues";
import type { CredentialSummary } from "../lib/vault";
import { iconButtonClass } from "./buttons";
import Field, { inputClass } from "./Field";
import ReplyView from "./ReplyView";

interface TextFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  groups: InsertGroup[];
  placeholder?: string;
  required?: boolean;
  /** One line if left out. */
  rows?: number;
}

/** A text field with a menu that inserts vault values and earlier responses. */
function TextField({
  label,
  value,
  onChange,
  groups,
  placeholder,
  required,
  rows,
}: TextFieldProps) {
  const id = useId();
  const field = useRef<HTMLInputElement & HTMLTextAreaElement>(null);

  function insert({ text, ownLine }: InsertOption) {
    const element = field.current;
    if (!element) return;
    let before = value.slice(0, element.selectionStart ?? value.length);
    let after = value.slice(element.selectionEnd ?? value.length);
    if (ownLine) {
      before = value.trimEnd() && `${value.trimEnd()}\n`;
      after = "";
    }
    onChange(before + text + after);
    const cursor = before.length + text.length;
    // After React has shown the new text.
    requestAnimationFrame(() => {
      element.focus();
      element.setSelectionRange(cursor, cursor);
    });
  }

  const props = {
    id,
    ref: field,
    value,
    placeholder,
    required,
    spellCheck: false,
    className: inputClass,
  };
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-4">
        <label htmlFor={id} className="text-sm font-medium">
          {label}
        </label>
        {groups.length > 0 && (
          <select
            aria-label={`Insert in ${label}`}
            value=""
            onChange={(event) => {
              const [group, option] = event.target.value.split("-").map(Number);
              insert(groups[group].options[option]);
            }}
            className="w-24 rounded-md bg-surface px-1 py-0.5 text-sm text-muted hover:bg-hover hover:text-ink"
          >
            <option value="" disabled>
              Insert…
            </option>
            {groups.map((group, groupIndex) => (
              <optgroup key={group.label} label={group.label}>
                {group.options.map((option, optionIndex) => (
                  <option key={option.label} value={`${groupIndex}-${optionIndex}`}>
                    {option.label}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        )}
      </div>
      {rows ? (
        <textarea {...props} rows={rows} onChange={(event) => onChange(event.target.value)} />
      ) : (
        <input {...props} onChange={(event) => onChange(event.target.value)} />
      )}
    </div>
  );
}

interface Props {
  /** Counts from 1. */
  number: number;
  request: ApiRequest;
  credentials: CredentialSummary[];
  /** The known response fields of each request before this one. */
  earlier: string[][];
  /** How it went in the last test. */
  reply: Reply | undefined;
  onChange: (request: ApiRequest) => void;
  onRemove: () => void;
}

export default function RequestFields({
  number,
  request,
  credentials,
  earlier,
  reply,
  onChange,
  onRemove,
}: Props) {
  const fieldsId = useId();
  const change = (changes: Partial<ApiRequest>) => onChange({ ...request, ...changes });

  return (
    <fieldset className="rounded-xl border border-line px-4 pt-2 pb-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold">Request {number}</h3>
        <button
          type="button"
          aria-label={`Remove request ${number}`}
          title="Remove"
          className={`-mr-2 ${iconButtonClass}`}
          onClick={onRemove}
        >
          <Trash2 size={16} />
        </button>
      </div>
      <div className="mt-1 space-y-4">
        <div className="flex items-end gap-2">
          <Field label="Method">
            <select
              value={request.method}
              onChange={(event) => change({ method: event.target.value as ApiRequest["method"] })}
              className={inputClass}
            >
              {METHODS.map((method) => (
                <option key={method}>{method}</option>
              ))}
            </select>
          </Field>
          <div className="min-w-0 flex-1">
            <TextField
              label="URL"
              required
              placeholder="https://"
              value={request.url}
              onChange={(url) => change({ url })}
              groups={insertGroups("url", credentials, earlier)}
            />
          </div>
        </div>
        <TextField
          label="Headers (optional)"
          rows={2}
          placeholder="Name: value"
          value={request.headers}
          onChange={(headers) => change({ headers })}
          groups={insertGroups("headers", credentials, earlier)}
        />
        <TextField
          label="Body (optional)"
          rows={4}
          value={request.body}
          onChange={(body) => change({ body })}
          groups={insertGroups("body", credentials, earlier)}
        />
        <div role="group" aria-label="Success check">
          <p className="text-sm font-medium">Success check (optional)</p>
          <p className="mt-1 mb-2 text-sm text-muted">
            For servers that answer 200 OK even when something failed. Separate several accepted
            values with commas.
          </p>
          <div className="flex items-center gap-2">
            <input
              aria-label="Response field"
              placeholder="Response field"
              list={fieldsId}
              spellCheck={false}
              value={request.checkField}
              onChange={(event) => change({ checkField: event.target.value })}
              className={inputClass}
            />
            <datalist id={fieldsId}>
              {reply?.fields.map((field) => (
                <option key={field} value={field} />
              ))}
            </datalist>
            <span className="shrink-0 text-sm">must be</span>
            <input
              aria-label="Accepted values"
              placeholder="Value"
              spellCheck={false}
              value={request.checkValues}
              onChange={(event) => change({ checkValues: event.target.value })}
              className={inputClass}
            />
          </div>
        </div>
      </div>
      {reply && <ReplyView number={number} reply={reply} />}
    </fieldset>
  );
}
