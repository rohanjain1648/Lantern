import { computeFit } from "../src/services/scoring.js";
import { parseDraft, isDraftClean } from "../src/agent/guardrails.js";
import { evalCases } from "./dataset.js";
import { logger } from "../src/logger.js";

/**
 * Tiny eval harness — run before every demo (`npm run eval`).
 *
 * Part 1: fit-scoring precision against 10 labeled org×grant pairs covering
 * strong matches, wrong-focus, wrong-geography, and legal-status edge cases
 * (501(c)(3) vs. fiscal sponsorship). Pure LLM calls, no DB required.
 *
 * Part 2: groundedness guardrail unit checks — synthetic model outputs fed
 * through parseDraft() to confirm uncited financial/impact claims are always
 * flagged, with no network calls.
 */
async function runFitScoringEval(): Promise<{ pass: number; total: number }> {
  console.log("\n=== Part 1: Fit-scoring precision (%d cases) ===\n".replace("%d", String(evalCases.length)));
  let pass = 0;

  for (const c of evalCases) {
    const fit = await computeFit(c.org, c.opportunity);
    const eligibleOk = fit.eligible === c.expectEligible;
    const scoreOk = fit.score >= c.expectScoreAtLeast && fit.score <= c.expectScoreAtMost;
    const ok = eligibleOk && scoreOk;
    if (ok) pass++;

    const mark = ok ? "✅" : "❌";
    console.log(
      `${mark} ${c.name}\n   got: score=${fit.score} eligible=${fit.eligible} | expected: [${c.expectScoreAtLeast}-${c.expectScoreAtMost}] eligible=${c.expectEligible}`,
    );
    if (!ok) console.log(`   rationale: ${fit.rationale}`);
  }

  console.log(`\nFit-scoring: ${pass}/${evalCases.length} passed.\n`);
  return { pass, total: evalCases.length };
}

function runGroundednessEval(): { pass: number; total: number } {
  console.log("=== Part 2: Groundedness guardrail checks (synthetic, offline) ===\n");

  const cases: Array<{ name: string; raw: string; expectClean: boolean }> = [
    {
      name: "Cited financial + impact claims → clean",
      raw: `Organization Overview: CodeBright served 480 students in 2025, per our impact report.
Budget Summary: our FY2026 indirect cost rate is 12%, per our approved budget.
---CITATIONS---
[
  {"claim": "480 students in 2025", "source": "org", "reference": "get_impact_metrics"},
  {"claim": "12% indirect cost rate", "source": "org", "reference": "get_budget"}
]`,
      expectClean: true,
    },
    {
      name: "Uncited dollar figure → flagged",
      raw: `Budget Summary: we will use the $75,000 to hire two instructors.
---CITATIONS---
[]`,
      expectClean: false,
    },
    {
      name: "Uncited impact metric → flagged",
      raw: `Statement of Need: last year we served 900 students across our region.
---CITATIONS---
[]`,
      expectClean: false,
    },
    {
      name: "Missing fact honestly flagged with [NEEDS:] → not clean but not silently fabricated",
      raw: `Budget Summary: [NEEDS: confirmed indirect cost rate from finance team].
---CITATIONS---
[]`,
      expectClean: false,
    },
  ];

  let pass = 0;
  for (const c of cases) {
    const draft = parseDraft("eval-draft", c.raw);
    const clean = isDraftClean(draft);
    const ok = clean === c.expectClean;
    if (ok) pass++;
    console.log(`${ok ? "✅" : "❌"} ${c.name} — flags: [${draft.guardrailFlags.join(", ") || "none"}]`);
  }

  console.log(`\nGroundedness: ${pass}/${cases.length} passed.\n`);
  return { pass, total: cases.length };
}

async function main(): Promise<void> {
  const groundedness = runGroundednessEval();
  const fit = await runFitScoringEval();

  const totalPass = groundedness.pass + fit.pass;
  const totalCases = groundedness.total + fit.total;
  console.log(`=== Overall: ${totalPass}/${totalCases} ===`);
  if (totalPass < totalCases) process.exitCode = 1;
}

main().catch((err) => {
  logger.error({ err }, "eval run failed");
  process.exit(1);
});
