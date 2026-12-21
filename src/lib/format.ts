const relative = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" })
const sameYear = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
})
const otherYear = new Intl.DateTimeFormat(undefined, {
  year: "numeric",
  month: "short",
  day: "numeric",
})
const clock = new Intl.DateTimeFormat(undefined, {
  hour: "numeric",
  minute: "2-digit",
})

/** "just now", "5 minutes ago", "3:41 PM", "Dec 12" or "Dec 12, 2025". */
export function formatEdited(timestamp: number, now = Date.now()): string {
  const seconds = Math.round((now - timestamp) / 1000)
  if (seconds < 45) return "just now"
  if (seconds < 3600) return relative.format(-Math.round(seconds / 60), "minute")

  const date = new Date(timestamp)
  const today = new Date(now)
  if (date.toDateString() === today.toDateString()) return clock.format(date)
  return date.getFullYear() === today.getFullYear()
    ? sameYear.format(date)
    : otherYear.format(date)
}
