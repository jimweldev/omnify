import { toast } from "sonner";

/** Shows a failed action. It stays longer than other toasts, so there is time to read it. */
export const showError = (message: string) => toast.error(message, { duration: 10_000 });
