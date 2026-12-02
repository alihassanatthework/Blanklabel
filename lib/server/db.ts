import "server-only";
import { Pool } from "pg";
import { MIGRATIONS } from "./migrations";

export interface QueryResult<T> {
  rows: T[];
  rowCount: number;
}
export interface Queryable {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<QueryResult<T>>;
  /** Run several statements (migrations). No parameters. */
  exec(sql: string): Promise<void>;
}
export interface Db extends Queryable {
  tx<T>(fn: (tx: Queryable) => Promise<T>): Promise<T>;
  kind: "pg" | "pglite";
}

interface Holder {
  ready?: Promise<Db>;
}
const g = globalThis as unknown as { __bl_db?: Holder };
const holder: Holder = (g.__bl_db ??= {});

async function connect(): Promise<Db> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const pool = new Pool({ connectionString: url, max: 10 });
    const wrap = (c: { query: (s: string, p?: unknown[]) => Promise<{ rows: unknown[]; rowCount: number | null }> }): Queryable => ({
      async query<T>(sql: string, params?: unknown[]) {
        const r = await c.query(sql, params);
        return { rows: r.rows as T[], rowCount: r.rowCount ?? 0 };
      },
      async exec(sql: string) {
        await c.query(sql);
      },
    });
    return {
      kind: "pg",
      ...wrap(pool),
      async tx(fn) {
        const client = await pool.connect();
        try {
          await client.query("BEGIN");
          const out = await fn(wrap(client));
          await client.query("COMMIT");
          return out;
        } catch (e) {
          await client.query("ROLLBACK").catch(() => {});
          throw e;
        } finally {
          client.release();
        }
      },
    };
  }
  if (process.env.NODE_ENV === "production" && process.env.NEXT_PHASE !== "phase-production-build") {
    throw new Error("DATABASE_URL is required in production");
  }
  // Dev/test/build fallback: embedded in-memory Postgres (data is lost on restart).
  const { PGlite } = await import("@electric-sql/pglite");
  const lite = new PGlite();
  const wrap = (c: {
    query: (s: string, p?: unknown[]) => Promise<{ rows: unknown[]; affectedRows?: number }>;
    exec: (s: string) => Promise<unknown>;
  }): Queryable => ({
    async query<T>(sql: string, params?: unknown[]) {
      const r = await c.query(sql, params);
      return { rows: r.rows as T[], rowCount: r.affectedRows ?? r.rows.length };
    },
    async exec(sql: string) {
      await c.exec(sql);
    },
  });
  return {
    kind: "pglite",
    ...wrap(lite),
    tx: (fn) => lite.transaction((t) => fn(wrap(t as never))),
  };
}

async function init(): Promise<Db> {
  const db = await connect();
  // Serialise migrations across processes (pg only).
  await db.query("create table if not exists schema_migrations (id int primary key, applied_at timestamptz not null default now())");
  await db.tx(async (t) => {
    if (db.kind === "pg") await t.query("select pg_advisory_xact_lock(727274)");
    const done = new Set((await t.query<{ id: number }>("select id from schema_migrations")).rows.map((r) => r.id));
    for (const [i, sql] of MIGRATIONS.entries()) {
      if (done.has(i + 1)) continue;
      await t.exec(sql);
      await t.query("insert into schema_migrations(id) values($1)", [i + 1]);
    }
  });
  const { seedIfEmpty } = await import("./seed");
  await seedIfEmpty(db);
  return db;
}

/** Shared, migrated and seeded database handle. */
export function getDb(): Promise<Db> {
  if (!holder.ready) {
    holder.ready = init().catch((e) => {
      holder.ready = undefined;
      throw e;
    });
  }
  return holder.ready;
}
