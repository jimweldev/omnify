import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { loadSearchItems, search, type SearchItem } from "../lib/search";
import type { TrashRef } from "../lib/trash";
import Dialog from "./Dialog";
import { ITEM_ICON, ITEM_LABEL } from "./itemKind";

interface Props {
  onOpen: (item: TrashRef) => void;
  onClose: () => void;
}

/** Searches notes, todos, daily tasks and family at once. */
export default function SearchDialog({ onOpen, onClose }: Props) {
  const [items, setItems] = useState<SearchItem[] | null>(null);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const list = useRef<HTMLUListElement>(null);
  const listId = useId();

  useEffect(() => {
    loadSearchItems().then(setItems, (reason) => setError(`Couldn't search: ${reason}`));
  }, []);

  const results = items ? search(items, query) : [];

  function select(index: number) {
    setActive(index);
    list.current?.children[index]?.scrollIntoView({ block: "nearest" });
  }

  function handleKeyDown(event: KeyboardEvent) {
    if (event.nativeEvent.isComposing || !results.length) return;
    if (event.key === "ArrowDown") select((active + 1) % results.length);
    else if (event.key === "ArrowUp") select((active + results.length - 1) % results.length);
    else if (event.key === "Enter") onOpen(results[active]);
    else return;
    event.preventDefault();
  }

  return (
    <Dialog title="Search" atTop onClose={onClose}>
      <div className="px-6 pb-6">
        <input
          type="search"
          role="combobox"
          aria-label="Search notes, todos, daily tasks and family"
          aria-expanded={results.length > 0}
          aria-controls={listId}
          aria-activedescendant={results.length ? `${listId}-${active}` : undefined}
          placeholder="Notes, todos, daily tasks and family"
          data-autofocus
          autoComplete="off"
          spellCheck={false}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setActive(0);
          }}
          onKeyDown={handleKeyDown}
          className="w-full rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm select-text placeholder:text-muted"
        />
        {error && (
          <p role="alert" className="mt-3 text-sm text-work-text select-text">
            {error}
          </p>
        )}
        {items && query.trim() && !results.length && (
          <p role="status" className="mt-4 text-sm text-muted">
            Nothing matches "{query}".
          </p>
        )}
        <ul
          ref={list}
          id={listId}
          role="listbox"
          aria-label="Results"
          className="-mx-2 mt-3 max-h-[min(20rem,50vh)] overflow-y-auto empty:hidden"
        >
          {results.map((result, index) => {
            const Icon = ITEM_ICON[result.kind];
            return (
              <li
                key={result.id}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={index === active}
                onPointerMove={() => setActive(index)}
                onClick={() => onOpen(result)}
                className={`flex items-center gap-3 rounded-lg px-3 py-2 ${
                  index === active ? "bg-hover" : ""
                }`}
              >
                <Icon size={17} className="shrink-0 text-muted" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{result.title}</p>
                  <p className="truncate text-xs text-muted">{result.detail}</p>
                </div>
                <span className="shrink-0 text-xs text-muted">{ITEM_LABEL[result.kind]}</span>
              </li>
            );
          })}
        </ul>
      </div>
    </Dialog>
  );
}
