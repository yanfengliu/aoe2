import * as T from 'three';
import { noise, strata } from './previewLight.mjs';

const { sin, cos, abs, max, min, hypot } = Math;
const ramp = (x) => min(1, max(0, x));
const blend = (x, a, b, t) => a + (b - a) * ramp(x / t);

export function land(seed, key, pads, stops, river, desert, forest) {
  function level(x, z) {
    const ridge =
      sin(x * 0.65 + z * 0.28 + seed) * 0.26 + cos(z * 0.77 + seed) * 0.181 + cos(x * 0.39) * 0.37 - 0.078 * z + 0.51;
    let ground = ridge + 0.16 * sin(x * 1.4 + z * 0.93);
    if (key === 'islands') {
      // Keep navigable water visible between the two starting shores.
      const west = 1.873 - hypot((x + 4.851) * 1.17, z + 3.025) * 0.435;
      const east = 1.632 - hypot((x - 4.67) * 1.18, z + 4.969) * 0.437;
      ground = max(west, east) + ridge * 0.113 - 0.181;
    } else if (key === 'coastal') {
      ground = min(ground + 0.5, 1.1 - 0.385 * (z + 1.35) - x * 0.103);
    } else if (river) {
      const path = 1.846 - z * 0.363 + sin(z * 0.684 + seed) * 0.95;
      ground = min(ground, (abs(x - path) - 0.975) * 0.736);
    } else ground += 0.764;
    ground += 0.088 * noise(x * 2.1, z * 2.1, seed) + 0.021 * noise(x * 9.07, z * 9.07, seed);
    for (const [cx, cz, rad, h] of pads) {
      const t = hypot(x - cx, z - cz) - rad;
      if (t < 1.4) ground = blend(t, h, ground, 1.4);
    }
    return ground;
  }
  const pathWidth = (x, z) => {
    let distance = 99;
    for (let i = 1; i < stops.length; i++) {
      const [a, b] = stops[i - 1],
        [u, v] = stops[i];
      const vx = u - a,
        vz = v - b;
      const t = ramp(((x - a) * vx + (z - b) * vz) / (vx * vx + vz * vz));
      distance = min(distance, hypot(x - a - t * vx, z - b - t * vz));
    }
    return distance;
  };

  const shape = new T.PlaneGeometry(37, 34, 446, 408).rotateX(-Math.PI / 2).translate(0, 0, -4);
  const pos = shape.getAttribute('position');
  for (let i = 0; i < pos.count; i++) pos.setY(i, level(pos.getX(i), pos.getZ(i)));
  shape.computeVertexNormals();
  const normal = shape.getAttribute('normal');
  const colors = new Float32Array(pos.count * 3);
  const color = new T.Color();
  const tint = (a, b, c) => new T.Color(desert ? a : forest ? b : c);
  const turf = tint(0xc19561, 0x4e663c, 0x788545);
  const sunny = tint(0xf7d99f, 0xa2a153, 0xc6b969);
  const shadow = tint(0x996947, 0x293e36, 0x345636);
  const path = tint(0xe2ba81, 0xa78b65, 0xc3a474);
  const stone = tint(0xad7554, 0x727162, 0x827b64);
  const sand = tint(0xeacb99, 0xb4aa82, 0xd4bd8a);
  const wet = new T.Color(0x918467);
  const smooth = T.MathUtils.smoothstep;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      z = pos.getZ(i),
      y = pos.getY(i);
    const fine = noise(x * 7.17, z * 7.17, seed);
    const mid = noise(x * 1.917, z * 1.917, seed);
    const v = mid * 0.55 + noise(x * 0.554, z * 0.554, seed) * 0.81 + fine * 0.23;
    color.copy(turf).lerp(v > 0 ? sunny : shadow, ramp(abs(v) * 0.77));
    const slope = 1 - normal.getY(i);
    const foot = pathWidth(x, z);
    const verge = foot + 0.115 * mid + 0.071 * fine;
    color.lerp(path, 1 - smooth(verge, 0.25, 0.54));
    color.lerp(stone, smooth(slope + 0.062 * mid, 0.079, 0.225));
    const bank = y + 0.064 * mid + 0.036 * fine;
    color.lerp(sand, 1 - smooth(bank, 0.081, 0.298));
    color.lerp(wet, 1 - smooth(bank, -0.031, 0.068));
    if (y < -0.025) color.lerp(sand, 0.51 + 0.26 * mid);
    const rut = 1 - smooth(abs(foot - 0.217), 0.017, 0.058);
    color.multiplyScalar(1 + 0.123 * fine + 0.082 * mid - 0.139 * rut).toArray(colors, 3 * i);
  }

  shape.setAttribute('color', new T.BufferAttribute(colors, 3));
  const surface = new T.MeshLambertMaterial({ vertexColors: true });
  surface.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec3 soil;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      soil=position;
    `,
      );
    shader.fragmentShader =
      'varying vec3 soil;\n' +
      strata +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      vec2 site=soil.xz+soil.y*vec2(.53,.33);
      float micro=mist(91.*site);
      float grass=mist(vec2(147.,35.)*site+micro*.5);
      float fleck=mist(site*36.);
      float grainy=1.-smoothstep(.02,.09,length(fwidth(site)));
      float farDetail=mix(1.,.61+.48*micro+.29*grass+.15*fleck,grainy);
      diffuseColor.rgb*=farDetail*(.77+.21*mist(7.*site)+.25*mist(19.*site));
      diffuseColor.rgb+=vec3(.12,.095,.046)*grainy*smoothstep(.76,1.,grass*fleck);
    `,
      );
  };
  const ground = new T.Mesh(shape, surface);
  ground.receiveShadow = true;
  ground.castShadow = true;
  return { ground, level, pathWidth };
}
