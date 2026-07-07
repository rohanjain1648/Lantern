import { createHash } from "node:crypto";

/**
 * Stable dedupe key for a discovered opportunity. Two hits that refer to the
 * same grant (same source + external id, or same source + normalized url)
 * collapse to one row, so the discovery loop is safe to re-run.
 */
export function dedupeHash(source: string, externalId: string | null, url: string): string {
  const key = externalId
    ? `${source.toLowerCase()}::${externalId.toLowerCase()}`
    : `${source.toLowerCase()}::${normalizeUrl(url)}`;
  return createHash("sha256").update(key).digest("hex").slice(0, 32);
}

function normalizeUrl(url: string): string {
  try {
    const u = new URL(url);
    u.hash = "";
    u.search = "";
    return `${u.host}${u.pathname}`.replace(/\/$/, "").toLowerCase();
  } catch {
    return url.trim().toLowerCase();
  }
}
