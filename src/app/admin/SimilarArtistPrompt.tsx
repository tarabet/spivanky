/**
 * Shown when the server held a save because an existing artist looks like the same one.
 * Both buttons submit the surrounding form again; artistChoice tells the server what to do.
 */
export function SimilarArtistPrompt({ message, similar, typed }: { message: string; similar: string; typed: string }) {
  return (
    <div role="alert" className="space-y-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100">
      <p>{message}</p>
      <div className="flex flex-wrap gap-2">
        <button type="submit" name="artistChoice" value="use" className="rounded-lg bg-amber-900 px-4 py-2.5 font-medium text-white dark:bg-amber-100 dark:text-amber-950">
          Use “{similar}”
        </button>
        <button type="submit" name="artistChoice" value="keep" className="rounded-lg border border-amber-900 px-4 py-2.5 font-medium dark:border-amber-100">
          Keep “{typed}”
        </button>
      </div>
    </div>
  );
}
