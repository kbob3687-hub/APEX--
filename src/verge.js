import * as T from 'three'
import { mix, noise, random, smooth } from './route.js'

// The secondary routes also use this material. Keep their original 3 m UV
// convention. Negative V designates sealed shoulders (tunnel or bridge).
export function verge(gravel, surface, grass, rock, quality) {
  const mat = new T.MeshLambertMaterial({
    map: gravel,
    vertexColors: true,
    side: T.DoubleSide,
  })
  mat.name = 'Roadside aggregate'
  mat.defines = { VERGE_LEVEL: quality }
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      vergeAsphalt: { value: surface },
      vergeGrass: { value: grass },
      vergeRock: { value: rock },
    })
    shader.vertexShader =
      'varying vec2 vergeXZ;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvergeXZ=position.xz;')
    shader.fragmentShader =
      `
      varying vec2 vergeXZ;
      uniform sampler2D vergeAsphalt, vergeGrass, vergeRock;
    ` +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
      // The loose stones and leaves share the strip draw and carry their
      // own vertex colours. The remaining UVs cover the underlying soil.
      if(vMapUv.x<3.){
        float strip=clamp((vMapUv.x*3.-5.765)/.755,0.,1.);
        vec3 ag=texture2D(map,vergeXZ*.49).rgb;
        vec3 chip=texture2D(vergeAsphalt,vergeXZ*.287).rgb;
        vec3 leaf=texture2D(vergeGrass,vergeXZ*.374).rgb;
        vec3 stratum=texture2D(vergeRock,vergeXZ*.087).rgb;
        float grit=dot(ag,vec3(.18,.62,.20));
        float outcrop=smoothstep(.105,.202,stratum.g);
        float broken=clamp(.91+2.72*(chip.g-.107)+4.7*(grit-.105),.45,2.);
        vec3 stone=vec3(1.03,.985,.909)*(.078+.35*grit)*broken;
        stone*=.71+.55*outcrop;
        vec3 grass=leaf*vec3(.76,1.19,4.2)+vec3(.008,.011,.007);
        float margin=strip+.53*(outcrop-.52)+(grit-.105)*3.7;
        #if VERGE_LEVEL>=2
          vec3 shard=texture2D(vergeRock,vergeXZ*.58).rgb;
          margin+=1.2*(shard.g-.146);
          stone*=clamp(.81+1.44*shard.g,.64,1.5);
        #endif
        float growth=smoothstep(.51,.87,margin+clamp((leaf.g-.044)*4.,-.1,.27));
        vec3 soil=mix(stone,grass,growth);
        vec3 base=chip*.69+vec3(.023,.024,.025);
        soil=mix(soil,mix(base,stone,.27),clamp(-vMapUv.y,0.,1.));
        diffuseColor.rgb*=mix(base,soil,smoothstep(.02,.44,margin));
      }
    `,
      )
  }
  return mat
}

export function seal(r, s) {
  return Math.max(
    smooth(-7, 2, r.depth(s)),
    smooth(r.bridge[0] - 10, r.bridge[0], s) * smooth(r.bridge[1] + 10, r.bridge[1], s),
  )
}

export function fringe(s, side, sealed) {
  const worn = 0.146 * noise(0.103 * s, side * 8) + 0.119 * noise(0.55 * s, side * 5)
  return 5.77 + (worn - 0.058) * (1 - sealed)
}

// Append small exposed pieces in clusters after the last strip row so the
// road tessellation, shadows and chunk draw count stay unchanged. Sample the
// existing triangle planes exactly, including the bank through each corner.
export function detritus(b, r, start, end, n, quality) {
  if (!quality) return
  const rand = random(21 + Math.floor(start * 663)),
    point = new T.Vector3(),
    pos = b.p,
    stones = [0x938f83, 0x888377, 0x756e65, 0x524d47, 0x696762],
    leaves = [0x976635, 0x836535, 0x988750, 0x757047]
  for (let j = 0; j < n; j++) {
    const s = mix(start, end, (j + 0.5) / n)
    if (seal(r, s) > 0.02) continue
    const forest = r.forest(s)
    for (let side = 0; side < 2; side++) {
      const a = 12 * j + side * 6,
        scatter = 0.5 + 0.5 * noise(s * 0.31, side ? 17 : 2)
      if (rand() > 0.38 + scatter) continue
      let count = Math.round([0, 4, 7, 13][quality] * (scatter + rand() * 0.64))
      const u = 0.08 + rand() * 0.82,
        v = 0.18 + rand() * 0.63
      while (count-- > 0) {
        const along = Math.min(0.985, Math.max(0.015, u + 0.66 * (rand() - 0.5))),
          across = Math.min(0.94, Math.max(0.04, v + 0.85 * (rand() - 0.5))),
          corner = Math.max(0, along + across - 1)
        const interp = (i) =>
          pos[i] * (1 - along - across + corner) +
          pos[i + 3] * (across - corner) +
          pos[i + 12] * (along - corner) +
          pos[i + 15] * corner
        const x = interp(a),
          y = interp(a + 1),
          z = interp(a + 2)
        const leaf = rand() < 0.61 * forest,
          palette = leaf ? leaves : stones,
          color = palette[Math.floor(rand() * palette.length)],
          size = 0.021 + rand() ** 2 * (leaf ? 0.048 : 0.063),
          angle = rand() * Math.PI,
          dx = Math.cos(angle) * size,
          dz = Math.sin(angle) * size,
          width = leaf ? 0.27 : 0.41 + rand() * 0.42,
          h = leaf ? 0.012 : size * (0.24 + 0.48 * rand()),
          k = pos.length / 3
        const add = (f, w, rise, shade) =>
          b.add(point.set(x + f * dx - w * dz, y + rise, z + f * dz + w * dx), 4, 0, color, shade)
        add(1, 0, 0.001, 0.75)
        add(0, -width, 0.002, 0.43)
        add(-0.87, 0, 0.002, 0.52)
        add(0.09, width, 0.001, 0.66)
        add(0.17, 0.02, h, 1.22)
        b.i.push(k, k + 1, k + 4, k + 1, k + 2, k + 4, k + 2, k + 3, k + 4, k + 3, k, k + 4)
      }
    }
  }
}
