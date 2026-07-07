import { upsertOrg } from "../src/db/orgs.js";
import { insertDocument } from "../src/db/documents.js";
import { closePool } from "../src/db/pool.js";
import { logger } from "../src/logger.js";

/**
 * Seeds one realistic demo nonprofit — "CodeBright" — with the kind of
 * corpus the Org-Knowledge MCP server exposes to the agent. This is what
 * makes generated drafts specific instead of generic.
 */
async function main(): Promise<void> {
  const org = await upsertOrg({
    slackTeamId: process.env.DEMO_TEAM_ID ?? "T_DEMO_CODEBRIGHT",
    name: "CodeBright",
    mission:
      "CodeBright brings free, project-based computer-science education to low-income and rural youth across the Pacific Northwest, with a focus on girls and first-generation students.",
    ein: "84-1234567",
    isTaxExempt: true,
    geography: ["US-OR", "US-WA", "US-CA"],
    focusAreas: ["youth education", "STEM", "digital equity", "girls in tech"],
    annualBudgetUsd: 640_000,
    fundingChannel: process.env.LANTERN_FUNDING_CHANNEL ?? "#funding",
  });
  logger.info({ orgId: org.id }, "seeded org CodeBright");

  const docs: Array<Parameters<typeof insertDocument>[0]> = [
    {
      orgId: org.id,
      kind: "past_grant",
      title: "2025 Brightpath Foundation — Youth STEM Access (funded, $60,000)",
      content:
        "CodeBright received $60,000 from the Brightpath Foundation in 2025 to run after-school coding clubs in 6 Title I schools across rural Oregon. We served 214 students (61% girls, 48% first-generation). 92% of participants reported increased interest in STEM careers; 3 alumni entered university CS programs. Funds covered 2 part-time instructors, Chromebooks, and curriculum licensing. Indirect cost rate: 10%.",
      metadata: { year: 2025, amount_usd: 60000, funder: "Brightpath Foundation", outcome: "funded" },
    },
    {
      orgId: org.id,
      kind: "impact_report",
      title: "2025 Annual Impact Summary",
      content:
        "In 2025 CodeBright served 480 unique students across 11 sites in Oregon and Washington. Demographics: 58% girls, 44% first-generation, 71% qualifying for free/reduced lunch. Program outcomes: 88% course completion, 84% reported confidence gains in computer science, 27 students placed in paid summer tech internships via our partner network. Cost per student served: $1,180.",
      metadata: { year: 2025, students_served: 480 },
    },
    {
      orgId: org.id,
      kind: "budget",
      title: "FY2026 Operating Budget (summary)",
      content:
        "Total FY2026 operating budget: $640,000. Program: $455,000 (71%). Administration: $115,000 (18%). Fundraising: $70,000 (11%). Approved federally-negotiated indirect cost rate: 12%. Largest program cost centers: instructor stipends ($210,000), devices and connectivity ($95,000), curriculum ($40,000).",
      metadata: { fiscal_year: 2026, total_usd: 640000, indirect_rate: 0.12 },
    },
    {
      orgId: org.id,
      kind: "boilerplate",
      title: "Organizational boilerplate & credentials",
      content:
        "Founded 2019. 501(c)(3) public charity, EIN 84-1234567. Governed by a 9-member board. 4 full-time and 11 part-time staff. Two consecutive years of clean independent audits. Member of the National STEM Ecosystem Collaborative. Data-privacy compliant (FERPA-aligned student data handling).",
      metadata: { founded: 2019 },
    },
  ];

  for (const d of docs) await insertDocument(d);
  logger.info({ count: docs.length }, "seeded org corpus");
  await closePool();
}

main().catch((err) => {
  logger.error({ err }, "seed failed");
  process.exit(1);
});
