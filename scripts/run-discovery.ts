import { listOrgs } from "../src/db/orgs.js";
import { discoverForOrg } from "../src/services/discovery.js";
import { closePool } from "../src/db/pool.js";
import { getOrgKnowledgeClient } from "../src/mcp/client.js";
import { logger } from "../src/logger.js";

/** Run discovery for every seeded org once, printing results. Useful for demos. */
async function main(): Promise<void> {
  await getOrgKnowledgeClient();
  const orgs = await listOrgs();
  if (orgs.length === 0) {
    logger.warn("no orgs found — run `npm run seed` first");
  }
  for (const org of orgs) {
    const { newOpportunities, scanned } = await discoverForOrg(org);
    logger.info({ org: org.name, scanned, new: newOpportunities.length }, "discovery result");
    for (const { opportunity, score } of newOpportunities) {
      logger.info(`  → [${score}/100] ${opportunity.title} (${opportunity.funder})`);
    }
  }
  await closePool();
}

main().catch((err) => {
  logger.error({ err }, "run-discovery failed");
  process.exit(1);
});
