import { invoke } from "@tauri-apps/api/core"

import { getDb } from "@/lib/db"

export const VAULT_KINDS = ["password", "api_key", "note"] as const
export type VaultKind = (typeof VAULT_KINDS)[number]

export const KIND_LABELS: Record<VaultKind, string> = {
  password: "Password",
  api_key: "API key",
  note: "Secure note",
}

export function isVaultKind(value: unknown): value is VaultKind {
  return VAULT_KINDS.includes(value as VaultKind)
}

/**
 * A vault entry as the UI holds it. `secret` and `notes` stay encrypted
 * (base64 DPAPI blobs); decrypt with `revealSecret` or `copySecret`.
 */
export interface VaultItem {
  id: number
  kind: VaultKind
  title: string
  username: string | null
  url: string | null
  secret: string
  notes: string | null
  updatedAt: number
}

/** What the add/edit dialog produces: plain text, encrypted on save. */
export interface VaultDraft {
  kind: VaultKind
  title: string
  username: string
  url: string
  secret: string
  notes: string
}

interface VaultRow {
  id: number
  kind: string
  title: string
  username: string | null
  url: string | null
  secret: string
  notes: string | null
  updated_at: number
}

function fromRow(row: VaultRow): VaultItem {
  return {
    id: row.id,
    kind: isVaultKind(row.kind) ? row.kind : "password",
    title: row.title,
    username: row.username,
    url: row.url,
    secret: row.secret,
    notes: row.notes,
    updatedAt: row.updated_at,
  }
}

const encrypt = (text: string) => invoke<string>("vault_encrypt", { text })

/** Decrypts a stored value (a secret or notes) to show it. */
export const revealSecret = (cipher: string) => invoke<string>("vault_reveal", { cipher })

/** Decrypts straight onto the clipboard; Rust clears it after 30 seconds. */
export const copySecret = (cipher: string) => invoke<void>("vault_copy", { cipher })

export async function listVaultItems(): Promise<VaultItem[]> {
  const db = await getDb()
  const rows = await db.select<VaultRow[]>(
    "SELECT id, kind, title, username, url, secret, notes, updated_at FROM vault_items ORDER BY title COLLATE NOCASE, id",
  )
  return rows.map(fromRow)
}

const orNull = (text: string) => text.trim() || null

export async function createVaultItem(draft: VaultDraft): Promise<void> {
  const [secret, notes] = await Promise.all([
    encrypt(draft.secret),
    draft.notes.trim() ? encrypt(draft.notes) : null,
  ])
  const now = Date.now()
  const db = await getDb()
  await db.execute(
    "INSERT INTO vault_items (kind, title, username, url, secret, notes, created_at, updated_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $7)",
    [draft.kind, draft.title.trim(), orNull(draft.username), orNull(draft.url), secret, notes, now],
  )
}

export async function updateVaultItem(id: number, draft: VaultDraft): Promise<void> {
  const [secret, notes] = await Promise.all([
    encrypt(draft.secret),
    draft.notes.trim() ? encrypt(draft.notes) : null,
  ])
  const db = await getDb()
  await db.execute(
    "UPDATE vault_items SET kind = $1, title = $2, username = $3, url = $4, secret = $5, notes = $6, updated_at = $7 WHERE id = $8",
    [
      draft.kind,
      draft.title.trim(),
      orNull(draft.username),
      orNull(draft.url),
      secret,
      notes,
      Date.now(),
      id,
    ],
  )
}

export async function deleteVaultItem(id: number): Promise<void> {
  const db = await getDb()
  await db.execute("DELETE FROM vault_items WHERE id = $1", [id])
}

const CHARSETS = {
  lower: "abcdefghijkmnopqrstuvwxyz",
  upper: "ABCDEFGHJKLMNPQRSTUVWXYZ",
  digits: "23456789",
  symbols: "!@#$%^&*-_=+?",
}

/** A random password using the browser's CSPRNG, with every character class present. */
export function generatePassword(length = 20, symbols = true): string {
  const sets = [CHARSETS.lower, CHARSETS.upper, CHARSETS.digits]
  if (symbols) sets.push(CHARSETS.symbols)
  const all = sets.join("")
  const pick = (chars: string) => {
    // Rejection sampling avoids modulo bias.
    const limit = 256 - (256 % chars.length)
    const buf = new Uint8Array(1)
    do crypto.getRandomValues(buf)
    while (buf[0] >= limit)
    return chars[buf[0] % chars.length]
  }
  const out = sets.map(pick)
  while (out.length < length) out.push(pick(all))
  // Fisher–Yates shuffle so the guaranteed characters aren't always first.
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor((crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32) * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out.join("")
}
