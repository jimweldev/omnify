import { useEffect, useRef, useState } from "react"
import {
  CopyIcon,
  EyeIcon,
  EyeOffIcon,
  KeyRoundIcon,
  LockKeyholeIcon,
  PencilIcon,
  PlusIcon,
  SearchIcon,
  ShieldCheckIcon,
  StickyNoteIcon,
  UserIcon,
  type LucideIcon,
} from "lucide-react"
import { toast } from "sonner"
import { cn } from "cn"

import { PageHeader } from "@/components/page-header"
import { VaultDialog } from "@/components/vault/vault-dialog"
import { Alert, AlertDescription } from "@/components/ui/alert"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"
import { Spinner } from "@/components/ui/spinner"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { useVault } from "@/hooks/use-vault"
import {
  copySecret,
  KIND_LABELS,
  revealSecret,
  VAULT_KINDS,
  type VaultItem,
  type VaultKind,
} from "@/lib/vault"

/** A revealed value hides itself again after this long. */
const HIDE_AFTER_MS = 20_000

const KIND_ICON: Record<VaultKind, LucideIcon> = {
  password: KeyRoundIcon,
  api_key: LockKeyholeIcon,
  note: StickyNoteIcon,
}

const KIND_TINT: Record<VaultKind, string> = {
  password: "bg-primary/10 text-primary",
  api_key: "bg-warning/20 text-amber-700 dark:text-warning",
  note: "bg-success/12 text-success",
}

type Filter = "all" | VaultKind

export function VaultView({ active }: { active: boolean }) {
  const { items, loading, error, save, remove } = useVault()
  const [query, setQuery] = useState("")
  const [filter, setFilter] = useState<Filter>("all")
  // null closed, "new" adding, else the item being edited.
  const [editing, setEditing] = useState<VaultItem | "new" | null>(null)
  const [dialogKey, setDialogKey] = useState(0)
  const [deleting, setDeleting] = useState<VaultItem | null>(null)
  const searchRef = useRef<HTMLInputElement>(null)

  // Ctrl+F searches, Ctrl+N adds, while this screen is open.
  useEffect(() => {
    if (!active) return
    function onKeyDown(event: KeyboardEvent) {
      if (!event.ctrlKey || event.altKey || event.shiftKey) return
      const key = event.key.toLowerCase()
      if (key === "f") {
        event.preventDefault()
        searchRef.current?.focus()
      } else if (key === "n") {
        event.preventDefault()
        open("new")
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [active])

  function open(target: VaultItem | "new") {
    setDialogKey((k) => k + 1)
    setEditing(target)
  }

  const q = query.trim().toLowerCase()
  const visible = items.filter(
    (item) =>
      (filter === "all" || item.kind === filter) &&
      (!q ||
        item.title.toLowerCase().includes(q) ||
        item.username?.toLowerCase().includes(q) ||
        item.url?.toLowerCase().includes(q)),
  )
  const counts = Object.fromEntries(
    VAULT_KINDS.map((k) => [k, items.filter((i) => i.kind === k).length]),
  ) as Record<VaultKind, number>

  return (
    <div className="flex flex-1 justify-center overflow-y-auto p-6">
      <div className="flex w-full max-w-2xl flex-col gap-5">
        <PageHeader
          icon={ShieldCheckIcon}
          title="Vault"
          description="Passwords, API keys and notes, encrypted with your Windows account"
        >
          <Button onClick={() => open("new")}>
            <PlusIcon data-icon="inline-start" />
            New item
          </Button>
        </PageHeader>

        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {loading ? (
          <div className="flex justify-center py-12">
            <Spinner />
          </div>
        ) : items.length === 0 ? (
          <Empty className="flex-none border bg-card">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <ShieldCheckIcon />
              </EmptyMedia>
              <EmptyTitle>Your vault is empty</EmptyTitle>
              <EmptyDescription>
                Save passwords, API keys and private notes. They&apos;re encrypted with your
                Windows account, so only you, signed in on this PC, can read them.
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button onClick={() => open("new")}>
                <PlusIcon data-icon="inline-start" />
                New item
              </Button>
            </EmptyContent>
          </Empty>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-3">
              <InputGroup className="h-9 min-w-56 flex-1 bg-card">
                <InputGroupAddon>
                  <SearchIcon />
                </InputGroupAddon>
                <InputGroupInput
                  ref={searchRef}
                  aria-label="Search the vault"
                  placeholder="Search names, usernames, websites…"
                  value={query}
                  onChange={(e) => setQuery(e.currentTarget.value)}
                />
              </InputGroup>
              <ToggleGroup
                variant="outline"
                size="sm"
                className="bg-card"
                value={[filter]}
                onValueChange={(value) => value[0] && setFilter(value[0] as Filter)}
              >
                <ToggleGroupItem value="all" className="aria-pressed:bg-muted">
                  All <span className="text-muted-foreground tabular-nums">{items.length}</span>
                </ToggleGroupItem>
                {VAULT_KINDS.map((k) => (
                  <ToggleGroupItem key={k} value={k} className="aria-pressed:bg-muted">
                    {KIND_LABELS[k]}s{" "}
                    <span className="text-muted-foreground tabular-nums">{counts[k]}</span>
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            </div>

            {visible.length === 0 ? (
              <p className="py-10 text-center text-sm text-muted-foreground">
                Nothing matches “{query}”.
              </p>
            ) : (
              <ul className="flex flex-col divide-y overflow-hidden rounded-xl border bg-card shadow-xs">
                {visible.map((item) => (
                  <VaultRow
                    key={item.id}
                    item={item}
                    screenActive={active}
                    onEdit={() => open(item)}
                  />
                ))}
              </ul>
            )}
          </>
        )}
      </div>

      {editing !== null && (
        <VaultDialog
          key={dialogKey}
          open
          onOpenChange={(isOpen) => !isOpen && setEditing(null)}
          item={editing === "new" ? undefined : editing}
          defaultKind={filter === "all" ? "password" : filter}
          onSave={async (draft) => {
            await save(editing === "new" ? null : editing.id, draft)
            setEditing(null)
            toast.success(editing === "new" ? "Saved to vault" : "Vault item updated", {
              description: draft.title,
            })
          }}
          onDelete={
            editing === "new"
              ? undefined
              : () => {
                  setDeleting(editing)
                  setEditing(null)
                }
          }
        />
      )}

      <AlertDialog open={deleting !== null} onOpenChange={(o) => !o && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “{deleting?.title}”?</AlertDialogTitle>
            <AlertDialogDescription>
              This removes it from the vault for good. There&apos;s no undo.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                if (deleting) void remove(deleting.id)
                setDeleting(null)
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

function VaultRow({
  item,
  screenActive,
  onEdit,
}: {
  item: VaultItem
  screenActive: boolean
  onEdit: () => void
}) {
  const [revealed, setRevealed] = useState<string | null>(null)
  const Icon = KIND_ICON[item.kind]

  // Hide again after a while, when leaving the screen, or when the value changes.
  useEffect(() => {
    if (revealed === null) return
    const id = window.setTimeout(() => setRevealed(null), HIDE_AFTER_MS)
    return () => window.clearTimeout(id)
  }, [revealed])
  useEffect(() => {
    if (!screenActive) setRevealed(null)
  }, [screenActive])
  useEffect(() => {
    setRevealed(null)
  }, [item.secret])
  useEffect(() => {
    const hide = () => document.hidden && setRevealed(null)
    document.addEventListener("visibilitychange", hide)
    return () => document.removeEventListener("visibilitychange", hide)
  }, [])

  async function toggleReveal() {
    if (revealed !== null) return setRevealed(null)
    try {
      setRevealed(await revealSecret(item.secret))
    } catch (e) {
      toast.error("Couldn't decrypt", { description: String(e) })
    }
  }

  async function copy(what: "secret" | "username") {
    try {
      if (what === "username" && item.username) {
        await navigator.clipboard.writeText(item.username)
        toast("Username copied")
      } else {
        await copySecret(item.secret)
        toast.success(`${item.kind === "note" ? "Note" : KIND_LABELS[item.kind]} copied`, {
          description: "Clipboard clears in 30 seconds.",
        })
      }
    } catch (e) {
      toast.error("Couldn't copy", { description: String(e) })
    }
  }

  const subtitle = [item.username, item.url].filter(Boolean).join(" · ")

  return (
    <li className="group/item flex items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/40">
      <div
        className={cn(
          "flex size-9 flex-none items-center justify-center rounded-lg",
          KIND_TINT[item.kind],
        )}
      >
        <Icon className="size-4" />
      </div>

      <button
        type="button"
        onClick={onEdit}
        className="flex min-w-0 flex-1 flex-col items-start gap-0.5 text-left outline-none focus-visible:underline"
      >
        <span className="w-full truncate text-sm font-medium">{item.title}</span>
        <span
          className={cn(
            "w-full truncate font-mono text-xs",
            revealed === null ? "tracking-widest text-muted-foreground/70" : "text-foreground",
          )}
        >
          {revealed === null
            ? "••••••••••••"
            : item.kind === "note"
              ? revealed.split("\n")[0]
              : revealed}
        </span>
        {subtitle && revealed === null && (
          <span className="w-full truncate text-xs text-muted-foreground">{subtitle}</span>
        )}
      </button>

      <div className="flex flex-none items-center gap-0.5">
        {item.username && (
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Copy username"
            title="Copy username"
            className="opacity-0 group-hover/item:opacity-100 focus-visible:opacity-100"
            onClick={() => void copy("username")}
          >
            <UserIcon />
          </Button>
        )}
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Edit"
          title="Edit"
          className="opacity-0 group-hover/item:opacity-100 focus-visible:opacity-100"
          onClick={onEdit}
        >
          <PencilIcon />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={revealed === null ? "Show" : "Hide"}
          title={revealed === null ? "Show" : "Hide"}
          onClick={() => void toggleReveal()}
        >
          {revealed === null ? <EyeIcon /> : <EyeOffIcon />}
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={() => void copy("secret")}
          title="Copy (clears from clipboard after 30 seconds)"
        >
          <CopyIcon data-icon="inline-start" />
          Copy
        </Button>
      </div>
    </li>
  )
}
