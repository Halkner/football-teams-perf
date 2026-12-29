begin;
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
commit;
