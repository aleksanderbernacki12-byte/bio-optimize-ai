-- Prevent users from self-setting is_premium via direct Supabase API calls.
-- Replaces the open UPDATE policy with one that locks is_premium to its
-- current value for regular users. Only service-role operations (Edge
-- Functions using SUPABASE_SERVICE_ROLE_KEY) bypass RLS and can write it.

DROP POLICY IF EXISTS "Users can update own profile" ON public.user_profiles;

CREATE POLICY "Users can update own profile"
  ON public.user_profiles FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (
    auth.uid() = id
    AND is_premium = (
      SELECT is_premium FROM public.user_profiles WHERE id = auth.uid()
    )
  );
