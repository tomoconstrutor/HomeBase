create schema homebase_private;
revoke all on schema homebase_private from public;
grant usage on schema homebase_private to authenticated;

create table homebase_private.household_account (
  singleton boolean primary key default true check (singleton),
  user_id uuid not null unique references auth.users(id) on delete cascade
);

create function homebase_private.is_household_account()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from homebase_private.household_account where user_id = (select auth.uid())
  );
$$;
revoke all on function homebase_private.is_household_account() from public;
grant execute on function homebase_private.is_household_account() to authenticated;

create table public.members (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 60)
);
create unique index members_name_unique on public.members (lower(btrim(name)));

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 60)
);
create unique index categories_name_unique on public.categories (lower(btrim(name)));

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  owner_id uuid not null references public.members(id)
);

create table public.chores (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  member_id uuid not null references public.members(id),
  category_id uuid references public.categories(id),
  project_id uuid references public.projects(id),
  due_on date,
  recurrence text not null default 'none' check (recurrence in ('none', 'daily', 'weekly')),
  completed_by uuid references public.members(id),
  completed_at timestamptz,
  check (recurrence = 'none' or due_on is not null),
  check ((completed_by is null) = (completed_at is null))
);

do $$
declare item text;
begin
  foreach item in array array['members', 'categories', 'projects', 'chores'] loop
    execute format('alter table public.%I enable row level security', item);
    execute format('revoke all on public.%I from public, anon, authenticated', item);
    execute format('grant select on public.%I to authenticated', item);
    execute format('create policy household_read on public.%I for select to authenticated using ((select homebase_private.is_household_account()))', item);
  end loop;
end;
$$;

grant insert (name) on public.members, public.categories to authenticated;
grant insert (name, owner_id), update (name, owner_id) on public.projects to authenticated;
grant insert (title, member_id, category_id, project_id, due_on, recurrence),
      update (title, member_id, category_id, project_id, due_on, recurrence, completed_by)
  on public.chores to authenticated;

create policy household_add on public.members for insert to authenticated
  with check ((select homebase_private.is_household_account()));
create policy household_add on public.categories for insert to authenticated
  with check ((select homebase_private.is_household_account()));
create policy household_add on public.projects for insert to authenticated
  with check ((select homebase_private.is_household_account()));
create policy household_edit on public.projects for update to authenticated
  using ((select homebase_private.is_household_account()))
  with check ((select homebase_private.is_household_account()));
create policy household_add on public.chores for insert to authenticated
  with check ((select homebase_private.is_household_account()) and completed_at is null);
create policy household_edit_pending on public.chores for update to authenticated
  using ((select homebase_private.is_household_account()) and completed_at is null)
  with check ((select homebase_private.is_household_account()));

create function homebase_private.stamp_completion()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if row(new.title, new.member_id, new.category_id, new.project_id, new.due_on, new.recurrence)
      is distinct from row(old.title, old.member_id, old.category_id, old.project_id, old.due_on, old.recurrence) then
    raise exception 'Chore details cannot change during completion';
  end if;
  new.completed_at := statement_timestamp();
  return new;
end;
$$;

create function homebase_private.schedule_next_chore()
returns trigger
language plpgsql set search_path = ''
as $$
declare
  today date := (new.completed_at at time zone 'Europe/Lisbon')::date;
  step_days integer := case new.recurrence when 'weekly' then 7 else 1 end;
  next_due date := new.due_on + (greatest(0, today - new.due_on) / step_days + 1) * step_days;
begin
  insert into public.chores (title, member_id, category_id, project_id, due_on, recurrence)
  values (new.title, new.member_id, new.category_id, new.project_id, next_due, new.recurrence);
  return null;
end;
$$;

create trigger stamp_completion before update of completed_by on public.chores
  for each row when (old.completed_at is null and new.completed_by is not null)
  execute function homebase_private.stamp_completion();
create trigger schedule_next_chore after update of completed_by on public.chores
  for each row when (old.completed_at is null and new.completed_at is not null and new.recurrence <> 'none')
  execute function homebase_private.schedule_next_chore();
revoke all on function homebase_private.stamp_completion() from public, anon, authenticated;
revoke all on function homebase_private.schedule_next_chore() from public, anon, authenticated;

create function public.household_snapshot()
returns jsonb
language plpgsql stable set search_path = ''
as $$
begin
  if not homebase_private.is_household_account() then
    raise insufficient_privilege;
  end if;
  return jsonb_build_object(
    'members', coalesce((select jsonb_agg(m order by lower(m.name)) from public.members m), '[]'),
    'categories', coalesce((select jsonb_agg(c order by lower(c.name)) from public.categories c), '[]'),
    'projects', coalesce((select jsonb_agg(p order by lower(p.name)) from public.projects p), '[]'),
    'chores', coalesce((select jsonb_agg(c order by c.due_on nulls last, c.title, c.id) from public.chores c), '[]')
  );
end;
$$;
revoke all on function public.household_snapshot() from public, anon, authenticated;
grant execute on function public.household_snapshot() to authenticated;
