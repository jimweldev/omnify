import type { ReactNode } from "react";
import { SEGMENTS, type Phase } from "../lib/pomodoro";

const CENTER = 220;
const RADIUS = 168;
const RING = 20;
/** Space between two segments, in minutes. */
const GAP = 0.8;

const STROKE: Record<Phase, string> = { work: "stroke-work", break: "stroke-break" };

function point(minute: number, radius: number) {
  const angle = (minute / 60) * 2 * Math.PI;
  return { x: CENTER + radius * Math.sin(angle), y: CENTER - radius * Math.cos(angle) };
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
        {SEGMENTS.map(({ phase, start, end }) => {
          const from = start + GAP / 2;
          const to = end - GAP / 2;
          const current = minute >= start && minute < end;
          const label = point(start, RADIUS + 34);
          return (
            <g key={start} fill="none" strokeWidth={RING}>
              <path d={arc(from, to)} className={`${STROKE[phase]} opacity-25`} />
              {current && minute < to && (
                <path d={arc(Math.max(from, minute), to)} className={STROKE[phase]} />
              )}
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
        <line
          x1={inner.x}
          y1={inner.y}
          x2={outer.x}
          y2={outer.y}
          strokeWidth={4}
          strokeLinecap="round"
          className="stroke-ink"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">{children}</div>
    </div>
  );
}
