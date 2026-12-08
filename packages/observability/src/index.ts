export type Logger = {
  info: (msg: string, fields?: Record<string, unknown>) => void;
  warn: (msg: string, fields?: Record<string, unknown>) => void;
  error: (msg: string, fields?: Record<string, unknown>) => void;
};

export function createConsoleLogger(service: string): Logger {
  const write =
    (level: "info" | "warn" | "error") => (msg: string, fields?: Record<string, unknown>) => {
      const line = JSON.stringify({
        level,
        service,
        msg,
        ...fields,
        time: new Date().toISOString(),
      });
      if (level === "error") console.error(line);
      else if (level === "warn") console.warn(line);
      else console.log(line);
    };

  return {
    info: write("info"),
    warn: write("warn"),
    error: write("error"),
  };
}
