/**
 * Structured, console-based logging (CLAUDE.md §10.2). No vendor in the MVP.
 * Server errors log a single structured line so they are greppable in Vercel logs.
 */
type LogFields = {
  scope: string;
  userId?: string;
  entityId?: string;
  message: string;
  stack?: string;
};

function emit(level: "info" | "warn" | "error", fields: LogFields) {
  const line = JSON.stringify({ level, ...fields });
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
}

export const log = {
  info: (fields: LogFields) => emit("info", fields),
  warn: (fields: LogFields) => emit("warn", fields),
  error: (fields: Omit<LogFields, "stack"> & { error?: unknown }) => {
    const { error, ...rest } = fields;
    const stack = error instanceof Error ? error.stack : undefined;
    emit("error", { ...rest, stack });
  },
};
