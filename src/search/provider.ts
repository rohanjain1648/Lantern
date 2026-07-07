import type { SearchHit, SearchQuery } from "../types.js";

/** Pluggable real-time search. Swap implementations without touching callers. */
export interface SearchProvider {
  readonly name: string;
  search(q: SearchQuery): Promise<SearchHit[]>;
}
