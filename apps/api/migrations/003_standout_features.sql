-- ============================================================================
-- SignalSDR v2.0 Standout Free Stack Upgrade
-- Adds Evidence Ledger, ICP Fit Scoring, Port-25-Free Verification Signals,
-- Self-Warmup Ramp, A/B Copy QA, Granular Reply Intent / OOO Resume,
-- Outbound Webhooks, Cal.com Auto-Stop, and Visitor Signal Tracking.
-- ============================================================================

ALTER TABLE IF EXISTS workspaces
  ADD COLUMN IF NOT EXISTS outbound_webhooks JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS cal_booking_url TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS cal_webhook_secret TEXT NOT NULL DEFAULT '';

ALTER TABLE IF EXISTS leads
  ADD COLUMN IF NOT EXISTS lead_timezone TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS verification_confidence INT NOT NULL DEFAULT 50,
  ADD COLUMN IF NOT EXISTS verification_signals JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS icp_fit_score INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS evidence_ledger JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS snoozed_until TIMESTAMPTZ;

ALTER TABLE IF EXISTS email_accounts
  ADD COLUMN IF NOT EXISTS warmup_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS warmup_day INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS warmup_started_at TIMESTAMPTZ;

ALTER TABLE IF EXISTS campaigns
  ADD COLUMN IF NOT EXISTS ab_test_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS ab_variants JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS timezone_aware BOOLEAN NOT NULL DEFAULT TRUE;

ALTER TABLE IF EXISTS outreach_emails
  ADD COLUMN IF NOT EXISTS variant_label TEXT NOT NULL DEFAULT 'A',
  ADD COLUMN IF NOT EXISTS qa_score INT NOT NULL DEFAULT 100,
  ADD COLUMN IF NOT EXISTS qa_warnings JSONB NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE IF EXISTS replies
  ADD COLUMN IF NOT EXISTS intent_label TEXT NOT NULL DEFAULT 'GENERAL',
  ADD COLUMN IF NOT EXISTS ooo_return_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS referral_email TEXT NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS visitor_signals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  ip_hash TEXT NOT NULL,
  asn TEXT NOT NULL DEFAULT '',
  company_name TEXT NOT NULL DEFAULT '',
  domain TEXT NOT NULL DEFAULT '',
  page_path TEXT NOT NULL DEFAULT '/',
  referrer TEXT NOT NULL DEFAULT '',
  country TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_visitor_signals_workspace_created
  ON visitor_signals (workspace_id, created_at DESC);

ALTER TABLE visitor_signals ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  DROP POLICY IF EXISTS workspace_isolation_policy ON visitor_signals;
  CREATE POLICY workspace_isolation_policy ON visitor_signals
    USING (
      current_setting('app.current_workspace_id', true) IS NULL
      OR current_setting('app.current_workspace_id', true) = ''
      OR workspace_id = current_setting('app.current_workspace_id', true)::uuid
    );
END $$;
