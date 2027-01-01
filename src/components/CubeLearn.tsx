import { ArrowLeft, ArrowRight, Check, Play } from "lucide-react";
import { caseOf, type Case } from "../lib/cubeCases";
import { LESSONS, type Block, type Demo } from "../lib/cubeLessons";
import { buttonClass, iconButtonClass, primaryButtonClass } from "./buttons";
import CaseDiagram from "./CaseDiagram";

interface Props {
  /** The lesson that is open, or the list of lessons. */
  lessonId: string | null;
  done: string[];
  onOpen: (id: string | null) => void;
  onDone: (id: string, done: boolean) => void;
  onDemo: (demo: Demo) => void;
  onCase: (item: Case) => void;
  onMove: (move: string) => void;
}

export default function CubeLearn({
  lessonId,
  done,
  onOpen,
  onDone,
  onDemo,
  onCase,
  onMove,
}: Props) {
  const index = LESSONS.findIndex(({ id }) => id === lessonId);
  const lesson = LESSONS[index];

  if (!lesson) {
    const next = LESSONS.find(({ id }) => !done.includes(id));
    return (
      <div className="p-4">
        <p className="px-2 text-sm text-muted">
          CFOP is the method most fast solvers use. Take the lessons in order, and try each step on a
          real cube too.
        </p>
        <ol className="mt-3 space-y-1">
          {LESSONS.map(({ id, title, summary }, number) => (
            <li key={id}>
              <button
                type="button"
                aria-label={`${title}${done.includes(id) ? ", done" : ""}`}
                className={`flex w-full items-center gap-3 rounded-lg border px-3 py-2.5 text-left hover:bg-hover ${
                  id === next?.id ? "border-line-strong" : "border-transparent"
                }`}
                onClick={() => onOpen(id)}
              >
                <span
                  aria-hidden="true"
                  className={`grid size-7 shrink-0 place-items-center rounded-full text-sm font-semibold ${
                    done.includes(id) ? "bg-ink text-surface" : "bg-chrome text-muted"
                  }`}
                >
                  {done.includes(id) ? <Check size={15} strokeWidth={2.5} /> : number + 1}
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-medium">{title}</span>
                  <span className="block text-xs text-muted">{summary}</span>
                </span>
              </button>
            </li>
          ))}
        </ol>
      </div>
    );
  }

  const following = LESSONS[index + 1];

  function render(block: Block, key: number) {
    if ("text" in block) return <p key={key}>{block.text}</p>;
    if ("heading" in block) {
      return (
        <h3 key={key} className="pt-2 font-display text-base font-semibold">
          {block.heading}
        </h3>
      );
    }
    if ("list" in block) {
      return (
        <ul key={key} className="list-disc space-y-1.5 pl-5 marker:text-muted">
          {block.list.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      );
    }
    if ("demo" in block) {
      return (
        <button
          key={key}
          type="button"
          className={`flex w-full items-center gap-2.5 text-left ${buttonClass}`}
          onClick={() => onDemo(block.demo)}
        >
          <Play size={14} className="shrink-0 fill-current" aria-hidden="true" />
          {block.demo.label}
        </button>
      );
    }
    if ("moves" in block) {
      return (
        <div key={key} className="grid grid-cols-6 gap-1.5">
          {block.moves.map((move) => (
            <button
              key={move}
              type="button"
              className="rounded-md border border-line py-1.5 font-display font-semibold hover:bg-hover"
              onClick={() => onMove(move)}
            >
              {move}
            </button>
          ))}
        </div>
      );
    }
    return (
      <ul key={key} className="grid grid-cols-3 gap-1.5">
        {block.cases.map((id) => {
          const item = caseOf(id);
          return (
            <li key={id}>
              <button
                type="button"
                className="flex w-full flex-col items-center gap-1 rounded-lg border border-line p-2 text-xs font-medium hover:bg-hover"
                onClick={() => onCase(item)}
              >
                <span className="size-16">
                  <CaseDiagram item={item} />
                </span>
                {id}
              </button>
            </li>
          );
        })}
      </ul>
    );
  }

  return (
    <article className="p-4" key={lesson.id}>
      <div className="flex items-center gap-1">
        <button
          type="button"
          aria-label="All lessons"
          data-tooltip="All lessons"
          className={iconButtonClass}
          onClick={() => onOpen(null)}
        >
          <ArrowLeft size={18} />
        </button>
        <span className="text-xs text-muted">
          Lesson {index + 1} of {LESSONS.length}
        </span>
      </div>
      <div className="px-2">
        <h2 className="mt-1 font-display text-xl font-semibold">{lesson.title}</h2>
        <div className="mt-3 space-y-3 text-sm leading-relaxed">{lesson.blocks.map(render)}</div>
        <button
          type="button"
          className={`mt-6 flex w-full items-center justify-center gap-2 ${primaryButtonClass}`}
          onClick={() => {
            onDone(lesson.id, true);
            onOpen(following?.id ?? null);
          }}
        >
          {following ? `Done, next: ${following.title}` : "Done"}
          {following && <ArrowRight size={16} aria-hidden="true" />}
        </button>
        {done.includes(lesson.id) && (
          <button
            type="button"
            className="mt-2 w-full rounded-lg py-2 text-sm text-muted hover:text-ink"
            onClick={() => onDone(lesson.id, false)}
          >
            Mark as not done
          </button>
        )}
      </div>
    </article>
  );
}
