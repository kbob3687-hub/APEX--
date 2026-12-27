import * as T from 'three'
import {clamp, smooth, mix, nearestIn, lotDistance, point, sq} from './region.js'
import {fixed,visits,profile,sampler,surface} from './graphics.js'
import basin from '../assets/terrain/basin.webp'
import flanks from '../assets/terrain/ridges.png'
import cap from '../assets/terrain/summit.png'
import grass from '../../assets/sparse_grass_diff_1k.jpg'
import stone from '../../assets/rock_face_03_diff_1k.jpg'
import dirt from '../../assets/gravel_road_diff_1k.jpg'

// OSM multipolygons with inner rings. The little island in the view from
// Oishi is a real hole in the lake, at its actual distance from the viewer.
function lakeField(lake){
  const pp=lake.rings[0],x=pp.map(a=>a.x),z=pp.map(a=>a.z),pitch=4
  const x0=Math.min(...x)-156,z0=Math.min(...z)-156
  const w=Math.ceil((Math.max(...x)-x0+156)/pitch),h=Math.ceil((Math.max(...z)-z0+156)/pitch)
  const c=document.createElement('canvas');c.width=w;c.height=h
  const g=c.getContext('2d',{willReadFrequently:true})
  g.beginPath()
  for(const ring of lake.rings){
    for(let j=0;j<ring.length;j++){
      const x=(ring[j].x-x0)/pitch,z=(ring[j].z-z0)/pitch
      if(!j)g.moveTo(x,z);else g.lineTo(x,z)
    }
    g.closePath()
  }
  g.fill('evenodd')
  const pixels=g.getImageData(0,0,w,h).data,f=new Float32Array(w*h)
  for(let i=0;i<w*h;i++){
    const t=pixels[i*4+3]/255
    f[i]=t<.002||t>.998?120:Math.abs(.5-t)
  }
  const sign=i=>pixels[4*i+3]>127
  for(let j=1;j<h;j++)for(let i=j*w+1;i<(j+1)*w-1;i++){
    f[i]=Math.min(f[i],sign(i)!==sign(i-w)||sign(i)!==sign(i-1)?.5:120,f[i-1]+1,f[i-w]+1,f[i-w-1]+1.414,f[i-w+1]+1.414)
  }
  for(let j=h-2;j>=0;j--)for(let i=(j+1)*w-2;i>j*w;i--){
    f[i]=Math.min(f[i],sign(i)!==sign(i+w)||sign(i)!==sign(i+1)?.5:120,f[i+1]+1,f[i+w]+1,f[i+w-1]+1.414,f[i+w+1]+1.414)
  }
  for(let i=0;i<f.length;i++)f[i]*=sign(i)?-pitch:pitch
  lake.sdf=(x,z)=>{
    const a=(x-x0)/pitch-.5,b=(z-z0)/pitch-.5
    if(a<1||a>w-2||b<1||b>h-2)return 8000
    const u=a|0,v=b|0,i=u+v*w
    return mix(mix(f[i],f[i+1],a-u),mix(f[i+w],f[i+w+1],a-u),b-v)
  }
  lake.bounds={x0:x0+156,x1:x0+w*pitch-156,z0:z0+156,z1:z0+h*pitch-156}
}
function shore(y,l,d) {
  if(d<0)return l-.37+Math.max(-8,d*.48)
  // Restore the shallow beach removed by the 30m radar footprint.
  const h=Math.max(y,l+.27)
  return mix(l+.085+d*.114,h,smooth(3,42,d))
}
export class Terrain {
  constructor(map,relief){
    this.map=map;this.relief=relief
    for(const l of map.water)lakeField(l)
  }
  water(x,z){return this.map.water[x<2200?0:1]}
  level(x,z){
    const h=this.relief.height(x,z)
    const lake=this.water(x,z),d=lake.sdf(x,z)
    return d<42?shore(h,lake.level,d):h
  }
  // Cut and fill at the actual geometric offset, including the outer shoulder.
  // Stamp the lot first, then the road cut. Neither bridges nor solid tunnel
  // roofs are converted to surface-level highways.
  land(x,z,precision=2.5,near=true){
    const lake=this.water(x,z),d=lake.sdf(x,z),raw=this.relief.height(x,z)
    let y=d<42?shore(raw,lake.level,d):raw
    if(!near)return y
    let best=1e8,top=0
    for(const lot of this.map.padGrid.at(x,z)){
      const a=lotDistance(lot,x,z)
      if(a<best){best=a;top=lot.level}
    }
    const entries=this.map.grid.at(x,z)
    let q
    if(entries.length)q=nearestIn(entries,x,z)
    if(q){
      const r=q.road,dist=Math.sqrt(q.d2)
      let w=dist-r.half
      if(w<best){
        let amount=1,bridge=false,arch=false
        for(const [k,s0,s1]of r.structures){
          const f=Math.min(q.s-s0,s1-q.s)
          if(k==='b'&&f>0){bridge=true;amount=1-smooth(0,14,f)}
          if(k==='t'&&f>0){
            arch=true
            const roof=q.y+7.14+Math.min(11,Math.max(0,f)*.22)
            const shell=mix(q.y-1,Math.max(roof,y),smooth(1,13,f))
            y=mix(y,shell,smooth(24,4,w))
            amount=0
          }
        }
        if(amount>.001){best=w;top=mix(y,q.y,amount)}
        if(bridge&&amount<.2&&d<0)y=Math.min(y,lake.level-.8)
      }
    }
    if(best<39){
      const width=Math.min(7,precision*.82)+1.45
      const deep=.10+precision*.025+Math.min(.72,Math.abs(y-top)*.035)
      const edge=Math.max(0,best-width),slope=clamp((y-top)/(10+Math.abs(y-top)*.28),-.76,.87)
      const side=top-deep+edge*slope
      y=mix(side,y,smooth(width+1,Math.min(38,width+16+Math.abs(y-top)*.48),best))
    }
    return this.court?this.court(x,z,y):y
  }
  survey(x,z){
    const items=this.map.grid.at(x,z)
    return items.length?nearestIn(items,x,z):null
  }
  free(x,z,r=1){
    const q=this.survey(x,z)
    if(q&&q.d2<(q.road.half+r)**2)return false
    for(const p of this.map.padGrid.at(x,z))if(lotDistance(p,x,z)<r)return false
    return this.water(x,z).sdf(x,z)>1
  }
}
const clipVertex=`
uniform vec2 carXZ;
uniform vec2 fade;
varying vec3 atEarth,soilN;
varying vec2 earthUV;
void main(){
  vec3 p=position;
  float d=length(p.xz-carXZ);
  float drop=(1.-smoothstep(fade.x,fade.y,d))*174.;
  p.y-=drop;
  p.y-=min(92.,dot(p.xz-cameraPosition.xz,p.xz-cameraPosition.xz)*.000000065);
  atEarth=p;soilN=normal;
  earthUV=p.xz/49176.+.5;
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`
const clipFragment=`
uniform vec3 sunXYZ,lightTint,air;
uniform float irradiance,cloud,day,dusk,mirrorLevel,night,season;
uniform sampler2D coverImg,snowMap,flank,scatter;
varying vec3 atEarth,soilN;
varying vec2 earthUV;
void main(){
  vec3 w=atEarth,dir=w-cameraPosition;
  float d=length(dir);
  if(w.y<mirrorLevel-2.75)discard;
  // Derive slant and ridge contrast from the 24 m lattice even where a
  // foreground tile gives way to terrain with a coarser triangle pitch.
  vec3 base=texture2D(coverImg,earthUV,-.76).rgb;
  vec4 data=texture2D(flank,earthUV,-.69);
  float trees=smoothstep(.511,.939,data.w);
  float roofs=1.-smoothstep(.071,.497,data.w);
  vec2 slopeXZ=clamp((data.xy-.4941)/.403,-1.3,1.3);
  vec3 n=normalize(vec3(-slopeXZ.x,1.,-slopeXZ.y));
  vec2 nearUV=w.xz*.00163+vec2(.033,.127)*w.y*.0039;
  float breakup=texture2D(scatter,nearUV,-1.7).b-.5;
  vec3 grain=texture2D(scatter,w.xz*.00039+nearUV*.11,-1.24).rgb-.5;
  float varied=breakup*.47+grain.b*.54;
  float twigs=smoothstep(.024,.21,trees);
  vec3 greenwood=vec3(.021,.035,.023);
  // Trees on distant mountain faces have many self-shadowed gaps. A bark
  // brown understorey is blended with the foliage, including the tree line.
  base=mix(base,mix(greenwood,base,.364),trees*.975);
  vec2 crags=(w.xz+vec2(.55,.87)*w.y)*.0051;
  vec3 contrast=texture2D(scatter,crags,-1.48).rgb-.5;
  float canopy=clamp(trees*1.19,0.,1.);
  base*=mix(vec3(.63,.67,.712),vec3(1.),smoothstep(1570.,2640.,w.y));
  base*=max(.326,1.+canopy*(.91*contrast.b+.73*grain.x-.17));
  n=normalize(n+vec3(contrast.r,0.,contrast.g)*canopy*.47);
  base*=mix(vec3(.50,.535,.592),vec3(.77,.80,.84),smoothstep(1480.,2650.,w.y));
  base*=clamp(.529+data.b*.68+varied*(.52+.44*trees),.27,1.37);
  n=normalize(n+vec3(grain.x,0.,grain.y)*(.061+.28*trees));
  vec2 ridgeBlock=mat2(.0521,.0217,-.0217,.0521)*w.xz;
  vec2 block=floor(ridgeBlock);
  float roofTone=fract(193.19*fract(dot(fract(block.xyx*.1031),fract(block.yxy*.1331))));
  vec2 a=abs(fract(ridgeBlock)-.5);
  float house=(1.-smoothstep(.13,.30,max(a.x,a.y)))*smoothstep(.125,.87,roofTone);
  float street=roofs*(1.-smoothstep(4700.,12000.,d));
  base=mix(base,vec3(.081,.078,.08)*(.49+roofTone*1.68),street*house*.49);
  base=mix(base,vec3(.024,.046,.040),roofs*(1.-house)*.738);
  vec2 uv=(w.xz-vec2(-6400.,9600.))/10240.+.5;
  float m=max(abs(uv.x-.5),abs(uv.y-.5));
  float peak=1.-smoothstep(.436,.498,m);
  float snow=0.;
  if(peak>.001){
    vec3 relief=texture2D(snowMap,uv).rgb;
    vec2 slopes=(relief.rg-.5)/.49;
    vec3 crest=normalize(vec3(-slopes.x,1.,-slopes.y));
    n=normalize(mix(n,crest,peak*.997));
    float h=smoothstep(2560.,3660.,w.y);
    snow=clamp(relief.b*(1.+h*.39)+.17*h,0.,1.)*peak;
    snow=mix(snow,smoothstep(.0,.87,snow),.66);
    base=mix(base,vec3(.072,.063,.077)*(.915+varied*.56),smoothstep(2140.,2790.,w.y)*.66);
  }
  float nl=dot(n,sunXYZ);
  float slope=1.-n.y;
  float soft=max(0.,nl)*irradiance*.31831;
  vec3 amb=mix(vec3(.056,.085,.147),vec3(.319,.485,.75),day);
  amb*=mix(.49,1.,n.y)*(.172+data.b*1.017);
  vec3 roll=base*(amb+lightTint*soft*1.03);
  vec3 ice=vec3(.887,.92,1.)*(amb*.55+lightTint*soft*1.42);
  roll=mix(roll,ice,snow);
  float bright=pow(max(0.,dot(dir/d,sunXYZ)),6.);
  float high=smoothstep(1090.,3600.,w.y);
  float haze=1.-exp(-d*(.000033+.000127*cloud)*mix(1.26,.61,high));
  vec3 lightAir=mix(air*mix(.412,.78,cloud),vec3(.163,.292,.559)*(.08+.88*day),high*.69);
  roll+=vec3(1.,.56,.245)*street*house*(.28+2.24*smoothstep(.81,.92,roofTone))*night;
  lightAir+=bright*lightTint*(.12+.14*dusk)*day;
  vec3 col=mix(roll,lightAir,haze);
  gl_FragColor=vec4(col,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`
const layout=new Map()
function lattice(n){
  if(layout.has(n))return layout.get(n)
  const i=(n>254?new Uint32Array(n*n*6):new Uint16Array(n*n*6))
  for(let row=0,k=0;row<n;row++)for(let col=0;col<n;col++){
    const u=row*(n+1)+col,v=u+1,w=u+n+1,y=w+1
    i[k++]=u;i[k++]=w;i[k++]=v;i[k++]=v;i[k++]=w;i[k++]=y
  }
  layout.set(n,i)
  return i
}
function gridTile(terrain,x,z,size,n,high,shoreMask){
  const step=size/n,m=(n+1)**2,vertices=new Float32Array(m*3)
  const normals=high?null:new Float32Array(m*3)
  const soil=high?new Float32Array(m*2):null
  const roadNear=high&&shoreMask
  for(let j=0,t=0;j<=n;j++)for(let i=0;i<=n;i++,t++){
    const X=x+i*step,Z=z+j*step
    const y=high?terrain.land(X,Z,Math.min(step,5),true):terrain.level(X,Z)
    vertices[3*t]=X;vertices[3*t+1]=y;vertices[3*t+2]=Z
    if(high){
      const q=terrain.survey(X,Z),beach=terrain.water(X,Z).sdf(X,Z)
      soil[t*2]=q?Math.sqrt(q.d2)-q.road.half:60
      soil[t*2+1]=Math.min(70,beach)
    }else{
      const d=step*.44
      const u=terrain.relief.height(X-d,Z)-terrain.relief.height(X+d,Z)
      const v=terrain.relief.height(X,Z-d)-terrain.relief.height(X,Z+d)
      const r=1/Math.sqrt(u*u+v*v+4*d*d)
      normals[t*3]=u*r;normals[t*3+1]=2*d*r;normals[t*3+2]=v*r
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.BufferAttribute(vertices,3))
  g.setIndex(new T.BufferAttribute(lattice(n),1))
  if(high){
    g.setAttribute('uv',new T.BufferAttribute(soil,2))
    g.computeVertexNormals()
  }else g.setAttribute('normal',new T.BufferAttribute(normals,3))
  g.computeBoundingSphere()
  return g
}
export function landscape(ctx){
  const {scene,terrain,q,climate,config}=ctx
  const cover=sampler(basin,true),snow=sampler(cap),flank=sampler(flanks)
  flank.anisotropy=4
  cover.anisotropy=snow.anisotropy=q>=2?8:4
  const fade=config.distance
  const horizonMat=new T.ShaderMaterial({
    uniforms:{...climate.u,fade:{value:new T.Vector2(fade*.61,fade*.87)},coverImg:{value:cover},snowMap:{value:snow},flank:{value:flank},scatter:climate.sky.uniforms.ripples},
    vertexShader:clipVertex,fragmentShader:clipFragment,
    side:T.FrontSide
  })
  const horizon=new T.Group()
  horizon.name='富士北麓 • 49.152 km'
  scene.add(horizon)
  // Regular metric sectors. Each shares the outside edge positions of the
  // coarser lattice. Skirts fill oblique silhouettes at LOD boundaries.
  const size=3072
  const steps=[12,16,24,32]
  function sectorN(i,j){
    const x=(i+.5)*size,z=(j+.5)*size
    const crest=Math.max(Math.abs(x+6400),Math.abs(z-9600))
    const onLake=(Math.abs(x+4260)<5450&&Math.abs(z+6920)<2820)||(Math.abs(x-6790)<5100&&Math.abs(z-3340)<3230)
    if(i===-2&&j===-3)return [96,128,192,256][q]
    if(i===2&&j===1)return [48,64,96,128][q]
    return crest<3700?[48,64,96,128][q]:crest<6200||onLake?[24,32,48,64][q]:steps[q]
  }
  for(let j=-8;j<8;j++)for(let i=-8;i<8;i++){
    const n=sectorN(i,j)
    const geom=gridTile(terrain,i*size,j*size,size,n,false)
    const a=geom.attributes.position,h=a.array
    // Stitch only the finer edge. The matching vertices at coarse positions
    // use the same sampled height, so the join is exact even in silhouette.
    const edge=(other,off,inc)=>{
      if(other>=n)return
      const jump=n/other
      for(let t=1;t<n;t++)if(t%jump){
        const k=t-t%jump
        h[(off+t*inc)*3+1]=mix(h[(off+k*inc)*3+1],h[(off+(k+jump)*inc)*3+1],(t-k)/jump)
      }
    }
    edge(sectorN(i-1,j),0,n+1);edge(sectorN(i+1,j),n,n+1)
    edge(sectorN(i,j-1),0,1);edge(sectorN(i,j+1),n*(n+1),1)
    const o=visits(fixed(new T.Mesh(geom,horizonMat),'Fuji • '+i+' '+j),true,true)
    o.renderOrder=14
    // Include lower vertices after camera-relative fade.
    geom.boundingSphere.radius+=180
    horizon.add(o)
  }
  const loose=surface(dirt),herb=surface(grass),rock=surface(stone)
  const material=new T.MeshLambertMaterial({color:0xffffff})
  material.onBeforeCompile=sh=>{
    Object.assign(sh.uniforms,climate.u,{coverImg:{value:cover},herb:{value:herb},rock:{value:rock},loose:{value:loose},detailRange:{value:fade}})
    sh.vertexShader=`varying vec3 soilPos,soilSlope;
      varying vec2 soilMask;
      uniform vec2 carXZ;uniform float detailRange;
      `+sh.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        soilPos=position;soilSlope=normal;soilMask=uv;
        transformed.y-=smoothstep(detailRange*.78,detailRange*.986,length(position.xz-carXZ))*109.;
      `)
    sh.fragmentShader=`varying vec3 soilPos,soilSlope;varying vec2 soilMask;
      uniform sampler2D herb,rock,loose,coverImg;uniform float day,cloud;
      `+sh.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        float slope=smoothstep(.08,.45,1.-soilSlope.y);
        float rim=1.-smoothstep(.45,4.3,soilMask.x);
        float beach=1.-smoothstep(.22,6.6,soilMask.y);
        vec2 soilXZ=soilPos.xz;
        vec3 region=texture2D(coverImg,soilXZ/49176.+.5).rgb;
        vec3 plants=texture2D(herb,soilXZ*.152).rgb;
        vec3 grit=texture2D(loose,soilXZ*.189).rgb;
        vec3 cliff=texture2D(rock,vec2(soilXZ.x+soilXZ.y*.57+soilPos.y*.24,soilPos.y+.21*soilXZ.y-soilXZ.x*.17)*.065).rgb;
        float soil=max(rim,beach);
        float fibres=dot(plants,vec3(.286,.626,.088));
        float fieldLum=dot(region,vec3(.17,.69,.14));
        vec3 grassy=mix(vec3(.343,.394,.211),vec3(.624,.557,.316),clamp(fieldLum*4.74,0.,1.));
        vec3 meadow=mix(plants*vec3(.49,.782,.36),grassy*fibres,.763);
        vec3 earthy=mix(meadow,grit*.416,clamp(soil*.98,0.,1.));
        earthy=mix(earthy,cliff*vec3(.51,.51,.49),slope);
        earthy*=.834+1.04*region;
        float distMix=smoothstep(72.,507.,length(cameraPosition.xz-soilXZ));
        diffuseColor.rgb=mix(earthy,region*.55,distMix*.89)*(.94-cloud*.23);
      `)
  }
  return {horizon,material,tile(x,z,res){
    return gridTile(terrain,x,z,192,res,true,true)
  }}
}
