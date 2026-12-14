import type { DataTexture, WebGLProgramParametersWithUniforms } from 'three';
import { Finish } from './surfaceTypes';

// This uniform is shared with the ground, including its swap/rollback.
// The green channel says only whether the tile has been explored.
export function createTreeFields() {
  return { mask: { value: null as DataTexture | null }, singleSample: { value: false } };
}
export type TreeFields = ReturnType<typeof createTreeFields>;

export function shadeTreeRoots(shader: WebGLProgramParametersWithUniforms, fields: TreeFields) {
  shader.uniforms.treeFields = fields.mask;
  shader.uniforms.treeSingleSample = fields.singleSample;
  shader.vertexShader =
    'uniform sampler2D treeFields; uniform bool treeSingleSample;\n' +
    shader.vertexShader.replace(
      '#include <project_vertex>',
      `
      #include <project_vertex>
      // Use single-iteration loops so CPU rasterisers skip root sampling for
      // non-bark scenery and upper trunks, and skip the 3x3 neighbourhood loop on single-sample.
      for (int isBark = finish == ${Finish.bark}. ? 1 : 0; isBark > 0; isBark--) {
        vec3 offset = mat3(batchingMatrix) * position;
        ivec2 size = textureSize(treeFields, 0);
        // A viewer with no terrain uses the renderer's one-pixel fallback.
        for (int nearRoot = offset.y < .39 && max(size.x, size.y) > 1 ? 1 : 0; nearRoot > 0; nearRoot--) {
          vec2 point = batchingMatrix[3].xz + offset.xz;
          float edge = 1.;
          for (int fast = treeSingleSample ? 1 : 0; fast > 0; fast--) {
            float known = textureLod(treeFields, point / vec2(size), 0.).g;
            edge = smoothstep(.5, 1., known);
          }
          for (int full = treeSingleSample ? 0 : 1; full > 0; full--) {
            ivec2 cell = ivec2(floor(point));
            vec2 delta = fract(point) - .5;
            float nearest = 1.;
            for (int y = -1; y <= 1; ++y) {
              for (int x = -1; x <= 1; ++x) {
                ivec2 neighbor = cell + ivec2(x, y);
                if (any(lessThan(neighbor,ivec2(0))) || any(greaterThanEqual(neighbor,size))) continue;
                if (texelFetch(treeFields,neighbor,0).g > .5) continue;
                vec2 d = max(abs(delta - vec2(x,y)) - .5, vec2(0.));
                nearest = min(nearest, dot(d,d));
              }
            }
            edge = smoothstep(0., .89, sqrt(nearest));
          }
          float light = mix(edge * edge, 1., smoothstep(.035, .39, offset.y));
          vColor.rgb *= .055 + .945 * light;
        }
      }
      `,
    );
}
