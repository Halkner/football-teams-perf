// Apenas no banco em memória criado por publications.mjs.
export async function benchmark(db,sql){
  const run=s=>db.exec(s)
  await run(`reset role; begin; drop index projeta_private.fc_creator_recent;
    insert into auth.users(id,email)
    select md5(i::text)::uuid,i||'@example.org' from generate_series(1,100) i;
    insert into projeta_private.publications(author,season,team,title,byline,picks)
    select md5((i%100+1)::text)::uuid,2027,'Time '||(i/100%20),'Cenário '||i,'Canal',
      (select jsonb_object_agg(j::text,'V') from generate_series(1,38) j)
    from generate_series(1,4000) i;
    analyze projeta_private.publications;`)
  const key=(await db.query("select encode(sha256(convert_to('projeta-fc:creator:'||md5('1')::uuid::text,'UTF8')),'hex') k")).rows[0].k
  const body=sql.split('$$')[1].replaceAll('p_creator',"'"+key+"'").replaceAll('p_limit','12').replaceAll('p_offset','0')
  const alternative=body.replace(/and encode[^\n]+/,"and p.author in (select a from (select distinct author a from projeta_private.publications) authors where encode(sha256(convert_to('projeta-fc:creator:'||a::text,'UTF8')),'hex')='"+key+"')")
  const measure=async(query)=>{
    const explain=async()=> (await db.query('explain(analyze,format json) '+query)).rows[0]['QUERY PLAN'][0]
    await explain()
    const all=[]
    for(let i=0;i<5;i++)all.push((await explain())['Execution Time'])
    const plan=(await explain()).Plan
    console.log('ms',all.sort((a,b)=>a-b)[2], 'rows',plan['Actual Rows'], 'nodes',JSON.stringify(plan).match(/"Node Type":"[^"]+"/g).slice(0,7))
  }
  const write=async()=>{
    await run('savepoint batch')
    await measure(`insert into projeta_private.publications(author,season,team,title,byline,picks)
      select md5('1')::uuid,2027,'Time 1','Novo','Canal','{}'::jsonb from generate_series(1,50)`)
    await run('rollback to batch')
  }
  await write()
  await measure(body)
  await measure(alternative)
  await run(`create function projeta_private.bench_id(u uuid) returns text language sql immutable strict
    set search_path='' as $$select encode(sha256(convert_to('projeta-fc:creator:'||u::text,'UTF8')),'hex')$$;
    create index fc_creator_bench on projeta_private.publications(projeta_private.bench_id(author), first_at desc,id desc);
    analyze projeta_private.publications`)
  await write()
  await measure(body.replace(/and encode[^\n]+/,"and projeta_private.bench_id(p.author)='"+key+"'"))
  await run('rollback')
}
