// Exercise routes through the actual controls and collision model. Keep each run
// independent (isolated RNG, traffic, player and intersection reservations).
import {spawnSync} from 'node:child_process'
import {places,home} from '../src/journey.js'
import {fileURLToPath} from 'node:url'
import {writeFileSync} from 'node:fs'
const flags=process.argv.slice(2)
const limit=flags.includes('--town')
const how=flags.includes('--storm')?1:0
const density=flags.includes('--busy')?3:flags.includes('--solo')?0:2
const file=flags.find(v=>v.endsWith('.json'))
const legs=[]
for (const p of places)if(p.id!==home.id&&(!limit||p.road===4)){
  legs.push([home.id,p.id])
  legs.push([p.id,home.id])
}
if(flags.includes('--all')){
  for(const p of places)for(const q of places)
    if(p.id!==home.id&&q.id!==home.id&&p.id!==q.id)legs.push([p.id,q.id])
}
const filter=flags.find(v=>v.startsWith('--only='))?.slice(7).split(',')
let fail=0
const results=[]
for(const [i,leg] of legs.entries()){
  const [from,to]=leg
  if(filter&&!filter.includes(leg.join('-')))continue
  const model=(i+how*3)%4
  const args=[density,30,to,from,how,'quiet',model,how?6:0]
  const r=spawnSync(process.execPath,[fileURLToPath(new URL('./journey.mjs',import.meta.url)),...args],{encoding:'utf8',timeout:150000})
  const status=r.status===0?'OK':'FAIL'
  const line=r.stdout?.split('\n').find(s=>s.startsWith('end '))
  console.log(from+'-'+to,model,status,line)
  if(r.status!==0){
    fail++
    console.log((r.stdout||'').split('\n').filter(v=>/^(stuck|hit|red|event|road)/.test(v)).join('\n').slice(-950),r.stderr?.slice(-500),r.error||'')
  }
  results.push({from,to,args,status,line,log:r.stdout,error:r.stderr})
  if(file)writeFileSync(file,JSON.stringify(results,null,2)+'\n')
}
console.log('Tested',results.length,'routes,',fail,'failed')
if(!results.length||fail)process.exitCode=1
