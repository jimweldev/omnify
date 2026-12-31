import type { Reply } from "../lib/daily";

/** How a request went, after a manual run or a test. */
export default function ReplyView({ number, reply }: { number: number; reply: Reply }) {
  return (
    <div className="mt-3 text-sm select-text">
      <p className={reply.ok ? "text-muted" : "text-work-text"}>
        Request {number}: {reply.message}
      </p>
      {reply.body && (
        <pre className="mt-1.5 max-h-40 overflow-y-auto rounded-lg bg-chrome px-3 py-2 text-xs wrap-anywhere whitespace-pre-wrap">
          {reply.body}
        </pre>
      )}
    </div>
  );
}
