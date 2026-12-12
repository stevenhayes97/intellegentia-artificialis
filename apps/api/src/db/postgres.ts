import pg from "pg";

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
