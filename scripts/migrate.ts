import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { getPool, closePool } from "../src/db/pool.js";
import { logger } from "../src/logger.js";

const __dirname = dirname(fileURLToPath(import.meta.url));

async function main(): Promise<void> {
  const sql = await readFile(join(__dirname, "..", "db", "schema.sql"), "utf8");
  await getPool().query(sql);
  logger.info("schema applied");
  await closePool();
}

main().catch((err) => {
  logger.error({ err }, "migration failed");
  process.exit(1);
});
