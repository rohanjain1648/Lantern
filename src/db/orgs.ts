import { query } from "./pool.js";
import type { OrgProfile } from "../types.js";

interface OrgRow {
  id: string;
  slack_team_id: string;
  name: string;
  mission: string;
  ein: string | null;
  is_tax_exempt: boolean;
  geography: string[];
  focus_areas: string[];
  annual_budget_usd: number | null;
  funding_channel: string;
}

function toProfile(r: OrgRow): OrgProfile {
  return {
    id: r.id,
    slackTeamId: r.slack_team_id,
    name: r.name,
    mission: r.mission,
    ein: r.ein,
    isTaxExempt: r.is_tax_exempt,
    geography: r.geography,
    focusAreas: r.focus_areas,
    annualBudgetUsd: r.annual_budget_usd,
    fundingChannel: r.funding_channel,
  };
}

export async function getOrgById(id: string): Promise<OrgProfile | null> {
  const r = await query<OrgRow>("SELECT * FROM orgs WHERE id = $1", [id]);
  return r.rows[0] ? toProfile(r.rows[0]) : null;
}

export async function getOrgByTeam(slackTeamId: string): Promise<OrgProfile | null> {
  const r = await query<OrgRow>("SELECT * FROM orgs WHERE slack_team_id = $1", [slackTeamId]);
  return r.rows[0] ? toProfile(r.rows[0]) : null;
}

export async function listOrgs(): Promise<OrgProfile[]> {
  const r = await query<OrgRow>("SELECT * FROM orgs ORDER BY created_at");
  return r.rows.map(toProfile);
}

export async function upsertOrg(p: Omit<OrgProfile, "id">): Promise<OrgProfile> {
  const r = await query<OrgRow>(
    `INSERT INTO orgs
       (slack_team_id, name, mission, ein, is_tax_exempt, geography, focus_areas, annual_budget_usd, funding_channel)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
     ON CONFLICT (slack_team_id) DO UPDATE SET
       name = EXCLUDED.name, mission = EXCLUDED.mission, ein = EXCLUDED.ein,
       is_tax_exempt = EXCLUDED.is_tax_exempt, geography = EXCLUDED.geography,
       focus_areas = EXCLUDED.focus_areas, annual_budget_usd = EXCLUDED.annual_budget_usd,
       funding_channel = EXCLUDED.funding_channel
     RETURNING *`,
    [
      p.slackTeamId, p.name, p.mission, p.ein, p.isTaxExempt,
      p.geography, p.focusAreas, p.annualBudgetUsd, p.fundingChannel,
    ],
  );
  return toProfile(r.rows[0]!);
}
