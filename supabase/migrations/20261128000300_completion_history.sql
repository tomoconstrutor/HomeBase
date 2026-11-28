alter table homebase_private.reopened_completions enable row level security;
grant select on homebase_private.reopened_completions to authenticated;
create policy household_reads_completion_history on homebase_private.reopened_completions
  for select to authenticated using ((select homebase_private.is_household_account()));

create function public.completion_history()
returns table (chore_id uuid, completed_at timestamptz, completed_by uuid, reopened boolean)
language sql stable set search_path = ''
as $$
  select c.id as chore_id, c.completed_at, c.completed_by, false as reopened
  from public.chores c where c.completed_at is not null
  union all
  select h.chore_id, h.completed_at, h.completed_by, true from homebase_private.reopened_completions h
  order by completed_at desc, chore_id;
$$;
revoke all on function public.completion_history() from public, anon, authenticated;
grant execute on function public.completion_history() to authenticated;
