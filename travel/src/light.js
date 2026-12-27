import * as T from 'three'
import {createSky} from '../../src/sky.js'
import {clamp, mix, smooth, seed, rad} from './region.js'
import {visits,colour} from './graphics.js'

export const hours=[8.22,11.65,15.91,16.89,19.5,5.98]
export const atmospheres=[{name:'初晴',wet:0,rain:0,cloud:.015},{name:'雨后',wet:.79,rain:0,cloud:.28},{name:'细雨',wet:.88,rain:.55,cloud:.82},{name:'阴天',wet:.08,rain:0,cloud:.61}]
export function clock(t){
  const m=Math.floor(((t%24+24)%24)*60)
  return String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0')
}
export async function daylight(scene,renderer,q){
  const sky=await createSky(scene,renderer,q)
  const {sun,hemi,uniforms:a}=sky
  sky.sea.removeFromParent()
  // Match the northern basin's cooler clear sky to its measured altitude.
  const sk=sky.sky.material
  sk.fragmentShader=sk.fragmentShader.replace('sky=mix(sky,blue,noon);',`
    vec3 residual=blue*vec3(.482,.641,.824);
    float veil=smoothstep(.24,1.16,blue.r-.373*blue.b);
    residual=mix(residual,blue*vec3(.922,.953,1.),veil);
    sky=mix(sky,residual,noon);`)
  sk.needsUpdate=true
  visits(sky.sky,true,true)
  const v=value=>({value})
  const u={
    carXZ:v(new T.Vector2),sunXYZ:v(new T.Vector3),lightTint:v(new T.Color),air:v(new T.Color),
    irradiance:v(1),day:v(1),night:v(0),rain:v(0),wet:v(0),cloud:v(0),time:v(0),season:v(.85),
    dusk:v(0),mirrorLevel:v(-900),tunnel:v(0),lampPower:v(0),wind:v(new T.Vector2),
    headPos:v(new T.Vector3),headDir:v(new T.Vector3),high:v(0)
  }
  const gold=colour(0xffbd7a),white=colour(0xfff4e5),moon=colour(0x9cbfef)
  const darkSky=colour(0x689bd7),mild=colour(0xbdd4fa),blue=colour(0xa7c8ff)
  const ground=colour(0xc6af99),warm=colour(0xce9d7e),dark=colour(0x545768)
  const blueAir=colour(0x94b3da),warmAir=colour(0xf4b887),greyAir=colour(0x9badbb),darkAir=colour(0x253d5c)
  const sunward=new T.Vector3,look=new T.Vector3
  const left=new T.Vector3,up=new T.Vector3
  const span=[32,44,57,73][q]
  const res=[1024,1536,2048,4096][q]
  sun.shadow.mapSize.set(res,res)
  sun.shadow.bias=-.00019;sun.shadow.radius=1.35
  const update=(focus,camera,hour,weather,time,tunnel,photo,lamps,high)=>{
    const {rain,cloud,wet}=weather
    // Sun path at the map latitude. Late-autumn declination and local solar
    // noon are art-directed approximations, not a live ephemeris.
    const lat=35.45*rad,decl=-.126,ha=(hour-11.65)*Math.PI/12
    const C=Math.cos(ha)*Math.cos(decl),SD=Math.sin(decl)
    const alt=SD*Math.sin(lat)+C*Math.cos(lat)
    const dir=a.sun.value
    dir.set(-Math.sin(ha)*Math.cos(decl),alt,Math.sin(lat)*C-Math.cos(lat)*SD).normalize()
    a.moon.value.set(-dir.x,.122+Math.max(0,-alt)*.53,-dir.z).normalize()
    const day=smooth(-.16,.095,alt),direct=smooth(-.065,.10,alt),noon=smooth(.048,.382,alt)
    const twilight=smooth(-.21,-.084,alt)*(1-smooth(-.072,.13,alt))
    const dusk=smooth(-.16,.036,alt)*(1-noon)
    a.clock.value=time;a.noon.value=noon;a.solar.value=direct
    a.daylight.value=direct;a.twilight.value=twilight;a.overcast.value=cloud
    sky.sky.position.copy(camera.position)
    const beam=1-.962*tunnel
    sunward.copy(a.moon.value).lerp(dir,direct)
    sunward.y=Math.max(.126,sunward.y);sunward.normalize()
    sun.color.copy(moon).lerp(gold,day).lerp(white,noon).lerp(white,cloud*.4)
    sun.intensity=mix(.295,4.76+noon*.55,direct)*(1-cloud*.96)*beam
    hemi.color.copy(darkSky).lerp(mild,day).lerp(blue,noon)
    hemi.groundColor.copy(dark).lerp(warm,day).lerp(ground,noon)
    hemi.intensity=mix(.40,1.64+.51*noon,day)*(1+.26*cloud)*(1-.80*tunnel)
    scene.environment=sky.lighting(noon,cloud)
    scene.environmentRotation.y=-Math.atan2(dir.x,-dir.z)-.463
    scene.environmentIntensity=.44*mix(.16,1,day)*(1-.58*cloud)*(1-.79*tunnel)
    const half=photo?Math.min(span,29):span
    const c=sun.shadow.camera
    if(c.right!==half){
      Object.assign(c,{left:-half,right:half,bottom:-half*.74,top:half*.74,near:2,far:312})
      c.updateProjectionMatrix()
    }
    sun.shadow.normalBias=photo?.011:.024
    camera.getWorldDirection(look)
    const centre=sun.target.position
    centre.copy(focus).addScaledVector(look,photo?2:half*.38)
    left.set(sunward.z,0,-sunward.x).normalize()
    up.crossVectors(sunward,left)
    for(const axis of [left,up]){
      const texel=axis===left?2*half/res:1.48*half/res
      const a=centre.dot(axis)
      centre.addScaledVector(axis,Math.round(a/texel)*texel-a)
    }
    sun.position.copy(centre).addScaledVector(sunward,148)
    scene.fog.color.copy(darkAir).lerp(warmAir,day).lerp(blueAir,noon).lerp(greyAir,cloud*day)
    scene.fog.density=.00054+.0009*(1-day)+.0014*rain+.00026*cloud
    u.air.value.copy(scene.fog.color)
    u.carXZ.value.set(focus.x,focus.z)
    u.sunXYZ.value.copy(sunward)
    u.lightTint.value.copy(sun.color)
    u.irradiance.value=sun.intensity/beam
    u.day.value=day;u.night.value=1-day;u.dusk.value=dusk
    u.time.value=time;u.cloud.value=cloud;u.wet.value=wet;u.rain.value=rain;u.tunnel.value=tunnel
    u.lampPower.value=lamps?1:0;u.high.value=high?1:0
    u.wind.value.set(time*.37,time*.25)
    renderer.toneMappingExposure=mix(1.51,1.115,day)*(1+.129*cloud+.22*tunnel)
    return day
  }
  return {sky,sun,hemi,u,update}
}
