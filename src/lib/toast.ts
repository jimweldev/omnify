import { toast } from "sonner";
import type { Reply } from "./daily";

const ERROR_DURATION = 10_000;

/** Shows a failed action. It stays longer than other toasts, so there is time to read it. */
export const showError = (message: string) => toast.error(message, { duration: ERROR_DURATION });

/** What the server says in its own words, such as "You've already checked in today". */
function serverMessage(body: string) {
  try {
    const message: unknown = JSON.parse(body)?.message;
    return typeof message === "string" ? message.trim() : "";
  } catch {
    return "";
  }
}

/** Shows how a daily task's requests went. The last one is where they stopped or finished. */
export function showReplies(name: string, replies: Reply[]) {
  const last: Reply | undefined = replies[replies.length - 1];
  if (!last) return;
  if (last.ok) {
    toast.success(name, { description: serverMessage(last.body) || last.message });
  } else {
    const where = replies.length > 1 ? `Request ${replies.length}: ` : "";
    toast.error(`${name} failed`, {
      description: where + last.message,
      duration: ERROR_DURATION,
    });
  }
}
