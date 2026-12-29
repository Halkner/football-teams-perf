begin;
create function public.fc_comparison_page(p_season int,p_offset int default 0)
returns table(id uuid,team text,title text,byline text,personal boolean)
language sql stable security definer set search_path='' as $$
  select * from (
    select p.id,p.team,p.name as title,null::text as byline,true as personal
    from public.projections p where p.user_id=(select auth.uid()) and p.season=p_season
    union all
    select q.id,q.team,q.title,q.byline,false
    from projeta_private.publications q where q.season=p_season
  ) options
  order by team,personal desc,title,id
  limit 31 offset greatest(0,p_offset)
$$;
revoke all on function public.fc_comparison_page(int,int) from public,anon,authenticated;
grant execute on function public.fc_comparison_page(int,int) to anon,authenticated;
notify pgrst,'reload schema';
commit;
