import * as T from 'three'

// Bridge fittings share one surface shader per crossing. Each beam stores
// across/along section coordinates. Only fixed lamps are expressed in these
// coordinates, so the sun, environment and player lights can move normally.
export function fittings(Parts,root,r,m,red=false) {
  const members=new Parts(), points=[],flood=[],bright=new Parts(), details=new Parts()
  const origin=new T.Vector3(),up=new T.Vector3(0,1,0)
  const zinc=0x7a8184,iron=0x35383d,enamel=red?0xa74631:0xb6b4ac,crimson=0xb33420
  const P=r.flat
  function beam(a,b,w,h,color,slot=0){
    const len=a.distanceTo(b)
    members.bar(a,b,w,h,color)
    for(let face=0;face<6;face++)for(let i=0;i<4;i++) {
      const u=+(i===1||i===2)
      const v=face<4?+(i>=2):+(face===5)
      flood.push(u,v,slot,len)
    }
  }
  // Keep small lamp optics separate from the concrete. No per-light shadow
  // map or point lights. On the wet road the real lit structures reflect.
  function optic(p,amber=false,scale=1){
    points.push({p,amber,scale})
  }
  function tower(a,b,w,h) {
    beam(a,b,w,h,red?0xb95135:0xececeb,1)
    const A=t=>origin.copy(a).lerp(b,t).clone()
    for(const t of [.024,.342,.706,.957]){
      details.bar(A(t),A(t+.004),w+.072,h+.076,red?0x733325:zinc)
    }
    for(const side of [-1,1]){
      // Service floodlights mounted below the cable saddles.
      const v=b.clone().sub(a).normalize()
      const n=v.clone().cross(up).normalize().multiplyScalar(side*(w*.5+.12))
      const p=A(.985).add(n)
      beam(p,p.clone().addScaledVector(v,.22),.52,.399,iron)
      bright.bar(p.clone().addScaledVector(v,-.032),p,.432,.308,0xffdcc0)
    }
  }
  function aircraft(p) {
    optic(p,false,1.95)
    bright.bar(p,p.clone().addScaledVector(up,.236),.301,.30,0xe02c14)
  }
  function cable(p,q,clr){
    beam(p,q,.108,.108,clr,2)
    const d=p.clone().sub(q).normalize()
    const Q=h=>q.clone().addScaledVector(d,h)
    const y=Math.max(.185,d.y)
    const a=.69/y
    // Socket, protective collar and base saddle at the actual stay angle.
    beam(Q(.039),Q(a),.378,.373,iron)
    details.bar(Q(a),Q(a+.64),.272,.272,enamel)
    details.bar(Q(a+.64),Q(a+.82),.31,.31,crimson)
    details.bar(Q(a+.82),Q(a+1.36),.177,.177,zinc)
    const t=p.clone().addScaledVector(d,-.63)
    details.bar(t,t.clone().addScaledVector(d,-.625),.284,.283,zinc)
  }
  function crossbar(p,q,w,h,clr) {
    beam(p,q,w,h,clr,3)
    const a=p.clone().addScaledVector(up,h*.5+.16),b=q.clone().addScaledVector(up,h*.5+.16)
    details.bar(a,b,.148,.16,iron)
    for(const k of [.1,.9]){
      const pt=a.clone().lerp(b,k)
      details.bar(pt,pt.clone().addScaledVector(up,.188),.43,.35,iron)
    }
  }
  function install(){
    const mat=new T.MeshStandardMaterial({
      map:m.cement.map,side:T.DoubleSide,vertexColors:true,metalness:red?.31:.062,roughness:red?.504:.751})
    const dark=m.spanNight??={value:0}
    mat.customProgramCacheKey=()=>red?'rust-bridge':'white-bridge'
    mat.onBeforeCompile=s=>{
      s.uniforms.pylonLights=dark
      s.vertexShader='attribute vec4 span; varying vec4 section;\n'+s.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        section=span;
      `)
      s.fragmentShader='varying vec4 section;uniform float pylonLights;\n'+s.fragmentShader
        .replace('#include <map_fragment>',`
          vec2 station=section.xy;
          float fixtures=section.z;
          float lengthM=section.w;
          float u=station.x,v=station.y;
          float y=v*lengthM;
          float edge=min(u,1.-u);
          vec2 tile=vMapUv*vec2(.286,1.);
          tile.y+=section.z*.17;
          vec3 wall=texture2D(map,tile).rgb;
          float waterline=1.-smoothstep(0.,.078,edge);
          vec2 fade2=vec2(.5)-abs(fract(tile*vec2(3.,2.32))-.5);
          float joint=1.-smoothstep(.0015,.007+min(.23,fwidth(y)*.38),fade2.y);
          float stain=mix(.68,1.08,clamp(wall.r*1.61+.108,0.,1.));
          if(fixtures==1.){
            float grove=1.-smoothstep(.053,.071,abs(u-.5));
            diffuseColor.rgb*=stain*(1.-.333*joint-.4*grove-.17*waterline);
          } else diffuseColor.rgb*=mix(.94,stain,.41);
        `)
        .replace('#include <emissivemap_fragment>',`
          #include <emissivemap_fragment>
          float pylonFlux=0.;
          if(fixtures==1.){
            float low=pow(1.-v,5.)*smoothstep(.008,.104,v);
            float high=pow(v,4.)*(1.-smoothstep(.921,1.,v));
            float lamp=max(low*.88,high);
            float spread=.36+.325*(1.-lamp);
            float x=(u-.5)/spread;
            pylonFlux=(.061+lamp*.84)*exp(-1.4*x*x)*(.72+.68*wall.r);
          }else if(fixtures==2.){
            pylonFlux=(.013+.149*pow(1.-v,5.)+.067*pow(v,5.))*(.77+.39*u);
          }else if(fixtures==3.){
            pylonFlux=.042+.374*pow(abs(v*2.-1.),3.);
          }
          vec3 tint=${red?'vec3(1.16,.232,.077)':'mix(vec3(.41,.671,1.),vec3(1.,.793,.477),smoothstep(.29,.91,v))'};
          totalEmissiveRadiance+=pylonLights*tint*pylonFlux;
        `)
    }
    const station=members.mesh(root,mat,true)
    station.geometry.setAttribute('span',new T.Float32BufferAttribute(flood,4))
    station.name='Bridge lit stays'
    station.layers.enable(2)
    if(!red){
      const [s,t]=r.bridge
      for(let station=s+4;station<t-2;station+=12){
        for(const side of [-1,1]){
          const V=(l,x,y)=>P(station+l,side*x,y)
          details.bar(V(-.822,6.073,.641),V(.822,6.073,.641),.158,.163,iron)
          bright.bar(V(-.734,5.98,.642),V(.734,5.98,.642),.062,.06,0xffd496)
          if(station-s<14||Math.abs(station-(s+t)*.5)<10||station>t-15)
            optic(V(0,5.94,.612),true,.59)
        }
      }
      for(let j=0;j<=4;j++){
        const u=s+(t-s)*j*.25
        for(const sign of [-1,1]){
          details.bar(P(u+sign*.109,-5.86,.013),P(u+sign*.109,5.86,.013),.085,.022,zinc)
          details.bar(P(u+sign*.035,-5.86,.014),P(u+sign*.035,5.86,.014),.065,.021,0x302e31)
        }
      }
    }
    const small=details.mesh(root,m.iron,false)
    if(small){small.name='Bridge sockets and joints';small.userData.detailRadius=196}
    const lamp=new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true})
    const lights=bright.mesh(root,lamp,false,false)
    lights.name='Bridge lamps'
    lights.layers.enable(2)
    const glow=new T.ShaderMaterial({
      transparent:true,blending:T.AdditiveBlending,depthWrite:false,
      uniforms:{night:dark,scale:{value:1400}},
      vertexShader:`attribute vec2 optic;varying vec2 k;uniform float scale;
      void main(){
        vec4 v=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*v;
        k=vec2(optic.x,(1.-smoothstep(380.,970.,-v.z))*smoothstep(.82,4.,-v.z));
        gl_PointSize=clamp(scale*optic.y/max(.1,-v.z),2.,78.);
      }`,
      fragmentShader:`varying vec2 k;uniform float night;
      void main(){
        float r=distance(gl_PointCoord,vec2(.5))*2.;
        vec3 tint=mix(vec3(1.,.076,.021),vec3(1.,.69,.34),k.x);
        float halo=.23*pow(max(0.,1.-r),3.)+.68*exp(-22.*r);
        gl_FragColor=vec4(tint,k.y*halo*night);
      }`
    })
    const g=new T.BufferGeometry().setFromPoints(points.map(v=>v.p))
    g.setAttribute('optic',new T.Float32BufferAttribute(points.flatMap(v=>[+v.amber,v.scale]),2))
    const lenses=new T.Points(g,glow)
    lenses.name='Bridge obstruction lights'
    root.add(lenses)
    ;(m.spanLamps??=[]).push({lamp,lenses,glow})
  }
  return {install,beam,cable,crossbar,tower,aircraft,optic}
}
export function lightBridges(m,day) {
  const night=(1-day)**1.48
  m.spanNight.value=night
  for(const {lamp,lenses,glow} of m.spanLamps){
    lamp.color.setScalar(.72+night*7.4)
    lenses.visible=night>.01
    glow.uniforms.scale.value=1.713*Math.min(1512,innerHeight*devicePixelRatio)
  }
}
