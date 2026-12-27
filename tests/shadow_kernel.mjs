import assert from 'node:assert/strict'
// All sixteen basis impulses suffice: the two kernels are linear in the
// result of each individual depth comparison. Sweep both subpixel phases.
const W=(i,p)=>Math.max(0,1-Math.abs(i-p))
let peak=0,total=0
for(let i=0;i<=64;i++)for(let j=0;j<=64;j++){
  const x=i/64,y=j/64
  for(let p=0;p<4;p++)for(let q=0;q<4;q++){
    const exact=[1-x,1,1,x][p]*[1-y,1,1,y][q]/9
    const u=1/(2-x),v=2+x/(1+x),s=1/(2-y),t=2+y/(1+y)
    const gpu=((2-x)*W(p,u)+(1+x)*W(p,v))*((2-y)*W(q,s)+(1+y)*W(q,t))/9
    peak=Math.max(peak,Math.abs(gpu-exact));total++
  }
}
console.log('Directional filter',total,'basis responses, maximum absolute error',peak)
assert.ok(peak<1e-13)
