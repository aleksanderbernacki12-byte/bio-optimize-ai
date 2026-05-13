-- Global configuration table for server-side feature flags.
-- Primary use case: maintenance mode kill-switch that can be toggled
-- from the Supabase dashboard without a code deploy.
-- Fail-open: if the table is unreachable the app falls back to enabled=false.

CREATE TABLE IF NOT EXISTS public.global_config (
  key        TEXT PRIMARY KEY,
  value      JSONB NOT NULL DEFAULT '{}',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.global_config ENABLE ROW LEVEL SECURITY;

-- Any authenticated or anonymous client can read; no client writes allowed.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename  = 'global_config'
      AND policyname = 'Public read global_config'
  ) THEN
    CREATE POLICY "Public read global_config"
      ON public.global_config FOR SELECT
      USING (true);
  END IF;
END $$;

INSERT INTO public.global_config (key, value)
VALUES ('maintenance', '{"enabled": false, "message": null}')
ON CONFLICT (key) DO NOTHING;
