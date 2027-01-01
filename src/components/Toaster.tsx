import type { CSSProperties } from "react";
import { Toaster as Sonner } from "sonner";
import type { Settings } from "../lib/settings";

const COLORS = {
  "--normal-bg": "var(--surface)",
  "--normal-text": "var(--ink)",
  "--normal-border": "var(--line)",
  fontFamily: "inherit",
} as CSSProperties;

/** Shows toasts in Omnify's colors. Must be outside the part of the app that dialogs block. */
export default function Toaster({ theme }: { theme: Settings["theme"] }) {
  return <Sonner theme={theme} position="bottom-right" closeButton style={COLORS} />;
}
