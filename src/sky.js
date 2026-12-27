import * as T from 'three'
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js'
import { skyBlend } from './daylight.js'
import daylightPlate from '../assets/sky_chroma_2k.jpg'
import panorama from '../assets/qwantani_sunset_puresky_2k.hdr'
import { noise, random } from './route.js'
export const sunDir = new T.Vector3(-0.444, 0.108, -0.889).normalize()
const skyCode = `
uniform sampler2D panorama,dayPlate;
uniform vec3 sun;
uniform vec3 moon;
uniform sampler2D weatherMap;
uniform float clock, daylight, solar, noon, overcast, twilight;
float field(vec2 coord){
 return texture2D(weatherMap,coord).b;
}
// Longitude wraps at the back meridian. Explicit wrapped derivatives keep
// the sampler off the last (average-colour) mip at that one-pixel seam.
vec2 sphericalSlope(vec2 d){
  return vec2(d.x-floor(d.x+.5),d.y);
}
vec3 clouds(vec3 ray){
 float a=atan(ray.z,ray.x)-atan(sun.z,sun.x);
 float slide=.108-asin(clamp(sun.y,-1.,1.));
 vec2 st=vec2(.59961+a*.15915494,.5+clamp(asin(clamp(ray.y,0.,1.))+slide,.003,1.55)*.31831);
 vec3 sky=texture2D(panorama,st).rgb;
 float y=max(.0,ray.y);
 float d=distance(ray,sun);
 float warm=exp(-d*2.7);
 sky=min(sky,vec3(24.,17.,10.))*mix(vec3(.17,.25,.38),vec3(.422,.295,.201),(1.-smoothstep(.025,.44,ray.y)));
 sky*=vec3(.91,.95,1.)*mix(1.,.64,warm);
 sky+=vec3(.42,.18,.061)*exp(-d*5.3)+vec3(2.,1.06,.35)*exp(-d*33.);
 sky+=vec3(32.,22.,13.)*(1.-smoothstep(.0051,.0073,d));
 // The photograph supplies the golden-hour band. A higher sun needs
 // a colder zenith, horizon haze, and its own moving disc.
 float weather=.5;
 if(noon>.001 || overcast>.001){
   vec2 deck=ray.xz/(.055+y)*.047+vec2(clock*.00064,clock*.00019);
   weather=field(deck)*.77+field(deck*3.32-vec2(.02,.00047*clock))*.23;
 }
 float horizon=exp(-y*4.3);
 // Latitude is fitted through the measured (disc-free) corona. Preserve
 // the true horizon as the sun rotates. Apply wind only to the cloud deck.
 vec3 cirrus=vec3(0.);
 if(noon>.001 || overcast>.001 || twilight>.001){
   float altitude=asin(clamp(y,.0,1.))*.63661977;
   float key=clamp(asin(clamp(sun.y,0.,1.))*.63661977,.271,.784);
   float t=mix(altitude*.532116/key, .532116+(altitude-key)*.467884/(1.-key),step(key,altitude));
   float shift=(.5-weather)*.0036*smoothstep(.016,.134,y);
   vec2 layer=vec2(.595165+a*.15915494+shift,clamp(t+shift*.73,.002,.999));
   cirrus=(exp2(5.*textureGrad(dayPlate,layer,sphericalSlope(dFdx(layer)),sphericalSlope(dFdy(layer))).rgb)-1.)*.125;
 }
 if(noon>.001){
   vec3 blue=mix(vec3(.045,.181,.51),vec3(.72,1.17,1.56),horizon);
   float gaps=smoothstep(.04,.32,cirrus.b-cirrus.r);
   vec3 skyLight=cirrus*mix(vec3(2.38,2.26,2.21),vec3(1.73,2.12,2.29),gaps);
   blue=mix(blue,skyLight,.82*smoothstep(.001,.124,y)+.11);
   blue+=vec3(1.35,1.23,.91)*(.32*exp(-d*4.)+exp(-d*19.)*1.28);
   blue+=vec3(9.,8.,6.)*(1.-smoothstep(.011,.013,d));
   sky=mix(sky,blue,noon);
 }
 vec3 night=mix(vec3(.0014,.006,.017),vec3(.023,.052,.097),horizon);
 if(daylight<.999){
   float align=distance(ray,moon);
   vec2 starUV=vec2(.5+atan(ray.z,ray.x)*.15915494,.5+asin(clamp(y,0.,1.))*.31831);
   float stars=textureGrad(weatherMap,starUV*vec2(13.,6.5),sphericalSlope(dFdx(starUV))*vec2(4.596194,2.298097),sphericalSlope(dFdy(starUV))*vec2(4.596194,2.298097)).a;
   float twinkle=.7+.3*sin(1.68*clock+starUV.x*835.);
   night+=vec3(.5,.66,.8)*stars*stars*twinkle*(1.-horizon)*.9*(1.-daylight);
   night+=vec3(.09,.16,.25)*exp(-align*8.)+vec3(.46,.55,.75)*exp(-align*48.);
   float lunar=1.-smoothstep(.013,.0145,align);
   float detail=field(ray.xy*4.+ray.zy*6.);
   night+=lunar*vec3(.78,.9,1.)*(.18+detail*1.4);
   float red=exp(-distance(ray.xz,normalize(sun.xz))*2.15);
   vec3 lastLight=mix(vec3(.13,.097,.23),vec3(1.,.26,.066),red)*twilight;
   night+=lastLight*exp(-y*7.8)*(.84+.58*smoothstep(.198,.85,cirrus.g));
 }
 sky=mix(night,sky,daylight);
 if(overcast>.001){
   float glow=exp(-distance(ray,solar>.5?sun:moon)*2.9);
   vec3 steel=mix(vec3(.24,.31,.395),vec3(.52,.65,.73),horizon);
   float bank=smoothstep(.076,.864,dot(cirrus,vec3(.415,.43,.155)));
   steel*=.485+.54*smoothstep(.17,.86,weather)+.534*bank;
   steel+=glow*vec3(.32,.36,.4)*smoothstep(.44,.83,weather);
   steel=mix(steel*vec3(.043,.079,.137),steel,daylight);
   sky=mix(sky,steel,overcast); sky=mix(sky,mix(vec3(.018,.031,.052),vec3(.39,.46,.51),daylight),overcast*.88*exp(-y*13.));
 }
 return sky;
}
`
function skyMat(uniforms, sea = false) {
  return new T.ShaderMaterial({
    uniforms,
    side: sea ? T.FrontSide : T.BackSide,
    depthWrite: sea,
    vertexShader: `varying vec3 world;
   void main(){vec4 p=modelMatrix*vec4(position,1.);world=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;${sea ? '' : 'gl_Position.z=gl_Position.w;'}}`,
    fragmentShader: `
   varying vec3 world;

   uniform sampler2D ripples, tidalBand;
   ${skyCode}
   void main(){
    vec3 v=world-cameraPosition;
    vec3 d=normalize(v);
    vec3 col;
    ${
      sea
        ? `
    vec2 p=world.xz;
    float dist=length(v);
    vec2 wave=texture2D(ripples,p*.011+vec2(.002,.009)*clock).rg-.5;
    wave+=.69*(texture2D(ripples,p.yx*vec2(.073,.025)+vec2(-.008,.02)*clock).rg-.5);
    wave+=.46*(texture2D(ripples,p*vec2(.08,.23)+vec2(.01,.037)*clock).rg-.5);
    vec3 n=normalize(vec3(wave.x*.52,1.,wave.y*.58));
    vec3 r=reflect(d,n);
    float facing=1.-max(0.,dot(-d,n));
    vec3 source=mix(moon,sun,solar);
    float h=distance(r,source);
    vec3 ref=clouds(normalize(vec3(r.x,abs(r.y)+.035,r.z)));
    float sparkle=exp(-h*h*815.)*11.+exp(-h*h*89.)*.41;
    col=mix((vec3(.008,.049,.056)+wave.x*.027)*mix(.18,1.,daylight),min(ref,mix(vec3(1.5,.85,.5),vec3(.73,1.12,1.63),max(overcast,noon))),.052+.36*pow(facing,4.));
    vec3 tint=mix(vec3(.031,.064,.13),mix(vec3(1.,.62,.31),vec3(.84,.91,.96),noon),solar);
    tint*=1.-.95*overcast;
    vec2 wind=mat2(.87,.493,-.493,.87)*p;
    float swells=texture2D(ripples,wind*vec2(.0021,.0063)+.00036*clock,-1.18).b;
    float windShadow=texture2D(ripples,vec2(.00091,.0019)*p+vec2(.00068,-.00037)*clock,-.88).b;
    swells=mix(swells,windShadow,.31);
    col*=.82+.28*windShadow;
    col*=.56+.71*swells+.17*wave.y;
    col+=tint*sparkle*(.68+.65*swells);
    float horizon=1.-smoothstep(.0,.075,-d.y);
    col=mix(col,mix(vec3(.022,.04,.068),vec3(.24,.32,.35),daylight),horizon*.51*overcast);
    float path=exp(-180.*pow(length(normalize(source.xz)-normalize(d.xz)),2.));
    float glint=texture2D(ripples,p*vec2(.018,.057)+clock*.009,-1.85).g;
    col+=tint*vec3(1.8,2.14,2.31)*path*(1.-noon)*smoothstep(.49,.7,glint)*(1.-smoothstep(260.,1200.,dist));
    vec2 zone=(p+vec2(443.,1856.))/3072.;
    if(dist<931. && min(zone.x,zone.y)>.0 && max(zone.x,zone.y)<1.){
      float wash=texture2D(tidalBand,zone).r;
      if(wash>.035){
        float curl=field(p*.025+clock*.0035);
        float foam=field(p*.102-vec2(.007,.015)*clock);
        float breaker=sin(wash*34.+4.6*curl-clock*1.59)*.136+.035;
        float spread=smoothstep(.12,.88,wash+.13*curl);
        float lace=smoothstep(.48,.9,foam*.68+curl*.39+breaker)*spread;
        float light=.054+daylight*(1.-.31*overcast);
        col=mix(col,vec3(.037,.213,.217)*light,.61*spread);
        col+=lace*vec3(.74,.93,.98)*light*(1.-smoothstep(455.,931.,dist));
      }
    }
    // Churning water breaks up around the shoal and the lighthouse.
    vec2 shoal=(p+vec2(253.,473.))/vec2(76.,117.);
    float lee=length(shoal);
    if(lee<1.38){
      float a=atan(shoal.y,shoal.x);
      float shore=lee/(1.+.13*sin(a*5.-253.)+.097*cos(a*7.-473.)+.041*cos(a*13.-253.));
      float curl=field(p*.016+clock*.002);
      float foam=field(p*.06-vec2(.007,.015)*clock);
      float breaker=sin((shore+.12*curl)*86.-clock*1.75)*.17+.1;
      float shallows=(1.-smoothstep(.64,.99,shore+.08*curl));
      float lace=smoothstep(.52,.89,foam*.64+curl*.38+breaker)*shallows;
      col=mix(col,vec3(.032,.23,.231)*(.08+.92*daylight),.55*shallows);
      col+=lace*vec3(.85,.95,.98)*(.058+daylight);
    }
    if(dist>480.)col=mix(col,clouds(normalize(vec3(d.x,.018,d.z)))*.71,smoothstep(480.,4250.,dist)*.91);
    `
        : `
    col=clouds(normalize(vec3(d.x,max(.003,d.y),d.z)));
    `
    }
    gl_FragColor=vec4(col,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`,
  })
}
function waveTexture() {
  const W = 256,
    b = new Uint8Array(W * W * 4),
    rnd = random(77),
    arr = Float32Array.from({ length: W * W }, rnd)
  const get = (i, j) => arr[(i & 255) + (j & 255) * 256]
  for (let j = 0; j < W; j++)
    for (let i = 0; i < W; i++) {
      let x = 0,
        y = 0
      for (let k = 1; k < 12; k++) {
        x += (get(i + k, j) - get(i - k, j)) / k
        y += (get(i, j + k) - get(i, j - k)) / k
      }
      let o = 4 * (i + j * W)
      b[o] = T.MathUtils.clamp(127 + x * 92, 0, 255)
      b[o + 1] = T.MathUtils.clamp(127 + y * 92, 0, 255)
      b[o + 3] = 255
    }
  // Two spare channels hold seamless fractal noise and a sparse star atlas.
  // Wrap at each octave for continuous coverage as the sky scrolls.
  for (let j = 0; j < W; j++)
    for (let i = 0; i < W; i++) {
      let h = 0,
        amplitude = 0.47
      for (let k = 8; k <= 128; k *= 2) {
        let x = (i * k) / W,
          y = (j * k) / W,
          xi = Math.floor(x),
          yi = Math.floor(y)
        let a = x - xi,
          c = y - yi
        a = a * a * (3 - 2 * a)
        c = c * c * (3 - 2 * c)
        const edge = (u, v) => get(((u % k) * W) / k, ((v % k) * W) / k) - 0.5
        h +=
          amplitude *
          ((1 - c) * ((1 - a) * edge(xi, yi) + a * edge(xi + 1, yi)) +
            c * ((1 - a) * edge(xi, yi + 1) + a * edge(xi + 1, yi + 1)))
        amplitude *= 0.61
      }
      let o = 4 * (j * W + i)
      b[o + 2] = T.MathUtils.clamp(128 + h * 292, 0, 255)
      b[o + 3] = rnd() > 0.9975 ? 36 + 202 * rnd() ** 2 : 0
    }
  const tex = new T.DataTexture(b, W, W)
  tex.anisotropy = 4
  tex.generateMipmaps = true
  tex.minFilter = T.LinearMipmapLinearFilter
  tex.magFilter = T.LinearFilter
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.needsUpdate = true
  return tex
}
export async function createSky(scene, renderer, quality) {
  const plate=await new T.TextureLoader().loadAsync(daylightPlate)
  plate.wrapS=T.RepeatWrapping
  plate.colorSpace=T.NoColorSpace
  plate.name='Kloofendal latitudes (log radiance)'
  const src = new RGBELoader().parse(panorama.buffer)
  const hdr = new T.DataTexture(src.data, src.width, src.height, T.RGBAFormat, T.HalfFloatType)
  hdr.flipY = true
  hdr.minFilter = hdr.magFilter = T.LinearFilter
  hdr.colorSpace = T.LinearSRGBColorSpace
  hdr.wrapS = T.RepeatWrapping
  hdr.needsUpdate = true
  const uniforms = {
    clock: { value: 0 },
    sun: { value: sunDir },
    moon: { value: new T.Vector3(-0.45, 0.3, -0.89).normalize() },
    daylight: { value: 1 },
    solar: { value: 1 },
    noon: { value: 0 },
    overcast: { value: 0 },
    twilight: { value: 0 },
    panorama: { value: hdr },
    dayPlate:{value:plate},
    ripples: { value: waveTexture() },
    tidalBand:{value:null},
  }
  uniforms.weatherMap = uniforms.ripples
  const sky = new T.Mesh(new T.SphereGeometry(4000, 24, 16), skyMat(uniforms))
  sky.frustumCulled = false
  sky.renderOrder = 1000
  scene.add(sky)
  const sea = new T.Mesh(new T.PlaneGeometry(13500, 13500).rotateX(-Math.PI / 2), skyMat(uniforms, true))
  sea.renderOrder = 50
  scene.add(sea)
  // A small HDR capture preserves the sky's orientation and the warm horizon on the clear coat.
  const envScene = new T.Scene(),
    envSky = sky.clone()
  envSky.position.set(0, 0, 0)
  envScene.add(envSky)
  const deck = new T.Mesh(
    new T.PlaneGeometry(600, 600).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ color: 0x58555a }),
  )
  deck.position.y = -1.6
  envScene.add(deck)
  const ridges = new T.BufferGeometry(),
    v = []
  for (let j = 0; j < 440; j++) {
    let point = (j, top) => {
      let a = (j * Math.PI) / 220,
        x = Math.sin(a),
        z = Math.cos(a)
      let y =
        0.05 +
        0.087 * noise(x * 7, z * 7) +
        0.1 * noise(x * 24, z * 24) +
        0.33 * Math.max(0, x) +
        0.16 * Math.max(0, z)
      if (x < -0.2 && z < 0) y *= 0.13
      return [x * 44, top ? y * 44 : -2, z * 44]
    }
    v.push(
      ...point(j, 0),
      ...point(j, 1),
      ...point(j + 1, 0),
      ...point(j + 1, 0),
      ...point(j, 1),
      ...point(j + 1, 1),
    )
  }
  ridges.setAttribute('position', new T.Float32BufferAttribute(v, 3))
  envScene.add(new T.Mesh(ridges, new T.MeshBasicMaterial({ color: 0x403931, side: T.DoubleSide })))
  const tmp = new T.WebGLCubeRenderTarget(quality >= 2 ? 512 : 256, { type: T.HalfFloatType })
  const capture = new T.CubeCamera(0.2, 6000, tmp)
  envScene.add(capture)
  capture.update(renderer, envScene)
  const pmrem = new T.PMREMGenerator(renderer)
  const env = pmrem.fromCubemap(tmp.texture)
  scene.environment = env.texture
  scene.environmentIntensity = 0.38
  const baseSun=uniforms.sun.value
  const mid=baseSun.clone()
  mid.y=0
  mid.normalize().multiplyScalar(.672)
  mid.y=.741
  uniforms.sun.value=mid.normalize()
  uniforms.noon.value=1
  capture.update(renderer,envScene)
  const blue=pmrem.fromCubemap(tmp.texture)
  uniforms.overcast.value = 1
  capture.update(renderer, envScene)
  const storm = pmrem.fromCubemap(tmp.texture)
  uniforms.sun.value=baseSun
  uniforms.noon.value=0
  uniforms.overcast.value = 0
  const lighting=skyBlend(renderer,env,blue,storm)
  tmp.dispose()
  pmrem.dispose()
  deck.geometry.dispose()
  deck.material.dispose()
  scene.fog = new T.FogExp2(0xe9bea2, 0.00123)
  const hemi = new T.HemisphereLight(0xc6deff, 0xd9ae94, 1.48)
  const sun = new T.DirectionalLight(0xffd093, 3.35)
  sun.castShadow = true
  const size = [1024, 1280, 2048, 4096][quality],
    span = [35, 42, 62, 85][quality]
  Object.assign(sun.shadow.camera, {
    near: 2,
    far: 275,
    left: -span,
    right: span,
    bottom: -span * 0.58,
    top: span * 0.58,
  })
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.mapSize.set(size, size)
  sun.shadow.normalBias = 0.037
  sun.shadow.bias = -0.00026
  sun.shadow.radius = 1.4
  scene.add(hemi, sun, sun.target)
  const lightDir = sunDir.clone()
  lightDir.y = 0.36
  lightDir.normalize()
  return {
    sun,
    hemi,
    sky,
    sea,
    env,
    storm,
    lighting,
    uniforms,
    update(p, forward, time, tunnel, portrait) {
      let half = portrait ? 16 : span
      if (sun.shadow.camera.right !== half) {
        Object.assign(sun.shadow.camera, { left: -half, right: half, top: half * 0.58, bottom: -half * 0.58 })
        sun.shadow.camera.updateProjectionMatrix()
      }
      sun.shadow.normalBias = portrait ? 0.011 : 0.032
      sky.position.copy(p)
      uniforms.clock.value = time
      let c = sun.target.position
      c.copy(p).addScaledVector(forward, half * 0.43)
      let grid = (2 * half) / size
      c.set(Math.round(c.x / grid) * grid, Math.round(c.y / grid) * grid, Math.round(c.z / grid) * grid)
      sun.position.copy(c).addScaledVector(lightDir, 135)
      sun.intensity = 3.35 * (1 - tunnel * 0.99)
      hemi.intensity = 1.51 * (1 - 0.17 * tunnel)
      scene.environmentIntensity = 0.38 - 0.25 * tunnel
    },
  }
}
