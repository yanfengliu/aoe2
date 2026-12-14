import { expect, test } from '@playwright/test';
import { DE_GROUND_RIM } from '../../src/rendering/voxel/aoeDeGroundRim';
import { shadeAtShroud } from '../../src/rendering/voxel/aoeDeGroundDecor';
import type { VoxelPart } from '../../src/rendering/voxel/aoeVoxelRecipeTypes';

// Mid-grey macro input removes the small positional variation. The ground
// and its detail should then agree at each point, including all diagonals.
test('the terrain shader and detail shading agree for all 256 visibility masks', async ({ page }) => {
  const pixels = await page.evaluate((source) => {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 81;
    const gl = canvas.getContext('webgl2', { antialias: false })!;
    const program = gl.createProgram()!;
    const attach = (type: number, body: string) => {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, '#version 300 es\nprecision highp float;\nprecision highp int;\n' + body);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(String(gl.getShaderInfoLog(shader)));
      gl.attachShader(program, shader);
    };
    attach(
      gl.VERTEX_SHADER,
      `
      void main(){
        gl_Position = vec4( gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1., 0., 1. );
      }
    `,
    );
    attach(
      gl.FRAGMENT_SHADER,
      source +
        `
      out vec4 result;
      void main(){
        int i = int(gl_FragCoord.y);
        vec2 p = (vec2(i%9,i/9)+.5)/9.;
        float linearLevel = deRim(p,vec3(1.),1.,vec4(.5),int(gl_FragCoord.x)).a;
        result = vec4(vec3(sqrt(linearLevel)),1.);
      }
    `,
    );
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(String(gl.getProgramInfoLog(program)));
    gl.useProgram(program);
    gl.disable(gl.DITHER);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    const rgba = new Uint8Array(4 * 256 * 81);
    gl.readPixels(0, 0, 256, 81, gl.RGBA, gl.UNSIGNED_BYTE, rgba);
    return Array.from(rgba.filter((_, i) => i % 4 === 0));
  }, DE_GROUND_RIM);
  const points = Array.from({ length: 81 }, (_, i): VoxelPart => ({
    key: String(i),
    surface: 'matte',
    tint: 0xffffff,
    centerX: ((i % 9) + 0.5) / 9,
    centerZ: (Math.floor(i / 9) + 0.5) / 9,
    centerY: 0.01,
    width: 0.01,
    height: 0.02,
    depth: 0.01,
  }));
  let worst = { delta: 0, mask: 0, sample: 0 };
  for (let mask = 0; mask < 256; mask++) {
    const parts = shadeAtShroud(points, 0, 0, mask);
    for (const [i, part] of parts.entries()) {
      const delta = Math.abs((part.tint & 255) - pixels[i * 256 + mask]!);
      if (delta > worst.delta) worst = { delta, mask, sample: i };
    }
  }
  expect(worst.delta, JSON.stringify(worst)).toBeLessThanOrEqual(1);
});
