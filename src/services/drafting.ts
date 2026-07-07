import { runAgent } from "../agent/orchestrator.js";
import { DRAFT_SYSTEM, draftUser, QA_SYSTEM } from "../agent/prompts.js";
import { parseDraft } from "../agent/guardrails.js";
import { saveDraft } from "../db/drafts.js";
import { setStage } from "../db/opportunities.js";
import { audit } from "../db/audit.js";
import { logger } from "../logger.js";
import type { DraftResult, OrgProfile, Opportunity } from "../types.js";

/**
 * Draft step: runs the tool-use agent (grounded in the Org-Knowledge MCP
 * server, no real-time search needed here — the grant's own fields already
 * carry the guidelines) to produce a first-draft narrative with citations,
 * then moves the pipeline stage to "drafting" and logs the action.
 */
export async function draftApplication(org: OrgProfile, opp: Opportunity): Promise<DraftResult> {
  const result = await runAgent({
    model: "draft",
    system: DRAFT_SYSTEM,
    user: draftUser(org, opp),
    maxTokens: 3000,
    maxSteps: 6,
    allowSearch: false,
    allowOrgKnowledge: true,
  });

  const draft = parseDraft(opp.id, result.text);
  await saveDraft(draft, org.id);
  await setStage(opp.id, org.id, "drafting");

  await audit(org.id, "agent", "draft_generated", {
    opportunityId: opp.id,
    citations: draft.citations.length,
    guardrailFlags: draft.guardrailFlags,
    toolCalls: result.trace.map((t) => t.name),
  });

  if (draft.guardrailFlags.length) {
    logger.warn({ opportunityId: opp.id, flags: draft.guardrailFlags }, "draft has guardrail flags");
  }

  return draft;
}

/**
 * In-thread Q&A step: answers a follow-up question about a specific grant,
 * grounded by real-time search of that grant's current guidelines plus the
 * org's own data via MCP.
 */
export async function answerQuestion(
  org: OrgProfile,
  opp: Opportunity,
  question: string,
): Promise<string> {
  const user = `Opportunity: "${opp.title}" (${opp.funder}), org UUID ${org.id}.
Grant URL: ${opp.url}
Known eligibility text: ${opp.eligibilityText || "(none on file — search for it)"}

Question: ${question}`;

  const result = await runAgent({
    model: "draft",
    system: QA_SYSTEM,
    user,
    maxTokens: 800,
    maxSteps: 5,
    allowSearch: true,
    allowOrgKnowledge: true,
  });

  await audit(org.id, "agent", "question_answered", {
    opportunityId: opp.id,
    question,
    toolCalls: result.trace.map((t) => t.name),
  });

  return result.text;
}
