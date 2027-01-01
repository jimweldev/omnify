import { useRef, useState, type MouseEvent, type ReactNode } from "react";
import { useEditorState, type Editor } from "@tiptap/react";
import {
  Bold,
  Code,
  Heading1,
  Heading2,
  Heading3,
  Highlighter,
  ImagePlus,
  Italic,
  Link,
  List,
  ListChecks,
  ListOrdered,
  Minus,
  Quote,
  Redo2,
  RemoveFormatting,
  Strikethrough,
  Table,
  TextAlignCenter,
  TextAlignEnd,
  TextAlignStart,
  Underline,
  Undo2,
  type LucideIcon,
} from "lucide-react";
import LinkDialog from "./LinkDialog";
import { insertImages } from "./noteImage";
import TableSizeMenu from "./TableSizeMenu";

interface ButtonProps {
  label: string;
  Icon: LucideIcon;
  onClick: (event: MouseEvent<HTMLElement>) => void;
  /** Only for formatting that can be on or off. */
  active?: boolean;
  disabled?: boolean;
}

function ToolbarButton({ label, Icon, onClick, active, disabled }: ButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      data-tooltip={label}
      aria-pressed={active}
      disabled={disabled}
      // Keeps the text selection when clicked.
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
      className={`grid size-8 place-items-center rounded-md disabled:opacity-40 ${
        active ? "bg-ink text-surface" : "text-muted enabled:hover:bg-hover enabled:hover:text-ink"
      }`}
    >
      <Icon size={16} strokeWidth={2} aria-hidden="true" />
    </button>
  );
}

/** Buttons that stay together when the toolbar wraps, unless there is little room. */
const Group = ({ children }: { children: ReactNode }) => (
  <div className="contents gap-0.5 @md:flex">{children}</div>
);

const HEADINGS = [
  { level: 1, label: "Heading", Icon: Heading1 },
  { level: 2, label: "Subheading", Icon: Heading2 },
  { level: 3, label: "Small heading", Icon: Heading3 },
] as const;

const ALIGNMENTS = [
  { align: "left", label: "Align left (Ctrl+Shift+L)", Icon: TextAlignStart },
  { align: "center", label: "Align center (Ctrl+Shift+E)", Icon: TextAlignCenter },
  { align: "right", label: "Align right (Ctrl+Shift+R)", Icon: TextAlignEnd },
] as const;

export default function NoteToolbar({ editor }: { editor: Editor }) {
  /** The link in the open dialog. Empty to add one. */
  const [link, setLink] = useState<string | null>(null);
  /** What the menu for a new table opens from. */
  const [tableAnchor, setTableAnchor] = useState<DOMRect | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const state = useEditorState({
    editor,
    selector: ({ editor }) => ({
      heading: HEADINGS.find(({ level }) => editor.isActive("heading", { level }))?.level,
      bold: editor.isActive("bold"),
      italic: editor.isActive("italic"),
      underline: editor.isActive("underline"),
      strike: editor.isActive("strike"),
      highlight: editor.isActive("highlight"),
      bulletList: editor.isActive("bulletList"),
      orderedList: editor.isActive("orderedList"),
      taskList: editor.isActive("taskList"),
      align: ALIGNMENTS.find(({ align }) => editor.isActive({ textAlign: align }))?.align,
      blockquote: editor.isActive("blockquote"),
      codeBlock: editor.isActive("codeBlock"),
      link: editor.isActive("link"),
      table: editor.isActive("table"),
      canUndo: editor.can().undo(),
      canRedo: editor.can().redo(),
    }),
  });
  const chain = () => editor.chain().focus();

  function saveLink(href: string) {
    setLink(null);
    if (editor.state.selection.empty && !editor.isActive("link")) {
      const text = href.replace(/^mailto:/i, "");
      chain()
        .insertContent({ type: "text", text, marks: [{ type: "link", attrs: { href } }] })
        .run();
    } else {
      chain().extendMarkRange("link").setLink({ href }).run();
    }
  }

  function removeLink() {
    setLink(null);
    chain().extendMarkRange("link").unsetLink().run();
  }

  return (
    <div className="@container min-w-0 flex-1">
      <div role="group" aria-label="Formatting" className="flex flex-wrap gap-0.5 @md:gap-x-3">
        <Group>
          {HEADINGS.map(({ level, label, Icon }) => (
            <ToolbarButton
              key={level}
              label={label}
              Icon={Icon}
              active={state.heading === level}
              onClick={() => chain().toggleHeading({ level }).run()}
            />
          ))}
        </Group>
        <Group>
          <ToolbarButton
            label="Bold (Ctrl+B)"
            Icon={Bold}
            active={state.bold}
            onClick={() => chain().toggleBold().run()}
          />
          <ToolbarButton
            label="Italic (Ctrl+I)"
            Icon={Italic}
            active={state.italic}
            onClick={() => chain().toggleItalic().run()}
          />
          <ToolbarButton
            label="Underline (Ctrl+U)"
            Icon={Underline}
            active={state.underline}
            onClick={() => chain().toggleUnderline().run()}
          />
          <ToolbarButton
            label="Strikethrough (Ctrl+Shift+S)"
            Icon={Strikethrough}
            active={state.strike}
            onClick={() => chain().toggleStrike().run()}
          />
          <ToolbarButton
            label="Highlight (Ctrl+Shift+H)"
            Icon={Highlighter}
            active={state.highlight}
            onClick={() => chain().toggleHighlight().run()}
          />
          <ToolbarButton
            label="Clear formatting"
            Icon={RemoveFormatting}
            onClick={() => chain().unsetAllMarks().clearNodes().unsetTextAlign().run()}
          />
        </Group>
        <Group>
          <ToolbarButton
            label="Bullet list"
            Icon={List}
            active={state.bulletList}
            onClick={() => chain().toggleBulletList().run()}
          />
          <ToolbarButton
            label="Numbered list"
            Icon={ListOrdered}
            active={state.orderedList}
            onClick={() => chain().toggleOrderedList().run()}
          />
          <ToolbarButton
            label="Checklist"
            Icon={ListChecks}
            active={state.taskList}
            onClick={() => chain().toggleTaskList().run()}
          />
        </Group>
        <Group>
          {ALIGNMENTS.map(({ align, label, Icon }) => (
            <ToolbarButton
              key={align}
              label={label}
              Icon={Icon}
              active={state.align === align}
              onClick={() => chain().setTextAlign(align).run()}
            />
          ))}
        </Group>
        <Group>
          <ToolbarButton
            label="Quote"
            Icon={Quote}
            active={state.blockquote}
            onClick={() => chain().toggleBlockquote().run()}
          />
          <ToolbarButton
            label="Code block"
            Icon={Code}
            active={state.codeBlock}
            onClick={() => chain().toggleCodeBlock().run()}
          />
          <ToolbarButton
            label="Divider"
            Icon={Minus}
            onClick={() => chain().setHorizontalRule().run()}
          />
        </Group>
        <Group>
          <ToolbarButton
            label="Link"
            Icon={Link}
            active={state.link}
            onClick={() => setLink(editor.getAttributes("link").href ?? "")}
          />
          <ToolbarButton
            label="Add image"
            Icon={ImagePlus}
            onClick={() => fileInput.current?.click()}
          />
          <ToolbarButton
            label="Add table"
            Icon={Table}
            disabled={state.table}
            onClick={({ currentTarget }) => setTableAnchor(currentTarget.getBoundingClientRect())}
          />
        </Group>
        <Group>
          <ToolbarButton
            label="Undo (Ctrl+Z)"
            Icon={Undo2}
            disabled={!state.canUndo}
            onClick={() => chain().undo().run()}
          />
          <ToolbarButton
            label="Redo (Ctrl+Y)"
            Icon={Redo2}
            disabled={!state.canRedo}
            onClick={() => chain().redo().run()}
          />
        </Group>
      </div>

      <input
        ref={fileInput}
        type="file"
        accept="image/*"
        multiple
        hidden
        aria-label="Images to add"
        onChange={({ target }) => {
          insertImages(editor, [...(target.files ?? [])]);
          // So the same file can be chosen again.
          target.value = "";
        }}
      />

      {tableAnchor && (
        <TableSizeMenu
          anchor={tableAnchor}
          onPick={(rows, cols) => {
            setTableAnchor(null);
            chain().insertTable({ rows, cols, withHeaderRow: rows > 1 }).run();
          }}
          onClose={() => {
            setTableAnchor(null);
            chain().run();
          }}
        />
      )}

      {link !== null && (
        <LinkDialog
          url={link}
          onSave={saveLink}
          onRemove={removeLink}
          onClose={() => setLink(null)}
        />
      )}
    </div>
  );
}
