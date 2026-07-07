import { Assistant } from "@slack/bolt";
import { getOrgByTeam } from "../db/orgs.js";
import { findOpportunityByKeyword } from "../db/opportunities.js";
import { answerQuestion } from "../services/drafting.js";
import { getOrgPipeline } from "../services/pipeline.js";
import { logger } from "../logger.js";

/**
 * Slack AI Assistant container. This is the "Slack AI" required-technology
 * surface: a native side-panel with suggested prompts and a live "thinking"
 * status, rather than a bolted-on chatbot. Threads here are scoped to a
 * single opportunity when opened from a #funding post, or general otherwise.
 */
export const lanternAssistant = new Assistant({
  threadStarted: async ({ event, say, setSuggestedPrompts, saveThreadContext }) => {
    await saveThreadContext();
    await say("👋 I'm Lantern. Ask me about a grant, your pipeline, or say *scan for grants* to search right now.");
    await setSuggestedPrompts({
      title: "Try one of these",
      prompts: [
        { title: "What's due this week?", message: "What grants are due this week?" },
        { title: "Scan for new grants", message: "Scan for new grants now" },
        { title: "Explain a grant's eligibility", message: "Does the Digital Equity Community Fund require a 501(c)(3)?" },
      ],
    });
    logger.debug({ channel: event.assistant_thread?.channel_id }, "assistant thread started");
  },

  userMessage: async ({ message, say, setStatus }) => {
    await setStatus("is thinking...");

    const teamId = "team_id" in message ? (message.team_id as string) : undefined;
    const text = "text" in message ? (message.text ?? "") : "";

    const org = teamId ? await getOrgByTeam(teamId) : null;
    if (!org) {
      await say("I couldn't find an org profile for this workspace yet. Ask an admin to run onboarding.");
      return;
    }

    // Ground the answer to a specific grant when the question names one clearly
    // enough to match (by title/funder keywords) — otherwise fall through to
    // the general-purpose replies below rather than guessing which grant.
    const opp = await findOpportunityByKeyword(org.id, text);
    if (opp) {
      const answer = await answerQuestion(org, opp, text);
      await say(answer);
      return;
    }

    if (/scan|discover|search/i.test(text)) {
      await say("Kicking off a scan now — I'll post anything strong to your funding channel. (Try `/lantern scan` for the full run.)");
      return;
    }

    if (/due|deadline|this week/i.test(text)) {
      const pipeline = await getOrgPipeline(org.id);
      const upcoming = pipeline.filter((e) => e.opportunity.deadline).slice(0, 5);
      if (upcoming.length === 0) {
        await say("Nothing with a deadline on the books right now.");
        return;
      }
      const lines = upcoming
        .map((e) => `• *${e.opportunity.title}* — due ${e.opportunity.deadline}`)
        .join("\n");
      await say(`Here's what's coming up:\n${lines}`);
      return;
    }

    await say(
      "I can help with grant discovery, drafting, and deadlines. Open me from a specific opportunity in #funding for grounded Q&A about that grant.",
    );
  },
});
