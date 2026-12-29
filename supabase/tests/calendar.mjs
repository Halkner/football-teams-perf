import {PGlite} from '@electric-sql/pglite'
import assert from 'node:assert/strict'
import {readdirSync,readFileSync} from 'node:fs'
import {publish} from '../../frontend/scripts/sync-supabase.mjs'

const db=new PGlite()
const query=async(sql,args)=>(await db.query(sql,args)).rows[0]
const folder=new URL('../migrations/',import.meta.url)
try{
  await db.exec(`create role authenticated;create role anon;create schema auth;grant usage on schema auth to authenticated;
    create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz default now(),raw_user_meta_data jsonb);
    create function auth.uid() returns uuid language sql as $$select current_setting('test.uid')::uuid$$;`)
  for(const file of readdirSync(folder).filter(f=>f.endsWith('.sql')).sort())
    await db.exec(readFileSync(new URL(file,folder),'utf8'))
  await db.exec(`
    create role test_table_operator;
    grant create on schema public to test_table_operator;
    create function public.rls_auto_enable() returns event_trigger
    language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
    declare cmd record;
    begin
      for cmd in select * from pg_event_trigger_ddl_commands() where schema_name='public' loop
        execute format('alter table %s enable row level security',cmd.object_identity);
      end loop;
    end $$;
    grant execute on function public.rls_auto_enable() to anon, authenticated;
    create event trigger test_auto_rls on ddl_command_end when tag in ('CREATE TABLE')
    execute function public.rls_auto_enable();
  `)
  const restrictRls=readFileSync(new URL('../restringir-rls-auto-enable.sql',import.meta.url),'utf8')
  await db.exec(restrictRls)
  await db.exec(restrictRls)
  for(const role of ['anon','authenticated','test_table_operator']){
    assert.equal((await query("select has_function_privilege($1,'public.rls_auto_enable()','EXECUTE') allowed",[role])).allowed,false)
  }
  await db.exec('set role test_table_operator; create table public.test_auto_rls(id int); reset role')
  assert.equal((await query("select relrowsecurity from pg_class where oid='public.test_auto_rls'::regclass")).relrowsecurity,true)

  const {token}=await query('select token from fc_setup')
  const sync=async games=>(await query('select fc_calendar_sync($1) as n',[JSON.stringify(games)])).n
  const snapshot=async()=>(await query('select fc_calendar() as data')).data
  await db.exec('set role anon')
  const initial=await snapshot()
  for(const year of [2026,2027]){
    const originals=JSON.parse(readFileSync(new URL('../../next-app/app/matches'+year+'.json',import.meta.url)))
    assert.equal(initial[year].games.length,380)
    assert.deepEqual(initial[year].games,originals.map(g=>({base:null,id:null,...g})))
  }
  const g={home:'Vila Nova',away:'Flamengo',id:123,round:1,utc:'2027-01-28T00:30:00Z',status:'TIMED',score:null}
  const current=async()=>(await snapshot())[2027].games.find(m=>m.home===g.home&&m.away===g.away)
  const header=async value=>query("select set_config('request.headers',$1,false)",[
    JSON.stringify({'x-calendar-token':value}),
  ])
  await assert.rejects(sync([g]),{code:'42501'})
  await header('credencial-invalida')
  await assert.rejects(sync([g]),{code:'42501'})
  await assert.rejects(db.exec('select * from projeta_private.calendar_access'),{code:'42501'})
  await assert.rejects(db.exec('update projeta_private.fixtures set match_status=null'),{code:'42501'})
  await header(token)
  await db.exec('reset role; set role authenticated')
  assert.deepEqual(await snapshot(),initial)
  await assert.rejects(sync([g]),{code:'42501'})
  await db.exec('reset role; set role anon')
  const env={FOOTBALL_API_KEY:'test',CALENDAR_SYNC_TOKEN:token,SUPABASE_PUBLISHABLE_KEY:'public'}
  const mock=async(url,opts)=>{
    if(url.includes('football-data.org')){
      assert.equal(opts.headers['x-calendar-token'],undefined)
      return Response.json({competition:{code:'BSA'},matches:[{id:g.id,homeTeam:{name:'Vila Nova'},awayTeam:{id:1783},
        season:{startDate:'2027-01-27'},matchday:1,utcDate:g.utc,status:g.status}]})
    }
    assert.equal(opts.headers['x-calendar-token'],token)
    assert.equal(opts.headers['X-Auth-Token'],undefined)
    return Response.json(await sync(JSON.parse(opts.body).p_games))
  }
  assert.match(await publish(env,mock),/^1 /)
  assert.match(await publish(env,mock),/^0 /)
  assert.match(await publish(env,async()=>new Response(null,{status:404})),/indisponível/)
  await assert.rejects(publish(env,async()=>new Response(null,{status:429})),/429/)
  assert.equal((await current()).utc,g.utc)
  assert.equal(await sync([{...g,status:'POSTPONED',utc:null}]),1)
  assert.equal((await current()).utc,null)
  const changed={...g,round:2,utc:'2027-02-04T00:00:00Z'}
  await assert.rejects(sync([changed,{...g,home:'Inexistente'}]))
  assert.equal((await current()).status,'POSTPONED')
  assert.equal(await sync([changed]),1)
  assert.equal((await current()).round,2)
  await assert.rejects(sync([{...changed,status:'FINISHED',score:[1,-1]}]))
  assert.equal(await sync([{...changed,status:'FINISHED',score:[2,1]}]),1)
  assert.equal(await sync([g]),0)
  assert.deepEqual((await current()).score,[2,1])
  assert.equal((await snapshot())[2027].games.filter(m=>m.status==='BASE').length,379)
  await db.exec('reset role')
  assert.equal((await query("select kickoff from projeta_private.fixtures where season=2027 and api_id=123")).kickoff.toISOString(), '2027-02-04T00:00:00.000Z')
  console.log('OK: 760 partidas, permissões, integração, idempotência, falhas, adiamento, remarcação e placar.')
}catch(error){console.error(error.message.slice(0,400));process.exitCode=1}finally{await db.close()}
