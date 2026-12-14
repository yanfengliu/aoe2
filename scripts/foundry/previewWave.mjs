import * as T from 'three';
import { strata } from './previewLight.mjs';

export const waterline = 0.016;

export function mirrorView(eye) {
  const camera = eye.clone();
  const up = new T.Vector3(0, 1, 0);
  const direction = eye.getWorldDirection(new T.Vector3()).reflect(up);
  eye.getWorldPosition(camera.position);
  camera.position.y = 2 * waterline - camera.position.y;
  // Preserve handedness by flipping the image vertically. Project each
  // point through this very camera when sampling, including the flip.
  camera.up.copy(up).applyQuaternion(eye.getWorldQuaternion(new T.Quaternion())).reflect(up).negate();
  camera.lookAt(camera.position.clone().add(direction));
  camera.updateMatrixWorld();
  const transform = new T.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  return { camera, transform };
}

export function surfaceDepth(x, z, bed, energy = 1) {
  const depth = Math.max(0, waterline - bed);
  const swell =
    Math.sin(z * 4.09 + x * 1.33) * 0.0113 +
    Math.cos(z * 5.11 - x * 2.88) * 0.0076 +
    Math.sin(z * 7.99 + x * 2.14) * 0.0049;
  return { depth, height: waterline + swell * energy * T.MathUtils.smoothstep(depth, 0, 0.52) };
}

function photograph(renderer, scene, camera, side) {
  const size = renderer.getDrawingBufferSize(new T.Vector2());
  const target = new T.WebGLRenderTarget(size.x, size.y, { type: T.HalfFloatType });
  const oldTarget = renderer.getRenderTarget();
  const oldPlanes = renderer.clippingPlanes;
  try {
    renderer.setRenderTarget(target);
    renderer.clippingPlanes = [new T.Plane(new T.Vector3(0, side, 0), -side * waterline)];
    renderer.render(scene, camera);
    return target;
  } catch (error) {
    target.dispose();
    throw error;
  } finally {
    renderer.clippingPlanes = oldPlanes;
    renderer.setRenderTarget(oldTarget);
  }
}

// Only the offline illustration pays for these two extra views. Render
// once below the waterline for the bed and once above it in the mirror.
// Both lookups and blending happen in linear light.
export function waterFinish(renderer, scene, eye, wakes) {
  const { camera, transform } = mirrorView(eye);
  const reflection = photograph(renderer, scene, camera, 1);
  const transmission = photograph(renderer, scene, eye, -1);
  const finish = new T.MeshLambertMaterial({ color: 0x13738a });
  finish.defines = { VESSELS: wakes.length };
  finish.onBeforeCompile = (shader) => {
    shader.uniforms.keels = { value: wakes.map((w) => w.keel) };
    shader.uniforms.headings = { value: wakes.map((w) => w.heading) };
    shader.uniforms.mirror = { value: reflection.texture };
    shader.uniforms.bed = { value: transmission.texture };
    shader.uniforms.projectMirror = { value: transform };
    shader.uniforms.mirrorHeight = { value: waterline };
    shader.vertexShader =
      `
      attribute float depth, exposure;
      varying vec4 basin;
      varying vec4 mirrorPoint;
      varying vec4 bedPoint;
      uniform mat4 projectMirror;
      uniform float mirrorHeight;
    ` +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `
      #include <project_vertex>
      basin=vec4(position.xz,depth,exposure);
      mirrorPoint=projectMirror * vec4(position.x,mirrorHeight,position.z,1.);
      bedPoint=gl_Position;
    `,
      );
    shader.fragmentShader =
      `
      varying vec4 basin;
      varying vec4 mirrorPoint;
      varying vec4 bedPoint;
      ${strata}
      #if VESSELS > 0
      uniform vec4 keels[VESSELS];
      uniform vec2 headings[VESSELS];
      #endif
      uniform sampler2D mirror;
      uniform sampler2D bed;
      vec2 projectBasin(vec4 p, vec2 offset) {
        return clamp(.5+.5*p.xy/p.w+offset,.001,.999);
      }
      // Filter short ripples once a pixel covers most of a crest.
      vec2 ripple(vec2 p, vec2 k, float steepness, float shift) {
        float phase = dot(p,k)+shift;
        float slope = cos(phase) * (1.-smoothstep(1.,3.1,fwidth(phase)));
        return normalize(k) * slope * steepness;
      }
    ` + shader.fragmentShader.replace('#include <opaque_fragment>', waterLight);
  };
  return {
    finish,
    release() {
      finish.dispose();
      reflection.dispose();
      transmission.dispose();
    },
  };
}

const waterLight = `
  vec2 p = basin.xy;
  float d = max(0.,basin.z);
  float fetch = .25+.75*smoothstep(.0,.52,d);
  float shelter=basin.w;
  float wind = sin(dot(p,vec2(1.11,.214)))+cos(dot(p,vec2(-.431,1.38)));
  vec2 slopes = ripple(p,vec2(1.33,4.09),.048,0.)
    +ripple(p,vec2(-2.88,5.11),.045,1.571)
    +ripple(p,vec2(2.14,7.99),.041,0.);
  vec2 swash = p+.032*vec2(sin(p.y*4.-p.x),cos(p.x*2.+p.y*3.));
  slopes *= shelter;
  slopes += mix(.56,1.,shelter)*(.79+.16*wind) * (
      ripple(swash,vec2(5.35,23.77),.046,wind)
    + ripple(swash,vec2(-9.14,32.9),.039,2.32)
    + ripple(swash,vec2(3.39,58.8),.027,-1.93*wind)
    + ripple(swash,vec2(-21.83,72.91),.026,1.)
    + ripple(swash,vec2(51.52,94.23),.021,3.07)
    + ripple(swash,vec2(26.17,177.31),.018,wind)
    + ripple(swash,vec2(37.21,-8.49),.034,wind)
    + ripple(swash,vec2(71.4,27.5),.029,-2.*wind)
    + ripple(swash,vec2(174.17,-63.39),.022,wind)
    + ripple(p,vec2(78.71,-156.1),.018,3.*wind));
  // Short, disordered ripples. Fade out before the surface grain
  // falls below a pixel and aliasing turns it into parallel lines.
  vec2 whorl=swash*vec2(63.,46.);
  float footprint=length(fwidth(whorl));
  float veil=1.-smoothstep(.67,1.95,footprint);
  vec2 capillary=(vec2(mist(whorl),mist(whorl.yx+9.57))-.5)*.226*veil;
  slopes+=capillary*(.59+.23*wind+.29*shelter);
  float trail=0.,foam=0.,contact=0.;
  #if VESSELS > 0
  for(int i=0;i<VESSELS;i++) {
    vec4 hull=keels[i];
    vec2 axis=headings[i];
    vec2 along=(p-hull.xy)/hull.z;
    vec2 transverse=vec2(axis.y,-axis.x);
    float side=dot(transverse,along);
    float ahead=dot(axis,along);
    float beam=hull.w/hull.z;
    float lift=length(vec2(ahead*2.,side/beam));
    contact+=1.-smoothstep(.75,1.32,lift);
    float astern=.5-ahead;
    float shoulder=1.-smoothstep(.24,.65,astern);
    float path=(beam+.023*shoulder)*sqrt(1.-pow(clamp(1.-astern*2.85,0.,1.),2.))+.24*max(0.,astern-.46);
    float eddy=sin(24.*astern+51.*side+wind)+sin(35.*side-42.*astern);
    float rt=abs(side)-path+.005*eddy+.093*slopes.x;
    float reach=smoothstep(-.032,.08,astern)*(1.-smoothstep(.25,1.64,astern));
    float wing=reach*exp(-abs(rt)/(.016+max(0.,astern)*.021+.008*shoulder));
    float churn=smoothstep(.72,1.03,astern)*(1.-smoothstep(1.,2.,astern))*(1.-smoothstep(0.,.19,abs(side)));
    float bubbles=smoothstep(-.1,.14,slopes.y+capillary.x+capillary.y+.041*eddy+.24*(mist(p*35.)-.5));
    foam+=wing*((.73+.41*shoulder)*bubbles*bubbles+.04*shoulder)+.24*churn*bubbles*bubbles;
    trail+=.36*churn+wing*(.48+.22*eddy);
    slopes+=.14*wing*sin(88.*rt+.32*eddy)*(sign(side)*transverse+.3*axis);
  }
  #endif
  slopes *= fetch;
  vec3 n = normalize(vec3(-slopes.x,1.,-slopes.y));
  vec3 toEye=normalize(cameraPosition-vec3(p.x,.016,p.y));
  float incidence=clamp(dot(toEye,n),.0,1.);
  float fresnel=.038+.962*pow(1.-incidence,5.);
  vec3 reflected=texture2D(mirror,projectBasin(mirrorPoint,slopes*vec2(.104,-.26))).rgb;
  vec3 gravel=texture2D(bed,projectBasin(bedPoint,slopes*min(d,.34)*vec2(.29,.14))).rgb;
  float distanceInWater = d / sqrt(1.-.56*(1.-incidence*incidence));
  vec3 through=exp(-distanceInWater*vec3(5.2,2.42,1.95));
  vec3 volume=outgoingLight*mix(vec3(1.42,1.09,.71),vec3(.64,.53,.57),smoothstep(.21,1.93,d));
  float lightShaft = sin(20.*swash.x+sin(swash.y*31.))+cos(27.*swash.y+sin(swash.x*28.));
  gravel *= 1.+.26*fetch*pow(1.-abs(lightShaft)*.5,6.);
  vec3 body = mix(volume,gravel,through);
  vec3 ray=reflect(-toEye,n);
  // A bright patch of sky facing the camera contributes only on
  // facets that turn the viewing ray towards it.
  float cone=clamp(dot(ray,normalize(vec3(.22,.415,-1.))),.0,1.);
  float skim=pow(cone,185.);
  vec3 sky=mix(vec3(.32,.53,.66),vec3(1.,.94,.82),pow(max(0.,1.-max(0.,ray.y)),3.));
  float wavelets=mix(.24,.47,smoothstep(.09,.92,d));
  vec3 returnLight=reflected+sky*wavelets*(.34+wind*.11);
  float glare=(pow(cone,1500.)*.67+.043*skim)*mix(.49,1.,shelter);
  outgoingLight=mix(body,returnLight,fresnel)+vec3(1.,.92,.7)*glare*fetch;
  outgoingLight=mix(outgoingLight,vec3(.12,.38,.42),.37*min(1.,trail));
  outgoingLight=mix(outgoingLight,vec3(.82,.91,.79),min(.7,foam)*smoothstep(.035,.20,d));
  outgoingLight*=1.-.33*min(1.,contact);
  #include <opaque_fragment>
`;
