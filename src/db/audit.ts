import { query } from "./pool.js";
import type { AuditEntry } from "../types.js";
import { logger } from "../logger.js";

/**
 * Append an immutable audit line. Every agent action — a search, a score, a
 * posted opportunity, a generated draft, a guardrail refusal — lands here so
 * the org can see exactly what the agent did and why. Never throws into the
 * caller: an audit failure must not break the user-facing action.
 */
export async function audit(
  orgId: string,
  actor: string,
  action: string,
  detail: Record<string, unknown> = {},
): Promise<void> {
  try {
    await query(
      `INSERT INTO audit_log (org_id, actor, action, detail) VALUES ($1,$2,$3,$4)`,
      [orgId, actor, action, JSON.stringify(detail)],
    );
  } catch (err) {
    logger.warn({ err, action }, "audit write failed");
  }
}

export async function recentAudit(orgId: string, limit = 20): Promise<AuditEntry[]> {
  const r = await query<{
    id: string;
    org_id: string;
    actor: string;
    action: string;
    detail: Record<string, unknown>;
    created_at: Date;
  }>(
    `SELECT * FROM audit_log WHERE org_id = $1 ORDER BY created_at DESC LIMIT $2`,
    [orgId, limit],
  );
  return r.rows.map((row) => ({
    id: row.id,
    orgId: row.org_id,
    actor: row.actor,
    action: row.action,
    detail: row.detail,
    createdAt: row.created_at.toISOString(),
  }));
}
