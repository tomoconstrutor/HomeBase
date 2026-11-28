-- Run only against a fresh test database after applying the migration.
begin;

insert into auth.users (id) values
  ('00000000-0000-4000-8000-000000000001'),
  ('00000000-0000-4000-8000-000000000002');
insert into homebase_private.household_account (user_id)
values ('00000000-0000-4000-8000-000000000001');

set local role anon;
do $$
begin
  begin
    perform public.household_snapshot();
    raise exception 'Anonymous snapshot unexpectedly succeeded';
  exception when insufficient_privilege then null;
  end;
  begin
    perform id from public.chores;
    raise exception 'Anonymous direct read unexpectedly succeeded';
  exception when insufficient_privilege then null;
  end;
end;
$$;
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', true);
do $$
begin
  begin
    perform public.household_snapshot();
    raise exception 'Unrelated account unexpectedly read household data';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.members (name) values ('Intruder');
    raise exception 'Unrelated account unexpectedly wrote household data';
  exception when insufficient_privilege then null;
  end;
end;
$$;

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);
do $$
declare
  person uuid;
  helper uuid;
  area uuid;
  project uuid;
  chore uuid;
  snapshot jsonb;
  today date := (statement_timestamp() at time zone 'Europe/Lisbon')::date;
begin
  insert into public.members (name) values ('Person A') returning id into person;
  insert into public.members (name) values ('Person B') returning id into helper;
  insert into public.categories (name) values ('Kitchen') returning id into area;
  insert into public.projects (name, owner_id) values ('Project', person) returning id into project;

  insert into public.chores (title, member_id, category_id, project_id, recurrence, due_on)
  values ('Weekly chore', person, area, project, 'weekly', today - 10)
  returning id into chore;

  update public.chores set completed_by = helper where id = chore and completed_at is null;
  if not found then raise exception 'Completion did not update the chore'; end if;
  update public.chores set completed_by = person where id = chore;
  if found then raise exception 'Completed chore was overwritten'; end if;

  if (select count(*) from public.chores where completed_at is null and due_on = today + 4
      and member_id = person and project_id = project and category_id = area) <> 1 then
    raise exception 'Expected exactly one future occurrence on the original cadence';
  end if;
  if (select count(*) from public.chores where completed_by = helper and completed_at is not null
      and due_on = today - 10 and member_id = person) <> 1 then
    raise exception 'Original assignment and completion were not preserved';
  end if;

  insert into public.chores (title, member_id) values ('One-off chore', person) returning id into chore;
  update public.chores set completed_by = person where id = chore;

  snapshot := public.household_snapshot();
  if jsonb_array_length(snapshot->'chores') <> 3 or jsonb_array_length(snapshot->'members') <> 2 then
    raise exception 'Unexpected snapshot contents';
  end if;
end;
$$;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', true);
do $$
begin
  if exists (select 1 from public.chores) then
    raise exception 'Unrelated account unexpectedly read a chore directly';
  end if;
  update public.chores set title = 'Changed';
  if found then
    raise exception 'Unrelated account unexpectedly updated a chore';
  end if;
end;
$$;
rollback;
