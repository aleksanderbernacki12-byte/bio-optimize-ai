-- Lägg till 'correlation' i coaching_insights category-constraint
alter table public.coaching_insights
  drop constraint coaching_insights_category_check;

alter table public.coaching_insights
  add constraint coaching_insights_category_check
  check (category in ('training', 'nutrition', 'recovery', 'sleep', 'correlation'));
