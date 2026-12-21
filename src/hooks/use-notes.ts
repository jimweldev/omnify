import { useCallback, useEffect, useRef, useState } from "react"

import {
  createNote,
  deleteNote,
  htmlToText,
  listNotes,
  setNotePinned,
  sortNotes,
  type NotePatch,
  type NoteSummary,
  type SectionFilter,
} from "@/lib/notes"
import {
  countUnsectioned,
  createSection,
  deleteSection,
  listSections,
  renameSection,
  reorderSections,
  type Section,
} from "@/lib/sections"

const PREVIEW_LENGTH = 160
const FILTER_KEY = "notes:section-filter"

function loadFilter(): SectionFilter {
  const saved = localStorage.getItem(FILTER_KEY)
  if (saved === "none") return "none"
  const id = Number(saved)
  return saved && Number.isInteger(id) ? id : "all"
}

export function matches(filter: SectionFilter, sectionId: number | null) {
  return filter === "all" || (filter === "none" ? sectionId === null : sectionId === filter)
}

/**
 * The notes list and sections: search, filter by section, select, create,
 * delete, and keeping the list in step with saves.
 */
export function useNotes() {
  const [notes, setNotes] = useState<NoteSummary[]>([])
  const [sections, setSections] = useState<Section[]>([])
  const [unsectionedCount, setUnsectionedCount] = useState(0)
  const [search, setSearch] = useState("")
  const [filter, setFilterState] = useState<SectionFilter>(loadFilter)
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [listVersion, setListVersion] = useState(0)
  const lastFilter = useRef(filter)

  const fail = useCallback((e: unknown) => setError(String(e)), [])

  const reloadSections = useCallback(async () => {
    try {
      const [rows, unsectioned] = await Promise.all([
        listSections(),
        countUnsectioned(),
      ])
      setSections(rows)
      setUnsectionedCount(unsectioned)
      // The saved filter may point at a section that was deleted.
      setFilterState((current) =>
        typeof current === "number" && !rows.some((s) => s.id === current)
          ? "all"
          : current,
      )
    } catch (e) {
      fail(e)
    }
  }, [fail])

  useEffect(() => {
    void reloadSections()
  }, [reloadSections])

  useEffect(() => {
    localStorage.setItem(FILTER_KEY, String(filter))
  }, [filter])

  // The list for the current search and section.
  useEffect(() => {
    let cancelled = false
    const filterChanged = lastFilter.current !== filter
    lastFilter.current = filter
    listNotes(search, filter)
      .then((rows) => {
        if (cancelled) return
        setNotes(rows)
        setError(null)
        // First load or a new section: open its newest note, unless the
        // open note is in it. Searching keeps the open note.
        setSelectedId((current) =>
          current !== null && (!filterChanged || rows.some((n) => n.id === current))
            ? current
            : (rows[0]?.id ?? null),
        )
      })
      .catch((e) => !cancelled && fail(e))
      .finally(() => !cancelled && setLoading(false))
    return () => {
      cancelled = true
    }
  }, [search, filter, listVersion, fail])

  const setFilter = useCallback((next: SectionFilter) => {
    setSearch("")
    setFilterState(next)
  }, [])

  const create = useCallback(async () => {
    try {
      // A new note goes in the section being viewed.
      const sectionId = typeof filter === "number" ? filter : null
      const id = await createNote(sectionId)
      const now = Date.now()
      setSearch("")
      setNotes((list) =>
        sortNotes([
          { id, title: "", preview: "", sectionId, pinned: false, createdAt: now, updatedAt: now },
          ...list.filter((n) => n.id !== id),
        ]),
      )
      setSelectedId(id)
      void reloadSections()
    } catch (e) {
      fail(e)
    }
  }, [filter, reloadSections, fail])

  const remove = useCallback(
    async (id: number) => {
      try {
        await deleteNote(id)
        // Open the note that took its place in the list (or the one above).
        const index = notes.findIndex((n) => n.id === id)
        const rest = notes.filter((n) => n.id !== id)
        setNotes(rest)
        if (selectedId === id) {
          setSelectedId(rest[Math.min(index, rest.length - 1)]?.id ?? null)
        }
        void reloadSections()
      } catch (e) {
        fail(e)
      }
    },
    [notes, selectedId, reloadSections, fail],
  )

  /** Call after a note is saved so the list shows the change and moves it to the top. */
  const onSaved = useCallback(
    (id: number, patch: NotePatch, updatedAt: number) => {
      setNotes((list) => {
        const note = list.find((n) => n.id === id)
        if (!note) return list
        const updated: NoteSummary = {
          ...note,
          updatedAt,
          ...(patch.title !== undefined && { title: patch.title }),
          ...(patch.content !== undefined && {
            preview: htmlToText(patch.content).slice(0, PREVIEW_LENGTH),
          }),
          ...(patch.sectionId !== undefined && { sectionId: patch.sectionId }),
        }
        const rest = list.filter((n) => n.id !== id)
        // Moved out of the section being viewed: drop it from the list
        // (it stays open in the editor).
        return matches(filter, updated.sectionId)
          ? sortNotes([updated, ...rest])
          : rest
      })
      if (patch.sectionId !== undefined) void reloadSections()
    },
    [filter, reloadSections],
  )

  /** Creates a section and, unless `open` is false, switches to it. */
  const addSection = useCallback(
    async (name: string, { open = true } = {}) => {
      try {
        const id = await createSection(name)
        await reloadSections()
        if (open) setFilter(id)
      } catch (e) {
        fail(e)
      }
    },
    [reloadSections, setFilter, fail],
  )

  const editSection = useCallback(
    async (id: number, name: string) => {
      try {
        await renameSection(id, name)
        await reloadSections()
      } catch (e) {
        fail(e)
      }
    },
    [reloadSections, fail],
  )

  /** Saves a new section order (ids first to last). Shown at once, saved after. */
  const moveSections = useCallback(
    async (ids: number[]) => {
      setSections((list) =>
        ids.map((id) => list.find((s) => s.id === id)).filter((s) => s !== undefined),
      )
      try {
        await reorderSections(ids)
      } catch (e) {
        fail(e)
        void reloadSections()
      }
    },
    [reloadSections, fail],
  )

  /** Pins or unpins a note. Takes effect at once; not tied to the Save button. */
  const pinNote = useCallback(
    async (id: number, pinned: boolean) => {
      setNotes((list) =>
        sortNotes(list.map((n) => (n.id === id ? { ...n, pinned } : n))),
      )
      try {
        await setNotePinned(id, pinned)
      } catch (e) {
        fail(e)
        setListVersion((v) => v + 1)
      }
    },
    [fail],
  )

  const removeSection = useCallback(
    async (id: number) => {
      try {
        await deleteSection(id)
        if (filter === id) setFilter("all")
        await reloadSections()
        setListVersion((v) => v + 1)
      } catch (e) {
        fail(e)
      }
    },
    [filter, reloadSections, setFilter, fail],
  )

  return {
    notes,
    sections,
    unsectionedCount,
    totalCount:
      unsectionedCount + sections.reduce((sum, s) => sum + s.noteCount, 0),
    search,
    setSearch,
    filter,
    setFilter,
    selectedId,
    select: setSelectedId,
    create,
    remove,
    onSaved,
    addSection,
    editSection,
    moveSections,
    removeSection,
    pinNote,
    loading,
    error,
  }
}
