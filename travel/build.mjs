// Offline annex. APEx V's coast bundle, saves and launcher remain independent.
import * as esbuild from 'esbuild'
import {readFileSync, writeFileSync, createWriteStream, existsSync} from 'node:fs'
import {once} from 'node:events'
import {fileURLToPath} from 'node:url'
import path from 'node:path'
process.chdir(fileURLToPath(new URL('..',import.meta.url)))
const hd=process.argv.includes('--hd')
const draft=process.argv.includes('--draft')
const output=process.argv.find(x=>x.startsWith('--out='))?.slice(6)||(hd?'Fuji-HD.html':'Fuji.html')
const result=await esbuild.build({
  entryPoints:['travel/src/main.js'],platform:'browser',bundle:true,write:false,
  charset:'utf8',target:'es2022',minify:true,treeShaking:true,metafile:true,
  loader:{'.jpg':'dataurl','.png':'dataurl','.webp':'dataurl','.hdr':'binary','.bin':'binary','.glb':'binary','.gz':'binary','.css':'text'},
  define:{__HD__:String(hd)},
  plugins:[{name:'fuji-assets',setup(b){
    if(draft)b.onResolve({filter:/\/japan\.gz$/},()=>({path:path.resolve('travel/assets/japan-draft.gz')}))
    if(hd){
      b.onResolve({filter:/\/miscanthus\.webp$/},()=>({path:path.resolve('travel/art/miscanthus.webp')}))
      b.onResolve({filter:/\/terrain\/ground\.gz$/},()=>({path:path.resolve('travel/assets/terrain/height.gz')}))
      b.onResolve({filter:/\/(grove|cycles)\/[^/]+\.(webp|png|bin)$/},a=>{
        const p=path.resolve(a.path.includes('/grove/')?'source/hd':'source/cycles/master',path.basename(a.path))
        if(existsSync(p))return {path:p}
      })
      b.onResolve({filter:/_1k\.jpg$/},a=>{
        for(const suffix of ['4k','2k']){
          const p=path.resolve('source/hd',path.basename(a.path).replace('_1k.jpg','_'+suffix+'.jpg'))
          if(existsSync(p))return {path:p}
        }
      })
    }
  }}]
})
const [head,tail]=readFileSync('travel/src/index.html','utf8').split('<!--CARTRIDGE-->')
if(!tail)throw Error('Missing script slot')
const js=result.outputFiles[0].contents
const stream=createWriteStream(output)
stream.write(head+'<script>')
// Escape possible closing tags in data strings without duplicating the bundle.
let start=0;const view=Buffer.from(js.buffer,js.byteOffset,js.length)
for(let i=0;(i=view.indexOf('</',i))!==-1;i+=2){
 if(view.toString('utf8',i,i+8).toLowerCase()==='</script'){
   stream.write(view.subarray(start,i+1));stream.write('\\');start=i+1
 }
}
stream.write(view.subarray(start));stream.end('</script>'+tail)
await once(stream,'close')
const mb=(stream.bytesWritten/1048576).toFixed(2)
console.log(output,mb+' MiB')
if(!hd&&stream.bytesWritten>=100*1048576)throw Error('Exceeds standard portable target')
if(process.argv.includes('--stats')){
  const assets=Object.entries(result.metafile.inputs).filter(([p])=>p.includes('assets/')||p.includes('source/')).map(([p,a])=>[p,a.bytes]).sort((a,b)=>b[1]-a[1])
  console.table(assets.slice(0,19))
}
