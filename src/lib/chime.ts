/**
 * Two-beat "tuuu-tun" chimes, synthesized (no audio assets needed): the same
 * note struck twice, a long ringing first beat then a short second beat.
 *
 * Each beat is a sum of partials (overtones). Real bells, glass and mallet
 * instruments sound the way they do because of which overtones ring and how
 * fast each one fades, so each sound below is a list of those.
 */

/** [frequency ratio to the note, loudness, seconds to fade out] */
type Partial = readonly [ratio: number, amp: number, decay: number]

interface ChimeSound {
  label: string
  /** The note, in Hz. It is struck twice. */
  note: number
  /** Seconds between the first and second beat. */
  gap: number
  partials: readonly Partial[]
}

export const CHIME_SOUNDS = {
  glass: {
    label: "Glass",
    note: 1318.51, // E6
    gap: 0.45,
    partials: [
      [1, 1, 1.8],
      [2.76, 0.35, 0.7],
      [5.4, 0.12, 0.3],
    ],
  },
  bell: {
    label: "Bell",
    note: 659.25, // E5
    gap: 0.45,
    partials: [
      [0.5, 0.35, 2.6], // hum tone
      [1, 1, 2.2],
      [1.19, 0.4, 1.4], // minor-third overtone gives the "bell" colour
      [1.5, 0.25, 1.0],
      [2, 0.3, 0.8],
      [3, 0.12, 0.4],
    ],
  },
  marimba: {
    label: "Marimba",
    note: 1046.5, // C6
    gap: 0.45,
    partials: [
      [1, 1, 0.55],
      [4, 0.25, 0.12],
      [9.2, 0.06, 0.05],
    ],
  },
  soft: {
    label: "Soft",
    note: 880, // A5
    gap: 0.45,
    partials: [[1, 1, 1.2]],
  },
} as const satisfies Record<string, ChimeSound>

export type ChimeSoundId = keyof typeof CHIME_SOUNDS

export const DEFAULT_CHIME_SOUND: ChimeSoundId = "glass"

export function isChimeSoundId(value: unknown): value is ChimeSoundId {
  return typeof value === "string" && value in CHIME_SOUNDS
}

let ctx: AudioContext | null = null

function getContext(): AudioContext {
  ctx ??= new AudioContext()
  if (ctx.state === "suspended") void ctx.resume()
  return ctx
}

/** Call from a user gesture so later chimes can play without one. */
export function unlockAudio() {
  getContext()
}

/** The "tuuu": full strength, rings out long. */
const FIRST = { level: 1, length: 1 }
/** The "tun": a little softer and cut short. */
const SECOND = { level: 0.8, length: 0.3 }

/** Play a two-beat chime at `volume` (0–100). Volume 0 plays nothing. */
export function playChime(
  volume: number,
  soundId: ChimeSoundId = DEFAULT_CHIME_SOUND,
) {
  if (volume <= 0) return
  const sound: ChimeSound = CHIME_SOUNDS[soundId]
  const audio = getContext()
  const start = audio.currentTime + 0.02
  // Squared so the slider feels even to the ear.
  const peak = Math.pow(Math.min(volume, 100) / 100, 2) * 0.5

  beat(audio, sound, start, peak, FIRST)
  beat(audio, sound, start + sound.gap, peak, SECOND)
}

function beat(
  audio: AudioContext,
  sound: ChimeSound,
  at: number,
  peak: number,
  accent: { level: number; length: number },
) {
  const totalAmp = sound.partials.reduce((sum, [, amp]) => sum + amp, 0)
  const out = audio.createGain()
  out.gain.value = (peak * accent.level) / Math.max(totalAmp, 1)
  out.connect(audio.destination)

  for (const [ratio, amp, fullDecay] of sound.partials) {
    const frequency = sound.note * ratio
    const decay = Math.max(fullDecay * accent.length, 0.06)
    if (frequency > audio.sampleRate / 2) continue

    const gain = audio.createGain()
    gain.gain.setValueAtTime(0.0001, at)
    gain.gain.exponentialRampToValueAtTime(amp, at + 0.004)
    gain.gain.exponentialRampToValueAtTime(0.0001, at + decay)
    gain.connect(out)

    const osc = audio.createOscillator()
    osc.type = "sine"
    osc.frequency.value = frequency
    osc.connect(gain)
    osc.start(at)
    osc.stop(at + decay + 0.05)
  }
}
