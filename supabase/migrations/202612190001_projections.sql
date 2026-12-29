-- Brasileirão Série A. Executar uma vez no SQL Editor como postgres.
-- Uma projeção representa um cenário. V/E/D são do ponto de vista do time escolhido.
-- Use nomes canônicos de calendar.json para team e opponent, nunca datas ou IDs da API.
begin;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  avatar_url text,
  created_at timestamptz not null default now()
);

create table public.projections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  season integer not null check (season between 1900 and 9999),
  team text not null check (team = btrim(team) and length(team) between 1 and 100),
  name text not null check (name = btrim(name) and length(name) between 1 and 80),
  created_at timestamptz not null default now()
);

create unique index projections_user_season_team_name
  on public.projections (user_id, season, team, lower(name));

create table public.predictions (
  projection_id uuid not null references public.projections(id) on delete cascade,
  opponent text not null check (opponent = btrim(opponent) and length(opponent) between 1 and 100),
  venue text not null check (venue in ('CASA', 'FORA')),
  result text not null check (result in ('V', 'E', 'D')),
  primary key (projection_id, opponent, venue)
);

alter table public.profiles enable row level security;
alter table public.projections enable row level security;
alter table public.predictions enable row level security;

revoke all on public.profiles, public.projections, public.predictions from public, anon, authenticated;
grant usage on schema public to authenticated;
grant select, update (display_name, avatar_url) on public.profiles to authenticated;
grant select, insert (season, team, name), update (name), delete on public.projections to authenticated;
grant select, insert, update, delete on public.predictions to authenticated;

create policy own_profile on public.profiles for all to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create policy own_projections on public.projections for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- A consulta às projeções também passa pela política de acesso acima.
create policy own_predictions on public.predictions for all to authenticated
  using (projection_id in (select p.id from public.projections p where p.user_id = (select auth.uid())))
  with check (exists (
    select 1 from public.projections p
    where p.id = predictions.projection_id and p.user_id = (select auth.uid())
      and p.team <> predictions.opponent
  ));

-- Dados do provedor são usados somente para exibição, nunca para autorização.
create function public.football_create_profile()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name, avatar_url)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name'),
          new.raw_user_meta_data->>'avatar_url')
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke all on function public.football_create_profile() from public, anon, authenticated;
create trigger football_on_auth_user_created
  after insert on auth.users
  for each row execute function public.football_create_profile();

insert into public.profiles (id, display_name, avatar_url)
select id, coalesce(raw_user_meta_data->>'full_name', raw_user_meta_data->>'name'),
       raw_user_meta_data->>'avatar_url'
from auth.users on conflict (id) do nothing;

commit;

-- Resultado esperado: 3 linhas com rls_ativo = true e uma política cada.
select tablename as tabela, rowsecurity as rls_ativo,
       (select count(*) from pg_policies p where p.schemaname = t.schemaname
        and p.tablename = t.tablename) as politicas
from pg_tables t
where schemaname = 'public' and tablename in ('profiles', 'projections', 'predictions')
order by tablename;
