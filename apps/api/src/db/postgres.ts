import pg from "pg";

export type RequestLogEntry = {
  method: string;
  path: string;
  statusCode: number | null;
  durationMs: number | null;
  origin: string | null;
  ip: string | null;
  userAgent: string | null;
};

let pool: pg.Pool | null = null;

/** Lazily created pool from DATABASE_URL. Returns null when DATABASE_URL is unset. */
export function getPool(): pg.Pool | null {
  if (pool) return pool;
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) return null;
  pool = new pg.Pool({
    connectionString,
    ssl: { rejectUnauthorized: false },
    max: 5,
    connectionTimeoutMillis: 5000,
  });
  // Idle client errors would otherwise surface as uncaught exceptions.
  pool.on("error", (err) => {
    console.error("postgres pool error:", err instanceof Error ? err.message : err);
  });
  return pool;
}

/** Creates the api_request_logs table if needed. No-op without DATABASE_URL. Throws on failure. */
export async function initLogTable(): Promise<void> {
  const db = getPool();
  if (!db) return;
  await db.query(
    `CREATE TABLE IF NOT EXISTS api_request_logs (
      id BIGSERIAL PRIMARY KEY,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      method TEXT NOT NULL,
      path TEXT NOT NULL,
      status_code INTEGER,
      duration_ms INTEGER,
      origin TEXT,
      ip TEXT,
      user_agent TEXT
    )`,
  );
}

/** Inserts one request log row. Never throws. */
export async function insertRequestLog(entry: RequestLogEntry): Promise<void> {
  try {
    const db = getPool();
    if (!db) return;
    await db.query(
      `INSERT INTO api_request_logs (method, path, status_code, duration_ms, origin, ip, user_agent)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [entry.method, entry.path, entry.statusCode, entry.durationMs, entry.origin, entry.ip, entry.userAgent],
    );
  } catch (err) {
    console.error("failed to insert api_request_logs row:", err instanceof Error ? err.message : err);
  }
}
