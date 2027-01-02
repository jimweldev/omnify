import { useEffect, useRef, useState } from "react";
import { Shuffle } from "lucide-react";
import { formatTime } from "../lib/cubeTimes";
import { buttonClass } from "./buttons";
import CubeNet from "./CubeNet";

interface Props {
  scramble: string[];
  onScramble: () => void;
  onSolved: (ms: number) => void;
}

/** How long to hold Space before letting go starts the clock, so that a short press does nothing. */
const HOLD_MS = 500;

const HINTS = {
  idle: "Hold Space until the clock turns green, then let go to start.",
  holding: "Keep holding…",
  ready: "Let go to start.",
  running: "Press any key to stop.",
};
type Phase = keyof typeof HINTS;

const COLORS: Record<Phase, string> = {
  idle: "",
  holding: "text-work-text",
  ready: "text-break-text",
  running: "",
};

export default function CubeClock({ scramble, onScramble, onSolved }: Props) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [ms, setMs] = useState(0);
  const startedAt = useRef(0);

  function press(at: number) {
    if (phase === "running") {
      const time = at - startedAt.current;
      setPhase("idle");
      setMs(time);
      onSolved(time);
    } else if (phase === "idle") setPhase("holding");
  }

  function release(at: number) {
    if (phase === "holding") setPhase("idle");
    if (phase !== "ready") return;
    startedAt.current = at;
    setPhase("running");
  }

  function handleKey(event: KeyboardEvent) {
    if (document.querySelector('[role="dialog"]')) return;
    if (event.type === "keyup") {
      if (event.key !== " ") return;
      event.preventDefault();
      release(event.timeStamp);
      return;
    }
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    if (event.key !== " " && phase !== "running") return;
    // Space would also press the button that has the focus.
    event.preventDefault();
    if (!event.repeat) press(event.timeStamp);
  }

  const latestKey = useRef(handleKey);
  useEffect(() => {
    latestKey.current = handleKey;
  });
  useEffect(() => {
    const listener = (event: KeyboardEvent) => latestKey.current(event);
    // Letting go in another window is never heard here.
    const cancel = () => setPhase((current) => (current === "running" ? current : "idle"));
    document.addEventListener("keydown", listener);
    document.addEventListener("keyup", listener);
    window.addEventListener("blur", cancel);
    return () => {
      document.removeEventListener("keydown", listener);
      document.removeEventListener("keyup", listener);
      window.removeEventListener("blur", cancel);
    };
  }, []);

  useEffect(() => {
    if (phase !== "holding") return;
    const timer = setTimeout(() => {
      setPhase("ready");
      setMs(0);
    }, HOLD_MS);
    return () => clearTimeout(timer);
  }, [phase]);

  useEffect(() => {
    if (phase !== "running") return;
    let frame = requestAnimationFrame(function tick(now) {
      setMs(Math.max(0, now - startedAt.current));
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [phase]);

  return (
    <div className="flex min-w-0 flex-1 flex-col items-center px-4 pt-6 pb-5">
      <p className="max-w-lg text-center text-balance font-display text-xl leading-loose font-semibold [word-spacing:0.6em] select-text">
        {scramble.join(" ")}
      </p>
      <button
        type="button"
        disabled={phase !== "idle"}
        className={`mt-3 flex items-center gap-2 ${buttonClass}`}
        onClick={onScramble}
      >
        <Shuffle size={16} aria-hidden="true" />
        New scramble
      </button>
      <div className="flex w-full flex-1 flex-col items-center justify-center gap-3">
        <p
          role="timer"
          className={`font-display text-8xl font-semibold tabular-nums ${COLORS[phase]}`}
        >
          {formatTime(ms)}
        </p>
        <p className="text-sm text-muted">{HINTS[phase]}</p>
      </div>
      <CubeNet scramble={scramble} />
      <p className="mt-2 text-xs text-muted">Scramble with white on top and green in front.</p>
    </div>
  );
}
