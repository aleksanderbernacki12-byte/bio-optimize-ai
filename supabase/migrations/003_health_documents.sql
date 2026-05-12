-- Health documents registry — one row per uploaded health document (all types)
create table public.health_documents (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users on delete cascade,
  document_type text not null check (document_type in (
    'blood_test', 'hormone_panel', 'urine_analysis', 'ekg',
    'sleep_report', 'dxa_scan', 'microbiome', 'radiology', 'journal', 'other'
  )),
  document_date timestamptz not null,
  raw_text      text not null default '',
  confidence    numeric(3,2) not null default 0,
  ai_summary    text not null default '',
  created_at    timestamptz not null default now()
);

-- Extracted health metrics — one row per data point (quantitative or qualitative)
create table public.health_metrics (
  id             uuid primary key default gen_random_uuid(),
  document_id    uuid not null references public.health_documents on delete cascade,
  user_id        uuid not null references auth.users on delete cascade,
  name           text not null,
  display_name   text not null default '',
  value_numeric  numeric,
  value_text     text,
  unit           text,
  reference_min  numeric,
  reference_max  numeric,
  reference_text text,
  is_abnormal    boolean not null default false,
  category       text not null default 'other',
  document_date  timestamptz not null,
  created_at     timestamptz not null default now()
);

create index health_documents_user_date_idx on public.health_documents (user_id, document_date desc);
create index health_metrics_user_date_idx   on public.health_metrics (user_id, document_date desc);
create index health_metrics_document_id_idx on public.health_metrics (document_id);

alter table public.health_documents enable row level security;
create policy "Users manage own health documents"
  on public.health_documents for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

alter table public.health_metrics enable row level security;
create policy "Users manage own health metrics"
  on public.health_metrics for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
