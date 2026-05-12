-- Add premium flag to user_profiles
-- Run this against your Supabase project via the SQL editor or CLI

alter table public.user_profiles
  add column if not exists is_premium boolean not null default false;
