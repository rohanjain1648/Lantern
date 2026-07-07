-- Lantern schema. Multi-tenant: every row is scoped by org_id, and orgs are
-- keyed to a Slack team so one deployment serves many workspaces in isolation.

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS vector;

-- ── Organizations (one nonprofit per installed workspace) ──
CREATE TABLE IF NOT EXISTS orgs (
  id               UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  slack_team_id    TEXT NOT NULL UNIQUE,
  name             TEXT NOT NULL,
  mission          TEXT NOT NULL DEFAULT '',
  ein              TEXT,
  is_tax_exempt    BOOLEAN NOT NULL DEFAULT TRUE,
  geography        TEXT[] NOT NULL DEFAULT '{}',
  focus_areas      TEXT[] NOT NULL DEFAULT '{}',
  annual_budget_usd BIGINT,
  funding_channel  TEXT NOT NULL DEFAULT '#funding',
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ── Org knowledge corpus (past proposals, impact reports, docs) ──
-- Surfaced to the agent only through the Org-Knowledge MCP server.
CREATE TABLE IF NOT EXISTS org_documents (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  org_id      UUID NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  kind        TEXT NOT NULL,          -- 'past_grant' | 'impact_report' | 'budget' | 'boilerplate'
  title       TEXT NOT NULL,
  content     TEXT NOT NULL,
  metadata    JSONB NOT NULL DEFAULT '{}',
  embedding   vector(1536),           -- nullable; populated when embeddings are enabled
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_org_documents_org ON org_documents(org_id);

-- ── Discovered opportunities ──
CREATE TABLE IF NOT EXISTS opportunities (
  id             UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  org_id         UUID NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  dedupe_hash    TEXT NOT NULL,
  source         TEXT NOT NULL,
  external_id    TEXT,
  title          TEXT NOT NULL,
  funder         TEXT NOT NULL DEFAULT '',
  url            TEXT NOT NULL,
  summary        TEXT NOT NULL DEFAULT '',
  amount_min_usd BIGINT,
  amount_max_usd BIGINT,
  deadline       DATE,
  eligibility_text TEXT NOT NULL DEFAULT '',
  geography      TEXT[] NOT NULL DEFAULT '{}',
  discovered_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (org_id, dedupe_hash)          -- idempotent discovery
);
CREATE INDEX IF NOT EXISTS idx_opportunities_org ON opportunities(org_id);

-- ── Fit assessments (one per opportunity, replaceable) ──
CREATE TABLE IF NOT EXISTS fit_assessments (
  opportunity_id    UUID PRIMARY KEY REFERENCES opportunities(id) ON DELETE CASCADE,
  org_id            UUID NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  score             INT NOT NULL,
  eligible          BOOLEAN NOT NULL,
  eligibility_reason TEXT NOT NULL DEFAULT '',
  rationale         TEXT NOT NULL DEFAULT '',
  required_documents TEXT[] NOT NULL DEFAULT '{}',
  effort_estimate   TEXT NOT NULL DEFAULT 'medium',
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ── Pipeline (kanban state per opportunity) ──
CREATE TABLE IF NOT EXISTS pipeline (
  opportunity_id UUID PRIMARY KEY REFERENCES opportunities(id) ON DELETE CASCADE,
  org_id         UUID NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  stage          TEXT NOT NULL DEFAULT 'discovered',
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_pipeline_org ON pipeline(org_id);

-- ── Generated drafts ──
CREATE TABLE IF NOT EXISTS drafts (
  id             UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  opportunity_id UUID NOT NULL REFERENCES opportunities(id) ON DELETE CASCADE,
  org_id         UUID NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  narrative      TEXT NOT NULL,
  citations      JSONB NOT NULL DEFAULT '[]',
  guardrail_flags TEXT[] NOT NULL DEFAULT '{}',
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_drafts_opportunity ON drafts(opportunity_id);

-- ── Immutable audit trail (every agent action is logged) ──
CREATE TABLE IF NOT EXISTS audit_log (
  id         UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  org_id     UUID NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  actor      TEXT NOT NULL,          -- 'agent' | slack user id
  action     TEXT NOT NULL,
  detail     JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_audit_org ON audit_log(org_id, created_at DESC);
