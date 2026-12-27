
import {num} from './chart.js'
export const $=id=>document.getElementById(id)
export const show=(id,v=true)=>$(id).hidden=!v
export const say=(id,t)=>{const n=$(id);if(n.textContent!==String(t))n.textContent=t}
export const on=(id,doit)=>$(id).onclick=e=>{e.currentTarget.blur();doit(e)}
export const chosen=(id,v)=>{const o=$(id);o.classList.toggle('on',!!v);o.setAttribute('aria-pressed',!!v)}
export const escapeText=t=>String(t).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
export function dateOf(stamp){const v=new Date(stamp);return [v.getFullYear(),num(v.getMonth()+1),num(v.getDate())].join('.')}
let toastID
export function note(t='',ms=2680){
  clearTimeout(toastID);show('notice',!!t)
  if(t){show('stampPopup',false);say('notice',t);toastID=setTimeout(()=>show('notice',false),ms)}
}
const icons={
  crest:'<circle cx="15.95" cy="7" r="3" fill="currentColor" stroke="none"/><path d="M1 17Q7 15 10 7H13Q14 12 23 17M8.4 11.1l2.1-.5L12 12l1.1-1.4 2 .7M5 19h14M8 21h5"/>',
  arrow:'<path d="M3 12h17m-6-6 6 6-6 6"/>',left:'<path d="m14.8 5.5-6.7 6.5 6.7 6.5"/>',right:'<path d="m9.2 5.5 6.7 6.5-6.7 6.5"/>',
  album:'<rect x="3" y="5" width="18" height="15" rx="2"/><path d="m3 17 5-5 4 4 3-3 6 6M7 2h10"/><circle cx="15" cy="9" r="1.3"/>',
  gear:'<circle cx="12" cy="12" r="3.3"/><path d="m10 2-1 2.4-2 .9-2.5-.4-2 3.6 1.8 2V13l-1.8 2.2 2 3.7 2.5-.4 2 1 1 2.5h4l1-2.5 2-1 2.5.4 2-3.7-1.8-2.2v-2.5l1.8-2-2-3.6-2.5.4-2-.9L14 2z"/>',
  map:'<path d="m3 6 6-2.5 6 2.5 6-2v14l-6 2.5-6-2.5-6 2zM9 4v13.6M15 6v14"/>',
  pin:'<path d="M19.5 10c0 5.82-7.5 12-7.5 12S4.5 15.82 4.5 10a7.5 7.5 0 1 1 15 0Z"/><circle cx="12" cy="10" r="2.7"/>',
  camera:'<path d="M3 7h4.1L9 4h6l1.9 3H21q1 0 1 1v11q0 1-1 1H3q-1 0-1-1V8q0-1 1-1Z"/><circle cx="12" cy="13" r="4"/>',
  pause:'<path d="M9 6v12m6-12v12" stroke-width="3"/>',full:'<path d="M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5"/>',
  locate:'<circle cx="12" cy="12" r="7.35"/><circle cx="12" cy="12" r="1.85"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3"/>',
  navigate:'<path d="m3 11 18-8-8 18-2-8z"/>',route:'<circle cx="5" cy="6" r="2.3"/><circle cx="19" cy="18" r="2.3"/><path d="M7.3 6H17a3 3 0 1 1 0 6H7a3 3 0 1 0 0 6h9.7"/>',
  grid:'<path d="M8 3v18M16 3v18M3 8h18M3 16h18"/>',reset:'<path d="M4 12a8 8 0 1 0 2-5.4L4 9m5 0H4V4"/>',
  save:'<path d="M12 3v13m-5-5 5 5 5-5M3 16v3q0 2 2 2h14q2 0 2-2v-3"/>',
  wheel:'<circle cx="12" cy="12" r="9.3"/><circle cx="12" cy="12" r="2"/><path d="M3 10q9-3 18 0M3 12q8 0 8 9m2 0q0-9 8-9"/>',
  info:'<circle cx="12" cy="12" r="9.3"/><path d="M10.5 11H12v5m-1.5 0h3M12 7v.1"/>'
}
export const pic=k=>`<svg viewBox="0 0 24 24" aria-hidden="true">${icons[k]||''}</svg>`
export const icon=k=>`<i data-i="${k}">${pic(k)}</i>`
export function fillIcons(){
  for(const i of document.querySelectorAll('i[data-i]'))i.innerHTML=pic(i.dataset.i)
}
// Original rubber-stamp drawings share the peak but feature the local skyline.
const prints={
  湖岸:'M17 68h21m5 0h45M22 73h30m11 0h18m-55 5h52m-41 4h28M43 65h10l-2 3h-6zl5-12v9',
  码头:'M18 67h68m-61 6h55m-49 5h39M29 68v-8m5 8v-8m6 8v-8M45 60H15m48-6v12m-4-3h12l-4 4H60Z',
  桥梁:'M15 61H88M16 65h72m-66 0v9m7-9v9m39-9v9m7-9v9m-41 4h33m-41-5h49m-14 8H37',
  山口:'M23 77q2-5 22-9t-2-10m25 19Q44 75 54 68t-6-10M80 72V47m-7 8 7-8 6 8m-15 6 9-9 9 9',
  观景台:'M17 66l66-1m-57 1v8m53-9v8M21 66v-6h59v5m-21-1v-5M44 65v-5M34 77h33M42 81h15',
  铁路:'M20 71h60m-48 5h37M22 67V54h56v13Zm10-11v8h10v-8zm15 0v8h10v-8zm15 0v8h9v-8zM28 45l11 8m0-8-11 8m6-4v5',
  地标:'M23 48q27 6 54 0M24 51q26 6 52 0M34 53l-3 19m7-19-2 19m26-19 2 19m2-19 3 19M25 58h50m-43 4h36M47 54v5h6v-5',
  林间:'M16 62l9-14 9 14H20l-6 7h22l-8-9M25 65v9m44-14 7-16 9 16h-14l-7 8h23l-8-9m-3 8v7M36 80q34-6 11-12T51 59',
  村落:'M21 61l16-9 14 9H21m4 0v9h22v-9m-13 9v-6h6v6m11-4 12-10 15 10H51m2 0v5h21v-5M28 75h44m-33 5h22',
  街景:'M17 68h67m-60-2V46h12v21m27 0V49h15v18M28 51h5m-5 6h5m-5 5h5m35-8h7m-7 6h7m-38 5 7-3m13 0 6 3M35 78l9-9m12 0 9 9M50 76v-3',
  休息站:'M18 69h66M24 69V53h52v16M23 55h54M23 58h54m-45 0v10m33-10v10M46 69V58h8v11M30 75h44m-36 5h26'
}
export function seal(p,index,mark){
  const colour=mark?'':' blank'
  const words=p.name.split(' · ').at(-1)
  return `<svg viewBox="0 0 100 100" aria-label="${mark?'已打卡':'尚未打卡'}" class="seal${colour}" style="--r:${mark?((index*7)%13-6):0}deg">
    <g fill="none" stroke="currentColor"><circle cx="50" cy="50" r="47" stroke-width="2.8"/><circle cx="50" cy="50" r="43.7" stroke-dasharray="1 1.4"/>
    <path d="M17 57Q37 48 44 35h12q10 14 28 22M36 45l7-1 2 3 5-5 4 5 3-4 7 2" stroke-width="1.7"/>
    <path d="${prints[p.category]||prints['湖岸']}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></g>
    <g fill="currentColor" text-anchor="middle"><circle cx="68" cy="38" r="4.7"/><text x="50" y="16" font-size="5.6" font-family="Arial" font-weight="bold">J P　/　${num(index+1)}</text>
    <text x="50" y="29" font-size="${words.length>=6?8.6:10.5}" font-family="SimSun,serif" font-weight="bold">${words}</text>
    <text x="50" y="89" font-size="5.2" font-family="Arial" font-weight="bold">FUJI　•　V</text></g></svg>`
}
