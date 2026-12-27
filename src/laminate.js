import * as T from 'three'
import {sampleTex} from './baked.js'
import {sunDir} from './sky.js'
import source from '../assets/cycles/laminate.png'

// One sheet shared with the wipers and beads. A ray reflected internally
// intersects a short orthographic height field of the actual Blender dash.
// No extra cabin render or projected photograph is needed at run time.
export function glazing(rig,surface,quality){
  if(!quality)return ()=>{}
  const geometry=new T.PlaneGeometry(1,1,28,11)
  const {position,uv}=geometry.attributes
  for(let i=0;i<position.count;i++){
    const u=uv.getX(i),v=uv.getY(i)
    const x=(u-.5)*(1.749-.226*v)+.359
    const p=surface(x,.032+.972*v,-.0019)
    position.setXYZ(i,p.x,p.y,p.z)
  }
  const pad=sampleTex(source,'Cycles · dashboard reflection',false,1)
  const state=new T.Vector3()
  const m=new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{pad:{value:pad},sun:{value:sunDir},state:{value:state}},
    vertexShader:`
      varying vec3 P,ray,worldRay;
      varying vec2 sheet;
      void main(){
        P=position;
        sheet=uv;
        vec4 view=modelViewMatrix*vec4(position,1.);
        ray=view.xyz*mat3(modelViewMatrix);
        worldRay=view.xyz*mat3(viewMatrix);
        gl_Position=projectionMatrix*view;
      }`,
    fragmentShader:`
      uniform vec3 sun,state;
      uniform sampler2D pad;
      varying vec3 P,ray,worldRay;
      varying vec2 sheet;
      vec2 locate(vec2 pos){
        return (pos-vec2(.345,-.819))/vec2(1.872,-.78)+.5;
      }
      void main(){
        vec3 V=normalize(ray);
        vec3 N=normalize(vec3(-.17818*(P.x-.25),-.727,.623));
        float c=abs(dot(V,N));
        vec3 reflected=reflect(V,N);
        vec2 stepXZ=reflected.xz/min(-.23,reflected.y);
        // One predictor followed by height correction. Suppress the lookup
        // just beyond the stitched edge so the side windows stay transparent.
        vec2 p=P.xz+stepXZ*(-.198-P.y);
        float h=texture2D(pad,locate(p),.84).g*.24-.32;
        vec2 q=locate(P.xz+stepXZ*(h-P.y));
        vec3 samplePad=texture2D(pad,q,1.27).rgb;
        float reach=smoothstep(.015,.079,min(min(q.x,q.y),1.-max(q.x,q.y)));
        float f=.031+.91*pow(max(0.,1.-c),5.);
        float day=state.x, wet=state.y, tunnel=state.z;
        float dome=(1.-.936*tunnel)*(.028+.972*day);
        vec3 D=normalize(worldRay);
        float forward=max(0.,dot(D,sun));
        float direct=(1.-wet)*(1.-tunnel)*smoothstep(-.016,.112,sun.y);
        float backlight=direct*pow(forward,14.);
        float film=texture2D(pad,vec2((P.x+.532)/1.778,clamp(.023+1.15*sheet.y,0.,.998))).a;
        float dust=backlight*(1.-smoothstep(.757,.854,sheet.y))*(.013+.112*film+.558*smoothstep(.247,.512,film));
        vec3 warm=mix(vec3(1.,.697,.404),vec3(1.,.94,.84),smoothstep(.03,.52,sun.y));
        vec3 diffuse=vec3(.428,.53,.656)*(.24+day*.415)+warm*direct*(.68+forward*.55);
        vec3 result=vec3(.029,.061,.069)*dome;
        result+=diffuse*samplePad.r*reach*(.17+dome)*.93;
        result+=vec3(.52,.075,.016)*reach*smoothstep(.22,.52,samplePad.b)*dome;
        float reflection=clamp(f*.94,.034,.126)*(.41+.59*dome);
        float top=smoothstep(.717,.929,sheet.y);
        float border=smoothstep(.0,.059,min(sheet.x,1.-sheet.x));
        float weight=reflection+dust+.247*top;
        vec3 tint=(result*reflection+vec3(.003,.061,.062)*top*.247+warm*dust*1.28)/weight;
        gl_FragColor=vec4(tint,min(.46,weight)*border);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  const pane=new T.Mesh(geometry,m)
  pane.name='Laminated windscreen'
  pane.renderOrder=59
  pane.frustumCulled=false
  rig.add(pane)
  return (sys,tr)=>{
    pane.visible=sys.glazing!==false
    state.set(sys.day,sys.rain,tr)
  }
}
