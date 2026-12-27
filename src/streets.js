// Coordinates in the D4 Frenet frame. S increases towards the eastern end of
// the financial district. Negative X is towards the old customs quay.
import { clamp, smooth } from './route.js'
export const avenues = [330,430,530]
export const streets = [-156,-76,0]
export const gateS = avenues[1]
export const serviceEnd = -219
export const summit = 454
export const curbBays=[357,379,401,453,476,499]
export const laneCentre = 2.48
export const between = (v,a,b)=>v>=a&&v<=b
export const cityOpening=(r,s)=>r.id===4 && between(s,303,557)
export const summitOpening=(r,s)=>r.id===2 && between(s,summit-66,summit+66)
export const streetMouth=(s,half=9)=>avenues.some(u=>Math.abs(u-s)<half)
export const deck=(s,x)=>Math.max(.68,1-x*streetCurve(s))
let cache,apron
export function indexCity(r) {
  cache=new Float32Array(410)
  for(let j=0;j<cache.length;j++)cache[j]=r.sample(235+j).curve
  const base=r.sample(gateS).y
  apron=Float32Array.from({length:129},(_,i)=>base-r.sample(gateS-16+i*.25).y)
}
function streetCurve(s) {
  const t=clamp(s-235,0,408),a=Math.floor(t)
  return cache ? cache[a]+(t-a)*(cache[a+1]-cache[a]) : 0
}
// A descending approach into the underground car park. Ramp and car use one profile.
export function heightAt(s,x) {
  if(x>=-163)return 0
  if(s<357)return -5.42*smooth(-163,-201,x)
  // A level slab meets a sloping street. Attenuate the correction before
  // the first zebra crossing, matching the actual station of the door.
  const t=s-gateS
  if(apron&&Math.abs(t)<15&&x< -174){
    const cell=4*t+64,i=Math.floor(cell)
    const dy=apron[i]+(apron[i+1]-apron[i])*(cell-i)
    return dy*smooth(-174,-193,x)*smooth(15,8,Math.abs(t))
  }
  return 0
}
export function gradeAt(s,x) {
  return x< -174&&Math.abs(s-gateS)<15.25?(heightAt(s+.22,x)-heightAt(s-.22,x))/.44:0
}
export function bay(s) {
  return 16.1*smooth(summit-62,summit-29,s)*smooth(summit+62,summit+29,s)
}
export function gridPoint(r,s,x,h=0) {
  return r.flat(s,x,h+heightAt(s,x))
}
export function cityPose(s,x,dx=0,ds=0) {
  // Physical widths stay constant when a street fans out around a curved block.
  return [s+ds/deck(s,x),x+dx]
}
export function laneShift(r,s) {
  return r.id===3 ? smooth(148,213,s)*smooth(r.length-148,r.length-213,s) : 0
}
