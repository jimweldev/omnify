import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  addColumnAfter,
  addColumnBefore,
  addRowAfter,
  addRowBefore,
  CellSelection,
  columnIsHeader,
  deleteCellSelection,
  deleteColumn,
  deleteRow,
  deleteTable,
  isInTable,
  mergeCells,
  moveTableColumn,
  moveTableRow,
  rowIsHeader,
  selectedRect,
  setCellAttr,
  splitCell,
  TableMap,
  toggleHeader,
  addColumn,
  addRow,
} from "@tiptap/pm/tables";
import { TextSelection, type Command, type EditorState } from "@tiptap/pm/state";
import type { Editor } from "@tiptap/react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BetweenHorizontalEnd,
  BetweenHorizontalStart,
  BetweenVerticalEnd,
  BetweenVerticalStart,
  Ellipsis,
  Eraser,
  Grid2x2,
  GripHorizontal,
  GripVertical,
  PanelLeft,
  PanelTop,
  Plus,
  StretchHorizontal,
  TableCellsMerge,
  TableCellsSplit,
  Trash2,
} from "lucide-react";
import Menu, { MenuItem, MenuSeparator } from "./Menu";
import { CELL_COLORS } from "./noteTable";

interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface Layout {
  /** The part of the table that can be seen. */
  table: Box;
  /** The selected cells, or the one with the cursor. */
  cells: Box;
  /** Below the table and its scrollbar, if it has one. */
  bottom: number;
}

type OpenMenu = { type: "column" | "row" | "cells" | "table"; anchor: DOMRect };

/** Where the table with the cursor is, measured from `container`. */
function measure(editor: Editor, container: HTMLElement): Layout | null {
  if (editor.isDestroyed || !isInTable(editor.state)) return null;
  const { map, tableStart, top, left, bottom, right } = selectedRect(editor.state);
  const cellAt = (row: number, column: number) =>
    editor.view.nodeDOM(tableStart + map.map[row * map.width + column]);
  const first = cellAt(top, left);
  const last = cellAt(bottom - 1, right - 1);
  const wrapper = first instanceof HTMLElement && first.closest(".tableWrapper");
  const table = wrapper && wrapper.querySelector("table");
  if (!table || !(first instanceof HTMLElement) || !(last instanceof HTMLElement)) return null;

  const origin = container.getBoundingClientRect();
  const visible = wrapper.getBoundingClientRect();
  const box = (from: DOMRect, to: DOMRect): Box => {
    // A wide table scrolls sideways.
    const start = Math.max(from.left, visible.left);
    const end = Math.min(to.right, visible.right);
    return {
      left: start - origin.left,
      top: from.top - origin.top,
      width: Math.max(0, end - start),
      height: to.bottom - from.top,
    };
  };
  const whole = table.getBoundingClientRect();
  return {
    table: box(whole, whole),
    cells: box(first.getBoundingClientRect(), last.getBoundingClientRect()),
    bottom: visible.bottom - origin.top,
  };
}

function useLayout(editor: Editor, container: { current: HTMLElement | null }) {
  const [layout, setLayout] = useState<Layout | null>(null);

  useEffect(() => {
    const element = container.current;
    if (!element) return;
    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      // After the editor has drawn the change.
      frame = requestAnimationFrame(() => {
        const next = measure(editor, element);
        setLayout((current) =>
          JSON.stringify(current) === JSON.stringify(next) ? current : next,
        );
      });
    };
    update();
    editor.on("transaction", update);
    const observer = new ResizeObserver(update);
    observer.observe(element);
    element.addEventListener("scroll", update, true);
    // An image in a cell changes its size once it has loaded.
    element.addEventListener("load", update, true);
    return () => {
      cancelAnimationFrame(frame);
      editor.off("transaction", update);
      observer.disconnect();
      element.removeEventListener("scroll", update, true);
      element.removeEventListener("load", update, true);
    };
  }, [editor, container]);

  return layout;
}

/** Selects the cells, or the whole rows or columns they are in. */
const selectWhole =
  (type: OpenMenu["type"]): Command =>
  (state, dispatch) => {
    const { map, tableStart, top, left, bottom, right } = selectedRect(state);
    const cellAt = (row: number, column: number) =>
      state.doc.resolve(tableStart + map.map[row * map.width + column]);
    const first = cellAt(top, left);
    const last = cellAt(bottom - 1, right - 1);
    const selection =
      type === "column"
        ? CellSelection.colSelection(first, last)
        : type === "row"
          ? CellSelection.rowSelection(first, last)
          : new CellSelection(first, last);
    dispatch?.(state.tr.setSelection(selection));
    return true;
  };

/** Puts the cursor in a selected cell, because typing would replace whole selected cells. */
const placeCursor: Command = ({ selection, doc, tr }, dispatch) => {
  if (!(selection instanceof CellSelection)) return false;
  const end = selection.$anchorCell.pos + (selection.$anchorCell.nodeAfter?.nodeSize ?? 2) - 1;
  dispatch?.(tr.setSelection(TextSelection.near(doc.resolve(end), -1)));
  return true;
};

const addLastColumn: Command = (state, dispatch) => {
  const rect = selectedRect(state);
  dispatch?.(addColumn(state.tr, rect, rect.map.width));
  return true;
};

const addLastRow: Command = (state, dispatch) => {
  const rect = selectedRect(state);
  dispatch?.(addRow(state.tr, rect, rect.map.height));
  return true;
};

/** Forgets the widths that were set by dragging. */
const evenColumns: Command = (state, dispatch) => {
  const { table, tableStart } = selectedRect(state);
  const { tr } = state;
  for (const pos of new Set(TableMap.get(table).map)) {
    tr.setNodeAttribute(tableStart + pos, "colwidth", null);
  }
  dispatch?.(tr);
  return true;
};

const toggleBorders: Command = (state, dispatch) => {
  const { table, tableStart } = selectedRect(state);
  dispatch?.(state.tr.setNodeAttribute(tableStart - 1, "borderless", !table.attrs.borderless));
  return true;
};

interface ColorsProps {
  onPick: (color: string | null) => void;
}

function Colors({ onPick }: ColorsProps) {
  return (
    <div role="group" aria-label="Color" className="flex items-center gap-1 px-1.5 py-1">
      {[null, ...CELL_COLORS].map((color) => (
        <button
          key={color}
          type="button"
          role="menuitem"
          aria-label={color ? `Color ${color}` : "No color"}
          data-tooltip={color ? color.charAt(0).toUpperCase() + color.slice(1) : "No color"}
          data-cell-color={color}
          onClick={() => onPick(color)}
          className="relative size-6 overflow-hidden rounded-md border border-line-strong bg-(--cell) hover:outline-2 hover:outline-ink"
        >
          {!color && (
            <span className="absolute top-1/2 -left-1 w-8 -rotate-45 border-t border-line-strong" />
          )}
        </button>
      ))}
    </div>
  );
}

const handleClass =
  "absolute z-10 grid place-items-center rounded-md border border-line bg-surface text-muted shadow-sm hover:bg-hover hover:text-ink aria-expanded:bg-ink aria-expanded:text-surface";

/** Handles and menus on the edges of the table with the cursor. Its parent must be positioned. */
export default function TableControls({ editor }: { editor: Editor }) {
  const marker = useRef<HTMLDivElement>(null);
  const container = useRef<HTMLElement>(null);
  const [menu, setMenu] = useState<OpenMenu | null>(null);
  /** How it was before a menu selected whole rows or columns. */
  const before = useRef<EditorState | null>(null);

  // Before the effect in useLayout, which needs it.
  useEffect(() => {
    container.current = marker.current?.parentElement ?? null;
  }, []);
  const layout = useLayout(editor, container);

  const can = (command: Command) => command(editor.state);
  const run = (command: Command) => {
    command(editor.state, editor.view.dispatch);
    editor.view.focus();
  };
  function close() {
    setMenu(null);
    const previous = before.current;
    if (previous?.doc === editor.state.doc) {
      // Nothing was changed, so the cursor goes back to where it was.
      run(({ tr, doc }, dispatch) => {
        dispatch?.(tr.setSelection(previous.selection.getBookmark().resolve(doc)));
        return true;
      });
    } else {
      run(placeCursor);
    }
  }
  const act = (command: Command) => () => {
    run(command);
    close();
  };

  if (!layout) return <div ref={marker} hidden />;
  const { table, cells, bottom } = layout;

  const handle = (type: OpenMenu["type"], label: string, style: object, icon: ReactNode) => (
    <button
      type="button"
      aria-label={label}
      aria-haspopup="menu"
      aria-expanded={menu?.type === type}
      data-tooltip={label}
      // Keeps the cursor in its cell.
      onMouseDown={(event) => event.preventDefault()}
      onClick={(event) => {
        before.current = editor.state;
        if (type !== "table") run(selectWhole(type));
        setMenu({ type, anchor: event.currentTarget.getBoundingClientRect() });
      }}
      className={handleClass}
      style={style}
    >
      {icon}
    </button>
  );
  const addBar = (label: string, command: Command, style: object) => (
    <button
      type="button"
      aria-label={label}
      data-tooltip={label}
      onMouseDown={(event) => event.preventDefault()}
      onClick={() => run(command)}
      className="absolute z-10 grid place-items-center rounded-md bg-hover/60 text-muted hover:bg-hover hover:text-ink"
      style={style}
    >
      <Plus size={13} aria-hidden="true" />
    </button>
  );

  const middle = cells.left + cells.width / 2;
  const center = cells.top + cells.height / 2;

  return (
    <>
      <div ref={marker} hidden />
      {handle(
        "table",
        "Table options",
        { left: table.left - 27, top: table.top - 20, width: 22, height: 20 },
        <Ellipsis size={15} aria-hidden="true" />,
      )}
      {cells.width > 24 &&
        handle(
          "column",
          "Column options",
          { left: middle - 13, top: table.top - 8, width: 26, height: 15 },
          <GripHorizontal size={14} aria-hidden="true" />,
        )}
      {handle(
        "row",
        "Row options",
        { left: table.left - 8, top: center - 13, width: 15, height: 26 },
        <GripVertical size={14} aria-hidden="true" />,
      )}
      {cells.width > 24 &&
        handle(
          "cells",
          "Cell options",
          { left: cells.left + cells.width - 23, top: center - 8, width: 16, height: 16 },
          <Ellipsis size={12} aria-hidden="true" />,
        )}
      {addBar("Add column", addLastColumn, {
        left: table.left + table.width + 10,
        top: table.top,
        width: 16,
        height: table.height,
      })}
      {addBar("Add row", addLastRow, {
        left: table.left,
        top: bottom + 5,
        width: table.width,
        height: 16,
      })}

      {menu && isInTable(editor.state) && (
        <TableMenu menu={menu} editor={editor} can={can} act={act} onClose={close} />
      )}
    </>
  );
}

interface TableMenuProps {
  menu: OpenMenu;
  editor: Editor;
  can: (command: Command) => boolean;
  act: (command: Command) => () => void;
  onClose: () => void;
}

function TableMenu({ menu, editor, can, act, onClose }: TableMenuProps) {
  const { map, table, top, left, bottom, right } = selectedRect(editor.state);
  const colors = <Colors onPick={(color) => act(setCellAttr("color", color))()} />;

  if (menu.type === "column") {
    const count = right - left;
    return (
      <Menu label="Column" anchor={menu.anchor} onClose={onClose}>
        <MenuItem label="Insert left" Icon={BetweenVerticalStart} onClick={act(addColumnBefore)} />
        <MenuItem label="Insert right" Icon={BetweenVerticalEnd} onClick={act(addColumnAfter)} />
        <MenuItem
          label="Move left"
          Icon={ArrowLeft}
          disabled={count > 1 || left === 0}
          onClick={act(moveTableColumn({ from: left, to: left - 1 }))}
        />
        <MenuItem
          label="Move right"
          Icon={ArrowRight}
          disabled={count > 1 || right === map.width}
          onClick={act(moveTableColumn({ from: left, to: left + 1 }))}
        />
        <MenuSeparator />
        {colors}
        <MenuSeparator />
        <MenuItem
          label={count > 1 ? `Delete ${count} columns` : "Delete column"}
          Icon={Trash2}
          danger
          onClick={act(count === map.width ? deleteTable : deleteColumn)}
        />
      </Menu>
    );
  }

  if (menu.type === "row") {
    const count = bottom - top;
    return (
      <Menu label="Row" anchor={menu.anchor} onClose={onClose}>
        <MenuItem label="Insert above" Icon={BetweenHorizontalStart} onClick={act(addRowBefore)} />
        <MenuItem label="Insert below" Icon={BetweenHorizontalEnd} onClick={act(addRowAfter)} />
        <MenuItem
          label="Move up"
          Icon={ArrowUp}
          disabled={count > 1 || top === 0}
          onClick={act(moveTableRow({ from: top, to: top - 1 }))}
        />
        <MenuItem
          label="Move down"
          Icon={ArrowDown}
          disabled={count > 1 || bottom === map.height}
          onClick={act(moveTableRow({ from: top, to: top + 1 }))}
        />
        <MenuSeparator />
        {colors}
        <MenuSeparator />
        <MenuItem
          label={count > 1 ? `Delete ${count} rows` : "Delete row"}
          Icon={Trash2}
          danger
          onClick={act(count === map.height ? deleteTable : deleteRow)}
        />
      </Menu>
    );
  }

  if (menu.type === "cells") {
    return (
      <Menu label="Cell" anchor={menu.anchor} onClose={onClose}>
        {colors}
        <MenuSeparator />
        <MenuItem
          label="Merge cells"
          Icon={TableCellsMerge}
          disabled={!can(mergeCells)}
          onClick={act(mergeCells)}
        />
        <MenuItem
          label="Split cell"
          Icon={TableCellsSplit}
          disabled={!can(splitCell)}
          onClick={act(splitCell)}
        />
        <MenuItem label="Clear contents" Icon={Eraser} onClick={act(deleteCellSelection)} />
      </Menu>
    );
  }

  return (
    <Menu label="Table" anchor={menu.anchor} onClose={onClose}>
      <MenuItem
        label="Header row"
        Icon={PanelTop}
        checked={rowIsHeader(map, table, 0)}
        onClick={act(toggleHeader("row"))}
      />
      <MenuItem
        label="Header column"
        Icon={PanelLeft}
        checked={columnIsHeader(map, table, 0)}
        onClick={act(toggleHeader("column"))}
      />
      <MenuItem
        label="Borders"
        Icon={Grid2x2}
        checked={!table.attrs.borderless}
        onClick={act(toggleBorders)}
      />
      <MenuItem label="Even column widths" Icon={StretchHorizontal} onClick={act(evenColumns)} />
      <MenuSeparator />
      <MenuItem label="Delete table" Icon={Trash2} danger onClick={act(deleteTable)} />
    </Menu>
  );
}
