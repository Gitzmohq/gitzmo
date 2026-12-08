import { useEffect, useState } from "react";
import { fetchServerTime } from "#/lib/server-time.functions";

type ServerClock = {
  iso: string;
  timezone: string;
  offsetLabel: string;
};

export function ServerTimeBadge() {
  const [clock, setClock] = useState<ServerClock | null>(null);
  const [display, setDisplay] = useState<Date | null>(null);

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
        // Shell still works without the clock.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!clock) return;
    const timer = window.setInterval(() => {
      setDisplay((prev) => (prev ? new Date(prev.getTime() + 1000) : prev));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [clock]);

  if (!clock || !display) return null;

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
