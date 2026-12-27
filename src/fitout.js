import * as T from 'three'

// See source/model/workshop.py. Corner irradiance is separate from the
// charted surfaces. Both are radiance data and never go through sRGB.
export function readFixture(data,cursor){
  const n=data.getUint32(cursor.at,true),count=data.getUint32(cursor.at+4,true)
  cursor.at+=8
  const g=new T.BufferGeometry()
  const p=new Float32Array(n*3),normal=new Float32Array(n*3)
  const color=new Float32Array(n*3),uv=new Float32Array(n*2)
  const finish=new Float32Array(n*4),irradiance=new Float32Array(n*3)
  for(let i=0;i<n;i++,cursor.at+=24){
    const k=cursor.at
    for(let j=0;j<3;j++){
      p[3*i+j]=data.getInt16(k+2*j,true)/2048
      normal[3*i+j]=data.getInt8(k+6+j)/127
      color[3*i+j]=(data.getUint8(k+9+j)/255)**2.2
      irradiance[3*i+j]=(data.getUint8(k+20+j)/127.5)**2
    }
    uv[2*i]=data.getUint16(k+16,true)/65535
    uv[2*i+1]=data.getUint16(k+18,true)/65535
    finish[4*i]=data.getUint8(k+12)/255
    finish[4*i+1]=data.getUint8(k+13)/255
    finish[4*i+2]=data.getUint8(k+14)*8/255
    finish[4*i+3]=data.getUint8(k+15)
  }
  const attr=(key,arr,k)=>g.setAttribute(key,new T.BufferAttribute(arr,k))
  attr('position',p,3)
  attr('normal',normal,3)
  attr('color',color,3)
  attr('uv',uv,2)
  attr('paint',finish,4)
  attr('steady',irradiance,3)
  g.setIndex(new T.BufferAttribute(new Uint16Array(data.buffer,data.byteOffset+cursor.at,count),1))
  cursor.at+=2*count
  g.computeBoundingBox()
  g.computeBoundingSphere()
  return g
}
export const common=`
  varying vec4 finish;
  varying vec3 machine;
  varying vec3 illumination;
  varying vec2 chart;
`

// Static lamp radiance, in linear space. A closed shop needs less sky
// fill than a canopy. Avoid applying the light a second time as emission.
export function equipment(outdoor=false,grain=null){
  const m=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,emissive:0xffffff})
  m.name=outdoor?'Forecourt enamel':'Retail display'
  m.shadowSide=T.DoubleSide
  m.customProgramCacheKey=()=>'case/'+m.name
  m.onBeforeCompile=s=>{
    s.vertexShader=common+'attribute vec4 paint;attribute vec3 steady;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      illumination=steady;finish=paint;machine=position;
      vec3 bevel=abs(normal);
      chart=bevel.y>max(bevel.x,bevel.z)?position.xz:
        vec2(bevel.x>bevel.z?position.z:position.x,position.y);
    `)
    if(outdoor)s.uniforms.finishGrain={value:grain}
    s.fragmentShader=common+(outdoor?'uniform sampler2D finishGrain;\n':'')+s.fragmentShader
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        ${outdoor?`
        vec3 sanding=texture2D(finishGrain,chart*.608).rgb;
        vec3 weather=texture2D(finishGrain,chart*vec2(.201,.117)).rgb;
        float masonry=smoothstep(.704,.818,finish.r);
        float darkening=(1.-smoothstep(-.07,1.091,machine.y+.071*machine.x))*(.16+.54*masonry);
        float grain=clamp(sanding.g*.65+weather.b*1.81-.71,-.523,.67);
        diffuseColor.rgb*=clamp(1.+(.154+.72*masonry)*grain,.38,1.31)*(1.-darkening);
        `:''}
      `)
      .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=finish.r;'+(outdoor?'roughnessFactor=clamp(roughnessFactor+grain*.127,.082,.987);':''))
      .replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\nmetalnessFactor=finish.g;')
      .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance*=finish.b*diffuseColor.rgb;')
      .replace('#include <aomap_fragment>',`
        #include <aomap_fragment>
        reflectedLight.indirectDiffuse*=${outdoor?'.593':'.114'};
        reflectedLight.indirectSpecular*=${outdoor?'.856':'.417'};
        reflectedLight.indirectDiffuse+=diffuseColor.rgb*illumination*(.98-.55*finish.g);
      `)
  }
  return m
}
