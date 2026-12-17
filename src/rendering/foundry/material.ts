import {
  type DataTexture, EqualDepth, EqualStencilFunc, GreaterDepth, MeshBasicMaterial, MeshDepthMaterial, MeshLambertMaterial,
  ReplaceStencilOp, RGBADepthPacking, ZeroStencilOp,
} from 'three';
import { applyFinish, shadePose } from './surfaceShader';
import { shadeTreeRoots, type TreeFields } from './treeShade';
import type { PoseAtlas } from './poseAtlas';

const skin = `
attribute vec3 joints;
uniform highp sampler2D poseRows;
vec3 deform(int joint, vec4 rest, int actor) {
  int x = 3 * joint;
  return vec3(
    dot(texelFetch(poseRows, ivec2(x, actor), 0), rest),
    dot(texelFetch(poseRows, ivec2(x + 1, actor), 0), rest),
    dot(texelFetch(poseRows, ivec2(x + 2, actor), 0), rest)
  );
}
`;

const move = `
int actor = int(getIndirectIndex(gl_DrawID));
vec4 rest = vec4(position, 1.);
vec3 transformed = deform(int(joints.x), rest, actor);
if (joints.z > 0.) {
  transformed = mix(transformed, deform(int(joints.y), rest, actor), joints.z);
}
`;

// The fourth per-instance component controls brightness. The heraldry mask
// leaves faces, masonry and timber intact when a player changes colors.
const livery = `
vec4 dye = getBatchingColor(getIndirectIndex(gl_DrawID));
vec3 albedo = mix(color.rgb, dye.rgb, heraldry);
vColor = vec4(albedo * dye.w * ambient, 1.);
`;

// The main sun is behind the town. A warm sky bounce makes the front-facing
// timber, cloth and faces legible without washing out the shadowed side.
const bounce = `
float bounce = max(dot(normal, normalize(vec3(-.81, .25, .61))), 0.);
outgoingLight += diffuseColor.rgb * (vec3(.255, .215, .175) * bounce + vec3(.041, .038, .034));
#include <opaque_fragment>
`;

// Clouds cool old observations without recoloring the land underneath.
const remembered = bounce.replace('#include <opaque_fragment>', `
float lightness = dot(outgoingLight, vec3(.2126, .7152, .0722));
outgoingLight = mix(outgoingLight, lightness * vec3(.72, .93, 1.17), .46)
  + vec3(.003, .008, .014);
#include <opaque_fragment>
`);

/** The depth pass reads the very same pose texture as the colour pass. */
export function actorDepth(atlas: PoseAtlas): MeshDepthMaterial {
  const material = new MeshDepthMaterial({ depthPacking: RGBADepthPacking });
  material.customProgramCacheKey = () => 'foundry-posed-depth';
  material.onBeforeCompile = (shader) => {
    shader.uniforms.poseRows = atlas.sampler;
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', skin + '\nvoid main() {')
      .replace('#include <begin_vertex>', move);
  };
  return material;
}

// The water samples linear, premultiplied colour. Tint pennants with the
// same dye as their owners and leave submerged keels out of the image.
export function reflectionMaterial(): MeshBasicMaterial {
  const material = new MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  material.customProgramCacheKey = () => 'foundry-water-reflection';
  material.onBeforeCompile = shader => {
    const height = 'varying float heightAboveWater;\n';
    shader.vertexShader = height + 'attribute float heraldry;\nattribute float ambient;\n' + shader.vertexShader
      .replace('#include <color_vertex>', livery)
      .replace('#include <batching_vertex>', `#include <batching_vertex>
        heightAboveWater = (batchingMatrix * vec4(position, 1.)).y;`);
    shader.fragmentShader = height + shader.fragmentShader.replace('#include <opaque_fragment>', `
      if (heightAboveWater < 0.) discard;
      float weight = 1. / (1. + .46 * heightAboveWater);
      gl_FragColor = vec4(outgoingLight * weight, weight);`);
  };
  return material;
}

// The plume has a real volume for intersections with roofs and towers. Fade
// its outer faces into the sky with projected distance from the centre. Each
// icosahedron is centred at zero with radius 0.5 in its own coordinates.
export function smokeMaterial(): MeshLambertMaterial {
  const material = new MeshLambertMaterial({ vertexColors: true, transparent: true, depthWrite: false, flatShading: true });
  material.customProgramCacheKey = () => 'foundry-smoke';
  material.onBeforeCompile = (shader) => {
    const offset = 'varying vec2 puffOffset;\n';
    shader.vertexShader = offset + shader.vertexShader
      .replace('#include <color_vertex>', 'vColor = getBatchingColor(getIndirectIndex(gl_DrawID));')
      .replace('#include <batching_vertex>', `#include <batching_vertex>
        mat3 basis = mat3(modelViewMatrix * batchingMatrix);
        puffOffset = (basis * position).xy / max(length(basis[0]), 0.0001);`);
    shader.fragmentShader = offset + shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `outgoingLight = diffuseColor.rgb * (0.88 + 0.224 * normal.y);
       diffuseColor.a *= 1. - smoothstep(0.15, 0.438, length(puffOffset));
       #include <opaque_fragment>`,
    );
  };
  return material;
}

// Retain the light and dark planes of the clothing in the tint. Protect
// strong colour channels so a red sleeve stays red over a blue roof.
const coverDye = `
vColor = getBatchingColor(getIndirectIndex(gl_DrawID));
float shade = .45 + .88 * ambient * sqrt(dot(color.rgb, vec3(.2126, .7152, .0722)));
vColor.rgb *= mix(vec3(shade), vec3(1.), vColor.rgb * vColor.rgb);
`;

// All the joints and the vehicle share the same instance colour. In the
// cover pass its fourth component is the selection weight. Lighten faces
// turned to the sky and skim the edges in the owner's own hue. Keep part
// of the roof visible even on a selected limb.
const behindCover = `
float chosen = vColor.a;
float top = max(0., dot(normal, normalize(vec3(-.55, .78, .36))));
float rim = 1. - smoothstep(.16, .76, abs(normal.z));
vec3 team = diffuseColor.rgb;
outgoingLight = team * (.59 + top * .96 + .55 * chosen)
  + sqrt(team) * (.033 + .19 * rim + .27 * chosen);
outgoingLight *= 1. - .52 * rim;
outgoingLight = mix(outgoingLight, max(outgoingLight, team), team * team);
diffuseColor.a = opacity - .014 + .064 * rim + .124 * chosen;
#include <opaque_fragment>
`;

export function modelMaterial(
  atlas: PoseAtlas | null,
  opacity: number,
  cue: boolean,
  cover: boolean,
  memory = false,
  texture?: DataTexture,
  treeFields?: TreeFields,
  fireClock?: { value: number },
): MeshLambertMaterial {
  const material = new MeshLambertMaterial({
    flatShading: true,
    vertexColors: true,
    transparent: opacity < 1,
    opacity,
    depthWrite: opacity === 1,
  });
  // The nearest opaque surface marks bit 0 for cover and clears it for
  // visible actors. A cue consumes the bit on its first passing fragment.
  // A rider, mount and several neighbours cannot compound the tint. A target
  // without stencil keeps the depth-tested fallback.
  if (cue || opacity === 1) {
    material.stencilWrite = true;
    material.stencilWriteMask = 1;
    material.stencilFuncMask = 1;
    material.stencilRef = cue || cover ? 1 : 0;
    material.stencilZPass = cue ? ZeroStencilOp : ReplaceStencilOp;
  }
  if (cue) {
    // This tint communicates ownership. Filmic compression makes yellow
    // and grey look alike over a blue roof, even in full daylight.
    material.toneMapped = false;
    material.depthFunc = GreaterDepth;
    material.stencilFunc = EqualStencilFunc;
  }
  const program = cue ? 'foundry-cue' : memory ? 'foundry-memory' : 'foundry';
  material.customProgramCacheKey = () => [program, atlas ? 'pose' : treeFields ? 'trees' : 'static', texture ? 'grain' : 'plain'].join('-');
  material.onBeforeCompile = (shader) => {
    if (atlas) shader.uniforms.poseRows = atlas.sampler;
    shader.vertexShader = shader.vertexShader
      .replace(
        'void main() {',
        'attribute float heraldry;\nattribute float ambient;\n' + (atlas ? skin : '') + '\nvoid main() {',
      )
      .replace('#include <color_vertex>', livery);
    if (atlas) shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', move);
    if (cue) {
      // Draw only where opaque geometry is closer. Use a view-space bias
      // to keep near-coplanar clothing from lighting up its own body.
      shader.vertexShader = shader.vertexShader
        .replace(livery, coverDye)
        .replace('#include <project_vertex>', '#include <project_vertex>\n gl_Position.z += projectionMatrix[2][2] * .31;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', behindCover);
    } else shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', memory ? remembered : bounce);
    if (texture) applyFinish(shader, texture, !!treeFields, fireClock);
    if (texture && atlas) shadePose(shader);
    if (texture && treeFields) shadeTreeRoots(shader, treeFields);
  };
  return material;
}

export function memoryMaterial(): MeshLambertMaterial {
  return frontSurface(() => modelMaterial(null, 0.79, false, false, true));
}

/** Stacked roofs and walls must not show one another's interiors. The batch
 * has already culled its instances and prepared the current camera matrices
 * when Three calls the material hook. Draw those same ranges with the same
 * program, writing depth only, then blend the front surface over the ground. */
export function frontSurface(layer: () => MeshLambertMaterial): MeshLambertMaterial {
  const depth = layer();
  depth.colorWrite = false;
  depth.depthWrite = true;
  const color = layer();
  color.depthFunc = EqualDepth;
  color.onBeforeRender = (renderer, scene, camera, geometry, object) => {
    renderer.renderBufferDirect(camera, scene, geometry, depth, object, geometry.drawRange);
  };
  color.addEventListener('dispose', () => depth.dispose());
  return color;
}
