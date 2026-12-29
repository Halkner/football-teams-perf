-- Grava o conjunto completo, inclusive remoções, em uma transação.
begin;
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
commit;
