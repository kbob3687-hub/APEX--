import * as T from 'three'
import frontages from '../assets/works/frontages.webp'
import layout from '../assets/works/panels.json'
import {sampleTex} from './baked.js'

// Each packed rectangle is one real elevation. R stores Cycles aperture
// at this point. GB hold range and luminance of the other side of the street
// as a function of reflected direction, *not* illumination at a fixed hour.
const vertex=`
  attribute vec4 elevation;
  varying vec4 vStreet;
  varying vec2 vTile;
`
const declarations=`
  uniform sampler2D wallLight;
  uniform sampler2D wallDust;
  uniform vec2 citySun;
  varying vec4 vStreet;
  varying vec2 vTile;
  vec2 angularView(vec3 d){
    float xz=length(d.xz);
    return clamp(.5+.5*d.xy/max(vec2(.0001),vec2(xz+d.z,xz+length(d))),.022,.978);
  }
`
const bounce=(shop,quality)=>`
  vec2 sticker=vTile+.09375+.8125*vStreet.xy;
  float wFilter=max(length(dFdx(sticker)),length(dFdy(sticker)));
  float wLevel=clamp(log2(max(.0001,wFilter)*${__HD__?'128.':'64.'}),0.,2.4);
  float openness=textureLod(wallLight,sticker/32.,wLevel).r;
  // The HDR contact pass covers fine contact only. Keep this broad and
  // leave the live sun term, emissive signs, headlights and interior intact.
  float skyFill=mix(${quality===3?'.451':'.289'},1.04,pow(clamp(openness,0.,1.),.811));
  reflectedLight.indirectDiffuse*=skyFill;
  float glassArea=${shop?'clear':'paneMask'};
  vec3 toward=normalize(vViewPosition);
  float faceAngle=clamp(dot(toward,normal),.0,1.);
  float rimPower=pow(1.-faceAngle,4.);
  reflectedLight.indirectSpecular*=mix(.82+.18*skyFill,.68+.32*skyFill,glassArea);
  ${quality===0?'':`
  if(glassArea>.01){
    vec3 upStreet=viewMatrix[1].xyz;
    vec3 direction=reflect(-toward,normal);
    vec3 sideView=vec3(dot(direction,cross(upStreet,normal)),
                       dot(direction,upStreet),max(.003,dot(direction,normal)));
    ${shop?'':`
    // A small, stable bow in each pane distorts straight reflected eaves.
    sideView.xy+=.011*(r.xy-.5)+.022*(r.z-.5)*(uvRoom-.5);
    `}
    vec2 rays=angularView(sideView);
    float distanceToRow=textureLod(wallLight,(vTile+rays)/32.,1.03).g;
    float dist=mix(12.,min(109.,distanceToRow*161.9),smoothstep(.03,.089,distanceToRow));
    vec2 delta=vStreet.zw*length(sideView.xz)/dist;
    vec2 facingView=angularView(sideView+vec3(delta,0.));
    vec2 response=textureLod(wallLight,(vTile+facingView)/32.,min(1.11,.34*wLevel+.09)).gb;
    float facingBlock=1.-smoothstep(.81,.983,response.x);
    float dome=smoothstep(.04,.609,direction.y);
    vec3 skyHue=mix(vec3(.154,.231,.345),mix(vec3(.624,.745,.852),vec3(.168,.372,.623),dome),citySun.x);
    vec3 facingLight=skyHue*(.048+citySun.x)*(.895-.552*citySun.y);
    vec3 blockColor=facingLight*response.y*vec3(.95,.856,.729);
    float glassF=glassArea*(.061+.354*rimPower);
    reflectedLight.indirectSpecular*=1.-glassArea*facingBlock*.776;
    reflectedLight.indirectSpecular+=glassF*mix(facingLight*.472,blockColor,facingBlock);
  }
  `}
`
function transfer(m,sampler,dust,sun,quality){
  const shop=m.name==='Shop windows'
  const hook=m.onBeforeCompile
  const key=m.customProgramCacheKey()
  m.customProgramCacheKey=()=>key+'-frontages-'+quality
  m.onBeforeCompile=function(s,r){
    hook.call(this,s,r)
    s.uniforms.wallLight=sampler
    s.uniforms.wallDust=dust
    s.uniforms.citySun=sun
    s.vertexShader=vertex+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vec2 t=floor(elevation.xy);
      vTile=vec2(mod(t.x,32.),floor(t.x/32.));
      vStreet=vec4((fract(elevation.xy)-.25)*2.,elevation.zw);
    `)
    s.fragmentShader=declarations+s.fragmentShader.replace('#include <aomap_fragment>',
      '#include <aomap_fragment>\n'+bounce(shop,quality))
    if(!shop)s.fragmentShader=s.fragmentShader.replace('#include <metalnessmap_fragment>',`
      #include <metalnessmap_fragment>
      vec3 fineDust=texture2D(wallDust,vStreet.zw*vec2(.248,.327)).rgb;
      vec3 runoff=texture2D(wallDust,vStreet.zw*vec2(.48,.062)).rgb;
      float stain=clamp(.71*(fineDust.r-.276)+.84*(runoff.g-.242),-.238,.212);
      float reveal=min(rim.x,rim.y);
      float surround=smoothstep(-.075,-.002,reveal);
      // Recesses shade the wall, not the transmitted room or the moving sky.
      float weathering=clamp(.983+stain-.361*surround,.418,1.18);
      diffuseColor.rgb*=mix(weathering,.879+.131*stain,paneMask);
      roughnessFactor=clamp(roughnessFactor-.173*stain,.12,.978);
    `)
  }
}
export function cityLight(scene,m,quality){
  const tex=sampleTex(frontages,'Harbour · aperture and opposing streets',false,1)
  tex.flipY=false
  const sky={value:tex},dust={value:m.cement.map},sun={value:new T.Vector2(1,0)}
  const linked=new Set()
  let count=0
  scene.traverse(o=>{
    if(!o.isMesh||o.isInstancedMesh)return
    const k=o.name||o.material.name
    if(!Object.prototype.hasOwnProperty.call(layout,k))return
    const [start,total,control]=layout[k],g=o.geometry
    const p=g.attributes.position
    // Refuse to bind a chart to unrelated geometry after editing the city.
    let check=0
    for(let i=0;i<p.count;i++)check+=p.getX(i)+p.getZ(i)
    if(total*4!==p.count||Math.abs(check-control)>.073)
      throw Error('Rebake the modified street elevation: '+k)
    const data=new Float32Array(total*16)
    const sign=k==='Waterfront show windows'?-1:1
    for(let j=0;j<total;j++){
      const a=j*4
      const w=Math.hypot(p.getX(a+1)-p.getX(a),p.getZ(a+1)-p.getZ(a))
      const h=p.getY(a+2)-p.getY(a)
      for(let i=0;i<4;i++){
        const x=i%2, y=i>>1
        data.set([start+j+.25+x*.5,.25+y*.5,sign*(x-.5)*w,h*y-Math.min(12,h*.5)],4*(a+i))
      }
    }
    g.setAttribute('elevation',new T.BufferAttribute(data,4))
    if(!linked.has(o.material)){
      transfer(o.material,sky,dust,sun,quality)
      linked.add(o.material)
    }
    count+=total
  })
  if(count!==Object.values(layout).reduce((n,r)=>n+r[1],0))throw Error('Street atlas layout mismatch')
  return (day,rain)=>sun.value.set(day,rain)
}
