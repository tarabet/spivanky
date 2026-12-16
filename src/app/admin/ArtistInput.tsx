"use client";

import { type KeyboardEvent, type Ref, useId, useMemo, useState } from "react";
import { type ArtistOption, artistKey, suggestArtists } from "@/lib/artists";

/**
 * Artist field with a dropdown of existing artists that match what is typed.
 * The whole list (a few hundred names at most) comes with the page; filtering runs here.
 * Keyboard: ↑/↓ move, Enter picks, Esc closes. Touch/mouse: tap a name.
 */
export function ArtistInput({
  name = "artist",
  artists,
  value,
  onChange,
  inputRef,
  className,
}: {
  name?: string;
  artists: ArtistOption[];
  value: string;
  onChange: (value: string) => void;
  inputRef?: Ref<HTMLInputElement>;
  className: string;
}) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);

  const suggestions = useMemo(() => {
    const found = suggestArtists(value, artists);
    // Nothing to suggest when the field already holds exactly one artist's name.
    return found.length === 1 && found[0].name === value.trim() ? [] : found;
  }, [value, artists]);
  const shown = open && suggestions.length > 0;
  const exact = artists.some((a) => artistKey(a.name) === artistKey(value) && artistKey(value) !== "");

  function pick(name: string) {
    onChange(name);
    setOpen(false);
    setActive(-1);
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      if (!suggestions.length) return;
      e.preventDefault();
      setOpen(true);
      const n = suggestions.length;
      setActive((i) => (e.key === "ArrowDown" ? (i + 1) % n : i <= 0 ? n - 1 : i - 1));
    } else if (e.key === "Enter" && shown && active >= 0 && active < suggestions.length) {
      e.preventDefault(); // pick the name, do not submit the form yet
      pick(suggestions[active].name);
    } else if (e.key === "Escape" && shown) {
      e.preventDefault();
      setOpen(false);
      setActive(-1);
    }
  }

  return (
    <div className="relative">
      <input
        suppressHydrationWarning
        ref={inputRef}
        name={name}
        required
        maxLength={200}
        autoComplete="off"
        role="combobox"
        aria-expanded={shown}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={shown && active >= 0 && active < suggestions.length ? `${listId}-${active}` : undefined}
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
          setActive(-1);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
        className={className}
      />
      {value.trim() && !exact && !shown && (
        <span className="mt-1 block text-xs text-zinc-500">New artist</span>
      )}
      {shown && (
        <ul
          id={listId}
          role="listbox"
          aria-label="Existing artists"
          className="absolute z-20 mt-1 max-h-72 w-full overflow-y-auto rounded-lg border border-zinc-300 bg-white py-1 shadow-lg dark:border-zinc-700 dark:bg-zinc-900"
        >
          {suggestions.map((a, i) => (
            <li
              key={a.name}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              // mousedown, not click: picking must happen before the input loses focus.
              onMouseDown={(e) => {
                e.preventDefault();
                pick(a.name);
              }}
              onMouseEnter={() => setActive(i)}
              className={`flex min-h-11 cursor-pointer items-center justify-between gap-3 px-3 py-2 text-base ${
                i === active ? "bg-zinc-100 dark:bg-zinc-800" : ""
              }`}
            >
              <span className="truncate">{a.name}</span>
              <span className="shrink-0 text-xs text-zinc-500">
                {a.songs} {a.songs === 1 ? "song" : "songs"}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
