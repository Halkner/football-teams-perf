begin;
create function public.fc_team_page(p_team text,p_season int,p_offset int default 0,p_limit int default 12)
returns table(version uuid,team text,season int,title text,byline text,creator_id text,
  wins int,draws int,losses int,is_main boolean)
language sql stable security definer set search_path='' as $$
  with page as materialized (
    select p.*,row_number() over w as pos
    from projeta_private.publications p
    left join projeta_private.staff s on s.user_id=p.author
    where p.team=p_team and p.season=p_season
    window w as (order by p.pinned desc,coalesce(s.preferred,false) desc,p.first_at,p.id)
    order by pos limit greatest(1,least(coalesce(p_limit,12),25)) offset greatest(0,p_offset)
  )
  select p.id,p.team,p.season,p.title,p.byline,projeta_private.fc_creator_key(p.author),
    totals.wins,totals.draws,totals.losses,p.pos=1
  from page p cross join lateral (
    select (count(*) filter(where value='V'))::int wins,
           (count(*) filter(where value='E'))::int draws,
           (count(*) filter(where value='D'))::int losses
    from jsonb_each_text(p.picks)
  ) totals
  order by p.pos
$$;
revoke all on function public.fc_team_page(text,int,int,int) from public,anon,authenticated;
grant execute on function public.fc_team_page(text,int,int,int) to anon,authenticated;
notify pgrst,'reload schema';
commit;
