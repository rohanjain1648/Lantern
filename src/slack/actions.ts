import type { App } from "@slack/bolt";
import { getOrgByTeam } from "../db/orgs.js";
import { getOpportunity } from "../db/opportunities.js";
import { draftApplication } from "../services/drafting.js";
import { moveStage } from "../services/pipeline.js";
import { draftBlocks } from "./blocks.js";
import { logger } from "../logger.js";

export function registerActions(app: App): void {
  app.action("draft_application", async ({ ack, body, client }) => {
    await ack();
    const b = body as { team?: { id?: string }; user: { id: string }; channel?: { id?: string }; actions: Array<{ value?: string }>; message?: { ts?: string } };
    const opportunityId = b.actions[0]?.value;
    const channelId = b.channel?.id;
    if (!opportunityId || !channelId || !b.team?.id) return;

    try {
      const org = await getOrgByTeam(b.team.id);
      const opp = await getOpportunity(opportunityId);
      if (!org || !opp) return;

      await client.chat.postMessage({
        channel: channelId,
        thread_ts: b.message?.ts,
        text: `Drafting an application for "${opp.title}"... this can take a moment.`,
      });

      const draft = await draftApplication(org, opp);

      await client.chat.postMessage({
        channel: channelId,
        thread_ts: b.message?.ts,
        text: `Draft ready: ${opp.title}`,
        blocks: draftBlocks(opp, draft),
      });
    } catch (err) {
      logger.error({ err, opportunityId }, "draft_application action failed");
      await client.chat.postMessage({
        channel: channelId,
        text: "Sorry — drafting failed. Please try again in a moment.",
      });
    }
  });

  app.action("dismiss_opportunity", async ({ ack, body }) => {
    await ack();
    const b = body as { team?: { id?: string }; user: { id: string }; actions: Array<{ value?: string }> };
    const opportunityId = b.actions[0]?.value;
    if (!opportunityId || !b.team?.id) return;
    const org = await getOrgByTeam(b.team.id);
    if (!org) return;
    await moveStage(org.id, opportunityId, "dismissed", b.user.id);
  });

  app.action("mark_submitted", async ({ ack, body, client }) => {
    await ack();
    const b = body as { team?: { id?: string }; user: { id: string }; channel?: { id?: string }; actions: Array<{ value?: string }>; message?: { ts?: string } };
    const opportunityId = b.actions[0]?.value;
    if (!opportunityId || !b.team?.id) return;
    const org = await getOrgByTeam(b.team.id);
    if (!org) return;
    await moveStage(org.id, opportunityId, "submitted", b.user.id);
    if (b.channel?.id) {
      await client.chat.postMessage({
        channel: b.channel.id,
        thread_ts: b.message?.ts,
        text: "🎉 Marked as submitted — nice work.",
      });
    }
  });

  // No-op acknowledgement for the "View source" link button (url buttons still fire an action).
  app.action("view_source", async ({ ack }) => {
    await ack();
  });

  app.action("open_opportunity", async ({ ack, body, client }) => {
    await ack();
    const b = body as { user: { id: string }; actions: Array<{ value?: string }> };
    const opportunityId = b.actions[0]?.value;
    if (!opportunityId) return;
    const opp = await getOpportunity(opportunityId);
    if (!opp) return;
    await client.chat.postMessage({
      channel: b.user.id,
      text: `*${opp.title}* — ${opp.funder}\n${opp.summary}\n${opp.url}`,
    });
  });
}
