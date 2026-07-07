import cron from "node-cron";
import type { App } from "@slack/bolt";
import { getConfig } from "./config.js";
import { listOrgs } from "./db/orgs.js";
import { discoverForOrg, MIN_SURFACE_SCORE } from "./services/discovery.js";
import { upcomingDeadlineNudges } from "./services/pipeline.js";
import { getOpportunity, getPipeline } from "./db/opportunities.js";
import { newOpportunityBlocks, deadlineNudgeBlocks } from "./slack/blocks.js";
import { logger } from "./logger.js";

/**
 * Drives the autonomous half of the loop: discovery + deadline nudges run on
 * a schedule with no human in the conversation, which is what makes Lantern
 * an agent rather than a request/response chatbot. Errors for one org are
 * isolated so a single bad workspace can't take down the whole run.
 */
export function startScheduler(app: App): void {
  const { discoveryCron } = getConfig();
  if (!discoveryCron) {
    logger.info("DISCOVERY_CRON empty — scheduler disabled");
    return;
  }

  cron.schedule(discoveryCron, () => {
    runDiscoveryForAllOrgs(app).catch((err) => logger.error({ err }, "scheduled discovery run failed"));
  });
  logger.info({ cron: discoveryCron }, "discovery scheduler started");

  // Deadline nudges once a day, offset an hour after discovery.
  cron.schedule(shiftCronHour(discoveryCron, 1), () => {
    runDeadlineNudges(app).catch((err) => logger.error({ err }, "deadline nudge run failed"));
  });
}

export async function runDiscoveryForAllOrgs(app: App): Promise<void> {
  const orgs = await listOrgs();
  for (const org of orgs) {
    try {
      const { newOpportunities } = await discoverForOrg(org);
      const fullPipeline = await getPipeline(org.id);
      for (const { opportunity } of newOpportunities) {
        const opp = await getOpportunity(opportunity.id);
        const entry = fullPipeline.find((e) => e.opportunityId === opportunity.id);
        if (!opp || !entry?.fit || entry.fit.score < MIN_SURFACE_SCORE) continue; // only surface strong fits
        await app.client.chat.postMessage({
          channel: org.fundingChannel,
          text: `New match: ${opp.title}`,
          blocks: newOpportunityBlocks(opp, entry.fit),
        });
      }
    } catch (err) {
      logger.error({ err, orgId: org.id }, "discovery failed for org");
    }
  }
}

export async function runDeadlineNudges(app: App): Promise<void> {
  const orgs = await listOrgs();
  for (const org of orgs) {
    try {
      const entries = await upcomingDeadlineNudges(org.id, 5);
      if (entries.length === 0) continue;
      await app.client.chat.postMessage({
        channel: org.fundingChannel,
        text: "Upcoming grant deadlines",
        blocks: deadlineNudgeBlocks(entries),
      });
    } catch (err) {
      logger.error({ err, orgId: org.id }, "deadline nudge failed for org");
    }
  }
}

function shiftCronHour(expr: string, offset: number): string {
  const parts = expr.split(" ");
  if (parts.length !== 5) return expr;
  const hour = Number(parts[1]);
  if (Number.isNaN(hour)) return expr;
  parts[1] = String((hour + offset) % 24);
  return parts.join(" ");
}
