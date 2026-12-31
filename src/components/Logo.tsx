interface Props {
  className?: string;
}

/** The Omnify symbol, in the cut for small sizes. The masters are in design/logo. */
export default function Logo({ className }: Props) {
  return (
    <svg viewBox="0 0 256 256" className={className} aria-hidden="true">
      <path fill="currentColor" d="M130 39.5A104 104 0 1 1 39.93 91.5L86.7 118.5A50 50 0 1 0 130 93.5Z" />
      <path fill="var(--break)" d="M21.93 60.32A104 104 0 0 1 112 8.32L112 62.32A50 50 0 0 0 68.7 87.32Z" />
    </svg>
  );
}
