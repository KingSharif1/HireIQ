-- New accounts default to their own Anthropic key.
-- Does NOT update existing profiles. A saved ai_key_source (including an
-- existing 'hireiq' choice) stays as stored.
--
-- handle_new_user() inserts profiles without naming ai_key_source, so new
-- rows pick up this default. Until this file is applied, migration 022's
-- DEFAULT 'hireiq' is still what Postgres uses.
-- Not applied to production by the change that added this file.

ALTER TABLE profiles
  ALTER COLUMN ai_key_source SET DEFAULT 'byok';

COMMENT ON COLUMN profiles.ai_key_source IS
  'hireiq = pooled ANTHROPIC_API_KEY; byok = user key in user_ai_secrets. New rows default to byok so a friend does not spend the shared key. Existing rows are left as saved.';

-- Rollback (does not rewrite existing rows either):
-- ALTER TABLE profiles ALTER COLUMN ai_key_source SET DEFAULT 'hireiq';
-- COMMENT ON COLUMN profiles.ai_key_source IS
--   'hireiq = pooled ANTHROPIC_API_KEY; byok = user key in user_ai_secrets.';
