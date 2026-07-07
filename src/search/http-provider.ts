import type { SearchProvider } from "./provider.js";
import type { SearchHit, SearchQuery } from "../types.js";
import { logger } from "../logger.js";

/**
 * Adapter for the Tavily Real-Time Search API.
 * Normalizes the response into SearchHit[]. Fails soft: on error it returns []
 * so a flaky upstream degrades discovery instead of crashing the loop.
 */
export class HttpSearchProvider implements SearchProvider {
  readonly name = "tavily-search";

  constructor(
    private readonly apiUrl: string,
    private readonly apiKey: string | undefined,
  ) {}

  async search(q: SearchQuery): Promise<SearchHit[]> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15_000);
    try {
      const res = await fetch(this.apiUrl, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(this.apiKey ? { authorization: `Bearer ${this.apiKey}` } : {}),
        },
        body: JSON.stringify({
          query: q.query,
          search_depth: "basic",
          max_results: q.maxResults ?? 15,
          include_answer: false,
        }),
        signal: controller.signal,
      });
      if (!res.ok) {
        logger.warn({ status: res.status }, "search API non-200");
        return [];
      }
      const body = (await res.json()) as { results?: RawResult[] };
      return (body.results ?? []).map(normalize);
    } catch (err) {
      logger.warn({ err }, "search API request failed");
      return [];
    } finally {
      clearTimeout(timeout);
    }
  }
}

interface RawResult {
  title?: string;
  url?: string;
  content?: string;
  score?: number;
  [k: string]: unknown;
}

function normalize(r: RawResult): SearchHit {
  return {
    source: "tavily",
    externalId: r.url ?? null, // Tavily results typically don't have IDs, URL is a good unique proxy
    title: r.title ?? "Untitled opportunity",
    funder: "", // Tavily doesn't extract 'funder' specifically
    url: r.url ?? "",
    snippet: r.content ?? "",
    publishedAt: null,
    raw: r,
  };
}
