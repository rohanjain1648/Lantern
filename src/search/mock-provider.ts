import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import type { SearchProvider } from "./provider.js";
import type { SearchHit, SearchQuery } from "../types.js";

const __dirname = dirname(fileURLToPath(import.meta.url));

interface Fixture {
  id: string;
  title: string;
  funder: string;
  url: string;
  snippet: string;
  published_at: string;
  geography: string[];
  amount_min_usd: number | null;
  amount_max_usd: number | null;
  deadline: string | null;
  eligibility: string;
}

/**
 * Offline provider backed by fixtures/grants.json so the entire product —
 * discovery, scoring, drafting, deadline nudges — runs and demos without any
 * external API. Naive relevance: ranks fixtures by query-term overlap.
 */
export class MockSearchProvider implements SearchProvider {
  readonly name = "mock-search";
  private cache: Fixture[] | null = null;

  private async load(): Promise<Fixture[]> {
    if (!this.cache) {
      const raw = await readFile(join(__dirname, "..", "..", "fixtures", "grants.json"), "utf8");
      this.cache = JSON.parse(raw) as Fixture[];
    }
    return this.cache;
  }

  async search(q: SearchQuery): Promise<SearchHit[]> {
    const fixtures = await this.load();
    const terms = q.query.toLowerCase().split(/\s+/).filter((t) => t.length > 2);

    const scored = fixtures
      .map((f) => {
        const hay = `${f.title} ${f.funder} ${f.snippet} ${f.eligibility} ${f.geography.join(" ")}`.toLowerCase();
        const overlap = terms.filter((t) => hay.includes(t)).length;
        return { f, overlap };
      })
      .filter((s) => s.overlap > 0)
      .sort((a, b) => b.overlap - a.overlap)
      .slice(0, q.maxResults ?? 15);

    return scored.map(({ f }) => ({
      source: "mock-search",
      externalId: f.id,
      title: f.title,
      funder: f.funder,
      url: f.url,
      snippet: f.snippet,
      publishedAt: f.published_at,
      raw: f as unknown as Record<string, unknown>,
    }));
  }
}
