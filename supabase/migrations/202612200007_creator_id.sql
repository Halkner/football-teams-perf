-- Agrupa as publicações pela conta sem divulgar o UUID de autenticação.
-- A assinatura de retorno muda. A transação substitui apenas a função de leitura.
begin;
drop function if exists public.fc_publications(text,int);
create function public.fc_publications(p_team text,p_season int)
returns table(version uuid,title text,byline text,picks jsonb,pinned boolean,preferred boolean,creator_id text)
language sql stable security definer set search_path='' as $$
  select p.id,p.title,p.byline,p.picks,p.pinned,coalesce(s.preferred,false),
    encode(sha256(convert_to('projeta-fc:creator:' || p.author::text,'UTF8')),'hex')
  from projeta_private.publications p left join projeta_private.staff s on s.user_id=p.author
  where p.team=p_team and p.season=p_season
  order by p.pinned desc,coalesce(s.preferred,false) desc,p.first_at,p.id
$$;
revoke all on function public.fc_publications(text,int) from public,anon,authenticated;
grant execute on function public.fc_publications(text,int) to anon,authenticated;
notify pgrst,'reload schema';
commit;
select 'Identificação de criadores instalada' as resultado;
