import { query } from "./pool.js";
import type { FitAssessment, Opportunity, PipelineItem, PipelineStage } from "../types.js";

interface OppRow {
  id: string;
  org_id: string;
  dedupe_hash: string;
  source: string;
  external_id: string | null;
  title: string;
  funder: string;
  url: string;
  summary: string;
  amount_min_usd: number | null;
  amount_max_usd: number | null;
  deadline: Date | null;
  eligibility_text: string;
  geography: string[];
  discovered_at: Date;
}

function toOpp(r: OppRow): Opportunity {
  return {
    id: r.id,
    orgId: r.org_id,
    dedupeHash: r.dedupe_hash,
    source: r.source,
    externalId: r.external_id,
    title: r.title,
    funder: r.funder,
    url: r.url,
    summary: r.summary,
    amountMinUsd: r.amount_min_usd,
    amountMaxUsd: r.amount_max_usd,
    deadline: r.deadline ? r.deadline.toISOString().slice(0, 10) : null,
    eligibilityText: r.eligibility_text,
    geography: r.geography,
    discoveredAt: r.discovered_at.toISOString(),
  };
}

/**
 * Insert if new, returning the row plus whether it was freshly created.
 * `isNew=false` means we've seen this grant before — the caller skips re-posting.
 */
export async function insertOpportunityIfNew(
  o: Omit<Opportunity, "id" | "discoveredAt">,
): Promise<{ opportunity: Opportunity; isNew: boolean }> {
  const r = await query<OppRow & { is_new: boolean }>(
    `INSERT INTO opportunities
       (org_id, dedupe_hash, source, external_id, title, funder, url, summary,
        amount_min_usd, amount_max_usd, deadline, eligibility_text, geography)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
     ON CONFLICT (org_id, dedupe_hash) DO UPDATE SET title = opportunities.title
     RETURNING *, (xmax = 0) AS is_new`,
    [
      o.orgId, o.dedupeHash, o.source, o.externalId, o.title, o.funder, o.url,
      o.summary, o.amountMinUsd, o.amountMaxUsd, o.deadline, o.eligibilityText, o.geography,
    ],
  );
  const row = r.rows[0]!;
  return { opportunity: toOpp(row), isNew: row.is_new };
}

export async function getOpportunity(id: string): Promise<Opportunity | null> {
  const r = await query<OppRow>("SELECT * FROM opportunities WHERE id = $1", [id]);
  return r.rows[0] ? toOpp(r.rows[0]) : null;
}

export async function saveFit(fit: FitAssessment, orgId: string): Promise<void> {
  await query(
    `INSERT INTO fit_assessments
       (opportunity_id, org_id, score, eligible, eligibility_reason, rationale, required_documents, effort_estimate)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
     ON CONFLICT (opportunity_id) DO UPDATE SET
       score = EXCLUDED.score, eligible = EXCLUDED.eligible,
       eligibility_reason = EXCLUDED.eligibility_reason, rationale = EXCLUDED.rationale,
       required_documents = EXCLUDED.required_documents, effort_estimate = EXCLUDED.effort_estimate`,
    [
      fit.opportunityId, orgId, fit.score, fit.eligible, fit.eligibilityReason,
      fit.rationale, fit.requiredDocuments, fit.effortEstimate,
    ],
  );
}

export async function setStage(
  opportunityId: string,
  orgId: string,
  stage: PipelineStage,
): Promise<void> {
  await query(
    `INSERT INTO pipeline (opportunity_id, org_id, stage, updated_at)
     VALUES ($1,$2,$3, now())
     ON CONFLICT (opportunity_id) DO UPDATE SET stage = EXCLUDED.stage, updated_at = now()`,
    [opportunityId, orgId, stage],
  );
}

interface PipelineRow extends OppRow {
  stage: PipelineStage;
  updated_at: Date;
  score: number | null;
  eligible: boolean | null;
  eligibility_reason: string | null;
  rationale: string | null;
  required_documents: string[] | null;
  effort_estimate: string | null;
}

export interface PipelineEntry extends PipelineItem {
  opportunity: Opportunity;
}

/** Full pipeline for an org, opportunity + fit + stage joined, deadline-sorted. */
export async function getPipeline(orgId: string): Promise<PipelineEntry[]> {
  const r = await query<PipelineRow>(
    `SELECT o.*, p.stage, p.updated_at,
            f.score, f.eligible, f.eligibility_reason, f.rationale,
            f.required_documents, f.effort_estimate
     FROM pipeline p
     JOIN opportunities o ON o.id = p.opportunity_id
     LEFT JOIN fit_assessments f ON f.opportunity_id = p.opportunity_id
     WHERE p.org_id = $1
     ORDER BY (o.deadline IS NULL), o.deadline ASC`,
    [orgId],
  );
  return r.rows.map((row) => ({
    opportunityId: row.id,
    orgId: row.org_id,
    stage: row.stage,
    updatedAt: row.updated_at.toISOString(),
    opportunity: toOpp(row),
    fit:
      row.score === null
        ? null
        : {
            opportunityId: row.id,
            score: row.score,
            eligible: row.eligible ?? false,
            eligibilityReason: row.eligibility_reason ?? "",
            rationale: row.rationale ?? "",
            requiredDocuments: row.required_documents ?? [],
            effortEstimate: (row.effort_estimate as FitAssessment["effortEstimate"]) ?? "medium",
          },
  }));
}

/**
 * Best-effort match of a free-text question (e.g. "does the Digital Equity
 * fund require a 501(c)(3)?") to one of the org's known opportunities, by
 * title/funder keyword overlap. Returns null on no match or a tie, so the
 * caller can fall back to a generic answer rather than guessing which grant
 * the user means.
 */
export async function findOpportunityByKeyword(orgId: string, text: string): Promise<Opportunity | null> {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 3);
  if (words.length === 0) return null;

  const r = await query<OppRow>(
    "SELECT * FROM opportunities WHERE org_id = $1 ORDER BY discovered_at DESC LIMIT 50",
    [orgId],
  );

  let best: { row: OppRow; score: number } | null = null;
  let runnerUpScore = 0;
  for (const row of r.rows) {
    const hay = `${row.title} ${row.funder}`.toLowerCase();
    const score = words.filter((w) => hay.includes(w)).length;
    if (score === 0) continue;
    if (!best || score > best.score) {
      runnerUpScore = best?.score ?? 0;
      best = { row, score };
    } else if (score === best.score) {
      runnerUpScore = score;
    }
  }

  if (!best || best.score === runnerUpScore) return null; // no clear winner
  return toOpp(best.row);
}

/** Items with a deadline within `days` that aren't submitted/dismissed — for nudges. */
export async function getUpcomingDeadlines(orgId: string, days: number): Promise<PipelineEntry[]> {
  const all = await getPipeline(orgId);
  const cutoff = Date.now() + days * 86_400_000;
  return all.filter(
    (e) =>
      e.opportunity.deadline &&
      new Date(e.opportunity.deadline).getTime() <= cutoff &&
      e.stage !== "submitted" &&
      e.stage !== "dismissed",
  );
}
