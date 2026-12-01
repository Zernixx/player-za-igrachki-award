-- Run this entire file in Supabase SQL Editor.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  is_admin boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.nominations (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.nominees (
  id uuid primary key default gen_random_uuid(),
  nomination_id uuid not null references public.nominations(id) on delete cascade,
  name text not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (nomination_id, name)
);

create table if not exists public.votes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  nomination_id uuid not null references public.nominations(id) on delete cascade,
  nominee_id uuid not null references public.nominees(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (user_id, nomination_id)
);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email) values (new.id, new.email)
  on conflict (id) do update set email = excluded.email;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute procedure public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.nominations enable row level security;
alter table public.nominees enable row level security;
alter table public.votes enable row level security;

-- SECURITY DEFINER helper avoids recursive RLS checks on profiles.
create or replace function public.is_admin(check_user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = check_user and is_admin = true);
$$;
revoke all on function public.is_admin(uuid) from public;
grant execute on function public.is_admin(uuid) to authenticated;

drop policy if exists "profiles read own or admin" on public.profiles;
create policy "profiles read own or admin" on public.profiles for select to authenticated
using (id = auth.uid() or public.is_admin(auth.uid()));
drop policy if exists "nominations public read" on public.nominations;
create policy "nominations public read" on public.nominations for select to anon, authenticated using (true);
drop policy if exists "nominees public read" on public.nominees;
create policy "nominees public read" on public.nominees for select to anon, authenticated using (active = true or exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_admin));
drop policy if exists "votes user read own or admin" on public.votes;
create policy "votes user read own or admin" on public.votes for select to authenticated
using (user_id = auth.uid() or public.is_admin(auth.uid()));

-- Admin-only writes to nominations and nominees.
drop policy if exists "admin manages nominations" on public.nominations;
create policy "admin manages nominations" on public.nominations for all to authenticated
using (public.is_admin(auth.uid()))
with check (public.is_admin(auth.uid()));
drop policy if exists "admin manages nominees" on public.nominees;
create policy "admin manages nominees" on public.nominees for all to authenticated
using (public.is_admin(auth.uid()))
with check (public.is_admin(auth.uid()));

-- Votes are created only through this function. Unique(user_id, nomination_id)
-- guarantees one vote per account in each category, even for simultaneous requests.
create or replace function public.cast_vote(p_nomination_id uuid, p_nominee_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Сначала войди в аккаунт'; end if;
  if not exists (
    select 1 from public.nominees n
    where n.id = p_nominee_id and n.nomination_id = p_nomination_id and n.active = true
  ) then raise exception 'Этот номинант не относится к выбранной номинации'; end if;
  insert into public.votes(user_id, nomination_id, nominee_id)
  values (auth.uid(), p_nomination_id, p_nominee_id);
exception when unique_violation then
  raise exception 'В этой номинации ты уже голосовал';
end;
$$;

revoke all on function public.cast_vote(uuid, uuid) from public;
grant execute on function public.cast_vote(uuid, uuid) to authenticated;

-- Public totals reveal counts, not voters' identities.
create or replace view public.vote_totals as
select nominee_id, count(*)::bigint as total_votes
from public.votes group by nominee_id;
grant select on public.vote_totals to anon, authenticated;

-- Seed the 15 requested categories. Safe to run once on a fresh project.
insert into public.nominations(title, sort_order) values
('Player King',1),('Мем Года',2),('Новость Года',3),('Игра Года',4),
('Лучший Defuse Division player',5),('Лучший Dota 2 player',6),('Next gen',7),
('Завоз Года',8),('Лучшая Озвучка Года',9),('Лучший Кружочек Сережки',10),
('Позор Года',11),('Лучший Лагерь Момент',12),('Лучший Проект Года',13),
('Трек Года',14),('Лучший Момент Года',15)
on conflict do nothing;

-- After signing up with your own account, run this separately after replacing the email:
-- update public.profiles set is_admin = true where email = 'YOUR_EMAIL';
