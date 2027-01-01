import type { Node } from "@tiptap/pm/model";
import { Table, TableCell, TableHeader, TableRow, TableView } from "@tiptap/extension-table";

/** The names are saved in notes. The colors themselves are in index.css. */
export const CELL_COLORS = ["gray", "yellow", "green", "blue", "purple", "pink"] as const;

const color = {
  default: null,
  parseHTML: (element: HTMLElement) => element.getAttribute("data-cell-color"),
  renderHTML: ({ color }: Record<string, unknown>) => (color ? { "data-cell-color": color } : {}),
};

class NoteTableView extends TableView {
  update(node: Node) {
    // TableView leaves the old width on a column that no longer has one.
    this.colgroup.replaceChildren();
    return super.update(node);
  }
}

export const TABLE_EXTENSIONS = [
  Table.extend({
    addAttributes() {
      return {
        ...this.parent?.(),
        borderless: {
          default: false,
          parseHTML: (element) => element.hasAttribute("data-borderless"),
          renderHTML: ({ borderless }) => (borderless ? { "data-borderless": "" } : {}),
        },
      };
    },
  }).configure({ resizable: true, cellMinWidth: 80, View: NoteTableView }),
  TableRow,
  TableCell.extend({
    addAttributes() {
      return { ...this.parent?.(), color };
    },
  }),
  TableHeader.extend({
    addAttributes() {
      return { ...this.parent?.(), color };
    },
  }),
];
