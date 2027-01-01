import { useState } from "react";
import { ArrowLeft, Dumbbell, Eye } from "lucide-react";
import { CASES, TWO_LOOK_CASES, type Case, type Stage } from "../lib/cubeCases";
import type { CaseStatus } from "../lib/cubeProgress";
import { buttonClass, iconButtonClass, primaryButtonClass } from "./buttons";
import CaseDiagram from "./CaseDiagram";
import Choice from "./Choice";

export type CaseSet = "Two-look" | Stage;

const SETS: Record<CaseSet, { cases: Case[]; about: string }> = {
  "Two-look": {
    cases: TWO_LOOK_CASES,
    about: "Learn these 16 first. They solve every last layer, in up to four steps.",
  },
  F2L: {
    cases: CASES.filter(({ stage }) => stage === "F2L"),
    about: "How to put a pair in the slot at the front right. Try to understand them first.",
  },
  OLL: {
    cases: CASES.filter(({ stage }) => stage === "OLL"),
    about: "Makes the top yellow. Seen from above, with the yellow on the sides folded out.",
  },
  PLL: {
    cases: CASES.filter(({ stage }) => stage === "PLL"),
    about: "Finishes the cube. Seen from above. The arrows show where the pieces go.",
  },
};

const STATUS_LABEL = { new: "New", learning: "Learning", known: "Known" };

interface Props {
  set: CaseSet;
  /** The case that is open, or the list. */
  item: Case | null;
  /** The open case is being practiced, and its algorithm is hidden until asked for. */
  hidden: boolean;
  practicing: boolean;
  statuses: Record<string, CaseStatus>;
  onSet: (set: CaseSet) => void;
  onOpen: (item: Case | null) => void;
  onStatus: (item: Case, status: CaseStatus | null) => void;
  onPractice: (item: Case) => void;
  onReveal: () => void;
}

/** A random case to practice: the ones being learned, or else any. Never the same twice. */
function pick(cases: Case[], statuses: Props["statuses"], last: Case | null) {
  const learning = cases.filter(({ id }) => statuses[id] === "learning");
  const known = cases.filter(({ id }) => statuses[id]);
  const from = learning.length > 1 ? learning : known.length > 1 ? known : cases;
  const others = from.filter(({ id }) => id !== last?.id);
  return others[Math.floor(Math.random() * others.length)];
}

export default function CubeCases({
  set,
  item,
  hidden,
  practicing,
  statuses,
  onSet,
  onOpen,
  onStatus,
  onPractice,
  onReveal,
}: Props) {
  const { cases, about } = SETS[set];
  const known = cases.filter(({ id }) => statuses[id] === "known").length;
  const [showing, setShowing] = useState<"all" | CaseStatus>("all");

  if (item) {
    const next = (status: CaseStatus) => {
      onStatus(item, status);
      onPractice(pick(cases, { ...statuses, [item.id]: status }, item));
    };
    return (
      <div className="p-4">
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label="All cases"
            data-tooltip="All cases"
            className={iconButtonClass}
            onClick={() => onOpen(null)}
          >
            <ArrowLeft size={18} />
          </button>
          <span className="text-xs text-muted">{practicing ? "Practice" : item.group}</span>
        </div>
        <div className="px-2">
          <h2 className="mt-1 font-display text-xl font-semibold">
            {hidden ? "Which case is this?" : item.id}
          </h2>
          <div className="mx-auto my-4 size-36">
            <CaseDiagram item={item} />
          </div>
          {hidden ? (
            <>
              <p className="text-sm text-muted">
                Solve it by dragging the layers, or do the algorithm from memory on a real cube. Then
                check.
              </p>
              <button
                type="button"
                className={`mt-4 flex w-full items-center justify-center gap-2 ${primaryButtonClass}`}
                onClick={onReveal}
              >
                <Eye size={16} aria-hidden="true" />
                Show algorithm
              </button>
            </>
          ) : (
            <>
              <p className="text-center font-display text-lg leading-relaxed font-semibold select-text">
                {item.algorithm}
              </p>
              {practicing ? (
                <div className="mt-5 grid grid-cols-2 gap-2">
                  <button type="button" className={buttonClass} onClick={() => next("learning")}>
                    Not yet
                  </button>
                  <button
                    type="button"
                    className={primaryButtonClass}
                    onClick={() => next("known")}
                  >
                    I knew it
                  </button>
                </div>
              ) : (
                <div className="mt-5">
                  <Choice
                    label="How well you know it"
                    value={statuses[item.id] ?? "new"}
                    options={(["new", "learning", "known"] as const).map((value) => ({
                      value,
                      label: STATUS_LABEL[value],
                    }))}
                    onChange={(value) => onStatus(item, value === "new" ? null : value)}
                  />
                </div>
              )}
            </>
          )}
        </div>
      </div>
    );
  }

  const shown = cases.filter(({ id }) => showing === "all" || statuses[id] === showing);
  const groups = [...new Set(shown.map(({ group }) => group))];
  return (
    <div className="p-4">
      <Choice
        label="Cases"
        value={set}
        options={(Object.keys(SETS) as CaseSet[]).map((value) => ({ value, label: value }))}
        onChange={onSet}
      />
      <p className="mt-3 px-1 text-sm text-muted">{about}</p>
      <div className="mt-3 flex items-center gap-2 px-1">
        <div
          role="progressbar"
          aria-label="Cases you know"
          aria-valuemin={0}
          aria-valuenow={known}
          aria-valuemax={cases.length}
          className="h-1.5 flex-1 overflow-hidden rounded-full bg-chrome"
        >
          <div
            className="h-full rounded-full bg-ink"
            style={{ width: `${(known / cases.length) * 100}%` }}
          />
        </div>
        <span className="text-xs text-muted tabular-nums">
          {known} of {cases.length} known
        </span>
      </div>
      <button
        type="button"
        className={`mt-3 flex w-full items-center justify-center gap-2 ${buttonClass}`}
        onClick={() => onPractice(pick(cases, statuses, null))}
      >
        <Dumbbell size={16} aria-hidden="true" />
        Practice
      </button>
      <label className="mt-4 flex items-center justify-between px-1 text-sm text-muted">
        Show
        <select
          className="rounded-md border border-line bg-surface px-2 py-1 text-ink"
          value={showing}
          onChange={({ target }) => setShowing(target.value as typeof showing)}
        >
          <option value="all">All cases</option>
          <option value="learning">Learning</option>
          <option value="known">Known</option>
        </select>
      </label>
      {!shown.length && (
        <p className="py-8 text-center text-sm text-muted">
          Open a case and mark it as {STATUS_LABEL[showing as CaseStatus]} to see it here.
        </p>
      )}
      {groups.map((group) => (
        <section key={group} className="mt-4">
          <h3 className="px-1 text-sm font-medium">{group}</h3>
          <ul className="mt-2 grid grid-cols-3 gap-1.5">
            {shown
              .filter((other) => other.group === group)
              .map((other) => {
                const status = statuses[other.id];
                return (
                  <li key={other.id}>
                    <button
                      type="button"
                      aria-label={`${other.id}${status ? `, ${STATUS_LABEL[status]}` : ""}`}
                      className="relative flex w-full flex-col items-center gap-1 rounded-lg border border-line p-2 text-xs font-medium hover:bg-hover"
                      onClick={() => onOpen(other)}
                    >
                      <span className="size-16">
                        <CaseDiagram item={other} />
                      </span>
                      <span className="flex items-center gap-1">
                        {status && (
                          <span
                            aria-hidden="true"
                            className={`size-2 rounded-full border border-ink ${status === "known" ? "bg-ink" : ""}`}
                          />
                        )}
                        {other.id}
                      </span>
                    </button>
                  </li>
                );
              })}
          </ul>
        </section>
      ))}
    </div>
  );
}
