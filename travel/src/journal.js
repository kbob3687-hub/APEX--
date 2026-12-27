import {zipSync,strToU8} from 'three/addons/libs/fflate.module.js'
import {clamp} from './region.js'

const prefKey='apex.v.fuji.settings.v1'
const pageKey='apex.v.fuji.trip.v1'
const defaults={q:1,car:0,paint:0,traffic:2,view:0,help:true,gloves:true,manual:false,mirror:true,
  wiper:0,seat:0,master:.59,engine:.85,tyres:.84,rain:.76,ambient:.8,fx:.7,roadside:.87,
  hour:8.36,weather:0,auto:false,scale:1,lights:0}
function read(name,base){
  try{return {...base,...JSON.parse(localStorage.getItem(name))}}catch{return {...base}}
}
export const prefs=()=>{
  const p=read(prefKey,defaults)
  for(const k of Object.keys(defaults)){
    if(typeof p[k]!==typeof defaults[k]||typeof p[k]==='number'&&!Number.isFinite(p[k]))p[k]=defaults[k]
  }
  p.q=clamp(p.q|0,0,3);p.car=clamp(p.car|0,0,3);p.paint=clamp(p.paint|0,0,5)
  if(![0,1,2,3,5].includes(p.view))p.view=0
  p.weather=clamp(p.weather|0,0,3);p.hour=clamp(p.hour,0,23.99)
  p.scale=clamp(p.scale,.6,1)
  return p
}
export const readTrip=()=>read(pageKey,{marks:{},distance:0,save:null})
function write(key,value){
  try{localStorage.setItem(key,JSON.stringify(value));return true}catch{return false}
}
export const persist=p=>write(prefKey,p)
export const saveTrip=p=>write(pageKey,p)
export function download(blob,filename){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(blob)
  a.download=filename
  document.body.append(a);a.click();a.remove()
  setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
export function saveFrame(canvas,quality=.957){
  return new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('未读到画面')),'image/jpeg',quality))
}
async function thumbnail(blob){
  const t=await createImageBitmap(blob)
  const c=document.createElement('canvas')
  c.width=Math.min(568,t.width);c.height=Math.round(c.width*t.height/t.width)
  const g=c.getContext('2d')
  g.imageSmoothingQuality='high'
  g.drawImage(t,0,0,c.width,c.height)
  t.close()
  return saveFrame(c,.84)
}
function open(){
  return new Promise((ok,fail)=>{
    const request=indexedDB.open('apex.yamanashi.photo',1)
    request.onupgradeneeded=()=>{
      const db=request.result
      db.createObjectStore('postcards',{keyPath:'id'})
      db.createObjectStore('negatives')
    }
    request.onerror=()=>fail(request.error)
    request.onblocked=()=>fail(Error('旅册在另一扇窗口中打开'))
    request.onsuccess=()=>ok(request.result)
  })
}
function operation(db,mode,fn){
  return new Promise((ok,fail)=>{
    const t=db.transaction(['postcards','negatives'],mode)
    const res=fn(t.objectStore('postcards'),t.objectStore('negatives'))
    t.oncomplete=()=>ok(res?.result)
    t.onabort=()=>fail(t.error||Error('相册写入失败'))
    t.onerror=()=>fail(t.error)
  })
}
export class Journal{
  constructor(){
    this.photos=[];this.ram=new Map;this.db=null
    this.trip=readTrip()
    if(!this.trip.marks||typeof this.trip.marks!=='object')this.trip.marks={}
    this.local=saveTrip(this.trip)
  }
  async load(){
    try{
      const db=await open()
      db.onversionchange=()=>db.close()
      this.photos=(await operation(db,'readonly',s=>s.getAll())).sort((a,b)=>b.when-a.when)
      this.db=db
    }catch(e){this.warning=String(e)}
    return this
  }
  checkpoint(w){
    const {trav:t,state:s}=w,d=t.drive
    this.trip.save={x:d.x,z:-d.s,h:d.yaw,edge:t.q.edge,goal:t.nav.goal?.id,fast:t.nav.alt,
      pin:t.nav.goal?.id==='pin'?{edge:t.nav.goal.edge,s:t.nav.goal.s}:undefined,
      hour:s.hour,weather:s.weather,day:t.seconds,stamp:Date.now()}
    this.trip.distance=this.startOdo+t.odo
    this.local=saveTrip(this.trip)
  }
  stamp(place,details){
    if(this.trip.marks[place.id])return false
    this.trip.marks[place.id]={id:place.id,when:Date.now(),...details}
    this.local=saveTrip(this.trip)
    return true
  }
  async put(blob,meta){
    const when=Date.now()
    const id=when.toString(36)+'-'+Math.floor(Math.random()*2**25).toString(36)
    const preview=await thumbnail(blob)
    const row={id,when,...meta,preview}
    if(this.db)try{
      await operation(this.db,'readwrite',(s,b)=>{s.add(row);b.add(blob,id)})
    }catch(e){this.warning=String(e);this.ram.set(id,blob)}
    else this.ram.set(id,blob)
    this.photos.unshift(row)
    return row
  }
  async original(id){
    if(this.ram.has(id))return this.ram.get(id)
    if(!this.db)return
    return operation(this.db,'readonly',(s,b)=>b.get(id))
  }
  async remove(id){
    if(!this.ram.has(id)&&this.db)await operation(this.db,'readwrite',(s,b)=>{s.delete(id);b.delete(id)})
    this.ram.delete(id)
    this.photos=this.photos.filter(v=>v.id!==id)
  }
  name(pic){
    return 'APEX_富士北麓_'+pic.place.replace(/[\\/:*?"<>|]/g,'_')+'_'+pic.id+'.jpg'
  }
  async export(){
    const files={},photos=[]
    for(const row of this.photos){
      const {preview,...rest}=row
      const src=this.name(row)
      const b=await this.original(row.id)
      if(!b)throw Error('原片已从本地移除')
      files[src]=new Uint8Array(await b.arrayBuffer())
      photos.push({...rest,src})
    }
    const data=JSON.stringify({photos,stamps:this.trip.marks},null,2)
    files['旅程.json']=strToU8(data)
    const clean=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;')
    const html=`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>APEX / 富士北麓</title>
    <style>body{margin:4vw;background:#f3f1eb;color:#173233;font:16px system-ui}h1{font-family:serif;font-size:3em}main{display:grid;gap:2vw;grid-template-columns:repeat(auto-fit,minmax(min(460px,95%),1fr))}figure{margin:0 0 1em}a{color:inherit}img{display:block;width:100%}figcaption{padding-top:1em}small{opacity:.68}</style>
    <b>APEX　  /　  WORLD TOUR　　 01</b><h1>富士北麓</h1><p>${photos.length} 张旅行照片　 · 　${Object.keys(this.trip.marks).length} 枚纪念章</p><main>${photos.map(v=>`<figure><a href="${clean(v.src)}"><img src="${clean(v.src)}" loading="lazy"></a><figcaption>${clean(v.place)}　 · 　${clean(v.clock)}　${clean(v.sky)}<br><small>${clean(v.caption)}　${clean(v.car)}　 · 　${clean(v.coord)}</small></figcaption></figure>`).join('')}</main><p><small>APEX V  ·  游戏实机摄影　 © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>　 地形与卫星数据来自 Copernicus、ESA WorldCover</small></p></html>`
    files['相册.html']=strToU8(html)
    download(new Blob([zipSync(files,{level:0})],{type:'application/zip'}),'APEX_富士北麓_旅行相册.zip')
  }
}
