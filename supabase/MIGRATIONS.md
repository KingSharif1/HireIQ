# Supabase migrations

Apply in numeric order on the remote project (`wsbbgznobxhjefaqbniv`). Use Supabase SQL editor or MCP when authenticated.

| # | File | Status | Notes |
|---|------|--------|-------|
| 001–018 | `supabase/migrations/00*.sql` | Applied | See STATUS.md |
| **019** | `019_ats_account_password.sql` | **Applied** (2026-08-13 via Supabase MCP) | Adds `applications.ats_account_password` for extension agentic apply + job timeline portal login |
| **020** | `020_forward_save_email.sql` | **Applied** (2026-08-13 via Supabase MCP) | `profiles.forward_save_email` unique — forward job postings into the tracker |
| **021** | `021_apply_runs.sql` | **Applied** (2026-08-13 via Supabase MCP) | `apply_runs` queue for Cloud Run / extension auto-apply (Task 148) |
| **022** | `022_ai_byok_and_usage.sql` | **Applied** | BYOK + `ai_usage_events` (Task 149) |
| **023** | `023_tailor_runs.sql` | **Applied** (2026-08-14 via Supabase MCP) | Durable AI tailor session — one in-flight run per job, max 2 Claude calls |
| **024** | `024_repo_intelligence.sql` | **Applied** (2026-09-17 via HireIQ Supabase MCP) | Per-commit GitHub repository intelligence cache with owner-only RLS |
| **025** | `025_ats_password_ciphertext.sql` | **N/A — documentation only** | Comment only, no schema change. App encrypts `applications.ats_account_password` (AES-256-GCM). Column stays TEXT so old plaintext rows still read. |
| **026** | `026_storage_buckets.sql` | **Pending** — run on the remote project (verified 2026-12-01: `resumes`/`exports` buckets return 404) | Idempotent private `resumes` and `exports` buckets plus owner-folder RLS (`{userId}/…`). Safe if the buckets already exist. |
| **027** | `027_job_leads.sql` | **Applied** (verified 2026-12-01: `job_leads` table exists via REST probe) | Job leads / discovery pipeline. |
| **028** | `028_credits.sql` | **Applied** (2026-11-23, hardened: `SET search_path` + revoke from anon/authenticated) | `credit_grants` + `credit_usages` + atomic `debit_credits()` RPC. |
| **029** | `029_linkedin_referrals.sql` | **Applied** (2026-11-23) | `linkedin_connections` + `referral_contacts` + `referral_outreach`. |
| **030** | `030_application_status_screen_skipped.sql` | **Applied** (2026-11-23) | `screening` + `skipped` application statuses. |
| **031** | `031_revoke_trigger_fn_execute.sql` | **Applied** (2026-11-23) | Revokes EXECUTE on `rls_auto_enable` / `set_updated_at` from anon/authenticated. |
| **032** | `032_ai_key_source_default_byok.sql` | **Not applied** | `ALTER COLUMN ai_key_source SET DEFAULT 'byok'`. Does not update existing rows. Apply manually when new accounts should stop inheriting HireIQ’s key. |

## Apply 026

```sql
-- supabase/migrations/026_storage_buckets.sql
-- Private resumes + exports buckets and owner-folder policies. Idempotent.
```

Verify:

```sql
SELECT id, public FROM storage.buckets WHERE id IN ('resumes', 'exports');
```

## Apply 025

```sql
-- supabase/migrations/025_ats_password_ciphertext.sql
-- Documents ciphertext-at-rest. Does not rewrite existing plaintext rows.
```

No schema change. New writes from the extension ATS-account route store ciphertext. Readers use `readStoredSecret()`.

## Apply 024

```sql
-- supabase/migrations/024_repo_intelligence.sql
-- Creates repo_intelligence + commit cache indexes + owner-only RLS
```

Verify:

```sql
SELECT column_name
FROM information_schema.columns
WHERE table_name = 'repo_intelligence'
ORDER BY ordinal_position;
```

Rollback (only if needed):

```sql
DROP TABLE IF EXISTS repo_intelligence;
```

## Apply 023

```sql
-- supabase/migrations/023_tailor_runs.sql
-- Creates tailor_runs + unique active index + RLS
```

Verify:

```sql
SELECT column_name
FROM information_schema.columns
WHERE table_name = 'tailor_runs'
ORDER BY ordinal_position;
```

Rollback (only if needed):

```sql
DROP TABLE IF EXISTS tailor_runs;
```

## Apply 021

## Apply 021

```sql
-- supabase/migrations/021_apply_runs.sql
-- Creates apply_runs + RLS + GRANT for authenticated
```

Verify:

```sql
SELECT column_name
FROM information_schema.columns
WHERE table_name = 'apply_runs'
ORDER BY ordinal_position;
```

Rollback (only if needed):

```sql
DROP TABLE IF EXISTS apply_runs;
```

## Apply 019

```sql
-- supabase/migrations/019_ats_account_password.sql
ALTER TABLE applications
  ADD COLUMN IF NOT EXISTS ats_account_password TEXT;

COMMENT ON COLUMN applications.ats_account_password IS
  'Employer portal password when HireIQ agentic apply created the account. User-visible on timeline.';
```

Verify:

```sql
SELECT column_name
FROM information_schema.columns
WHERE table_name = 'applications'
  AND column_name IN ('ats_account_email', 'ats_account_note', 'ats_account_password');
```

Rollback (only if needed):

```sql
ALTER TABLE applications DROP COLUMN IF EXISTS ats_account_password;
```
