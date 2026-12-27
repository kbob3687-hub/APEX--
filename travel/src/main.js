import {world} from './world.js'
import {inspector} from './qa.js'
import {player} from './player.js'
import {Journal,prefs} from './journal.js'
import {$,fillIcons,show,say} from './ui.js'
import {clamp} from './region.js'
import css from './style.css'
import more from './pages.css'

const style=document.createElement('style')
style.textContent=css+more
document.head.appendChild(style)
const params=Object.fromEntries(new URLSearchParams(location.search))
const diagnostic='qa'in params&&!params.ui
let failed=false
function failure(error){
  if(failed)return
  failed=true
  window.bootFailure=error?.stack||String(error)
  console.error(error)
  show('load');show('retry')
  say('step','加载中断　'+String(error).slice(0,260))
}
async function boot(){
  fillIcons()
  $('retry').onclick=()=>location.reload()
  $('road').addEventListener('webglcontextlost',e=>{e.preventDefault();failure('图形设备已重置，请重新打开游戏。')})
  const p=prefs()
  if(params.q!==undefined)p.q=clamp(params.q|0,0,3)
  const options=diagnostic?{q:p.q,place:params.place}:{...p,place:params.place||'panorama',mode:p.view}
  const db=diagnostic?null:new Journal().load()
  const w=await world($('road'),options,(k,n)=>{
    say('step',n)
    $('track').style.width=Math.round(k*100)+'%'
  })
  const app=diagnostic?null:await player(w,p,params,await db)
  if('qa'in params){inspector(w);window.fuji.app=app}
  if(!failed)show('load',false)
}
boot().catch(failure)
