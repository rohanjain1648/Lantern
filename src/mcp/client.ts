import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { getConfig } from "../config.js";
import { logger } from "../logger.js";

/**
 * Thin wrapper around an MCP stdio client connected to the Org-Knowledge
 * server. Spawns the server process, lists its tools, and exposes them in the
 * shape the agent's tool-use loop expects. A single long-lived connection is
 * shared across the app.
 */
export interface McpTool {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

export class OrgKnowledgeClient {
  private client: Client | null = null;
  private tools: McpTool[] = [];

  async connect(): Promise<void> {
    if (this.client) return;
    const { mcp } = getConfig();
    const transport = new StdioClientTransport({
      command: mcp.command,
      args: mcp.args,
      env: process.env as Record<string, string>,
    });
    const client = new Client({ name: "lantern-agent", version: "1.0.0" }, { capabilities: {} });
    await client.connect(transport);
    const { tools } = await client.listTools();
    this.tools = tools.map((t) => ({
      name: t.name,
      description: t.description ?? "",
      inputSchema: (t.inputSchema ?? { type: "object", properties: {} }) as Record<string, unknown>,
    }));
    this.client = client;
    logger.info({ tools: this.tools.map((t) => t.name) }, "connected to Org-Knowledge MCP");
  }

  listTools(): McpTool[] {
    return this.tools;
  }

  async callTool(name: string, args: Record<string, unknown>): Promise<string> {
    if (!this.client) throw new Error("MCP client not connected");
    const res = await this.client.callTool({ name, arguments: args });
    const content = (res.content ?? []) as Array<{ type: string; text?: string }>;
    return content
      .filter((c) => c.type === "text")
      .map((c) => c.text ?? "")
      .join("\n");
  }

  async close(): Promise<void> {
    await this.client?.close();
    this.client = null;
  }
}

let shared: OrgKnowledgeClient | null = null;
export async function getOrgKnowledgeClient(): Promise<OrgKnowledgeClient> {
  if (!shared) {
    shared = new OrgKnowledgeClient();
    await shared.connect();
  }
  return shared;
}
