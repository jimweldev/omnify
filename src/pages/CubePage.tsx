import { useEffect, useRef, useState } from "react";
import { RotateCcw } from "lucide-react";
import { buttonClass } from "../components/buttons";
import CubeBeginner from "../components/CubeBeginner";
import Cube3D from "../components/Cube3D";
import CubeClock from "../components/CubeClock";
import CubeNotation from "../components/CubeNotation";
import CubeParts, { type Part } from "../components/CubeParts";
import CubeTimes from "../components/CubeTimes";
import { useCube } from "../components/useCube";
import { randomScramble, SOLVED, STICKERS } from "../lib/cube";
import { BEGINNER_STEPS, movesOf, startOf, type Demo } from "../lib/cubeBeginner";
import { loadSessions, saveSessions, type Sessions } from "../lib/cubeTimes";
import { showError } from "../lib/toast";

type Tab = "parts" | "notation" | "timer" | "beginner";

const TABS: { value: Tab; label: string }[] = [
  { value: "parts", label: "Parts" },
  { value: "notation", label: "Notation" },
  { value: "timer", label: "Timer" },
  { value: "beginner", label: "Beginner" },
];

/** How long a quarter turn takes. Slower when there is something to follow. */
const TURN_MS = 260;
const DEMO_TURN_MS = 550;

/** How many of a small cube's directions are in the middle. */
const MIDDLES: Record<Part, number> = { centers: 2, edges: 1, corners: 0 };
const isPart = (sticker: number, part: Part) =>
  STICKERS[sticker].position.filter((value) => value === 0).length === MIDDLES[part];

export default function CubePage() {
  const { cube, turning, left, turn, done, load } = useCube();
  const [tab, setTab] = useState<Tab>("parts");
  const [part, setPart] = useState<Part | null>(null);
  const [step, setStep] = useState(0);
  /** The demo of the step that the cube shows. */
  const [demo, setDemo] = useState<Demo>(BEGINNER_STEPS[0].demos[0]);
  const [playing, setPlaying] = useState(false);
  const [scramble, setScramble] = useState(() => randomScramble());
  const [sessions, setSessions] = useState<Sessions | null>(null);

  useEffect(() => {
    loadSessions().then(setSessions, (reason) => showError(`Couldn't load your times: ${reason}`));
  }, []);

  function update(next: Sessions) {
    setSessions(next);
    saveSessions(next).catch((reason) => showError(`Couldn't save your times: ${reason}`));
  }

  function addTime({ current, all }: Sessions, ms: number) {
    const time = { ms, date: new Date().toISOString() };
    update({
      current,
      all: all.map((session) =>
        session.id === current ? { ...session, times: [time, ...session.times] } : session,
      ),
    });
  }

  /** Shows a case, with its moves played or not. */
  function showDemo(next: Demo, play = false) {
    setDemo(next);
    setPlaying(play);
    load(startOf(next), play ? movesOf(next) : []);
  }

  function openStep(next: number) {
    setStep(next);
    showDemo(BEGINNER_STEPS[next].demos[0]);
  }

  function changeTab(next: Tab) {
    if (next === tab) return;
    setTab(next);
    if (next === "beginner") showDemo(demo);
    else if (tab === "beginner") {
      setPlaying(false);
      load(SOLVED);
    }
  }

  function shows(sticker: number) {
    if (tab === "beginner") return BEGINNER_STEPS[step].shows(sticker);
    return tab !== "parts" || !part || isPart(sticker, part);
  }

  function turnByHand(move: string) {
    setPlaying(false);
    turn(move);
  }

  function handleKey(event: KeyboardEvent) {
    if (tab === "timer" || event.ctrlKey || event.altKey || event.metaKey) return;
    if (document.querySelector('[role="dialog"]')) return;
    const face = event.key.toUpperCase();
    if (!/^[URFDLB]$/.test(face)) return;
    turnByHand(event.shiftKey ? `${face}'` : face);
    event.preventDefault();
  }
  const latestKey = useRef(handleKey);
  useEffect(() => {
    latestKey.current = handleKey;
  });
  useEffect(() => {
    const listener = (event: KeyboardEvent) => latestKey.current(event);
    document.addEventListener("keydown", listener);
    return () => document.removeEventListener("keydown", listener);
  }, []);

  return (
    <div className="flex h-full">
      <h1 className="sr-only">Rubik's Cube</h1>
      {tab === "timer" ? (
        sessions && (
          <CubeClock
            scramble={scramble}
            onScramble={() => setScramble(randomScramble())}
            onSolved={(ms) => {
              addTime(sessions, ms);
              setScramble(randomScramble());
            }}
          />
        )
      ) : (
        <div className="flex min-w-0 flex-1 flex-col items-center gap-3 px-4 pt-4 pb-5">
          <div className="@container-size min-h-0 w-full flex-1">
            <Cube3D
              cube={cube}
              turning={turning}
              onTurned={done}
              onTurn={turnByHand}
              shows={shows}
              turnMs={playing ? DEMO_TURN_MS : TURN_MS}
            />
          </div>
          <p className="text-center text-sm text-muted">
            Drag a layer, or press R, U, F, L, D or B (with Shift for the other way). Drag next to
            the cube to look around it.
          </p>
          <button
            type="button"
            className={`flex items-center gap-2 ${buttonClass}`}
            onClick={() => (tab === "beginner" ? showDemo(demo) : load(SOLVED))}
          >
            <RotateCcw size={16} aria-hidden="true" />
            Reset
          </button>
        </div>
      )}

      <aside
        aria-label="Rubik's Cube guide"
        className="ml-auto flex w-84 shrink-0 flex-col border-l border-line max-[900px]:w-72"
      >
        <div role="tablist" aria-label="Rubik's Cube" className="flex border-b border-line">
          {TABS.map(({ value, label }) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={tab === value}
              className={`-mb-px flex-1 border-b-2 py-3 text-sm font-medium -outline-offset-2 ${
                tab === value ? "border-ink" : "border-transparent text-muted hover:text-ink"
              }`}
              onClick={() => changeTab(value)}
            >
              {label}
            </button>
          ))}
        </div>
        <div
          // Another step starts at the top.
          key={tab === "beginner" ? step : tab}
          role="tabpanel"
          aria-label={TABS.find(({ value }) => value === tab)?.label}
          className="min-h-0 flex-1 overflow-y-auto"
        >
          {tab === "parts" && <CubeParts selected={part} onSelect={setPart} />}
          {tab === "notation" && <CubeNotation onMove={turnByHand} />}
          {tab === "timer" && sessions && <CubeTimes sessions={sessions} onChange={update} />}
          {tab === "beginner" && (
            <CubeBeginner
              step={step}
              selected={demo}
              playing={playing}
              left={left}
              onStep={openStep}
              onSelect={(next) => showDemo(next)}
              onPlay={() => showDemo(demo, true)}
            />
          )}
        </div>
      </aside>
    </div>
  );
}
