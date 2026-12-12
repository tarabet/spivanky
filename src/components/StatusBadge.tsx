import type { LyricsStatus } from "@/db/schema";

const styles: Record<LyricsStatus, string> = {
  pending: "bg-zinc-200 text-zinc-800 dark:bg-zinc-700 dark:text-zinc-100",
  found: "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-100",
  needs_review: "bg-amber-100 text-amber-900 dark:bg-amber-900 dark:text-amber-100",
  not_found: "bg-orange-100 text-orange-900 dark:bg-orange-900 dark:text-orange-100",
  error: "bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-100",
  manual: "bg-sky-100 text-sky-800 dark:bg-sky-900 dark:text-sky-100",
};

export function StatusBadge({ status }: { status: LyricsStatus }) {
  return (
    <span className={`inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${styles[status]}`}>
      {status.replace("_", " ")}
    </span>
  );
}
