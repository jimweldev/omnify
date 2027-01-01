import type { ReactNode } from "react";
import { ANIMATIONS, BOARDS, METHODS, type Preferences } from "../lib/chessPreferences";
import { playSound } from "../lib/chessSounds";
import { buttonClass } from "./buttons";
import Choice from "./Choice";
import Dialog from "./Dialog";
import Switch from "./Switch";
import VolumeSlider from "./VolumeSlider";

interface Props {
  preferences: Preferences;
  onChange: (changed: Partial<Preferences>) => void;
  onClose: () => void;
}

type SwitchKey = {
  [Key in keyof Preferences]: Preferences[Key] extends boolean ? Key : never;
}[keyof Preferences];

const Row = ({ title, text, children }: { title: string; text?: string; children: ReactNode }) => (
  <div className="flex min-h-12 items-center justify-between gap-4 py-2">
    <div>
      <p className="text-sm font-medium">{title}</p>
      {text && <p className="text-xs text-muted">{text}</p>}
    </div>
    <div className="flex shrink-0 items-center gap-2">{children}</div>
  </div>
);
const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section>
    <h3 className="mb-1 font-display text-base font-semibold">{title}</h3>
    <div className="divide-y divide-line">{children}</div>
  </section>
);

/** Changes are used and saved right away. */
export default function ChessSettings({ preferences, onChange, onClose }: Props) {
  const toggle = (key: SwitchKey, title: string, text?: string) => (
    <Row title={title} text={text}>
      <Switch
        label={title}
        checked={preferences[key]}
        onChange={(checked) => onChange({ [key]: checked })}
      />
    </Row>
  );

  return (
    <Dialog title="Chess settings" atTop onClose={onClose}>
      {/* Focusing anything further down would scroll there. */}
      <div data-autofocus tabIndex={-1} className="outline-none" />
      <div className="space-y-6 px-6 pb-6">
        <Section title="Board">
          <div role="radiogroup" aria-label="Board" className="grid grid-cols-6 gap-2 py-2">
            {BOARDS.map(({ value, label }) => (
              <label
                key={value}
                className="relative rounded-md p-1 text-center text-xs font-medium text-muted hover:bg-hover has-checked:text-ink has-checked:outline-2 has-checked:outline-ink has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink"
              >
                <input
                  type="radio"
                  name="chess-board"
                  className="sr-only"
                  checked={preferences.board === value}
                  onChange={() => onChange({ board: value })}
                />
                <span
                  data-board={value}
                  aria-hidden="true"
                  className="chess-board mb-1 block aspect-square rounded-[4px] bg-[conic-gradient(var(--square-dark)_25%,var(--square-light)_0_50%,var(--square-dark)_0_75%,var(--square-light)_0)]"
                />
                {label}
              </label>
            ))}
          </div>
          {toggle("coordinates", "Coordinates", "Letters and numbers on the edge of the board")}
          {toggle("highlights", "Highlight moves", "Colors the last move and the chosen piece")}
          {toggle("targets", "Show legal moves", "Dots where the chosen piece can go")}
          <Row title="Piece animation">
            <Choice
              label="Piece animation"
              value={preferences.animation}
              options={ANIMATIONS}
              onChange={(animation) => onChange({ animation })}
            />
          </Row>
          {toggle("whiteBelow", "White always at the bottom", "Even when you play Black")}
          {toggle("turns", "Turn board after each move", "When two people play")}
        </Section>

        <Section title="Playing">
          <Row title="Move pieces by">
            <Choice
              label="Move pieces by"
              value={preferences.method}
              options={METHODS}
              onChange={(method) => onChange({ method })}
            />
          </Row>
          {toggle(
            "premoves",
            "Premoves",
            "Move while a bot is thinking. Right-click or press Escape to cancel",
          )}
          {toggle("botChat", "Bot chat", "Bots talk during the game")}
          {toggle("autoQueen", "Always promote to a queen", "Turn off to choose the piece")}
          {toggle("confirmResign", "Ask before resigning")}
        </Section>

        <Section title="Sounds">
          {toggle("sounds", "Sounds")}
          <Row title="Volume">
            <VolumeSlider
              label="Chess volume"
              value={preferences.volume}
              onCommit={(volume) => {
                onChange({ volume });
                if (preferences.sounds) playSound("move", volume);
              }}
            />
          </Row>
          {toggle("lowTime", "Low time warning", "When you have 10 seconds left")}
        </Section>

        <Section title="Game review">
          {toggle("evaluationBar", "Evaluation bar")}
          {toggle("bestMoves", "Best move arrows")}
        </Section>

        <button type="button" className={buttonClass} onClick={onClose}>
          Done
        </button>
      </div>
    </Dialog>
  );
}
