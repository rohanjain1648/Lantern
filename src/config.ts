import "dotenv/config";
import { z } from "zod";

/**
 * Central, validated configuration. Fails fast at boot if the environment
 * is misconfigured rather than throwing deep inside a request handler.
 */
const schema = z.object({
  nodeEnv: z.enum(["development", "test", "production"]).default("development"),
  logLevel: z.string().default("info"),

  slack: z.object({
    botToken: z.string().min(1),
    appToken: z.string().min(1),
    signingSecret: z.string().min(1),
    fundingChannel: z.string().default("#funding"),
  }),

  groq: z.object({
    apiKey: z.string().min(1),
    // Larger model, multi-step tool use for drafting + grounded Q&A.
    draftModel: z.string().default("openai/gpt-oss-120b"),
    // Fast/cheap, no tool use — pure JSON classification for fit-scoring.
    triageModel: z.string().default("llama-3.1-8b-instant"),
  }),

  search: z.object({
    provider: z.enum(["mock", "http"]).default("mock"),
    apiUrl: z.string().optional(),
    apiKey: z.string().optional(),
  }),

  databaseUrl: z.string().min(1),

  mcp: z.object({
    command: z.string().default("npx"),
    args: z.array(z.string()).default(["tsx", "src/mcp/org-knowledge-server.ts"]),
  }),

  discoveryCron: z.string().default("0 8 * * *"),
});

export type Config = z.infer<typeof schema>;

function load(): Config {
  const parsed = schema.safeParse({
    nodeEnv: process.env.NODE_ENV,
    logLevel: process.env.LOG_LEVEL,
    slack: {
      botToken: process.env.SLACK_BOT_TOKEN,
      appToken: process.env.SLACK_APP_TOKEN,
      signingSecret: process.env.SLACK_SIGNING_SECRET,
      fundingChannel: process.env.LANTERN_FUNDING_CHANNEL,
    },
    groq: {
      apiKey: process.env.GROQ_API_KEY,
      draftModel: process.env.LANTERN_MODEL_DRAFT,
      triageModel: process.env.LANTERN_MODEL_TRIAGE,
    },
    search: {
      provider: process.env.SEARCH_PROVIDER,
      apiUrl: process.env.SEARCH_API_URL,
      apiKey: process.env.SEARCH_API_KEY,
    },
    databaseUrl: process.env.DATABASE_URL,
    mcp: {
      command: process.env.MCP_ORG_COMMAND,
      args: process.env.MCP_ORG_ARGS?.split(",").map((s) => s.trim()).filter(Boolean),
    },
    discoveryCron: process.env.DISCOVERY_CRON,
  });

  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((i) => `  • ${i.path.join(".")}: ${i.message}`)
      .join("\n");
    throw new Error(`Invalid configuration:\n${issues}\n\nCopy .env.example to .env and fill it in.`);
  }
  return parsed.data;
}

let cached: Config | null = null;
export function getConfig(): Config {
  if (!cached) cached = load();
  return cached;
}
