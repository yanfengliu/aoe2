import type { DataTexture, WebGLProgramParametersWithUniforms } from 'three';
import { Finish } from './surfaceTypes';
import { wearInputs, wearPattern, wearVertex } from './weatherShader';

// Positions are in the bind pose. The grain then stays on its plank or
// sleeve as a batch rotates, the bones move and the camera zooms.
const inputs = `
varying vec3 restSite;
flat varying float swatch;
`;

const pattern = `
#include <color_fragment>
vec3 axes = abs(cross(dFdx(restSite),dFdy(restSite)));
vec2 site = axes.y > max(axes.x,axes.z) ? restSite.xz :
  axes.x > axes.z ? restSite.zy : restSite.xy;
bool bark = swatch == ${Finish.bark}.;
bool silver = bark && diffuseColor.g > .68 * diffuseColor.r && diffuseColor.b > .52 * diffuseColor.r;
bool wood = swatch == ${Finish.wood}.;
bool cloth = swatch == ${Finish.cloth}.;
bool leather = swatch == ${Finish.leather}.;
bool stone = swatch == ${Finish.stone}.;
bool leaf = swatch == ${Finish.leaf}.;
bool roof = swatch == ${Finish.roof}.;
bool gilded = swatch == ${Finish.gold}.;
bool steel = swatch == ${Finish.metal}.;
bool coarse = swatch == ${Finish.bristle}.;
bool hair = coarse || swatch == ${Finish.fur}.;
float tuft = smoothstep(.003,.019,length(fwidth(restSite)));
bool metal = steel || gilded;
vec2 grainUv = (wood || hair) ? site*vec2(.76,1.66) : site*(leather ? 2.27 : 1.136);
// Long, slightly wavy grain down living stems. The crosscut grain on
// planks follows the original mapping.
if (bark) {
  float across = site.x + .004 * sin(17. * site.y + 31. * site.x);
  grainUv = silver ? vec2(site.x*3.41,site.y*2.09) : vec2(site.y * .827, across * 2.48);
}
// Smooth mip transitions live on each planar face. Avoid a derivative
// across two projections on opposite sides of a narrow roof edge.
vec4 closeUp = texture2D(grainMap,grainUv)-.5;
vec4 broad = texture2D(grainMap,site*.382+restSite.yz*vec2(.136,.216))-.5;
float relief = silver ? .319 * closeUp.r + .563 * closeUp.g : bark ? closeUp.r*.94+closeUp.g*.43 : wood ? closeUp.r : cloth ? closeUp.b : hair ? closeUp.r*.54+closeUp.g*.46 : closeUp.g;
float depth = bark ? 1.36 : wood ? .94 : stone ? .89 : roof ? .99 : cloth ? .77 : leather ? .45 : hair ? .84 : leaf ? .36 : metal ? .55 : .23;
float weather = (closeUp.a*.34 + broad.a*.23 + broad.g*.63);
float mottling = (relief+weather)*depth;
if (silver) {
  float lenticel = smoothstep(.087,.259,-closeUp.r+.45*broad.g);
  mottling = mottling*.446 - .998*lenticel;
}
float patina = max(0.,broad.a+.112)*depth;
diffuseColor.rgb *= clamp(1.+mottling,silver?.232:.54,1.62);
diffuseColor.rgb *= mix(vec3(1.),vec3(.84,.835,.72),patina);
diffuseColor.rgb += vec3(.008,.009,.008) * depth*max(0.,weather+.13);
`;

const bump = `
#include <normal_fragment_maps>
// Work in the tangent plane of the current face. The derivative decays
// with filtered detail, keeping subpixel planks and cloth stable.
vec3 slopeX=cross(fdy,normal);
vec3 slopeY=cross(normal,fdx);
vec2 gradient=vec2(dFdx(relief),dFdy(relief));
vec3 surfaceSlope=(gradient.x*slopeX+gradient.y*slopeY)*
  inversesqrt(max(1e-10,dot(slopeX,slopeX)+dot(slopeY,slopeY)));
normal=normalize(normal + surfaceSlope * depth * .734);
`;

const finish = `
#if NUM_DIR_LIGHTS > 0
  vec3 eyeRay = isOrthographic ? vec3(0.,0.,1.) : normalize(vViewPosition);
  vec3 halfRay = normalize(eyeRay + directionalLights[0].direction);
  float gloss = max(0.,dot(halfRay,normal));
  float incidence = clamp(dot(eyeRay,normal),.0,1.);
  float rimLight = pow(1.-incidence,3.);
  float sunlit = clamp(dot(reflectedLight.directDiffuse, vec3(1.))/
    max(.018,dot(diffuseColor.rgb,vec3(1.))),0.,1.);
  float exponent = metal ? 72. : leather ? 21. : cloth ? 14. : 29.;
  float strength = metal ? .83 : leather ? .162 : roof ? .135 : wood ? .092 : leaf ? .064 : stone ? .055 : .041;
  float shine = pow(gloss,exponent)*strength*sunlit;
  vec3 highlight = gilded ? vec3(1.,.694,.312) : vec3(1.,.957,.912);
  outgoingLight += highlight * shine;
  if(metal) {
    vec3 skyRay = inverseTransformDirection(reflect(-eyeRay,normal),viewMatrix);
    vec3 environment = mix(vec3(.071,.047,.031),vec3(.253,.367,.524),smoothstep(-.134,.187,skyRay.y));
    outgoingLight = outgoingLight*.78 + highlight*environment*(.39+rimLight*.74);
  } else {
    outgoingLight += rimLight * (leaf||hair||cloth ? .141:.058) * sqrt(diffuseColor.rgb);
  }
  // Once neighboring bristles project into the same pixel their
  // individual specular glints alias. Approximate diffusion through the
  // dense undercoat and keep the tips sharp in the close viewer.
  if (coarse) {
    float cap = smoothstep(.51, 1.111, restSite.y);
    vec3 coat = diffuseColor.rgb * mix(vec3(.68,.63,.594),vec3(1.297,1.22,1.14),cap);
    outgoingLight = mix(outgoingLight,coat,tuft*(.497+.209*cap));
  }
#endif
`;

export function applyFinish(
  shader: WebGLProgramParametersWithUniforms,
  texture: DataTexture,
  weathered = false,
  fireClock = { value: 0 },
): void {
  // Char and deep joints return much less light than plaster and
  // dressed stone, even at the same distance from the flame.
  const reflected = weathered
    ? 'outgoingLight+=vec3(.37,.091,.013)*fireGlow*(.064+min(vec3(.98),diffuseColor.rgb*4.1));\n'
    : '';
  const fields = weathered ? inputs + wearInputs : inputs;
  if (weathered) {
    shader.uniforms.fireClock = fireClock;
    shader.vertexShader = 'uniform float fireClock;\nattribute vec4 weather;\n' +
      shader.vertexShader.replace('#include <batching_vertex>', wearVertex);
  }
  shader.uniforms.grainMap = { value: texture };
  shader.vertexShader =
    fields +
    'attribute float finish;\n' +
    shader.vertexShader.replace('void main() {', 'void main() {\nrestSite=position; swatch=finish;');
  shader.fragmentShader =
    fields +
    'uniform sampler2D grainMap;\n' +
    shader.fragmentShader
      .replace('#include <color_fragment>', weathered ? pattern + wearPattern : pattern)
      .replace('#include <normal_fragment_maps>', bump)
      .replace(
        '#include <opaque_fragment>',
        finish + reflected + '#include <opaque_fragment>',
      );
}

// Surface normals share the pose rows. Directions use a zero
// homogeneous component so translations do not move highlights.
export function shadePose(shader: WebGLProgramParametersWithUniforms, animated = true): void {
  const smooth = 'varying vec3 posedSurface;\n';
  const pose = animated
    ? `
    int normalSlot=int(getIndirectIndex(gl_DrawID));
    vec4 restNormal=vec4(objectNormal,0.);
    objectNormal=deform(int(joints.x),restNormal,normalSlot);
    if(joints.z>0.)objectNormal=mix(objectNormal,deform(int(joints.y),restNormal,normalSlot),joints.z);
  `
    : '';
  shader.vertexShader =
    smooth +
    shader.vertexShader.replace(
      '#include <defaultnormal_vertex>',
      pose + '\n#include <defaultnormal_vertex>\nposedSurface=transformedNormal;',
    );
  shader.fragmentShader =
    smooth +
    shader.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      `
    #include <normal_fragment_begin>
    vec3 rounded=posedSurface*inversesqrt(max(dot(posedSurface,posedSurface),1e-10));
    float amount=metal?.41:coarse?.38:hair?.975:cloth?.754:.894;
    // Keep the geometric normal at sharp creases and on isolated
    // double-sided points whose two faces cancel each other.
    normal=normalize(mix(normal,rounded,amount*smoothstep(.23,.77,dot(normal,rounded))));
  `,
    );
}
