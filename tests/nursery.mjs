// Check the geometry the browser reads, including the exact typed-array
// offsets and two special UV encodings for wood and solid grass blades.
import fs from 'node:fs'
import assert from 'node:assert/strict'
const tiles=JSON.parse(fs.readFileSync(new URL('../assets/grove/tiles.json',import.meta.url)))
const catalog=[]
for(const base of ['assets/grove','source/hd']){
  const data=fs.readFileSync(new URL('../'+base+'/nursery.bin',import.meta.url))
  const size=data.readUInt32LE()
  const names=JSON.parse(data.subarray(4,4+size).toString())
  assert.equal(Object.keys(names).length,13)
  let end=0,total=0
  for(const [name,[start,n,count]] of Object.entries(names)){
    assert.equal(start*2,end,name)
    assert.equal(count%3,0)
    assert(n<65536&&n>30)
    const buffer=4+size+start*2
    const v=new Int16Array(data.buffer,data.byteOffset+buffer,n*11)
    const index=new Uint16Array(data.buffer,data.byteOffset+buffer+n*22,count)
    const slot=Object.keys(tiles).indexOf(name)
    const [,,,,W,H]=tiles[name]
    let top=-Infinity,bottom=Infinity
    for(let i=0;i<v.length;i+=11){
      const x=v[i]/1024,y=v[i+1]/1024,z=v[i+2]/1024
      const u=v[i+6]/30000,w=v[i+7]/30000
      bottom=Math.min(bottom,y);top=Math.max(top,y)
      assert(Math.max(Math.abs(x),Math.abs(z))<Math.max(W,H)*1.46)
      if(u>=0){
        assert.equal(Math.floor(u*4),slot%4,name+' U')
        assert.equal(Math.floor((1-w)*4),Math.floor(slot/4),name+' V')
      }else assert.equal(u,slot>=10?-.8:-.25,name)
    }
    assert(bottom<.39&&top>.51*H,[name,bottom,top])
    for(const i of index)assert(i<n)
    end+=n*22+count*2
    total+=count/3
    console.log(base,name,n,count/3,bottom.toFixed(2),top.toFixed(2))
  }
  assert.equal(end+size+4,data.byteLength)
  catalog.push(total)
}
assert(catalog[1]>catalog[0]*1.9)
console.log('13 plants × 2 profiles',catalog,'triangles')
