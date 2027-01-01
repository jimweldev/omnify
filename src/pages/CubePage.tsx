import { useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronFirst,
  ChevronLast,
  GraduationCap,
  LayoutGrid,
  Pause,
  Play,
  Puzzle,
  StepBack,
  StepForward,
  type LucideIcon,
} from "lucide-react";
import { iconButtonClass } from "../components/buttons";
import Choice from "../components/Choice";
import Cube3D from "../components/Cube3D";
import CubeCases, { type CaseSet } from "../components/CubeCases";
import CubeLearn from "../components/CubeLearn";
import CubeSolve, { type Method } from "../components/CubeSolve";
import MoveStrip from "../components/MoveStrip";
import { useCubePlayer } from "../components/useCubePlayer";
import { applyMoves, parse, randomScramble, SOLVED, STICKERS, type Cube } from "../lib/cube";
import { isShown, setupOf, type Case } from "../lib/cubeCases";
import { demoStart, type Demo, type Focus } from "../lib/cubeLessons";
import { loadProgress, NO_PROGRESS, saveProgress, type CubeProgress } from "../lib/cubeProgress";
import { progressOf, solve, type Step } from "../lib/cubeSolver";
import { showError } from "../lib/toast";

type Tab = "learn" | "cases" | "solve";
type Shows = (sticker: number) => boolean;

const TABS: { value: Tab; label: string; Icon: LucideIcon }[] = [
  { value: "learn", label: "Learn", Icon: GraduationCap },
  { value: "cases", label: "Cases", Icon: LayoutGrid },
  { value: "solve", label: "Solve", Icon: Puzzle },
];

const SPEEDS = { slow: 0.5, normal: 1, fast: 2 };

/** How many of a small cube's directions are in the middle: 2 for a center, 1 for an edge. */
const middles = (sticker: number) =>
  STICKERS[sticker].position.filter((value) => value === 0).length;

const SHOWS: Record<Focus, Shows> = {
  all: () => true,
  centers: (sticker) => middles(sticker) === 2,
  edges: (sticker) => middles(sticker) === 1,
  corners: (sticker) => middles(sticker) === 0,
  cross: (sticker) =>
    middles(sticker) === 2 || (middles(sticker) === 1 && STICKERS[sticker].position[1] === -1),
  slot: (sticker) => STICKERS[sticker].position[1] < 1,
};

const fail = (reason: unknown) => showError(`Couldn't save your progress: ${reason}`);

export default function CubePage() {
  const player = useCubePlayer();
  const { cube, moves, index, turning, playing } = player;
  const [progress, setProgress] = useState<CubeProgress | null>(null);
  const [tab, setTab] = useState<Tab>("learn");
  const [lessonId, setLessonId] = useState<string | null>(null);
  const [caseSet, setCaseSet] = useState<CaseSet>("Two-look");
  const [item, setItem] = useState<Case | null>(null);
  const [practice, setPractice] = useState<"hidden" | "shown" | null>(null);
  /** What the cube shows, above it. */
  const [title, setTitle] = useState("");
  const [shows, setShows] = useState<Shows>(() => SHOWS.all);
  /** The cube of the Solve tab, while another tab is open. */
  const [mine, setMine] = useState<Cube>(SOLVED);
  const [scramble, setScramble] = useState<string[]>([]);
  const [method, setMethod] = useState<Method>("two-look");
  const [solution, setSolution] = useState<Step[] | null>(null);
  const [speed, setSpeed] = useState<keyof typeof SPEEDS>("normal");

  useEffect(() => {
    loadProgress().then(setProgress, (reason) => {
      setProgress(NO_PROGRESS);
      showError(`Couldn't load your progress: ${reason}`);
    });
  }, []);

  function update(next: CubeProgress) {
    setProgress(next);
    saveProgress(next).catch(fail);
  }

  function show(name: string, start: Cube, next: string[], visible: Shows, play = false) {
    setTitle(name);
    setShows(() => visible);
    player.load(start, next, play);
  }
  const showPlain = () => show("", SOLVED, [], SHOWS.all);

  function openLesson(id: string | null) {
    setLessonId(id);
    showPlain();
  }

  function openCase(next: Case | null) {
    setItem(next);
    setPractice(null);
    if (!next) showPlain();
    else {
      show(next.id, setupOf(next), parse(next.algorithm), (sticker) => isShown(next, sticker));
    }
  }

  function practiceCase(next: Case) {
    setItem(next);
    setPractice("hidden");
    show("", setupOf(next), [], (sticker) => isShown(next, sticker));
  }

  /** Opens a case from another tab. */
  function visitCase(next: Case) {
    leaveSolve();
    setTab("cases");
    setCaseSet(next.only ? "Two-look" : next.stage);
    openCase(next);
  }

  function leaveSolve() {
    if (tab !== "solve") return;
    setMine(cube);
    setSolution(null);
  }

  function changeTab(next: Tab) {
    if (next === tab) return;
    leaveSolve();
    setTab(next);
    if (next === "learn") showPlain();
    else if (next === "cases") openCase(item);
    else show("", mine, [], SHOWS.all);
  }

  function playDemo(demo: Demo) {
    show(demo.label, demoStart(demo), parse(demo.moves), SHOWS[demo.focus ?? "all"], true);
  }

  /** Buttons in a lesson turn a plain cube, which goes on from the last one. */
  function tryMove(move: string) {
    if (title) {
      const next = [move];
      show("", SOLVED, next, SHOWS.all, true);
    } else player.run([move]);
  }

  function turn(move: string) {
    setSolution(null);
    player.turn(move);
  }

  function showSolution(how: Method, from = cube) {
    const steps = solve(from, how === "two-look");
    setSolution(steps);
    player.load(
      from,
      steps.flatMap((step) => step.moves),
    );
  }

  /** Where each step starts in the moves, and where the last one ends. */
  const starts = useMemo(
    () =>
      (solution ?? []).reduce((all, step) => [...all, all[all.length - 1] + step.moves.length], [0]),
    [solution],
  );
  // While a step is playing, its last move still belongs to it.
  const current = solution ? starts.filter((start) => start <= index).length - 1 : 0;
  const cubeProgress = useMemo(() => progressOf(cube), [cube]);

  const isSolving = tab === "solve";
  const step = solution?.[current];
  const from = step ? starts[current] : 0;
  const strip = isSolving ? (step?.moves ?? []) : moves;
  // Turning by hand leaves a list of moves that nobody needs to see.
  const showsStrip = isSolving ? !!step : !!title && !!moves.length;
  const canTurn = isSolving || practice === "hidden" || (tab === "learn" && !title);

  function togglePlay() {
    if (playing) player.pause();
    else if (step) player.play(index, starts[current + 1]);
    else player.play(index === moves.length ? 0 : index);
  }

  function handleKey(event: KeyboardEvent) {
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    if (document.querySelector('[role="dialog"]')) return;
    // The arrows already choose between options there.
    if (event.target instanceof Element && event.target.matches("input, select")) return;
    const face = event.key.toUpperCase();
    if (event.key === "ArrowLeft") player.step(-1);
    else if (event.key === "ArrowRight") player.step(1);
    else if (canTurn && /^[URFDLB]$/.test(face)) turn(event.shiftKey ? `${face}'` : face);
    else return;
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

  if (!progress) return null;

  const control = (label: string, Icon: LucideIcon, onClick: () => void, disabled: boolean) => (
    <button
      type="button"
      aria-label={label}
      data-tooltip={label}
      disabled={disabled}
      className={`${iconButtonClass} disabled:opacity-35`}
      onClick={onClick}
    >
      <Icon size={20} />
    </button>
  );

  return (
    <div className="flex h-full">
      <h1 className="sr-only">Rubik's Cube</h1>
      <div className="flex min-w-0 flex-1 flex-col px-4 pt-4 pb-5">
        <p role="status" className="h-7 text-center font-display text-lg font-semibold">
          {title || step?.title}
        </p>
        <div className="@container-size min-h-0 flex-1">
          <Cube3D
            cube={cube}
            turning={turning}
            onTurned={player.done}
            onTurn={canTurn ? turn : undefined}
            shows={shows}
            speed={SPEEDS[speed]}
          />
        </div>
        <div className="flex min-h-16 items-center justify-center py-2">
          {showsStrip ? (
            <MoveStrip
              moves={strip}
              done={index - from}
              onJump={(to) => player.jump(from + to)}
            />
          ) : (
            <p className="text-center text-sm text-muted">
              {canTurn
                ? "Drag a layer, or press R, U, F, L, D or B (with Shift for the other way). Drag next to the cube to look around it."
                : "Drag the cube to look around it."}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
          <div className="flex items-center gap-1">
            {control("To the start", ChevronFirst, () => player.jump(0), index === 0)}
            {control("One move back", StepBack, () => player.step(-1), index === 0)}
            <button
              type="button"
              aria-label={playing ? "Pause" : "Play"}
              data-tooltip={playing ? "Pause" : "Play"}
              disabled={!moves.length || (!!solution && !step)}
              className="grid size-11 place-items-center rounded-full bg-ink text-surface hover:opacity-85 disabled:opacity-35"
              onClick={togglePlay}
            >
              {playing ? (
                <Pause size={18} className="fill-current" />
              ) : (
                <Play size={18} className="translate-x-px fill-current" />
              )}
            </button>
            {control("One move forward", StepForward, () => player.step(1), index === moves.length)}
            {control(
              "To the end",
              ChevronLast,
              () => player.jump(moves.length),
              index === moves.length,
            )}
          </div>
          <div className="w-52">
            <Choice
              label="Speed"
              value={speed}
              options={[
                { value: "slow", label: "Slow" },
                { value: "normal", label: "Normal" },
                { value: "fast", label: "Fast" },
              ]}
              onChange={setSpeed}
            />
          </div>
        </div>
      </div>

      <aside
        aria-label="CFOP"
        className="flex w-84 shrink-0 flex-col border-l border-line max-[900px]:w-72"
      >
        <div role="tablist" aria-label="Rubik's Cube" className="flex border-b border-line">
          {TABS.map(({ value, label, Icon }) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={tab === value}
              className={`-mb-px flex flex-1 items-center justify-center gap-2 border-b-2 py-3 text-sm font-medium -outline-offset-2 ${
                tab === value ? "border-ink" : "border-transparent text-muted hover:text-ink"
              }`}
              onClick={() => changeTab(value)}
            >
              <Icon size={16} aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>
        <div
          // Another lesson or case starts at the top.
          key={`${tab} ${tab === "learn" ? lessonId : (item?.id ?? caseSet)}`}
          role="tabpanel"
          aria-label={TABS.find(({ value }) => value === tab)?.label}
          className="min-h-0 flex-1 overflow-y-auto"
        >
          {tab === "learn" && (
            <CubeLearn
              lessonId={lessonId}
              done={progress.lessons}
              onOpen={openLesson}
              onDone={(id, done) => {
                const others = progress.lessons.filter((other) => other !== id);
                update({ ...progress, lessons: done ? [...others, id] : others });
              }}
              onDemo={playDemo}
              onCase={(next) =>
                show(
                  next.id,
                  setupOf(next),
                  parse(next.algorithm),
                  (sticker) => isShown(next, sticker),
                  true,
                )
              }
              onMove={tryMove}
            />
          )}
          {tab === "cases" && (
            <CubeCases
              set={caseSet}
              item={item}
              hidden={practice === "hidden"}
              practicing={!!practice}
              statuses={progress.cases}
              onSet={setCaseSet}
              onOpen={openCase}
              onStatus={({ id }, status) => {
                const { [id]: _, ...others } = progress.cases;
                update({ ...progress, cases: status ? { ...others, [id]: status } : others });
              }}
              onPractice={practiceCase}
              onReveal={() => {
                if (!item) return;
                openCase(item);
                setPractice("shown");
              }}
            />
          )}
          {tab === "solve" && (
            <CubeSolve
              progress={cubeProgress}
              scramble={scramble}
              method={method}
              solution={solution}
              current={current}
              onScramble={() => {
                const next = randomScramble();
                setScramble(next);
                setSolution(null);
                player.load(applyMoves(SOLVED, next), []);
              }}
              onReset={() => {
                setScramble([]);
                setSolution(null);
                player.load(SOLVED, []);
              }}
              onMethod={(next) => {
                setMethod(next);
                if (solution) showSolution(next);
              }}
              onSolve={() => showSolution(method)}
              onPlay={(number) => player.play(starts[number], starts[number + 1])}
              onCase={visitCase}
            />
          )}
        </div>
      </aside>
    </div>
  );
}
