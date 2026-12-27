import * as T from 'three'
import {key} from './civil.js'
import {seed,turn,point,rad,clamp,mix} from './region.js'
import {fixed,visits} from './graphics.js'

// The insulators are modelled in Blender. Lines terminate at their actual
// coordinates. A narrow antialiased ribbon integrates to less than one pixel
// in the distance, so that wires survive motion without becoming heavy bars.
export function utility(ctx){
  const u={...ctx.climate.u,heightPx:{value:720}}
  const mat=new T.ShaderMaterial({uniforms:u,transparent:true,depthWrite:false,side:T.DoubleSide,
  vertexShader:`
    attribute vec3 along;
    attribute float diameter;
    varying vec3 edge;
    uniform float heightPx;
    void main(){
      vec4 p=viewMatrix*vec4(position,1.);
      vec4 next=viewMatrix*vec4(position+along,1.);
      vec2 d=p.xy*next.z-next.xy*p.z;
      float px=heightPx*projectionMatrix[1][1]*abs(diameter)/max(.12,-p.z)*.26;
      float r=max(.76,px+.39);
      vec2 v=vec2(-d.y,d.x)/(length(d)+.0001);
      p.xy+=v*sign(diameter)*r*(-p.z)/(heightPx*projectionMatrix[1][1]*.5);
      edge=vec3(sign(diameter),min(1.,px/.69),-p.z);
      gl_Position=projectionMatrix*p;
    }`,
  fragmentShader:`
    varying vec3 edge;
    uniform float day;
    uniform vec3 air;
    void main(){
      float d=smoothstep(39.,245.,edge.z);
      float a=(1.-smoothstep(.38,1.,abs(edge.x)))*edge.y*(1.-d);
      vec3 c=mix(vec3(.009,.011,.012),air,.15*d);
      gl_FragColor=vec4(c,a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`})
  function build(group,rows,lod){
    if(lod===2||!rows.length)return
    const P=[],A=[],W=[],I=[]
    for(const [p,t,w,sag]of rows){
      const n=lod?4:7
      const x=t.x-p.x,z=t.z-p.z,y=t.y-p.y
      for(let i=0;i<=n;i++){
        const f=i/n,h=y*f-4*sag*f*(1-f),k=W.length
        for(const sign of [-1,1]){
          P.push(p.x+x*f,p.y+h,p.z+z*f)
          A.push(x,y-4*sag*(1-2*f),z)
          W.push(w*sign)
        }
        if(i>0)I.push(k-2,k-1,k,k-1,k+1,k)
      }
    }
    const g=new T.BufferGeometry()
    for(const [name,v,n]of [['position',P,3],['along',A,3],['diameter',W,1]])
      g.setAttribute(name,new T.Float32BufferAttribute(v,n))
    g.setIndex(I);g.computeBoundingSphere()
    const obj=fixed(new T.Mesh(g,mat),'配電線')
    obj.renderOrder=5
    group.add(obj)
  }
  return {build,resize:()=>u.heightPx.value=ctx.renderer.domElement.height}
}
