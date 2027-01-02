import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import {
  ArrowUpDown,
  Copy,
  Flag,
  Handshake,
  Lightbulb,
  ListOrdered,
  Pause,
  Play,
  ScanSearch,
  Settings,
  SquarePlus,
  Trash2,
  Undo2,
  Volume2,
  X,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
import { iconButtonClass } from "../components/buttons";
import { playButtonClass, roomButtonClass } from "../components/chessButtons";
import ChessBoard, { type Ending } from "../components/ChessBoard";
import ChessEnd from "../components/ChessEnd";
import ChessMoves from "../components/ChessMoves";
import { PieceShades } from "../components/ChessPiece";
import ChessPlayer from "../components/ChessPlayer";
import ChessReview, { EvaluationBar } from "../components/ChessReview";
import ChessSettings from "../components/ChessSettings";
import ChessSetup, { namesAgainst, type NewGame } from "../components/ChessSetup";
import EngineDialog from "../components/EngineDialog";
import Menu, { MenuItem, MenuSeparator } from "../components/Menu";
import {
  describeOutcome,
  type Reason,
  describeTime,
  fromUci,
  notate,
  notateUci,
  other,
  replay,
  clocksAt,
  timesSpent,
  resign,
  timeoutOf,
  toPgn,
  toUci,
  type Color,
  type Game,
  type Outcome,
  type PieceSymbol,
  type Square,
} from "../lib/chess";
import { chooseMove, findBot, searchFor, thinkingTime } from "../lib/chessBots";
import { engineInstalled, searchMove, stopEngine } from "../lib/chessEngine";
import { deleteGame, listDefeated, loadUnfinished, saveGame } from "../lib/chessGames";
import { openingOf } from "../lib/chessOpenings";
import type { Grade } from "../lib/chessGrades";
import { findHint, gradesOf, review } from "../lib/chessReview";
import {
  endingOf,
  likings,
  lineFor,
  momentOf,
  openingMove,
  type Moment,
} from "../lib/chessPersonalities";
import { savedPreferences, savePreferences } from "../lib/chessPreferences";
import { afterPremoves, premoveTargets, type Premove } from "../lib/chessPremoves";
import { playSound, soundOf, type ChessSound } from "../lib/chessSounds";
import { showError } from "../lib/toast";

/** A sound warns when this much is left. */
const WARNING_MS = 10_000;
const UNDO_DURATION = 10_000;
/** A premove waits this long, so the move before it can be seen. */
const PREMOVE_MS = 100;
/** After these moves, nothing better is shown. */
const UNBEATEN: Grade[] = ["brilliant", "great", "book", "best"];
/** How long what a bot says can be read. */
const SPEECH_MS = 7_000;
/** A bot stays quiet for this many moves after it said something, except at the end. */
const QUIET_MOVES = 5;

/** The side at the bottom when a game is opened. */
const bottomFor = (bot: Game["bot"]) =>
  bot && !savedPreferences().whiteBelow ? other(bot.color) : "w";

const isTyping = (target: EventTarget | null) =>
  target instanceof Element && !!target.closest("input, select, textarea, [role=menu]");

/** What the loser's king shows. */
const LOST: Partial<Record<Reason, Ending>> = { resignation: "resigned", timeout: "timeout" };

function endingsOf({ result, reason }: Outcome): Record<Color, Ending> {
  if (result === "1/2-1/2") return { w: "draw", b: "draw" };
  const lost = LOST[reason] ?? "checkmated";
  return result === "1-0" ? { w: "won", b: lost } : { w: lost, b: "won" };
}

const GRADE_TEXT: Record<Grade, string> = {
  brilliant: "A brilliant move",
  great: "A great move",
  book: "A book move",
  best: "Best move",
  excellent: "An excellent move",
  good: "A good move",
  inaccuracy: "An inaccuracy",
  mistake: "A mistake",
  miss: "A missed chance",
  blunder: "A blunder",
};

type Tab = "game" | "new";

export default function ChessPage() {
  // Undefined until it is known whether there is a game to continue.
  const [game, setGame] = useState<Game | null>();
  /** When the turn started, or null while the clocks are stopped. */
  const [since, setSince] = useState<number | null>(null);
  /** The bots that lost a game. */
  const [defeated, setDefeated] = useState<string[]>([]);
  /** How many moves the board shows, or null for all. */
  const [viewed, setViewed] = useState<number | null>(null);
  const [bottom, setBottom] = useState<Color>("w");
  const [asking, setAsking] = useState<"resign" | "draw" | "over" | null>(null);
  const [tab, setTab] = useState<Tab>("new");
  const [menu, setMenu] = useState<DOMRect | null>(null);
  const [preferences, setPreferences] = useState(savedPreferences);
  const [choosing, setChoosing] = useState(false);
  const [premoves, setPremoves] = useState<Premove[]>([]);
  /** Whether the engine is downloaded, or null until that is known. */
  const [installed, setInstalled] = useState<boolean | null>(null);
  useEffect(() => {
    // When this fails, starting a game says why.
    engineInstalled().then(setInstalled, console.error);
  }, []);
  /** What to do once the engine is downloaded, while asking to download it. */
  const [download, setDownload] = useState<(() => void) | null>(null);
  /** Why the bot can't move. */
  const [stuck, setStuck] = useState<string | null>(null);
  /** The move that was asked for, and the moves before it. */
  const [hint, setHint] = useState<{ moves: string[]; move: string } | null>(null);
  const [hinting, setHinting] = useState(false);
  /** The game that is being reviewed, and how far it is, from 0 to 1. */
  const [reviewing, setReviewing] = useState<{ id: string; part: number } | null>(null);

  /** What the bot says, and after how many moves it said that. */
  const [speech, setSpeech] = useState<{ text: string; ply: number; shown: boolean } | null>(null);
  useEffect(() => {
    if (!speech?.shown) return;
    const timer = setTimeout(
      () => setSpeech((current) => current && { ...current, shown: false }),
      SPEECH_MS,
    );
    return () => clearTimeout(timer);
  }, [speech]);

  function say(speaker: string, moment: Moment, at: number) {
    const last = moment === "hello" ? null : speech;
    const ending = ["won", "beaten", "draw"].includes(moment);
    // After taking moves back, the last time can be later than now.
    if (last && !ending && Math.abs(at - last.ply) < QUIET_MOVES) return;
    const text = lineFor(speaker, moment, speech?.text ?? null);
    if (text) setSpeech({ text, ply: at, shown: true });
  }

  const moves = game?.moves;
  const timeline = useMemo(() => replay(moves ?? []), [moves]);
  const { turn, positions } = timeline;
  const count = moves?.length ?? 0;
  const ply = viewed ?? count;
  const playing = !!game && !game.outcome;
  const timed = !!game && game.base !== null;
  const bot = game?.bot ?? null;
  // The clocks start after the first move.
  const paused = playing && timed && count > 0 && since === null;

  const fail = (reason: unknown) => showError(`Couldn't save the game: ${reason}`);
  const sound = (name: ChessSound) => {
    if (preferences.sounds) playSound(name, preferences.volume);
  };

  const loadDefeated = useCallback(
    () =>
      listDefeated().then(setDefeated, (reason) =>
        showError(`Couldn't load the bots you defeated: ${reason}`),
      ),
    [],
  );
  useEffect(() => {
    let left = false;
    loadUnfinished().then(
      (unfinished) => {
        if (left) return;
        setGame(unfinished);
        if (unfinished) setTab("game");
        setBottom(bottomFor(unfinished?.bot ?? null));
      },
      (reason) => {
        showError(`Couldn't load your game: ${reason}`);
        if (!left) setGame(null);
      },
    );
    loadDefeated();
    return () => {
      left = true;
    };
  }, [loadDefeated]);

  useEffect(() => savePreferences(preferences), [preferences]);

  const turns = preferences.turns && playing && !bot;
  useEffect(() => {
    if (turns) setBottom(turn);
  }, [turns, turn]);

  /** The clocks up to this moment. */
  const clocksNow = (current: Game, now: number) => ({
    ...current.ms,
    ...(since !== null && { [turn]: Math.max(0, current.ms[turn] - (now - since)) }),
  });

  /** Forgets the premoves, except the ones that are left to play. */
  function update(next: Game, start: number | null, waiting: Premove[] = []) {
    setPremoves(next.outcome ? [] : waiting);
    setGame(next);
    setSince(next.outcome || next.base === null || !next.moves.length ? null : start);
    setViewed(null);
    saveGame(next).then(() => {
      if (next.outcome) loadDefeated();
    }, fail);
  }

  function finish(outcome: Outcome) {
    if (!game) return;
    update({ ...game, ms: clocksNow(game, performance.now()), outcome }, null);
    setAsking("over");
    sound("end");
    if (bot) say(bot.id, endingOf(bot.color, outcome), count);
  }

  function runOut() {
    finish(timeoutOf(positions[count].pieces, turn));
  }

  function play(
    from: Square,
    to: Square,
    promotion?: PieceSymbol,
    waiting: Premove[] = [],
  ) {
    if (!game || !playing || paused) return;
    const now = performance.now();
    const ms = clocksNow(game, now);
    if (since !== null && ms[turn] <= 0) {
      runOut();
      return;
    }
    const san = notate(game.moves, from, to, promotion);
    if (!san) return;
    if (since !== null) ms[turn] += game.increment * 1000;
    const clocks = timed ? [...game.clocks, ms[turn]] : [];
    const next = [...game.moves, san];
    const { outcome, positions: after } = replay(next);
    const { check } = after[after.length - 1];
    update({ ...game, moves: next, clocks, ms, outcome }, now, waiting);
    if (outcome) {
      setAsking("over");
      sound("end");
    }
    if (bot) {
      const captured = positions[count].pieces.find(({ square }) => square === to)?.type;
      const moment = momentOf(bot.color, { color: turn, captured, check: !!check, outcome });
      if (moment) say(bot.id, moment, next.length);
    }
    // The last move is heard too, together with the end.
    sound(soundOf(san));
  }

  /** Shows the board after some of the moves, with the sound of the move that led there. */
  function view(to: number) {
    const target = Math.min(count, Math.max(0, to));
    if (!game || target === ply) return;
    setViewed(target);
    // One step back takes back the move that was shown.
    const heard = target === ply - 1 ? ply : target;
    sound(heard ? soundOf(game.moves[heard - 1]) : "move");
  }

  function playPremove() {
    if (!game) return;
    const [{ from, to, promotion }, ...waiting] = premoves;
    // The others were meant for after this one.
    if (notate(game.moves, from, to, promotion)) play(from, to, promotion, waiting);
    else setPremoves([]);
  }

  /** Against a bot, its answer is taken back too, so the player can move again. */
  const undone = bot && turn !== bot.color ? 2 : 1;

  function takeBack() {
    if (!game || count < undone) return;
    const now = performance.now();
    const ms = clocksNow(game, now);
    const left = count - undone;
    // Without the seconds that the moves added. The first move adds none.
    for (let index = count - 1; timed && index >= Math.max(1, left); index -= 1) {
      ms[index % 2 ? "b" : "w"] -= game.increment * 1000;
    }
    setStuck(null);
    update(
      {
        ...game,
        ms,
        moves: game.moves.slice(0, left),
        clocks: game.clocks.slice(0, left),
      },
      paused ? null : now,
    );
  }

  function pause() {
    if (game) update({ ...game, ms: clocksNow(game, performance.now()) }, null);
  }

  /** Runs it once the engine is there. Asks to download it first if it isn't. */
  async function withEngine(run: () => void) {
    try {
      const ready = await engineInstalled();
      setInstalled(ready);
      if (ready) run();
      else setDownload(() => run);
    } catch (reason) {
      showError(`Couldn't start the chess engine: ${reason}`);
    }
  }

  const start = (chosen: NewGame) => {
    if (chosen.bot) withEngine(() => begin(chosen));
    else begin(chosen);
  };

  function begin({ white, black, base, increment, bot: against }: NewGame) {
    const ms = (base ?? 0) * 1000;
    setBottom(bottomFor(against));
    setStuck(null);
    setAsking(null);
    setTab("game");
    sound("start");
    setSpeech(null);
    if (against) say(against.id, "hello", 0);
    update(
      {
        id: crypto.randomUUID(),
        white,
        black,
        base,
        increment,
        moves: [],
        clocks: [],
        outcome: null,
        ms: { w: ms, b: ms },
        createdAt: new Date().toISOString(),
        bot: against,
        review: null,
      },
      null,
    );
  }

  function close() {
    setTab("new");
    setGame(null);
    setSpeech(null);
    setPremoves([]);
    setSince(null);
    setViewed(null);
    setAsking(null);
    setStuck(null);
    setBottom("w");
  }

  /** A game without moves was never played, so it isn't kept. */
  function abort() {
    if (!game) return;
    deleteGame(game.id).catch(fail);
    close();
  }

  async function remove(removed: Game) {
    try {
      await deleteGame(removed.id);
    } catch (reason) {
      showError(`Couldn't delete the game: ${reason}`);
      return;
    }
    close();
    loadDefeated();
    toast.success("Game deleted", {
      duration: UNDO_DURATION,
      action: { label: "Undo", onClick: () => saveGame(removed).then(loadDefeated, fail) },
    });
  }

  async function copyPgn() {
    if (!game) return;
    try {
      await navigator.clipboard.writeText(toPgn(game));
      toast.success("Game copied as PGN");
    } catch (reason) {
      showError(`Couldn't copy the game: ${reason}`);
    }
  }

  async function giveHint() {
    if (!game || hinting) return;
    setHinting(true);
    try {
      const move = await findHint(game.moves);
      if (move) setHint({ moves: game.moves, move });
    } catch (reason) {
      showError(`Couldn't find a hint: ${reason}`);
    } finally {
      setHinting(false);
    }
  }

  async function reviewGame(chosen: Game) {
    const { id } = chosen;
    setAsking(null);
    setReviewing({ id, part: 0 });
    try {
      const evaluations = await review(
        chosen,
        (part) => setReviewing({ id, part }),
        () => latest.current.game?.id === id,
      );
      if (!evaluations) return;
      const reviewed = { ...chosen, review: evaluations };
      await saveGame(reviewed);
      setGame((current) => (current?.id === id ? reviewed : current));
    } catch (reason) {
      showError(`Couldn't review the game: ${reason}`);
    } finally {
      setReviewing((current) => (current?.id === id ? null : current));
    }
  }

  // The timers, the bot and the page closing need the newest of these.
  const latest = useRef<{
    game: typeof game;
    since: number | null;
    turn: Color;
    runOut: () => void;
    sound: (name: ChessSound) => void;
    play: typeof play;
    playPremove: () => void;
    premoves: Premove[];
    view: (to: number) => void;
  }>({ game, since, turn, runOut, sound, play, playPremove, premoves, view });
  useEffect(() => {
    latest.current = { game, since, turn, runOut, sound, play, playPremove, premoves, view };
  });

  const premoveDue = playing && !paused && !!bot && bot.color !== turn && premoves.length > 0;
  useEffect(() => {
    if (!premoveDue) return;
    const timer = setTimeout(() => latest.current.playPremove(), PREMOVE_MS);
    return () => clearTimeout(timer);
  }, [premoveDue, moves]);

  const botMoves = playing && !paused && !stuck && bot?.color === turn;
  const botId = bot?.id;
  useEffect(() => {
    if (!botMoves || !botId || !moves) return;
    let wanted = true;
    const { game: current, since: started } = latest.current;
    const now = performance.now();
    const left =
      current && current.base !== null
        ? current.ms[latest.current.turn] - (started === null ? 0 : now - started)
        : null;
    const rating = findBot(botId)?.rating ?? 1000;
    const wait = new Promise((resolve) => setTimeout(resolve, thinkingTime(left)));
    const favorite = openingMove(botId, moves);
    const choice = favorite
      ? Promise.resolve(toUci([...moves, favorite])[moves.length])
      : searchMove(searchFor(rating, toUci(moves), left)).then((found) =>
          chooseMove(rating, found, likings(botId, moves)),
        );
    Promise.all([choice, wait]).then(
      ([move]) => {
        if (!wanted) return;
        if (!move) return setStuck("it found no move");
        const { from, to, promotion } = fromUci(move);
        latest.current.play(from, to, promotion, latest.current.premoves);
      },
      (reason) => {
        if (wanted) setStuck(String(reason));
      },
    );
    return () => {
      wanted = false;
    };
  }, [botMoves, botId, moves]);


  useEffect(() => {
    if (since === null || !game) return;
    const left = game.ms[turn] - (performance.now() - since);
    const timers = [setTimeout(() => latest.current.runOut(), Math.max(0, left))];
    // The bot doesn't need a warning.
    if (left > WARNING_MS && preferences.lowTime && game.bot?.color !== turn) {
      timers.push(setTimeout(() => latest.current.sound("low"), left - WARNING_MS));
    }
    return () => timers.forEach(clearTimeout);
  }, [since, game, turn, preferences.lowTime]);

  // Going to another page stops the clocks, the engine, and a review that is still running.
  useEffect(
    () => () => {
      const { game: last, since: started, turn: side } = latest.current;
      latest.current.game = null;
      stopEngine().catch(console.error);
      if (!last || last.outcome || started === null) return;
      const ms = Math.max(0, last.ms[side] - (performance.now() - started));
      saveGame({ ...last, ms: { ...last.ms, [side]: ms } }).catch(console.error);
    },
    [],
  );

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.altKey || event.metaKey || isTyping(event.target)) return;
      if (event.key === "Escape") {
        setAsking(null);
        setPremoves([]);
        return;
      }
      if (document.querySelector('[role="dialog"]')) return;
      const to = { ArrowLeft: ply - 1, ArrowRight: ply + 1, ArrowUp: 0, ArrowDown: count }[event.key];
      if (to !== undefined) latest.current.view(to);
      else if (event.key.toLowerCase() === "x") setBottom(other);
      else return;
      event.preventDefault();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [ply, count]);

  const position = positions[ply];
  const noMoves = useMemo(() => new Map(), []);
  /** The player can already choose moves for after the bot's. */
  const premoving =
    preferences.premoves &&
    playing &&
    !paused &&
    ply === count &&
    !!bot &&
    (bot.color === turn || premoves.length > 0);
  const expected = useMemo(
    () =>
      premoving && premoves.length
        ? { ...position, pieces: afterPremoves(position.pieces, premoves) }
        : position,
    [premoving, premoves, position],
  );
  const reachable = useMemo(
    () => (premoving && bot ? premoveTargets(expected.pieces, other(bot.color)) : null),
    [premoving, bot, expected],
  );
  const canMove = playing && !paused && ply === count && bot?.color !== turn;
  const evaluations = game?.review ?? null;
  const grades = useMemo(
    () => (game?.review ? gradesOf(game, game.review) : []),
    [game],
  );
  const showsBar = evaluations !== null && preferences.evaluationBar;
  const grade = ply ? grades[ply - 1] : undefined;
  // What would have been better than the move on the board, or the hint.
  const better =
    evaluations && preferences.bestMoves && grade && !UNBEATEN.includes(grade)
      ? evaluations[ply - 1].best
      : null;
  const advice =
    hint && hint.moves === moves && ply === count && playing ? hint.move : better;
  // While looking back, the clocks show what they did then.
  const clocks = game && (ply === count ? game.ms : clocksAt(game, ply));
  const names = { w: game?.white ?? "White", b: game?.black ?? "Black" };
  const player = (color: Color) => (
    <ChessPlayer
      name={names[color]}
      color={color}
      bot={bot?.color === color ? bot.id : undefined}
      says={preferences.botChat && speech?.shown ? speech.text : null}
      pieces={position.pieces}
      clock={
        timed
          ? { ms: (clocks ?? game.ms)[color], since: playing && ply === count && turn === color ? since : null }
          : undefined
      }
    />
  );
  const spent = useMemo(() => (game ? timesSpent(game) : []), [game]);
  const opening = openingOf((moves ?? []).slice(0, ply));
  // The sides are swapped.
  const next = bot && { id: bot.id, color: other(bot.color) };
  const rematch =
    game &&
    (() =>
      start({
        ...(next ? namesAgainst(next) : { white: game.black, black: game.white }),
        bot: next,
        base: game.base,
        increment: game.increment,
      }));

  if (game === undefined) return null;

  const confirm = (text: string, yes: string, no: string, onYes: () => void) => (
    <div role="alertdialog" aria-label={text} className="col-span-full rounded-lg bg-(--button) p-3">
      <p className="mb-2.5 text-center text-sm font-semibold">{text}</p>
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          autoFocus
          className="rounded-md bg-hover py-2 text-sm font-semibold hover:brightness-115"
          onClick={() => setAsking(null)}
        >
          {no}
        </button>
        <button
          type="button"
          className="rounded-md bg-(--play) py-2 text-sm font-semibold text-white hover:brightness-115"
          onClick={onYes}
        >
          {yes}
        </button>
      </div>
    </div>
  );
  const action = (label: string, Icon: LucideIcon, onClick: () => void, disabled = false) => (
    <button
      type="button"
      disabled={disabled}
      className="flex flex-col items-center gap-1 rounded-md py-1.5 text-xs font-semibold text-muted enabled:hover:bg-hover enabled:hover:text-ink disabled:opacity-40"
      onClick={onClick}
    >
      <Icon size={19} strokeWidth={2.25} aria-hidden="true" />
      {label}
    </button>
  );
  const tabs = [
    { value: "game" as const, label: "Game", Icon: ListOrdered },
    { value: "new" as const, label: "New game", Icon: SquarePlus },
  ];

  return (
    <div className="chess-room flex h-full bg-(--room)">
      <PieceShades />
      <h1 className="sr-only">Chess</h1>
      <div className="@container-size my-3 mr-1 ml-4 min-w-0 flex-1">
        <div className="mx-auto grid h-full w-[min(100cqw,calc(100cqh-var(--beside)))] grid-cols-(--columns) content-center"
          style={
            {
              // The players above and below the board, without what is next to it.
              "--beside": showsBar ? "3.1rem" : "4.75rem",
              "--columns": showsBar ? "1.65rem 1fr 2.25rem" : "1fr 2.25rem",
            } as CSSProperties
          }
        >
          {showsBar && (
            <div className="py-14 pr-1.5">
              <EvaluationBar evaluation={evaluations[ply]} bottom={bottom} />
            </div>
          )}
          <div className="min-w-0">
            {player(other(bottom))}
            <ChessBoard
              // Another game starts with a clean board, without pieces sliding there.
              key={game?.id ?? "none"}
              position={expected}
              legal={reachable ?? (canMove ? timeline.legal : noMoves)}
              bottom={bottom}
              preferences={preferences}
              premoves={premoving ? premoves : []}
              onCancelPremoves={() => setPremoves([])}
              endings={game?.outcome && ply === count ? endingsOf(game.outcome) : undefined}
              advice={advice ? fromUci(advice) : undefined}
              grade={grade}
              onMove={(from, to, promotion) => {
                if (premoving) setPremoves([...premoves, { from, to, promotion }]);
                else play(from, to, promotion);
              }}
            >
              {paused ? (
                <div className="grid size-full place-items-center bg-black/55">
                  <button
                    type="button"
                    className={`px-8 shadow-xl ${playButtonClass}`}
                    onClick={() => setSince(performance.now())}
                  >
                    <Play size={18} className="fill-current" aria-hidden="true" />
                    Resume
                  </button>
                </div>
              ) : (
                asking === "over" &&
                game?.outcome &&
                rematch && (
                  <ChessEnd
                    game={game}
                    outcome={game.outcome}
                    onRematch={rematch}
                    onNewGame={close}
                    onReview={() => withEngine(() => reviewGame(game))}
                    onClose={() => setAsking(null)}
                  />
                )
              )}
            </ChessBoard>
            {player(bottom)}
          </div>
          <div className="pt-2.5">
            <button
              type="button"
              aria-label="Options"
              aria-haspopup="menu"
              data-tooltip="Options"
              className={iconButtonClass}
              onClick={({ currentTarget }) => setMenu(currentTarget.getBoundingClientRect())}
            >
              <Settings size={18} />
            </button>
            <button
              type="button"
              aria-label="Flip board"
              data-tooltip="Flip board (X)"
              className={iconButtonClass}
              onClick={() => setBottom(other)}
            >
              <ArrowUpDown size={18} />
            </button>
          </div>
        </div>
      </div>

      <aside
        aria-label="Game"
        className="my-3 mr-3 flex w-72 shrink-0 flex-col overflow-hidden rounded-xl bg-surface max-[900px]:w-60"
      >
        {game?.outcome && (
          <div role="tablist" aria-label="Chess" className="flex bg-black/25">
            {tabs.map(({ value, label, Icon }) => (
              <button
                key={value}
                type="button"
                role="tab"
                aria-selected={tab === value}
                className={`flex flex-1 flex-col items-center gap-1 py-2.5 text-xs font-semibold -outline-offset-2 ${
                  tab === value ? "bg-surface" : "text-muted hover:text-ink"
                }`}
                onClick={() => (value === "game" ? setTab(value) : close())}
              >
                <Icon size={20} strokeWidth={2.25} aria-hidden="true" />
                {label}
              </button>
            ))}
          </div>
        )}

        {game && tab === "game" && (
          <>
            <div className="border-b border-line px-4 py-3 text-sm">
              <p role="status" className="font-semibold">
                {game.outcome
                  ? describeOutcome(game.outcome, game)
                  : paused
                    ? "Paused"
                    : stuck
                      ? "The bot can't move"
                      : bot
                        ? bot.color === turn
                          ? `${names[turn]} is thinking`
                          : "Your move"
                        : `${names[turn]} to move`}
              </p>
              {playing && stuck && (
                <p role="alert" className="text-xs text-work-text">
                  {stuck}{" "}
                  <button
                    type="button"
                    className="font-semibold text-ink underline"
                    onClick={() => withEngine(() => setStuck(null))}
                  >
                    Try again
                  </button>
                </p>
              )}
              {grade && (
                <p className="text-xs">
                  {GRADE_TEXT[grade]}.
                  {better && ` Best was ${notateUci(game.moves.slice(0, ply - 1), better)}.`}
                </p>
              )}
              <p className="truncate text-xs text-muted">
                {[describeTime(game.base, game.increment), opening].filter(Boolean).join(", ")}
              </p>
            </div>
            {evaluations && (
              // In a low window, this scrolls so there is room for the moves.
              <div tabIndex={0} role="group" aria-label="Review" className="min-h-16 overflow-y-auto px-4 py-2">
                <ChessReview game={game} evaluations={evaluations} grades={grades} />
              </div>
            )}
            <ChessMoves
              moves={game.moves}
              spent={spent}
              grades={grades}
              ply={ply}
              onShow={view}
            />
            {playing ? (
              <div className="grid grid-cols-4 gap-1 p-3">
                {asking === "resign" ? (
                  confirm(
                    bot ? "Resign this game?" : `${names[turn]} resigns?`,
                    "Resign",
                    "Keep playing",
                    () => finish(resign(bot ? other(bot.color) : turn)),
                  )
                ) : asking === "draw" ? (
                  confirm(
                    `${names[turn]} offers a draw. Does ${names[other(turn)]} accept?`,
                    "Accept",
                    "Decline",
                    () => finish({ result: "1/2-1/2", reason: "agreement" }),
                  )
                ) : (
                  <>
                    {bot
                      ? action(
                          "Hint",
                          Lightbulb,
                          () => withEngine(giveHint),
                          !canMove || hinting,
                        )
                      : action("Draw", Handshake, () => setAsking("draw"), !count)}
                    {count
                      ? action("Resign", Flag, () => {
                          if (preferences.confirmResign) setAsking("resign");
                          else finish(resign(bot ? other(bot.color) : turn));
                        })
                      : action("Cancel", X, abort)}
                    {action("Undo", Undo2, takeBack, count < undone)}
                    {action("Pause", Pause, pause, since === null)}
                  </>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2 p-3">
                {!evaluations && !!count && (
                  <button
                    type="button"
                    disabled={reviewing !== null}
                    className={`col-span-full ${roomButtonClass}`}
                    onClick={() => withEngine(() => reviewGame(game))}
                  >
                    <ScanSearch size={17} aria-hidden="true" />
                    {reviewing?.id === game.id
                      ? `Reviewing, ${Math.floor(reviewing.part * 100)}%`
                      : "Review game"}
                  </button>
                )}
                <button
                  type="button"
                  className={roomButtonClass}
                  onClick={close}
                >
                  New game
                </button>
                <button type="button" className={roomButtonClass} onClick={rematch || undefined}>
                  Rematch
                </button>
              </div>
            )}
          </>
        )}
        {!game && (
          <div className="min-h-0 flex-1 overflow-y-auto p-4">
            <ChessSetup
              needsDownload={installed === false}
              defeated={defeated}
              onStart={start}
            />
          </div>
        )}
      </aside>

      {download && (
        <EngineDialog
          onReady={() => {
            setDownload(null);
            setInstalled(true);
            download();
          }}
          onClose={() => setDownload(null)}
        />
      )}
      {choosing && (
        <ChessSettings
          preferences={preferences}
          onChange={(changed) => setPreferences((current) => ({ ...current, ...changed }))}
          onClose={() => setChoosing(false)}
        />
      )}
      {menu && (
        <Menu
          label="Options"
          className="chess-room"
          anchor={menu} onClose={() => setMenu(null)}>
          <MenuItem
            label="Chess settings"
            Icon={Settings}
            onClick={() => {
              setMenu(null);
              setChoosing(true);
            }}
          />
          <MenuItem
            label="Sounds"
            Icon={Volume2}
            checked={preferences.sounds}
            onClick={() => setPreferences({ ...preferences, sounds: !preferences.sounds })}
          />
          {game && (
            <>
              <MenuSeparator />
              <MenuItem
                label="Copy as PGN"
                Icon={Copy}
                onClick={() => {
                  setMenu(null);
                  copyPgn();
                }}
              />
            </>
          )}
          {game?.outcome && (
            <MenuItem
              label="Delete game"
              Icon={Trash2}
              danger
              onClick={() => {
                setMenu(null);
                remove(game);
              }}
            />
          )}
        </Menu>
      )}
    </div>
  );
}
