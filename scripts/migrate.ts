// Run with: npx tsx scripts/migrate.ts
// Requires DATABASE_URL_UNPOOLED in .env.local

import * as fs from "node:fs";
import * as path from "node:path";
import { Client } from "@neondatabase/serverless";
import * as dotenv from "dotenv";

dotenv.config({ path: path.join(process.cwd(), ".env.local") });

async function migrate() {
  const connectionString = process.env.DATABASE_URL_UNPOOLED;
  if (!connectionString) {
    console.error("❌  DATABASE_URL_UNPOOLED is not set in .env.local");
    process.exit(1);
  }

  console.log("🔗  Connecting to Neon Postgres...");
  const client = new Client({ connectionString });
  await client.connect();

  // Run every .sql file in lib/migrations in lexical order (001_, 002_, …).
  const dir = path.join(process.cwd(), "lib", "migrations");
  const files = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".sql"))
    .sort();

  for (const file of files) {
    const sql = fs.readFileSync(path.join(dir, file), "utf-8");
    console.log(`📋  Running migration: ${file}`);
    await client.query(sql);
  }

  console.log("✅  Migrations complete.");
  await client.end();
}

migrate().catch((err) => {
  console.error("❌  Migration failed:", err);
  process.exit(1);
});
