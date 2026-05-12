create table if not exists bio_age_estimates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  biological_age numeric not null,
  chronological_age numeric not null,
  delta numeric not null,
  confidence text not null check (confidence in ('high', 'medium', 'low')),
  positive_factors text[] not null default '{}',
  negative_factors text[] not null default '{}',
  potential_improvement_years numeric not null default 0,
  missing_key_biomarkers text[] not null default '{}',
  reasoning text not null default '',
  calculated_at timestamptz not null default now()
);

alter table bio_age_estimates enable row level security;

create policy "Users can read their own bio age estimates"
  on bio_age_estimates for select
  using (auth.uid() = user_id);

create policy "Users can insert their own bio age estimates"
  on bio_age_estimates for insert
  with check (auth.uid() = user_id);

create policy "Users can delete their own bio age estimates"
  on bio_age_estimates for delete
  using (auth.uid() = user_id);
