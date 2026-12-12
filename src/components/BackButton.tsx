"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { MouseEvent } from "react";
import { FROM_LIST_KEY } from "@/lib/navigation";

export function BackButton() {
  const router = useRouter();

  function onClick(e: MouseEvent<HTMLAnchorElement>) {
    let fromList = false;
    try {
      fromList = sessionStorage.getItem(FROM_LIST_KEY) === "1";
    } catch {}
    if (fromList && window.history.length > 1) {
      e.preventDefault();
      router.back();
    }
  }

  return (
    <Link
      href="/"
      onClick={onClick}
      className="-ml-2 flex h-11 items-center gap-1 rounded-lg px-3 text-lg font-medium active:bg-zinc-200 dark:active:bg-zinc-800"
    >
      <span aria-hidden="true">←</span> Back
    </Link>
  );
}
