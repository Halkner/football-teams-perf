import {readFileSync,writeFileSync} from 'node:fs'
const read=name=>readFileSync(new URL(name,import.meta.url),'utf8')
const rows=[2026,2027].map(year=>{
  const {updatedAt}=JSON.parse(read('../frontend/data/'+(year===2026?'last.json':'2027/calendar.json')))
  const games=JSON.parse(read('../next-app/app/matches'+year+'.json'))
  if(games.length!==380)throw Error('Calendário incompleto')
  const stamp=updatedAt?"'"+new Date(updatedAt).toISOString()+"'":'null'
  return '('+year+','+stamp+"::timestamptz,'"+JSON.stringify(games).replaceAll("'","''")+"'::jsonb)"
})
writeFileSync(new URL('migrations/202612210018_partidas.sql',import.meta.url),
  read('calendar-template.sql').replace('-- SEASONS',()=>rows.join(',\n')))
