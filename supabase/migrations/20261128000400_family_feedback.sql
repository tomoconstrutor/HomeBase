create table public.family_feedback (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('improvement', 'problem')),
  message text not null check (char_length(message) <= 1000 and message ~ '[^[:space:]]'),
  author_id uuid not null references public.members(id),
  created_at timestamptz not null default now()
);

alter table public.family_feedback enable row level security;
revoke all on public.family_feedback from public, anon, authenticated;
grant select on public.family_feedback to authenticated;
grant insert (kind, message, author_id) on public.family_feedback to authenticated;
create policy household_reads_feedback on public.family_feedback for select to authenticated
  using ((select homebase_private.is_household_account()));
create policy household_adds_feedback on public.family_feedback for insert to authenticated
  with check ((select homebase_private.is_household_account()));
