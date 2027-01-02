export type ChessSound =
  | "move"
  | "capture"
  | "castle"
  | "check"
  | "promote"
  | "start"
  | "end"
  | "low";

/** What a move sounds like, from its notation. */
export function soundOf(san: string): ChessSound {
  if (/[+#]$/.test(san)) return "check";
  if (san.includes("=")) return "promote";
  if (san.startsWith("O-O")) return "castle";
  return san.includes("x") ? "capture" : "move";
}

/** A tone that fades away: its pitch in Hz, how loud it starts, and seconds until it is faint. */
type Ring = [pitch: number, volume: number, fade: number];

interface Hit {
  /** Seconds after the start. */
  at: number;
  rings: Ring[];
  /** Seconds until it is at its loudest. */
  rise?: number;
  /** How loud the click of the contact is. */
  click: number;
}

/** Like a small marimba. */
const note = (pitch: number, volume = 0.34): Ring[] => [
  [pitch, volume, 0.42],
  [pitch * 3.93, volume * 0.22, 0.09],
];

// The taps of the moves and of the end are fitted to sound like the ones of WintrChess.
// The tones of wood aren't multiples of each other, which is what makes it sound like wood.
// A volume below zero starts downwards, or the tones together would add a low thump.
const SOUNDS: Record<ChessSound, Hit[]> = {
  move: [
    {
      at: 0,
      rise: 0.0024,
      click: 0,
      rings: [
        [200, 0.032, 0.054],
        [445, -0.173, 0.021],
        [635, 0.079, 0.032],
        [695, 0.107, 0.035],
        [920, -0.181, 0.028],
        [1125, 0.107, 0.025],
        [1360, -0.062, 0.034],
        [1570, 0.095, 0.02],
      ],
    },
    {
      at: 0.0052,
      rise: 0.0003,
      click: 0,
      rings: [
        [460, 0.041, 0.046],
        [700, 0.011, 0.08],
        [960, 0.024, 0.06],
        [960, -0.023, 0.08],
        [1290, 0.116, 0.009],
      ],
    },
  ],
  // The pieces touch, and then the new one lands.
  capture: [
    {
      at: 0,
      rise: 0.0001,
      click: 0.12,
      rings: [
        [410, 0.015, 0.08],
        [1100, -0.011, 0.08],
        [1915, 0.015, 0.08],
      ],
    },
    {
      at: 0.0065,
      rise: 0.0001,
      click: 0.18,
      rings: [
        [165, -0.048, 0.053],
        [470, 0.047, 0.054],
        [600, 0.1, 0.031],
        [725, -0.019, 0.061],
        [910, -0.1, 0.033],
        [1180, 0.173, 0.024],
        [1340, 0.06, 0.039],
        [1465, 0.096, 0.031],
        [2295, -0.049, 0.039],
      ],
    },
    {
      at: 0.019,
      rise: 0.0002,
      click: 0,
      rings: [
        [335, 0.01, 0.08],
        [795, -0.014, 0.08],
        [1285, 0.013, 0.08],
        [1305, 0.023, 0.08],
        [1440, 0.079, 0.026],
      ],
    },
  ],
  // The king slides, and then the rook lands.
  castle: [
    {
      at: 0,
      rise: 0.0018,
      click: 0.16,
      rings: [
        [680, -0.011, 0.049],
        [1495, 0.008, 0.079],
        [2085, 0.015, 0.073],
      ],
    },
    {
      at: 0.0132,
      rise: 0.0007,
      click: 0.03,
      rings: [
        [250, 0.003, 0.08],
        [755, 0.015, 0.068],
      ],
    },
    {
      at: 0.0339,
      rise: 0.0009,
      click: 0.04,
      rings: [
        [230, -0.037, 0.041],
        [400, -0.016, 0.051],
        [605, -0.03, 0.035],
        [1055, 0.013, 0.031],
      ],
    },
    {
      at: 0.0492,
      rise: 0.0002,
      click: 0.01,
      rings: [
        [205, 0.027, 0.038],
        [320, -0.01, 0.054],
      ],
    },
    {
      at: 0.0903,
      rise: 0.0033,
      click: 0,
      rings: [
        [150, -0.029, 0.052],
        [460, 0.086, 0.053],
        [770, 0.149, 0.027],
        [925, -0.196, 0.026],
        [980, -0.068, 0.039],
        [1340, 0.031, 0.048],
        [1550, -0.125, 0.02],
        [1880, -0.069, 0.022],
      ],
    },
    {
      at: 0.0964,
      rise: 0.0002,
      click: 0.01,
      rings: [
        [170, -0.02, 0.065],
        [470, 0.05, 0.05],
        [1025, 0.052, 0.028],
        [1140, 0.008, 0.08],
      ],
    },
  ],
  check: [
    {
      at: 0,
      rise: 0.004,
      click: 0.45,
      rings: [
        [1010, 0.007, 0.08],
        [1095, -0.031, 0.034],
        [1130, 0.009, 0.08],
        [1445, 0.052, 0.03],
        [1505, -0.017, 0.066],
        [2230, 0.1, 0.02],
        [2960, 0.008, 0.055],
        [4295, -0.005, 0.08],
      ],
    },
    {
      at: 0.006,
      rise: 0.0001,
      click: 0.15,
      rings: [
        [645, -0.187, 0.016],
        [895, 0.018, 0.039],
        [965, 0.109, 0.026],
        [1035, 0.112, 0.032],
        [1325, 0.257, 0.012],
        [2255, -0.003, 0.08],
      ],
    },
    {
      at: 0.0161,
      rise: 0.0005,
      click: 0.02,
      rings: [
        [410, -0.023, 0.032],
        [660, 0.004, 0.08],
        [955, -0.01, 0.08],
        [1210, -0.023, 0.027],
      ],
    },
  ],
  // The pawn is taken away, and then the new piece lands.
  promote: [
    {
      at: 0,
      rise: 0.0004,
      click: 0.01,
      rings: [
        [240, 0.01, 0.08],
        [1445, -0.015, 0.08],
        [2280, 0.018, 0.08],
        [3160, -0.014, 0.08],
      ],
    },
    {
      at: 0.0551,
      rise: 0.004,
      click: 0.01,
      rings: [
        [260, -0.017, 0.08],
        [460, -0.041, 0.074],
        [920, -0.099, 0.035],
        [1070, 0.088, 0.038],
      ],
    },
    {
      at: 0.0644,
      rise: 0.0004,
      click: 0,
      rings: [
        [215, -0.068, 0.034],
        [525, 0.135, 0.021],
        [555, 0.038, 0.036],
        [735, 0.158, 0.017],
        [995, 0.1, 0.032],
        [1170, 0.084, 0.025],
        [1340, -0.01, 0.08],
        [1755, -0.081, 0.013],
      ],
    },
    {
      at: 0.0695,
      rise: 0.0002,
      click: 0.01,
      rings: [
        [510, -0.047, 0.028],
        [855, 0.009, 0.055],
        [960, 0.004, 0.08],
        [1455, 0.04, 0.018],
      ],
    },
  ],
  start: [
    { at: 0, rings: note(523), click: 0.05 },
    { at: 0.13, rings: note(784), click: 0.05 },
  ],
  // Two round knocks, the second one lower.
  end: [
    {
      at: 0,
      rise: 0.0017,
      click: 0.06,
      rings: [
        [630, -0.9, 0.012],
        [1400, -0.17, 0.007],
      ],
    },
    {
      at: 0.1264,
      rise: 0.0015,
      click: 0.04,
      rings: [
        [385, -0.732, 0.018],
        [1255, -0.191, 0.004],
      ],
    },
  ],
  low: [0, 0.16, 0.32].map((at) => ({ at, rings: note(1175, 0.24), click: 0.1 })),
};

const CLICK_SECONDS = 0.006;
/** Keeps the loudest moment below what speakers can play. */
const LOUDEST = 0.8;

/** The sound as samples from -1 to 1. */
export function renderSound(sound: ChessSound, rate: number) {
  const hits = SOUNDS[sound];
  const length = Math.max(
    ...hits.map(({ at, rings }) => at + 1.5 * Math.max(...rings.map(([, , fade]) => fade))),
  );
  const samples = new Float32Array(Math.ceil(length * rate));
  for (const { at, rings, click, rise = 0 } of hits) {
    const first = Math.round(at * rate);
    let soft = 0;
    for (let index = first; index < samples.length; index += 1) {
      const time = (index - first) / rate;
      let value = 0;
      for (const [pitch, volume, fade] of rings) {
        value += volume * Math.sin(2 * Math.PI * pitch * time) * Math.exp((-5 * time) / fade);
      }
      if (time < CLICK_SECONDS) {
        // Noise without its highest tones, so it is a knock and not a hiss.
        soft += (Math.random() * 2 - 1 - soft) * 0.45;
        value += click * soft * (1 - time / CLICK_SECONDS) ** 2;
      }
      samples[index] += time < rise ? (value * time) / rise : value;
    }
  }
  const peak = samples.reduce((loudest, value) => Math.max(loudest, Math.abs(value)), 0);
  const scale = Math.min(1, LOUDEST / peak);
  // Ends in silence, or it would tick.
  const fadeOut = Math.round(rate * 0.01);
  return samples.map(
    (value, index) => value * scale * Math.min(1, (samples.length - 1 - index) / fadeOut),
  );
}

let context: AudioContext | null = null;
const buffers = new Map<ChessSound, AudioBuffer>();

/** The volume is in percent. */
export function playSound(sound: ChessSound, volume = 100) {
  context ??= new AudioContext({ latencyHint: "interactive" });
  context.resume().catch(() => {});
  let buffer = buffers.get(sound);
  if (!buffer) {
    const samples = renderSound(sound, context.sampleRate);
    buffer = context.createBuffer(1, samples.length, context.sampleRate);
    buffer.copyToChannel(samples, 0);
    buffers.set(sound, buffer);
  }
  const source = context.createBufferSource();
  source.buffer = buffer;
  const gain = context.createGain();
  gain.gain.value = volume / 100;
  source.connect(gain).connect(context.destination);
  source.start();
}
