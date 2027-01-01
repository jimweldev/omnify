import type { ApiRequest } from "./daily";
import type { CredentialKind, CredentialSummary } from "./vault";

/** Something the Insert menu can put in a request. */
export interface InsertOption {
  label: string;
  text: string;
  /** Goes on a line of its own, for whole headers. */
  ownLine?: boolean;
}

export interface InsertGroup {
  label: string;
  options: InsertOption[];
}

type Part = "url" | "headers" | "body";

/** The names of a credential's values, also used as the names in a payload. */
const VAULT_FIELDS: Record<CredentialKind, string[]> = {
  login: ["username", "password"],
  secret: ["secret"],
  client: ["client_id", "client_secret"],
  cookies: ["cookies"],
};

const vaultValue = (name: string, field: string) => `{{vault.${name}.${field}}}`;
const responseValue = (number: number, field: string) => `{{request${number}.${field}}}`;

function signInHeader(name: string, kind: CredentialKind): InsertOption {
  if (kind === "cookies") {
    return { label: `Cookies: ${name}`, text: `Cookie: ${vaultValue(name, "cookies")}` };
  }
  if (kind === "secret") {
    return {
      label: `Bearer token: ${name}`,
      text: `Authorization: Bearer ${vaultValue(name, "secret")}`,
    };
  }
  return {
    label: `Basic sign-in: ${name}`,
    text: `Authorization: Basic ${vaultValue(name, "basic")}`,
  };
}

/** The response field that most likely holds the token. */
const tokenField = (fields: string[]) =>
  fields.find((field) => /access_?token$/i.test(field)) ??
  fields.find((field) => /token$/i.test(field)) ??
  "access_token";

/**
 * What can be inserted in one part of a request.
 * `earlier` has the known response fields of each request before it, empty until tested.
 */
export function insertGroups(
  part: Part,
  credentials: CredentialSummary[],
  earlier: string[][],
): InsertGroup[] {
  const usable = credentials.flatMap((item) =>
    item.status === "readable" && !/[{}]/.test(item.name) ? [item] : [],
  );
  const groups: InsertGroup[] = [];

  if (part === "headers") {
    groups.push({
      label: "Sign in",
      options: [
        ...earlier.map((fields, index) => ({
          label: `Bearer token from request ${index + 1}`,
          text: `Authorization: Bearer ${responseValue(index + 1, tokenField(fields))}`,
          ownLine: true,
        })),
        ...usable.map(({ name, kind }) => ({ ...signInHeader(name, kind), ownLine: true })),
      ],
    });
  }
  if (part === "body") {
    groups.push({
      label: "JSON payload",
      options: usable
        .filter(({ kind }) => kind === "login" || kind === "client")
        .map(({ name, kind }) => {
          const fields = VAULT_FIELDS[kind];
          const lines = fields.map((field) => `  "${field}": "${vaultValue(name, field)}"`);
          return {
            label: `${fields.join(" and ")}: ${name}`,
            text: `{\n${lines.join(",\n")}\n}`,
          };
        }),
    });
  }

  groups.push({
    label: "From the vault",
    options: usable.flatMap(({ name, kind }) =>
      VAULT_FIELDS[kind].map((field) => ({
        label: `${name}: ${field}`,
        text: vaultValue(name, field),
      })),
    ),
  });
  earlier.forEach((fields, index) => {
    groups.push({
      label: `From the response of request ${index + 1}`,
      options: (fields.length ? fields : ["access_token"]).map((field) => ({
        label: field,
        text: responseValue(index + 1, field),
      })),
    });
  });
  return groups.filter((group) => group.options.length > 0);
}

/**
 * Removes a request and renumbers what the later ones use. Values from the removed
 * request become `{{removed...}}`, which can't be saved until they are replaced.
 */
export function removeRequest(requests: ApiRequest[], removed: number): ApiRequest[] {
  const renumber = (text: string) =>
    text.replace(/\{\{\s*request(\d+)/g, (match, digits) => {
      const index = Number(digits) - 1;
      if (index === removed) return "{{removed";
      return index > removed ? `{{request${index}` : match;
    });
  return requests
    .filter((_, index) => index !== removed)
    .map((request) => ({
      ...request,
      url: renumber(request.url),
      headers: renumber(request.headers),
      body: renumber(request.body),
    }));
}
