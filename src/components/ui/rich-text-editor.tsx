import * as React from "react"
import { cva } from "class-variance-authority"
import { cn } from "cn"
import {
  AlignCenterIcon,
  AlignJustifyIcon,
  AlignLeftIcon,
  AlignRightIcon,
  BaselineIcon,
  BetweenHorizontalEndIcon,
  BetweenHorizontalStartIcon,
  BetweenVerticalEndIcon,
  BetweenVerticalStartIcon,
  BoldIcon,
  BookmarkPlusIcon,
  CheckIcon,
  ChevronDownIcon,
  CodeIcon,
  Heading1Icon,
  Heading2Icon,
  Heading3Icon,
  HighlighterIcon,
  ImagePlusIcon,
  ItalicIcon,
  LinkIcon,
  ListIcon,
  ListIndentDecreaseIcon,
  ListIndentIncreaseIcon,
  ListOrderedIcon,
  MinusIcon,
  PaintbrushIcon,
  PanelTopIcon,
  PilcrowIcon,
  PlusIcon,
  QuoteIcon,
  Redo2Icon,
  RemoveFormattingIcon,
  Settings2Icon,
  SquareCodeIcon,
  SquareDashedIcon,
  StrikethroughIcon,
  TableIcon,
  Trash2Icon,
  UnderlineIcon,
  Undo2Icon,
  UnlinkIcon,
  WrapTextIcon,
} from "lucide-react"
import {
  EditorContent,
  useEditor,
  useEditorState,
  type Editor,
  type Extensions,
} from "@tiptap/react"
import { BubbleMenu } from "@tiptap/react/menus"
import StarterKit from "@tiptap/starter-kit"
import { Placeholder } from "@tiptap/extensions"
import { TextAlign } from "@tiptap/extension-text-align"
import { Highlight } from "@tiptap/extension-highlight"
import { Color, TextStyle } from "@tiptap/extension-text-style"
import { Image } from "@tiptap/extension-image"
import { HexColorPicker } from "react-colorful"
import {
  Table,
  TableCell,
  TableHeader,
  TableRow,
} from "@tiptap/extension-table"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { Separator } from "@/components/ui/separator"
import { Toggle } from "@/components/ui/toggle"

const richTextEditorVariants = cva(
  "group/rich-text-editor relative flex w-full flex-col rounded-md border border-input bg-transparent shadow-xs transition-[color,box-shadow] focus-within:border-primary focus-within:ring-3 focus-within:ring-primary/20 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:bg-input/30 dark:focus-within:ring-primary/40 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 data-disabled:opacity-50"
)

const richTextEditorContentVariants = cva(
  "flow-root min-h-32 px-3 py-2 text-sm outline-none [&_.is-editor-empty:first-child]:before:pointer-events-none [&_.is-editor-empty:first-child]:before:float-left [&_.is-editor-empty:first-child]:before:h-0 [&_.is-editor-empty:first-child]:before:text-muted-foreground [&_.is-editor-empty:first-child]:before:content-[attr(data-placeholder)] [&_.selectedCell]:bg-primary/10 [&_.tableWrapper]:my-2 [&_.tableWrapper]:overflow-x-auto [&_a]:text-primary [&_a]:underline [&_a]:underline-offset-4 [&_blockquote]:my-2 [&_blockquote]:border-l-2 [&_blockquote]:pl-4 [&_blockquote]:text-muted-foreground [&_code]:rounded-sm [&_code]:bg-muted [&_code]:px-1 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-[0.85em] [&_h1]:mt-4 [&_h1]:mb-2 [&_h1]:text-2xl [&_h1]:font-semibold [&_h2]:mt-3 [&_h2]:mb-2 [&_h2]:text-xl [&_h2]:font-semibold [&_h3]:mt-3 [&_h3]:mb-1 [&_h3]:text-lg [&_h3]:font-semibold [&_hr]:my-4 [&_hr]:border-border [&_img]:h-auto [&_img]:max-w-full [&_img]:rounded-md [&_img.ProseMirror-selectednode]:outline-2 [&_img.ProseMirror-selectednode]:outline-offset-2 [&_img.ProseMirror-selectednode]:outline-primary [&_li]:my-0.5 [&_mark]:rounded-xs [&_mark]:bg-warning/40 [&_mark]:px-0.5 [&_mark]:text-inherit dark:[&_mark[style]]:text-neutral-900 [&_ol]:my-2 [&_ol]:list-decimal [&_ol]:pl-6 [&_p]:my-1.5 [&_pre]:my-2 [&_pre]:overflow-x-auto [&_pre]:rounded-md [&_pre]:bg-muted [&_pre]:p-3 [&_pre_code]:bg-transparent [&_pre_code]:p-0 [&_table]:w-full [&_table]:border-collapse [&_table[data-border=none]_td]:border-dashed [&_table[data-border=none]_td]:border-border/60 [&_table[data-border=none]_th]:border-dashed [&_table[data-border=none]_th]:border-border/60 [&_table[data-border=none]_th]:bg-transparent [&_td]:border [&_td]:border-border [&_td]:px-2 [&_td]:py-1 [&_td]:align-top [&_td_p]:my-0 [&_th]:border [&_th]:border-border [&_th]:bg-muted [&_th]:px-2 [&_th]:py-1 [&_th]:text-left [&_th]:align-top [&_th]:font-semibold [&_th_p]:my-0 [&_ul]:my-2 [&_ul]:list-disc [&_ul]:pl-6 [&>*:first-child]:mt-0 [&>*:last-child]:mb-0"
)

const richTextEditorBubbleVariants = cva(
  "z-50 flex items-center gap-1 rounded-md bg-popover p-1 text-popover-foreground shadow-md ring-1 ring-foreground/10"
)

// ---------------------------------------------------------------------------
// Colours. Saved in the HTML as inline styles, so they are fixed values rather than
// theme tokens: the content must look the same wherever it is rendered.
// ---------------------------------------------------------------------------

type Swatch = { name: string; value: string }

// Each hue has three shades (Tailwind): text uses 400/600/800, highlight 100/200/300. The
// middle shade is the hue's plain name ("Red"); the others are "Light red" and "Dark red".
const TEXT_HUES: [string, string, string, string][] = [
  ["Gray", "#9ca3af", "#4b5563", "#1f2937"],
  ["Red", "#f87171", "#dc2626", "#991b1b"],
  ["Orange", "#fb923c", "#ea580c", "#9a3412"],
  ["Amber", "#fbbf24", "#d97706", "#92400e"],
  ["Green", "#4ade80", "#16a34a", "#166534"],
  ["Teal", "#2dd4bf", "#0d9488", "#115e59"],
  ["Blue", "#60a5fa", "#2563eb", "#1e40af"],
  ["Purple", "#c084fc", "#9333ea", "#6b21a8"],
  ["Pink", "#f472b6", "#db2777", "#9d174d"],
]

const HIGHLIGHT_HUES: [string, string, string, string][] = [
  ["Yellow", "#fef9c3", "#fef08a", "#fde047"],
  ["Orange", "#ffedd5", "#fed7aa", "#fdba74"],
  ["Red", "#fee2e2", "#fecaca", "#fca5a5"],
  ["Green", "#dcfce7", "#bbf7d0", "#86efac"],
  ["Teal", "#ccfbf1", "#99f6e4", "#5eead4"],
  ["Blue", "#dbeafe", "#bfdbfe", "#93c5fd"],
  ["Purple", "#f3e8ff", "#e9d5ff", "#d8b4fe"],
  ["Pink", "#fce7f3", "#fbcfe8", "#f9a8d4"],
  ["Gray", "#f3f4f6", "#e5e7eb", "#d1d5db"],
]

/** Palette rows (light, main, dark), each one swatch per hue. */
const paletteRows = (hues: [string, string, string, string][]): Swatch[][] =>
  [1, 2, 3].map((shade) =>
    hues.map(([name, ...values]) => ({
      name:
        shade === 2
          ? name
          : `${shade === 1 ? "Light" : "Dark"} ${name.toLowerCase()}`,
      value: values[shade - 1],
    }))
  )

const PALETTES = {
  text: paletteRows(TEXT_HUES),
  highlight: paletteRows(HIGHLIGHT_HUES),
}

/** The main shades: defaults for the split buttons. */
const TEXT_COLORS = PALETTES.text[1]
const HIGHLIGHT_COLORS = PALETTES.highlight[1]

const colorName = (kind: "text" | "highlight", value: string) =>
  PALETTES[kind].flat().find((c) => c.value === value.toLowerCase())?.name ??
  value.toLowerCase()

/** "#abc" or "abc123" → "#aabbcc"; null when it isn't a hex colour. */
function normalizeHex(raw: string): string | null {
  const m = raw.trim().match(/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i)
  if (!m) return null
  const hex = m[1].toLowerCase()
  return `#${hex.length === 3 ? [...hex].map((c) => c + c).join("") : hex}`
}

// ---------------------------------------------------------------------------
// Presets: saved combinations of inline formatting, applied in one click.
// ---------------------------------------------------------------------------

type RichTextEditorPreset = {
  name: string
  /** Text colour (hex). */
  color?: string
  /** Highlight colour (hex). */
  highlight?: string
  bold?: boolean
  italic?: boolean
  underline?: boolean
  strike?: boolean
}

const DEFAULT_PRESETS: RichTextEditorPreset[] = [
  { name: "Important", color: "#dc2626", bold: true },
  { name: "Yellow, underlined", highlight: "#fef08a", underline: true },
  { name: "Note", color: "#2563eb", italic: true },
  { name: "Done", color: "#16a34a", strike: true },
]

const PRESET_MARKS = ["bold", "italic", "underline", "strike"] as const
const PRESET_MARK_WORDS = {
  bold: "bold",
  italic: "italic",
  underline: "underlined",
  strike: "struck through",
} as const

/** Replaces the selection's inline formatting (links are kept) with the preset's. */
function applyPreset(editor: Editor, p: RichTextEditorPreset) {
  let c = chain(editor)
    .unsetBold()
    .unsetItalic()
    .unsetUnderline()
    .unsetStrike()
    .unsetColor()
    .unsetHighlight()
  if (p.bold) c = c.setBold()
  if (p.italic) c = c.setItalic()
  if (p.underline) c = c.setUnderline()
  if (p.strike) c = c.setStrike()
  if (p.color) c = c.setColor(p.color)
  if (p.highlight) c = c.setHighlight({ color: p.highlight })
  c.run()
}

/** The selection's formatting as a preset, named after what it contains; null if plain. */
function presetFromSelection(e: Editor): RichTextEditorPreset | null {
  const color = e.getAttributes("textStyle").color as string | undefined
  const highlight = e.isActive("highlight")
    ? ((e.getAttributes("highlight").color as string | undefined) ??
      HIGHLIGHT_COLORS[0].value)
    : undefined
  const marks = PRESET_MARKS.filter((m) => e.isActive(m))
  if (!color && !highlight && !marks.length) return null
  const words = [
    color && colorName("text", color),
    highlight && `${colorName("highlight", highlight).toLowerCase()} highlight`,
    ...marks.map((m) => PRESET_MARK_WORDS[m]),
  ].filter(Boolean) as string[]
  const name = words.join(", ")
  return {
    name: name.charAt(0).toUpperCase() + name.slice(1),
    ...(color && { color }),
    ...(highlight && { highlight }),
    ...Object.fromEntries(marks.map((m) => [m, true])),
  }
}

const samePreset = (a: RichTextEditorPreset, b: RichTextEditorPreset) =>
  a.color?.toLowerCase() === b.color?.toLowerCase() &&
  a.highlight?.toLowerCase() === b.highlight?.toLowerCase() &&
  PRESET_MARKS.every((m) => Boolean(a[m]) === Boolean(b[m]))

/** Inline style that previews a preset in the menu. */
const presetStyle = (p: RichTextEditorPreset): React.CSSProperties => ({
  color: p.color,
  background: p.highlight,
  fontWeight: p.bold ? 600 : undefined,
  fontStyle: p.italic ? "italic" : undefined,
  textDecoration:
    [p.underline && "underline", p.strike && "line-through"]
      .filter(Boolean)
      .join(" ") || undefined,
})

// ---------------------------------------------------------------------------
// Images: inline nodes, so they can sit in a line of text. `align` floats them left or
// right, centres them on their own line, or leaves them inline. Saved as inline styles so
// the HTML renders the same outside the editor.
// ---------------------------------------------------------------------------

type ImageAlign = "inline" | "left" | "center" | "right"

const IMAGE_ALIGN_STYLE: Record<ImageAlign, string> = {
  inline: "display:inline;vertical-align:bottom;max-width:100%;height:auto",
  left: "float:left;margin:0.25rem 1rem 0.5rem 0;max-width:100%;height:auto",
  center: "display:block;margin:0.5rem auto;max-width:100%;height:auto",
  right: "float:right;margin:0.25rem 0 0.5rem 1rem;max-width:100%;height:auto",
}

const AlignedImage = Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      align: {
        default: "inline",
        parseHTML: (el: HTMLElement) =>
          (el.getAttribute("data-align") as ImageAlign | null) ?? "inline",
        renderHTML: (attrs: { align?: ImageAlign }) => {
          const align = attrs.align ?? "inline"
          return { "data-align": align, style: IMAGE_ALIGN_STYLE[align] }
        },
      },
    }
  },
}).configure({ inline: true, allowBase64: true })

const IMAGE_ALIGNS: {
  align: ImageAlign
  label: string
  Icon: typeof BoldIcon
}[] = [
  { align: "inline", label: "In line with text", Icon: WrapTextIcon },
  { align: "left", label: "Float left", Icon: AlignLeftIcon },
  { align: "center", label: "Center", Icon: AlignCenterIcon },
  { align: "right", label: "Float right", Icon: AlignRightIcon },
]

// ---------------------------------------------------------------------------
// Tables: bordered (default) or borderless. Borderless tables are saved with
// data-border="none"; the editor shows their cells with faint dashed lines so they stay
// editable. Pages that render the HTML need table CSS of their own (see CLAUDE.md).
// ---------------------------------------------------------------------------

const BorderTable = Table.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      bordered: {
        default: true,
        parseHTML: (el: HTMLElement) =>
          el.getAttribute("data-border") !== "none",
        renderHTML: (attrs: { bordered?: boolean }) =>
          attrs.bordered === false ? { "data-border": "none" } : {},
      },
    }
  },
}).configure({ resizable: false })

const TABLE_MAX = 8

function readAsDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })
}

// ---------------------------------------------------------------------------
// Tools
// ---------------------------------------------------------------------------

type ToolId =
  | "bold"
  | "italic"
  | "underline"
  | "strike"
  | "code"
  | "textColor"
  | "highlightColor"
  | "paragraph"
  | "h1"
  | "h2"
  | "h3"
  | "bulletList"
  | "orderedList"
  | "indent"
  | "outdent"
  | "blockquote"
  | "codeBlock"
  | "horizontalRule"
  | "alignLeft"
  | "alignCenter"
  | "alignRight"
  | "alignJustify"
  | "link"
  | "image"
  | "table"
  | "presets"
  | "clearFormatting"

/** Tools with their own UI (menu, popover, file picker) instead of a single button. */
type SpecialToolId =
  "link" | "textColor" | "highlightColor" | "image" | "table" | "presets"
type ButtonToolId = Exclude<ToolId, SpecialToolId>

type ToolDef = {
  label: string
  Icon: typeof BoldIcon
  /** Pressed state. Tools without it are one-shot actions (rendered as buttons). */
  isActive?: (e: Editor) => boolean
  /** Whether the action can run here (e.g. indent only inside a list). */
  isEnabled?: (e: Editor) => boolean
  run: (e: Editor) => void
}

const chain = (e: Editor) => e.chain().focus()

const TOOLS: Record<ButtonToolId, ToolDef> = {
  bold: {
    label: "Bold",
    Icon: BoldIcon,
    isActive: (e) => e.isActive("bold"),
    run: (e) => chain(e).toggleBold().run(),
  },
  italic: {
    label: "Italic",
    Icon: ItalicIcon,
    isActive: (e) => e.isActive("italic"),
    run: (e) => chain(e).toggleItalic().run(),
  },
  underline: {
    label: "Underline",
    Icon: UnderlineIcon,
    isActive: (e) => e.isActive("underline"),
    run: (e) => chain(e).toggleUnderline().run(),
  },
  strike: {
    label: "Strikethrough",
    Icon: StrikethroughIcon,
    isActive: (e) => e.isActive("strike"),
    run: (e) => chain(e).toggleStrike().run(),
  },
  code: {
    label: "Inline code",
    Icon: CodeIcon,
    isActive: (e) => e.isActive("code"),
    run: (e) => chain(e).toggleCode().run(),
  },
  paragraph: {
    label: "Paragraph",
    Icon: PilcrowIcon,
    isActive: (e) => e.isActive("paragraph"),
    run: (e) => chain(e).setParagraph().run(),
  },
  h1: {
    label: "Heading 1",
    Icon: Heading1Icon,
    isActive: (e) => e.isActive("heading", { level: 1 }),
    run: (e) => chain(e).toggleHeading({ level: 1 }).run(),
  },
  h2: {
    label: "Heading 2",
    Icon: Heading2Icon,
    isActive: (e) => e.isActive("heading", { level: 2 }),
    run: (e) => chain(e).toggleHeading({ level: 2 }).run(),
  },
  h3: {
    label: "Heading 3",
    Icon: Heading3Icon,
    isActive: (e) => e.isActive("heading", { level: 3 }),
    run: (e) => chain(e).toggleHeading({ level: 3 }).run(),
  },
  bulletList: {
    label: "Bullet list",
    Icon: ListIcon,
    isActive: (e) => e.isActive("bulletList"),
    run: (e) => chain(e).toggleBulletList().run(),
  },
  orderedList: {
    label: "Numbered list",
    Icon: ListOrderedIcon,
    isActive: (e) => e.isActive("orderedList"),
    run: (e) => chain(e).toggleOrderedList().run(),
  },
  indent: {
    label: "Indent",
    Icon: ListIndentIncreaseIcon,
    isEnabled: (e) => e.can().sinkListItem("listItem"),
    run: (e) => chain(e).sinkListItem("listItem").run(),
  },
  outdent: {
    label: "Outdent",
    Icon: ListIndentDecreaseIcon,
    isEnabled: (e) => e.can().liftListItem("listItem"),
    run: (e) => chain(e).liftListItem("listItem").run(),
  },
  blockquote: {
    label: "Quote",
    Icon: QuoteIcon,
    isActive: (e) => e.isActive("blockquote"),
    run: (e) => chain(e).toggleBlockquote().run(),
  },
  codeBlock: {
    label: "Code block",
    Icon: SquareCodeIcon,
    isActive: (e) => e.isActive("codeBlock"),
    run: (e) => chain(e).toggleCodeBlock().run(),
  },
  horizontalRule: {
    label: "Divider",
    Icon: MinusIcon,
    run: (e) => chain(e).setHorizontalRule().run(),
  },
  alignLeft: {
    label: "Align left",
    Icon: AlignLeftIcon,
    isActive: (e) => e.isActive({ textAlign: "left" }),
    run: (e) => chain(e).setTextAlign("left").run(),
  },
  alignCenter: {
    label: "Align center",
    Icon: AlignCenterIcon,
    isActive: (e) => e.isActive({ textAlign: "center" }),
    run: (e) => chain(e).setTextAlign("center").run(),
  },
  alignRight: {
    label: "Align right",
    Icon: AlignRightIcon,
    isActive: (e) => e.isActive({ textAlign: "right" }),
    run: (e) => chain(e).setTextAlign("right").run(),
  },
  alignJustify: {
    label: "Justify",
    Icon: AlignJustifyIcon,
    isActive: (e) => e.isActive({ textAlign: "justify" }),
    run: (e) => chain(e).setTextAlign("justify").run(),
  },
  // Removes every mark (bold, colours, highlight, links…) and turns blocks back into paragraphs.
  clearFormatting: {
    label: "Clear formatting",
    Icon: RemoveFormattingIcon,
    run: (e) => chain(e).unsetAllMarks().clearNodes().run(),
  },
}

type RichTextEditorVariant = "simple" | "default" | "full"

/** Toolbar groups per variant (separators between groups). Undo/redo sit at the end except in simple. */
const TOOLBARS: Record<RichTextEditorVariant, ToolId[][]> = {
  simple: [
    ["bold", "italic", "underline"],
    ["bulletList", "orderedList", "outdent", "indent"],
    ["link", "clearFormatting"],
  ],
  default: [
    ["presets"],
    ["bold", "italic", "underline", "strike", "code", "textColor"],
    ["h1", "h2", "h3"],
    [
      "bulletList",
      "orderedList",
      "outdent",
      "indent",
      "blockquote",
      "codeBlock",
    ],
    ["link", "image", "table", "clearFormatting"],
  ],
  full: [
    ["presets"],
    [
      "bold",
      "italic",
      "underline",
      "strike",
      "code",
      "textColor",
      "highlightColor",
    ],
    ["paragraph", "h1", "h2", "h3"],
    [
      "bulletList",
      "orderedList",
      "outdent",
      "indent",
      "blockquote",
      "codeBlock",
      "horizontalRule",
    ],
    ["alignLeft", "alignCenter", "alignRight", "alignJustify"],
    ["link", "image", "table", "clearFormatting"],
  ],
}

/** Inline tools in the bubble menu that appears over selected text. */
const BUBBLE_TOOLS: Record<RichTextEditorVariant, ToolId[]> = {
  simple: ["bold", "italic", "underline", "link", "clearFormatting"],
  default: [
    "presets",
    "bold",
    "italic",
    "underline",
    "strike",
    "code",
    "textColor",
    "link",
    "clearFormatting",
  ],
  full: [
    "presets",
    "bold",
    "italic",
    "underline",
    "strike",
    "code",
    "textColor",
    "highlightColor",
    "link",
    "clearFormatting",
  ],
}

// Only web, mail and phone links; a bare domain gets https://. Blocks javascript: and friends.
function normalizeUrl(raw: string): string | null {
  const url = raw.trim()
  if (!url) return null
  if (
    /^(https?:|mailto:|tel:)/i.test(url) ||
    url.startsWith("/") ||
    url.startsWith("#")
  )
    return url
  if (/^[a-z][a-z\d+.-]*:/i.test(url)) return null
  return `https://${url}`
}

// ---------------------------------------------------------------------------
// Editor
// ---------------------------------------------------------------------------

type RichTextEditorProps = {
  /** HTML content (controlled). */
  value?: string
  /** HTML content (uncontrolled). */
  defaultValue?: string
  /** Called with HTML on every change. */
  onChange?: (html: string) => void
  onBlur?: () => void
  placeholder?: string
  disabled?: boolean
  /** Which tools the toolbar (and bubble menu) offers: simple, default or full. */
  variant?: RichTextEditorVariant
  /** Show a floating menu of inline tools over selected text. */
  bubbleMenu?: boolean
  /** Hide the toolbar (keyboard shortcuts, markdown input and the bubble menu still work). */
  hideToolbar?: boolean
  /**
   * Uploads an image (from the toolbar, paste or drop) and resolves to its URL. Without it,
   * images are embedded as data URLs, which is fine for demos but bloats the saved HTML.
   */
  onImageUpload?: (file: File) => Promise<string>
  /** Called when an image upload fails. */
  onImageUploadError?: (error: unknown, file: File) => void
  /** Formatting presets in the Presets menu (controlled). */
  presets?: RichTextEditorPreset[]
  /** Starting presets when uncontrolled. Defaults to a few examples. */
  defaultPresets?: RichTextEditorPreset[]
  /** Called when the user saves or removes a preset. Persist the list here to keep it. */
  onPresetsChange?: (presets: RichTextEditorPreset[]) => void
  /** Extra Tiptap extensions, added after the built-in ones. */
  extensions?: Extensions
  id?: string
  className?: string
  "aria-invalid"?: boolean
  "aria-label"?: string
  "aria-labelledby"?: string
  "aria-describedby"?: string
}

function RichTextEditor({
  value,
  defaultValue,
  onChange,
  onBlur,
  placeholder,
  disabled = false,
  variant = "default",
  bubbleMenu = false,
  hideToolbar = false,
  onImageUpload,
  onImageUploadError,
  presets: presetsProp,
  defaultPresets = DEFAULT_PRESETS,
  onPresetsChange,
  extensions = [],
  id,
  className,
  "aria-invalid": ariaInvalid,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  "aria-describedby": ariaDescribedBy,
}: RichTextEditorProps) {
  const callbacks = React.useRef({
    onChange,
    onBlur,
    onImageUpload,
    onImageUploadError,
  })
  React.useEffect(() => {
    callbacks.current = { onChange, onBlur, onImageUpload, onImageUploadError }
  })
  const editorRef = React.useRef<Editor | null>(null)

  const [ownPresets, setOwnPresets] = React.useState(defaultPresets)
  const presetList = presetsProp ?? ownPresets
  const setPresets = React.useCallback(
    (next: RichTextEditorPreset[]) => {
      if (presetsProp === undefined) setOwnPresets(next)
      onPresetsChange?.(next)
    },
    [presetsProp, onPresetsChange]
  )
  const presets = { presets: presetList, onPresetsChange: setPresets }

  // Upload (or embed) each image file and insert it at `pos`, or at the cursor.
  const insertImages = React.useCallback(
    async (files: File[], pos?: number) => {
      const editor = editorRef.current
      if (!editor) return
      for (const file of files.filter((f) => f.type.startsWith("image/"))) {
        try {
          const upload = callbacks.current.onImageUpload ?? readAsDataUrl
          const src = await upload(file)
          const node = { type: "image", attrs: { src, alt: file.name } }
          const c = editor.chain().focus()
          ;(pos === undefined
            ? c.insertContent(node)
            : c.insertContentAt(pos, node)
          ).run()
        } catch (error) {
          if (callbacks.current.onImageUploadError)
            callbacks.current.onImageUploadError(error, file)
          else console.error("Image upload failed", error)
        }
      }
    },
    []
  )

  const editor = useEditor({
    immediatelyRender: false, // avoids hydration mismatches in Next.js
    editable: !disabled,
    content: value ?? defaultValue ?? "",
    // Every variant loads the same extensions, so content keeps its formatting when the
    // variant changes; the variant only decides which tools are shown.
    extensions: [
      StarterKit.configure({
        link: {
          openOnClick: false,
          isAllowedUri: (url) => normalizeUrl(url) === url,
        },
      }),
      Placeholder.configure({ placeholder: placeholder ?? "" }),
      TextAlign.configure({ types: ["heading", "paragraph"] }),
      Highlight.configure({ multicolor: true }),
      TextStyle,
      Color,
      AlignedImage,
      BorderTable,
      TableRow,
      TableHeader,
      TableCell,
      ...extensions,
    ],
    editorProps: {
      attributes: {
        class: richTextEditorContentVariants(),
        role: "textbox",
        "aria-multiline": "true",
        ...(id && { id }),
        ...(ariaLabel && { "aria-label": ariaLabel }),
        ...(ariaLabelledBy && { "aria-labelledby": ariaLabelledBy }),
        ...(ariaDescribedBy && { "aria-describedby": ariaDescribedBy }),
        ...(ariaInvalid && { "aria-invalid": "true" }),
      },
      handlePaste: (_view, event) => {
        const files = [...(event.clipboardData?.files ?? [])].filter((f) =>
          f.type.startsWith("image/")
        )
        if (!files.length) return false
        event.preventDefault()
        void insertImages(files)
        return true
      },
      handleDrop: (view, event, _slice, moved) => {
        if (moved) return false
        const files = [...(event.dataTransfer?.files ?? [])].filter((f) =>
          f.type.startsWith("image/")
        )
        if (!files.length) return false
        event.preventDefault()
        const pos = view.posAtCoords({
          left: event.clientX,
          top: event.clientY,
        })?.pos
        void insertImages(files, pos)
        return true
      },
    },
    onCreate: ({ editor }) => {
      editorRef.current = editor
    },
    onUpdate: ({ editor }) => callbacks.current.onChange?.(editor.getHTML()),
    onBlur: () => callbacks.current.onBlur?.(),
  })

  // Keep a controlled value in sync without moving the cursor on our own updates.
  React.useEffect(() => {
    if (editor && value !== undefined && value !== editor.getHTML()) {
      editor.commands.setContent(value, { emitUpdate: false })
    }
  }, [editor, value])

  React.useEffect(() => {
    editor?.setEditable(!disabled)
  }, [editor, disabled])

  return (
    <div
      data-slot="rich-text-editor"
      data-variant={variant}
      aria-invalid={ariaInvalid || undefined}
      data-disabled={disabled || undefined}
      className={cn(richTextEditorVariants(), className)}
    >
      {!hideToolbar && editor && (
        <RichTextEditorToolbar
          editor={editor}
          variant={variant}
          disabled={disabled}
          onInsertImages={insertImages}
          {...presets}
        />
      )}
      <EditorContent editor={editor} />
      {bubbleMenu && editor && !disabled && (
        <RichTextEditorBubbleMenu
          editor={editor}
          variant={variant}
          {...presets}
        />
      )}
      {editor && !disabled && <RichTextEditorImageMenu editor={editor} />}
    </div>
  )
}

// Re-renders with the editor's state so pressed/disabled/colours stay current.
function useToolState(editor: Editor, ids: ToolId[]) {
  return useEditorState({
    editor,
    selector: ({ editor: e }) => {
      const buttons = ids.filter((id): id is ButtonToolId => id in TOOLS)
      return {
        active: Object.fromEntries(
          buttons.map((id) => [id, Boolean(TOOLS[id].isActive?.(e))])
        ) as Partial<Record<ToolId, boolean>>,
        enabled: Object.fromEntries(
          buttons.map((id) => [id, TOOLS[id].isEnabled?.(e) ?? true])
        ) as Partial<Record<ToolId, boolean>>,
        link: e.isActive("link"),
        textColor:
          (e.getAttributes("textStyle").color as string | undefined) ?? null,
        highlightColor: e.isActive("highlight")
          ? ((e.getAttributes("highlight").color as string | undefined) ??
            "default")
          : null,
        image: e.isActive("image")
          ? ((e.getAttributes("image").align as ImageAlign) ?? "inline")
          : null,
        table: e.isActive("table")
          ? { bordered: e.getAttributes("table").bordered !== false }
          : null,
        canUndo: e.can().undo(),
        canRedo: e.can().redo(),
      }
    },
  })
}

type ToolState = ReturnType<typeof useToolState>

function ToolButton({
  editor,
  id,
  state,
  disabled,
}: {
  editor: Editor
  id: ButtonToolId
  state: ToolState
  disabled?: boolean
}) {
  const { label, Icon, isActive, run } = TOOLS[id]
  const off = disabled || state.enabled[id] === false
  if (!isActive) {
    return (
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label={label}
        title={label}
        disabled={off}
        onClick={() => run(editor)}
      >
        <Icon />
      </Button>
    )
  }
  return (
    <Toggle
      size="sm"
      aria-label={label}
      title={label}
      disabled={off}
      pressed={Boolean(state.active[id])}
      onPressedChange={() => run(editor)}
    >
      <Icon />
    </Toggle>
  )
}

function RichTextEditorToolbar({
  editor,
  variant = "default",
  disabled = false,
  onInsertImages,
  presets,
  onPresetsChange,
}: {
  editor: Editor
  variant?: RichTextEditorVariant
  disabled?: boolean
  /** Called with the picked files when the image tool is used. */
  onInsertImages?: (files: File[]) => void
} & PresetProps) {
  const groups = TOOLBARS[variant]
  const state = useToolState(editor, groups.flat())

  const special = (id: SpecialToolId) => {
    switch (id) {
      case "link":
        return (
          <LinkPopover
            key={id}
            editor={editor}
            active={state.link}
            disabled={disabled}
          />
        )
      case "textColor":
      case "highlightColor":
        return (
          <ColorDropdown
            key={id}
            editor={editor}
            kind={id === "textColor" ? "text" : "highlight"}
            current={
              id === "textColor" ? state.textColor : state.highlightColor
            }
            disabled={disabled}
          />
        )
      case "presets":
        return presets ? (
          <PresetsMenu
            key={id}
            editor={editor}
            presets={presets}
            onPresetsChange={onPresetsChange}
            disabled={disabled}
          />
        ) : null
      case "table":
        return (
          <TableTool
            key={id}
            editor={editor}
            table={state.table}
            disabled={disabled}
          />
        )
      case "image":
        return onInsertImages ? (
          <ImageUploadButton
            key={id}
            onFiles={onInsertImages}
            disabled={disabled}
          />
        ) : null
    }
  }

  return (
    <div
      data-slot="rich-text-editor-toolbar"
      role="toolbar"
      aria-label="Formatting"
      className="flex flex-wrap items-center gap-1 border-b p-1"
    >
      {groups.map((group, i) => (
        <React.Fragment key={i}>
          {i > 0 && (
            <Separator
              orientation="vertical"
              className="mx-0.5 h-5 self-center"
            />
          )}
          {group.map((id) =>
            id in TOOLS ? (
              <ToolButton
                key={id}
                editor={editor}
                id={id as ButtonToolId}
                state={state}
                disabled={disabled}
              />
            ) : (
              special(id as SpecialToolId)
            )
          )}
        </React.Fragment>
      ))}
      {variant !== "simple" && (
        <div className="ml-auto flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Undo"
            title="Undo"
            disabled={disabled || !state.canUndo}
            onClick={() => chain(editor).undo().run()}
          >
            <Undo2Icon />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Redo"
            title="Redo"
            disabled={disabled || !state.canRedo}
            onClick={() => chain(editor).redo().run()}
          >
            <Redo2Icon />
          </Button>
        </div>
      )}
    </div>
  )
}

// Both menus stay inside the editor (Tiptap's default parent). Attached to <body> they would
// never hide on blur and would drift when an inner scroll area scrolls.
const isFocused = ({
  element,
  view,
}: {
  element: HTMLElement
  view: Editor["view"]
}) => view.hasFocus() || element.contains(document.activeElement)

function RichTextEditorBubbleMenu({
  editor,
  variant = "default",
  presets,
  onPresetsChange,
}: {
  editor: Editor
  variant?: RichTextEditorVariant
} & PresetProps) {
  const ids = BUBBLE_TOOLS[variant]
  const state = useToolState(editor, ids)
  // The link form replaces the tools instead of opening a popover, so focus stays inside the
  // menu while typing and it doesn't hide. Colour and preset menus apply on click and hand
  // focus straight back to the editor.
  const [panel, setPanel] = React.useState<"tools" | "link">("tools")

  // A new selection always starts with the tools, not a half-finished panel.
  React.useEffect(() => {
    const reset = () => setPanel("tools")
    editor.on("selectionUpdate", reset)
    return () => {
      editor.off("selectionUpdate", reset)
    }
  }, [editor])

  const done = () => setPanel("tools")

  return (
    <BubbleMenu
      editor={editor}
      pluginKey="richTextEditorBubbleMenu"
      options={{ placement: "top", offset: 8 }}
      shouldShow={({ editor: e, element, view, state: s }) =>
        e.isEditable &&
        isFocused({ element, view }) &&
        !s.selection.empty &&
        !e.isActive("codeBlock") &&
        !e.isActive("image")
      }
      data-slot="rich-text-editor-bubble-menu"
      role="toolbar"
      aria-label="Format selection"
      className={richTextEditorBubbleVariants()}
    >
      {panel === "link" && <LinkForm editor={editor} onDone={done} autoFocus />}
      {panel === "tools" &&
        ids.map((id) => {
          if (id === "link")
            return (
              <Toggle
                key={id}
                size="sm"
                aria-label="Link"
                title="Link"
                pressed={state.link}
                onPressedChange={() => setPanel("link")}
              >
                <LinkIcon />
              </Toggle>
            )
          if (id === "textColor" || id === "highlightColor")
            return (
              <ColorDropdown
                key={id}
                editor={editor}
                kind={id === "textColor" ? "text" : "highlight"}
                current={
                  id === "textColor" ? state.textColor : state.highlightColor
                }
              />
            )
          if (id === "presets")
            return presets ? (
              <PresetsMenu
                key={id}
                editor={editor}
                presets={presets}
                onPresetsChange={onPresetsChange}
              />
            ) : null
          if (id in TOOLS)
            return (
              <ToolButton
                key={id}
                editor={editor}
                id={id as ButtonToolId}
                state={state}
              />
            )
          return null
        })}
    </BubbleMenu>
  )
}

/** Shown when an image is selected: alignment and remove. Always on, with or without bubbleMenu. */
function RichTextEditorImageMenu({ editor }: { editor: Editor }) {
  const state = useToolState(editor, [])
  return (
    <BubbleMenu
      editor={editor}
      pluginKey="richTextEditorImageMenu"
      options={{ placement: "top", offset: 8 }}
      shouldShow={({ editor: e, element, view }) =>
        e.isEditable && isFocused({ element, view }) && e.isActive("image")
      }
      data-slot="rich-text-editor-image-menu"
      role="toolbar"
      aria-label="Image"
      className={richTextEditorBubbleVariants()}
    >
      {IMAGE_ALIGNS.map(({ align, label, Icon }) => (
        <Toggle
          key={align}
          size="sm"
          aria-label={label}
          title={label}
          pressed={state.image === align}
          onPressedChange={() =>
            chain(editor).updateAttributes("image", { align }).run()
          }
        >
          <Icon />
        </Toggle>
      ))}
      <Separator orientation="vertical" className="mx-0.5 h-5 self-center" />
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label="Remove image"
        title="Remove image"
        onClick={() => chain(editor).deleteSelection().run()}
      >
        <Trash2Icon />
      </Button>
    </BubbleMenu>
  )
}

function ImageUploadButton({
  onFiles,
  disabled,
}: {
  onFiles: (files: File[]) => void
  disabled?: boolean
}) {
  const inputRef = React.useRef<HTMLInputElement>(null)
  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label="Insert image"
        title="Insert image"
        disabled={disabled}
        onClick={() => inputRef.current?.click()}
      >
        <ImagePlusIcon />
      </Button>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple
        hidden
        tabIndex={-1}
        onChange={(e) => {
          const files = [...(e.target.files ?? [])]
          e.target.value = "" // lets the same file be picked again
          if (files.length) onFiles(files)
        }}
      />
    </>
  )
}

// ---------------------------------------------------------------------------
// Colour pickers
// ---------------------------------------------------------------------------

type ColorKind = "text" | "highlight"

function applyColor(editor: Editor, kind: ColorKind, color: string | null) {
  if (kind === "text") {
    if (color) chain(editor).setColor(color).run()
    else chain(editor).unsetColor().run()
  } else if (color) chain(editor).setHighlight({ color }).run()
  else chain(editor).unsetHighlight().run()
}

// The last colour picked from each dropdown, per editor, so the main half of the split button
// re-applies it in one click (shared by the toolbar and the bubble menu).
const DEFAULT_LAST_COLOR: Record<ColorKind, string> = {
  text: TEXT_COLORS[1].value,
  highlight: HIGHLIGHT_COLORS[0].value,
}
const lastColors = new WeakMap<Editor, Partial<Record<ColorKind, string>>>()
const lastColorListeners = new Set<() => void>()

function useLastColor(editor: Editor, kind: ColorKind) {
  const color = React.useSyncExternalStore(
    (listener) => {
      lastColorListeners.add(listener)
      return () => lastColorListeners.delete(listener)
    },
    () => lastColors.get(editor)?.[kind] ?? DEFAULT_LAST_COLOR[kind],
    () => DEFAULT_LAST_COLOR[kind]
  )
  const setColor = React.useCallback(
    (value: string) => {
      lastColors.set(editor, { ...lastColors.get(editor), [kind]: value })
      lastColorListeners.forEach((l) => l())
    },
    [editor, kind]
  )
  return [color, setColor] as const
}

/**
 * Hands focus back to the editor (keeping its selection) after a menu item was picked. When
 * the menu closes any other way, Base UI's default applies.
 */
function useReturnFocusToEditor(editor: Editor) {
  const picked = React.useRef(false)
  const markPicked = React.useCallback(() => {
    picked.current = true
  }, [])
  const finalFocus = React.useCallback(() => {
    if (!picked.current) return true
    picked.current = false
    return editor.view.dom as HTMLElement
  }, [editor])
  return { markPicked, finalFocus }
}

/** Icon with a bar underneath showing a colour. */
function ColorButton({
  kind,
  color,
  label,
  disabled,
  ...props
}: {
  kind: ColorKind
  color: string | null
  label: string
  disabled?: boolean
} & React.ComponentProps<typeof Button>) {
  const Icon = kind === "text" ? BaselineIcon : HighlighterIcon
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      aria-label={label}
      title={label}
      disabled={disabled}
      {...props}
    >
      <span className="flex flex-col items-center gap-0.5">
        <Icon className="size-3.5" />
        <span
          aria-hidden="true"
          className="h-0.5 w-3.5 rounded-full ring-1 ring-foreground/10"
          style={{ background: color ?? "currentColor" }}
        />
      </span>
    </Button>
  )
}

// Custom colours used recently, per kind, shared by every editor on the page (newest first).
const RECENT_MAX = 9
const recentColors: Record<ColorKind, string[]> = { text: [], highlight: [] }
const recentListeners = new Set<() => void>()

function useRecentColors(kind: ColorKind) {
  const list = React.useSyncExternalStore(
    (listener) => {
      recentListeners.add(listener)
      return () => recentListeners.delete(listener)
    },
    () => recentColors[kind],
    () => recentColors[kind]
  )
  const add = React.useCallback(
    (value: string) => {
      recentColors[kind] = [
        value,
        ...recentColors[kind].filter((c) => c !== value),
      ].slice(0, RECENT_MAX)
      recentListeners.forEach((l) => l())
    },
    [kind]
  )
  return [list, add] as const
}

/** A square of a colour, or a crossed-out square for "none". */
function ColorSample({
  kind,
  value,
}: {
  kind: ColorKind
  value: string | null
}) {
  if (value) {
    return (
      <span
        aria-hidden="true"
        className="size-4 shrink-0 rounded-xs ring-1 ring-foreground/15"
        style={{ background: value }}
      />
    )
  }
  return (
    <span
      aria-hidden="true"
      className="relative flex size-4 shrink-0 items-center justify-center overflow-hidden rounded-xs text-[0.65rem] font-semibold ring-1 ring-foreground/15"
    >
      {kind === "text" ? (
        "A"
      ) : (
        <span className="absolute h-px w-6 rotate-45 bg-destructive" />
      )}
    </span>
  )
}

/** Moves focus between swatches with the arrow keys (rows of `cols`). */
function onSwatchKeyDown(
  event: React.KeyboardEvent<HTMLElement>,
  cols: number
) {
  const steps: Record<string, number> = {
    ArrowLeft: -1,
    ArrowRight: 1,
    ArrowUp: -cols,
    ArrowDown: cols,
  }
  const step = steps[event.key]
  if (step === undefined) return
  const buttons = [
    ...event.currentTarget.querySelectorAll<HTMLButtonElement>("button"),
  ]
  const i = buttons.indexOf(document.activeElement as HTMLButtonElement)
  const next = buttons[i + step]
  if (i === -1 || !next) return
  event.preventDefault()
  buttons.forEach((b) => (b.tabIndex = b === next ? 0 : -1))
  next.focus()
}

function SwatchGrid({
  label,
  swatches,
  current,
  onPick,
}: {
  label: string
  swatches: Swatch[]
  current: string | null
  onPick: (value: string) => void
}) {
  const cols = 9
  const focusIndex = Math.max(
    0,
    swatches.findIndex((s) => s.value === current)
  )
  return (
    <div
      role="group"
      aria-label={label}
      className="grid gap-1"
      style={{ gridTemplateColumns: `repeat(${cols}, 1.25rem)` }}
      onKeyDown={(e) => onSwatchKeyDown(e, cols)}
    >
      {swatches.map((s, i) => (
        <button
          key={s.value}
          type="button"
          tabIndex={i === focusIndex ? 0 : -1}
          aria-label={s.name}
          title={s.name}
          aria-pressed={current === s.value}
          onClick={() => onPick(s.value)}
          className="size-5 rounded-sm ring-1 ring-foreground/15 outline-none hover:scale-110 focus-visible:ring-3 focus-visible:ring-ring/50 aria-pressed:ring-2 aria-pressed:ring-primary aria-pressed:ring-offset-1 aria-pressed:ring-offset-popover"
          style={{ background: s.value }}
        />
      ))}
    </div>
  )
}

/**
 * Colour picker: Default/None, a palette of three shades per hue, recent custom colours,
 * and a custom picker (react-colorful) with a hex field. Swatches apply on click; a custom
 * colour applies with Apply (or Enter in the hex field).
 */
function ColorPickerPanel({
  kind,
  current,
  onPick,
}: {
  kind: ColorKind
  /** The selected colour (hex), or null for none/default. */
  current: string | null
  onPick: (value: string | null) => void
}) {
  const [recent, addRecent] = useRecentColors(kind)
  const normalized = current ? normalizeHex(current) : null
  const fallback =
    kind === "text" ? TEXT_COLORS[6].value : HIGHLIGHT_COLORS[0].value
  const [custom, setCustom] = React.useState(normalized ?? fallback)
  const [hexText, setHexText] = React.useState(normalized ?? fallback)
  const [hexInvalid, setHexInvalid] = React.useState(false)
  const hexId = React.useId()

  const applyCustom = () => {
    const hex = normalizeHex(hexText)
    if (!hex) {
      setHexInvalid(true)
      return
    }
    addRecent(hex)
    onPick(hex)
  }

  return (
    <div data-slot="rich-text-editor-color-picker" className="grid w-56 gap-2">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="justify-start"
        aria-pressed={current === null}
        onClick={() => onPick(null)}
      >
        <ColorSample kind={kind} value={null} />
        {kind === "text" ? "Default color" : "No highlight"}
        {current === null && <CheckIcon className="ml-auto" />}
      </Button>
      <div className="grid gap-1">
        {PALETTES[kind].map((row, i) => (
          <SwatchGrid
            key={i}
            label={["Light shades", "Colors", "Dark shades"][i]}
            swatches={row}
            current={normalized}
            onPick={onPick}
          />
        ))}
      </div>
      {recent.length > 0 && (
        <div className="grid gap-1">
          <p className="text-xs font-medium text-muted-foreground">Recent</p>
          <SwatchGrid
            label="Recent custom colors"
            swatches={recent.map((value) => ({ name: value, value }))}
            current={normalized}
            onPick={(value) => {
              addRecent(value)
              onPick(value)
            }}
          />
        </div>
      )}
      <Separator />
      <p className="text-xs font-medium text-muted-foreground">Custom</p>
      <HexColorPicker
        color={custom}
        onChange={(c) => {
          setCustom(c)
          setHexText(c)
          setHexInvalid(false)
        }}
        className="h-28! w-full!"
      />
      <form
        className="flex items-center gap-1.5"
        onSubmit={(e) => {
          e.preventDefault()
          e.stopPropagation() // the editor may sit inside the app's own <form>
          applyCustom()
        }}
      >
        <span
          aria-hidden="true"
          className="size-8 shrink-0 rounded-md ring-1 ring-foreground/15"
          style={{ background: normalizeHex(hexText) ?? custom }}
        />
        <label htmlFor={hexId} className="sr-only">
          Hex color
        </label>
        <Input
          id={hexId}
          value={hexText}
          spellCheck={false}
          autoComplete="off"
          aria-invalid={hexInvalid || undefined}
          className="h-8 font-mono text-xs"
          onChange={(e) => {
            setHexText(e.target.value)
            setHexInvalid(false)
            const hex = normalizeHex(e.target.value)
            if (hex) setCustom(hex)
          }}
        />
        <Button type="submit" size="sm">
          Apply
        </Button>
      </form>
    </div>
  )
}

/**
 * Split button: the main half applies the last colour picked; the arrow opens the colour
 * picker, and picking a swatch (or applying a custom colour) applies it right away.
 */
function ColorDropdown({
  editor,
  kind,
  current,
  disabled,
}: {
  editor: Editor
  kind: ColorKind
  /** The selection's colour ("default" = highlight without a colour), or null. */
  current: string | null
  disabled?: boolean
}) {
  const [open, setOpen] = React.useState(false)
  const [last, setLast] = useLastColor(editor, kind)
  const { markPicked, finalFocus } = useReturnFocusToEditor(editor)
  const title = kind === "text" ? "Text color" : "Highlight color"
  const selected = current === "default" ? HIGHLIGHT_COLORS[0].value : current

  return (
    <div data-slot="rich-text-editor-color" className="flex items-center">
      <ColorButton
        kind={kind}
        color={last}
        label={`${title}: ${colorName(kind, last)}`}
        disabled={disabled}
        onClick={() => applyColor(editor, kind, last)}
      />
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          render={
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={`${title} options`}
              title={`${title} options`}
              disabled={disabled}
              className="w-4"
            />
          }
        >
          <ChevronDownIcon className="size-3" />
        </PopoverTrigger>
        <PopoverContent
          align="start"
          className="w-auto p-2"
          aria-label={title}
          finalFocus={finalFocus}
        >
          {/* Remount on open so the custom picker starts from the selection's colour. */}
          {open && (
            <ColorPickerPanel
              kind={kind}
              current={selected}
              onPick={(color) => {
                markPicked()
                applyColor(editor, kind, color)
                if (color) setLast(color)
                setOpen(false)
              }}
            />
          )}
        </PopoverContent>
      </Popover>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Presets menu and dialog
// ---------------------------------------------------------------------------

type PresetProps = {
  /** Presets offered in the Presets menu. The menu is hidden without them. */
  presets?: RichTextEditorPreset[]
  /** Enables saving the selection as a preset and the Manage presets dialog. */
  onPresetsChange?: (presets: RichTextEditorPreset[]) => void
}

function PresetsMenu({
  editor,
  presets,
  onPresetsChange,
  disabled,
}: {
  editor: Editor
  presets: RichTextEditorPreset[]
  onPresetsChange?: (presets: RichTextEditorPreset[]) => void
  disabled?: boolean
}) {
  const { markPicked, finalFocus } = useReturnFocusToEditor(editor)
  const [manageOpen, setManageOpen] = React.useState(false)
  const [manageKey, setManageKey] = React.useState(0)
  const selection = useEditorState({
    editor,
    selector: ({ editor: e }) => presetFromSelection(e),
  })
  const saved =
    selection !== null && presets.some((p) => samePreset(p, selection))

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-label="Formatting presets"
              title="Formatting presets"
              disabled={disabled}
              className="gap-0.5 px-1.5"
            />
          }
        >
          <PaintbrushIcon />
          <ChevronDownIcon className="size-3" />
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-60" finalFocus={finalFocus}>
          <DropdownMenuGroup>
            <DropdownMenuLabel>Presets</DropdownMenuLabel>
            {presets.length === 0 && (
              <p className="px-2 py-1.5 text-xs text-muted-foreground">
                No presets yet. Format some text, then save it here.
              </p>
            )}
            {presets.map((p, i) => (
              <DropdownMenuItem
                key={`${i}-${p.name}`}
                onClick={() => {
                  markPicked()
                  applyPreset(editor, p)
                }}
              >
                <span
                  className="truncate rounded-xs px-0.5"
                  style={presetStyle(p)}
                >
                  {p.name}
                </span>
                {selection && samePreset(p, selection) && (
                  <CheckIcon className="ml-auto" />
                )}
              </DropdownMenuItem>
            ))}
          </DropdownMenuGroup>
          {onPresetsChange && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                disabled={!selection || saved}
                onClick={() => {
                  markPicked()
                  if (selection) onPresetsChange([...presets, selection])
                }}
              >
                <BookmarkPlusIcon />
                {saved
                  ? "Selection is already a preset"
                  : "Save selection as preset"}
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => {
                  setManageKey((k) => k + 1)
                  setManageOpen(true)
                }}
              >
                <Settings2Icon />
                Manage presets…
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      {onPresetsChange && (
        <PresetsDialog
          key={manageKey}
          open={manageOpen}
          onOpenChange={setManageOpen}
          editor={editor}
          presets={presets}
          onPresetsChange={onPresetsChange}
        />
      )}
    </>
  )
}

type DraftPreset = RichTextEditorPreset & { key: number }

const STYLE_TOGGLES = [
  { mark: "bold", label: "Bold", Icon: BoldIcon },
  { mark: "italic", label: "Italic", Icon: ItalicIcon },
  { mark: "underline", label: "Underline", Icon: UnderlineIcon },
  { mark: "strike", label: "Strikethrough", Icon: StrikethroughIcon },
] as const

/** Edit, add, reorder-free list of presets. Changes apply only on Save. */
function PresetsDialog({
  open,
  onOpenChange,
  editor,
  presets,
  onPresetsChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  editor: Editor
  presets: RichTextEditorPreset[]
  onPresetsChange: (presets: RichTextEditorPreset[]) => void
}) {
  // Keys keep rows stable while editing; the dialog remounts (new key) on every open, so
  // the drafts always start from the saved list.
  const [drafts, setDrafts] = React.useState<DraftPreset[]>(() =>
    presets.map((p, key) => ({ ...p, key }))
  )
  const nextKey = React.useRef(presets.length)
  const [submitted, setSubmitted] = React.useState(false)
  const listRef = React.useRef<HTMLDivElement>(null)
  const baseId = React.useId()

  const update = (key: number, patch: Partial<RichTextEditorPreset>) =>
    setDrafts((list) =>
      list.map((d) => (d.key === key ? { ...d, ...patch } : d))
    )

  const add = () => {
    setDrafts((list) => [
      ...list,
      { name: "", bold: true, key: nextKey.current++ },
    ])
    // Focus the new name field once it renders.
    requestAnimationFrame(() => {
      const rows = listRef.current?.querySelectorAll("[data-preset-row]")
      rows?.[rows.length - 1]?.querySelector("input")?.focus()
    })
  }

  const invalid = drafts.some((d) => !d.name.trim())

  const save = () => {
    setSubmitted(true)
    if (invalid) {
      // Errors render on the next frame; then focus the first invalid name.
      requestAnimationFrame(() =>
        listRef.current
          ?.querySelector<HTMLInputElement>("input[aria-invalid=true]")
          ?.focus()
      )
      return
    }
    onPresetsChange(
      drafts.map((p) => {
        const clean: RichTextEditorPreset = { name: p.name.trim() }
        if (p.color) clean.color = p.color
        if (p.highlight) clean.highlight = p.highlight
        for (const m of PRESET_MARKS) if (p[m]) clean[m] = true
        return clean
      })
    )
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="sm:max-w-xl"
        finalFocus={() => editor.view.dom as HTMLElement}
      >
        <form
          className="grid gap-6"
          noValidate
          onSubmit={(e) => {
            e.preventDefault()
            e.stopPropagation() // the editor may sit inside the app's own <form>
            save()
          }}
        >
          <DialogHeader>
            <DialogTitle>Formatting presets</DialogTitle>
            <DialogDescription>
              Rename presets, change their colours and styles, add new ones or
              remove them. Changes are kept when you save.
            </DialogDescription>
          </DialogHeader>

          <div ref={listRef} className="grid gap-2">
            {drafts.length === 0 && (
              <p className="rounded-md border border-dashed p-4 text-center text-sm text-muted-foreground">
                No presets. Add one to get started.
              </p>
            )}
            {drafts.map((d, i) => {
              const nameId = `${baseId}-name-${d.key}`
              const errorId = `${baseId}-error-${d.key}`
              const nameInvalid = submitted && !d.name.trim()
              return (
                <div
                  key={d.key}
                  data-preset-row
                  className="grid gap-2 rounded-md border p-2"
                >
                  <div className="flex items-start gap-2">
                    <div className="grid flex-1 gap-1">
                      <label htmlFor={nameId} className="sr-only">
                        Preset {i + 1} name
                      </label>
                      <Input
                        id={nameId}
                        value={d.name}
                        placeholder="Preset name"
                        aria-invalid={nameInvalid || undefined}
                        aria-describedby={nameInvalid ? errorId : undefined}
                        onChange={(e) =>
                          update(d.key, { name: e.target.value })
                        }
                      />
                      {nameInvalid && (
                        <p id={errorId} className="text-xs text-destructive">
                          Enter a name.
                        </p>
                      )}
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Remove ${d.name.trim() || `preset ${i + 1}`}`}
                      title="Remove preset"
                      onClick={() =>
                        setDrafts((list) => list.filter((x) => x.key !== d.key))
                      }
                    >
                      <Trash2Icon />
                    </Button>
                  </div>
                  <div className="flex flex-wrap items-center gap-1">
                    {STYLE_TOGGLES.map(({ mark, label, Icon }) => (
                      <Toggle
                        key={mark}
                        size="sm"
                        variant="outline"
                        aria-label={label}
                        title={label}
                        pressed={Boolean(d[mark])}
                        onPressedChange={(pressed) =>
                          update(d.key, { [mark]: pressed })
                        }
                      >
                        <Icon />
                      </Toggle>
                    ))}
                    <PresetColorPicker
                      kind="text"
                      value={d.color}
                      onChange={(color) => update(d.key, { color })}
                    />
                    <PresetColorPicker
                      kind="highlight"
                      value={d.highlight}
                      onChange={(highlight) => update(d.key, { highlight })}
                    />
                    <span
                      className="ml-auto max-w-40 truncate rounded-xs px-1 text-sm"
                      style={presetStyle(d)}
                      aria-hidden="true"
                    >
                      {d.name.trim() || "Preview"}
                    </span>
                  </div>
                </div>
              )
            })}
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="justify-self-start"
              onClick={add}
            >
              <PlusIcon />
              Add preset
            </Button>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit">Save presets</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** Small button showing a colour that opens the colour picker; used in the presets dialog. */
function PresetColorPicker({
  kind,
  value,
  onChange,
}: {
  kind: ColorKind
  value: string | undefined
  onChange: (value: string | undefined) => void
}) {
  const [open, setOpen] = React.useState(false)
  const title = kind === "text" ? "Text color" : "Highlight color"
  const current = value
    ? colorName(kind, value)
    : kind === "text"
      ? "Default"
      : "None"
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label={`${title}: ${current}`}
            title={title}
            className="gap-1.5"
          />
        }
      >
        <ColorSample kind={kind} value={value ?? null} />
        <span className="max-w-20 truncate text-xs">{current}</span>
        <ChevronDownIcon className="size-3 opacity-60" />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto p-2" aria-label={title}>
        {open && (
          <ColorPickerPanel
            kind={kind}
            current={value ?? null}
            onPick={(v) => {
              onChange(v ?? undefined)
              setOpen(false)
            }}
          />
        )}
      </PopoverContent>
    </Popover>
  )
}

// ---------------------------------------------------------------------------
// Tables
// ---------------------------------------------------------------------------

type TableAction = {
  label: string
  Icon: typeof BoldIcon
  run: (e: Editor) => void
  destructive?: boolean
}

const TABLE_ACTIONS: TableAction[][] = [
  [
    {
      label: "Row above",
      Icon: BetweenHorizontalStartIcon,
      run: (e) => chain(e).addRowBefore().run(),
    },
    {
      label: "Row below",
      Icon: BetweenHorizontalEndIcon,
      run: (e) => chain(e).addRowAfter().run(),
    },
    {
      label: "Column left",
      Icon: BetweenVerticalStartIcon,
      run: (e) => chain(e).addColumnBefore().run(),
    },
    {
      label: "Column right",
      Icon: BetweenVerticalEndIcon,
      run: (e) => chain(e).addColumnAfter().run(),
    },
  ],
  [
    {
      label: "Delete row",
      Icon: Trash2Icon,
      run: (e) => chain(e).deleteRow().run(),
    },
    {
      label: "Delete column",
      Icon: Trash2Icon,
      run: (e) => chain(e).deleteColumn().run(),
    },
  ],
]

/**
 * Not in a table: a size grid plus a Bordered/Borderless choice to insert one. In a table:
 * rows, columns, header row, borders, and delete. Every action applies right away.
 */
function TableTool({
  editor,
  table,
  disabled,
}: {
  editor: Editor
  /** The table under the cursor, or null. */
  table: { bordered: boolean } | null
  disabled?: boolean
}) {
  const [open, setOpen] = React.useState(false)
  const [bordered, setBordered] = React.useState(true)
  const [size, setSize] = React.useState({ rows: 3, cols: 3 })
  const gridRef = React.useRef<HTMLDivElement>(null)

  const run = (fn: (e: Editor) => void) => {
    setOpen(false)
    fn(editor)
  }

  const insert = (rows: number, cols: number) =>
    run((e) =>
      chain(e)
        .insertTable({ rows, cols, withHeaderRow: true })
        .updateAttributes("table", { bordered })
        .run()
    )

  // Arrow keys move through the size grid; Enter/Space inserts.
  const onGridKeyDown = (event: React.KeyboardEvent) => {
    const moves: Record<string, [number, number]> = {
      ArrowUp: [-1, 0],
      ArrowDown: [1, 0],
      ArrowLeft: [0, -1],
      ArrowRight: [0, 1],
    }
    const move = moves[event.key]
    if (!move) return
    event.preventDefault()
    const rows = Math.min(TABLE_MAX, Math.max(1, size.rows + move[0]))
    const cols = Math.min(TABLE_MAX, Math.max(1, size.cols + move[1]))
    setSize({ rows, cols })
    gridRef.current
      ?.querySelector<HTMLButtonElement>(`[data-cell="${rows}-${cols}"]`)
      ?.focus()
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Toggle
            size="sm"
            aria-label={table ? "Table options" : "Insert table"}
            title={table ? "Table options" : "Insert table"}
            pressed={Boolean(table)}
            disabled={disabled}
          />
        }
      >
        <TableIcon />
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-auto p-2"
        finalFocus={() => editor.view.dom as HTMLElement}
      >
        {table ? (
          <div className="grid gap-1" role="group" aria-label="Table options">
            {TABLE_ACTIONS.map((group, i) => (
              <React.Fragment key={i}>
                {i > 0 && <Separator className="my-1" />}
                <div className="grid grid-cols-2 gap-1">
                  {group.map(({ label, Icon, run: action }) => (
                    <Button
                      key={label}
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="justify-start"
                      onClick={() => run(action)}
                    >
                      <Icon />
                      {label}
                    </Button>
                  ))}
                </div>
              </React.Fragment>
            ))}
            <Separator className="my-1" />
            <div className="grid grid-cols-2 gap-1">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="justify-start"
                onClick={() => run((e) => chain(e).toggleHeaderRow().run())}
              >
                <PanelTopIcon />
                Header row
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="justify-start"
                onClick={() =>
                  run((e) =>
                    chain(e)
                      .updateAttributes("table", { bordered: !table.bordered })
                      .run()
                  )
                }
              >
                {table.bordered ? <SquareDashedIcon /> : <TableIcon />}
                {table.bordered ? "Remove borders" : "Add borders"}
              </Button>
            </div>
            <Separator className="my-1" />
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="justify-start text-destructive hover:text-destructive"
              onClick={() => run((e) => chain(e).deleteTable().run())}
            >
              <Trash2Icon />
              Delete table
            </Button>
          </div>
        ) : (
          <div className="grid gap-2">
            <div
              role="radiogroup"
              aria-label="Table style"
              className="grid grid-cols-2 gap-1"
            >
              {[true, false].map((b) => (
                <Toggle
                  key={String(b)}
                  size="sm"
                  variant="outline"
                  role="radio"
                  aria-checked={bordered === b}
                  pressed={bordered === b}
                  onPressedChange={() => setBordered(b)}
                >
                  {b ? <TableIcon /> : <SquareDashedIcon />}
                  {b ? "Bordered" : "Borderless"}
                </Toggle>
              ))}
            </div>
            <div
              ref={gridRef}
              role="grid"
              aria-label="Table size"
              className="grid justify-center gap-1"
              style={{ gridTemplateColumns: `repeat(${TABLE_MAX}, 1rem)` }}
              onKeyDown={onGridKeyDown}
            >
              {Array.from({ length: TABLE_MAX * TABLE_MAX }, (_, n) => {
                const r = Math.floor(n / TABLE_MAX) + 1
                const c = (n % TABLE_MAX) + 1
                const on = r <= size.rows && c <= size.cols
                return (
                  <button
                    key={n}
                    type="button"
                    data-cell={`${r}-${c}`}
                    tabIndex={r === size.rows && c === size.cols ? 0 : -1}
                    aria-label={`Insert ${r} by ${c} table`}
                    onMouseEnter={() => setSize({ rows: r, cols: c })}
                    onFocus={() => setSize({ rows: r, cols: c })}
                    onClick={() => insert(r, c)}
                    className={cn(
                      "size-4 rounded-[2px] border outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
                      on ? "border-primary bg-primary/20" : "border-border"
                    )}
                  />
                )
              })}
            </div>
            <p
              className="text-center text-xs text-muted-foreground"
              aria-live="polite"
            >
              {size.rows} × {size.cols}
            </p>
          </div>
        )}
      </PopoverContent>
    </Popover>
  )
}

// ---------------------------------------------------------------------------
// Links
// ---------------------------------------------------------------------------

function LinkPopover({
  editor,
  active,
  disabled,
}: {
  editor: Editor
  active: boolean
  disabled?: boolean
}) {
  const [open, setOpen] = React.useState(false)
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Toggle
            size="sm"
            aria-label="Link"
            title="Link"
            pressed={active}
            disabled={disabled}
          />
        }
      >
        <LinkIcon />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto p-1">
        <LinkForm editor={editor} onDone={() => setOpen(false)} />
      </PopoverContent>
    </Popover>
  )
}

/** URL field with apply and remove. Works on the current selection or the link under the cursor. */
function LinkForm({
  editor,
  onDone,
  autoFocus,
}: {
  editor: Editor
  onDone: () => void
  autoFocus?: boolean
}) {
  const current =
    (editor.getAttributes("link").href as string | undefined) ?? ""
  const [url, setUrl] = React.useState(current)
  const [invalid, setInvalid] = React.useState(false)

  const apply = () => {
    const href = normalizeUrl(url)
    if (url.trim() && !href) {
      setInvalid(true)
      return
    }
    const c = chain(editor).extendMarkRange("link")
    if (href) c.setLink({ href }).run()
    else c.unsetLink().run()
    onDone()
  }

  return (
    <form
      className="flex items-center gap-1"
      onSubmit={(e) => {
        e.preventDefault()
        e.stopPropagation() // the editor may sit inside the app's own <form>
        apply()
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation()
          editor.commands.focus()
          onDone()
        }
      }}
    >
      <Input
        autoFocus={autoFocus} // the bubble's link form opens on purpose to type a URL
        aria-label="Link URL"
        aria-invalid={invalid || undefined}
        placeholder="https://"
        className="h-8 w-56"
        value={url}
        onChange={(e) => {
          setUrl(e.target.value)
          setInvalid(false)
        }}
      />
      <Button type="submit" size="sm">
        Apply
      </Button>
      {current && (
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label="Remove link"
          title="Remove link"
          onClick={() => {
            chain(editor).extendMarkRange("link").unsetLink().run()
            onDone()
          }}
        >
          <UnlinkIcon />
        </Button>
      )}
    </form>
  )
}

export {
  RichTextEditor,
  RichTextEditorBubbleMenu,
  RichTextEditorImageMenu,
  RichTextEditorToolbar,
  richTextEditorVariants,
}
export type {
  ImageAlign,
  RichTextEditorPreset,
  RichTextEditorProps,
  RichTextEditorVariant,
}
