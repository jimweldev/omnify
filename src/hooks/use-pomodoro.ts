import { useEffect, useRef, useState } from "react"
import { listen } from "@tauri-apps/api/event"

import {
  DEFAULT_CHIME_SOUND,
  isChimeSoundId,
  playChime,
  type ChimeSoundId,
} from "@/lib/chime"
import {
  getPomodoroState,
  PHASE_CHANGED_EVENT,
  type PomodoroState,
} from "@/lib/pomodoro"

const VOLUME_KEY = "pomodoro:chime-volume"
const DEFAULT_VOLUME = 60
const SOUND_KEY = "pomodoro:chime-sound"

function loadSound(): ChimeSoundId {
  const saved = localStorage.getItem(SOUND_KEY)
  return isChimeSoundId(saved) ? saved : DEFAULT_CHIME_SOUND
}

function loadVolume(): number {
  const saved = Number(localStorage.getItem(VOLUME_KEY))
  return localStorage.getItem(VOLUME_KEY) !== null && Number.isFinite(saved)
    ? saved
    : DEFAULT_VOLUME
}

export interface ChimeSettings {
  volume: number
  setVolume: (volume: number) => void
  sound: ChimeSoundId
  setSound: (sound: ChimeSoundId) => void
}

/**
 * Chime settings, plus the chime itself on each phase change.
 * Use once, at the app root, so it chimes whichever screen is open.
 * The phase-change event comes from Rust so it is on time even when the
 * window is hidden in the tray (where webview timers get throttled).
 */
export function usePomodoroChime(): ChimeSettings {
  const [volume, setVolume] = useState(loadVolume)
  const volumeRef = useRef(volume)
  const [sound, setSound] = useState<ChimeSoundId>(loadSound)
  const soundRef = useRef(sound)

  useEffect(() => {
    soundRef.current = sound
    localStorage.setItem(SOUND_KEY, sound)
  }, [sound])

  useEffect(() => {
    volumeRef.current = volume
    localStorage.setItem(VOLUME_KEY, String(volume))
  }, [volume])

  useEffect(() => {
    const unlisten = listen(PHASE_CHANGED_EVENT, () => {
      playChime(volumeRef.current, soundRef.current)
    })
    return () => {
      void unlisten.then((fn) => fn())
    }
  }, [])

  return { volume, setVolume, sound, setSound }
}

/** The live phase and countdown, for display. Ticks four times a second. */
export function usePomodoroClock(): PomodoroState {
  const [state, setState] = useState<PomodoroState>(() => getPomodoroState())

  useEffect(() => {
    const id = window.setInterval(() => setState(getPomodoroState()), 250)
    return () => window.clearInterval(id)
  }, [])

  return state
}
