import { formatUtcOffsetLabel } from "@gitzmo/core";
import { useEffect, useState } from "react";
import { fetchServerTime } from "#/lib/server-time.functions";

type ServerClock = {
  iso: string;
  timezone: string;
  offsetLabel: string;
};

function clientClock(now = new Date()): ServerClock {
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
    offsetLabel: formatUtcOffsetLabel(offsetMinutes),
  };
}

export function ServerTimeBadge() {
  const [clock, setClock] = useState<ServerClock>(() => clientClock());
  const [display, setDisplay] = useState<Date>(() => new Date());

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const payload = await fetchServerTime();
        if (cancelled) return;
        setClock({
          iso: payload.iso,
          timezone: payload.timezone,
          offsetLabel: payload.offsetLabel,
        });
        setDisplay(new Date(payload.iso));
      } catch {
        // Keep the client clock visible if the server endpoint is unavailable.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setDisplay((prev) => new Date(prev.getTime() + 1000));
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const formatted = new Intl.DateTimeFormat("en-US", {
    timeZone: clock.timezone,
    timeStyle: "medium",
    hour12: false,
  }).format(display);

  return (
    <div className="server-time-badge" aria-live="off" title={`Server time (${clock.timezone})`}>
      <span className="server-time-label">
        <span className="server-time-prefix">Server Time:</span>{" "}
        <span className="server-time-value tabular-nums">{formatted}</span>
      </span>
      <span className="server-time-tz">
        {clock.timezone} | {clock.offsetLabel}
      </span>
    </div>
  );
}
