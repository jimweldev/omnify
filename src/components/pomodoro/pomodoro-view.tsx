import { useRef } from "react"
import {
  BellIcon,
  CoffeeIcon,
  PlayIcon,
  TimerIcon,
  Volume1Icon,
  Volume2Icon,
  VolumeXIcon,
} from "lucide-react"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import { PageHeader } from "@/components/page-header"
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select"
import { Slider } from "@/components/ui/slider"
import { usePomodoroClock, type ChimeSettings } from "@/hooks/use-pomodoro"
import { CHIME_SOUNDS, isChimeSoundId, playChime } from "@/lib/chime"
import { formatCountdown, SEGMENTS } from "@/lib/pomodoro"

const timeFormat = new Intl.DateTimeFormat(undefined, {
  hour: "numeric",
  minute: "2-digit",
})

export function PomodoroView({
  volume,
  setVolume,
  sound,
  setSound,
}: ChimeSettings) {
  const state = usePomodoroClock()
  const lastVolume = useRef(volume > 0 ? volume : 60)
  const VolumeIcon =
    volume === 0 ? VolumeXIcon : volume < 50 ? Volume1Icon : Volume2Icon

  function changeVolume(next: number) {
    if (next > 0) lastVolume.current = next
    setVolume(next)
  }
  const isFocus = state.phase === "focus"
  const next = isFocus ? "break" : "focus"

  return (
    <div className="flex flex-1 justify-center overflow-y-auto p-6">
      <div className="flex w-full max-w-lg flex-col gap-6">
        <PageHeader
          icon={TimerIcon}
          title="Pomodoro"
          description="Fixed schedule, aligned to the clock"
        />

        <section className="flex flex-col items-center gap-6 rounded-2xl border bg-card px-6 pt-8 pb-6 shadow-xs">
          <TimerRing progress={state.progress} isFocus={isFocus}>
            <span
              className={cn(
                "flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold",
                isFocus ? "bg-focus/12 text-focus" : "bg-success/12 text-success",
              )}
            >
              {isFocus ? <TimerIcon className="size-3.5" /> : <CoffeeIcon className="size-3.5" />}
              {isFocus ? "Focus" : "Break"}
            </span>
            <span className="text-6xl font-semibold tracking-tight tabular-nums">
              {formatCountdown(state.secondsLeft)}
            </span>
            <span className="text-sm text-muted-foreground">
              {next === "break" ? "Break" : "Focus"} at {timeFormat.format(state.endsAt)}
            </span>
          </TimerRing>

          <HourTimeline hourProgress={state.hourProgress} />
        </section>

        <section className="flex flex-col gap-4 rounded-2xl border bg-card p-4 shadow-xs">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <BellIcon className="size-4 text-muted-foreground" />
            Chime
          </h2>
          <div className="flex items-center gap-3">
            <span className="w-14 text-sm text-muted-foreground">Sound</span>
            <NativeSelect
              size="sm"
              aria-label="Chime sound"
              className="flex-1"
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
          <div className="flex items-center gap-3">
            <span className="w-14 text-sm text-muted-foreground">Volume</span>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={volume === 0 ? "Unmute chime" : "Mute chime"}
              onClick={() => changeVolume(volume === 0 ? lastVolume.current : 0)}
            >
              <VolumeIcon />
            </Button>
            <Slider
              aria-label="Chime volume"
              className="flex-1"
              min={0}
              max={100}
              step={5}
              value={[volume]}
              onValueChange={(value) =>
                changeVolume(Array.isArray(value) ? value[0] : value)
              }
              onValueCommitted={(value) =>
                playChime(Array.isArray(value) ? value[0] : value, sound)
              }
            />
            <span className="w-10 text-right text-sm text-muted-foreground tabular-nums">
              {volume}%
            </span>
          </div>
        </section>
      </div>
    </div>
  )
}

const RING_SIZE = 260
const RING_STROKE = 10
const RING_RADIUS = (RING_SIZE - RING_STROKE) / 2
const RING_LENGTH = 2 * Math.PI * RING_RADIUS

/** A circular progress ring with content in the middle. */
function TimerRing({
  progress,
  isFocus,
  children,
}: {
  progress: number
  isFocus: boolean
  children: React.ReactNode
}) {
  return (
    <div className="relative" style={{ width: RING_SIZE, height: RING_SIZE }}>
      <svg
        aria-hidden
        width={RING_SIZE}
        height={RING_SIZE}
        className={cn("-rotate-90", isFocus ? "text-focus" : "text-success")}
      >
        <circle
          cx={RING_SIZE / 2}
          cy={RING_SIZE / 2}
          r={RING_RADIUS}
          fill="none"
          strokeWidth={RING_STROKE}
          className="stroke-muted"
        />
        <circle
          cx={RING_SIZE / 2}
          cy={RING_SIZE / 2}
          r={RING_RADIUS}
          fill="none"
          stroke="currentColor"
          strokeWidth={RING_STROKE}
          strokeLinecap="round"
          strokeDasharray={RING_LENGTH}
          strokeDashoffset={RING_LENGTH * (1 - progress / 100)}
          className="transition-[stroke-dashoffset] duration-1000 ease-linear"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-2">
        {children}
      </div>
    </div>
  )
}

/** The whole hour as four segments, with a marker at the current time. */
function HourTimeline({ hourProgress }: { hourProgress: number }) {
  return (
    <div className="flex w-full flex-col gap-1.5">
      <div className="relative flex h-3 w-full gap-0.5">
        {SEGMENTS.map((segment) => (
          <div
            key={segment.start}
            style={{ flexGrow: segment.end - segment.start }}
            className={cn(
              "basis-0 rounded-sm",
              segment.phase === "focus" ? "bg-focus/25" : "bg-success/35",
            )}
          />
        ))}
        <div
          className="absolute -top-1 -bottom-1 w-0.5 -translate-x-1/2 rounded-full bg-foreground"
          style={{ left: `${hourProgress}%` }}
        />
      </div>
      <div className="relative h-4 text-xs text-muted-foreground tabular-nums">
        {[0, 25, 30, 55].map((minute) => (
          <span
            key={minute}
            className="absolute -translate-x-1/2 first:translate-x-0"
            style={{ left: `${(minute / 60) * 100}%` }}
          >
            :{String(minute).padStart(2, "0")}
          </span>
        ))}
        <span className="absolute right-0">:00</span>
      </div>
    </div>
  )
}
