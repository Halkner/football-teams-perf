-- 05. Aplicar após 04_catalog. Dados públicos opcionais, separados do perfil de login.
begin;
alter table projeta_private.staff
  add column bio text check (length(bio)<=280),
  add column instagram text check(instagram ~ '^[A-Za-z0-9._]{1,30}$'),
  add column logo text check(length(logo)<=65000 and logo ~ '^data:image/jpeg;base64,[A-Za-z0-9+/=]+$');
alter table projeta_private.publications
  add column description text check(length(description)<=600),
  add column video text check(video ~ '^https://((www[.])?youtube[.]com/|youtu[.]be/)[^[:space:]]+$' and length(video)<=512);

create function public.fc_author_profile() returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('name',byline,'bio',bio,'instagram',instagram,'logo',logo,'channel',channel_url)
  from projeta_private.staff where user_id=auth.uid()
$$;

-- O nome credenciado permanece sob controle da administração.
create function public.fc_save_author(p_bio text,p_instagram text,p_logo text,p_channel text)
returns void language plpgsql security definer set search_path='' as $$
begin
  if length(p_channel)>512 then raise exception 'Link de canal muito longo.'; end if;
  update projeta_private.staff set bio=nullif(btrim(p_bio),''),
    instagram=nullif(btrim(p_instagram),''),logo=nullif(p_logo,''),
    channel_url=nullif(btrim(p_channel),'') where user_id=auth.uid();
  if not found then raise exception 'Acesso restrito' using errcode='42501'; end if;
end $$;

create function public.fc_public_details(p_version uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('verified',s.user_id is not null,'bio',s.bio,'instagram',s.instagram,
    'logo',s.logo,'channel',s.channel_url,'description',p.description,'video',p.video)
  from projeta_private.publications p left join projeta_private.staff s on p.author=s.user_id
  where p.id=p_version
$$;

create function public.fc_describe(p_version uuid,p_description text,p_video text) returns void
language plpgsql security definer set search_path='' as $$
begin
  update projeta_private.publications set description=nullif(btrim(p_description),''),
    video=nullif(btrim(p_video),''),changed_at=now()
    where id=p_version and author=auth.uid() and public.fc_role() in ('admin','creator');
  if not found then raise exception 'Acesso restrito' using errcode='42501'; end if;
end $$;
revoke all on function public.fc_author_profile(),public.fc_save_author(text,text,text,text),
 public.fc_public_details(uuid),public.fc_describe(uuid,text,text) from public,anon,authenticated;
grant execute on function public.fc_author_profile(),public.fc_save_author(text,text,text,text),
 public.fc_describe(uuid,text,text) to authenticated;
grant execute on function public.fc_public_details(uuid) to anon,authenticated;
notify pgrst,'reload schema';
commit;
