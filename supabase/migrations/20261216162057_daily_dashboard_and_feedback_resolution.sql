create function public.home_dashboard()
returns jsonb
language plpgsql stable security invoker set search_path = ''
as $$
begin
  if not homebase_private.is_household_account() then
    raise insufficient_privilege;
  end if;
  return jsonb_build_object(
    'members', coalesce((select jsonb_agg(m order by lower(m.name)) from public.members m), '[]'),
    'categories', coalesce((select jsonb_agg(c order by lower(c.name)) from public.categories c), '[]'),
    'chores', coalesce((select jsonb_agg(c order by c.due_on nulls last, c.title, c.id) from public.chores c), '[]')
  );
end;
$$;
revoke all on function public.home_dashboard() from public, anon, authenticated;
grant execute on function public.home_dashboard() to authenticated;

create function public.grocery_counts()
returns jsonb
language sql stable security invoker set search_path = ''
as $$
  select jsonb_build_object('total', count(*), 'bought', count(*) filter (where bought))
  from public.grocery_items;
$$;
revoke all on function public.grocery_counts() from public, anon, authenticated;
grant execute on function public.grocery_counts() to authenticated;

alter table public.family_feedback
  add column resolved_by uuid references public.members(id),
  add column resolved_at timestamptz,
  add constraint family_feedback_resolution_complete check ((resolved_by is null) = (resolved_at is null));

grant update (resolved_by) on public.family_feedback to authenticated;
create policy household_resolves_feedback on public.family_feedback for update to authenticated
  using ((select homebase_private.is_household_account()) and resolved_at is null)
  with check ((select homebase_private.is_household_account()) and resolved_by is not null);

create function homebase_private.stamp_feedback_resolution()
returns trigger language plpgsql set search_path = ''
as $$
begin
  new.resolved_at := statement_timestamp();
  return new;
end;
$$;
revoke all on function homebase_private.stamp_feedback_resolution() from public, anon, authenticated;
create trigger stamp_feedback_resolution before update of resolved_by on public.family_feedback
  for each row when (old.resolved_by is null and new.resolved_by is not null)
  execute function homebase_private.stamp_feedback_resolution();
