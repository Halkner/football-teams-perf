-- 06. Histórico de palpites públicos e apuração por horário de início.
-- Somente o operador do banco importa horários e placares oficiais.
begin;
create table projeta_private.fixtures(
  season int not null, home text not null, away text not null,
  kickoff timestamptz not null, home_goals int, away_goals int,
  primary key(season,home,away),
  check(home<>away and (home_goals is null)=(away_goals is null)),
  check(home_goals>=0 and away_goals>=0)
);
create table projeta_private.pick_log(
  publication uuid not null references projeta_private.publications(id) on delete cascade,
  recorded_at timestamptz not null default clock_timestamp(),
  seq bigint generated always as identity primary key,
  picks jsonb not null
);
create index fc_pick_time on projeta_private.pick_log(publication,recorded_at desc,seq desc);
alter table projeta_private.fixtures enable row level security;
alter table projeta_private.pick_log enable row level security;
revoke all on projeta_private.fixtures,projeta_private.pick_log from public,anon,authenticated;

-- Não atribuir uma data antiga a cenários existentes sem histórico verificável.
insert into projeta_private.pick_log(publication,picks)
  select id,picks from projeta_private.publications;

create function projeta_private.track_public_picks() returns trigger
language plpgsql security definer set search_path='' as $$
declare k text;
begin
  if tg_op='UPDATE' and old.picks=new.picks then return new; end if;
  for k in select case when f.home=new.team then f.away||'/CASA' else f.home||'/FORA' end
    from projeta_private.fixtures f where f.season=new.season and new.team in (f.home,f.away)
      and f.kickoff<=clock_timestamp()
  loop
    if tg_op='UPDATE' and (old.picks->k) is distinct from (new.picks->k) then
      raise exception 'O palpite de um jogo iniciado não pode mudar.';
    end if;
  end loop;
  insert into projeta_private.pick_log(publication,picks) values(new.id,new.picks);
  return new;
end $$;
revoke all on function projeta_private.track_public_picks() from public,anon,authenticated;
create trigger track_public_picks after insert or update of picks on projeta_private.publications
 for each row execute function projeta_private.track_public_picks();

create function public.fc_accuracy(p_version uuid)
returns table(hits bigint,eligible bigint) language sql stable security definer set search_path='' as $$
  select count(*) filter(where v.pick=v.outcome),count(v.pick) from (
    select snapshot.picks->>(case when f.home=p.team then f.away||'/CASA' else f.home||'/FORA' end) as pick,
      case when f.home_goals=f.away_goals then 'E'
           when (f.home_goals>f.away_goals)=(p.team=f.home) then 'V' else 'D' end as outcome
    from projeta_private.publications p
    join projeta_private.fixtures f on f.season=p.season and p.team in (f.home,f.away)
    cross join lateral (
      select l.picks from projeta_private.pick_log l
      where l.publication=p.id and l.recorded_at<f.kickoff
      order by l.recorded_at desc,l.seq desc limit 1
    ) snapshot
    where p.id=p_version and f.home_goals is not null and f.kickoff<=now()
  ) v
$$;
revoke all on function public.fc_accuracy(uuid) from public,anon,authenticated;
grant execute on function public.fc_accuracy(uuid) to anon,authenticated;
notify pgrst,'reload schema';
commit;
