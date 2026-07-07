import { getConfig } from "./config.js";
import { logger } from "./logger.js";
import { buildApp } from "./slack/app.js";
import { startScheduler } from "./scheduler.js";
import { getOrgKnowledgeClient } from "./mcp/client.js";
import { closePool } from "./db/pool.js";

async function main(): Promise<void> {
  getConfig(); // fail fast on bad env

  // Warm the MCP connection before Slack traffic arrives.
  await getOrgKnowledgeClient();

  const app = buildApp();
  await app.start();
  logger.info("⚡ Lantern is running (Socket Mode)");

  startScheduler(app);

  const shutdown = async (signal: string) => {
    logger.info({ signal }, "shutting down");
    await app.stop();
    await closePool();
    process.exit(0);
  };
  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}

main().catch((err) => {
  logger.error({ err }, "fatal startup error");
  process.exit(1);
});
