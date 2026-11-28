-- Run after both migrations on a test database.
begin;
insert into auth.users (id) values ('00000000-0000-4000-8000-000000000011'), ('00000000-0000-4000-8000-000000000012');
insert into homebase_private.household_account (user_id) values ('00000000-0000-4000-8000-000000000011');
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000011', true);
do $$
declare
  a uuid;
  b uuid;
  area uuid;
  task uuid;
  item uuid;
  car uuid;
  project uuid;
  completed timestamptz;
begin
  insert into public.members (name) values ('Pessoa A') returning id into a;
  insert into public.members (name) values ('Pessoa B') returning id into b;
  insert into public.categories (name, icon, description) values ('Escritório','Home','Secretária') returning id into area;
  insert into public.projects (name, owner_id) values ('Projeto',a) returning id into project;
  insert into public.chores (title, description, member_id, assigned_ids, category_id, project_id, priority, points)
  values ('Organizar','Livros',a,array[a,b],area,project,'alta',25) returning id into task;
  update public.chores set completed_by = b where id = task returning completed_at into completed;
  if not exists (select 1 from public.completion_history() where chore_id=task and completed_by=b and not reopened) then
    raise exception 'Completion missing from history';
  end if;
  if completed is null or not public.reopen_chore(task,completed) or public.reopen_chore(task,completed) then
    raise exception 'Single reopen failed';
  end if;
  if not exists (select 1 from public.chores where id=task and completed_at is null and assigned_ids=array[a,b] and project_id=project) then
    raise exception 'Reopen lost assignments or project';
  end if;
  if not exists (select 1 from public.completion_history() where chore_id=task and completed_by=b and reopened) then
    raise exception 'Reopened completion missing from history';
  end if;
  update public.chores set due_on = current_date + 1 where id=task and completed_at is null;
  if not exists (select 1 from public.chores where id=task and due_on=current_date + 1) then
    raise exception 'Task schedule did not persist';
  end if;
  insert into public.grocery_items (name, category, quantity, priority, added_by)
  values ('Maçãs','comida','1 kg','alta',a) returning id into item;
  update public.grocery_items set bought=true where id=item;
  insert into public.cars (name,plate,owner,fuel_level) values ('Carro','TESTE', 'Pessoa A',50) returning id into car;
  update public.cars set fuel_level=60, next_service=current_date + 2, next_inspection=current_date + 3 where id=car;
  if not exists (select 1 from public.grocery_items where id=item and bought)
    or not exists (select 1 from public.cars where id=car and fuel_level=60
      and next_service=current_date + 2 and next_inspection=current_date + 3) then
    raise exception 'Grocery or car changes did not persist';
  end if;
  insert into public.family_feedback (kind,message,author_id) values
    ('improvement','Adicionar uma prateleira',a), ('problem','A porta range',b);
  if (select count(*) from public.family_feedback where author_id in (a,b)) <> 2 then
    raise exception 'Family feedback did not persist';
  end if;
  begin
    insert into public.family_feedback (kind,message,author_id) values ('problem',E' \t\n',a);
    raise exception 'Blank feedback was accepted';
  exception when check_violation then null;
  end;
end;
$$;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000012', true);
do $$
begin
  if exists (select 1 from public.grocery_items) or exists (select 1 from public.cars)
    or exists (select 1 from public.completion_history()) or exists (select 1 from public.family_feedback) then
    raise exception 'An unrelated account could see private records';
  end if;
  begin
    insert into public.cars (name,plate,owner,fuel_level) values ('Carro','TESTE','Pessoa A',1);
    raise exception 'An unrelated account could write records';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.family_feedback (kind,message,author_id)
    values ('improvement','Registo não autorizado','00000000-0000-4000-8000-000000000001');
    raise exception 'An unrelated account unexpectedly submitted feedback';
  exception when insufficient_privilege then null;
  end;
end;
$$;
rollback;
