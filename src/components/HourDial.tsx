import type { ReactNode } from "react";
import { SEGMENTS, type Phase } from "../lib/pomodoro";

const CENTER = 220;
const RADIUS = 154;
const RING = 34;
/** How far the breaks step out of the ring, like in the logo. */
const STEP = 16;
/** Space between two segments, in minutes. */
const GAP = 0.6;

const STROKE: Record<Phase, string> = { work: "stroke-work", break: "stroke-break" };

function point(minute: number, radius: number) {
  const angle = (minute / 60) * 2 * Math.PI;
  return { x: CENTER + radius * Math.sin(angle), y: CENTER - radius * Math.cos(angle) };
}

/** Moves a break out along its middle. */
function stepOut({ phase, start, end }: (typeof SEGMENTS)[number]) {
  if (phase === "work") return undefined;
  const { x, y } = point((start + end) / 2, STEP);
  return `translate(${x - CENTER} ${y - CENTER})`;
}

function arc(from: number, to: number) {
  const start = point(from, RADIUS);
  const end = point(to, RADIUS);
  return `M ${start.x} ${start.y} A ${RADIUS} ${RADIUS} 0 0 1 ${end.x} ${end.y}`;
}

interface Props {
  /** Minutes past the hour, with fractions. */
  minute: number;
  children: ReactNode;
}

/** The hour as a clock face. What is left of the current phase is drawn solid. */
export default function HourDial({ minute, children }: Props) {
  const inner = point(minute, RADIUS - RING / 2 - 7);
  const outer = point(minute, RADIUS + RING / 2 + 7);

  return (
    <div className="relative aspect-square w-full">
      <svg viewBox="0 0 440 440" aria-hidden="true" className="size-full">
        {SEGMENTS.map((segment) => {
          const { phase, start, end } = segment;
          const from = start + GAP / 2;
          const to = end - GAP / 2;
          const current = minute >= start && minute < end;
          const label = point(start, RADIUS + 49);
          return (
            <g key={start}>
              <g fill="none" strokeWidth={RING} transform={stepOut(segment)}>
                <path d={arc(from, to)} className={`${STROKE[phase]} opacity-25`} />
                {current && minute < to && (
                  <path d={arc(Math.max(from, minute), to)} className={STROKE[phase]} />
                )}
                {current && (
                  <line
                    x1={inner.x}
                    y1={inner.y}
                    x2={outer.x}
                    y2={outer.y}
                    strokeWidth={4}
                    strokeLinecap="round"
                    className="stroke-ink"
                  />
                )}
              </g>
              <text
                x={label.x}
                y={label.y}
                textAnchor="middle"
                dominantBaseline="central"
                className="fill-muted text-[17px] tabular-nums"
              >
                :{String(start).padStart(2, "0")}
              </text>
            </g>
          );
        })}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">{children}</div>
    </div>
  );
}
