// Shared domain types for Lantern.

export type PipelineStage =
  | "discovered"
  | "reviewing"
  | "drafting"
  | "submitted"
  | "dismissed";

export interface OrgProfile {
  id: string;
  slackTeamId: string;
  name: string;
  mission: string;
  ein: string | null; // 501(c)(3) tax ID
  isTaxExempt: boolean;
  geography: string[]; // e.g. ["US-CA", "US-OR"]
  focusAreas: string[]; // e.g. ["youth education", "food security"]
  annualBudgetUsd: number | null;
  fundingChannel: string; // Slack channel id/name for proactive posts
}

/** A grant / RFP / funding opportunity as normalized from search. */
export interface Opportunity {
  id: string; // internal uuid
  orgId: string;
  dedupeHash: string; // hash(source, externalId) — idempotent discovery key
  source: string; // provider / site name
  externalId: string | null;
  title: string;
  funder: string;
  url: string;
  summary: string;
  amountMinUsd: number | null;
  amountMaxUsd: number | null;
  deadline: string | null; // ISO date
  eligibilityText: string;
  geography: string[];
  discoveredAt: string; // ISO
}

export interface FitAssessment {
  opportunityId: string;
  score: number; // 0..100
  eligible: boolean;
  eligibilityReason: string;
  rationale: string;
  requiredDocuments: string[];
  effortEstimate: "low" | "medium" | "high";
}

export interface PipelineItem {
  opportunityId: string;
  orgId: string;
  stage: PipelineStage;
  fit: FitAssessment | null;
  updatedAt: string;
}

/** A grounded claim in a generated draft, with its evidence. */
export interface Citation {
  claim: string;
  source: "org" | "grant";
  reference: string; // which MCP tool / field, or grant section
}

export interface DraftResult {
  opportunityId: string;
  narrative: string;
  citations: Citation[];
  guardrailFlags: string[]; // e.g. ["refused-to-fabricate-budget"]
}

/** One line in the immutable audit trail. */
export interface AuditEntry {
  id: string;
  orgId: string;
  actor: string; // "agent" | slack user id
  action: string;
  detail: Record<string, unknown>;
  createdAt: string;
}

/** Normalized search hit before it becomes an Opportunity. */
export interface SearchHit {
  source: string;
  externalId: string | null;
  title: string;
  funder: string;
  url: string;
  snippet: string;
  publishedAt: string | null;
  raw: Record<string, unknown>;
}

export interface SearchQuery {
  query: string;
  freshnessDays?: number; // only results newer than N days
  maxResults?: number;
}
