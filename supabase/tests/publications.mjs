import {releaseSQL} from '../prepare-release.mjs'
import { fixturesSQL } from '../../frontend/scripts/fixtures-sql.mjs'
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const db = new PGlite()
const run = (s) => db.exec(s),
  one = async (s) => (await db.query(s)).rows[0]
const id = (n) => '00000000-0000-0000-0000-00000000000' + n
const auth = (n) => run("reset role;set role authenticated;set test.uid='" + id(n) + "'")
const read = (f) =>
  readFileSync(
    new URL('../' + (f === 'ativar-admin' ? '' : 'migrations/') + f + '.sql', import.meta.url),
    'utf8',
  )
try {
  await run(`create role authenticated;create role anon;create schema auth;grant usage on schema auth to authenticated;
create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz default now(),raw_user_meta_data jsonb);
create function auth.uid() returns uuid language sql as $$select current_setting('test.uid')::uuid$$;
insert into auth.users(id,email) values ('${id(1)}','admin@example.org'),('${id(2)}','creator@example.org'),('${id(3)}','user@example.org');`)
  await run(read('202612190001_projections'))
  await run(read('202612190002_admin'))
  await run(read('ativar-admin').replace('COLE_SEU_UID_AQUI', id(1)))
  await auth(3)
  const add = "select fc_add_creator('creator@example.org','Falso Nove')"
  for (const q of [
    add,
    'select fc_creators()',
    "select fc_candidates(2027,'Flamengo')",
    "select fc_feature(2027,'Flamengo',null,null)",
    'select fc_submit(null)',
    'select * from projeta_private.staff',
    'delete from official_projections',
  ])
    await assert.rejects(run(q), { code: '42501' })
  await auth(1)
  await run(add)
  assert.equal((await one('select * from fc_creators()')).byline, 'Falso Nove')
  await auth(2)
  const source = (
    await one("insert into projections(season,team,name) values (2027,'Flamengo','A') returning id")
  ).id
  await run(
    `insert into predictions values ('${source}','Bahia','CASA','V');select fc_submit('${source}')`,
  )
  const cmd = "select fc_feature(2027,'Flamengo',"
  await assert.rejects(run(cmd + 'null,null)'), { code: '42501' })
  await auth(1)
  const candidate = "select * from fc_candidates(2027,'Flamengo')"
  let v = (await one(candidate)).version
  await assert.rejects(run("select fc_feature(2026,'Flamengo','" + v + "',null)"))
  await run(cmd + "'" + v + "',null)")

  await run('reset role')
  await run(read('202612190003_publicacoes'))
  await run(read('202612200004_catalog'))
  await auth(3)
  await assert.rejects(run('select fc_set_channel(null)'), { code: '42501' })
  await auth(2)
  await assert.rejects(run("select fc_set_channel('https://example.org/abc')"), { code: '23514' })
  await run("select fc_set_channel('https://www.youtube.com/@Teste')")
  await run('reset role;set role anon')
  const entry = await one('select * from fc_catalog(2027)')
  assert.equal(entry.channel_url, 'https://www.youtube.com/@Teste')
  assert.ok(entry.published_at)
  assert.equal(entry.version, v)
  assert.equal(await one('select * from fc_catalog(2026)'), undefined)
  await assert.rejects(run('select fc_set_channel(null)'), { code: '42501' })
  await run('reset role')
  await run(read('202612200005_perfil'))
  await auth(2)
  await run("select fc_save_author('Canal de futebol','exemplo',null,'https://youtube.com/@Teste')")
  await run("select fc_describe('" + v + "','Projeção inicial','https://youtu.be/exemplo')")
  await auth(3)
  await assert.rejects(run("select fc_describe('" + v + "','X',null)"), { code: '42501' })
  await assert.rejects(run('select fc_save_author(null,null,null,null)'), { code: '42501' })
  await run('reset role;set role anon')
  const details = (await one("select fc_public_details('" + v + "') d")).d
  assert.equal(details.verified, true)
  assert.equal(details.instagram, 'exemplo')
  assert.equal(details.description, 'Projeção inicial')
  assert.equal(details.email, undefined)
  await assert.rejects(run('select fc_author_profile()'), { code: '42501' })
  await run('reset role')
  await run(read('202612200006_acertos'))
  await run(read('202612200007_creator_id'))
  if(process.env.FC_RELEASE==='1'){
    await run(releaseSQL())
    await run(releaseSQL())
  }else{
  await run(read('202612200008_ultima_edicao'))
  await run(read('202612210009_calendario_limites'))
  await run(read('202612210010_perfil_limite'))
  await run(read('202612210011_criador_paginado'))
  await run(read('202612210012_detalhe_indice'))
  await run(read('202612210013_equipe_paginada'))
  await run(read('202612210014_minhas'))
  await run(read('202612210015_salvar'))
  await run(read('202612210016_comparacao'))
  }
  const compare=async()=> (await db.query('select * from fc_comparison_page(2027)')).rows
  const mine=async(offset=0,limit=12)=>(await db.query('select * from fc_my_plans_page($1,$2)',[offset,limit])).rows
  const seasons=JSON.parse(readFileSync(new URL('../../next-app/app/teams.json',import.meta.url),'utf8'))
  for(const [year,clubs] of Object.entries(seasons)){
    const actual=(await db.query('select team from projeta_private.season_clubs where season=$1',[Number(year)])).rows
    assert.deepEqual(actual.map(row=>row.team).sort(),clubs.sort())
  }
  // Conferir o catálogo efetivo depois de aplicar todas as migrations.
  const functions = (await db.query(`
    select proname, proconfig, has_function_privilege('anon',p.oid,'EXECUTE') as anonymous
    from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname in ('public','projeta_private') and p.prosecdef
    order by proname`)).rows
  assert.ok(functions.length > 10)
  for (const fn of functions)
    assert.ok(fn.proconfig?.includes('search_path=""'),fn.proname)
  assert.deepEqual(functions.filter(f=>f.anonymous).map(f=>f.proname),
    ['fc_accuracy','fc_catalog','fc_comparison_page','fc_creator_page','fc_public_details','fc_public_plan','fc_publications','fc_team_page'])
  assert.equal((await one(`select count(*)::int as n from pg_class
    where relnamespace='public'::regnamespace and relrowsecurity
    and relname in ('profiles','projections','predictions')`)).n,3)
  await run(`insert into auth.users(id,email) values ('${id(4)}','other@example.org')`)
  await auth(4)
  const draft = (await one("insert into projections(season,team,name) values(2027,'Bahia','Privada') returning id")).id
  await run(`insert into predictions values ('${draft}','Flamengo','FORA','E')`)
  assert.ok((await one('select updated_at from projections')).updated_at)
  const personal=await mine()
  assert.equal(personal.length,1)
  assert.deepEqual((await compare()).filter(p=>p.personal).map(p=>p.id),[draft])
  assert.equal(personal[0].id,draft)
  assert.equal(personal[0].draws,1)
  assert.equal(personal[0].synced,null)
  assert.equal(personal[0].user_id,undefined)
  assert.equal(personal[0].picks,undefined)
  for(const [sql,code] of [
    ["insert into projections(season,team,name) values(2027,'Botafogo','Teste')",'23514'],
    ["insert into projections(season,team,name) values(2028,'Bahia','Teste')",'23514'],
    [`insert into predictions values ('${draft}','Remo','CASA','V')`,'23514'],
    ['select * from projeta_private.write_windows','42501'],
    ["insert into projections(season,team,name) values(2027,'Bahia','privada')",'23505'],
    ["insert into projections(season,team,name) values(2027,'Bahia',repeat('x',81))",'23514'],
    ["insert into projections(season,team,name) values(0,'Bahia','Teste')",'23514'],
    [`insert into predictions values ('${draft}','Flamengo','FORA','V')`,'23505'],
    [`insert into predictions values ('${draft}','Vasco','FORA','X')`,'23514'],
    [`insert into predictions values ('${draft}','Bahia','CASA','V')`,'42501'],
    [`insert into predictions values ('${draft}','Vasco','OUTRO','D')`,'23514']
  ]) await assert.rejects(run(sql),{code})
  await auth(2)
  for(const sql of [
    "select fc_save_author(repeat('x',281),null,null,null)",
    "select fc_save_author(null,'@invalido',null,null)",
    "select fc_save_author(null,null,'data:image/svg+xml;base64,AAAA',null)",
    "select fc_save_author(null,null,'data:image/jpeg;base64,'||repeat('A',65000),null)",
    `select fc_describe('${v}',repeat('x',601),null)`,
    `select fc_describe('${v}',null,'https://youtube.com.example.org/video')`
  ]) await assert.rejects(run(sql),{code:'23514'})
  await auth(3)
  assert.deepEqual(await mine(),[])
  assert.ok(!(await compare()).some(p=>p.id===draft))
  assert.equal(await one('select * from projections'),undefined)
  assert.equal(await one('select * from predictions'),undefined)
  assert.deepEqual((await db.query('select id from profiles')).rows,[{id:id(3)}])
  await run("update projections set name='Outra'; delete from predictions; delete from projections")
  for(const query of [
    `insert into predictions values ('${draft}','Vasco','CASA','V')`,
    `insert into projections(user_id,season,team,name) values ('${id(4)}',2027,'Bahia','Outra')`,
    'update projections set updated_at=now()',
    'select * from projeta_private.staff',
    'select fc_staff_list()'
  ]) await assert.rejects(run(query),{code:'42501'})
  await auth(4)
  assert.equal((await one('select name from projections')).name,'Privada')
  assert.equal((await one('select result from predictions')).result,'E')
  await run('reset role;set role anon')
  for(const table of ['profiles','predictions','projections'])
    await assert.rejects(run('select * from '+table),{code:'42501'})
  const list = async () => (await db.query("select * from fc_publications('Flamengo',2027)")).rows
  const pub = async (p) => (await one("select fc_publish('" + p + "') id")).id
  const pin = (p, prev = 'null') =>
    run("select fc_pin('Flamengo',2027," + (p ? "'" + p + "'" : 'null') + ',' + prev + ')')
  await auth(1)
  assert.equal((await list())[0].version, v)
  assert.equal((await list())[0].pinned, true)
  await pin(null, "'" + v + "'")
  await run("select fc_add_creator('user@example.org','Outra')")
  const addPlan = async (name) => {
    const p = (
      await one(
        "insert into projections(season,team,name) values (2027,'Flamengo','" + name + "') returning id",
      )
    ).id
    await run("insert into predictions values ('" + p + "','Bahia','CASA','E')")
    return pub(p)
  }
  await auth(3)
  const second = await addPlan('B')
  await assert.rejects(pub(source))
  await assert.rejects(pin(second), { code: '42501' })
  await assert.rejects(run('select fc_prefer(null)'), { code: '42501' })
  await assert.rejects(run("select fc_unpublish('" + v + "')"), { code: '42501' })
  await auth(2)
  const third = await addPlan('C')
  const published=await list()
  assert.equal(published.length, 3)
  const publicId=version=>published.find(p=>p.version===version).creator_id
  assert.match(publicId(v),/^[a-f0-9]{64}$/)
  assert.equal(publicId(v),publicId(third))
  assert.notEqual(publicId(v),publicId(second))
  const page=async(key,offset=0,limit=12)=>(await db.query(
    'select * from fc_creator_page($1,$2,$3)',[key,offset,limit])).rows
  await run('reset role;set role anon')
  const detail=async key=>(await db.query('select * from fc_public_plan($1)',[key])).rows[0]
  assert.equal((await detail(v)).creator_id,publicId(v))
  assert.equal(await detail(draft),undefined)
  const teamPage=async(offset=0)=>(await db.query("select * from fc_team_page('Flamengo',2027,$1,12)",[offset])).rows
  await run("set test.uid='00000000-0000-0000-0000-000000000000'")
  const available=await compare()
  assert.equal(available.length,3)
  assert.ok(available.every(p=>!p.personal && !p.picks && !p.user_id))
  const cards=await teamPage()
  assert.deepEqual(cards.map(c=>c.version),published.map(c=>c.version))
  assert.deepEqual(cards.map(c=>c.is_main),[true,false,false])
  assert.equal(cards[0].creator_id,publicId(v))
  assert.equal(cards[0].picks,undefined)
  assert.equal((await teamPage(1))[0].is_main,false)
  await assert.rejects(mine(),{code:'42501'})
  const firstPage=await page(publicId(v),0,1)
  const nextPage=await page(publicId(v),1,1)
  assert.deepEqual([firstPage[0].version,nextPage[0].version],[third,v])
  assert.equal(nextPage[0].wins,1)
  assert.equal(nextPage[0].is_main,true)
  assert.equal(firstPage[0].is_main,false)
  assert.equal(firstPage[0].picks,undefined)
  assert.equal((await page(publicId(second))).length,1)
  assert.deepEqual(await page(publicId(v),2),[])
  assert.deepEqual(await page('inexistente'),[])
  await auth(2)
  const visible=JSON.stringify([published,details,entry,firstPage,nextPage])
  for(const secret of [id(1),id(2),id(3),id(4),draft,source,'@example.org','Privada'])
    assert.ok(!visible.includes(secret))
  const owned=await mine()
  assert.equal(owned.length,2)
  assert.ok(owned.every(row=>row.synced===true))
  assert.deepEqual([...(await mine(0,1)),...(await mine(1,1))],owned)
  await run("update predictions set result='D'")
  assert.equal((await mine()).find(row=>row.id===source).synced,false)
  assert.equal((await list())[0].picks['Bahia/CASA'], 'V')
  assert.equal(await pub(source), v)
  assert.equal((await mine()).find(row=>row.id===source).synced,true)
  assert.equal((await list())[0].picks['Bahia/CASA'], 'D')
  await auth(1)
  await run("select fc_prefer('" + id(3) + "')")
  assert.equal((await list())[0].version, second)
  assert.equal((await one('select * from fc_staff_list()')).preferred, true)
  assert.equal((await page(publicId(second)))[0].is_main,true)
  assert.equal((await teamPage())[0].version,second)
  await pin(third)
  assert.equal((await teamPage())[0].version,third)
  assert.equal((await page(publicId(v)))[0].is_main,true)
  assert.equal((await list())[0].version, third)
  await assert.rejects(pin(second))
  await pin(null, "'" + third + "'")
  assert.equal((await list())[0].version, second)
  await auth(3)
  await run('delete from projections')
  assert.equal((await one('select * from fc_my_publications()')).source, null)
  await run("select fc_unpublish('" + second + "')")
  assert.equal((await list())[0].version, v)
  assert.equal(await detail(second),undefined)
  await run('reset role;set role anon')
  assert.equal((await list()).length, 2)
  await assert.rejects(run('select fc_my_publications()'), { code: '42501' })
  await assert.rejects(run('select * from projeta_private.publications'), { code: '42501' })
  await auth(1)
  await run('reset role')
  await auth(2)
  await run("update predictions set result='V'")
  await run("reset role; insert into projeta_private.fixtures values(2027,'Flamengo','Bahia',clock_timestamp(),0,1)")
  await auth(2)
  if(process.env.FC_RELEASE==='1'){
    await assert.rejects(run("update predictions set result='E'"),{code:'P0001'})
    await assert.rejects(run("delete from predictions"),{code:'P0001'})
  }
  await assert.rejects(pub(source), { code: 'P0001' })
  await run('reset role;set role anon')
  assert.equal(Number((await one("select hits from fc_accuracy('" + v + "')")).hits), 1)
  await assert.rejects(run('delete from projeta_private.fixtures'), { code: '42501' })
  await run('reset role')
  await run("update projeta_private.fixtures set kickoff=now()-interval '1 day'")
  assert.equal(Number((await one("select eligible from fc_accuracy('" + v + "')")).eligible), 0)
  await auth(1)
  await auth(2)
  const saveBio=n=>run("select fc_save_author('Bio "+n+"',null,null,null)")
  for(let i=0;i<10;i++) await saveBio(i)
  await saveBio(9)
  await assert.rejects(saveBio(10),{code:'P0001'})
  assert.equal((await one('select fc_author_profile() p')).p.bio,'Bio 9')
  await auth(1)
  await run("select fc_remove_creator('" + id(2) + "')")
  await auth(2)
  await assert.rejects(pub(source), { code: '42501' })
  await run('reset role')
  await auth(2)
  assert.equal((await one('select fc_role() as role')).role,'user')
  await assert.rejects(run('select fc_save_author(null,null,null,null)'),{code:'42501'})
  await run('reset role')
  await run(`update projeta_private.write_windows set used=759,started=now()
    where owner_id='${id(4)}' and resource='predictions'`)
  await run(`update projeta_private.write_windows set used=30,started=now()
    where owner_id='${id(4)}' and resource='projections'`)
  await auth(4)
  await assert.rejects(run("insert into projections(season,team,name) values(2027,'Bahia','Limite')"),{code:'P0001'})
  await assert.rejects(run(`insert into predictions values
    ('${draft}','Flamengo','CASA','V'),('${draft}','Vasco','FORA','D')`),{code:'P0001'})
  assert.equal((await one('select count(*)::int as n from predictions')).n,1)
  await run(`insert into predictions values ('${draft}','Flamengo','CASA','V')`)
  await assert.rejects(run("update predictions set result='E' where venue='CASA'"),{code:'P0001'})
  await auth(3)
  await run("insert into projections(season,team,name) values(2026,'Botafogo','Teste')")
  await run(`reset role; update projeta_private.write_windows set started=now()-interval '61 seconds'`)
  await auth(4)
  await run("update predictions set result='E' where venue='CASA'")
  await run('reset role')
  const game = (status, utcDate, score) =>
    fixturesSQL([{ mandante: 'São Paulo', visitante: 'Grêmio', api: { utcDate, status, score } }])
  await run(game('TIMED', '2027-06-02T18:00:00Z'))
  const score = () => one("select * from projeta_private.fixtures where home='São Paulo'")
  assert.ok(await score())
  await run(game('POSTPONED', null))
  assert.equal(await score(), undefined)
  await run(game('TIMED', '2027-07-02T20:00:00Z'))
  await run(game('FINISHED', '2027-07-02T20:00:00Z', [0, 2]))
  await run(game('TIMED', '2027-06-02T18:00:00Z'))
  assert.equal((await score()).away_goals, 2)
  assert.equal((await score()).home_goals, 0)
  assert.throws(() => game('FINISHED', '2027-07-02T20:00:00Z', [null, null]))
  const save=async(title,picks,plan=null,expected=null)=>(await db.query(
    "select fc_save_plan($1,$2,2027,'São Paulo',$3,$4) id",[plan,expected,title,JSON.stringify(picks)])).rows[0].id
  await run('set role anon')
  await assert.rejects(save('Nova',{}),{code:'42501'})
  await auth(4)
  const picks={'Bahia/CASA':'V','Vasco/FORA':'E'}
  const saved=await save('Nova',picks)
  assert.equal(await save('Nova',picks),saved)
  await assert.rejects(save('Nova',{}),{code:'23505'})
  const versionOf=async()=>(await one(`select coalesce(updated_at,created_at)::text v from projections where id='${saved}'`)).v
  const stamp=await versionOf()
  await assert.rejects(save('Parcial',{'Remo/CASA':'V'},saved,stamp),{code:'23514'})
  assert.equal(await versionOf(),stamp)
  assert.equal((await one(`select name from projections where id='${saved}'`)).name,'Nova')
  assert.equal((await one(`select count(*)::int n from predictions where projection_id='${saved}'`)).n,2)
  await assert.rejects(save('Iniciada',{'Grêmio/CASA':'V'},saved,stamp),{code:'P0001'})
  const edited={'Vasco/FORA':'D'}
  assert.equal(await save('Editada',edited,saved,stamp),saved)
  assert.equal(await save('Editada',edited,saved,stamp),saved)
  await assert.rejects(save('Desatualizada',picks,saved,stamp),{code:'40001'})
  assert.equal((await one(`select count(*)::int n from predictions where projection_id='${saved}'`)).n,1)
  await auth(3)
  await assert.rejects(save('Editada',edited,saved,stamp),{code:'42501'})
  await run('reset role')
  if(process.env.FC_BENCH==='1'){
    const {benchmark}=await import('./benchmark.mjs')
    await benchmark(db,read('202612210011_criador_paginado'))
  }
  await run('reset role')
  if(process.env.FC_RELEASE!=='1')await run(read('202612210017_escrita_versionada'))
  {
  const versioned="select fc_save_plan_versioned(null,null,2027,'São Paulo','Versão','{}') v"
  await run('set role anon')
  await assert.rejects(one(versioned),{code:'42501'})
  await auth(4)
  const {v}=await one(versioned)
  assert.ok(v.id&&v.createdAt)
  const updateVersion=(id,expected)=>db.query(
    "select fc_save_plan_versioned($1,$2,2027,'São Paulo','Versão 2',$3) v",
    [id,expected,JSON.stringify({'Vasco/FORA':'V'})])
  const latest=(await updateVersion(v.id,v.updatedAt??v.createdAt)).rows[0].v
  assert.ok(latest.updatedAt)
  await assert.rejects(run(`insert into predictions values ('${v.id}','Grêmio','CASA','D')`),{code:'P0001'})
  await auth(3)
  await assert.rejects(updateVersion(v.id,latest.updatedAt),{code:'42501'})
  await run('reset role')
  }
  console.log('publications and fixtures OK')
} catch (e) {
  console.log(e.message, e.code, e.where, e.stack?.split("\n")[1])
  process.exitCode = 1
}
await db.close()
