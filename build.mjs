import esbuild from 'esbuild'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
process.chdir(path.dirname(fileURLToPath(import.meta.url)))
const hd = process.argv.includes('--hd')
const result = await esbuild.build({
  entryPoints: ['src/main.js'],
  bundle: true,
  minify: true,
  charset: 'utf8',
  write: false,
  target: 'es2020',
  loader: {
    '.jpg': 'dataurl',
    '.png': 'dataurl',
    '.webp': 'dataurl',
    '.glb': 'binary',
    '.bin': 'binary',
    '.hdr': 'binary',
    '.css': 'text',
  },
  define: { __HD__: String(hd) },
  plugins: [
    {
      name: 'hd-assets',
      setup(build) {
        if(hd)build.onResolve({filter:/cycles\/.*\.png$/},args=>{
          const p=path.resolve('source/cycles/master',path.basename(args.path))
          if(fs.existsSync(p))return {path:p}
        })
        if (hd)
          build.onResolve({ filter: /cliffs.*\.jpg$/ }, (args) => ({
            path: path.resolve(args.resolveDir, args.path.slice(0, -4) + '_hd.jpg'),
          }))
        if (hd)
          build.onResolve({ filter: /_(1|2)k\.(jpg|hdr)$/ }, (args) => {
            let file = path.resolve('source/hd', path.basename(args.path).replace(/_[12]k\./, '_4k.'))
            if (fs.existsSync(file)) return { path: file }
          })
      },
    },
  ],
})
const folder = process.argv.find(x=>x.startsWith('--outdir='))?.slice(9) || '.'
fs.mkdirSync(folder,{recursive:true})
const out = path.join(folder, hd ? 'APEX-4K.html' : 'APEX.html')
const template = fs.readFileSync('src/index.html', 'utf8')
fs.writeFileSync(
  out,
  template.replace(
    '<!--APP-->',
    () => '<script>' + result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script') + '</script>',
  ),
)
console.log(out, (fs.statSync(out).size / 1048576).toFixed(1) + ' MiB')
