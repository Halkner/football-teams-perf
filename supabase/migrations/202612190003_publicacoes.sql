-- Projeta FC | 03. Execute uma vez como postgres após 02_admin.
begin;
-- As aprovações antigas deixam de aceitar chamadas. Envios privados não são publicados.
revoke execute on function public.fc_feature(int,text,uuid,uuid), public.fc_submit(uuid),
  public.fc_candidates(int,text) from public,anon,authenticated;
alter table projeta_private.staff add column preferred boolean not null default false
  check(not preferred or kind='creator');
create unique index fc_single_preferred on projeta_private.staff(preferred) where preferred;

-- Versões independentes do conteúdo privado. A fonte pode ser excluída sem retirar a publicação.
create table projeta_private.publications (
  id uuid primary key default gen_random_uuid(),
  source uuid unique references public.projections(id) on delete set null,
  author uuid references public.profiles(id) on delete set null,
  season int not null, team text not null, title text not null, byline text not null,
  picks jsonb not null, pinned boolean not null default false,
  first_at timestamptz not null default now(), changed_at timestamptz not null default now()
);
alter table projeta_private.publications enable row level security;
revoke all on projeta_private.publications from public,anon,authenticated;
create unique index fc_one_pin on projeta_private.publications(season,team) where pinned;
create index fc_by_team on projeta_private.publications(season,team,first_at);
create index fc_by_author on projeta_private.publications(author);

-- Sem vínculo comprovado não atribuir uma publicação antiga pela semelhança de nomes.
insert into projeta_private.publications(id,source,author,season,team,title,byline,picks,pinned,first_at,changed_at)
select o.version,s.source,s.author,o.season,o.team,o.title,o.byline,o.picks,true,o.published_at,o.published_at
from public.official_projections o left join projeta_private.submissions s on s.id=o.version;
alter table public.official_projections set schema projeta_private;
revoke all on projeta_private.official_projections from public,anon,authenticated;

-- A resposta pública não expõe e-mail, UID nem ID da projeção original.
create function public.fc_publications(p_team text,p_season int)
returns table(version uuid,title text,byline text,picks jsonb,pinned boolean,preferred boolean)
language sql stable security definer set search_path='' as $$
  select p.id,p.title,p.byline,p.picks,p.pinned,coalesce(s.preferred,false)
  from projeta_private.publications p left join projeta_private.staff s on s.user_id=p.author
  where p.team=p_team and p.season=p_season
  order by p.pinned desc,coalesce(s.preferred,false) desc,p.first_at,p.id
$$;

create function public.fc_my_publications()
returns table(version uuid,source uuid,team text,season int,title text,pinned boolean)
language sql stable security definer set search_path='' as $$
  select id,source,team,season,title,pinned from projeta_private.publications
  where author=auth.uid() order by first_at
$$;

create function public.fc_publish(p_source uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare author_name text; published_id uuid;
begin
  select byline into author_name from projeta_private.staff where user_id=auth.uid() for share;
  if author_name is null then raise exception 'Acesso restrito' using errcode='42501'; end if;
  insert into projeta_private.publications as dest(source,author,team,season,title,byline,picks)
    select p.id,p.user_id,p.team,p.season,p.name,author_name,jsonb_object_agg(m.opponent||'/'||m.venue,m.result)
    from public.projections p join public.predictions m on m.projection_id=p.id
    where p.id=p_source and p.user_id=auth.uid()
    group by p.id having count(*) between 1 and 38
    on conflict(source) do update set title=excluded.title,picks=excluded.picks,
      byline=excluded.byline,changed_at=now()
      where dest.author=auth.uid()
    returning id into published_id;
  if published_id is null then raise exception 'Projeção indisponível ou sem palpites.'; end if;
  return published_id;
end $$;

create function public.fc_unpublish(p_version uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
  delete from projeta_private.publications where id=p_version and
    (public.fc_role()='admin' or (author=auth.uid() and public.fc_role()='creator'));
  if not found then raise exception 'Publicação indisponível.' using errcode='42501'; end if;
end $$;

create function public.fc_staff_list() returns table(uid uuid,byline text,email text,preferred boolean,total bigint)
language plpgsql stable security definer set search_path='' as $$
begin
  perform projeta_private.require_admin();
  return query select s.user_id,s.byline,u.email::text,s.preferred,
    (select count(*) from projeta_private.publications p where p.author=s.user_id)
    from projeta_private.staff s join auth.users u on u.id=s.user_id
    where s.kind='creator' order by s.preferred desc,s.byline;
end $$;

-- Nulo desativa a prioridade global sem alterar os destaques manuais.
create function public.fc_prefer(p_user uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
  perform projeta_private.require_admin();
  perform pg_advisory_xact_lock(100797456);
  update projeta_private.staff set preferred=false where preferred;
  if p_user is not null then
    update projeta_private.staff set preferred=true where user_id=p_user and kind='creator';
    if not found then raise exception 'Criador não encontrado.'; end if;
  end if;
end $$;

-- Nulo volta à escolha automática. Evita sobrescrever uma escolha concorrente.
create function public.fc_pin(p_team text,p_season int,p_version uuid,p_previous uuid) returns void
language plpgsql security definer set search_path='' as $$
declare prior uuid;
begin
  perform projeta_private.require_admin();
  perform pg_advisory_xact_lock(hashtext(p_team),p_season);
  select id into prior from projeta_private.publications
    where team=p_team and season=p_season and pinned for update;
  if prior is distinct from p_previous then raise exception 'Destaque alterado. Atualize o painel.'; end if;
  update projeta_private.publications set pinned=false where id=prior;
  if p_version is not null then
    update projeta_private.publications set pinned=true
      where id=p_version and team=p_team and season=p_season;
    if not found then raise exception 'Publicação indisponível.'; end if;
  end if;
end $$;
revoke all on function public.fc_publications(text,int),public.fc_my_publications(),public.fc_publish(uuid),
  public.fc_unpublish(uuid),public.fc_staff_list(),public.fc_prefer(uuid),public.fc_pin(text,int,uuid,uuid)
  from public,anon,authenticated;
grant execute on function public.fc_publications(text,int) to anon,authenticated;
grant execute on function public.fc_my_publications(),public.fc_publish(uuid),public.fc_unpublish(uuid),
  public.fc_staff_list(),public.fc_prefer(uuid),public.fc_pin(text,int,uuid,uuid) to authenticated;
notify pgrst,'reload schema';
commit;
select 'Publicação direta instalada' as resultado,count(*) as publicacoes_preservadas
from projeta_private.publications;
