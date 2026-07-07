/**
 * Offline smoke test — no API keys, no database, no Slack connection.
 * Exercises the mock search provider and the guardrail parser to confirm the
 * demo path works even with nothing configured. Not part of the eval suite;
 * just a fast sanity check.
 */
import { MockSearchProvider } from "../src/search/mock-provider.js";
import { parseDraft, isDraftClean } from "../src/agent/guardrails.js";
import { dedupeHash } from "../src/util/hash.js";

async function main(): Promise<void> {
  const search = new MockSearchProvider();
  const hits = await search.search({ query: "youth STEM education grant Oregon Washington nonprofit" });
  console.log(`Mock search returned ${hits.length} hit(s):`);
  for (const h of hits) console.log(`  - ${h.title} (${h.funder})`);
  if (hits.length === 0) throw new Error("expected at least one fixture match");

  const hash1 = dedupeHash(hits[0]!.source, hits[0]!.externalId, hits[0]!.url);
  const hash2 = dedupeHash(hits[0]!.source, hits[0]!.externalId, hits[0]!.url);
  console.log(`Dedupe hash stable: ${hash1 === hash2}`);
  if (hash1 !== hash2) throw new Error("dedupeHash is not stable");

  const clean = parseDraft("smoke", `Overview: cited example.\n---CITATIONS---\n[{"claim":"x","source":"org","reference":"y"}]`);
  const dirty = parseDraft("smoke", `Overview: we served 900 students and spent $50,000.\n---CITATIONS---\n[]`);
  console.log(`Clean draft passes isDraftClean: ${isDraftClean(clean)}`);
  console.log(`Dirty draft flagged: ${!isDraftClean(dirty)} (flags: ${dirty.guardrailFlags.join(", ")})`);
  if (!isDraftClean(clean) || isDraftClean(dirty)) throw new Error("guardrail logic regressed");

  console.log("\n✅ Smoke test passed — search, dedupe, and guardrails all behave offline.");
}

main().catch((err) => {
  console.error("❌ Smoke test failed:", err);
  process.exit(1);
});
