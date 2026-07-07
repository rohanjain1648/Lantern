import type Groq from "groq-sdk";
import { getGroq, modelId, type Model } from "../llm/groq.js";
import { getOrgKnowledgeClient } from "../mcp/client.js";
import { getSearchProvider } from "../search/index.js";
import { logger } from "../logger.js";

/** A record of one tool the agent invoked — surfaced to the audit trail. */
export interface ToolTrace {
  name: string;
  input: Record<string, unknown>;
  ok: boolean;
}

export interface AgentResult {
  text: string;
  trace: ToolTrace[];
}

type ChatMessage = Groq.Chat.Completions.ChatCompletionMessageParam;
type ToolDef = Groq.Chat.Completions.ChatCompletionTool;

/** Built-in real-time search tool the agent can call for live grant guidelines. */
const SEARCH_TOOL_NAME = "search_grant_guidelines";
const searchToolDef: ToolDef = {
  type: "function",
  function: {
    name: SEARCH_TOOL_NAME,
    description:
      "Real-time web search for a grant's current public guidelines, eligibility rules, or deadlines. Use for up-to-date facts about the funder or opportunity.",
    parameters: {
      type: "object",
      properties: {
        query: { type: "string", description: "What to look up" },
      },
      required: ["query"],
    },
  },
};

/**
 * Core agentic loop. Gives the model the Org-Knowledge MCP tools plus
 * real-time search, then runs tool-call turns (OpenAI-style function calling,
 * as served by Groq) until the model produces a final answer. Bounded by
 * `maxSteps` so a misbehaving loop can't run forever.
 */
export async function runAgent(opts: {
  model: Model;
  system: string;
  user: string;
  maxTokens?: number;
  maxSteps?: number;
  allowSearch?: boolean;
  allowOrgKnowledge?: boolean;
}): Promise<AgentResult> {
  const maxSteps = opts.maxSteps ?? 8;
  const trace: ToolTrace[] = [];

  const tools: ToolDef[] = [];
  const mcp = opts.allowOrgKnowledge !== false ? await getOrgKnowledgeClient() : null;
  if (mcp) {
    for (const t of mcp.listTools()) {
      tools.push({
        type: "function",
        function: {
          name: t.name,
          description: t.description,
          parameters: t.inputSchema,
        },
      });
    }
  }
  if (opts.allowSearch) tools.push(searchToolDef);

  const messages: ChatMessage[] = [
    { role: "system", content: opts.system },
    { role: "user", content: opts.user },
  ];
  const groq = getGroq();

  for (let step = 0; step < maxSteps; step++) {
    const res = await groq.chat.completions.create({
      model: modelId(opts.model),
      max_tokens: opts.maxTokens ?? 2048,
      messages,
      tools: tools.length ? tools : undefined,
      tool_choice: tools.length ? "auto" : undefined,
    });

    const message = res.choices[0]?.message;
    const toolCalls = message?.tool_calls ?? [];

    if (!message || toolCalls.length === 0) {
      return { text: (message?.content ?? "").trim(), trace };
    }

    messages.push(message);

    for (const call of toolCalls) {
      const input = parseArguments(call.function.arguments);
      const { output, ok } = await dispatchTool(call.function.name, input, mcp);
      trace.push({ name: call.function.name, input, ok });
      messages.push({
        role: "tool",
        tool_call_id: call.id,
        content: output,
      });
    }
  }

  logger.warn({ maxSteps }, "agent hit step limit");
  return { text: "I ran out of steps before finishing. Please narrow the request.", trace };
}

function parseArguments(raw: string): Record<string, unknown> {
  try {
    return JSON.parse(raw) as Record<string, unknown>;
  } catch (err) {
    logger.warn({ err, raw }, "could not parse tool call arguments");
    return {};
  }
}

async function dispatchTool(
  name: string,
  input: Record<string, unknown>,
  mcp: Awaited<ReturnType<typeof getOrgKnowledgeClient>> | null,
): Promise<{ output: string; ok: boolean }> {
  try {
    if (name === SEARCH_TOOL_NAME) {
      const hits = await getSearchProvider().search({
        query: String(input.query ?? ""),
        maxResults: 5,
      });
      const output = hits.length
        ? hits.map((h) => `• ${h.title} — ${h.funder}\n  ${h.snippet}\n  ${h.url}`).join("\n\n")
        : "No results.";
      return { output, ok: true };
    }
    if (mcp && mcp.listTools().some((t) => t.name === name)) {
      return { output: await mcp.callTool(name, input), ok: true };
    }
    return { output: `Unknown tool: ${name}`, ok: false };
  } catch (err) {
    logger.error({ err, tool: name }, "tool dispatch failed");
    return { output: `Tool error: ${(err as Error).message}`, ok: false };
  }
}
