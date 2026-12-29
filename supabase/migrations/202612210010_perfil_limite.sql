-- Limita mudanças do perfil também nas chamadas diretas ao PostgREST.
begin;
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
commit;
