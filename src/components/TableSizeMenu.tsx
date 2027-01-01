import { useState } from "react";
import Menu from "./Menu";

const ROWS = 6;
const COLUMNS = 8;

interface Props {
  anchor: DOMRect;
  onPick: (rows: number, columns: number) => void;
  onClose: () => void;
}

/** A grid to choose the size of a new table. */
export default function TableSizeMenu({ anchor, onPick, onClose }: Props) {
  const [size, setSize] = useState({ rows: 1, columns: 1 });

  return (
    <Menu label="Table size" anchor={anchor} columns={COLUMNS} onClose={onClose}>
      <div className="grid w-max grid-cols-8 p-1">
        {Array.from({ length: ROWS * COLUMNS }, (_, index) => {
          const rows = Math.floor(index / COLUMNS) + 1;
          const columns = (index % COLUMNS) + 1;
          const show = () => setSize({ rows, columns });
          return (
            <button
              key={index}
              type="button"
              role="menuitem"
              aria-label={`${rows} rows, ${columns} columns`}
              onPointerEnter={show}
              onFocus={show}
              onClick={() => onPick(rows, columns)}
              className="p-0.5 outline-none"
            >
              <span
                className={`block size-4.5 rounded-sm border ${
                  rows <= size.rows && columns <= size.columns
                    ? "border-ink bg-ink"
                    : "border-line-strong"
                }`}
              />
            </button>
          );
        })}
      </div>
      <p className="pb-1 text-center text-xs text-muted" aria-hidden="true">
        {size.columns} × {size.rows}
      </p>
    </Menu>
  );
}
