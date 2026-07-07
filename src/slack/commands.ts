import type { App } from "@slack/bolt";
import { getOrgByTeam } from "../db/orgs.js";
import { discoverForOrg, MIN_SURFACE_SCORE } from "../services/discovery.js";
import { newOpportunityBlocks } from "./blocks.js";
import { getOpportunity, getPipeline } from "../db/opportunities.js";
import { logger } from "../logger.js";

/**
 * /lantern scan        — run discovery immediately (normally on a schedule)
 * /lantern pipeline     — link to the App Home dashboard
 */
export function registerCommands(app: App): void {
  app.command("/lantern", async ({ ack, command, client, respond }) => {
    await ack();
    const org = await getOrgByTeam(command.team_id);
    if (!org) {
      await respond("Lantern isn't set up for this workspace yet.");
      return;
    }

    const sub = command.text.trim().split(/\s+/)[0]?.toLowerCase();

    if (sub === "scan" || sub === "") {
      await respond("🔎 Scanning for new grants...");
      try {
        const { newOpportunities, scanned } = await discoverForOrg(org);
        if (newOpportunities.length === 0) {
          await respond(`Scanned ${scanned} results — nothing new found this time.`);
          return;
        }
        const fullPipeline = await getPipeline(org.id);
        const strong = newOpportunities.filter(({ score }) => score >= MIN_SURFACE_SCORE);
        for (const { opportunity } of strong) {
          const opp = await getOpportunity(opportunity.id);
          const entry = fullPipeline.find((e) => e.opportunityId === opportunity.id);
          if (!opp || !entry?.fit) continue;
          await client.chat.postMessage({
            channel: org.fundingChannel,
            text: `New match: ${opp.title}`,
            blocks: newOpportunityBlocks(opp, entry.fit),
          });
        }
        const weak = newOpportunities.length - strong.length;
        await respond(
          `Posted ${strong.length} strong match(es) to ${org.fundingChannel}` +
            (weak > 0 ? ` (${weak} low-fit result(s) scored below ${MIN_SURFACE_SCORE} and were skipped).` : "."),
        );
      } catch (err) {
        logger.error({ err }, "/lantern scan failed");
        await respond("Scan failed — check the logs.");
      }
      return;
    }

    if (sub === "pipeline") {
      await respond("View your full pipeline in the *Home* tab of this app.");
      return;
    }

    await respond("Usage: `/lantern scan` or `/lantern pipeline`");
  });
}
