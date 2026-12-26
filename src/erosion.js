// Contour strata and fractures in absolute metres. Roads and concrete remain on
// their own UVs. This material also serves the retaining faces and loose rocks.
export function stoneSurface(rock, grass, quality) {
  rock.onBeforeCompile = (shader) => {
    shader.uniforms.scrubMap = { value: grass }
    shader.vertexShader =
      'varying vec3 rockPos; varying vec3 slopeNormal;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nrockPos=position; slopeNormal=normal;',
      )
    shader.fragmentShader =
      'varying vec3 rockPos; varying vec3 slopeNormal; uniform sampler2D scrubMap;\n' +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
        vec3 nSlope=normalize(slopeNormal);
        vec3 w=abs(nSlope);
        w=w*w; w*=w; w/=max(0.0001,w.x+w.y+w.z);
        vec3 p=rockPos;
        float strata = p.y + dot(p.xz,vec2(.07,-.155));
        vec2 west = vec2(-p.z + p.y*.14, strata)*.156;
        vec2 north= vec2(p.x+p.y*.11, strata)*.156 + vec2(.38,.62);
        vec2 cap = p.xz*.19;
        vec3 base=texture2D(map,west).rgb*w.x+texture2D(map,north).rgb*w.z+texture2D(map,cap).rgb*w.y;
        vec3 soil=texture2D(scrubMap,cap.yx*.68).rgb;
        vec3 grain=texture2D(map,vec2(p.x*.094-p.z*.162,strata*.103)*.29).rgb;
        float cracks = smoothstep(.072,.31,grain.r);
        float pocket = smoothstep(.47,.965,nSlope.y + .74*(grain.g-.21)+.48*(base.g-.18));
        float wetEdge = .54+.46*smoothstep(.03,2.75,p.y);
        vec3 slate=base*vec3(.686,.91,1.20);
        vec3 cliff=mix(slate,base*vec3(.94,1.,1.09),.69*cracks);
        cliff *= .53 + .69*cracks;
        cliff += grain*.038;
        cliff = mix(cliff,soil*vec3(.81,1.02,.74),pocket*.84);
        diffuseColor.rgb*=cliff*wetEdge;
      `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
        vec2 ax=texture2D(normalMap,west).rg*2.-1.;
        vec2 az=texture2D(normalMap,north).rg*2.-1.;
        // Project each sampled tangent slope along the U and V gradients
        // used above. Remove the component normal to the geometric surface.
        vec3 alongLayer=vec3(.07,1.,-.155);
        vec3 detail=w.x*(vec3(.0,.14,-1.)*ax.x+alongLayer*ax.y)
                  +w.z*(vec3(1.,.11,.0)*az.x+alongLayer*az.y);
        ${quality > 1 ? 'detail+=w.y*vec3(texture2D(normalMap,cap).rg*2.-1.,0.).xzy;' : ''}
        detail-=nSlope*dot(nSlope,detail);
        normal=normalize(normal+1.08*faceDirection*mat3(viewMatrix)*detail);
      `,
        )
  }
  rock.customProgramCacheKey = () => 'headland-stone-' + quality
}
