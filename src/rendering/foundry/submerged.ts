import { MeshLambertMaterial } from 'three';

import { frontSurface } from './material';

// The head holds course while a lateral sweep builds up towards the
// fork of the tail. Apply exactly the same curve to CPU pointer hits.
const hinge = .103;
export function tailOffset(z: number, curvature: number): number {
  const u = Math.max(0, hinge - z);
  return u * u * curvature;
}

function layer(): MeshLambertMaterial {
  const material = new MeshLambertMaterial({
    vertexColors: true, transparent: true, depthWrite: false,
  });
  material.customProgramCacheKey = () => 'foundry-shoal';
  material.onBeforeCompile = shader => {
    const skin = 'varying vec3 fishSkin;\n';
    shader.vertexShader = skin + 'attribute float ambient;\n' + shader.vertexShader
      .replace('#include <beginnormal_vertex>', `
        #include <beginnormal_vertex>
        float bend = max(0., ${hinge} - position.z) * fish.w;
        objectNormal.z += 2. * bend * objectNormal.x;
        fishSkin = position;
      `)
      .replace('#include <color_vertex>', `
        vec4 fish = getBatchingColor(getIndirectIndex(gl_DrawID));
        vColor = vec4(color.rgb * ambient * fish.rgb, 1.);
      `)
      .replace('#include <begin_vertex>', `
        vec3 transformed = position;
        transformed.x += max(0., ${hinge} - position.z) * bend;
      `);
    shader.fragmentShader = skin + shader.fragmentShader.replace('#include <opaque_fragment>', `
      // Filter warm wavelengths and mix in scattered blue-green light.
      // Thin flanks flash silver when they turn broadside to the light.
      float glint = pow(max(0., dot(normal, normalize(vec3(-.49,.53,.69)))), 18.);
      float side = abs(fishSkin.x);
      float thin = max(smoothstep(.052, .068, side), 1. - smoothstep(.02,.05,fishSkin.y));
      thin = max(thin, 1. - smoothstep(-.21,-.147,fishSkin.z));
      thin = max(thin, smoothstep(.152,.166,fishSkin.y));
      outgoingLight *= mix(vec3(1.17,1.12,.986),vec3(.54,.62,.641),thin);
      outgoingLight += vec3(.013,.031,.033) + vec3(.24,.267,.274) * glint * (1. - .69 * thin);
      // Wrap staggered rows of scales around the spine. Subpixel rows
      // contribute only their mean color in the strategy camera.
      float around = atan(max(.0001,side),fishSkin.y - .082) * 5.4;
      vec2 scales = vec2(fishSkin.z * 68., around);
      float filterWidth = max(fwidth(scales.x), fwidth(scales.y));
      float coverage = (1. - smoothstep(.28, .94, filterWidth))
        * smoothstep(-.174,-.1,fishSkin.z) * (1. - smoothstep(.13,.19,fishSkin.z)) * (1. - thin);
      float row = floor(around + .5);
      float y = around - row;
      float arc = fract(scales.x - .5 * row - .98 * y * y);
      float edge = smoothstep(.52,.96,arc) - smoothstep(.92,1.,arc);
      float silver = .5 + .5 * sin(17.39 * (scales.x - arc) + 13.22 * row);
      outgoingLight *= 1. + coverage * (.155 * (silver - .55) + .281 * (edge - .22));
      diffuseColor.a = .833 + .087 * glint - .19 * thin;
      #include <opaque_fragment>
    `);
  };
  return material;
}

export function shoalMaterial(): MeshLambertMaterial {
  return frontSurface(layer);
}
