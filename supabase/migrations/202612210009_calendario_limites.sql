-- Prévia local. Incluir a lista de clubes antes de habilitar cada nova temporada.
-- Não altera dados antigos. Mantém exclusão e renomeação disponíveis para recuperação.
begin;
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
commit;
