import { EventEmitter } from "node:events";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres, { type Sql } from "postgres";
import { isIdempotentReadSql, isTransientConnectionError } from "./errors";
import * as schema from "./schema/index";

export type Database = ReturnType<typeof createDb>;

export type DbPoolEvents = {
  /**
   * Unexpected pool/connection failure.
   * Callers should attach this (or rely on the built-in no-op) so an 'error'
   * emit never becomes an unhandled EventEmitter exception.
   */
  error: (error: Error) => void;
  /** Fired when a pooled connection closes (idle, lifetime, or remote). */
  close: (connId: number) => void;
};

export type CreateDbOptions = {
  max?: number;
  /** Seconds to wait when establishing a connection (postgres.js). */
  connect_timeout?: number;
  /** Close idle pool connections after N seconds (Neon-friendly default: 20). */
  idle_timeout?: number;
  /** Recycle connections after N seconds (default: 30 minutes). */
  max_lifetime?: number;
  /**
   * TCP keepalive initial delay in seconds (postgres.js `keep_alive`).
   * Helps detect half-open sockets after Neon/pooler drops.
   */
  keep_alive?: number | null;
  /** Disable the one-shot read retry wrapper (tests). */
  disableReadRetry?: boolean;
  /** Optional listener for unexpected pool connection failures. */
  onPoolError?: (error: Error) => void;
  /** Called when a pooled connection closes (idle timeout, lifetime, or remote close). */
  onPoolClose?: (connId: number) => void;
};

const DEFAULTS = {
  max: 10,
  connect_timeout: 10,
  idle_timeout: 20,
  max_lifetime: 60 * 30,
  keep_alive: 30,
} as const;

const poolEmitters = new WeakMap<object, EventEmitter>();

/**
 * Attach handlers for pool close/error signals on a drizzle DB from `createDb`.
 * A default no-op 'error' listener is always registered so emitting 'error'
 * never crashes the process (same rule as node-pg `pool.on('error')`).
 */
export function onDbPoolEvent<K extends keyof DbPoolEvents>(
  db: Database,
  event: K,
  listener: DbPoolEvents[K],
): () => void {
  const client = (db as { $client?: object }).$client;
  const emitter = client ? poolEmitters.get(client) : undefined;
  if (!emitter) {
    return () => {};
  }
  emitter.on(event, listener);
  return () => {
    emitter.off(event, listener);
  };
}

/** Notify pool error listeners (used when a query surfaces a dead connection). */
export function emitDbPoolError(db: Database, error: Error): void {
  const client = (db as { $client?: object }).$client;
  const emitter = client ? poolEmitters.get(client) : undefined;
  emitter?.emit("error", error);
}

/**
 * Wrap postgres.js `unsafe` so a single dead-connection failure on an
 * idempotent read is retried once on a fresh pool connection.
 * Transaction clients from `begin()` are not wrapped; no write/tx retries.
 */
function wrapSqlForReadRetry(client: Sql): Sql {
  const originalUnsafe = client.unsafe.bind(client);

  const wrapPending = (query: string, run: () => any) => {
    const pending = run();
    if (!isIdempotentReadSql(query)) return pending;

    const retrying = (factory: () => PromiseLike<unknown>) =>
      Promise.resolve(factory()).catch((error) => {
        if (!isTransientConnectionError(error)) throw error;
        return factory();
      });

    return new Proxy(pending, {
      get(target, prop, receiver) {
        if (prop === "then") {
          return (onFulfilled?: unknown, onRejected?: unknown) =>
            retrying(() => Promise.resolve(run())).then(
              onFulfilled as (value: unknown) => unknown,
              onRejected as (reason: unknown) => unknown,
            );
        }
        if (prop === "catch") {
          return (onRejected?: unknown) =>
            retrying(() => Promise.resolve(run())).catch(
              onRejected as (reason: unknown) => unknown,
            );
        }
        if (prop === "finally") {
          return (onFinally?: unknown) =>
            retrying(() => Promise.resolve(run())).finally(onFinally as () => void);
        }
        if (prop === "values") {
          return (...args: unknown[]) => {
            const runValues = () => run().values(...args);
            return wrapPending(query, runValues);
          };
        }
        const value = Reflect.get(target, prop, receiver);
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
  };

  client.unsafe = ((query: string, params?: unknown, options?: unknown) =>
    wrapPending(query, () =>
      originalUnsafe(query, params as never, options as never),
    )) as typeof client.unsafe;

  return client;
}

export function createDb(connectionString: string, options?: CreateDbOptions) {
  const emitter = new EventEmitter();
  // Mirror node-pg Pool: always attach an 'error' listener so emits are handled.
  emitter.on("error", (error: Error) => {
    options?.onPoolError?.(error);
  });

  const client = postgres(connectionString, {
    max: options?.max ?? DEFAULTS.max,
    prepare: false,
    connect_timeout: options?.connect_timeout ?? DEFAULTS.connect_timeout,
    idle_timeout: options?.idle_timeout ?? DEFAULTS.idle_timeout,
    max_lifetime: options?.max_lifetime ?? DEFAULTS.max_lifetime,
    keep_alive: options?.keep_alive === undefined ? DEFAULTS.keep_alive : options.keep_alive,
    onclose: (connId) => {
      emitter.emit("close", connId);
      options?.onPoolClose?.(connId);
    },
  });

  poolEmitters.set(client, emitter);

  const sqlClient = options?.disableReadRetry ? client : wrapSqlForReadRetry(client);
  return drizzle(sqlClient, { schema });
}

export type DbTransaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

/**
 * Second wall for tenant isolation: assume least-privilege `gitzmo_app`
 * (FORCE RLS) and set the local GUC used by policies.
 * Call at the start of each org-scoped request transaction.
 * Migrations / webhook ingest may run as the table owner instead.
 */
export async function withOrgRls<T>(
  db: Database,
  orgId: string,
  fn: (tx: DbTransaction) => Promise<T>,
): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`set local role gitzmo_app`);
    await tx.execute(sql`select set_config('app.org_id', ${orgId}, true)`);
    return fn(tx);
  });
}
