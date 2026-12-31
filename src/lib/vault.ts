import { invoke } from "@tauri-apps/api/core";

export type CredentialKind = "login" | "secret" | "client";

export interface Credential {
  kind: CredentialKind;
  name: string;
  /** The client ID for clients. Empty for single secrets. */
  username: string;
  /** The password, secret or client secret. */
  secret: string;
  url: string;
  notes: string;
}

export type CredentialSummary =
  | ({ status: "readable"; id: string } & Omit<Credential, "secret" | "notes">)
  /** Encrypted with a key this PC doesn't have. */
  | { status: "unreadable"; id: string };

/** Field labels. Empty for single secrets, which have no username field. */
export const USERNAME_LABEL: Record<CredentialKind, string> = {
  login: "Username",
  secret: "",
  client: "Client ID",
};

export const SECRET_LABEL: Record<CredentialKind, string> = {
  login: "Password",
  secret: "Secret",
  client: "Client secret",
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
