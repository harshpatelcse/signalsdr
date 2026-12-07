-- Allow personalized outreach drafts to be generated and previewed before connecting a subdomain inbox.
ALTER TABLE IF EXISTS outreach_emails
  ALTER COLUMN email_account_id DROP NOT NULL;
