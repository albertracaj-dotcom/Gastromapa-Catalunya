-- GastroMapa Catalunya: esquema inicial per a Supabase.
-- Executar a Supabase SQL Editor només quan es creï el projecte.

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  created_at timestamptz not null default now()
);

create table if not exists public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'El nostre GastroMapa',
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now()
);

create table if not exists public.household_members (
  household_id uuid not null references public.households(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('owner','member')),
  joined_at timestamptz not null default now(),
  primary key (household_id, user_id)
);

create table if not exists public.restaurants (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete restrict,
  name text not null,
  town text,
  address text,
  latitude double precision,
  longitude double precision,
  status text not null default 'pending' check (status in ('pending','visited','return')),
  favorite boolean not null default false,
  cuisine text,
  price_level text check (price_level is null or price_level in ('€','€€','€€€','€€€€')),
  notes text,
  website text,
  phone text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.visits (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  visited_by uuid not null references auth.users(id) on delete restrict,
  visited_at date not null default current_date,
  food_rating smallint check (food_rating between 1 and 5),
  service_rating smallint check (service_rating between 1 and 5),
  value_rating smallint check (value_rating between 1 and 5),
  notes text,
  companions text,
  created_at timestamptz not null default now()
);

create index if not exists restaurants_household_idx on public.restaurants(household_id);
create index if not exists restaurants_location_idx on public.restaurants(latitude, longitude);
create index if not exists visits_restaurant_date_idx on public.visits(restaurant_id, visited_at desc);

create or replace function public.is_household_member(target_household uuid)
returns boolean language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.household_members hm
    where hm.household_id = target_household and hm.user_id = auth.uid());
$$;

alter table public.profiles enable row level security;
alter table public.households enable row level security;
alter table public.household_members enable row level security;
alter table public.restaurants enable row level security;
alter table public.visits enable row level security;

create policy "Users can read own profile" on public.profiles
for select to authenticated using (id = auth.uid());
create policy "Users can create own profile" on public.profiles
for insert to authenticated with check (id = auth.uid());
create policy "Users can update own profile" on public.profiles
for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

create policy "Members can read their households" on public.households
for select to authenticated using (public.is_household_member(id));
create policy "Authenticated users can create households" on public.households
for insert to authenticated with check (created_by = auth.uid());

create policy "Members can read household membership" on public.household_members
for select to authenticated using (public.is_household_member(household_id));

create policy "Members can read restaurants" on public.restaurants
for select to authenticated using (public.is_household_member(household_id));
create policy "Members can add restaurants" on public.restaurants
for insert to authenticated with check (created_by = auth.uid() and public.is_household_member(household_id));
create policy "Members can update restaurants" on public.restaurants
for update to authenticated using (public.is_household_member(household_id))
with check (public.is_household_member(household_id));
create policy "Members can delete restaurants" on public.restaurants
for delete to authenticated using (public.is_household_member(household_id));

create policy "Members can read visits" on public.visits
for select to authenticated using (exists (select 1 from public.restaurants r
  where r.id = restaurant_id and public.is_household_member(r.household_id)));
create policy "Members can add visits" on public.visits
for insert to authenticated with check (visited_by = auth.uid() and exists (
  select 1 from public.restaurants r where r.id = restaurant_id and public.is_household_member(r.household_id)));
create policy "Members can update visits" on public.visits
for update to authenticated using (exists (select 1 from public.restaurants r
  where r.id = restaurant_id and public.is_household_member(r.household_id)))
with check (exists (select 1 from public.restaurants r
  where r.id = restaurant_id and public.is_household_member(r.household_id)));
create policy "Members can delete visits" on public.visits
for delete to authenticated using (exists (select 1 from public.restaurants r
  where r.id = restaurant_id and public.is_household_member(r.household_id)));

-- La creació de membres s'ha de fer des d'un flux segur (funció Edge/server-side)
-- quan s'accepti una invitació. No s'obre INSERT de membres directament al client.
