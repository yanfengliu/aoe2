// Face coordinates stay in the original model. Give each lot its own
// patch of mineral deposits, tied to the plot as a building rises.
export const wearInputs = `
varying vec2 panelUv;
varying float fireGlow;
flat varying vec4 cutFace;
`;

export const wearVertex = `
#include <batching_vertex>
vec2 lot=batchingMatrix[3].xz;
float heat=floor(weather.w*.25);
cutFace=vec4(fract(vec2(dot(lot,vec2(.231,.607)),dot(lot,vec2(.763,.317)))),weather.z/255.,weather.w-4.*heat);
fireGlow=0.;
if (heat>0.) {
  float phase=dot(lot+position.xz,vec2(6.61,4.2));
  fireGlow=(heat/63.)*(.75+.16*sin(11.*fireClock+phase)+.09*sin(24.*fireClock-2.*phase));
}
panelUv=weather.xy;
`;

// Only a complete dressed panel has a rim. Dilate the bevel in proportion
// to surface roughness and fade both edges out before they touch at a
// distance. The two triangles then shade as a single stone or tile.
export const wearPattern = `
if (cutFace.w > .5) {
  vec4 chips = texture2D(grainMap,site * .71 + cutFace.xy) - .5;
  vec4 stains = texture2D(grainMap,site * vec2(.497,.249) + cutFace.yx) - .5;
  float splash = 1. - smoothstep(.043,.367,restSite.y + .53*chips.a + .073*chips.g);
  float damp = smoothstep(.048,.286, stains.a + .64 * chips.g + .355 * broad.a);
  float bloom = smoothstep(.103,.34, -stains.a + .57*chips.a - .69*chips.g);
  bool fibre = wood || bark;
  if (cutFace.w > 1.5) {
    vec2 scale = fwidth(panelUv);
    vec2 dist = min(panelUv,1.-panelUv);
    float spread = max(scale.x,scale.y);
    float bevel = (stone ? .047 : fibre ? .033 : .04) * clamp(1.+2.87*chips.g+1.48*stains.g,.28,2.36);
    float edge = min(dist.x,dist.y) - bevel;
    float aa = max(.018,.55*spread);
    float fade = 1. - smoothstep(.106,.315,spread);
    float groove = (1. - smoothstep(-aa,aa,edge))*fade;
    float lip = (1. - smoothstep(.011,.045 + aa,abs(edge - .033)))*fade;
    float chip = smoothstep(.068,.231,chips.g + .21*stains.a);
    float layer = fract(cutFace.z + cutFace.x) - .5;
    diffuseColor.rgb *= 1. + layer*(stone ? .375 : .288);
    diffuseColor.rgb *= 1. - groove*.566 + lip*(.076+.296*chip);
    diffuseColor.rgb += vec3(.069,.059,.038) * chip * lip;
    relief += .268*lip - .562*groove;
  }
  if(fibre) {
    float split = smoothstep(.113,.31,-chips.r-.29*closeUp.r+.47*stains.a);
    diffuseColor.rgb *= 1. - .567*split + .61*chips.r;
    diffuseColor.rgb += vec3(.108,.072,.031) * bloom;
    relief += .71 * chips.r - .295 * split;
  } else {
    diffuseColor.rgb *= clamp(1. + .89*chips.g + .661*stains.a - .186*damp,.473,1.43);
    diffuseColor.rgb += vec3(.086,.076,.053) * bloom;
    relief += .738*chips.g + .325*stains.g;
  }
  // Green mineral deposits form in damp spots under eaves and collect
  // where mud splashes on the lowest courses.
  float growth = damp * (roof ? .483 : .33) + splash * (.278 + .403*damp);
  diffuseColor.rgb *= mix(vec3(1.),vec3(.53,.744,.41),growth);
  diffuseColor.rgb += vec3(.034,.048,.009) * growth;
}
`;
