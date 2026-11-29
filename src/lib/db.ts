import "server-only";
import postgres from "postgres";

/**
 * One shared Postgres connection pool.
 * - Every query uses tagged templates (sql`... ${value}`), which postgres.js sends
 *   as parameters, never string-concatenated — SQL injection is impossible by design.
 * - prepare:false keeps it compatible with Supabase's transaction pooler (port 6543),
 *   which is what you want on serverless hosting like Vercel.
 * - The pool is created lazily so `next build` works without a database.
 */
declare global {
  // eslint-disable-next-line no-var
  var __pu_sql: postgres.Sql | undefined;
}

function createPool(): postgres.Sql {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not configured");
  const isLocal = /localhost|127\.0\.0\.1|host=\/tmp/.test(url);
  return postgres(url, {
    ssl: isLocal ? false : "require",
    prepare: false,
    max: Number(process.env.DB_POOL_MAX ?? 5),
    idle_timeout: 20,
    connect_timeout: 15,
    onnotice: () => {},
  });
}

function pool(): postgres.Sql {
  if (!globalThis.__pu_sql) globalThis.__pu_sql = createPool();
  return globalThis.__pu_sql;
}

// A lazy proxy so modules can `import { sql }` and use it like the real thing.
export const sql = new Proxy(function () {} as unknown as postgres.Sql, {
  apply(_t, _this, args) {
    return (pool() as unknown as (...a: unknown[]) => unknown)(...args);
  },
  get(_t, prop) {
    const p = pool() as unknown as Record<string | symbol, unknown>;
    const v = p[prop];
    return typeof v === "function" ? (v as (...a: unknown[]) => unknown).bind(p) : v;
  },
});

/** Postgres error code helpers */
export const PG = {
  EXCLUSION_VIOLATION: "23P01", // overlap constraint fired
  UNIQUE_VIOLATION: "23505",
  FK_VIOLATION: "23503",
} as const;

export function pgCode(err: unknown): string | undefined {
  return typeof err === "object" && err !== null && "code" in err ? String((err as { code: unknown }).code) : undefined;
}
