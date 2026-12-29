-- 018: aplicar uma vez após 017. O resultado inclui um segredo exclusivo do Actions.
begin;
set local lock_timeout='5s';
alter table projeta_private.fixtures
  alter column kickoff drop not null,
  add column round_no int check(round_no between 1 and 38),
  add column position_no int,
  add column base_date text,
  add column api_id bigint,
  add column scheduled_at timestamptz,
  add column match_status text,
  add column synced_at timestamptz,
  add unique(season,api_id);
-- kickoff continua sendo o horário usado pelos gatilhos e pela apuração.
-- Uma data provisória não bloqueia palpites.
insert into projeta_private.fixtures as f
  (season,home,away,position_no,round_no,base_date,api_id,scheduled_at,match_status,kickoff,home_goals,away_goals,synced_at)
select year,game->>'home',game->>'away',pos,(game->>'round')::int,game->>'base',
  (game->>'id')::bigint,(game->>'utc')::timestamptz,game->>'status',
  case when game->>'status' not in ('SCHEDULED','POSTPONED','CANCELLED') then (game->>'utc')::timestamptz end,
  (game#>>'{score,0}')::int,(game#>>'{score,1}')::int,stamp
from (values
-- SEASONS
) as source(year,stamp,games)
cross join lateral jsonb_array_elements(games) with ordinality as r(game,pos)
on conflict(season,home,away) do update set
  position_no=excluded.position_no,round_no=excluded.round_no,base_date=excluded.base_date,
  api_id=excluded.api_id,scheduled_at=coalesce(f.kickoff,excluded.scheduled_at),
  match_status=case when f.home_goals is not null then 'FINISHED'
    when f.kickoff is not null then 'TIMED' else excluded.match_status end,
  synced_at=case when f.kickoff is not null then now() else excluded.synced_at end;

do $$ begin
  if (select count(*) from projeta_private.fixtures where season=2026 and position_no is not null)<>380
  or (select count(*) from projeta_private.fixtures where season=2027 and position_no is not null)<>380
  then raise exception 'Calendário incompleto'; end if;
end $$;

create function public.fc_calendar() returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_object_agg(season, snapshot) from (
    select season,jsonb_build_object('updatedAt',max(synced_at),'games',
      jsonb_agg(jsonb_build_object('home',home,'away',away,'round',round_no,'base',base_date,
        'id',api_id,'utc',to_char(scheduled_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"'),
        'status',match_status,'score',case when home_goals is not null then jsonb_build_array(home_goals,away_goals) end)
        order by position_no)) snapshot
    from projeta_private.fixtures where position_no is not null group by season
  ) s
$$;
revoke all on function public.fc_calendar() from public;
grant execute on function public.fc_calendar() to anon,authenticated;

create table projeta_private.calendar_access(singleton boolean primary key check(singleton),digest bytea not null);
alter table projeta_private.calendar_access enable row level security;
revoke all on projeta_private.calendar_access from public,anon,authenticated;

create function public.fc_calendar_sync(p_games jsonb) returns int
language plpgsql security definer set search_path='' as $$
declare
  token text:=current_setting('request.headers',true)::jsonb->>'x-calendar-token';
  changed int;
begin
  if token is null or not exists(select 1 from projeta_private.calendar_access
    where digest=sha256(convert_to(token,'UTF8'))) then
    raise exception 'Acesso negado' using errcode='42501';
  end if;
  if jsonb_array_length(p_games) is null or jsonb_array_length(p_games) not between 1 and 380
    or (select count(distinct (g->>'home',g->>'away')) from jsonb_array_elements(p_games) g)<>jsonb_array_length(p_games)
    or exists(
      select 1 from jsonb_to_recordset(p_games) as r(home text,away text,id bigint,round int,utc timestamptz,status text,score int[])
      left join projeta_private.fixtures f on f.season=2027 and f.home=r.home and f.away=r.away
      where f.position_no is null or r.id is null or r.id<=0 or r.round is null or r.round not between 1 and 38
      or r.status is null or r.status not in ('SCHEDULED','TIMED','IN_PLAY','PAUSED','FINISHED','SUSPENDED','POSTPONED','CANCELLED','AWARDED')
      or (r.utc is null and r.status<>'POSTPONED')
      or (case when r.status in ('FINISHED','AWARDED') then
           r.score is null or cardinality(r.score)<>2 or r.score[1] is null or r.score[2] is null
          else r.score is not null end)
    ) then raise exception 'Partidas inválidas'; end if;
  update projeta_private.fixtures f set
    api_id=r.id,round_no=r.round,scheduled_at=r.utc,match_status=r.status,
    kickoff=case when r.status not in ('SCHEDULED','POSTPONED','CANCELLED') then r.utc end,
    home_goals=r.score[1],away_goals=r.score[2],synced_at=statement_timestamp()
  from jsonb_to_recordset(p_games) as r(home text,away text,id bigint,round int,utc timestamptz,status text,score int[])
  where f.season=2027 and f.home=r.home and f.away=r.away
    and (f.home_goals is null or r.score is not null)
    and (f.api_id,f.round_no,f.scheduled_at,f.match_status,f.home_goals,f.away_goals)
      is distinct from (r.id,r.round,r.utc,r.status,r.score[1],r.score[2]);
  get diagnostics changed=row_count;
  return changed;
end $$;
revoke all on function public.fc_calendar_sync(jsonb) from public,authenticated;
grant execute on function public.fc_calendar_sync(jsonb) to anon;
notify pgrst,'reload schema';
create temporary table fc_setup on commit preserve rows as
select gen_random_uuid()::text||gen_random_uuid()::text as token;
insert into projeta_private.calendar_access values(true,sha256(convert_to((select token from fc_setup),'UTF8')));
commit;
select '760 partidas importadas' as resultado,token as "CALENDAR_SYNC_TOKEN" from fc_setup;
