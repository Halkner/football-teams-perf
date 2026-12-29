import {readFileSync,readdirSync,writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {resolve} from 'node:path'

const root=new URL('./migrations/',import.meta.url)
const installed={
  8:"to_regprocedure('projeta_private.fc_touch_projection()')",
  9:"to_regclass('projeta_private.season_clubs')",
  10:"to_regprocedure('projeta_private.fc_guard_profile()')",
  11:"to_regprocedure('public.fc_creator_page(text,integer,integer)')",
  12:"to_regprocedure('public.fc_public_plan(uuid)')",
  13:"to_regprocedure('public.fc_team_page(text,integer,integer,integer)')",
  14:"to_regprocedure('public.fc_my_plans_page(integer,integer)')",
  15:"to_regprocedure('public.fc_save_plan(uuid,timestamp with time zone,integer,text,text,jsonb)')",
  16:"to_regprocedure('public.fc_comparison_page(integer,integer)')",
  17:"to_regprocedure('public.fc_save_plan_versioned(uuid,timestamp with time zone,integer,text,text,jsonb)')"
}
export function releaseSQL(){
  const blocks=Object.entries(installed).map(([id,test])=>{
    const filename=readdirSync(root).find(file=>Number(file.slice(8,12))===Number(id))
    const sql=readFileSync(new URL(filename,root),'utf8').split(/^begin;\s*$/mi)[1].split(/^commit;/mi)[0]
    return '-- '+filename+'\nif '+test+' is null then\nexecute $migration$\n'+sql+'\n$migration$;\nend if;'
  })
  return [
    '-- Gerado por node supabase/prepare-release.mjs. Projeto com migrations 001–007 instaladas.',
    'begin;', "set local lock_timeout='5s';",
    'do $release$ begin',
    "if to_regclass('projeta_private.fixtures') is null or to_regprocedure('public.fc_catalog(integer)') is null",
    "or coalesce(pg_get_function_result(to_regprocedure('public.fc_publications(text,integer)')),'') not like '%creator_id%'",
    "then raise exception 'Conferir migrations 001–007 antes da atualização'; end if;",
    ...blocks,
    "if not exists(select 1 from pg_trigger where tgrelid='public.predictions'::regclass and tgname='fc_guard_kickoff' and tgenabled<>'D')",
    "or not exists(select 1 from pg_trigger where tgrelid='public.predictions'::regclass and tgname='projeta_picks_changed' and tgenabled<>'D')",
    "or exists(select 1 from pg_class where oid in ('public.projections'::regclass,'public.predictions'::regclass,'public.profiles'::regclass) and not relrowsecurity)",
    "then raise exception 'Conferir gatilhos e RLS. Atualização cancelada.'; end if;",
    'end $release$;', "notify pgrst,'reload schema';",'commit;',
    "select 'Projeta FC atualizado até 017' as resultado;"
  ].join('\n')
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  writeFileSync(new URL('./atualizar-next.sql',import.meta.url),releaseSQL()+'\n')
}
