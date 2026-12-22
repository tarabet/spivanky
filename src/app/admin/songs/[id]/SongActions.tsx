"use client";

import type { FormEvent } from "react";

type Action = () => Promise<void>;

function confirmed(message: string) {
  return (e: FormEvent<HTMLFormElement>) => {
    if (!window.confirm(message)) e.preventDefault();
  };
}

const buttonClass = "rounded-lg border px-4 py-2.5 text-sm font-medium";

export function SongActions({
  canMarkReviewed,
  markReviewed,
  refetch,
  remove,
  label,
  votes,
}: {
  canMarkReviewed: boolean;
  markReviewed: Action;
  refetch: Action;
  remove: Action;
  label: string;
  votes: number;
}) {
  const deleteText =
    votes > 0
      ? `“${label}” has ${votes} ${votes === 1 ? "vote" : "votes"}. Deleting it deletes them too. To keep them, cancel and use “Merge into another song” instead.\n\nDelete it for good?`
      : `Delete “${label}” for good?`;
  return (
    <div className="flex flex-wrap gap-3">
      {canMarkReviewed && (
        <form action={markReviewed}>
          <button className={`${buttonClass} border-green-600 text-green-800 dark:text-green-300`}>Mark reviewed</button>
        </form>
      )}
      <form action={refetch} onSubmit={confirmed(`Clear the lyrics of “${label}” and queue it for the lyrics script?`)}>
        <button className={`${buttonClass} border-zinc-400`}>Re-fetch</button>
      </form>
      <form action={remove} onSubmit={confirmed(deleteText)}>
        <button className={`${buttonClass} border-red-600 text-red-700 dark:text-red-400`}>Delete</button>
      </form>
    </div>
  );
}
