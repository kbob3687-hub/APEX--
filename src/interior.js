import * as T from 'three'
import roomCapture from '../assets/cycles/shops.png'

// Each window reads one perspective capture of a full Blender set. Intersect
// a ray with the room and reproject its hit into the 90° capture. The
// furniture stays behind the glazing as the eye moves past the facade.
// Only interior radiance is baked. Lighting on the outside pane stays live.
export function showcases(){
  const atlas=new T.TextureLoader().load(roomCapture)
  atlas.colorSpace=T.SRGBColorSpace
  atlas.anisotropy=4
  const practicals={value:.66}
  const pane=new T.MeshStandardMaterial({
    color:0x20343b,roughness:.127,metalness:.63,side:T.DoubleSide})
  pane.name='Shop windows'
  pane.onBeforeCompile=s=>{
    Object.assign(s.uniforms,{showcaseCapture:{value:atlas},practicals})
    s.vertexShader='varying vec2 address;\n'+s.vertexShader.replace('#include <uv_vertex>',`
      #include <uv_vertex>
      address=uv;
    `)
    s.fragmentShader=`
      uniform sampler2D showcaseCapture;
      uniform float practicals;
      varying vec2 address;
    `+s.fragmentShader.replace('#include <emissivemap_fragment>',`
      #include <emissivemap_fragment>
      float id=floor(address.y*.5);
      vec2 coord=vec2(fract(address.x),address.y-2.*id);
      float bay=mod(floor(address.x),4.);
      float seed=fract(floor(address.x)*.73841+id*.31807);
      if(bay==1.)id=id==5.?0.:5.;
      if(bay==2.&&id!=3.)id=3.;
      if(bay==3.&&id!=0.)id=mod(id+3.,6.);
      vec3 up=viewMatrix[1].xyz;
      vec3 right=normalize(cross(up,normal));
      vec3 toEye=normalize(vViewPosition);
      float facing=max(.002,dot(normal,toEye));
      // Avoid one-pixel NaNs from perpendicular rays.
      vec2 d=-vec2(dot(toEye,right),dot(toEye,up));
      vec2 edges=mix(coord,1.-coord,step(vec2(0.),d))/max(abs(d),vec2(.0001));
      float t=min(min(edges.x,edges.y),(.343+.216*seed)/facing);
      vec2 p=.5+(coord+d*t-.5)*(.5/(.5+t*facing));
      if(seed>.56)p.x=1.-p.x;
      vec2 atlasCell=vec2(mod(id,3.),1.-floor(id/3.));
      vec2 address2=(clamp(p,.009,.991)+atlasCell)/vec2(3.,2.);
      vec3 baked=texture2D(showcaseCapture,address2).rgb;
      vec2 dim=min(coord,1.-coord);
      float inner=min(dim.x,dim.y);
      float bar=min(inner,abs(coord.y-.782));
      float trim=smoothstep(.005,.012,bar);
      float clear=smoothstep(.006,.019,min(abs(coord.x-.5),bar));
      // Narrow ledges and anodised mullions catch grazing sun and headlamps.
      diffuseColor.rgb*=.66+.34*trim;
      float interiorShade=(.71+.42*seed)*(.64+.36*smoothstep(.0,.21,coord.y));
      vec3 lampTone=mix(vec3(.71,.862,1.),vec3(1.,.812,.656),seed);
      totalEmissiveRadiance+=baked*lampTone*interiorShade*practicals*(.012+.988*clear)*(.08+.92*pow(facing,1.16));
    `)
  }
  return {pane,light(day){practicals.value=.413+.286*(1-day)}}
}
// Half-pixel padding keeps adjacent window IDs apart even on a rear-view mip.
export function glazing(b,F,w,id){
  const first=b.p.length/3
  const bays=Math.max(2,Math.round(w/3.65))
  for(let j=0;j<4;j++){
    const x=(j%2-.5)*w
    b.add(F(x,-.022,j<2?.068:3.834),j%2?bays:0,id*2+(j<2?.0001:.9999))
  }
  b.strip(first,2)
}
