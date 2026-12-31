import HourDial from "../components/HourDial";
import { PHASE_LABEL, pomodoroAt, upcoming, useNow } from "../lib/pomodoro";

const formatTime = (date: Date) =>
  date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

export default function PomodoroPage() {
  const now = useNow();
  const { phase, minute, timeLeft } = pomodoroAt(now);
  const next = upcoming(now, 4);

  return (
    <div className="flex min-h-full items-center justify-center gap-[clamp(2rem,6vw,5rem)]">
      <div className="w-[min(58%,calc(100vh-7rem),32rem)] shrink-0">
        <HourDial minute={minute}>
          <h1
            role="status"
            className={`font-display text-[clamp(1.125rem,2.4vw,1.5rem)] font-semibold ${
              phase === "work" ? "text-work-text" : "text-break-text"
            }`}
          >
            {PHASE_LABEL[phase]}
          </h1>
          <p className="font-display text-[clamp(3.25rem,8vw,5.75rem)] leading-none font-semibold tracking-tight tabular-nums">
            {timeLeft}
          </p>
          <p className="mt-2 text-sm text-muted">until {formatTime(next[0].startsAt)}</p>
        </HourDial>
      </div>

      <section aria-labelledby="up-next" className="w-48 shrink-0">
        <h2 id="up-next" className="font-semibold">
          Up next
        </h2>
        <ol className="mt-3 divide-y divide-line">
          {next.map(({ phase, startsAt, minutes }) => (
            <li key={startsAt.getTime()} className="flex items-center gap-3 py-3 text-sm">
              <span
                className={`h-8 w-1 rounded-full ${phase === "work" ? "bg-work" : "bg-break"}`}
              />
              <span>
                <span className="block font-medium">{PHASE_LABEL[phase]}</span>
                <span className="text-muted">{minutes} min</span>
              </span>
              <span className="ml-auto text-muted tabular-nums">{formatTime(startsAt)}</span>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
