-- Run after all migrations on a test database.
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
  car uuid := gen_random_uuid();
  project uuid;
  completed timestamptz;
  feedback_id uuid;
  resolution timestamptz;
  snapshot jsonb;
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
  update public.chores
  set title='Organizar livros', description='Arrumar na estante', priority='baixa', points=0,
      member_id=b, assigned_ids=array[b,a], due_on=current_date + 1, recurrence='weekly'
  where id=task and completed_at is null;
  if not exists (
    select 1 from public.chores where id=task and title='Organizar livros' and description='Arrumar na estante'
      and priority='baixa' and points=0 and member_id=b and assigned_ids=array[b,a]
      and due_on=current_date + 1 and recurrence='weekly' and project_id=project and completed_at is null
  ) then
    raise exception 'Editing a pending task did not persist the requested fields';
  end if;
  snapshot := public.home_dashboard();
  if jsonb_array_length(snapshot->'members') <> 2
    or not (snapshot->'chores' @> jsonb_build_array(jsonb_build_object('id', task, 'assigned_ids', array[b,a])))
    or snapshot ? 'projects' or snapshot ? 'cars' or snapshot ? 'groceries' then
    raise exception 'Unexpected data on the dashboard';
  end if;
  update public.chores set completed_by=a where id=task;
  update public.chores set description='Changed after completion', points=100 where id=task;
  if found then raise exception 'A completed task could still be edited'; end if;
  if not exists (
    select 1 from public.chores where id<>task and title='Organizar livros' and completed_at is null
      and description='Arrumar na estante' and points=0 and assigned_ids=array[b,a]
      and due_on=current_date + 8 and recurrence='weekly'
  ) then raise exception 'The next occurrence did not inherit the edited fields'; end if;
  insert into public.grocery_items (name, category, quantity, priority, added_by)
  values ('Maçãs','comida','1 kg','alta',a) returning id into item;
  update public.grocery_items set bought=true where id=item;
  if public.grocery_counts() <> '{"total":1,"bought":1}'::jsonb then
    raise exception 'Grocery counts did not reflect the purchase';
  end if;
  insert into public.cars (id,name,plate,owner,fuel_level) values (car,'Carro','TESTE','Pessoa A',50);
  insert into public.cars (id,name,plate,owner,fuel_level) values (car,'Carro','TESTE','Pessoa A',50) on conflict (id) do nothing;
  if (select count(*) from public.cars where plate='TESTE') <> 1 then
    raise exception 'Retrying a lost confirmation duplicated the car';
  end if;
  update public.cars set fuel_level=60, next_service=current_date + 2, next_inspection=current_date + 3 where id=car;
  if not exists (select 1 from public.grocery_items where id=item and bought)
    or not exists (select 1 from public.cars where id=car and fuel_level=60
      and next_service=current_date + 2 and next_inspection=current_date + 3) then
    raise exception 'Grocery or car changes did not persist';
  end if;
  update public.grocery_items set bought=false where id=item and bought;
  if public.grocery_counts() <> '{"total":1,"bought":0}'::jsonb then
    raise exception 'Grocery counts did not reflect undo';
  end if;
  insert into public.family_feedback (kind,message,author_id) values ('improvement','Adicionar uma prateleira',a)
    returning id into feedback_id;
  insert into public.family_feedback (kind,message,author_id) values ('problem','A porta range',b);
  if (select count(*) from public.family_feedback where author_id in (a,b)) <> 2 then
    raise exception 'Family feedback did not persist';
  end if;
  if exists (select 1 from public.family_feedback where id=feedback_id and resolved_at is not null) then
    raise exception 'New feedback should be open';
  end if;
  update public.family_feedback set resolved_by=b where id=feedback_id returning resolved_at into resolution;
  if resolution is null or not exists (select 1 from public.family_feedback where id=feedback_id and resolved_by=b) then
    raise exception 'The resolver or timestamp was not saved';
  end if;
  update public.family_feedback set resolved_by=a where id=feedback_id;
  if found then raise exception 'Resolved feedback could be reassigned'; end if;
  begin
    update public.family_feedback set resolved_at=now() where id=feedback_id;
    raise exception 'The resolution timestamp could be set by the client';
  exception when insufficient_privilege then null;
  end;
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
  begin
    perform public.home_dashboard();
    raise exception 'An unrelated account could load the dashboard';
  exception when insufficient_privilege then null;
  end;
  if public.grocery_counts() <> '{"total":0,"bought":0}'::jsonb then
    raise exception 'An unrelated account could see grocery counts';
  end if;
  update public.chores set description='Changed by another account', priority='alta', points=1;
  if found then raise exception 'An unrelated account could edit tasks'; end if;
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
