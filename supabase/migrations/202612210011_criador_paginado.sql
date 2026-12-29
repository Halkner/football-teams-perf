-- Apenas publicações. A ausência de resultados não revela o cadastro privado.
begin;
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
commit;
