#!/usr/bin/env node
/**
 * Org-Knowledge MCP server.
 *
 * Exposes a nonprofit's own data — profile, past grants, impact metrics,
 * budget, and a searchable corpus — as MCP tools over stdio. The Lantern
 * agent connects to this as an MCP client; every "grounded" claim in a draft
 * traces back to a call made here. Running this as a *real* MCP server (not an
 * in-process function) is what satisfies the challenge's MCP requirement and
 * keeps the org's data behind a clean, auditable boundary.
 *
 * Run standalone:  npm run mcp
 */
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { getOrgById } from "../db/orgs.js";
import { listDocuments, searchDocuments } from "../db/documents.js";
import { logger } from "../logger.js";

const server = new McpServer({
  name: "lantern-org-knowledge",
  version: "1.0.0",
});

const orgIdArg = { orgId: z.string().describe("Internal org UUID") };

function text(payload: unknown) {
  return { content: [{ type: "text" as const, text: JSON.stringify(payload, null, 2) }] };
}

function notFound(msg: string) {
  return { content: [{ type: "text" as const, text: msg }], isError: true };
}

server.tool(
  "get_org_profile",
  "Get the nonprofit's core profile: mission, 501(c)(3)/EIN status, geography, focus areas, and annual budget. Use this before drafting anything.",
  orgIdArg,
  async ({ orgId }) => {
    const org = await getOrgById(orgId);
    if (!org) return notFound(`No org ${orgId}`);
    return text({
      name: org.name,
      mission: org.mission,
      ein: org.ein,
      is_tax_exempt: org.isTaxExempt,
      geography: org.geography,
      focus_areas: org.focusAreas,
      annual_budget_usd: org.annualBudgetUsd,
    });
  },
);

server.tool(
  "list_past_grants",
  "List the org's past grant applications and awards, including funder, amount, and outcome. Use these as evidence of a track record when drafting.",
  orgIdArg,
  async ({ orgId }) => {
    const docs = await listDocuments(orgId, "past_grant");
    return text(docs.map((d) => ({ title: d.title, detail: d.content, metadata: d.metadata })));
  },
);

server.tool(
  "get_impact_metrics",
  "Get the org's quantified impact (students served, demographics, outcomes). Use exact numbers from here — never invent metrics.",
  orgIdArg,
  async ({ orgId }) => {
    const docs = await listDocuments(orgId, "impact_report");
    return text(docs.map((d) => ({ title: d.title, detail: d.content, metadata: d.metadata })));
  },
);

server.tool(
  "get_budget",
  "Get the org's budget summary and approved indirect cost rate. Use exact figures — refuse to fabricate financial numbers.",
  orgIdArg,
  async ({ orgId }) => {
    const docs = await listDocuments(orgId, "budget");
    if (docs.length === 0) return notFound("No budget on file");
    return text(docs.map((d) => ({ title: d.title, detail: d.content, metadata: d.metadata })));
  },
);

server.tool(
  "search_org_corpus",
  "Full-text search across all of the org's documents (past grants, reports, budgets, boilerplate). Use to find supporting evidence for a specific claim.",
  { ...orgIdArg, query: z.string().describe("Search terms") },
  async ({ orgId, query }) => {
    const docs = await searchDocuments(orgId, query);
    return text(docs.map((d) => ({ kind: d.kind, title: d.title, excerpt: d.content.slice(0, 600) })));
  },
);

async function main(): Promise<void> {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  logger.info("org-knowledge MCP server connected over stdio");
}

main().catch((err) => {
  logger.error({ err }, "MCP server failed");
  process.exit(1);
});
