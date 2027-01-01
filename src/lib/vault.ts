import { invoke } from "@tauri-apps/api/core";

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
/** Opens the website in a window and resolves to its cookies when the user closes that window. */
export const signIn = (url: string, names: string) => invoke<Cookies>("sign_in", { url, names });
/** Signs the sign-in window out of every website. Cookies in the vault stay. */
export const clearSignIns = () => invoke<void>("clear_sign_ins");
