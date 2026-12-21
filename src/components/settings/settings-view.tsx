import { useEffect, useRef, useState } from "react"
import {
  AppWindowIcon,
  KeyboardIcon,
  PlayIcon,
  PowerIcon,
  RefreshCwIcon,
  RotateCcwIcon,
  SettingsIcon,
  Volume1Icon,
  Volume2Icon,
  VolumeXIcon,
  type LucideIcon,
} from "lucide-react"
import { cn } from "cn"

import { PageHeader } from "@/components/page-header"
import { Button } from "@/components/ui/button"
import { Kbd, KbdGroup } from "@/components/ui/kbd"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Slider } from "@/components/ui/slider"
import { Switch } from "@/components/ui/switch"
import {
  DEFAULT_SHORTCUT,
  PLACEMENT_LABELS,
  PLACEMENTS,
  type Placement,
  shortcutFromEvent,
  shortcutKeys,
  type AppSettings,
} from "@/hooks/use-app-settings"
import type { ChimeSettings } from "@/hooks/use-pomodoro"
import type { UpdaterApi } from "@/hooks/use-updater"
import { CHIME_SOUNDS, isChimeSoundId, playChime } from "@/lib/chime"

export function SettingsView({
  settings,
  chime,
  updater,
}: {
  settings: AppSettings
  chime: ChimeSettings
  updater: UpdaterApi
}) {
  return (
    <div className="flex flex-1 justify-center overflow-y-auto p-6">
      <div className="flex w-full max-w-xl flex-col gap-6">
        <PageHeader icon={SettingsIcon} title="Settings" description="Make omnify yours" />

        <Section title="General">
          <Row
            icon={PowerIcon}
            title="Start on login"
            description={
              import.meta.env.DEV
                ? "Opens in the tray when Windows starts. Shows the installed app's setting; change it there."
                : "Opens in the tray when Windows starts."
            }
          >
            <Switch
              aria-label="Start on login"
              checked={settings.autostart ?? false}
              disabled={settings.autostart === null || import.meta.env.DEV}
              onCheckedChange={(checked) => void settings.setAutostart(checked)}
            />
          </Row>
          <Row
            icon={KeyboardIcon}
            title="Show omnify"
            description="Press anywhere in Windows to bring omnify up, or hide it again."
            footer={<ShortcutStatus settings={settings} />}
          >
            <ShortcutRecorder settings={settings} />
          </Row>
          <Row
            icon={AppWindowIcon}
            title="Window position"
            description="Where omnify appears each time it opens, on the screen with your mouse pointer."
            footer={<PlacementPicker settings={settings} />}
          />
        </Section>

        <Section title="Sound">
          <ChimeRows chime={chime} />
        </Section>

        <Section title="About">
          <Row
            icon={RefreshCwIcon}
            title={`omnify ${updater.version ? `v${updater.version}` : ""}`}
            description={
              updater.available
                ? `Version ${updater.available} is ready to install.`
                : "Updates download from GitHub and install automatically."
            }
          >
            {updater.available ? (
              <Button
                size="sm"
                disabled={updater.status === "downloading"}
                onClick={() => void updater.install()}
              >
                {updater.status === "downloading"
                  ? `Downloading${updater.progress === null ? "…" : ` ${updater.progress}%`}`
                  : "Update now"}
              </Button>
            ) : (
              <Button
                variant="outline"
                size="sm"
                disabled={updater.status === "checking"}
                onClick={() => void updater.checkNow()}
              >
                <RefreshCwIcon
                  data-icon="inline-start"
                  className={cn(updater.status === "checking" && "animate-spin")}
                />
                {updater.status === "checking" ? "Checking…" : "Check for updates"}
              </Button>
            )}
          </Row>
        </Section>
      </div>
    </div>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="px-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
        {title}
      </h2>
      <div className="flex flex-col divide-y overflow-hidden rounded-xl border bg-card shadow-xs">
        {children}
      </div>
    </section>
  )
}

function Row({
  icon: Icon,
  title,
  description,
  footer,
  children,
}: {
  icon: LucideIcon
  title: string
  description?: React.ReactNode
  footer?: React.ReactNode
  children?: React.ReactNode
}) {
  return (
    <div className="flex flex-col gap-2 px-4 py-3.5">
      <div className="flex items-center gap-4">
        <div className="flex size-8 flex-none items-center justify-center rounded-lg bg-muted">
          <Icon className="size-4 text-muted-foreground" />
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-sm font-medium">{title}</span>
          {description && (
            <span className="text-xs text-muted-foreground">{description}</span>
          )}
        </div>
        {children}
      </div>
      {footer && <div className="pl-12">{footer}</div>}
    </div>
  )
}

function ShortcutRecorder({ settings }: { settings: AppSettings }) {
  const [recording, setRecording] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!recording) return
    function onKeyDown(event: KeyboardEvent) {
      event.preventDefault()
      event.stopPropagation()
      if (event.key === "Escape" && !event.ctrlKey && !event.altKey && !event.shiftKey) {
        setRecording(false)
        return
      }
      const next = shortcutFromEvent(event)
      if (!next) return
      setRecording(false)
      void settings.setShortcut(next).then(setError)
    }
    window.addEventListener("keydown", onKeyDown, true)
    return () => window.removeEventListener("keydown", onKeyDown, true)
  }, [recording, settings])

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex items-center gap-1">
        <button
          ref={buttonRef}
          type="button"
          onClick={() => {
            setError(null)
            setRecording((r) => !r)
          }}
          onBlur={() => setRecording(false)}
          aria-label="Change shortcut"
          className={cn(
            "flex h-8 min-w-36 items-center justify-center gap-1 rounded-lg border bg-background px-2.5 text-sm transition-colors outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/50",
            recording && "border-primary ring-2 ring-primary/20",
          )}
        >
          {recording ? (
            <span className="text-xs text-primary">Press keys… (Esc to cancel)</span>
          ) : settings.shortcut ? (
            <KbdGroup>
              {shortcutKeys(settings.shortcut).map((key) => (
                <Kbd key={key}>{key}</Kbd>
              ))}
            </KbdGroup>
          ) : (
            <span className="text-xs text-muted-foreground">Off. Click to set</span>
          )}
        </button>
        {settings.shortcut !== DEFAULT_SHORTCUT && (
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Reset to Ctrl+Shift+Space"
            title="Reset to Ctrl+Shift+Space"
            onClick={() => void settings.setShortcut(DEFAULT_SHORTCUT).then(setError)}
          >
            <RotateCcwIcon />
          </Button>
        )}
        {settings.shortcut && (
          <Button
            variant="ghost"
            size="sm"
            className="text-muted-foreground"
            onClick={() => void settings.setShortcut(null).then(setError)}
          >
            Turn off
          </Button>
        )}
      </div>
      {error && <span className="text-xs text-destructive">{error}</span>}
    </div>
  )
}

/** Where the window sits in each option's little screen, as % of it. */
const PLACEMENT_RECT: Record<Exclude<Placement, "last">, [number, number, number, number]> = {
  center: [22, 22, 56, 56],
  maximized: [0, 0, 100, 100],
  left: [0, 0, 50, 100],
  right: [50, 0, 50, 100],
}

function PlacementPicker({ settings }: { settings: AppSettings }) {
  return (
    <div role="radiogroup" aria-label="Window position" className="grid grid-cols-3 gap-2 pt-1 sm:grid-cols-5">
      {PLACEMENTS.map((p) => {
        const selected = settings.placement === p
        return (
          <button
            key={p}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={settings.placement === null}
            onClick={() => void settings.setPlacement(p)}
            className={cn(
              "flex flex-col items-center gap-1.5 rounded-lg border bg-background p-2 text-xs transition-colors outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/50",
              selected && "border-primary bg-primary/5 text-primary ring-1 ring-primary/30 hover:bg-primary/10",
            )}
          >
            <span
              aria-hidden
              className={cn(
                "relative aspect-16/10 w-full overflow-hidden rounded-sm border bg-muted",
                selected && "border-primary/40",
              )}
            >
              {/* Taskbar */}
              <span className="absolute inset-x-0 bottom-0 h-1 bg-foreground/15" />
              {p === "last" ? (
                <span
                  className={cn(
                    "absolute top-[14%] left-[10%] h-[50%] w-[48%] rounded-[2px] border border-dashed",
                    selected ? "border-primary bg-primary/20" : "border-foreground/40 bg-foreground/10",
                  )}
                />
              ) : (
                <span
                  className={cn(
                    "absolute rounded-[2px]",
                    selected ? "bg-primary/70" : "bg-foreground/30",
                  )}
                  style={{
                    left: `${PLACEMENT_RECT[p][0]}%`,
                    top: `${PLACEMENT_RECT[p][1]}%`,
                    width: `${PLACEMENT_RECT[p][2]}%`,
                    height: `calc(${PLACEMENT_RECT[p][3]}% - ${PLACEMENT_RECT[p][3] === 100 ? "4px" : "0px"})`,
                  }}
                />
              )}
            </span>
            <span className="leading-tight font-medium">{PLACEMENT_LABELS[p]}</span>
          </button>
        )
      })}
    </div>
  )
}

function ShortcutStatus({ settings }: { settings: AppSettings }) {
  if (!settings.shortcutError) return null
  return (
    <p className="text-xs text-destructive">
      Couldn&apos;t register the shortcut: {settings.shortcutError}. Pick another.
    </p>
  )
}

function ChimeRows({ chime }: { chime: ChimeSettings }) {
  const { volume, setVolume, sound, setSound } = chime
  const lastVolume = useRef(volume > 0 ? volume : 60)
  const VolumeIcon = volume === 0 ? VolumeXIcon : volume < 50 ? Volume1Icon : Volume2Icon

  function changeVolume(next: number) {
    if (next > 0) lastVolume.current = next
    setVolume(next)
  }

  return (
    <>
      <Row
        icon={PlayIcon}
        title="Chime"
        description="Plays when a Pomodoro phase changes and when an alarm rings."
      >
        <div className="flex items-center gap-2">
          <NativeSelect
            size="sm"
            aria-label="Chime sound"
            className="w-36"
            value={sound}
            onChange={(event) => {
              const next = event.currentTarget.value
              if (isChimeSoundId(next)) {
                setSound(next)
                playChime(volume, next)
              }
            }}
          >
            {Object.entries(CHIME_SOUNDS).map(([id, { label }]) => (
              <NativeSelectOption key={id} value={id}>
                {label}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          <Button variant="outline" size="sm" onClick={() => playChime(volume, sound)}>
            <PlayIcon data-icon="inline-start" />
            Test
          </Button>
        </div>
      </Row>
      <Row icon={VolumeIcon} title="Volume">
        <div className="flex w-64 items-center gap-3">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={volume === 0 ? "Unmute" : "Mute"}
            onClick={() => changeVolume(volume === 0 ? lastVolume.current : 0)}
          >
            <VolumeIcon />
          </Button>
          <Slider
            aria-label="Volume"
            className="flex-1"
            min={0}
            max={100}
            step={5}
            value={[volume]}
            onValueChange={(value) => changeVolume(Array.isArray(value) ? value[0] : value)}
            onValueCommitted={(value) =>
              playChime(Array.isArray(value) ? value[0] : value, sound)
            }
          />
          <span className="w-10 text-right text-sm text-muted-foreground tabular-nums">
            {volume}%
          </span>
        </div>
      </Row>
    </>
  )
}
