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
        if(hd)build.onResolve({filter:/works\/(workshop|frontages)\.webp$/},args=>({
          path:path.resolve('source/hd',path.basename(args.path)),
        }))
        if(hd)build.onResolve({filter:/grove\/(silva\.webp|bent\.png|nursery\.bin|sprays\.webp|phoenix\.webp)$/},args=>({
          path:path.resolve('source/hd',path.basename(args.path)),
        }))
        if(hd)build.onResolve({filter:/strata\/.*_surface\.png$/},args=>({
          path:path.resolve('source/hd',path.basename(args.path))
        }))
        if(hd)build.onResolve({filter:/forest\/.*\.png$/},args=>({
          path:path.resolve('source/hd',path.basename(args.path)),
        }))
        if(hd)build.onResolve({filter:/cliffs\/relief\.png$/},()=>({
          path:path.resolve('source/coast/relief.png'),
        }))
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
  .replace('<!--COVER-->',fs.readFileSync('assets/afterglow.jpg').toString('base64'))
// HD can be hundreds of MiB. Reuse esbuild's UTF-8 bytes, avoiding the
// UTF-16 conversion and a second huge string for the embedded player.
// Scan only end-tag candidates. Keep the old case-insensitive escaping
// even for an inline string that looks like a closing script tag.
const parts = template.split('<!--APP-->')
if (parts.length !== 2) throw new Error('Expected one application slot')
const bytes = result.outputFiles[0].contents
const code = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength)
const temp = out + '.' + process.pid + '.tmp'
const file = fs.openSync(temp, 'wx')
try {
  try {
    fs.writeFileSync(file, parts[0] + '<script>')
    let from = 0
    for (let at = code.indexOf('</'); at >= 0; at = code.indexOf('</', at + 2)) {
      if (code.toString('latin1', at + 2, at + 8).toLowerCase() !== 'script') continue
      fs.writeFileSync(file, code.subarray(from, at))
      fs.writeFileSync(file, '<\\/script')
      from = at + 8
    }
    fs.writeFileSync(file, code.subarray(from))
    fs.writeFileSync(file, '</script>' + parts[1])
  } finally {
    fs.closeSync(file)
  }
  // An interrupted build must leave the previously playable file intact.
  fs.renameSync(temp, out)
} catch (e) {
  if (fs.existsSync(temp)) fs.unlinkSync(temp)
  throw e
}
console.log(out, (fs.statSync(out).size / 1048576).toFixed(1) + ' MiB')
