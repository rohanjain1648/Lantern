import { query } from "./pool.js";
import type { Citation, DraftResult } from "../types.js";

export async function saveDraft(d: DraftResult, orgId: string): Promise<string> {
  const r = await query<{ id: string }>(
    `INSERT INTO drafts (opportunity_id, org_id, narrative, citations, guardrail_flags)
     VALUES ($1,$2,$3,$4,$5) RETURNING id`,
    [d.opportunityId, orgId, d.narrative, JSON.stringify(d.citations), d.guardrailFlags],
  );
  return r.rows[0]!.id;
}

interface DraftRow {
  id: string;
  opportunity_id: string;
  narrative: string;
  citations: Citation[];
  guardrail_flags: string[];
}

export async function getLatestDraft(opportunityId: string): Promise<DraftResult | null> {
  const r = await query<DraftRow>(
    `SELECT * FROM drafts WHERE opportunity_id = $1 ORDER BY created_at DESC LIMIT 1`,
    [opportunityId],
  );
  const row = r.rows[0];
  if (!row) return null;
  return {
    opportunityId: row.opportunity_id,
    narrative: row.narrative,
    citations: row.citations,
    guardrailFlags: row.guardrail_flags,
  };
}
