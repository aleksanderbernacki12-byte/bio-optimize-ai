-- Bio-Optimize AI – initial schema
-- Run this in the Supabase SQL Editor or via `supabase db push`

-- ─── Extensions ──────────────────────────────────────────────────────────────
create extension if not exists "uuid-ossp";

-- ─── user_profiles ───────────────────────────────────────────────────────────
create table public.user_profiles (
  id               uuid primary key references auth.users (id) on delete cascade,
  email            text not null,
  full_name        text not null default '',
  date_of_birth    date,
  biological_sex   text check (biological_sex in ('male', 'female', 'other')),
  height_cm        numeric(5, 1),
  weight_kg        numeric(5, 1),
  created_at       timestamptz not null default now()
);

alter table public.user_profiles enable row level security;

create policy "Users can view own profile"
  on public.user_profiles for select
  using (auth.uid() = id);

create policy "Users can insert own profile"
  on public.user_profiles for insert
  with check (auth.uid() = id);

create policy "Users can update own profile"
  on public.user_profiles for update
  using (auth.uid() = id);

-- Auto-create profile row when a new user signs up
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.user_profiles (id, email)
  values (new.id, new.email);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- ─── biomarker_logs ──────────────────────────────────────────────────────────
create table public.biomarker_logs (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references auth.users (id) on delete cascade,
  category       text not null check (category in (
                   'iron', 'vitamins', 'hormones',
                   'inflammation', 'metabolic', 'cardiovascular'
                 )),
  name           text not null,
  value          numeric not null,
  unit           text not null,
  reference_min  numeric not null,
  reference_max  numeric not null,
  tested_at      timestamptz not null,
  created_at     timestamptz not null default now()
);

alter table public.biomarker_logs enable row level security;

create policy "Users can view own biomarker logs"
  on public.biomarker_logs for select
  using (auth.uid() = user_id);

create policy "Users can insert own biomarker logs"
  on public.biomarker_logs for insert
  with check (auth.uid() = user_id);

create policy "Users can delete own biomarker logs"
  on public.biomarker_logs for delete
  using (auth.uid() = user_id);

create index biomarker_logs_user_id_idx    on public.biomarker_logs (user_id);
create index biomarker_logs_tested_at_idx  on public.biomarker_logs (user_id, tested_at desc);
create index biomarker_logs_category_idx   on public.biomarker_logs (user_id, category);

-- ─── activity_logs ───────────────────────────────────────────────────────────
create table public.activity_logs (
  id                   uuid primary key default gen_random_uuid(),
  user_id              uuid not null references auth.users (id) on delete cascade,
  hrv                  numeric,
  resting_heart_rate   numeric,
  sleep_hours          numeric,
  sleep_quality        numeric check (sleep_quality between 0 and 10),
  steps                integer,
  active_calories      numeric,
  recorded_at          timestamptz not null,
  created_at           timestamptz not null default now()
);

alter table public.activity_logs enable row level security;

create policy "Users can view own activity logs"
  on public.activity_logs for select
  using (auth.uid() = user_id);

create policy "Users can insert own activity logs"
  on public.activity_logs for insert
  with check (auth.uid() = user_id);

create policy "Users can delete own activity logs"
  on public.activity_logs for delete
  using (auth.uid() = user_id);

create index activity_logs_user_id_idx     on public.activity_logs (user_id);
create index activity_logs_recorded_at_idx on public.activity_logs (user_id, recorded_at desc);

-- ─── coaching_insights ───────────────────────────────────────────────────────
create table public.coaching_insights (
  id                    uuid primary key default gen_random_uuid(),
  user_id               uuid not null references auth.users (id) on delete cascade,
  title                 text not null,
  body                  text not null,
  category              text not null check (category in ('training', 'nutrition', 'recovery', 'sleep')),
  priority              text not null check (priority in ('low', 'medium', 'high')),
  based_on_biomarkers   text[] not null default '{}',
  generated_at          timestamptz not null default now()
);

alter table public.coaching_insights enable row level security;

create policy "Users can view own coaching insights"
  on public.coaching_insights for select
  using (auth.uid() = user_id);

create policy "Users can insert own coaching insights"
  on public.coaching_insights for insert
  with check (auth.uid() = user_id);

create policy "Users can delete own coaching insights"
  on public.coaching_insights for delete
  using (auth.uid() = user_id);

create index coaching_insights_user_id_idx      on public.coaching_insights (user_id);
create index coaching_insights_generated_at_idx on public.coaching_insights (user_id, generated_at desc);
create index coaching_insights_priority_idx     on public.coaching_insights (user_id, priority);
