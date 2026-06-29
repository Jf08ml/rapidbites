import { neon, Pool } from "@neondatabase/serverless";

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL environment variable is required");
}

// Tagged-template SQL client for single queries (edge-compatible, per-request connection)
export const sql = neon(process.env.DATABASE_URL);

// Connection pool for transactions and multi-statement operations
export const pool = new Pool({ connectionString: process.env.DATABASE_URL });
