-- 04. Instalação opcional e aditiva após 03_publicacoes.
begin;
alter table projeta_private.staff add column channel_url text
  check (channel_url is null or channel_url ~ '^https://(www[.])?youtube[.]com/[^[:space:]]+$');

create function public.fc_catalog(p_season int)
returns table(version uuid,team text,published_at timestamptz,channel_url text)
language sql stable security definer set search_path='' as $$
  select p.id,p.team,p.first_at,s.channel_url
  from projeta_private.publications p left join projeta_private.staff s on s.user_id=p.author
  where p.season=p_season order by p.first_at,p.id
$$;

create function public.fc_set_channel(p_url text) returns void
language plpgsql security definer set search_path='' as $$
begin
  update projeta_private.staff set channel_url=nullif(btrim(p_url),'') where user_id=auth.uid();
  if not found then raise exception 'Acesso restrito' using errcode='42501'; end if;
end $$;
revoke all on function public.fc_catalog(int),public.fc_set_channel(text) from public,anon,authenticated;
grant execute on function public.fc_catalog(int) to anon,authenticated;
grant execute on function public.fc_set_channel(text) to authenticated;
notify pgrst,'reload schema';
commit;
