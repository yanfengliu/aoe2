import { BufferAttribute, MeshBasicMaterial, type BufferGeometry } from 'three';

// Find each connected tongue on the existing hearth, independent of
// vertex order, palette or which one happens to face the camera. A
// tilted cone has six rings and a separate root and rate of ascent.
export function mapFlames(geometry: BufferGeometry): void {
  const p = geometry.attributes.position,
    tri = geometry.index!.array;
  const parent = Array.from({ length: p.count }, (_, i) => i);
  function find(i: number) {
    while (parent[i] !== i) i = parent[i];
    return i;
  }
  for (let i = 0; i < tri.length; i += 3) {
    const a = find(tri[i]);
    parent[find(tri[i + 1])] = a;
    parent[find(tri[i + 2])] = a;
  }
  const cones = new Map<number, number[]>();
  for (let i = 0; i < p.count; i++) {
    const group = find(i),
      ids = cones.get(group) ?? [];
    ids.push(i);
    cones.set(group, ids);
  }
  const flow = new BufferAttribute(new Float32Array(4 * p.count), 4);
  for (const ids of cones.values()) {
    const lo = Math.min(...ids.map((i) => p.getY(i))),
      hi = Math.max(...ids.map((i) => p.getY(i)));
    const bed = lo === 0;
    const row = (i: number) => Math.round((5 * (p.getY(i) - lo)) / (hi - lo));
    const centre = Array.from({ length: 6 }, () => ({ x: 0, z: 0, n: 0 }));
    for (const i of ids) {
      const r = centre[row(i)];
      r.x += p.getX(i);
      r.z += p.getZ(i);
      r.n++;
    }
    const base = centre[0];
    const phase = hi * 7 + (base.x * 16 + base.z * 9) / base.n;
    for (const i of ids) {
      const r = centre[row(i)];
      flow.setXYZW(i, p.getX(i) - r.x / r.n, p.getZ(i) - r.z / r.n, bed ? -1 : row(i) / 5, phase);
    }
  }
  geometry.setAttribute('flow', flow);
}

const varying = `
varying vec4 burn;
varying vec2 crossSection;
`;
const rise = `
vec3 transformed=vec3(position);
float stage=flow.z;
float clock=getBatchingColor(getIndirectIndex(gl_DrawID)).a;
float seed=flow.w;
float lick=sin(7.*clock+seed-6.3*stage);
float gust=sin(11.*clock-11.7*stage+seed*1.92);
mat3 basis=mat3(modelViewMatrix*batchingMatrix);
vec2 axis=normalize(vec2(basis[0].x,basis[2].x));
vec2 wave=vec2(lick,cos(5.*clock+seed-7.9*stage));
if(stage<0.){
  // The coals nestle against the damaged surface, under the hot roots.
  transformed.xz*=.71;
  transformed.y=.111+(position.y-.111)*.52;
}else{
  float pulse=.19*lick+.13*gust;
  transformed.xz+=flow.xy*(pulse-.13);
  transformed.xz+=wave*stage*(.069+.047*stage)+.039*vec2(gust,-gust)*stage;
  transformed.y+=stage*(.084*sin(seed+5.*clock)+.098*lick+.043*gust);
}
crossSection=vec2(dot(flow.xy,axis),dot(flow.xy,vec2(-axis.y,axis.x)));
burn=vec4(stage,clock,seed,color.g);
`;
const heat = `
float height=burn.x;
float beat=burn.y;
float offset=burn.z;
float core=burn.w;
float u=crossSection.x;
float v=crossSection.y;
if(height<0.){
  // No solid orange rim hanging beyond a broken wall.
  float t=length(crossSection);
  outgoingLight=vec3(1.,.117,.004);
  diffuseColor.a=(1.-smoothstep(.105,.283,t))*(.47+.16*sin(6.*beat));
}else{
  float ripple=sin(14.*height-9.*beat+27.*u+offset);
  float swirl=sin(24.*height-16.*beat+offset+22.*v+3.*ripple);
  float width=mix(.165,.099,smoothstep(.08,.65,core));
  float shoulder=abs(u+.013*ripple*height)/(width*(1.-.78*height));
  float edge=1.-smoothstep(.32,1.17,shoulder);
  float fire=1.-height+.138*ripple+.063*swirl;
  float strength=clamp(.50*fire+.49*core+.24*edge,0.,1.);
  vec3 outer=mix(vec3(1.,.035,.001),vec3(1.,.36,.008),smoothstep(.22,.76,strength));
  outgoingLight=mix(outer,vec3(1.,.951,.373),smoothstep(.63,1.,strength));
  diffuseColor.a=(.29+.59*edge)*smoothstep(.018,.41,fire)*(.91+.09*swirl);
}
#include <opaque_fragment>
`;

// The fourth batch colour channel carries the phase of this fire at
// presentation time. Seeking, pausing and watching at different frame
// rates must show the same shape without a second animation clock.
export function flameMaterial(): MeshBasicMaterial {
  const material = new MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
  material.customProgramCacheKey = () => 'foundry-flame';
  material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'attribute vec4 flow;\n' +
      varying +
      shader.vertexShader
        .replace('#include <color_vertex>', 'vColor=vec4(1.);')
        .replace('#include <begin_vertex>', rise);
    shader.fragmentShader = varying + shader.fragmentShader.replace('#include <opaque_fragment>', heat);
  };
  return material;
}
