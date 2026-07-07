import { query } from "./pool.js";

export interface OrgDocument {
  id: string;
  orgId: string;
  kind: "past_grant" | "impact_report" | "budget" | "boilerplate";
  title: string;
  content: string;
  metadata: Record<string, unknown>;
}

interface DocRow {
  id: string;
  org_id: string;
  kind: OrgDocument["kind"];
  title: string;
  content: string;
  metadata: Record<string, unknown>;
}

const toDoc = (r: DocRow): OrgDocument => ({
  id: r.id,
  orgId: r.org_id,
  kind: r.kind,
  title: r.title,
  content: r.content,
  metadata: r.metadata,
});

export async function insertDocument(d: Omit<OrgDocument, "id">): Promise<void> {
  await query(
    `INSERT INTO org_documents (org_id, kind, title, content, metadata)
     VALUES ($1,$2,$3,$4,$5)`,
    [d.orgId, d.kind, d.title, d.content, JSON.stringify(d.metadata)],
  );
}

export async function listDocuments(orgId: string, kind?: OrgDocument["kind"]): Promise<OrgDocument[]> {
  const r = kind
    ? await query<DocRow>(
        "SELECT * FROM org_documents WHERE org_id = $1 AND kind = $2 ORDER BY created_at DESC",
        [orgId, kind],
      )
    : await query<DocRow>("SELECT * FROM org_documents WHERE org_id = $1 ORDER BY created_at DESC", [
        orgId,
      ]);
  return r.rows.map(toDoc);
}

/**
 * Keyword search across an org's corpus. A production build swaps this for
 * pgvector cosine similarity on `embedding`; the interface stays identical so
 * the MCP server and agent don't change.
 */
export async function searchDocuments(orgId: string, q: string, limit = 5): Promise<OrgDocument[]> {
  const r = await query<DocRow>(
    `SELECT * FROM org_documents
     WHERE org_id = $1
       AND (title ILIKE '%'||$2||'%' OR content ILIKE '%'||$2||'%')
     ORDER BY created_at DESC
     LIMIT $3`,
    [orgId, q, limit],
  );
  return r.rows.map(toDoc);
}
