import type { KnownBlock } from "@slack/types";
import type { DraftResult, FitAssessment, Opportunity } from "../types.js";
import type { PipelineEntry } from "../db/opportunities.js";
import { daysUntil } from "../services/pipeline.js";

const STAGE_EMOJI: Record<string, string> = {
  discovered: "🔎",
  reviewing: "🧐",
  drafting: "✍️",
  submitted: "✅",
  dismissed: "🗂️",
};

function fmtMoney(min: number | null, max: number | null): string {
  if (min === null && max === null) return "amount unspecified";
  const f = (n: number) => `$${n.toLocaleString()}`;
  if (min !== null && max !== null && min !== max) return `${f(min)}–${f(max)}`;
  return f((max ?? min)!);
}

function deadlineLabel(deadline: string | null): string {
  if (!deadline) return "No deadline listed";
  const d = daysUntil(deadline);
  if (d === null) return "No deadline listed";
  if (d < 0) return `Deadline passed (${deadline})`;
  if (d === 0) return `Deadline is *today* (${deadline})`;
  if (d <= 7) return `⏰ *${d} day${d === 1 ? "" : "s"} left* — ${deadline}`;
  return `Due ${deadline} (${d} days)`;
}

/** Proactive post to #funding when a new, high-fit opportunity is discovered. */
export function newOpportunityBlocks(opp: Opportunity, fit: FitAssessment): KnownBlock[] {
  const eligMark = fit.eligible ? "✅ Eligible" : "⚠️ Check eligibility";
  return [
    {
      type: "header",
      text: { type: "plain_text", text: `🏮 New match: ${opp.title}`, emoji: true },
    },
    {
      type: "section",
      fields: [
        { type: "mrkdwn", text: `*Funder*\n${opp.funder}` },
        { type: "mrkdwn", text: `*Fit score*\n${fit.score}/100` },
        { type: "mrkdwn", text: `*Amount*\n${fmtMoney(opp.amountMinUsd, opp.amountMaxUsd)}` },
        { type: "mrkdwn", text: `*Eligibility*\n${eligMark}` },
      ],
    },
    {
      type: "section",
      text: { type: "mrkdwn", text: deadlineLabel(opp.deadline) },
    },
    {
      type: "section",
      text: { type: "mrkdwn", text: opp.summary },
    },
    {
      type: "context",
      elements: [
        {
          type: "mrkdwn",
          text: `*Why it fits:* ${fit.rationale}`,
        },
      ],
    },
    {
      type: "context",
      elements: [
        {
          type: "mrkdwn",
          text: `*Required docs:* ${fit.requiredDocuments.join(", ") || "not specified"} · *Effort:* ${fit.effortEstimate}`,
        },
      ],
    },
    {
      type: "actions",
      block_id: `opp_actions_${opp.id}`,
      elements: [
        {
          type: "button",
          action_id: "draft_application",
          style: "primary",
          text: { type: "plain_text", text: "Draft this", emoji: true },
          value: opp.id,
        },
        {
          type: "button",
          action_id: "dismiss_opportunity",
          text: { type: "plain_text", text: "Dismiss", emoji: true },
          value: opp.id,
        },
        {
          type: "button",
          action_id: "view_source",
          text: { type: "plain_text", text: "View source ↗", emoji: true },
          url: opp.url || undefined,
        },
      ],
    },
    { type: "divider" },
  ];
}

/** Draft delivered in-thread, with the citation list and any guardrail warning. */
export function draftBlocks(opp: Opportunity, draft: DraftResult): KnownBlock[] {
  const blocks: KnownBlock[] = [
    {
      type: "header",
      text: { type: "plain_text", text: `✍️ Draft: ${opp.title}`, emoji: true },
    },
  ];

  if (draft.guardrailFlags.length) {
    blocks.push({
      type: "section",
      text: {
        type: "mrkdwn",
        text: `⚠️ *Review before sending* — ${draft.guardrailFlags
          .map((f) => f.replace(/-/g, " "))
          .join(", ")}.`,
      },
    });
  }

  // Slack section text is capped at 3000 chars — split the narrative into chunks.
  for (const chunk of chunkText(draft.narrative, 2900)) {
    blocks.push({ type: "section", text: { type: "mrkdwn", text: chunk } });
  }

  if (draft.citations.length) {
    const lines = draft.citations
      .slice(0, 12)
      .map((c) => `• _${c.claim}_ — via ${c.source} (${c.reference})`)
      .join("\n");
    blocks.push({ type: "divider" });
    blocks.push({
      type: "context",
      elements: [{ type: "mrkdwn", text: `*Citations*\n${lines}` }],
    });
  }

  blocks.push({
    type: "actions",
    block_id: `draft_actions_${opp.id}`,
    elements: [
      {
        type: "button",
        action_id: "mark_submitted",
        style: "primary",
        text: { type: "plain_text", text: "Mark submitted", emoji: true },
        value: opp.id,
      },
    ],
  });

  return blocks;
}

function chunkText(text: string, size: number): string[] {
  if (text.length <= size) return [text];
  const out: string[] = [];
  for (let i = 0; i < text.length; i += size) out.push(text.slice(i, i + size));
  return out;
}

/** App Home pipeline dashboard, grouped by stage. */
export function homeBlocks(orgName: string, entries: PipelineEntry[]): KnownBlock[] {
  const blocks: KnownBlock[] = [
    {
      type: "header",
      text: { type: "plain_text", text: `🏮 Lantern — ${orgName}`, emoji: true },
    },
    {
      type: "context",
      elements: [{ type: "mrkdwn", text: "Your funding pipeline, kept current automatically." }],
    },
    { type: "divider" },
  ];

  if (entries.length === 0) {
    blocks.push({
      type: "section",
      text: { type: "mrkdwn", text: "No opportunities yet — Lantern is scanning. Check back soon, or run `/lantern scan` now." },
    });
    return blocks;
  }

  const stages: Array<[string, PipelineEntry["stage"]]> = [
    ["Discovered", "discovered"],
    ["Reviewing", "reviewing"],
    ["Drafting", "drafting"],
    ["Submitted", "submitted"],
  ];

  for (const [label, stage] of stages) {
    const items = entries.filter((e) => e.stage === stage);
    if (items.length === 0) continue;
    blocks.push({
      type: "section",
      text: { type: "mrkdwn", text: `*${STAGE_EMOJI[stage]} ${label} (${items.length})*` },
    });
    for (const e of items.slice(0, 8)) {
      const score = e.fit ? `${e.fit.score}/100` : "—";
      blocks.push({
        type: "section",
        text: {
          type: "mrkdwn",
          text: `• *${e.opportunity.title}* — ${e.opportunity.funder}\n  Fit ${score} · ${deadlineLabel(e.opportunity.deadline)}`,
        },
        accessory: {
          type: "button",
          action_id: "open_opportunity",
          text: { type: "plain_text", text: "Open", emoji: true },
          value: e.opportunityId,
        },
      });
    }
    blocks.push({ type: "divider" });
  }

  return blocks;
}

export function deadlineNudgeBlocks(entries: PipelineEntry[]): KnownBlock[] {
  const lines = entries
    .map((e) => `• *${e.opportunity.title}* — ${deadlineLabel(e.opportunity.deadline)} (stage: ${e.stage})`)
    .join("\n");
  return [
    {
      type: "section",
      text: { type: "mrkdwn", text: `⏰ *Upcoming grant deadlines*\n${lines}` },
    },
  ];
}
