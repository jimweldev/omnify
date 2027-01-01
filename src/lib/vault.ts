import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

export type CredentialKind = "login" | "secret" | "client" | "cookies";

export interface Credential {
  kind: CredentialKind;
  name: string;
  /** The client ID for clients. Empty for secrets and cookies. */
  username: string;
  /** The password, secret, client secret or cookies. */
  secret: string;
  url: string;
  notes: string;
  /** The cookies to keep after signing in, separated by commas. Empty for all of them. */
  cookieNames: string;
  /** Unix seconds when the cookies expire, or null if that isn't known. Only for cookies. */
  expires: number | null;
}

export interface Cookies {
  /** As sent in a `Cookie` header. */
  header: string;
  count: number;
  /** Unix seconds of the first one to expire, or null if the website doesn't say. */
  expires: number | null;
}

export type CredentialSummary =
  | ({ status: "readable"; id: string } & Omit<Credential, "secret" | "notes" | "cookieNames">)
  /** Encrypted with a key this PC doesn't have. */
  | { status: "unreadable"; id: string };

/** How long before cookies expire it is time to replace them. */
const EXPIRY_NOTICE_SECONDS = 3 * 24 * 60 * 60;

/** Also true for cookies that have expired already. */
export const expiresSoon = (expires: number) =>
  expires - Date.now() / 1000 < EXPIRY_NOTICE_SECONDS;

export function describeExpiry(expires: number | null) {
  if (expires === null) return "Expiry date unknown";
  const date = new Date(expires * 1000);
  const when = date.toLocaleDateString(undefined, { dateStyle: "medium" });
  return `${date.getTime() <= Date.now() ? "Expired" : "Expires"} on ${when}`;
}

/** Field labels. Empty for secrets and cookies, which have no username field. */
export const USERNAME_LABEL: Record<CredentialKind, string> = {
  login: "Username",
  secret: "",
  client: "Client ID",
  cookies: "",
};

export const SECRET_LABEL: Record<CredentialKind, string> = {
  login: "Password",
  secret: "Secret",
  client: "Client secret",
  cookies: "Cookies",
};

export const listCredentials = () => invoke<CredentialSummary[]>("vault_list");
export const getCredential = (id: string) => invoke<Credential>("vault_get", { id });
export const saveCredential = (id: string | null, credential: Credential) =>
  invoke<void>("vault_save", { id, credential });
/** Asks for confirmation. Resolves to false if cancelled. */
export const deleteCredential = (id: string) => invoke<boolean>("vault_delete", { id });
/** Cleared from the clipboard after 30 seconds. */
export const copyCredential = (id: string, field: "username" | "secret") =>
  invoke<void>("vault_copy", { id, field });
/** Asks where to save the vault, protected by the password. Resolves to null if cancelled. */
export const exportVault = (password: string) =>
  invoke<{ path: string; credentials: number; people: number; unreadable: number } | null>("vault_export", { password });
/** Asks for a vault file. Resolves to its path, or null if cancelled. */
export const chooseVaultFile = () => invoke<string | null>("vault_choose_import");
/** Adds the credentials and people that are missing or can't be read on this PC. */
export const importVault = (path: string, password: string) =>
  invoke<{ credentials: number; people: number; kept: number }>("vault_import", { path, password });
/** Opens the website in a window and resolves to its cookies when the user closes that window. */
export const signIn = (url: string, names: string) => invoke<Cookies>("sign_in", { url, names });
/** Signs the sign-in window out of every website. Cookies in the vault stay. */
export const clearSignIns = () => invoke<void>("clear_sign_ins");
/** Called when a credential was saved or deleted. */
export const onVaultChanged = (handler: () => void) => listen("vault-changed", handler);
