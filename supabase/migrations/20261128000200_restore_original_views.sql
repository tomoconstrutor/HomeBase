alter table public.categories add column description text not null default '',
  add column icon text not null default 'Package' check (icon in ('Home','Trees','ChefHat','Car','Sparkles','Package'));
alter table public.chores add column description text not null default '',
  add column priority text not null default 'media' check (priority in ('baixa','media','alta')),
  add column points integer not null default 0 check (points >= 0),
  add column assigned_ids uuid[],
  add column needs_attention boolean not null default false,
  add column comments integer not null default 0 check (comments >= 0);

grant insert (description, icon) on public.categories to authenticated;
grant insert (description, priority, points, assigned_ids, needs_attention, comments),
  update (assigned_ids) on public.chores to authenticated;

insert into public.categories (name, icon, description) values
  ('Exterior','Trees','Jardim, garagem e áreas externas'),
  ('Interior','Home','Salas, quartos e áreas internas'),
  ('Cozinha','ChefHat','Cozinha e área de refeições'),
  ('Garagem','Car','Garagem e arrumos'),
  ('Limpeza','Sparkles','Tarefas gerais de limpeza')
on conflict (lower(btrim(name))) do update set icon = excluded.icon, description = excluded.description
where categories.icon = 'Package' and categories.description = '';

create table public.grocery_items (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) > 0),
  category text not null check (category in ('comida','higiene','limpeza','outros')),
  quantity text not null,
  priority text not null check (priority in ('baixa','alta')),
  bought boolean not null default false,
  added_by uuid not null references public.members(id),
  created_at timestamptz not null default now()
);
create table public.cars (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) > 0),
  plate text not null check (length(btrim(plate)) > 0),
  owner text not null check (length(btrim(owner)) > 0),
  year text not null default '',
  color text not null default '',
  mileage text not null default '',
  next_service date,
  next_inspection date,
  fuel_level integer not null check (fuel_level between 0 and 100),
  created_at timestamptz not null default now()
);
do $$
declare item text;
begin
  foreach item in array array['grocery_items','cars'] loop
    execute format('alter table public.%I enable row level security', item);
    execute format('revoke all on public.%I from public, anon, authenticated', item);
    execute format('grant select, insert, update, delete on public.%I to authenticated', item);
    execute format('create policy household_access on public.%I for all to authenticated using ((select homebase_private.is_household_account())) with check ((select homebase_private.is_household_account()))', item);
  end loop;
end;
$$;

create function homebase_private.check_assignees()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if new.assigned_ids is not null and (
    coalesce(new.assigned_ids[1] = new.member_id, false) = false or
    (select count(*) from public.members where id = any(new.assigned_ids)) <> cardinality(new.assigned_ids)
  ) then raise exception 'Invalid assignees' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger check_assignees before insert or update of assigned_ids, member_id on public.chores
  for each row execute function homebase_private.check_assignees();
revoke all on function homebase_private.check_assignees() from public, anon, authenticated;

create or replace function homebase_private.stamp_completion()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if row(new.title, new.member_id, new.category_id, new.project_id, new.due_on, new.recurrence,
         new.description, new.priority, new.points, new.assigned_ids, new.needs_attention, new.comments)
      is distinct from row(old.title, old.member_id, old.category_id, old.project_id, old.due_on, old.recurrence,
         old.description, old.priority, old.points, old.assigned_ids, old.needs_attention, old.comments) then
    raise exception 'Chore details cannot change during completion';
  end if;
  new.completed_at := statement_timestamp();
  return new;
end;
$$;

create or replace function homebase_private.schedule_next_chore()
returns trigger language plpgsql set search_path = ''
as $$
declare
  today date := (new.completed_at at time zone 'Europe/Lisbon')::date;
  step_days integer := case new.recurrence when 'weekly' then 7 else 1 end;
  next_due date := new.due_on + (greatest(0, today - new.due_on) / step_days + 1) * step_days;
begin
  insert into public.chores (title, member_id, category_id, project_id, due_on, recurrence, description, priority, points, assigned_ids)
  values (new.title, new.member_id, new.category_id, new.project_id, next_due, new.recurrence, new.description, new.priority, new.points, new.assigned_ids);
  return null;
end;
$$;

create table homebase_private.reopened_completions (
  chore_id uuid not null references public.chores(id),
  completed_at timestamptz not null,
  completed_by uuid not null references public.members(id),
  primary key (chore_id, completed_at)
);
create function homebase_private.reopen_chore(chore uuid, last_completion timestamptz)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare previous public.chores;
begin
  if not homebase_private.is_household_account() then raise insufficient_privilege; end if;
  select * into previous from public.chores
  where id = chore and recurrence = 'none' and completed_at = last_completion for update;
  if not found then return false; end if;
  insert into homebase_private.reopened_completions values (chore, previous.completed_at, previous.completed_by);
  update public.chores set completed_by = null, completed_at = null where id = chore;
  return true;
end;
$$;
revoke all on function homebase_private.reopen_chore(uuid,timestamptz) from public, anon, authenticated;
grant execute on function homebase_private.reopen_chore(uuid,timestamptz) to authenticated;
create function public.reopen_chore(chore uuid, last_completion timestamptz)
returns boolean language sql set search_path = ''
as $$ select homebase_private.reopen_chore(chore,last_completion); $$;
revoke all on function public.reopen_chore(uuid,timestamptz) from public, anon, authenticated;
grant execute on function public.reopen_chore(uuid,timestamptz) to authenticated;
