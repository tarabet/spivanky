// Display helpers for session dates ("YYYY-MM-DD"). Pure: safe in server and client code.

function toDate(day: string): Date {
  return new Date(`${day}T12:00:00Z`); // midday UTC: the same calendar day in any time zone
}

/** "Wednesday 24 December" (year added when it is not `thisYear`). */
export function formatSessionDate(day: string, thisYear?: string): string {
  const withYear = thisYear !== undefined && !day.startsWith(thisYear);
  return toDate(day).toLocaleDateString("en-GB", {
    timeZone: "UTC",
    weekday: "long",
    day: "numeric",
    month: "long",
    ...(withYear ? { year: "numeric" } : {}),
  });
}

/** "24 December" (year added when it is not `thisYear`). */
export function formatShortDate(day: string, thisYear?: string): string {
  const withYear = thisYear !== undefined && !day.startsWith(thisYear);
  return toDate(day).toLocaleDateString("en-GB", {
    timeZone: "UTC",
    day: "numeric",
    month: "long",
    ...(withYear ? { year: "numeric" } : {}),
  });
}

/** The session's heading: its title, or the date. */
export function sessionHeading(session: { title: string | null; date: string }, thisYear?: string): string {
  return session.title?.trim() || formatSessionDate(session.date, thisYear);
}
