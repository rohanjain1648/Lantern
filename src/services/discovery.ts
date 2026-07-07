import { getSearchProvider } from "../search/index.js";
import { insertOpportunityIfNew } from "../db/opportunities.js";
import { setStage } from "../db/opportunities.js";
import { dedupeHash } from "../util/hash.js";
import { audit } from "../db/audit.js";
import { logger } from "../logger.js";
import type { OrgProfile, Opportunity, SearchHit } from "../types.js";
import { scoreOpportunity } from "./scoring.js";

export interface DiscoveryResult {
  newOpportunities: Array<{ opportunity: Opportunity; score: number }>;
  scanned: number;
}

/** Below this fit score, a match is too weak to interrupt a human with — used by both the scheduled run and manual `/lantern scan`. */
export const MIN_SURFACE_SCORE = 50;

/**
 * Discover step of the loop: build queries from the org's focus areas and
 * geography, search in real time, normalize hits into Opportunities, and
 * insert only the ones we haven't seen before (idempotent via dedupeHash).
 * Every new opportunity is immediately scored so callers can decide what's
 * worth posting.
 */
export async function discoverForOrg(org: OrgProfile): Promise<DiscoveryResult> {
  const provider = getSearchProvider();
  const queries = buildQueries(org);
  const seen = new Set<string>();
  const fresh: Array<{ opportunity: Opportunity; score: number }> = [];
  let scanned = 0;

  for (const q of queries) {
    const hits = await provider.search({ query: q, freshnessDays: 30, maxResults: 10 });
    scanned += hits.length;

    for (const hit of hits) {
      const hash = dedupeHash(hit.source, hit.externalId, hit.url);
      if (seen.has(hash)) continue;
      seen.add(hash);

      const parsed = parseHit(org.id, hit, hash);
      const { opportunity, isNew } = await insertOpportunityIfNew(parsed);
      if (!isNew) continue;

      await setStage(opportunity.id, org.id, "discovered");
      const fit = await scoreOpportunity(org, opportunity);
      fresh.push({ opportunity, score: fit.score });

      await audit(org.id, "agent", "opportunity_discovered", {
        opportunityId: opportunity.id,
        title: opportunity.title,
        source: opportunity.source,
        score: fit.score,
      });
    }
  }

  logger.info({ orgId: org.id, scanned, new: fresh.length }, "discovery run complete");
  return { newOpportunities: fresh, scanned };
}

function buildQueries(org: OrgProfile): string[] {
  const geo = org.geography.join(" ");
  return org.focusAreas.map((area) => `grant funding ${area} nonprofit ${geo} 2026`);
}

function parseHit(
  orgId: string,
  hit: SearchHit,
  hash: string,
): Omit<Opportunity, "id" | "discoveredAt"> {
  const raw = hit.raw as {
    amount_min_usd?: number;
    amount_max_usd?: number;
    deadline?: string;
    eligibility?: string;
    geography?: string[];
  };
  return {
    orgId,
    dedupeHash: hash,
    source: hit.source,
    externalId: hit.externalId,
    title: hit.title,
    funder: hit.funder,
    url: hit.url,
    summary: hit.snippet,
    amountMinUsd: raw.amount_min_usd ?? null,
    amountMaxUsd: raw.amount_max_usd ?? null,
    deadline: raw.deadline ?? null,
    eligibilityText: raw.eligibility ?? "",
    geography: raw.geography ?? [],
  };
}
