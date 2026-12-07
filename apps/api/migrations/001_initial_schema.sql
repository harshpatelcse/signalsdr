-- ============================================================================
-- SignalSDR — PostgreSQL 16 Initial Schema
-- Includes strict idempotency constraints, partial scheduler index, and RLS.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Users (for standalone local/VPS JWT auth; compatible with Supabase Auth UUIDs)
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  full_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS workspaces (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id UUID NOT NULL,
  name TEXT NOT NULL,
  plan_tier TEXT NOT NULL DEFAULT 'FREE',
  byok_keys_encrypted TEXT, -- AES-256-GCM encrypted JSON
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS business_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  raw_text TEXT,
  source_urls JSONB DEFAULT '[]'::jsonb,
  uploaded_files JSONB DEFAULT '[]'::jsonb,
  extracted_markdown TEXT,
  business_summary JSONB DEFAULT '{}'::jsonb,
  cross_questions JSONB DEFAULT '[]'::jsonb,
  icp_blueprint JSONB,
  is_icp_locked BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS email_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  sender_name TEXT,
  domain TEXT NOT NULL,
  smtp_host TEXT NOT NULL,
  smtp_port INT NOT NULL DEFAULT 587,
  imap_host TEXT NOT NULL,
  imap_port INT NOT NULL DEFAULT 993,
  credentials_encrypted TEXT NOT NULL, -- AES-256-GCM encrypted JSON
  daily_limit INT NOT NULL DEFAULT 30,
  min_gap_seconds INT NOT NULL DEFAULT 300,
  dkim_selector TEXT DEFAULT 'default',
  dns_status JSONB DEFAULT '{"spf":"UNKNOWN","dkim":"UNKNOWN","dmarc":"UNKNOWN"}'::jsonb,
  health_status TEXT NOT NULL DEFAULT 'ACTIVE', -- ACTIVE | PAUSED | ERROR
  last_synced_uid BIGINT DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (workspace_id, email)
);

CREATE TABLE IF NOT EXISTS campaigns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  business_profile_id UUID NOT NULL REFERENCES business_profiles(id),
  name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'DRAFT', -- DRAFT | ACTIVE | PAUSED | COMPLETED
  schedule_window JSONB NOT NULL DEFAULT '{"days":[1,2,3,4,5],"start_hour":9,"end_hour":17,"tz":"UTC"}'::jsonb,
  custom_prompt_template TEXT NOT NULL,
  system_prompt_template TEXT NOT NULL DEFAULT '',
  assigned_inbox_ids UUID[] NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sequence_steps (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id UUID NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  step_order INT NOT NULL,
  delay_days INT NOT NULL DEFAULT 0,
  prompt_instruction TEXT NOT NULL,
  reply_in_thread BOOLEAN NOT NULL DEFAULT TRUE,
  UNIQUE (campaign_id, step_order)
);

CREATE TABLE IF NOT EXISTS leads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  campaign_id UUID NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  first_name TEXT,
  last_name TEXT,
  job_title TEXT,
  company_name TEXT,
  company_website TEXT,
  enrichment_data JSONB DEFAULT '{}'::jsonb,
  verification_status TEXT NOT NULL DEFAULT 'PENDING', -- PENDING | VALID | CATCH_ALL | INVALID
  sequence_status TEXT NOT NULL DEFAULT 'PENDING', -- PENDING | IN_PROGRESS | REPLIED | BOUNCED | UNSUBSCRIBED | COMPLETED
  assigned_inbox_id UUID REFERENCES email_accounts(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (campaign_id, email)
);

CREATE INDEX IF NOT EXISTS idx_leads_workspace_campaign
  ON leads (workspace_id, campaign_id);

CREATE INDEX IF NOT EXISTS idx_leads_workspace_email
  ON leads (workspace_id, lower(email));

CREATE TABLE IF NOT EXISTS outreach_emails (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  campaign_id UUID NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  lead_id UUID NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  step_number INT NOT NULL,
  email_account_id UUID NOT NULL REFERENCES email_accounts(id),
  subject TEXT NOT NULL,
  body_text TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'DRAFT', -- DRAFT | QUEUED | SENDING | SENT | FAILED | BOUNCED | CANCELLED
  scheduled_at TIMESTAMPTZ,
  sent_at TIMESTAMPTZ,
  smtp_message_id TEXT,
  in_reply_to TEXT,
  error_log TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (campaign_id, lead_id, step_number) -- Guarantees zero duplicate emails
);

-- Critical partial index for < 2ms scheduler polling even at millions of rows
CREATE INDEX IF NOT EXISTS idx_due_emails
  ON outreach_emails (scheduled_at)
  WHERE status = 'QUEUED';

CREATE INDEX IF NOT EXISTS idx_outreach_campaign_status
  ON outreach_emails (campaign_id, status);

CREATE TABLE IF NOT EXISTS replies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  campaign_id UUID NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  lead_id UUID NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  email_account_id UUID NOT NULL REFERENCES email_accounts(id),
  from_email TEXT NOT NULL,
  subject TEXT,
  body_snippet TEXT,
  imap_message_id TEXT,
  classification TEXT NOT NULL DEFAULT 'REPLY', -- REPLY | OOO | UNSUBSCRIBE | BOUNCE
  sentiment TEXT,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  received_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_replies_workspace_received
  ON replies (workspace_id, received_at DESC);

CREATE TABLE IF NOT EXISTS suppression_list (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  email_or_domain TEXT NOT NULL,
  reason TEXT NOT NULL, -- UNSUBSCRIBED | BOUNCED | MANUAL
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (workspace_id, email_or_domain)
);

CREATE TABLE IF NOT EXISTS background_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  queue_name TEXT NOT NULL,
  job_type TEXT NOT NULL,
  entity_id UUID,
  status TEXT NOT NULL DEFAULT 'QUEUED', -- QUEUED | RUNNING | COMPLETED | FAILED | DLQ
  total_items INT NOT NULL DEFAULT 0,
  processed_items INT NOT NULL DEFAULT 0,
  result_meta JSONB DEFAULT '{}'::jsonb,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================================
-- Multi-Tenant Row-Level Security (RLS)
-- Activated when app.current_workspace_id GUC is set on DB session/transaction.
-- ============================================================================
ALTER TABLE business_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE email_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE outreach_emails ENABLE ROW LEVEL SECURITY;
ALTER TABLE replies ENABLE ROW LEVEL SECURITY;
ALTER TABLE suppression_list ENABLE ROW LEVEL SECURITY;
ALTER TABLE background_jobs ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'business_profiles',
    'email_accounts',
    'campaigns',
    'leads',
    'outreach_emails',
    'replies',
    'suppression_list',
    'background_jobs'
  ]
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS workspace_isolation_policy ON %I', t);
    EXECUTE format(
      'CREATE POLICY workspace_isolation_policy ON %I USING (current_setting(''app.current_workspace_id'', true) IS NULL OR current_setting(''app.current_workspace_id'', true) = '''' OR workspace_id = current_setting(''app.current_workspace_id'', true)::uuid)',
      t
    );
  END LOOP;
END $$;
