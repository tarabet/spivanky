"use client";

import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { EmptyFilterMessage, FilterChip, NoLyricsBadge, SongFilters, useSongFilter } from "@/components/SongFilters";
import type { SongListItem } from "@/lib/songs";
import { setVote } from "../actions";

type Props = {
  sessionId: number;
  songs: SongListItem[];
  counts: Record<number, number>;
  mine: number[];
  open: boolean;
};

export function VoteList({ sessionId, songs, counts: initialCounts, mine: initialMine, open }: Props) {
  const [counts, setCounts] = useState(initialCounts);
  const [mine, setMine] = useState(() => new Set(initialMine));
  const busy = useRef(new Set<number>()); // ref, not state: two quick taps can come before a re-render
  const [onlyMine, setOnlyMine] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const messageTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [leaving, setLeaving] = useState(false);
  const filter = useSongFilter(songs, null);
  const router = useRouter();

  // Next.js (cacheComponents) keeps this page mounted but hidden after navigating away, with
  // its state. So: take fresh server data when it arrives (a new visit renders new props),
  // and reset the "Saving…" button and the message when the page is hidden.
  const [serverData, setServerData] = useState({ initialCounts, initialMine });
  if (serverData.initialCounts !== initialCounts || serverData.initialMine !== initialMine) {
    setServerData({ initialCounts, initialMine });
    setCounts(initialCounts);
    setMine(new Set(initialMine));
  }

  useLayoutEffect(
    () => () => {
      setLeaving(false);
      setMessage(null);
    },
    [],
  );

  useEffect(() => () => clearTimeout(messageTimer.current), []);

  function showMessage(text: string) {
    setMessage(text);
    clearTimeout(messageTimer.current);
    messageTimer.current = setTimeout(() => setMessage(null), 5000);
  }

  function setMineHas(songId: number, on: boolean) {
    setMine((prev) => {
      const next = new Set(prev);
      if (on) next.add(songId);
      else next.delete(songId);
      return next;
    });
  }

  // Votes are saved as they are tapped; this button only ends the choice, like "Save".
  // It waits for votes still being sent, then goes back to the song list.
  async function done() {
    setLeaving(true);
    for (let i = 0; busy.current.size > 0 && i < 50; i++) await new Promise((r) => setTimeout(r, 100));
    router.push("/");
  }

  async function vote(songId: number, on: boolean) {
    // One request per song at a time, so quick taps cannot land in the wrong order.
    if (!open || busy.current.has(songId) || mine.has(songId) === on) return;
    const before = counts[songId] ?? 0;

    // Show the change at once; the server's answer replaces the guess.
    setMineHas(songId, on);
    setCounts((c) => ({ ...c, [songId]: Math.max(0, before + (on ? 1 : -1)) }));
    busy.current.add(songId);

    try {
      const result = await setVote(sessionId, songId, on);
      if (result.ok) {
        setMineHas(songId, result.voted);
        setCounts((c) => ({ ...c, [songId]: result.count }));
      } else {
        setMineHas(songId, !on);
        setCounts((c) => ({ ...c, [songId]: before }));
        showMessage(result.message);
      }
    } catch {
      setMineHas(songId, !on);
      setCounts((c) => ({ ...c, [songId]: before }));
      showMessage("Could not save the vote. Check your connection and try again.");
    } finally {
      busy.current.delete(songId);
    }
  }

  if (songs.length === 0) {
    return <p className="px-4 py-8 text-center text-zinc-500">No songs yet.</p>;
  }

  const visible = onlyMine ? filter.visible.filter((s) => mine.has(s.id)) : filter.visible;

  return (
    <>
      <SongFilters
        filter={filter}
        top={
          open && (
            <button
              type="button"
              onClick={done}
              disabled={leaving}
              className="mb-3 w-full rounded-xl bg-green-700 px-4 py-3 text-lg font-semibold text-white active:bg-green-800 disabled:opacity-60"
            >
              {leaving ? "Saving…" : mine.size > 0 ? `Save my votes (${mine.size})` : "Save my votes"}
            </button>
          )
        }
        extraChips={<FilterChip active={onlyMine} label="My votes" n={mine.size} onClick={() => setOnlyMine((v) => !v)} />}
      />

      {visible.length === 0 ? (
        <EmptyFilterMessage filter={filter}>
          {onlyMine && !filter.hasQuery ? (open ? "You haven’t voted for any songs yet." : "You didn’t vote for any songs.") : undefined}
        </EmptyFilterMessage>
      ) : (
        <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
          {visible.map((song) => (
            <li key={song.id}>
              <VoteRow
                song={song}
                count={counts[song.id] ?? 0}
                voted={mine.has(song.id)}
                open={open}
                onVote={() => vote(song.id, true)}
                onRemove={() => vote(song.id, false)}
              />
            </li>
          ))}
        </ul>
      )}

      {message && (
        <div
          role="alert"
          className="fixed inset-x-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-20 mx-auto max-w-md rounded-xl bg-red-700 px-4 py-3 text-center text-base text-white shadow-lg"
        >
          {message}
        </div>
      )}
    </>
  );
}

function VoteRow({
  song,
  count,
  voted,
  open,
  onVote,
  onRemove,
}: {
  song: SongListItem;
  count: number;
  voted: boolean;
  open: boolean;
  onVote: () => void;
  onRemove: () => void;
}) {
  const body = (
    <>
      <span
        aria-hidden="true"
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 text-lg font-bold ${
          voted
            ? "border-green-600 bg-green-600 text-white"
            : "border-zinc-300 text-transparent dark:border-zinc-600"
        } ${open ? "" : "opacity-60"}`}
      >
        ✓
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-lg font-semibold leading-snug">
          {song.title}
          {!song.hasLyrics && <NoLyricsBadge />}
        </span>
        <span className="block text-base text-zinc-600 dark:text-zinc-400">{song.artist}</span>
      </span>
      <span
        className={`min-w-8 shrink-0 text-right text-lg tabular-nums ${count ? "font-semibold" : "text-zinc-400 dark:text-zinc-600"}`}
        aria-label={`${count} ${count === 1 ? "vote" : "votes"}`}
      >
        {count}
      </span>
    </>
  );

  const rowClass = `flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left ${
    voted ? "bg-green-50 dark:bg-green-950/40" : ""
  }`;

  if (!open) return <div className={rowClass}>{body}</div>;

  // Voted: tapping the row does nothing; only the red cross removes the vote.
  if (voted) {
    return (
      <div className={`${rowClass} pr-2`}>
        {body}
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove my vote for ${song.title}`}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-red-600 text-xl font-bold text-white active:bg-red-700"
        >
          ✕
        </button>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={onVote}
      aria-label={`Vote for ${song.title}`}
      className={`${rowClass} active:bg-zinc-100 dark:active:bg-zinc-900`}
    >
      {body}
      {/* Same width as the cross, so the counts line up. */}
      <span aria-hidden="true" className="w-11 shrink-0" />
    </button>
  );
}
