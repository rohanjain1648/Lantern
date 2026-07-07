import Groq from "groq-sdk";
import { getConfig } from "../config.js";
import { logger } from "../logger.js";

let client: Groq | null = null;

export function getGroq(): Groq {
  if (!client) client = new Groq({ apiKey: getConfig().groq.apiKey });
  return client;
}

export type Model = "draft" | "triage";

export function modelId(kind: Model): string {
  const { groq } = getConfig();
  return kind === "draft" ? groq.draftModel : groq.triageModel;
}

/**
 * One-shot completion that expects a single JSON object back. Used for
 * scoring and other structured tasks. Extracts the first JSON object even if
 * the model wraps it in prose, and validates via the supplied parser.
 */
export async function completeJson<T>(opts: {
  model: Model;
  system: string;
  user: string;
  maxTokens?: number;
  parse: (raw: unknown) => T;
}): Promise<T> {
  const res = await getGroq().chat.completions.create({
    model: modelId(opts.model),
    max_tokens: opts.maxTokens ?? 1024,
    messages: [
      { role: "system", content: opts.system },
      { role: "user", content: opts.user },
    ],
  });
  const text = res.choices[0]?.message?.content ?? "";
  const json = extractJson(text);
  return opts.parse(json);
}

function extractJson(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const candidate = fenced ? fenced[1]! : text;
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start === -1 || end === -1) {
    logger.error({ text }, "no JSON object in model output");
    throw new Error("Model did not return JSON");
  }
  return JSON.parse(candidate.slice(start, end + 1));
}
