import Link from "next/link";

/** Header button back to the song list (home screen), for the session and admin pages. */
export function HomeButton() {
  return (
    <Link
      href="/"
      className="flex h-11 shrink-0 items-center gap-1.5 rounded-lg border border-zinc-300 px-3 text-base font-medium active:bg-zinc-200 dark:border-zinc-700 dark:active:bg-zinc-800"
    >
      <span aria-hidden="true">⌂</span> Home
    </Link>
  );
}
