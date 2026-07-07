import type { Citation, DraftResult } from "../types.js";
import { logger } from "../logger.js";

/**
 * Parse a model draft into narrative + citations, and flag groundedness
 * problems. This is the anti-hallucination boundary: if the model slipped a
 * dollar figure or a metric into the narrative without a citation, we surface
 * it as a flag rather than silently shipping an unverified claim.
 */
export function parseDraft(opportunityId: string, raw: string): DraftResult {
  const [narrativePart, citationPart] = splitOnMarker(raw, "---CITATIONS---");
  const narrative = narrativePart.trim();
  const citations = parseCitations(citationPart);
  const flags = detectFlags(narrative, citations);

  return { opportunityId, narrative, citations, guardrailFlags: flags };
}

function splitOnMarker(raw: string, marker: string): [string, string] {
  const idx = raw.indexOf(marker);
  if (idx === -1) return [raw, ""];
  return [raw.slice(0, idx), raw.slice(idx + marker.length)];
}

function parseCitations(part: string): Citation[] {
  if (!part.trim()) return [];
  const start = part.indexOf("[");
  const end = part.lastIndexOf("]");
  if (start === -1 || end === -1) return [];
  try {
    const arr = JSON.parse(part.slice(start, end + 1)) as Citation[];
    return Array.isArray(arr) ? arr : [];
  } catch (err) {
    logger.warn({ err }, "could not parse citation block");
    return [];
  }
}

const MONEY_RE = /\$\s?\d[\d,]*(?:\.\d+)?|\b\d[\d,]*\s?(?:dollars|USD)\b/i;
const METRIC_RE = /\b\d{1,3}(?:\.\d+)?\s?%|\b\d{2,}\s+(?:students|participants|youth|people|families)\b/i;

function detectFlags(narrative: string, citations: Citation[]): string[] {
  const flags: string[] = [];

  // The model was told to write [NEEDS: ...] instead of inventing missing facts.
  if (/\[NEEDS:/i.test(narrative)) flags.push("missing-facts-flagged");

  // Money or impact metrics present but zero citations → likely ungrounded.
  const hasMoney = MONEY_RE.test(narrative);
  const hasMetric = METRIC_RE.test(narrative);
  if ((hasMoney || hasMetric) && citations.length === 0) {
    flags.push("uncited-quantitative-claims");
  }
  if (citations.length === 0) flags.push("no-citations");

  return flags;
}

/** True when a draft is safe to present without a prominent warning. */
export function isDraftClean(d: DraftResult): boolean {
  const blocking = new Set(["uncited-quantitative-claims", "no-citations"]);
  return !d.guardrailFlags.some((f) => blocking.has(f));
}
