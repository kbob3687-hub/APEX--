import * as T from 'three'
import rooms from '../assets/cycles/suites.png'
import { sampleTex } from './baked.js'
import { random } from './route.js'

// Daylight diffuse colour only. Lit windows are a separate, reprojected
// Cycles capture. The normal glass lobe sees the live sky and vehicle lights.
let atlas
const cladding=[]
function facade(office){
  const index=+office
  if(cladding[index])return cladding[index]
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=1024
  const g=canvas.getContext('2d'),rand=random(382+index)
  function rect(x,y,w,h,c){g.fillStyle=c;g.fillRect(x,y,w,h)}
  const pad=office?3:17,v=office?10:19
  for(let i=0;i<8;i++)for(let j=0;j<8;j++){
    const x=i*128,y=j*128
    const wall=g.createLinearGradient(0,y,0,y+128)
    wall.addColorStop(0,office?'#192131':'#a49c8f')
    wall.addColorStop(.14,office?'#42484b':'#d3c7af')
    wall.addColorStop(1,office?'#2c343e':'#d6cbb6')
    rect(x,y,128,128,wall)
    rect(x,y,128,1,'#20150587')
    rect(x,y,1,128,'#0c090925')
    rect(x+pad-3,y+v-4,134-2*pad,139-2*v,'#201f1f')
    rect(x+pad-3,y+128-v+1,134-2*pad,4,office?'#464b50':'#efe4d2')
    const hue=rand()
    const pane=g.createLinearGradient(x,y,x+12,y+126)
    pane.addColorStop(0,'#191f25')
    pane.addColorStop(.17,hue<.31?'#44565f':hue<.68?'#617883':'#65737c')
    pane.addColorStop(.84,hue<.52?'#263843':'#36424c')
    pane.addColorStop(1,'#13222a')
    rect(x+pad,y+v,128-pad*2,128-v*2,pane)
    const blinds=rand()>.67?Math.floor(8+rand()**1.65*64):0
    if(blinds) {
      rect(x+pad,y+v,128-2*pad,blinds,'#9b927f7c')
      for(let k=0;k<blinds;k+=4)rect(x+pad,y+v+k,128-2*pad,1,'#080c0c62')
    }
    rect(x+62,y+v,3,128-v*2,'#20272d')
    rect(x+65,y+v,1,128-v*2,'#83979b')
    rect(x+pad,y+v+17,128-2*pad,3,'#1e2429')
    if(!office){
      for(let u=0;u<7;u++){
        const w=1+rand()*3
        rect(x+7+rand()*111,y+119,w,9,'#33201012')
      }
    }
  }
  const tex=new T.CanvasTexture(canvas)
  tex.wrapT=tex.wrapS=T.RepeatWrapping
  tex.colorSpace=T.SRGBColorSpace
  tex.anisotropy=4
  return cladding[index]=tex
}

export function apartments(office){
  atlas??=sampleTex(rooms,'Suites · six occupied bays',true,2)
  const m=new T.MeshStandardMaterial({
    map:facade(office),emissive:0xfff7f2,emissiveIntensity:.018,
    roughness:.77,metalness:.035,vertexColors:true,side:T.DoubleSide
  })
  m.name=office?'Quay / curtain wall':'Quay / apartments'
  m.customProgramCacheKey=()=>office?'apexOffices1':'apexHomes1'
  m.onBeforeCompile=s=>{
    s.uniforms.apartments={value:atlas}
    s.fragmentShader='uniform sampler2D apartments;\n'+s.fragmentShader
      .replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        vec2 bayUV=vMapUv*8.;
        vec2 suite=floor(bayUV);
        vec2 uvRoom=fract(bayUV);
        vec2 margin=${office?'vec2(.02344,.07813)':'vec2(.1328,.14844)'};
        vec2 rim=min(uvRoom,1.-uvRoom)-margin;
        vec2 dp=min(fwidth(bayUV),vec2(.38));
        float paneMask=smoothstep(-.002,dp.x*.55+.004,rim.x)*smoothstep(-.002,dp.y*.55+.004,rim.y);
        float frame=min(abs(uvRoom.x-.5),abs(uvRoom.y-1.+margin.y+.144));
        paneMask*=smoothstep(.007,.015+.28*dp.x,frame);
        // A cell's layout, lighting and curtain position are time-independent.
        vec3 p3=fract(vec3(suite.xyx)*vec3(.1031,.103,.0973));
        p3+=dot(p3,p3.yxz+33.33);
        vec3 r=fract((p3.xxy+p3.yxx)*p3.zyx);
        roughnessFactor=mix(roughnessFactor,.179+r.x*.126,paneMask);
      `)
      .replace('#include <metalnessmap_fragment>',`
        #include <metalnessmap_fragment>
        metalnessFactor=mix(metalnessFactor,.327+.143*r.z,paneMask);
      `)
      .replace('#include <emissivemap_fragment>',`
        // Intersect the viewing ray with a lit bay. Stable derivatives across
        // cell boundaries keep the atlas seams out of mip selection.
        vec2 uvCell=(uvRoom-margin)/(1.-margin*2.);
        vec3 up=viewMatrix[1].xyz;
        vec3 right=cross(up,normal);
        vec3 v=normalize(vViewPosition);
        vec2 d=-vec2(dot(right,v),dot(up,v));
        float f=max(.013,dot(v,normal));
        vec2 edges=mix(uvCell,1.-uvCell,step(vec2(0.),d))/max(abs(d),vec2(.001));
        float t=max(.0,min(min(edges.x,edges.y),.663/f));
        vec2 p=.5+(uvCell+d*t-.5)*(.5/(.5+t*f));
        if(r.y>.5)p.x=1.-p.x;
        float slot=${office?'r.z<.45?2.:r.z<.75?4.:floor(r.y*6.)':'floor(r.z*6.)'};
        vec2 cell=vec2(mod(slot,3.),1.-floor(slot/3.));
        vec2 q=(clamp(p,.017,.983)+cell)/vec2(3.,2.);
        vec3 capture=textureGrad(apartments,q,dFdx(bayUV)*.31,dFdy(bayUV)*.426).rgb;
        float curtains=.93-.38*pow(r.y,4.);
        float curtain=1.-.68*smoothstep(curtains-.032,curtains+.021,uvCell.y);
        vec3 tint=mix(vec3(1.24,.915,.641),vec3(.686,.83,1.086),r.z);
        float inside=mix(.048,1.,smoothstep(.46,.519,r.x))*(.27+1.12*r.y*r.y);
        vec3 roomGlow=capture*tint*(.27+.73*f)*curtain;
        // Keep the scene's solar reflection on unlit panes in daytime.
        diffuseColor.rgb+=.163*roomGlow*paneMask;
        totalEmissiveRadiance*=roomGlow*inside*paneMask;
      `)
  }
  return m
}
