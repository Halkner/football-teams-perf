-- Gerado por node supabase/prepare-release.mjs. Projeto com migrations 001–007 instaladas.
begin;
set local lock_timeout='5s';
do $release$ begin
if to_regclass('projeta_private.fixtures') is null or to_regprocedure('public.fc_catalog(integer)') is null
or coalesce(pg_get_function_result(to_regprocedure('public.fc_publications(text,integer)')),'') not like '%creator_id%'
then raise exception 'Conferir migrations 001–007 antes da atualização'; end if;
-- 202612200008_ultima_edicao.sql
if to_regprocedure('projeta_private.fc_touch_projection()') is null then
execute $migration$

alter table public.projections add column if not exists updated_at timestamptz;

create or replace function projeta_private.fc_touch_projection()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'projections' then
    new.updated_at := statement_timestamp();
    return new;
  end if;
  if tg_op = 'UPDATE' and new is not distinct from old then return null; end if;
  if tg_op <> 'INSERT' then
    update public.projections set updated_at=statement_timestamp()
    where id=old.projection_id and updated_at is distinct from statement_timestamp();
  end if;
  if tg_op <> 'DELETE' then
    update public.projections set updated_at=statement_timestamp()
    where id=new.projection_id and updated_at is distinct from statement_timestamp();
  end if;
  return null;
end $$;

revoke all on function projeta_private.fc_touch_projection() from public,anon,authenticated;
create or replace trigger projeta_name_changed before update of name on public.projections
  for each row when (old.name is distinct from new.name)
  execute function projeta_private.fc_touch_projection();
create or replace trigger projeta_picks_changed after insert or update or delete on public.predictions
  for each row execute function projeta_private.fc_touch_projection();
notify pgrst,'reload schema';

$migration$;
end if;
-- 202612210009_calendario_limites.sql
if to_regclass('projeta_private.season_clubs') is null then
execute $migration$

create table projeta_private.season_clubs(
  season int not null, team text not null, primary key(season,team)
);
create table projeta_private.write_windows(
  owner_id uuid not null references auth.users(id) on delete cascade,
  resource text not null, started timestamptz not null, used int not null,
  primary key(owner_id,resource)
);
alter table projeta_private.season_clubs enable row level security;
alter table projeta_private.write_windows enable row level security;
revoke all on projeta_private.season_clubs,projeta_private.write_windows from public,anon,authenticated;
insert into projeta_private.season_clubs values
  (2026,'Athletico-PR'),
  (2026,'Atlético-MG'),
  (2026,'Bahia'),
  (2026,'Botafogo'),
  (2026,'Bragantino'),
  (2026,'Chapecoense'),
  (2026,'Corinthians'),
  (2026,'Coritiba'),
  (2026,'Cruzeiro'),
  (2026,'Flamengo'),
  (2026,'Fluminense'),
  (2026,'Grêmio'),
  (2026,'Internacional'),
  (2026,'Mirassol'),
  (2026,'Palmeiras'),
  (2026,'Remo'),
  (2026,'Santos'),
  (2026,'São Paulo'),
  (2026,'Vasco'),
  (2026,'Vitória'),
  (2027,'Athletico-PR'),
  (2027,'Atlético-MG'),
  (2027,'Bahia'),
  (2027,'Bragantino'),
  (2027,'Corinthians'),
  (2027,'Coritiba'),
  (2027,'Cruzeiro'),
  (2027,'Flamengo'),
  (2027,'Fluminense'),
  (2027,'Fortaleza'),
  (2027,'Grêmio'),
  (2027,'Juventude'),
  (2027,'Mirassol'),
  (2027,'Novorizontino'),
  (2027,'Palmeiras'),
  (2027,'Santos'),
  (2027,'São Paulo'),
  (2027,'Vasco'),
  (2027,'Vila Nova'),
  (2027,'Vitória');

create function projeta_private.fc_guard_plan() returns trigger
language plpgsql security definer set search_path='' as $$
declare
  account uuid;
  yr int;
  club text;
  quota int;
  amount int;
  stamp timestamptz := statement_timestamp();
begin
  if tg_table_name='projections' then
    account:=new.user_id;
    yr:=new.season;
    club:=new.team;
    quota:=30;
  else
    select user_id,season into strict account,yr from public.projections where id=new.projection_id;
    club:=new.opponent;
    quota:=760;
  end if;
  if not exists(select 1 from projeta_private.season_clubs where season=yr and team=club) then
    raise exception 'Equipe fora da temporada.' using errcode='23514';
  end if;
  -- Contador transacional por conta e tipo de linha. UPSERT conta só a alteração efetiva.
  insert into projeta_private.write_windows as w values(account,tg_table_name,stamp,1)
  on conflict(owner_id,resource) do update set
    used=case when w.started<=stamp-interval '1 minute' then 1 else w.used+1 end,
    started=case when w.started<=stamp-interval '1 minute' then stamp else w.started end
  returning used into amount;
  if amount>quota then
    raise exception 'Muitas alterações. Aguarde um minuto e tente novamente.' using errcode='P0001';
  end if;
  return null;
end $$;
revoke all on function projeta_private.fc_guard_plan() from public,anon,authenticated;
create trigger fc_guard_new_plan after insert on public.projections
  for each row execute function projeta_private.fc_guard_plan();
create trigger fc_guard_predictions after insert or update on public.predictions
  for each row execute function projeta_private.fc_guard_plan();

$migration$;
end if;
-- 202612210010_perfil_limite.sql
if to_regprocedure('projeta_private.fc_guard_profile()') is null then
execute $migration$

create function projeta_private.fc_guard_profile() returns trigger
language plpgsql security definer set search_path='' as $$
declare
  stamp timestamptz:=statement_timestamp();
  amount int;
begin
  if new is not distinct from old then return new; end if;
  insert into projeta_private.write_windows as w values(new.user_id,'profile',stamp,1)
  on conflict(owner_id,resource) do update set
    used=case when w.started<=stamp-interval '1 minute' then 1 else w.used+1 end,
    started=case when w.started<=stamp-interval '1 minute' then stamp else w.started end
  returning used into amount;
  if amount>10 then
    raise exception 'Aguarde um minuto antes de editar o perfil novamente.' using errcode='P0001';
  end if;
  return new;
end $$;
revoke all on function projeta_private.fc_guard_profile() from public,anon,authenticated;
create trigger fc_guard_profile before update of bio,instagram,channel_url,logo on projeta_private.staff
  for each row execute function projeta_private.fc_guard_profile();

$migration$;
end if;
-- 202612210011_criador_paginado.sql
if to_regprocedure('public.fc_creator_page(text,integer,integer)') is null then
execute $migration$

create function public.fc_creator_page(p_creator text,p_offset int default 0,p_limit int default 12)
returns table(version uuid,team text,season int,title text,byline text,published_at timestamptz,
  wins int,draws int,losses int,is_main boolean)
language sql stable security definer set search_path='' as $$
  with page as materialized (
    select p.* from projeta_private.publications p
    where length(p_creator)=64 and p_creator ~ '^[a-f0-9]{64}$'
      and encode(sha256(convert_to('projeta-fc:creator:'||p.author::text,'UTF8')),'hex')=p_creator
    order by p.first_at desc,p.id desc
    limit greatest(1,least(coalesce(p_limit,12),25)) offset greatest(0,p_offset)
  )
  select p.id,p.team,p.season,p.title,p.byline,p.first_at,
    totals.wins,totals.draws,totals.losses,
    p.id=(select q.id from projeta_private.publications q
      left join projeta_private.staff s on s.user_id=q.author
      where q.season=p.season and q.team=p.team
      order by q.pinned desc,coalesce(s.preferred,false) desc,q.first_at,q.id limit 1)
  from page p cross join lateral (
    select (count(*) filter(where value='V'))::int wins,
           (count(*) filter(where value='E'))::int draws,
           (count(*) filter(where value='D'))::int losses
    from jsonb_each_text(p.picks)
  ) totals
  order by p.first_at desc,p.id desc
$$;
revoke all on function public.fc_creator_page(text,int,int) from public,anon,authenticated;
grant execute on function public.fc_creator_page(text,int,int) to anon,authenticated;
notify pgrst,'reload schema';

$migration$;
end if;
-- 202612210012_detalhe_indice.sql
if to_regprocedure('public.fc_public_plan(uuid)') is null then
execute $migration$

create function projeta_private.fc_creator_key(u uuid) returns text
language sql immutable strict set search_path='' as $$
  select encode(sha256(convert_to('projeta-fc:creator:'||u::text,'UTF8')),'hex')
$$;
revoke all on function projeta_private.fc_creator_key(uuid) from public,anon,authenticated;
create index fc_creator_recent on projeta_private.publications
  (projeta_private.fc_creator_key(author),first_at desc,id desc);

create function public.fc_public_plan(p_version uuid)
returns table(version uuid,team text,season int,title text,byline text,creator_id text,picks jsonb)
language sql stable security definer set search_path='' as $$
  select p.id,p.team,p.season,p.title,p.byline,projeta_private.fc_creator_key(p.author),p.picks
  from projeta_private.publications p where p.id=p_version
$$;
revoke all on function public.fc_public_plan(uuid) from public,anon,authenticated;
grant execute on function public.fc_public_plan(uuid) to anon,authenticated;


create or replace function public.fc_creator_page(p_creator text,p_offset int default 0,p_limit int default 12)
returns table(version uuid,team text,season int,title text,byline text,published_at timestamptz,
  wins int,draws int,losses int,is_main boolean)
language sql stable security definer set search_path='' as $$
  with page as materialized (
    select p.* from projeta_private.publications p
    where length(p_creator)=64 and p_creator ~ '^[a-f0-9]{64}$'
      and projeta_private.fc_creator_key(p.author)=p_creator
    order by p.first_at desc,p.id desc
    limit greatest(1,least(coalesce(p_limit,12),25)) offset greatest(0,p_offset)
  )
  select p.id,p.team,p.season,p.title,p.byline,p.first_at,
    totals.wins,totals.draws,totals.losses,
    p.id=(select q.id from projeta_private.publications q
      left join projeta_private.staff s on s.user_id=q.author
      where q.season=p.season and q.team=p.team
      order by q.pinned desc,coalesce(s.preferred,false) desc,q.first_at,q.id limit 1)
  from page p cross join lateral (
    select (count(*) filter(where value='V'))::int wins,
           (count(*) filter(where value='E'))::int draws,
           (count(*) filter(where value='D'))::int losses
    from jsonb_each_text(p.picks)
  ) totals
  order by p.first_at desc,p.id desc
$$;
revoke all on function public.fc_creator_page(text,int,int) from public,anon,authenticated;
grant execute on function public.fc_creator_page(text,int,int) to anon,authenticated;
notify pgrst,'reload schema';

$migration$;
end if;
-- 202612210013_equipe_paginada.sql
if to_regprocedure('public.fc_team_page(text,integer,integer,integer)') is null then
execute $migration$

create function public.fc_team_page(p_team text,p_season int,p_offset int default 0,p_limit int default 12)
returns table(version uuid,team text,season int,title text,byline text,creator_id text,
  wins int,draws int,losses int,is_main boolean)
language sql stable security definer set search_path='' as $$
  with page as materialized (
    select p.*,row_number() over w as pos
    from projeta_private.publications p
    left join projeta_private.staff s on s.user_id=p.author
    where p.team=p_team and p.season=p_season
    window w as (order by p.pinned desc,coalesce(s.preferred,false) desc,p.first_at,p.id)
    order by pos limit greatest(1,least(coalesce(p_limit,12),25)) offset greatest(0,p_offset)
  )
  select p.id,p.team,p.season,p.title,p.byline,projeta_private.fc_creator_key(p.author),
    totals.wins,totals.draws,totals.losses,p.pos=1
  from page p cross join lateral (
    select (count(*) filter(where value='V'))::int wins,
           (count(*) filter(where value='E'))::int draws,
           (count(*) filter(where value='D'))::int losses
    from jsonb_each_text(p.picks)
  ) totals
  order by p.pos
$$;
revoke all on function public.fc_team_page(text,int,int,int) from public,anon,authenticated;
grant execute on function public.fc_team_page(text,int,int,int) to anon,authenticated;
notify pgrst,'reload schema';

$migration$;
end if;
-- 202612210014_minhas.sql
if to_regprocedure('public.fc_my_plans_page(integer,integer)') is null then
execute $migration$

-- A conta vem da sessão, nunca do corpo do pedido.
create function public.fc_my_plans_page(p_offset int default 0,p_limit int default 12)
returns table(id uuid,team text,season int,title text,edited_at timestamptz,
  wins int,draws int,losses int,version uuid,synced boolean)
language sql stable security definer set search_path='' as $$
  with page as materialized (
    select p.id,p.team,p.season,p.name,coalesce(p.updated_at,p.created_at) as edited,p.user_id
    from public.projections p where p.user_id=(select auth.uid())
    order by edited desc,p.id desc
    limit greatest(1,least(coalesce(p_limit,12),25)) offset greatest(0,p_offset)
  )
  select p.id,p.team,p.season,p.name,p.edited,
    counts.wins,counts.draws,counts.losses,pub.id,
    case when pub.id is not null then pub.title=p.name and pub.picks=counts.picks end
  from page p
  left join projeta_private.publications pub on pub.source=p.id and pub.author=p.user_id
  cross join lateral (
    select (count(*) filter(where result='V'))::int wins,
           (count(*) filter(where result='E'))::int draws,
           (count(*) filter(where result='D'))::int losses,
           coalesce(jsonb_object_agg(opponent||'/'||venue,result),'{}'::jsonb) picks
    from public.predictions where projection_id=p.id
  ) counts
  order by p.edited desc,p.id desc
$$;
revoke all on function public.fc_my_plans_page(int,int) from public,anon,authenticated;
grant execute on function public.fc_my_plans_page(int,int) to authenticated;
notify pgrst,'reload schema';

$migration$;
end if;
-- 202612210015_salvar.sql
if to_regprocedure('public.fc_save_plan(uuid,timestamp with time zone,integer,text,text,jsonb)') is null then
execute $migration$

create function public.fc_save_plan(p_id uuid,p_expected timestamptz,p_season int,
  p_team text,p_title text,p_picks jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare
  owner_id uuid:=auth.uid();
  target public.projections%rowtype;
  previous jsonb;
  created boolean:=false;
begin
  if owner_id is null then raise insufficient_privilege; end if;
  if p_picks is null or jsonb_typeof(p_picks)<>'object' or pg_column_size(p_picks)>16000
    or p_team is null or p_title is null or p_season is null
    or length(p_title) not between 1 and 80 or p_title<>btrim(p_title) then
    raise check_violation;
  end if;
  if (select count(*) from jsonb_each(p_picks))>38 or exists(
    select 1 from jsonb_each_text(p_picks) e
    where e.key !~ '^[^/]+/(CASA|FORA)$' or split_part(e.key,'/',1)=p_team
       or e.value is null or e.value not in ('V','E','D')
  ) then raise check_violation; end if;

  if p_id is null then
    if p_expected is not null then raise check_violation; end if;
    insert into public.projections(user_id,season,team,name)
    values(owner_id,p_season,p_team,p_title)
    on conflict(user_id,season,team,lower(name)) do nothing returning * into target;
    created:=found;
    if not created then
      select * into target from public.projections
        where user_id=owner_id and season=p_season and team=p_team and lower(name)=lower(p_title)
        for update;
    end if;
  else
    select * into target from public.projections
      where id=p_id and user_id=owner_id and season=p_season and team=p_team for update;
  end if;
  if target.id is null then raise insufficient_privilege; end if;
  select coalesce(jsonb_object_agg(opponent||'/'||venue,result),'{}'::jsonb)
    into previous from public.predictions where projection_id=target.id;
  if target.name=p_title and previous=p_picks then return target.id; end if;
  if not created then
    if p_id is null then raise unique_violation; end if;
    if p_expected is distinct from coalesce(target.updated_at,target.created_at) then
      raise exception 'A projeção foi alterada em outra sessão.' using errcode='40001';
    end if;
  end if;
  if exists(
    select 1 from projeta_private.fixtures f
    cross join lateral (select case when f.home=p_team then f.away||'/CASA' else f.home||'/FORA' end as k) game
    where f.season=p_season and p_team in(f.home,f.away) and (f.home_goals is not null or f.kickoff<=clock_timestamp())
      and previous->game.k is distinct from p_picks->game.k
  ) then raise exception 'Jogo iniciado.' using errcode='P0001'; end if;
  if target.name<>p_title then update public.projections set name=p_title where id=target.id; end if;
  delete from public.predictions where projection_id=target.id and not (p_picks ? (opponent||'/'||venue));
  insert into public.predictions as old_pick(projection_id,opponent,venue,result)
    select target.id,split_part(key,'/',1),split_part(key,'/',2),value from jsonb_each_text(p_picks)
    on conflict(projection_id,opponent,venue) do update set result=excluded.result
    where old_pick.result is distinct from excluded.result;
  return target.id;
end $$;
revoke all on function public.fc_save_plan(uuid,timestamptz,int,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.fc_save_plan(uuid,timestamptz,int,text,text,jsonb) to authenticated;
notify pgrst,'reload schema';

$migration$;
end if;
-- 202612210016_comparacao.sql
if to_regprocedure('public.fc_comparison_page(integer,integer)') is null then
execute $migration$

create function public.fc_comparison_page(p_season int,p_offset int default 0)
returns table(id uuid,team text,title text,byline text,personal boolean)
language sql stable security definer set search_path='' as $$
  select * from (
    select p.id,p.team,p.name as title,null::text as byline,true as personal
    from public.projections p where p.user_id=(select auth.uid()) and p.season=p_season
    union all
    select q.id,q.team,q.title,q.byline,false
    from projeta_private.publications q where q.season=p_season
  ) options
  order by team,personal desc,title,id
  limit 31 offset greatest(0,p_offset)
$$;
revoke all on function public.fc_comparison_page(int,int) from public,anon,authenticated;
grant execute on function public.fc_comparison_page(int,int) to anon,authenticated;
notify pgrst,'reload schema';

$migration$;
end if;
-- 202612210017_escrita_versionada.sql
if to_regprocedure('public.fc_save_plan_versioned(uuid,timestamp with time zone,integer,text,text,jsonb)') is null then
execute $migration$

-- Preserva o contrato original de fc_save_plan. A versão é lida na mesma transação.
create function public.fc_save_plan_versioned(p_id uuid,p_expected timestamptz,p_season int,
  p_team text,p_title text,p_picks jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare saved uuid;
begin
  saved:=public.fc_save_plan(p_id,p_expected,p_season,p_team,p_title,p_picks);
  return (select jsonb_build_object('id',p.id,'createdAt',p.created_at,'updatedAt',p.updated_at)
    from public.projections p where p.id=saved and p.user_id=auth.uid());
end $$;
revoke all on function public.fc_save_plan_versioned(uuid,timestamptz,int,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.fc_save_plan_versioned(uuid,timestamptz,int,text,text,jsonb) to authenticated;

-- A API de tabelas usada pelo Vite também precisa respeitar jogos iniciados.
create function projeta_private.fc_guard_kickoff() returns trigger
language plpgsql security definer set search_path='' as $$
declare
  pick public.predictions%rowtype;
begin
  if tg_op='UPDATE' then
    if new is not distinct from old then return null; end if;
    if (new.projection_id,new.opponent,new.venue) is distinct from
       (old.projection_id,old.opponent,old.venue) then raise check_violation; end if;
  end if;
  if tg_op='DELETE' then pick:=old; else pick:=new; end if;
  -- A remoção em cascata de uma projeção inteira continua permitida.
  if exists(select 1 from public.projections p
    join projeta_private.fixtures f on f.season=p.season
      and f.home=case when pick.venue='CASA' then p.team else pick.opponent end
      and f.away=case when pick.venue='CASA' then pick.opponent else p.team end
    where p.id=pick.projection_id and (f.home_goals is not null or f.kickoff<=clock_timestamp()))
    then raise exception 'Jogo iniciado.' using errcode='P0001'; end if;
  return null;
end $$;
revoke all on function projeta_private.fc_guard_kickoff() from public,anon,authenticated;
create trigger fc_guard_kickoff after insert or update or delete on public.predictions
  for each row execute function projeta_private.fc_guard_kickoff();
notify pgrst,'reload schema';

$migration$;
end if;
if not exists(select 1 from pg_trigger where tgrelid='public.predictions'::regclass and tgname='fc_guard_kickoff' and tgenabled<>'D')
or not exists(select 1 from pg_trigger where tgrelid='public.predictions'::regclass and tgname='projeta_picks_changed' and tgenabled<>'D')
or exists(select 1 from pg_class where oid in ('public.projections'::regclass,'public.predictions'::regclass,'public.profiles'::regclass) and not relrowsecurity)
then raise exception 'Conferir gatilhos e RLS. Atualização cancelada.'; end if;
end $release$;
notify pgrst,'reload schema';
commit;
select 'Projeta FC atualizado até 017' as resultado;
