import type { App } from "@slack/bolt";
import { getOrgByTeam } from "../db/orgs.js";
import { getOrgPipeline } from "../services/pipeline.js";
import { homeBlocks } from "./blocks.js";
import { logger } from "../logger.js";

export function registerHome(app: App): void {
  app.event("app_home_opened", async ({ event, client }) => {
    try {
      const teamId = (event as { view?: { team_id?: string } }).view?.team_id;
      const org = teamId ? await getOrgByTeam(teamId) : null;

      if (!org) {
        await client.views.publish({
          user_id: event.user,
          view: {
            type: "home",
            blocks: [
              {
                type: "section",
                text: { type: "mrkdwn", text: "🏮 *Lantern* isn't set up for this workspace yet. Run onboarding to seed your org profile." },
              },
            ],
          },
        });
        return;
      }

      const entries = await getOrgPipeline(org.id);
      await client.views.publish({
        user_id: event.user,
        view: { type: "home", blocks: homeBlocks(org.name, entries) },
      });
    } catch (err) {
      logger.error({ err }, "failed to publish home tab");
    }
  });
}
