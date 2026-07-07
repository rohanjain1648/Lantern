import { z } from "zod";
import { completeJson } from "../llm/groq.js";
import { SCORING_SYSTEM, scoringUser } from "../agent/prompts.js";
import { saveFit } from "../db/opportunities.js";
import type { FitAssessment, OrgProfile, Opportunity } from "../types.js";

const scoringSchema = z.object({
  score: z.number().min(0).max(100),
  eligible: z.boolean(),
  eligibility_reason: z.string(),
  rationale: z.string(),
  required_documents: z.array(z.string()),
  effort_estimate: z.enum(["low", "medium", "high"]),
});

/**
 * Pure fit-scoring: one LLM call, no persistence. Uses the cheap triage model
 * (not the drafting model) — the "cheap model triages, expensive model
 * drafts" cost control. Kept side-effect-free so the eval harness can score
 * labeled cases without needing matching rows in the database.
 */
export async function computeFit(org: OrgProfile, opp: Opportunity): Promise<FitAssessment> {
  const parsed = await completeJson({
    model: "triage",
    system: SCORING_SYSTEM,
    user: scoringUser(org, opp),
    maxTokens: 512,
    parse: (raw) => scoringSchema.parse(raw),
  });

  return {
    opportunityId: opp.id,
    score: Math.round(parsed.score),
    eligible: parsed.eligible,
    eligibilityReason: parsed.eligibility_reason,
    rationale: parsed.rationale,
    requiredDocuments: parsed.required_documents,
    effortEstimate: parsed.effort_estimate,
  };
}

/** Scores an opportunity and persists the assessment (used by the live discovery loop). */
export async function scoreOpportunity(org: OrgProfile, opp: Opportunity): Promise<FitAssessment> {
  const fit = await computeFit(org, opp);
  await saveFit(fit, org.id);
  return fit;
}
