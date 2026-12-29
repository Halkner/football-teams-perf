import {spawnSync} from 'node:child_process'
import {appendFileSync,readFileSync} from 'node:fs'
import {setTimeout as delay} from 'node:timers/promises'

const project='prj_X6lbAxzG4MrBBgRVbChnZ7A2A2LG'
const scope='halkners-projects'
const repository='Halkner/football-teams-perf'
const preview='https://projeta-fc-previa.vercel.app'
const production='https://projeta-fc.vercel.app'
const approvalApi='https://api.github.com/repos/'+repository+'/environments/vercel-production'
const {version}=JSON.parse(readFileSync(new URL('./package.json',import.meta.url),'utf8'))
const runtimeKeys=['NEXT_PUBLIC_SUPABASE_URL','NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY',
  'PROJETA_PUBLIC_RPC','GOOGLE_LOGIN_CLIENT_ID']

if(!/^\d+\.\d+\.\d+$/.test(version)) throw Error('A versão deve seguir o formato x.y.z.')

async function get(url){
  const response=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(15000)})
  if(!response.ok) throw Error('HTTP '+response.status+' ao conferir '+url)
  return response
}

function readVersion(html){
  const found=/<meta name="app-version" content="(\d+\.\d+\.\d+)"/.exec(html)
  if(!found) throw Error('Versão do Projeta FC ausente no HTML público.')
  return found[1]
}

function compareVersions(left,right){
  const a=left.split('.').map(Number),b=right.split('.').map(Number)
  return a[0]-b[0]||a[1]-b[1]||a[2]-b[2]
}

async function checkProduction(){
  if(process.env.GITHUB_REPOSITORY!==repository||process.env.GITHUB_REF!=='refs/heads/main'||
      process.env.GITHUB_EVENT_NAME!=='workflow_dispatch'){
    throw Error('Produção exige uma solicitação manual na main.')
  }
  const environment=await get(approvalApi).then(response=>response.json())
  if(!environment.protection_rules?.some(rule=>rule.type==='required_reviewers'&&
      rule.reviewers?.length===1&&rule.reviewers[0]?.type==='User'&&rule.reviewers[0].reviewer?.login==='Halkner')){
    throw Error('Configure Halkner como único revisor obrigatório em vercel-production.')
  }
  if(environment.deployment_branch_policy?.custom_branch_policies!==true){
    throw Error('Restrinja vercel-production à branch main.')
  }
  const [policies,live]=await Promise.all([
    get(approvalApi+'/deployment-branch-policies').then(response=>response.json()),
    get(production).then(response=>response.text()).then(readVersion),
  ])
  const [branch]=policies.branch_policies??[]
  if(policies.total_count!==1||branch?.type!=='branch'||branch.name!=='main'){
    throw Error('A única regra de deploy em vercel-production deve ser a branch main.')
  }
  if(compareVersions(version,live)<=0){
    throw Error('Incremente a versão antes de publicar. Produção: '+live+'; pacote: '+version)
  }
  console.log('Versão '+version+' acima da produção '+live+' e regra de revisão confirmada.')
}

function vercel(args,json=false){
  const {VERCEL_CLI:cli,VERCEL_TOKEN:token}=process.env
  if(!cli) throw Error('Caminho da CLI Vercel ausente.')
  const cliArgs=[cli,...args,'--scope',scope]
  if(token) cliArgs.push('--token',token)
  const result=spawnSync(process.execPath,cliArgs,{
    encoding:'utf8',stdio:['ignore',json?'pipe':'inherit','inherit'],
  })
  if(result.status!==0) throw Error('A CLI da Vercel falhou em '+args[0]+'.')
  return json?JSON.parse(result.stdout):undefined
}

function deploy(environment){
  const folder=process.env.VERCEL_PACKAGE
  if(!folder) throw Error('Pacote de deploy ausente.')
  if(process.env.GITHUB_ACTIONS==='true'&&!process.env.VERCEL_TOKEN) throw Error('Secret da Vercel ausente no environment.')
  const {envs}=vercel(['env','ls','--environment',environment,'--project',project,'--json'],true)
  const names=new Set(envs.map(item=>item.key))
  const missing=runtimeKeys.filter(key=>!names.has(key))
  if(missing.length) throw Error('Variáveis ausentes na Vercel ('+environment+'): '+missing.join(', '))
  const origin=environment==='production'?production:preview
  const args=['deploy',folder,'--project',project,'--yes','--no-wait','--json',
    '--env','SITE_URL='+origin,'--build-env','SITE_URL='+origin]
  if(environment==='production') args.push('--prod','--skip-domain')
  const result=vercel(args,true)
  const id=result.deployment?.id??result.deployment?.uid??result.id??result.uid
  if(!/^dpl_[a-zA-Z0-9]+$/.test(id)) throw Error('A Vercel não retornou um ID de deploy válido.')
  vercel(['deploy','wait',id,'--timeout','8m'])
  const inspected=vercel(['inspect',id,'--json'],true)
  const hostname=/^(?:https:\/\/)?([a-z0-9-]+\.vercel\.app)\/?$/.exec(inspected.url)?.[1]
  if(inspected.id!==id||inspected.target!==environment||inspected.readyState!=='READY'||!hostname){
    throw Error('A inspeção da Vercel não confirmou um deploy pronto no ambiente solicitado.')
  }
  return {id,url:'https://'+hostname}
}

function summarize(url){
  if(process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT,'url='+url+'\n')
  if(process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY,'[Projeta FC v'+version+']('+url+')\n')
  console.log('Projeta FC v'+version+' · '+url)
}

async function promoteProduction(id){
  const token=process.env.VERCEL_TOKEN
  if(!token) throw Error('Secret de produção da Vercel ausente.')
  const response=await fetch(`https://api.vercel.com/v10/projects/${project}/promote/${id}`,{
    method:'POST',headers:{Authorization:'Bearer '+token},
    redirect:'error',signal:AbortSignal.timeout(15000),
  })
  if(!response.ok) throw Error('O pedido de promoção da Vercel retornou HTTP '+response.status+'.')
  console.log('Pedido de promoção aceito pela Vercel ('+id+').')
}

async function verifyProduction(){
  const deadline=Date.now()+180000
  while(Date.now()<deadline){
    try{
      const home=readVersion(await (await get(production)).text())
      if(home===version){
        const [calendar,login]=await Promise.all([
          get(production+'/api/calendar').then(response=>response.json()),
          get(production+'/entrar'),
        ])
        if(calendar[2026]?.games?.length===380&&calendar[2027]?.games?.length===380&&
          login.headers.get('content-security-policy')?.includes('https://accounts.google.com/gsi/')) return
      }
    }catch(error){
      console.warn(error.message)
    }
    await delay(4000)
  }
  throw Error('A validação pública falhou. Confira o deploy e avalie reverter pela Vercel.')
}

switch(process.argv[2]){
  case 'preview': {
    const deployment=deploy('preview')
    vercel(['alias','set',deployment.url,new URL(preview).host])
    summarize(preview)
    if(process.env.GITHUB_STEP_SUMMARY){
      appendFileSync(process.env.GITHUB_STEP_SUMMARY,'[Deploy desta execução]('+deployment.url+')\n')
    }
    break
  }
  case 'release-check':
    await checkProduction()
    break
  case 'production': {
    await checkProduction()
    const deployment=deploy('production')
    await promoteProduction(deployment.id)
    await verifyProduction()
    summarize(production)
    break
  }
  default:
    throw Error('Informe preview, release-check ou production.')
}
