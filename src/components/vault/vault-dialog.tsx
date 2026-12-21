import { useEffect, useState } from "react"
import { EyeIcon, EyeOffIcon, RefreshCwIcon, Trash2Icon, WandSparklesIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { Textarea } from "@/components/ui/textarea"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import {
  generatePassword,
  KIND_LABELS,
  revealSecret,
  VAULT_KINDS,
  type VaultDraft,
  type VaultItem,
  type VaultKind,
} from "@/lib/vault"

const SECRET_LABEL: Record<VaultKind, string> = {
  password: "Password",
  api_key: "Key",
  note: "Note",
}

/** Add or edit a vault entry. Mount with a `key` so it starts fresh. */
export function VaultDialog({
  open,
  onOpenChange,
  item,
  defaultKind = "password",
  onSave,
  onDelete,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** The entry being edited; omit to add one. */
  item?: VaultItem
  defaultKind?: VaultKind
  onSave: (draft: VaultDraft) => Promise<void>
  onDelete?: () => void
}) {
  const [kind, setKind] = useState<VaultKind>(item?.kind ?? defaultKind)
  const [title, setTitle] = useState(item?.title ?? "")
  const [username, setUsername] = useState(item?.username ?? "")
  const [url, setUrl] = useState(item?.url ?? "")
  const [secret, setSecret] = useState("")
  const [notes, setNotes] = useState("")
  const [showSecret, setShowSecret] = useState(!item)
  // Editing: decrypt the stored values into the form first.
  const [loading, setLoading] = useState(!!item)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!item) return
    let cancelled = false
    Promise.all([revealSecret(item.secret), item.notes ? revealSecret(item.notes) : ""])
      .then(([s, n]) => {
        if (cancelled) return
        setSecret(s)
        setNotes(n)
      })
      .catch((e) => !cancelled && setError(String(e)))
      .finally(() => !cancelled && setLoading(false))
    return () => {
      cancelled = true
    }
  }, [item])

  const canSave = title.trim() !== "" && secret !== "" && !loading && !saving

  async function save(event: React.FormEvent) {
    event.preventDefault()
    if (!canSave) return
    setSaving(true)
    setError(null)
    try {
      await onSave({ kind, title, username, url, secret, notes })
    } catch (e) {
      setError(String(e))
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={save} className="flex flex-col gap-6" autoComplete="off">
          <DialogHeader>
            <DialogTitle>{item ? `Edit ${KIND_LABELS[kind].toLowerCase()}` : "New vault item"}</DialogTitle>
            <DialogDescription>
              Encrypted with your Windows account before it&apos;s saved.
            </DialogDescription>
          </DialogHeader>

          {loading ? (
            <div className="flex justify-center py-10">
              <Spinner />
            </div>
          ) : (
            <FieldGroup>
              <ToggleGroup
                variant="outline"
                spacing={1}
                className="w-full"
                value={[kind]}
                onValueChange={(value) => {
                  const next = value[0]
                  if (next) setKind(next as VaultKind)
                }}
              >
                {VAULT_KINDS.map((k) => (
                  <ToggleGroupItem
                    key={k}
                    value={k}
                    className="flex-1 aria-pressed:border-primary aria-pressed:bg-primary/10 aria-pressed:text-primary"
                  >
                    {KIND_LABELS[k]}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>

              <Field>
                <FieldLabel htmlFor="vault-title">Name</FieldLabel>
                <Input
                  id="vault-title"
                  autoFocus={!item}
                  placeholder={
                    kind === "api_key"
                      ? "e.g. OpenRouter, Stripe test key"
                      : kind === "note"
                        ? "e.g. Wi-Fi, recovery codes"
                        : "e.g. GitHub, Gmail"
                  }
                  value={title}
                  maxLength={120}
                  onChange={(e) => setTitle(e.currentTarget.value)}
                />
              </Field>

              {kind !== "note" && (
                <div className="grid grid-cols-2 gap-3">
                  <Field>
                    <FieldLabel htmlFor="vault-username">
                      {kind === "api_key" ? "Account" : "Username or email"}
                    </FieldLabel>
                    <Input
                      id="vault-username"
                      value={username}
                      maxLength={200}
                      spellCheck={false}
                      onChange={(e) => setUsername(e.currentTarget.value)}
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="vault-url">Website</FieldLabel>
                    <Input
                      id="vault-url"
                      placeholder="github.com"
                      value={url}
                      maxLength={300}
                      spellCheck={false}
                      onChange={(e) => setUrl(e.currentTarget.value)}
                    />
                  </Field>
                </div>
              )}

              <Field>
                <FieldLabel htmlFor="vault-secret">{SECRET_LABEL[kind]}</FieldLabel>
                {kind === "note" ? (
                  <Textarea
                    id="vault-secret"
                    rows={5}
                    spellCheck={false}
                    value={secret}
                    onChange={(e) => setSecret(e.currentTarget.value)}
                    className="font-mono text-sm"
                  />
                ) : (
                  <InputGroup>
                    <InputGroupInput
                      id="vault-secret"
                      type={showSecret ? "text" : "password"}
                      spellCheck={false}
                      autoComplete="new-password"
                      value={secret}
                      onChange={(e) => setSecret(e.currentTarget.value)}
                      className="font-mono"
                    />
                    <InputGroupAddon align="inline-end">
                      <InputGroupButton
                        size="icon-xs"
                        aria-label={showSecret ? "Hide" : "Show"}
                        onClick={() => setShowSecret((s) => !s)}
                      >
                        {showSecret ? <EyeOffIcon /> : <EyeIcon />}
                      </InputGroupButton>
                      {kind === "password" && (
                        <InputGroupButton
                          size="icon-xs"
                          aria-label="Generate a strong password"
                          title="Generate a strong password"
                          onClick={() => {
                            setSecret(generatePassword())
                            setShowSecret(true)
                          }}
                        >
                          {secret ? <RefreshCwIcon /> : <WandSparklesIcon />}
                        </InputGroupButton>
                      )}
                    </InputGroupAddon>
                  </InputGroup>
                )}
                {kind === "password" && !secret && (
                  <FieldDescription>Use the wand to generate a strong one.</FieldDescription>
                )}
              </Field>

              {kind !== "note" && (
                <Field>
                  <FieldLabel htmlFor="vault-notes">Notes</FieldLabel>
                  <Textarea
                    id="vault-notes"
                    rows={2}
                    placeholder="Optional, also encrypted"
                    value={notes}
                    onChange={(e) => setNotes(e.currentTarget.value)}
                  />
                </Field>
              )}
            </FieldGroup>
          )}

          {error && <p className="text-sm text-destructive">{error}</p>}

          <DialogFooter className="sm:justify-between">
            {onDelete ? (
              <Button type="button" variant="ghost" className="text-destructive" onClick={onDelete}>
                <Trash2Icon data-icon="inline-start" />
                Delete
              </Button>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={!canSave}>
                {saving ? "Saving…" : "Save"}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
