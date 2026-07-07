import { getPipeline, getUpcomingDeadlines, setStage } from "../db/opportunities.js";
import { audit } from "../db/audit.js";
import type { PipelineStage } from "../types.js";
import type { PipelineEntry } from "../db/opportunities.js";

export async function getOrgPipeline(orgId: string): Promise<PipelineEntry[]> {
  return getPipeline(orgId);
}

export async function moveStage(
  orgId: string,
  opportunityId: string,
  stage: PipelineStage,
  actor: string,
): Promise<void> {
  await setStage(opportunityId, orgId, stage);
  await audit(orgId, actor, "stage_changed", { opportunityId, stage });
}

/** Items whose deadline falls within the window and aren't closed out yet. */
export async function upcomingDeadlineNudges(orgId: string, days = 5): Promise<PipelineEntry[]> {
  return getUpcomingDeadlines(orgId, days);
}

export function daysUntil(deadline: string | null): number | null {
  if (!deadline) return null;
  const ms = new Date(deadline).getTime() - Date.now();
  return Math.ceil(ms / 86_400_000);
}
