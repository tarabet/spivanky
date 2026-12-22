import type { SessionStatus } from "@/lib/sessions";

const styles: Record<SessionStatus["kind"], string> = {
  open: "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-100",
  later: "bg-sky-100 text-sky-800 dark:bg-sky-900 dark:text-sky-100",
  closed: "bg-amber-100 text-amber-900 dark:bg-amber-900 dark:text-amber-100",
  past: "bg-zinc-200 text-zinc-800 dark:bg-zinc-700 dark:text-zinc-100",
};

export function SessionStatusBadge({ status }: { status: SessionStatus }) {
  return (
    <span className={`inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${styles[status.kind]}`}>
      {status.kind}
    </span>
  );
}
