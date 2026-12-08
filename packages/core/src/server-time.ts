/** Shared server clock payload for API + web. */
export type ServerTimePayload = {
  /** Server wall-clock as ISO-8601. */
  iso: string;
  /** IANA timezone when available (e.g. UTC). */
  timezone: string;
  /** Offset from UTC in minutes (Date.getTimezoneOffset inverted: east of UTC is positive). */
  offsetMinutes: number;
  /** Human offset label like UTC+00:00. */
  offsetLabel: string;
};

export function formatUtcOffsetLabel(offsetMinutes: number): string {
  const sign = offsetMinutes >= 0 ? "+" : "-";
  const abs = Math.abs(offsetMinutes);
  const hours = Math.floor(abs / 60)
    .toString()
    .padStart(2, "0");
  const minutes = (abs % 60).toString().padStart(2, "0");
  return `UTC${sign}${hours}:${minutes}`;
}

export function getServerTime(now: Date = new Date()): ServerTimePayload {
  // Node's getTimezoneOffset is minutes west of UTC; invert for a conventional signed offset.
  const offsetMinutes = -now.getTimezoneOffset();
  let timezone = "UTC";
  try {
    timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    timezone = "UTC";
  }
  return {
    iso: now.toISOString(),
    timezone,
    offsetMinutes,
    offsetLabel: formatUtcOffsetLabel(offsetMinutes),
  };
}
