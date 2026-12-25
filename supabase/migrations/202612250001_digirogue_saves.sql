-- 디지로그 카카오 로그인 계정당 하나의 저장 슬롯
begin;

create table public.digirogue_saves (
  user_id uuid primary key references auth.users(id) on delete cascade,
  profile jsonb not null check (
    jsonb_typeof(profile) = 'object'
    and profile ? 'version' and profile -> 'version' = '1'::jsonb
    and profile ? 'unlocked' and jsonb_typeof(profile -> 'unlocked') = 'array'
  ),
  revision integer not null default 1 check (revision > 0),
  updated_at timestamptz not null default now()
);

alter table public.digirogue_saves enable row level security;
revoke all on public.digirogue_saves from public, anon, authenticated;
grant select, insert (user_id, profile), update (profile) on public.digirogue_saves to authenticated;

create policy read_own_save on public.digirogue_saves for select to authenticated
  using (user_id = (select auth.uid()));
create policy create_own_save on public.digirogue_saves for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy update_own_save on public.digirogue_saves for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create function public.digirogue_save_revision() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  new.revision := old.revision + 1;
  new.updated_at := now();
  return new;
end;
$$;

create trigger digirogue_save_changed before update on public.digirogue_saves
  for each row execute function public.digirogue_save_revision();

notify pgrst, 'reload schema';
commit;
