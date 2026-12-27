/** Run from the project root with Node and the normal Three.js dependency.
 * Replay logged positions through the actual HUD with a minimal DOM/Canvas.
 * Rendering of the arrow itself is checked separately in Chrome. */
import { cars } from '../src/cars.js'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import vm from 'node:vm'
import assert from 'node:assert/strict'
const base = process.cwd()
const { createRoute, clamp, angle } = await import(pathToFileURL(path.join(base, 'src/route.js')))
const route = createRoute()
const net = { current:route, roads:[route], query:()=>false }
const noop=()=>{}
function make(file) {
  const source=readFileSync(file,'utf8')
  const start=source.indexOf('export function hud(')
  assert.ok(start>=0)
  const nodes={}
  const ctx=new Proxy({},{get:()=>noop})
  const get=id=>nodes[id] ??= {
    id, hidden:id!=='meter', getContext:()=>ctx,style:{},
    textContent:'',getAttribute(key){return this[key]},setAttribute(key,v){this[key]=v},
  }
  // The advisory labels must still match without a destination. Map/radar
  // drawing and region titles are tested separately in the browser.
  const env=vm.createContext({radar:()=>noop,areaName:()=>'',$:get,clamp,fmt:()=>'',angle,PI:Math.PI,sin:Math.sin,cos:Math.cos})
  const code=vm.runInContext('('+source.slice(start+7).trim()+')',env,{filename:file})
  const draw=code(route,net,null,{event:()=>null})
  return (s,speed,mode)=>{
    draw({s,speed,spec:cars[0],rpm:2200,gear:3,yaw:0,slipAngle:0,nitro:1},mode,30,0,0,false,{off:1,duration:0})
    if(get('bend').hidden)return ''
    if(get('bend')['aria-label'])return get('bend')['aria-label']
    const turn=get('turn').textContent
    const word=turn==='↰'?'左弯':turn==='↱'?'右弯':turn
    assert.ok(['左弯','右弯'].includes(word))
    return word+'，建议 '+get('limit').textContent+'，距离 '+get('toBend').textContent
  }
}
const files=process.argv.slice(2)
const old=make(files[0]||'tests/turn-variants/original/ui.js')
const edited=(files.length?files.slice(1):['src/ui.js']).map(make)
assert.ok(edited.length)
const summary={samples:0,left:0,right:0,hidden:0,byMode:{},variants:edited.length}
function check(s,v,mode){
  const expected=old(s,v,mode)
  for(const test of edited)assert.equal(test(s,v,mode),expected,JSON.stringify({s,v,mode}))
  summary[expected.startsWith('左')?'left':expected?'right':'hidden']++
  summary.byMode[mode]=(summary.byMode[mode]||0)+1
  summary.samples++
}
for(const name of ['lap','lapRelease']){
  const csv=readFileSync('验收/'+name+'/frames.csv','utf8').trim().split(/\r?\n/)
  for(const line of csv.slice(1)){
    const [dt,s,v]=line.split(',').map(Number)
    assert.ok(dt>0&&isFinite(s)&&isFinite(v))
    check(s,v,'race')
  }
}
for(let s=0;s<route.length;s+=3.5)for(const speed of [0,25,25.1,32,42,55,72,88]){
  check(s,speed,'free')
  check(s,speed,'tour')
}
assert.ok(summary.left&&summary.right&&summary.hidden)
console.log(JSON.stringify(summary))
