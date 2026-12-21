import { useCallback, useEffect, useRef, useState } from "react"
import { getVersion } from "@tauri-apps/api/app"
import { relaunch } from "@tauri-apps/plugin-process"
import { check, type Update } from "@tauri-apps/plugin-updater"
import { toast } from "sonner"

/** First check shortly after launch, then every 6 hours while the app runs. */
const FIRST_CHECK_MS = 10_000
const CHECK_EVERY_MS = 6 * 60 * 60 * 1000

export type UpdaterStatus = "idle" | "checking" | "available" | "downloading" | "error"

export interface UpdaterApi {
  /** The running app's version, once known. */
  version: string | null
  status: UpdaterStatus
  /** The version on offer, when an update is available. */
  available: string | null
  /** 0–100 while downloading, else null (also null when the size is unknown). */
  progress: number | null
  /** Checks now, reporting "up to date" and errors (the automatic check stays quiet). */
  checkNow: () => Promise<void>
  install: () => Promise<void>
}

export function useUpdater(): UpdaterApi {
  const [version, setVersion] = useState<string | null>(null)
  const [status, setStatus] = useState<UpdaterStatus>("idle")
  const [progress, setProgress] = useState<number | null>(null)
  const [available, setAvailable] = useState<string | null>(null)
  const updateRef = useRef<Update | null>(null)
  const busy = useRef(false)

  const install = useCallback(async () => {
    const update = updateRef.current
    if (!update || busy.current) return
    busy.current = true
    setStatus("downloading")
    setProgress(0)
    const id = toast.loading(`Downloading omnify ${update.version}…`)
    try {
      let total = 0
      let received = 0
      await update.downloadAndInstall((event) => {
        if (event.event === "Started") total = event.data.contentLength ?? 0
        if (event.event === "Progress") {
          received += event.data.chunkLength
          if (total > 0) setProgress(Math.min(100, Math.round((received / total) * 100)))
        }
      })
      // On Windows the installer closes the app itself; elsewhere restart into it.
      toast.success("Update installed. Restarting…", { id })
      await relaunch()
    } catch (error) {
      setStatus("error")
      setProgress(null)
      toast.error("Update failed", { id, description: String(error) })
    } finally {
      busy.current = false
    }
  }, [])

  const run = useCallback(
    async (manual: boolean) => {
      if (busy.current) return
      busy.current = true
      setStatus("checking")
      try {
        const update = await check()
        updateRef.current = update
        if (update) {
          setAvailable(update.version)
          setStatus("available")
          toast(`omnify ${update.version} is available`, {
            id: "update-available",
            description: update.body?.trim() || "Install it now, or later from the sidebar.",
            duration: Infinity,
            action: { label: "Update", onClick: () => void install() },
          })
        } else {
          setAvailable(null)
          setStatus("idle")
          if (manual) toast.success("You're on the latest version")
        }
      } catch (error) {
        setStatus(manual ? "error" : "idle")
        if (manual) toast.error("Couldn't check for updates", { description: String(error) })
      } finally {
        busy.current = false
      }
    },
    [install],
  )

  useEffect(() => {
    getVersion().then(setVersion, () => {})
    // Dev builds have no release to update to.
    if (import.meta.env.DEV) return
    const first = window.setTimeout(() => void run(false), FIRST_CHECK_MS)
    const every = window.setInterval(() => void run(false), CHECK_EVERY_MS)
    return () => {
      window.clearTimeout(first)
      window.clearInterval(every)
    }
  }, [run])

  return {
    version,
    status,
    available,
    progress,
    checkNow: () => run(true),
    install,
  }
}
