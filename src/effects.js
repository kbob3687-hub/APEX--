import { contactMask } from './baked.js'
import bay from '../assets/cycles/gallery.json'
import * as T from 'three'
import { random, clamp, cos, sin, mix } from './route.js'
// Millimetre-scale water rims. RG perturb the local reflection, B is
// the bright edge, A is coverage. Mip levels suppress distant sparkle.
function dropletAtlas() {
  const n = 256,
    data = new Uint8Array(n * n * 4),
    rng = random(7661)
  for (let i = 0; i < 740; i++) {
    const x = rng() * n,
      y = rng() * n,
      r = 0.8 + 2.4 * rng() ** 3,
      aspect = 0.83 + 0.38 * rng()
    for (let j = Math.floor(y) - 4; j <= y + 4; j++)
      for (let k = Math.floor(x) - 4; k <= x + 4; k++) {
        const u = (k - x) / r,
          v = ((j - y) / r) * aspect,
          d = u * u + v * v
        if (d >= 1) continue
        const p = ((k & 255) + n * (j & 255)) * 4
        data[p] = 127 + u * 126
        data[p + 1] = 127 + v * 126
        data[p + 2] = 255 * clamp((u * 0.55 - v * 0.92) * 1.35)
        data[p + 3] = 255 * clamp((1 - d) * 3.55)
      }
  }
  const tex = new T.DataTexture(data, n, n)
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.generateMipmaps = true
  tex.minFilter = T.LinearMipmapLinearFilter
  tex.magFilter = T.LinearFilter
  tex.needsUpdate = true
  return tex
}

// The clear coat sees a local cubemap in addition to the filtered HDR sky.
// Refresh by face so a frame never pays for six extra world renders.
export function reflections(renderer, scene, car, quality) {
  const studio={value:0}, axes={value:new T.Matrix3()}
  const basePoint={value:new T.Vector4()}
  const roadFrame={value:new T.Vector4()}
  const crown={value:new T.Vector2()}
  const target = new T.WebGLCubeRenderTarget([96, 160, 256, 512][quality], { type: T.HalfFloatType })
  const probe = new T.CubeCamera(0.3, 4700, target)
  probe.coordinateSystem = renderer.coordinateSystem
  probe.updateCoordinateSystem()
  const film = { value: 0 },
    beads = { value: dropletAtlas() },
    rim = { value: new T.Color() }
  // Prefer a fresher canopy reflection while driving beneath the trees.
  // A 160px cube face cannot resolve small grass blades or distant spalls.
  // Keep the tree line, nearby cliff silhouettes, barriers and road in the probe.
  const hide = [],
    saved = []
  if (quality < 2)
    scene.traverse((o) => {
      if (
        o.name === 'Verge' || o.name === 'Bracken' || o.name === 'Tyre mist' ||
        o.name === 'Highland' ||
        o.name.startsWith('Coastal scan 0') ||
        (o.isInstancedMesh && o.name.startsWith('Coastal scan ') && o.name.endsWith('L0'))
      )
        hide.push(o)
    })
  const routeFaces = [2, 0, 1, 2, 4, 5, 3]
  const previous=new T.Vector3(1e6,0,0)
  const status=car.capture={faces:0,weight:0,water:0,revision:0}
  let blend = { value: 0 },
    captured = 0,
    frame = 0,
    staticFrames = 0,
    lastHour = 18,
    lastRain = 0,
    lastView = -1,
    lastS = 0
  for (let name of ['Paint', 'Glass']) {
    let mat = car.materials[name],
      glass = name === 'Glass'
    mat.envMap = scene.environment
    mat.onBeforeCompile = (s) => {
      s.uniforms.softBoxes=studio
      s.uniforms.toWorkshop=axes
      s.uniforms.basePoint=basePoint
      s.uniforms.roadFrame=roadFrame
      s.uniforms.crown=crown
      s.uniforms.localCapture = { value: target.texture }
      s.uniforms.localBlend = blend
      s.uniforms.rainFilm = film
      s.uniforms.rainBeads = beads
      s.uniforms.rainTint = rim
      s.vertexShader =
        'attribute float _visibility; varying float shellAO; varying vec3 shellPoint; varying vec3 shellEye;\n' +
        s.vertexShader.replace(
          '#include <begin_vertex>',
          `
        #include <begin_vertex>
        shellAO=_visibility;
        shellPoint=position;
        shellEye=(cameraPosition-modelMatrix[3].xyz)*mat3(modelMatrix);
      `,
        )
      s.fragmentShader =
        `
        uniform float softBoxes;
        uniform mat3 toWorkshop;
        uniform vec4 basePoint, roadFrame;
        uniform vec2 crown;
        uniform samplerCube localCapture;
        uniform sampler2D rainBeads;
        uniform float localBlend,rainFilm;
        uniform vec3 rainTint;
        varying float shellAO;
        varying vec3 shellPoint; varying vec3 shellEye;
      ` + s.fragmentShader
      s.fragmentShader = s.fragmentShader
        .replace(
          '#include <roughnessmap_fragment>',
          `
        #include <roughnessmap_fragment>
        vec2 shellUV=shellPoint.xz*1.53+vec2(.71,-1.08)*shellPoint.y;
        vec4 drops=rainFilm>.001?texture2D(rainBeads,shellUV):vec4(.5,.5,0.,0.);
        float moisture=rainFilm*drops.a;
        roughnessFactor=mix(roughnessFactor,.136,moisture*.51);
        ${
          glass
            ? ''
            : `
          // Trace primer shading along the rocker and arch return. The
          // clear film above it stays colourless even on the orange finish.
          float falloff=smoothstep(.13,.84,shellPoint.y);
          float grit=1.-smoothstep(.14,.56,shellPoint.y);
          diffuseColor.rgb*=mix(vec3(.68,.51,.43),vec3(.98,1.,1.),falloff);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.093,.069,.053),grit*.096);
          roughnessFactor+=.034*grit;
          // Body-space flake clusters, averaged in distant views.
          vec3 cell=shellPoint*220.;
          vec3 seed=fract(floor(cell)*vec3(.1031,.11369,.13787));
          seed+=dot(seed,seed.yzx+19.19);
          float grain=fract((seed.x+seed.y)*seed.z)-.5;
          float coverage=1.-smoothstep(.56,2.2,length(fwidth(cell)));
          roughnessFactor+=.057*grain*coverage;
          diffuseColor.rgb*=1.+.087*grain*coverage;
        `
        }
      `,
        )
        .replace(
          '#include <aomap_fragment>',
          `
        #include <aomap_fragment>
        vec3 unitView=normalize(vViewPosition);
        vec3 worldN=inverseTransformDirection(normal,viewMatrix);
        vec3 reflected=inverseTransformDirection(reflect(-unitView,normal),viewMatrix);
        reflected.xz+=(drops.rg-.5)*moisture*.34;
        // Keep the HDR direct sun separate from the reduced local probe.
        // Bound specular outliers to prevent a second pinhole sun.
        vec3 env=vec3(0.);
        if(localBlend>.001){
          env=textureCube(localCapture,reflected).rgb;
          ${
            quality === 3
              ? `
          vec3 dx=dFdx(reflected)*.31,dy=dFdy(reflected)*.31;
          env=(env*.28+.18*(textureCube(localCapture,reflected+dx).rgb+
                            textureCube(localCapture,reflected-dx).rgb+
                            textureCube(localCapture,reflected+dy).rgb+
                            textureCube(localCapture,reflected-dy).rgb));
          `
              : ''
          }
          env=env/(1.+env*.047);
        }
        // Ray/area-light intersection in the live road frame. The car can
        // translate, bank, drift or face backwards; the lights stay in the bay.
        float lampFill=0.;
        if(crown.y>.001){
          vec3 q=cameraPosition-vViewPosition*mat3(viewMatrix)-basePoint.xyz;
          vec2 axis=roadFrame.xy;
          vec2 right=vec2(-axis.y,axis.x);
          vec2 here=vec2(dot(q.xz,right),dot(q.xz,axis));
          vec2 slope=roadFrame.zw;
          float h=q.y-dot(here,slope);
          float station=basePoint.w+here.y;
          vec2 delta=vec2(dot(reflected.xz,right),dot(reflected.xz,axis));
          float lift=reflected.y-dot(delta,slope);
          float t=(7.16-h)/max(.105,lift);
          vec2 hit=here+t*delta;
          hit.x-=.5*crown.x*hit.y*hit.y;
          float ss=basePoint.w+hit.y;
          vec2 lampDistance=vec2(abs(abs(hit.x)-3.63),
             abs(mod(ss-1.30+${(bay.spacing*.5).toFixed(6)},${bay.spacing.toFixed(6)})-${(bay.spacing*.5).toFixed(6)}));
          float blur=clamp(.011*t,.077,.45);
          vec2 aperture=vec2(.18,1.3);
          vec2 mask=1.-smoothstep(aperture-blur,aperture+blur,lampDistance);
          float bounds=smoothstep(0.,.34,min(ss,${(bay.end-bay.start).toFixed(6)}-ss));
          float visible=crown.y*bounds*(1.-smoothstep(20.,35.,t));
          // The visible luminous face is already captured in the cubemap.
          // Replace that lobe where the high-frequency reflection resolves.
          env=mix(env,vec3(7.8,6.17,4.43),mask.x*mask.y*visible);
          // Incident diffuse is evaluated on the moving normal, independent
          // of the wall/road lightmap. No fixed light is stored on the car.
          float segment=cos((station-1.3)*${(Math.PI*2/bay.spacing).toFixed(7)});
          float drift=dot(worldN.xz,right);
          lampFill=crown.y*(.91+.09*segment)*(.252*max(0.,worldN.y)+.073*abs(drift));
        }
        if(softBoxes>.5){
          // The workshop has three columns of luminous strips on 3.4 m
          // centres. Trace the enamel normal to their rectangular faces.
          vec3 ray=toWorkshop*reflected;
          vec3 n=toWorkshop*worldN;
          float t=(5.516-shellPoint.y)/max(.08,ray.y);
          vec2 uv=shellPoint.xz+ray.xz*t;
          vec2 bulb=abs(mod(uv+vec2(2.975,1.9),vec2(5.95,3.4))-vec2(2.975,1.7));
          vec2 penumbra=vec2(clamp(.009*t,.063,.41))+min(fwidth(uv)*.42,vec2(.32));
          vec2 band=1.-smoothstep(vec2(2.103,.216)-penumbra,vec2(2.103,.216)+penumbra,bulb);
          float strength=smoothstep(.025,.48,ray.y)*(1.-smoothstep(9.,10.,abs(uv.x)))*(1.-smoothstep(10.,12.,abs(uv.y)));
          env=mix(env,vec3(5.71,5.39,4.95),band.x*band.y*strength);
          // Cool door light and a warmer reflection on the opposite wall.
          float sideT=(10.04-sign(ray.x)*shellPoint.x)/max(.04,abs(ray.x));
          vec3 sideHit=shellPoint+ray*sideT;
          float wall=(1.-smoothstep(8.,10.4,abs(sideHit.z)))*(1.-smoothstep(.075,.26,abs(sideHit.y-2.08)));
          env+=vec3(3.94,2.91,1.82)*wall;
          reflectedLight.directDiffuse+=material.diffuseColor*(vec3(.302,.349,.46)*max(0.,-n.z)+
            vec3(.251,.243,.231)*(.56+.46*n.y+.29*abs(n.x)));
        }
        float filled=mix(.45,1.,shellAO);
        float fresnel=pow(1.-saturate(dot(normal,unitView)),5.);
        reflectedLight.directDiffuse+=lampFill*material.diffuseColor*vec3(1.,.79,.575);
        reflectedLight.indirectDiffuse*=filled*filled;
        reflectedLight.indirectSpecular*=filled;
        ${
          glass
            ? `
          // Laminated glazing over a dark cabin.
          float glassF=.095+.78*fresnel;
          reflectedLight.indirectSpecular=mix(reflectedLight.indirectSpecular,
            env*glassF*vec3(.96,1.04,1.06)*filled,localBlend);
          reflectedLight.indirectDiffuse*=vec3(.82,1.,.96);
          // Far-side light through two tinted panes. The exterior is a
          // closed shell, so intersect the two headrests, beltline and
          // far glass analytically in the vehicle's own coordinates.
          vec3 rd=normalize(shellPoint-shellEye);
          float lateral=abs(rd.x);
          float farT=min((.675-sign(rd.x)*shellPoint.x)/max(.001,lateral),
                         (.618-sign(rd.z)*shellPoint.z)/max(.001,abs(rd.z)));
          vec3 through=shellPoint+farT*rd;
          float aperture=smoothstep(.861,.903,through.y)*(1.-smoothstep(1.023,1.095,through.y));
          aperture*=smoothstep(.24,.52,farT);
          for(int i=0;i<2;i++){
            vec3 seat=vec3(i==0?-.355:.355,.958,.235);
            vec3 axes=vec3(7.5,5.1,9.);
            vec3 v=rd*axes;
            vec3 delta=(shellPoint-seat)*axes;
            float along=clamp(-dot(delta,v)/dot(v,v),0.,max(.001,farT));
            aperture*=smoothstep(.94,1.09,length(delta+v*along));
          }
          vec3 opposite=inverseTransformDirection(-unitView,viewMatrix);
          vec3 uplight=localBlend>.001?min(textureCube(localCapture,opposite).rgb,vec3(2.)):vec3(0.);
          reflectedLight.indirectDiffuse+=localBlend*aperture*(1.-glassF)*vec3(.044,.058,.059)*uplight;
        `
            : `
          // Replace the infinite HDR reflection of the clear film as the
          // nearby environment becomes available. Keep direct highlights.
          float coatF=.053+.895*fresnel;
          clearcoatSpecularIndirect=mix(clearcoatSpecularIndirect,env*coatF,localBlend)*filled;
          float metallicFlip=pow(saturate(dot(normal,unitView)),2.);
          reflectedLight.indirectDiffuse*=mix(.608,1.12,metallicFlip);
          // The aluminium layer below the film has a wider reflection lobe.
          // Combine a handful of area samples from the actual moving probe
          // with the convolved far environment. Do not add another sharp sun.
          if(localBlend>.001){
            vec3 v=normalize(reflected);
            vec3 across=normalize(cross(v,abs(v.y)<.93?vec3(0.,1.,0.):vec3(1.,0.,0.)));
            vec3 other=cross(v,across);
            float spread=clamp(roughnessFactor*roughnessFactor,.029,.128);
            vec3 ua=(across*.918+other*.397)*spread;
            vec3 ub=(other*.918-across*.397)*spread;
            vec3 wide=.25*(textureCube(localCapture,v+ua).rgb+textureCube(localCapture,v-ua).rgb+
                            textureCube(localCapture,v+ub).rgb+textureCube(localCapture,v-ub).rgb);
            wide=wide/(1.+wide*.193);
            vec3 broad=mix(wide,env,.279);
            vec3 reflectance=mix(material.specularColor,vec3(.95),.72*fresnel);
            vec3 local=broad*reflectance*filled*(.89-.19*fresnel);
            float amount=.691-.34*max(crown.y,softBoxes);
            reflectedLight.indirectSpecular=mix(reflectedLight.indirectSpecular,local,localBlend*amount);
          }
        `
        }
      `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
        if(rainFilm>.001){
          float skyFacing=smoothstep(-.24,.66,worldN.y);
          float drop=rainFilm*skyFacing;
          outgoingLight*=1.-drop*drops.a*.28;
          outgoingLight+=rainTint*drop*(.006+.041*fresnel+drops.a*drops.b*.43);
        }
        #include <opaque_fragment>
      `,
        )
      contactMask(s,'filled*filled')
    }
    mat.customProgramCacheKey = () => name
  }
  for (let name of ['Alloy', 'Carbon', 'Steel', 'Piano']) {
    const m = car.materials[name]
    if (m) {
      m.envMap = scene.environment
      m.envMapIntensity = 0.86
    }
  }
  return function (view, d, dt, hour = 18, rain = 0,p,tr) {
    basePoint.value.set(p.x,p.y,p.z,p.s-bay.start)
    roadFrame.value.set(p.fx,p.fz,p.bank,p.grade)
    crown.value.set(p.curve,Math.abs(d.s)>bay.start-9?tr:0)
    studio.value=car.sys.studio?1:0
    if(studio.value){
      car.root.updateMatrix()
      axes.value.setFromMatrix4(car.root.matrix).transpose()
    }
    const targetRain = quality&&!car.sys.studio ? clamp(rain*(1-tr)) : 0
    const jumped=previous.distanceToSquared(car.root.position)>144
    previous.copy(car.root.position)
    // Shutter time and the vehicle dynamics freeze in photo mode. Probe
    // capture is render work and must still finish after moving the camera.
    const portrait=view===4
    const captureDt=portrait?Math.max(1/30,dt):dt
    if(car.sys.studio||portrait&&(jumped||Math.abs(lastRain-rain)>.035))film.value=targetRain
    else film.value=mix(film.value,targetRain,1-Math.exp(-dt*(targetRain>film.value?3.3:tr>.5?.029:.32)))
    status.water=film.value
    rim.value.setRGB(0.74, 0.84, 1).multiplyScalar(0.048 + scene.fog.color.g * 1.07)
    // Compare against the last refreshed sky so slow day cycles also update
    // the cubemap while parked. Rapid jumps invalidate stale bright faces.
    const hourDiff = Math.abs(hour - lastHour)
    const change = Math.min(hourDiff, 24 - hourDiff)
    const weatherDiff = Math.abs(rain - lastRain)
    if (jumped||change > 0.08 || weatherDiff > 0.06 || Math.abs(lastS - d.s) > 4 || view !== lastView) {
      if (jumped||change > 0.7 || weatherDiff > 0.36 || Math.abs(lastS - d.s) > 12 ||
          (portrait&&view!==lastView)) {
        blend.value = 0
        captured = 0
      }
      staticFrames = change > 0.08 || weatherDiff > 0.06 ? 12 : 0
      lastHour = hour
      lastRain = rain
      lastView = view
    }
    lastS = d.s
    const stationary = view < 0 || view === 4 || Math.abs(d.speed) < 1
    if (!stationary) staticFrames = 0
    if (view === 2 || view === 3 || view === 5) {
      blend.value=status.weight=0
      status.faces=0
      captured=0
      return
    }
    const active = quality >= 1 || stationary
    const stride = stationary ? 1 : [1, 4, 2, 1][quality]
    if (active && frame++ % stride === 0 && (!stationary || staticFrames < 18)) {
      probe.position.copy(car.root.position)
      probe.position.y += 1.08
      probe.updateMatrixWorld()
      const face = !stationary && captured >= 6 ? routeFaces[(captured - 6) % 7] : captured % 6
      const oldTarget = renderer.getRenderTarget()
      const visible = car.root.visible
      const shadows = renderer.shadowMap.needsUpdate
      try {
        renderer.shadowMap.needsUpdate = false
        car.root.visible = false
        for (const o of hide)
          if (o.visible) {
            saved.push(o)
            o.visible = false
          }
        renderer.setRenderTarget(target, face)
        renderer.render(scene, probe.children[face])
      } finally {
        for (const o of saved) o.visible = true
        saved.length = 0
        renderer.setRenderTarget(oldTarget)
        car.root.visible = visible
        renderer.shadowMap.needsUpdate = shadows
      }
      captured++
      status.revision++
      if (stationary) staticFrames++
    }
    status.faces=Math.min(captured,6)
    status.weight=blend.value = portrait&&captured>=6 ? 1 : mix(
      blend.value,
      active && captured >= 6 ? (stationary ? 1 : [0, 0.8, 0.95, 1][quality]) : 0,
      1 - Math.exp(-captureDt * 5.7),
    )
  }
}
function glowMap() {
  let c = document.createElement('canvas')
  c.width = c.height = 128
  let g = c.getContext('2d'),
    gr = g.createRadialGradient(64, 64, 1, 64, 64, 64)
  for (let [x, c] of [
    [0, 'white'],
    [0.12, '#ffffffc0'],
    [0.39, '#ffffff4a'],
    [1, '#ffffff00'],
  ])
    gr.addColorStop(x, c)
  g.fillStyle = gr
  g.fillRect(0, 0, 128, 128)
  return new T.CanvasTexture(c)
}
function billboards(parent, count, material, name) {
  const geo = new T.InstancedBufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3))
  geo.setIndex([0, 1, 2, 2, 1, 3])
  geo.instanceCount = count
  const mesh = new T.Mesh(geo, material)
  mesh.visible = false
  mesh.name = name
  mesh.frustumCulled = false
  mesh.renderOrder = 7
  parent.add(mesh)
  return mesh
}

// A complete bank of drifting tyre smoke costs one transparent draw. The
// CPU keeps world positions so smoke curls off the car's path as it turns.
function smokeBank(scene, map, count) {
  const mat = new T.ShaderMaterial({
    uniforms: { glow: { value: map }, smokeTone: { value: new T.Color(0xcfc9bb) } },
    transparent: true,
    depthWrite: false,
    vertexShader: `
      attribute vec4 centerSize;
      attribute float opacity;
      varying float alpha;
      varying vec2 coord;
      void main(){
        vec4 eye=viewMatrix*vec4(centerSize.xyz,1.);
        eye.xy+=position.xy*.5*centerSize.w;
        gl_Position=projectionMatrix*eye;
        alpha=opacity*smoothstep(.55,1.6,-eye.z);
        coord=.5+.5*position.xy;
      }`,
    fragmentShader: `
      uniform sampler2D glow;
      uniform vec3 smokeTone;
      varying float alpha;
      varying vec2 coord;
      void main(){
        gl_FragColor=vec4(smokeTone,alpha*texture2D(glow,coord).a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const mesh = billboards(scene, count, mat, 'Tyre smoke')
  const size = new T.InstancedBufferAttribute(new Float32Array(4 * count), 4).setUsage(T.DynamicDrawUsage)
  const fade = new T.InstancedBufferAttribute(new Float32Array(count), 1).setUsage(T.DynamicDrawUsage)
  mesh.geometry.setAttribute('centerSize', size)
  mesh.geometry.setAttribute('opacity', fade)
  const pool = Array.from({ length: count }, () => ({ position: new T.Vector3(), life: 0, alpha: 0 }))
  let index = 0
  return {
    clear() {
      for (const particle of pool) particle.life = 0
    },
    emit(p, life, alpha) {
      const particle = pool[index++ % count]
      particle.position.copy(p)
      particle.position.y += 0.17
      particle.life = life
      particle.alpha = alpha
    },
    update(dt) {
      if (mesh.visible)
        mat.uniforms.smokeTone.value
          .set(0xcfc9bb)
          .multiplyScalar(0.21 + clamp(scene.fog.color.g * 1.74) * 0.79)
      let i = 0
      for (const s of pool) {
        s.life -= dt
        if (s.life <= 0) continue
        s.position.y += dt * 0.65
        s.position.x += dt * 0.38
        size.setXYZW(i, s.position.x, s.position.y, s.position.z, 1.15 + (1 - s.life) * 2.3)
        fade.setX(i++, s.alpha * s.life ** 2)
      }
      mesh.visible = i > 0
      mesh.geometry.instanceCount = i
      if (i) size.needsUpdate = fade.needsUpdate = true
    },
  }
}

// The rear contact patches throw two plumes along the actual direction of
// travel. A dense fan of droplets breaks up the softer mist underneath.
function tyreSpray(car, scene) {
  const count = 1040,
    rnd = random(6383)
  const uniforms = {
    time: { value: 0 },
    travel: { value: new T.Vector2(0, 1) },
    film: { value: 0 },
    strength: { value: 0 },
    splashColor: { value: new T.Color() },
  }
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms,
    vertexShader: `
      attribute vec4 seed;
      uniform vec2 travel;
      uniform float time,film,strength;
      varying float opacity,mist;
      varying vec2 coord;
      void main(){
        float side=seed.y>.5?1.:-1.;
        float offset=fract(2.*seed.y);
        float age=fract(seed.x+time*(1.98+seed.z*1.65));
        mist=step(.81,seed.w);
        float range=age*(1.7+strength*3.4)*(.52+seed.z*.55);
        float spread=(.09+.43*offset)*range;
        float loft=(.12+.74*fract(seed.w*4.))*range*(1.-.78*age);
        vec3 p=vec3(side*(.79+spread)+.23*(offset-.5), .068+loft,1.55);
        p.xz+=travel*range;
        vec4 eye=modelViewMatrix*vec4(p,1.);
        vec2 width=mix(vec2(.005,.013),vec2(.41,.55),mist);
        eye.xy+=position.xy*width*(.47+age*1.62)*(.66+seed.z*.68);
        gl_Position=projectionMatrix*eye;
        opacity=mix(.35,.071,mist)*film*smoothstep(.65,1.95,-eye.z)*
            smoothstep(.015,.2,age)*(1.-smoothstep(.28,1.,age));
        coord=position.xy;
      }`,
    fragmentShader: `
      uniform vec3 splashColor;
      varying float opacity,mist;
      varying vec2 coord;
      void main(){
        float a=max(0.,1.-dot(coord,coord));
        gl_FragColor=vec4(splashColor,opacity*a*a*mix(1.,a,mist));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const mesh = billboards(car.root, count, mat, 'Standing water')
  mesh.geometry.setAttribute(
    'seed',
    new T.InstancedBufferAttribute(Float32Array.from({ length: 4 * count }, rnd), 4),
  )
  return function (d, t, wet, view) {
    const v = clamp((d.speed - 3.5) / 36)
    mesh.visible = view !== 2 && view !== 3 && view !== 5 && v * wet > 0.012
    if (!mesh.visible) return
    const drift = (d.course || 0) - (d.yaw || 0)
    uniforms.travel.value.set(-sin(drift), cos(drift))
    uniforms.time.value = t
    uniforms.strength.value = v
    uniforms.film.value = wet * Math.sqrt(v)
    uniforms.splashColor.value.setRGB(0.59, 0.68, 0.81).multiplyScalar(0.16 + scene.fog.color.g * 1.46)
    if (d.braking) uniforms.splashColor.value.r += 0.16
  }
}

export function drivingEffects(scene, car) {
  const map = glowMap(),
    rnd = random(9565),
    flares = []
  function light(x, y, z, color, w, h) {
    let mat = new T.SpriteMaterial({
      color,
      map,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      toneMapped: false,
    })
    let o = new T.Sprite(mat)
    o.position.set(x, y, z)
    o.scale.set(w, h, 1)
    car.root.add(o)
    return o
  }
  for (let side of [-1, 1]) {
    flares.push(light(0.684 * side, 0.804, 2.225, 0xff1405, 1.08, 0.35))
    for (let x of [0.561, 0.716]) flares.push(light(x * side, 0.352, 2.41, 0x69d8ff, 0.43, 0.48))
  }
  const smoke = smokeBank(scene, map, 132),
    spray = tyreSpray(car, scene),
    tracks = new T.InstancedMesh(
      new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      new T.MeshBasicMaterial({
        color: 0x110e0b,
        transparent: true,
        opacity: 0.51,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      }),
      384,
    )
  tracks.frustumCulled = false
  tracks.count = 0
  scene.add(tracks)
  const pose = new T.Object3D()
  let lastS = -100,
    prev = [null, null],
    mark = 0
  function wheel(side) {
    return new T.Vector3((car.spec?.track??.84) * side, .015, car.spec?.wheel??1.35).applyQuaternion(car.root.quaternion).add(car.root.position)
  }
  return function (d, dt, t, view, reset, wet = 0) {
    if (reset) {
      prev = [null, null]
      mark = tracks.count = 0
      smoke.clear()
    }
    for (let i = 0; i < flares.length; i++) {
      let tail = i % 3 === 0
      flares[i].visible = view !== 2 && view !== 3 && view !== 5 && (tail || d.boosting)
      flares[i].material.opacity = tail ? (d.braking ? 0.48 : 0.064) : 0.67 + 0.23 * cos(77 * t + i)
    }
    spray(d, t, wet, view)
    smoke.update(dt)
    tracks.material.opacity = 0.51 - 0.39 * wet
    if (d.slip < 0.29 || Math.abs(d.speed) < 4) {
      prev = [null, null]
      return
    }
    if (Math.abs(lastS - d.s) < 0.29) return
    lastS = d.s
    for (let i = 0; i < 2; i++) {
      let p = wheel(i ? 1 : -1)
      if (prev[i] && p.distanceTo(prev[i]) < 9) {
        const v = p.clone().sub(prev[i])
        pose.position.lerpVectors(p, prev[i], 0.5)
        pose.rotation.set(Math.atan2(v.y, Math.hypot(v.x, v.z)), Math.atan2(-v.x, -v.z), 0, 'YXZ')
        pose.scale.set(0.23, 1, v.length() + 0.04)
        pose.updateMatrix()
        tracks.setMatrixAt(mark++ % 384, pose.matrix)
        tracks.count = Math.min(mark, 384)
        tracks.instanceMatrix.needsUpdate = true
      }
      prev[i] = p
      const alpha = clamp((d.slip - 0.25) * 0.46) * (1 - wet)
      if (alpha > 0.003) smoke.emit(p, 0.65 + rnd() * 0.35, alpha)
    }
  }
}
