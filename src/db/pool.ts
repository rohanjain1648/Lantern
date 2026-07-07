import pg from "pg";
import { getConfig } from "../config.js";
import { logger } from "../logger.js";

// Coerce BIGINT (OID 20) to JS number — safe for the money/budget magnitudes we store.
pg.types.setTypeParser(20, (v) => (v === null ? null : Number(v)));

let pool: pg.Pool | null = null;

export function getPool(): pg.Pool {
  if (!pool) {
    pool = new pg.Pool({
      connectionString: getConfig().databaseUrl,
      max: 10,
      idleTimeoutMillis: 30_000,
    });
    pool.on("error", (err) => logger.error({ err }, "postgres pool error"));
  }
  return pool;
}

export async function query<T extends pg.QueryResultRow = pg.QueryResultRow>(
  text: string,
  params: unknown[] = [],
): Promise<pg.QueryResult<T>> {
  const start = Date.now();
  const res = await getPool().query<T>(text, params as never[]);
  logger.debug({ ms: Date.now() - start, rows: res.rowCount }, "sql");
  return res;
}

export async function closePool(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = null;
  }
}
