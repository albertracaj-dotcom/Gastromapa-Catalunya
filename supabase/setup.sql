-- GastroMapa Catalunya: espai compartit privat per a tres membres
-- Executa aquest script a Supabase > SQL Editor.
create table if not exists public.gastromapa_members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  added_at timestamptz not null default now()
);

create table if not exists public.gastromapa_shared (
  id integer primary key check (id = 1),
  restaurants jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id)
);

alter table public.gastromapa_members enable row level security;
alter table public.gastromapa_shared enable row level security;

drop policy if exists "Members can read own membership" on public.gastromapa_members;
create policy "Members can read own membership"
on public.gastromapa_members for select
to authenticated
using (user_id = auth.uid());

drop policy if exists "Approved members can read shared restaurants" on public.gastromapa_shared;
create policy "Approved members can read shared restaurants"
on public.gastromapa_shared for select
to authenticated
using (exists (
  select 1 from public.gastromapa_members m where m.user_id = auth.uid()
));

drop policy if exists "Approved members can create shared restaurants" on public.gastromapa_shared;
create policy "Approved members can create shared restaurants"
on public.gastromapa_shared for insert
to authenticated
with check (id = 1 and exists (
  select 1 from public.gastromapa_members m where m.user_id = auth.uid()
));

drop policy if exists "Approved members can update shared restaurants" on public.gastromapa_shared;
create policy "Approved members can update shared restaurants"
on public.gastromapa_shared for update
to authenticated
using (exists (
  select 1 from public.gastromapa_members m where m.user_id = auth.uid()
))
with check (id = 1 and exists (
  select 1 from public.gastromapa_members m where m.user_id = auth.uid()
));

drop policy if exists "Approved members can delete shared restaurants" on public.gastromapa_shared;
create policy "Approved members can delete shared restaurants"
on public.gastromapa_shared for delete
to authenticated
using (exists (
  select 1 from public.gastromapa_members m where m.user_id = auth.uid()
));

grant select on public.gastromapa_members to authenticated;
grant select, insert, update, delete on public.gastromapa_shared to authenticated;

-- L'alta de membres es farà explícitament en un pas posterior.
