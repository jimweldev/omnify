import { useId, useRef } from "react";
import { Trash2 } from "lucide-react";
import { METHODS, type ApiRequest, type DailyDraft, type Reply } from "../lib/daily";
import { insertGroups, type InsertGroup, type InsertOption } from "../lib/requestValues";
import type { CredentialSummary } from "../lib/vault";
import { iconButtonClass } from "./buttons";
import Field, { errorProps, FieldError, inputClass } from "./Field";
import { errorOf, withForm } from "./form";
import ReplyView from "./ReplyView";

interface TextFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  groups: InsertGroup[];
  placeholder?: string;
  error?: string;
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
  error,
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
    spellCheck: false,
    className: inputClass,
    ...errorProps(`${id}-error`, error),
  };
  return (
    <div>
      <div className="mb-1.5 flex h-5 items-center justify-between gap-4">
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
      <FieldError id={`${id}-error`} message={error} />
    </div>
  );
}

interface Props {
  index: number;
  credentials: CredentialSummary[];
  /** The known response fields of each request before this one. */
  earlier: string[][];
  /** How it went in the last test. */
  reply: Reply | undefined;
  onRemove: () => void;
}

/** One request of a daily task. */
const RequestFields = withForm({
  // These are only used for their types.
  defaultValues: {} as DailyDraft,
  props: {} as Props,
  render: function Render({ form, index, credentials, earlier, reply, onRemove }) {
    const fieldsId = useId();
    const checkErrorId = useId();
    const number = index + 1;

    return (
      <fieldset className="rounded-xl border border-line px-4 pt-2 pb-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold">Request {number}</h3>
          <button
            type="button"
            aria-label={`Remove request ${number}`}
            data-tooltip="Remove"
            className={`-mr-2 ${iconButtonClass}`}
            onClick={onRemove}
          >
            <Trash2 size={16} />
          </button>
        </div>
        <div className="mt-1 space-y-4">
          <div className="flex items-start gap-2">
            <form.Field name={`requests[${index}].method`}>
              {({ state, handleChange }) => (
                <Field label="Method">
                  <select
                    value={state.value}
                    onChange={(event) =>
                      handleChange(event.target.value as ApiRequest["method"])
                    }
                    className={inputClass}
                  >
                    {METHODS.map((method) => (
                      <option key={method}>{method}</option>
                    ))}
                  </select>
                </Field>
              )}
            </form.Field>
            <div className="min-w-0 flex-1">
              <form.Field name={`requests[${index}].url`}>
                {({ state, handleChange }) => (
                  <TextField
                    label="URL"
                    error={errorOf(state)}
                    placeholder="https://"
                    value={state.value}
                    onChange={handleChange}
                    groups={insertGroups("url", credentials, earlier)}
                  />
                )}
              </form.Field>
            </div>
          </div>
          <form.Field name={`requests[${index}].headers`}>
            {({ state, handleChange }) => (
              <TextField
                label="Headers (optional)"
                rows={2}
                placeholder="Name: value"
                value={state.value}
                onChange={handleChange}
                groups={insertGroups("headers", credentials, earlier)}
              />
            )}
          </form.Field>
          <form.Field name={`requests[${index}].body`}>
            {({ state, handleChange }) => (
              <TextField
                label="Body (optional)"
                rows={4}
                value={state.value}
                onChange={handleChange}
                groups={insertGroups("body", credentials, earlier)}
              />
            )}
          </form.Field>
          <div role="group" aria-label="Success check">
            <p className="text-sm font-medium">Success check (optional)</p>
            <p className="mt-1 mb-2 text-sm text-muted">
              For servers that answer 200 OK even when something failed. Separate several
              accepted values with commas.
            </p>
            <form.Field name={`requests[${index}].checkField`}>
              {(field) => (
                <form.Field name={`requests[${index}].checkValues`}>
                  {(values) => (
                    <>
                      <div className="flex items-center gap-2">
                        <input
                          aria-label="Response field"
                          placeholder="Response field"
                          list={fieldsId}
                          spellCheck={false}
                          value={field.state.value}
                          onChange={(event) => field.handleChange(event.target.value)}
                          className={inputClass}
                          {...errorProps(checkErrorId, errorOf(field.state))}
                        />
                        <datalist id={fieldsId}>
                          {reply?.fields.map((name) => (
                            <option key={name} value={name} />
                          ))}
                        </datalist>
                        <span className="shrink-0 text-sm">must be</span>
                        <input
                          aria-label="Accepted values"
                          placeholder="Value"
                          spellCheck={false}
                          value={values.state.value}
                          onChange={(event) => values.handleChange(event.target.value)}
                          className={inputClass}
                          {...errorProps(checkErrorId, errorOf(values.state))}
                        />
                      </div>
                      <FieldError
                        id={checkErrorId}
                        message={errorOf(field.state) ?? errorOf(values.state)}
                      />
                    </>
                  )}
                </form.Field>
              )}
            </form.Field>
          </div>
        </div>
        {reply && <ReplyView number={number} reply={reply} />}
      </fieldset>
    );
  },
});

export default RequestFields;
