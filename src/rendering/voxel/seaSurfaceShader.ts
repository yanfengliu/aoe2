import { AOE_DAYLIGHT } from './aoeVoxelDaylight';
import { SWELL } from './seaState';
import { RIPPLE_SIZE } from './windRipples';

function coefficients(key: 'kx' | 'kz' | 'amplitude'): string {
  return 'vec4(' + SWELL.map(w => w[key].toFixed(9)).join(', ') + ')';
}

const sun = AOE_DAYLIGHT.sunOffset;

// Shared by both ground tiers. The water is part of the lit ground so
// buildings, fog and moving shadows agree with the land at the edge.
// Evaluate only in cells touched by known water. The caller takes all
// derivatives before branching, including at the edge of the shroud.
export const SEA_SURFACE = /* glsl */ `
uniform sampler2D deCoast;
uniform sampler2D deRipples;
#if !defined(DE_GROUND_SINGLE_SAMPLE)
uniform sampler2D deReflected;
uniform vec2 deScreenPixel;
#endif
uniform vec4 deWavePhase;
uniform vec4 deDrift;
const vec4 SEA_X = ${coefficients('kx')};
const vec4 SEA_Z = ${coefficients('kz')};
const vec4 SEA_A = ${coefficients('amplitude')};
const vec3 SEA_SUN = vec3(${sun.x.toFixed(1)}, ${sun.y.toFixed(1)}, ${sun.z.toFixed(1)});

float deBankWarp(vec2 p, vec4 macro) {
  float drift = .49 * (macro.b - .5);
#if defined(DE_GROUND_SINGLE_SAMPLE)
  drift += .19 * (macro.a - .5);
#else
  vec4 bars = textureLod(deMacro, p * .178 + vec2(.751,.432), 0.);
  vec4 gravel = textureLod(deMacro, p * .537, 0.);
  drift += .31 * (bars.b - .5) + .071 * (gravel.g - .5);
#endif
  return clamp(drift, -.179, .179);
}

vec3 deSea(vec2 p, vec2 gx, vec2 gy, float cover, float warp, vec4 macro, vec4 grain, vec3 land) {
  if (cover < 0.11) return land;
  vec4 chart = textureLod(deCoast, p / deMapSize, 0.);
  float dist = chart.r * (255. / 32.) - .5;
  float openWater = smoothstep(.155, .755, chart.a);
  vec4 waves = SEA_A * chart.ggbb;
  float pixel = max(length(gx), length(gy)) * DE_DETAIL_SPAN;
  vec4 phase = SEA_X * p.x + SEA_Z * p.y + deWavePhase;
  vec4 component = waves * cos(phase);
  vec2 tilt = vec2(dot(SEA_X, component), dot(SEA_Z, component));
  float swell = dot(waves, sin(phase));
  float lod = max(0., log2(pixel * (${RIPPLE_SIZE.toFixed(1)} / 4.)));
  // The long wave changes the spacing of the finer ripples. Bend the
  // two fronts together to avoid a lattice when the wind crosses them.
  vec2 front = p + .23 * tilt + .12 * (macro.rg - .5);
  vec4 wind = textureLod(deRipples, front * .25 - deDrift.xy, lod);
#if defined(DE_GROUND_SINGLE_SAMPLE)
  vec4 chop = wind;
#else
  vec2 crossWind = mat2(.891, .454, -.454, .891) * front;
  vec4 chop = textureLod(deRipples, crossWind * .462 - deDrift.zy + .043 * (wind.gr - .5), lod + .89);
#endif

  // Coverage gives the subcell shoreline. The distance field continues
  // the bed out into the channel after the last mixed cell.
  float bed = mix(cover - .5, dist, smoothstep(.75, 1., cover));
  // A gentle, broken wet margin in sheltered water. Breaking waves
  // need both an exposed shore and enough room for swell to build.
  float shelter = 1. - openWater;
  float energy = smoothstep(.08,.56,chart.g) * smoothstep(.25,.7,chart.a);
  float windSpeed = .22 + .78 * chart.b;
  float shoreNoise = warp + .021 * (wind.b - .33) + .011 * (chop.r - .5);
  float shoal = 1. - smoothstep(.03, .90, bed);
  float breaker = sin(9.7 * bed + deDrift.w + 1.81 * macro.r + 6. * swell);
  float wash = bed + shoreNoise + shoal * (1.5 * swell + (.004 + .05 * energy) * breaker);
  float depth = max(0., wash + .056 * (macro.r - .5) + .04 * wind.b);
  float calm = mix(.44, 1., smoothstep(.04, 1.7, depth));
  vec2 slopes = calm * tilt + windSpeed * ((wind.rg - .5) * .201 + (chop.rg - .5) * .124);
  vec3 normal = normalize(vec3(-slopes.x, 1., -slopes.y));

  // A short path through shallow water reveals a mottled bed. Silt
  // in sheltered reaches absorbs blue and softens the caustics.
  float dapple = macro.g + .57 * (macro.a - .49) + .18 * (chop.b - .33);
  float focus = smoothstep(.45, .92, .71 * wind.b + .29 * chop.b);
  vec3 sand = mix(vec3(.138, .112, .061), vec3(.366, .282, .156), clamp(dapple, .0, 1.));
  // Refract the shallow bed. Anchor protruding stones to the shore.
#if !defined(DE_GROUND_SINGLE_SAMPLE)
  if (wash > .03 && wash < 1.6) {
    vec2 bottom = p + .46 * slopes * min(1., 2. * (wash - .03));
    grain = textureGrad(deDetail,vec3(bottom / DE_DETAIL_SPAN,DE_LAYER_SAND),gx,gy);
  }
#endif
  if (grain.a > 0.) {
    sand = grain.rgb * (.72 + .44 * dapple);
    wash -= .088 * max(0., grain.a - .24);
  }
  float column = max(.0, wash) * (1.01 + .29 * macro.g) + .107;
  vec3 transmit = exp(-mix(vec3(6.25, 3.56, 3.41),vec3(6.18, 2.99, 2.64),openWater) * column);
  float deep = 1. - exp(-.77 * column);
  vec3 clear = mix(vec3(.008,.171,.179), vec3(.0049,.046,.088),deep);
  vec3 pool = mix(vec3(.023,.133,.132), vec3(.011,.052,.075),deep);
  vec3 sea = mix(mix(pool,clear,openWater),sand,transmit);
  sea += vec3(.052,.122,.097) * focus * exp(-1.24 * column) * windSpeed;
  sea *= .79 + .33 * macro.r + 1.77 * swell - .75 * (slopes.x + slopes.y);

  // Orthographic eye vector. Fresnel reflection and a narrow solar
  // lobe place the sparkles on crests facing the daylight rig.
  vec3 eye = vec3(viewMatrix[0].z, viewMatrix[1].z, viewMatrix[2].z);
  float facing = clamp(dot(eye, normal), 0., 1.);
  float fresnel = .021 + .979 * pow(1. - facing, 5.);
  vec3 sky = mix(vec3(.51,.689,.755),vec3(.141,.294,.456),smoothstep(.24,.84,facing));
  float lit = clamp(dot(normal, normalize(eye + normalize(SEA_SUN))), 0., 1.);
  float sun = .022 * pow(lit, 396.) + .32 * pow(lit, 4100.);
  sea = mix(sea, sky, fresnel * (.96 + .59 * shelter));
#if !defined(DE_GROUND_SINGLE_SAMPLE)
  // A reflected ray turns through twice the change in the water normal.
  // Project its horizontal deflection onto the two screen derivatives.
  // Read visibility at the receiving cell, never at the displaced UV.
  if (deScreenPixel.x > 0. && vDeNormal.y > .5) {
    ivec2 cell = clamp(ivec2(floor(p)), ivec2(0), ivec2(deMapSize) - 1);
    vec4 fog = texelFetch(deFields, cell, 0);
    if (fog.r > .999 && fog.a > .999) {
      vec2 bend = slopes + eye.xz * dot(eye.xz, slopes) / max(.2, eye.y * eye.y);
      vec2 offset = vec2(dot(bend, gx), dot(bend, gy)) /
        (DE_DETAIL_SPAN * max(vec2(1.e-10), vec2(dot(gx, gx), dot(gy, gy))));
      vec2 uv = (gl_FragCoord.xy + .31 * offset) * deScreenPixel;
      if (all(greaterThan(uv, vec2(0.))) && all(lessThan(uv, vec2(1.)))) {
        vec4 image = textureLod(deReflected, uv, 0.);
        // The reflected part of a tall sail spreads across a wider
        // patch of rough water than its hull. Alpha encodes that height.
        if (image.a > .001) {
          vec2 texel = deScreenPixel / (DE_DETAIL_SPAN * max(vec2(1.e-5), vec2(length(gx), length(gy))));
          float scatterRadius = min(.066, .139 * (1. - image.a));
          vec2 spread = texel * scatterRadius * vec2(.53, 1.17);
          vec2 strain = .42 * offset * deScreenPixel + spread * vec2(.48, .31);
          image = .28 * image + .20 * textureLod(deReflected, uv - strain, 0.)
            + .20 * textureLod(deReflected, uv + strain, 0.)
            + .16 * textureLod(deReflected, uv + vec2(-spread.x, spread.y), 0.)
            + .16 * textureLod(deReflected, uv - vec2(-spread.x, spread.y), 0.);
        }
        float weight = clamp(.34 + 1.86 * fresnel, .35, .76);
        sea += weight * (.48 * image.rgb * vec3(.86, .97, 1.) - image.a * sea);
      }
    }
  }
#endif
  sea += sun * vec3(1., .97, .83) * (.32 + .65 * calm);

  // Dye the wet sand below the high-water mark. A little aerated
  // water can linger on a breaking crest. There is no shoreline stroke.
  float edge = .006 + pixel * .42;
  float water = smoothstep(-edge, .007 + edge, wash);
  float damp = smoothstep(-.19,-.058,bed + warp * .79) * smoothstep(.11,.25,cover);
  float glisten = smoothstep(-.066,-.01,wash);
  vec3 beach = mix(land, sand * vec3(.47,.492,.53), damp);
  beach += glisten * sky * .079;
  vec3 combined = mix(beach, sea, water);
  float breaking = smoothstep(.26,.83,breaker + 2.55 * (macro.g - .5));
  float film = smoothstep(.34,.96,wind.a + .26 * chop.a);
  float plume = smoothstep(.006,.114,wash) * (1.-smoothstep(.12,.48,wash));
  float foam = energy * breaking * film * plume;
  return mix(combined,vec3(.668,.738,.665),foam*.52);
}
`;
