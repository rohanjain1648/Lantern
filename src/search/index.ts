import { getConfig } from "../config.js";
import { logger } from "../logger.js";
import type { SearchProvider } from "./provider.js";
import { MockSearchProvider } from "./mock-provider.js";
import { HttpSearchProvider } from "./http-provider.js";

let provider: SearchProvider | null = null;

/**
 * Resolve the configured provider. Falls back to the mock when `http` is
 * selected but no URL is set, so a half-configured env still runs.
 */
export function getSearchProvider(): SearchProvider {
  if (provider) return provider;
  const { search } = getConfig();
  if (search.provider === "http" && search.apiUrl) {
    provider = new HttpSearchProvider(search.apiUrl, search.apiKey);
  } else {
    if (search.provider === "http") {
      logger.warn("SEARCH_PROVIDER=http but SEARCH_API_URL missing — using mock provider");
    }
    provider = new MockSearchProvider();
  }
  logger.info({ provider: provider.name }, "search provider ready");
  return provider;
}

export type { SearchProvider } from "./provider.js";
