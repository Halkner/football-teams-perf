begin;
-- A conta vem da sessão, nunca do corpo do pedido.
create function public.fc_my_plans_page(p_offset int default 0,p_limit int default 12)
returns table(id uuid,team text,season int,title text,edited_at timestamptz,
  wins int,draws int,losses int,version uuid,synced boolean)
language sql stable security definer set search_path='' as $$
  with page as materialized (
    select p.id,p.team,p.season,p.name,coalesce(p.updated_at,p.created_at) as edited,p.user_id
    from public.projections p where p.user_id=(select auth.uid())
    order by edited desc,p.id desc
    limit greatest(1,least(coalesce(p_limit,12),25)) offset greatest(0,p_offset)
  )
  select p.id,p.team,p.season,p.name,p.edited,
    counts.wins,counts.draws,counts.losses,pub.id,
    case when pub.id is not null then pub.title=p.name and pub.picks=counts.picks end
  from page p
  left join projeta_private.publications pub on pub.source=p.id and pub.author=p.user_id
  cross join lateral (
    select (count(*) filter(where result='V'))::int wins,
           (count(*) filter(where result='E'))::int draws,
           (count(*) filter(where result='D'))::int losses,
           coalesce(jsonb_object_agg(opponent||'/'||venue,result),'{}'::jsonb) picks
    from public.predictions where projection_id=p.id
  ) counts
  order by p.edited desc,p.id desc
$$;
revoke all on function public.fc_my_plans_page(int,int) from public,anon,authenticated;
grant execute on function public.fc_my_plans_page(int,int) to authenticated;
notify pgrst,'reload schema';
commit;
