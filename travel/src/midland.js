import * as T from 'three'
import {seed,clamp,sq} from './region.js'
import {fixed,visits} from './graphics.js'

// Close the gap between the hand-populated roads and the mountain surface.
// The layer has a larger grid and a much smaller per-tree budget. It follows
// the actual coastline including both holes in the Kawaguchi multipolygon.
const vertex=`
  attribute vec4 stand,variation;
  varying vec2 st;
  varying vec4 tint;
  varying vec3 ms;
  uniform float range,inset;
  uniform vec2 carXZ;
  void main(){
    vec3 pos=stand.xyz;
    vec2 v=pos.xz-carXZ;
    float dist=length(v);
    float appear=smoothstep(inset*.61,inset*.93,dist);
    float size=appear*(1.-smoothstep(range*.77,range,dist));
    if(size<.025){gl_Position=vec4(2.,2.,2.,1.);return;}
    float type=variation.y;
    float house=step(.9999,type);
    vec2 along=normalize(pos.xz-cameraPosition.xz);
    vec2 right=vec2(-along.y,along.x);
    pos.xz+=right*(position.x*variation.x);
    pos.y+=stand.w*(position.y-1.+size)-min(60.,dist*dist*.000000065);
    st=position.xy+vec2(.5,0.);
    if(variation.w>.56)st.x=1.-st.x;
    float broad=step(.51,type)*(1.-house);
    vec4 tile=type<.222?vec4(1656.,8.,384.,880.):
      type<.51?vec4(216.,904.,560.,944.):
      type<.874?vec4(904.,8.,736.,880.):vec4(792.,904.,624.,504.);
    if(house<.5)st=(tile.xy+tile.zw*vec2(st.x,1.-st.y))/2048.;
    if(house<.5)st.y=1.-st.y;
    float c=variation.z;
    vec3 needles=vec3(.39,.50,.54);
    vec3 dry=mix(vec3(.68,.407,.197),vec3(1.21,.413,.133),c);
    vec3 leaf=mix(needles,dry,broad*smoothstep(.44,.85,variation.w));
    tint=vec4(mix(leaf,vec3(1.),house)*(.71+c*.72),house);
    ms=vec3(position.y,variation.w,dist);
    gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
  }`
const fragment=`
  uniform sampler2D crowns;
  uniform float irradiance,day,night,cloud;
  uniform vec3 lightTint,air,sunXYZ;
  varying vec2 st;
  varying vec4 tint;
  varying vec3 ms;
  void main(){
    vec3 result;
    float l=clamp(sunXYZ.y,.0,.9);
    float haze=1.-exp(-ms.z*(.000032+.000149*cloud));
    vec3 amb=mix(vec3(.032,.065,.118),vec3(.215,.329,.495),day);
    if(tint.a>.5){
      float roof=.712+.116*(1.-2.*abs(.5-st.x));
      if(st.y>roof)discard;
      float s=step(.674,st.y);
      vec2 window=fract(st*vec2(5.,3.)+vec2(.32,.136));
      float glint=step(.52,window.x)*step(.50,window.y)*(1.-s);
      vec3 wall=mix(vec3(.065,.064,.056),vec3(.34,.314,.255),ms.y*ms.y);
      result=mix(wall,mix(vec3(.028,.033,.044),vec3(.096,.071,.064),ms.y),s);
      result*=(1.-.631*glint)*(.46+st.y*.62)*(amb+lightTint*irradiance*(.435+.46*l)*.276);
      result+=vec3(.91,.471,.18)*glint*night*(.34+ms.y)*.91;
    }else{
      vec4 sprite=texture2D(crowns,st,-.36);
      if(sprite.a<.237)discard;
      float height=smoothstep(.13,.986,ms.x);
      vec3 chroma=sprite.rgb*tint.rgb;
      chroma=mix(chroma,vec3(.017,.024,.019),.18);
      result=chroma*(amb+lightTint*irradiance*(.257+l*.58)*.269)*(.235+.54*height)*(.54+.58*ms.y);
    }
    result=mix(result,air*mix(.49,.88,cloud),haze);
    gl_FragColor=vec4(result,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`
export function midland(ctx){
  const {relief,terrain,climate,config,q}=ctx
  const step=768
  const distance=[1650,2490,3240,4360][q]
  const pitch=[24,17.36,15.1,13.7][q]
  const mat=new T.ShaderMaterial({uniforms:{...climate.u,range:{value:distance},inset:{value:config.distance},crowns:{value:ctx.forest.bot.atlas}},
    vertexShader:vertex,fragmentShader:fragment,side:T.DoubleSide})
  function build(group,i,j){
    const x0=i*step,z0=j*step
    const rnd=seed(Math.imul(i+91561,46633)^Math.imul(j+457,114019))
    const insideIsland=i===-7&&j===-10
    const count=Math.ceil(step/(insideIsland?pitch*.537:pitch)),m=step/count
    const a=[],b=[]
    let min=1e5,max=-1e5
    for(let k=0;k<count;k++)for(let l=0;l<count;l++){
      const x=x0+(k+rnd())*m,z=z0+(l+rnd())*m
      const cover=relief.cover(x,z)
      const island=sq(x+5053,z+7138)<145**2
      if(cover===80&&!island)continue
      if(cover!==10&&cover!==50&&!island&&rnd()>(cover===20?.38:.037))continue
      const lake=terrain.water(x,z)
      let beach=lake.sdf(x,z)
      if(beach<1.7)continue
      const town=cover===50&&!island&&rnd()<.636
      const y=terrain.level(x,z)
      if(y>2480)continue
      const type=town?1:island?.57+rnd()*.29:clamp(.876*rnd()+.135*Math.sin(x*.0243+z*.0226),.02,.99)
      const h=town?8+rnd()**2*12:14.1+rnd()*10.2
      const base=town?y-5.7:y-(island?h*.596:h*.42)
      const w=town?9+rnd()*9.5:(type<.222?.772:type<.51?.939:island?1.025:1.29)*h
      const spring=clamp(.56*rnd()+.23+.14*Math.sin(x*.016+z*.035)+.15*Math.cos(z*.027-x*.005))
      a.push(x,base,z,h)
      b.push(w,type,rnd(),spring)
      min=Math.min(min,base);max=Math.max(max,base+h)
    }
    if(!a.length)return
    const g=new T.InstancedBufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute([-.5,0,0,.5,0,0,-.5,1,0,.5,1,0],3))
    g.setAttribute('stand',new T.InstancedBufferAttribute(new Float32Array(a),4))
    g.setAttribute('variation',new T.InstancedBufferAttribute(new Float32Array(b),4))
    g.setIndex([0,1,2,1,3,2]);g.instanceCount=a.length/4
    g.boundingSphere=new T.Sphere(new T.Vector3(x0+step/2,(min+max)/2,z0+step/2),Math.hypot(step*.7072,(max-min)/2)+26)
    const o=visits(fixed(new T.Mesh(g,mat),'湖越し • 遠景'),false,true,false)
    o.renderOrder=15
    group.add(o)
  }
  return {step,distance,build}
}
