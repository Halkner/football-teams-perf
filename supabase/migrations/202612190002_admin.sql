-- Projeta FC | 2ª migração. Rode uma vez como postgres, após a migração de projeções.
begin;
create schema if not exists projeta_private;
revoke all on schema projeta_private from public, anon, authenticated;

create table projeta_private.staff (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('admin','creator')),
  byline text not null check (length(btrim(byline)) between 1 and 60)
);
create table projeta_private.submissions (
  id uuid primary key default gen_random_uuid(),
  source uuid unique not null references public.projections(id) on delete cascade,
  author uuid not null references projeta_private.staff(user_id) on delete cascade,
  team text not null, season int not null, title text not null,
  picks jsonb not null, submitted_at timestamptz not null default now()
);
create table public.official_projections (
  season int not null, team text not null, version uuid not null unique,
  title text not null, byline text not null, picks jsonb not null,
  published_at timestamptz not null default now(),
  primary key(season, team)
);
alter table projeta_private.staff enable row level security;
alter table projeta_private.submissions enable row level security;
alter table public.official_projections enable row level security;
revoke all on public.official_projections from public, anon, authenticated;
grant usage on schema public to anon, authenticated;
grant select on public.official_projections to anon, authenticated;
create policy read_official on public.official_projections for select to anon,authenticated using (true);

create function public.fc_role() returns text language sql stable security definer set search_path=''
as $$ select coalesce((select kind from projeta_private.staff where user_id=auth.uid()),'user') $$;

create function projeta_private.require_admin() returns void language plpgsql security invoker set search_path=''
as $$
begin
  if public.fc_role() is distinct from 'admin' then
    raise exception 'Acesso restrito' using errcode='42501';
  end if;
end $$;

-- A busca por e-mail exato identifica a conta sem expor um diretório de usuários.
create function public.fc_creators() returns table(uid uuid, byline text, email text)
language plpgsql stable security definer set search_path='' as $$
begin
  perform projeta_private.require_admin();
  return query select s.user_id,s.byline,u.email::text from projeta_private.staff s
  join auth.users u on u.id=s.user_id where s.kind='creator' order by s.byline;
end $$;

create function public.fc_add_creator(p_email text,p_byline text) returns void
language plpgsql security definer set search_path='' as $$
declare target uuid;
begin
  perform projeta_private.require_admin();
  select id into target from auth.users
    where lower(email)=lower(btrim(p_email)) and email_confirmed_at is not null;
  if target is null then raise exception 'Conta não encontrada ou não confirmada.'; end if;
  insert into projeta_private.staff(user_id,kind,byline) values(target,'creator',btrim(p_byline));
end $$;

create function public.fc_remove_creator(p_user uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
  perform projeta_private.require_admin();
  delete from projeta_private.staff where user_id=p_user and kind='creator';
  if not found then raise exception 'Criador não encontrado.'; end if;
end $$;

-- Cada reenvio troca o identificador, evitando aprovar uma versão diferente da revisada.
create function public.fc_submit(p_source uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
  if public.fc_role() not in ('admin','creator') then raise exception 'Acesso restrito' using errcode='42501'; end if;
  insert into projeta_private.submissions(source,author,team,season,title,picks)
    select p.id,p.user_id,p.team,p.season,p.name,jsonb_object_agg(m.opponent||'/'||m.venue,m.result)
    from public.projections p join public.predictions m on m.projection_id=p.id
    where p.id=p_source and p.user_id=auth.uid()
    group by p.id having count(*) between 1 and 38
    on conflict(source) do update set id=gen_random_uuid(),title=excluded.title,
      picks=excluded.picks,submitted_at=now();
  if not found then raise exception 'Projeção indisponível ou sem palpites.'; end if;
end $$;

create function public.fc_candidates(p_season int,p_team text)
returns table(version uuid,title text,byline text,picks jsonb,submitted_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
begin
  perform projeta_private.require_admin();
  return query select c.id,c.title,s.byline,c.picks,c.submitted_at
    from projeta_private.submissions c join projeta_private.staff s on s.user_id=c.author
    where c.team=p_team and c.season=p_season order by c.submitted_at desc;
end $$;

-- p_version nulo retira a publicação. A versão anterior deve coincidir com a vista no painel.
create function public.fc_feature(p_season int,p_team text,p_version uuid,p_previous uuid)
returns void language plpgsql security definer set search_path='' as $$
declare current_version uuid;
begin
  perform projeta_private.require_admin();
  perform pg_advisory_xact_lock(hashtext(p_team),p_season);
  select version into current_version from public.official_projections
    where team=p_team and season=p_season for update;
  if current_version is distinct from p_previous then raise exception 'Publicação alterada. Atualize o painel.'; end if;
  if p_version is null then
    delete from public.official_projections where season=p_season and team=p_team;
    return;
  end if;
  insert into public.official_projections(season,team,version,title,byline,picks)
    select c.season,c.team,c.id,c.title,s.byline,c.picks from projeta_private.submissions c
    join projeta_private.staff s on s.user_id=c.author
    where c.id=p_version and c.team=p_team and c.season=p_season
    on conflict(season,team) do update set version=excluded.version,title=excluded.title,
      byline=excluded.byline,picks=excluded.picks,published_at=now();
  if not found then raise exception 'Envio indisponível. Atualize o painel.'; end if;
end $$;

revoke all on all tables in schema projeta_private from public,anon,authenticated;
revoke all on function projeta_private.require_admin() from public,anon,authenticated;
revoke all on function public.fc_role(),public.fc_creators(),public.fc_add_creator(text,text),
  public.fc_remove_creator(uuid),public.fc_submit(uuid),public.fc_candidates(int,text),
  public.fc_feature(int,text,uuid,uuid) from public,anon,authenticated;
grant execute on function public.fc_role(),public.fc_creators(),public.fc_add_creator(text,text),
  public.fc_remove_creator(uuid),public.fc_submit(uuid),public.fc_candidates(int,text),
  public.fc_feature(int,text,uuid,uuid) to authenticated;
notify pgrst,'reload schema';
commit;
select 'Administração instalada' as resultado;
