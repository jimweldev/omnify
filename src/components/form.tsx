import type { ComponentProps, FormEvent } from "react";
import {
  createFormHook,
  createFormHookContexts,
  revalidateLogic,
  useSelector,
} from "@tanstack/react-form";
import { z } from "zod";
import Field, { inputClass } from "./Field";

// Zod would otherwise try to generate code, which the app's security policy blocks.
z.config({ jitless: true });

/** Text that can't be empty or only spaces. */
export const required = (message: string) => z.string().trim().min(1, message);

/** Checks a form when it is submitted, and from then on as it changes. */
export const validationLogic = revalidateLogic();

const { fieldContext, formContext, useFieldContext } = createFormHookContexts();

/** The first thing that is wrong with a field. */
export const errorOf = ({ meta }: { meta: { errors: unknown[] } }) =>
  (meta.errors[0] as { message: string } | undefined)?.message;

type InputProps = { label: string } & Omit<ComponentProps<"input">, "value" | "onChange">;

/** A labelled text input, for use in `form.AppField`. */
function Input({ label, className = "", ...props }: InputProps) {
  const field = useFieldContext<string>();
  const state = useSelector(field.store);
  return (
    <Field label={label} error={errorOf(state)}>
      <input
        {...props}
        value={state.value}
        onChange={(event) => field.handleChange(event.target.value)}
        className={`${inputClass} ${className}`}
      />
    </Field>
  );
}

/** Like `Input`, with several lines. */
function TextArea({ label, rows }: { label: string; rows: number }) {
  const field = useFieldContext<string>();
  const state = useSelector(field.store);
  return (
    <Field label={label} error={errorOf(state)}>
      <textarea
        rows={rows}
        value={state.value}
        onChange={(event) => field.handleChange(event.target.value)}
        className={inputClass}
      />
    </Field>
  );
}

export const { useAppForm, withForm } = createFormHook({
  fieldContext,
  formContext,
  fieldComponents: { Input, TextArea },
  formComponents: {},
});

/** Submits the form. If something is wrong, moves the focus to the first problem. */
export const submitWith =
  (form: { handleSubmit: () => Promise<void> }) => async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const element = event.currentTarget;
    await form.handleSubmit();
    // After React has marked the fields.
    requestAnimationFrame(() =>
      element.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
    );
  };
