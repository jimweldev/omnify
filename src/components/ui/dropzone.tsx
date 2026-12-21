"use client"

// EngrHQ Dropzone: a drag-and-drop file picker built on react-dropzone, with a file list
// (image thumbnails, sizes, rename and remove buttons) and readable rejection messages. Files are
// kept in memory as File objects; uploading them is up to the app.
import * as React from "react"
import { cva } from "class-variance-authority"
import { cn } from "cn"
import {
  CheckIcon,
  FileIcon,
  PencilIcon,
  UploadIcon,
  XIcon,
} from "lucide-react"
import {
  ErrorCode,
  useDropzone,
  type DropzoneOptions,
  type FileRejection,
} from "react-dropzone"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

const dropzoneVariants = cva(
  "flex w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-input p-6 text-center text-sm transition-colors outline-none hover:bg-muted/50 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/20 aria-invalid:border-destructive data-[drag=accept]:border-primary data-[drag=accept]:bg-primary/5 data-[drag=reject]:border-destructive data-[drag=reject]:bg-destructive/5 dark:bg-input/30 dark:focus-visible:ring-primary/40 data-disabled:pointer-events-none data-disabled:opacity-50"
)

const dropzoneIconVariants = cva(
  "flex size-10 items-center justify-center rounded-full bg-muted text-muted-foreground [&_svg]:size-5"
)

const dropzoneFileVariants = cva(
  "relative flex items-center gap-3 rounded-md border bg-card px-3 py-2 text-sm"
)

type Accept = Record<string, string | readonly string[]>

/** A refused file and why (react-dropzone error codes, e.g. "file-too-large"). */
type DropzoneRejection = {
  file: File
  errors: readonly { code: string; message: string }[]
}

type DropzoneProps = {
  /** Selected files (controlled). */
  value?: File[]
  /** Starting files (uncontrolled). */
  defaultValue?: File[]
  /** Called with the full list after files are added, renamed or removed. */
  onValueChange?: (files: File[]) => void
  /** Called with files that were refused (wrong type, too large, too many). */
  onReject?: (rejections: DropzoneRejection[]) => void
  /** MIME types mapped to extensions, e.g. `{ "image/*": [".png", ".jpg"] }`. */
  accept?: Accept
  /** Largest file in bytes. */
  maxSize?: number
  /** Smallest file in bytes. */
  minSize?: number
  /** Most files in total (across drops). Defaults to 1 when `multiple` is false. */
  maxFiles?: number
  /** Allow several files. Default true. */
  multiple?: boolean
  disabled?: boolean
  /** Main line in the drop area. */
  title?: React.ReactNode
  /** Second line. Defaults to a summary of `accept`, `maxSize` and `maxFiles`. */
  description?: React.ReactNode
  /** Show the list of selected files. Default true. */
  showFiles?: boolean
  /**
   * Let users rename files in the list. A renamed file is a new File with the same
   * contents, type and date. The extension stays fixed unless `renameExtension` is set.
   */
  renamable?: boolean
  /** With `renamable`, allow editing the extension too. Default false. */
  renameExtension?: boolean
  /** Extra react-dropzone options (validator, noDrag, useFsAccessApi, …). */
  options?: Omit<
    DropzoneOptions,
    | "accept"
    | "maxSize"
    | "minSize"
    | "maxFiles"
    | "multiple"
    | "disabled"
    | "onDrop"
  >
  id?: string
  className?: string
  "aria-invalid"?: boolean
  "aria-label"?: string
  "aria-labelledby"?: string
  "aria-describedby"?: string
}

// Stable keys for files in the list, so a renamed file keeps its row (and focus).
const fileIds = new WeakMap<File, number>()
let nextFileId = 0
function fileId(file: File) {
  let id = fileIds.get(file)
  if (id === undefined) {
    id = nextFileId++
    fileIds.set(file, id)
  }
  return id
}

/** "report.final.pdf" → ["report.final", ".pdf"]; no extension → [name, ""]. */
function splitName(name: string): [string, string] {
  const dot = name.lastIndexOf(".")
  return dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ""]
}

const INVALID_NAME = /[\\/:*?"<>|]/

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  const units = ["KB", "MB", "GB"]
  let value = bytes / 1024
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024
    unit++
  }
  return `${value >= 10 || Number.isInteger(value) ? Math.round(value) : value.toFixed(1)} ${units[unit]}`
}

/** "PNG, JPG or PDF" from the accept map (extensions, else MIME subtypes). */
function describeAccept(accept: Accept) {
  const names = Object.entries(accept).flatMap(([mime, exts]) => {
    const list = typeof exts === "string" ? [exts] : [...exts]
    if (list.length) return list.map((e) => e.replace(/^\./, "").toUpperCase())
    const [type, sub] = mime.split("/")
    return [sub === "*" ? `${type}s` : sub.toUpperCase()]
  })
  const unique = [...new Set(names)]
  if (unique.length <= 1) return unique[0] ?? ""
  return `${unique.slice(0, -1).join(", ")} or ${unique.at(-1)}`
}

function rejectionMessage(
  rejection: DropzoneRejection,
  limits: {
    maxSize?: number
    minSize?: number
    maxFiles: number
    accept?: Accept
  }
) {
  const { file, errors } = rejection
  const code = errors[0]?.code
  switch (code) {
    case ErrorCode.FileInvalidType:
      return `${file.name} isn't an accepted file type${limits.accept ? ` (${describeAccept(limits.accept)})` : ""}.`
    case ErrorCode.FileTooLarge:
      return `${file.name} is larger than ${formatBytes(limits.maxSize ?? 0)}.`
    case ErrorCode.FileTooSmall:
      return `${file.name} is smaller than ${formatBytes(limits.minSize ?? 0)}.`
    case ErrorCode.TooManyFiles:
      return `${file.name} wasn't added: you can add up to ${limits.maxFiles} file${limits.maxFiles === 1 ? "" : "s"}.`
    default:
      return `${file.name}: ${errors[0]?.message ?? "not accepted"}.`
  }
}

function Dropzone({
  value,
  defaultValue,
  onValueChange,
  onReject,
  accept,
  maxSize,
  minSize,
  maxFiles: maxFilesProp,
  multiple = true,
  disabled = false,
  title,
  description,
  showFiles = true,
  renamable = false,
  renameExtension = false,
  options,
  id,
  className,
  "aria-invalid": ariaInvalid,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  "aria-describedby": ariaDescribedBy,
}: DropzoneProps) {
  const [ownFiles, setOwnFiles] = React.useState<File[]>(defaultValue ?? [])
  const files = value ?? ownFiles
  const maxFiles = multiple ? (maxFilesProp ?? 0) : 1
  const [errors, setErrors] = React.useState<string[]>([])
  const descriptionId = React.useId()
  const errorsId = React.useId()

  const setFiles = (next: File[]) => {
    if (value === undefined) setOwnFiles(next)
    onValueChange?.(next)
  }

  const onDrop = (accepted: File[], rejected: FileRejection[]) => {
    const limits = { maxSize, minSize, maxFiles, accept }
    let next: File[]
    const overflow: DropzoneRejection[] = []
    if (!multiple) {
      // A single-file dropzone replaces its file.
      next = accepted.slice(0, 1)
      if (!next.length) next = files
    } else {
      next = [...files]
      for (const file of accepted) {
        if (maxFiles && next.length >= maxFiles) {
          overflow.push({
            file,
            errors: [
              { code: ErrorCode.TooManyFiles, message: "Too many files" },
            ],
          })
        } else next.push(file)
      }
    }
    const all: DropzoneRejection[] = [...rejected, ...overflow]
    setErrors(all.map((r) => rejectionMessage(r, limits)))
    if (all.length) onReject?.(all)
    if (accepted.length) setFiles(next)
  }

  const {
    getRootProps,
    getInputProps,
    isDragAccept,
    isDragReject,
    isDragActive,
  } = useDropzone({
    ...options,
    accept,
    maxSize,
    minSize,
    // react-dropzone checks maxFiles per drop; we check the running total in onDrop.
    maxFiles: 0,
    multiple,
    disabled,
    onDrop,
  })

  const hint =
    description ??
    [
      accept && describeAccept(accept),
      maxSize && `up to ${formatBytes(maxSize)}${multiple ? " each" : ""}`,
      multiple && maxFiles ? `max ${maxFiles} files` : null,
    ]
      .filter(Boolean)
      .join(", ")

  const describedBy =
    [
      ariaDescribedBy,
      hint ? descriptionId : null,
      errors.length ? errorsId : null,
    ]
      .filter(Boolean)
      .join(" ") || undefined

  return (
    <div
      data-slot="dropzone"
      className={cn("flex w-full flex-col gap-3", className)}
    >
      <div
        {...getRootProps({
          id,
          role: "button",
          "aria-label": ariaLabel,
          "aria-labelledby": ariaLabelledBy,
          "aria-describedby": describedBy,
          "aria-invalid": ariaInvalid || errors.length > 0 || undefined,
          "aria-disabled": disabled || undefined,
        })}
        data-slot="dropzone-area"
        data-drag={
          isDragReject ? "reject" : isDragAccept ? "accept" : undefined
        }
        data-disabled={disabled || undefined}
        className={dropzoneVariants()}
      >
        <input {...getInputProps()} />
        <span className={dropzoneIconVariants()} aria-hidden="true">
          <UploadIcon />
        </span>
        <p className="font-medium">
          {isDragActive
            ? isDragReject
              ? "Some of these files can't be added"
              : "Drop to add"
            : (title ?? (
                <>
                  Drag {multiple ? "files" : "a file"} here or{" "}
                  <span className="text-primary underline underline-offset-4">
                    browse
                  </span>
                </>
              ))}
        </p>
        {hint && (
          <p id={descriptionId} className="text-xs text-muted-foreground">
            {hint}
          </p>
        )}
      </div>

      {errors.length > 0 && (
        <ul
          id={errorsId}
          role="alert"
          data-slot="dropzone-errors"
          className="flex flex-col gap-0.5 text-xs text-destructive"
        >
          {errors.map((message, i) => (
            <li key={i}>{message}</li>
          ))}
        </ul>
      )}

      {showFiles && files.length > 0 && (
        <ul
          data-slot="dropzone-files"
          aria-label="Selected files"
          className="flex flex-col gap-2"
        >
          {files.map((file, i) => (
            <FileRow
              key={fileId(file)}
              file={file}
              disabled={disabled}
              renamable={renamable}
              renameExtension={renameExtension}
              onRename={(renamed) => {
                fileIds.set(renamed, fileId(file))
                setFiles(files.map((f, j) => (j === i ? renamed : f)))
              }}
              onRemove={() => {
                setErrors([])
                setFiles(files.filter((_, j) => j !== i))
              }}
            />
          ))}
        </ul>
      )}
    </div>
  )
}

/** One selected file: preview, name (editable when renamable), size, rename and remove. */
function FileRow({
  file,
  disabled,
  renamable,
  renameExtension,
  onRename,
  onRemove,
}: {
  file: File
  disabled: boolean
  renamable: boolean
  renameExtension: boolean
  onRename: (file: File) => void
  onRemove: () => void
}) {
  const [editing, setEditing] = React.useState(false)
  const [draft, setDraft] = React.useState("")
  const [error, setError] = React.useState<string | null>(null)
  const renameRef = React.useRef<HTMLButtonElement>(null)
  const refocus = React.useRef(false)
  const errorId = React.useId()
  const [base, ext] = splitName(file.name)
  const fixedExt = renameExtension ? "" : ext

  // After saving or cancelling, put focus back on the rename button.
  React.useEffect(() => {
    if (!editing && refocus.current) {
      refocus.current = false
      renameRef.current?.focus()
    }
  }, [editing])

  const start = () => {
    setDraft(renameExtension ? file.name : base)
    setError(null)
    setEditing(true)
  }

  const stop = () => {
    refocus.current = true
    setEditing(false)
  }

  const save = () => {
    const name = draft.trim()
    if (!name) return setError("Enter a file name.")
    if (INVALID_NAME.test(name))
      return setError("A file name can't contain \\ / : * ? \" < > |")
    const full = name + fixedExt
    if (full !== file.name) {
      onRename(
        new File([file], full, {
          type: file.type,
          lastModified: file.lastModified,
        })
      )
    }
    stop()
  }

  return (
    <li className={dropzoneFileVariants()}>
      <FilePreview file={file} />
      {editing ? (
        <form
          className="flex min-w-0 flex-1 flex-col gap-1"
          onSubmit={(e) => {
            e.preventDefault()
            e.stopPropagation() // the dropzone may sit inside the app's own <form>
            save()
          }}
        >
          {/* min-h-9 matches the name + size lines, so the row keeps its height while editing. */}
          <div className="flex min-h-9 items-center gap-1">
            <Input
              aria-label={`New name for ${file.name}`}
              autoFocus // opened on purpose to type a name
              value={draft}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? errorId : undefined}
              className="h-8"
              onFocus={(e) => e.currentTarget.select()}
              onChange={(e) => {
                setDraft(e.target.value)
                setError(null)
              }}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  e.preventDefault()
                  e.stopPropagation()
                  stop()
                }
              }}
            />
            {fixedExt && (
              <span className="shrink-0 text-sm text-muted-foreground">
                {fixedExt}
              </span>
            )}
            <Button
              type="submit"
              variant="ghost"
              size="icon-sm"
              aria-label="Save name"
              title="Save name"
            >
              <CheckIcon />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Cancel rename"
              title="Cancel"
              onClick={stop}
            >
              <XIcon />
            </Button>
          </div>
          {error && (
            <p id={errorId} className="text-xs text-destructive">
              {error}
            </p>
          )}
        </form>
      ) : (
        <>
          <div className="flex min-h-9 min-w-0 flex-1 flex-col justify-center">
            <span className="truncate font-medium">{file.name}</span>
            <span className="text-xs text-muted-foreground">
              {formatBytes(file.size)}
            </span>
          </div>
          {renamable && (
            <Button
              ref={renameRef}
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={`Rename ${file.name}`}
              title="Rename"
              disabled={disabled}
              onClick={start}
            >
              <PencilIcon />
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={`Remove ${file.name}`}
            title="Remove"
            disabled={disabled}
            onClick={onRemove}
          >
            <XIcon />
          </Button>
        </>
      )}
    </li>
  )
}

/** Thumbnail for images (object URL, revoked on unmount); a file icon otherwise, or if the image can't be shown. */
function FilePreview({ file }: { file: File }) {
  const imgRef = React.useRef<HTMLImageElement>(null)
  const [broken, setBroken] = React.useState(false)
  const isImage = file.type.startsWith("image/") && !broken

  React.useEffect(() => {
    if (!isImage || !imgRef.current) return
    const url = URL.createObjectURL(file)
    imgRef.current.src = url
    return () => URL.revokeObjectURL(url)
  }, [file, isImage])

  if (isImage) {
    return (
      <img
        ref={imgRef}
        alt=""
        onError={() => setBroken(true)}
        className="size-10 shrink-0 rounded-sm bg-muted object-cover"
      />
    )
  }
  return (
    <span
      aria-hidden="true"
      className="flex size-10 shrink-0 items-center justify-center rounded-sm bg-muted text-muted-foreground [&_svg]:size-5"
    >
      <FileIcon />
    </span>
  )
}

export { Dropzone, dropzoneVariants }
export type { DropzoneProps, DropzoneRejection }
