import * as T from 'three';
import { noise, strata } from './previewLight.mjs';

// The same skydome is visible from the real and reflected cameras.
// Work in viewing directions so that the sun stays in place when the
// view moves, and illuminate the thin clouds from the horizon.
function sky(warm, seed) {
  const mesh = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      depthWrite: false,
      depthTest: false,
      uniforms: {
        zenith: { value: new T.Color(warm ? 0x768caa : 0x6898bc) },
        horizon: { value: new T.Color(warm ? 0xffcf8e : 0xffe3b4) },
        looking: { value: new T.Matrix4() },
        season: { value: seed * 0.813 },
      },
      vertexShader: `
     varying vec3 direction;
     uniform mat4 looking;
     void main(){
       gl_Position=vec4(position.xy,.9999,1.);
       direction=(looking*gl_Position).xyz;
     }
   `,
      fragmentShader:
        strata +
        `
     varying vec3 direction;
     uniform vec3 zenith,horizon;
     uniform float season;
     void main(){
       vec3 eye=normalize(direction);
       float t=smoothstep(-.123,.083,eye.y);
       vec3 haze=mix(horizon,zenith,pow(t,.77));
       vec2 coord=(eye.xz/max(.037,eye.y+.184)+season)*2.89;
       coord.y*=.59;
       float curl=mist(coord*2.);
       float cloud=.47*mist(coord+curl*.51)+.23*curl+.16*mist(coord*5.7)+.092*mist(coord*14.)+.048*mist(coord*42.);
       float ratio=smoothstep(.446,.691,cloud)*smoothstep(-.123,-.066,eye.y);
       vec3 fill=mix(vec3(1.,.844,.659),vec3(.56,.582,.61),smoothstep(.59,.88,cloud));
       haze=mix(haze,fill,ratio*.74);
       float solar=distance(eye,normalize(vec3(.161,-.034,-1.)));
       float ring=exp(-solar*15.);
       haze+=vec3(1.,.591,.22)*(.64*ring+.215*exp(-5.07*solar));
       haze=mix(haze,vec3(1.62,1.327,.971),1.-smoothstep(.011,.0123,solar));
       gl_FragColor=vec4(haze,1.);
       #include <colorspace_fragment>
     }
   `,
    }),
  );
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;
  mesh.onBeforeRender = (_renderer, _scene, camera) => {
    mesh.material.uniforms.looking.value.extractRotation(camera.matrixWorld).multiply(camera.projectionMatrixInverse);
    mesh.material.uniformsNeedUpdate = true;
  };
  return mesh;
}

// Build a ribbon of relief with a crest, eroded gullies running down
// the face and a foothill. Successive ribbons overlap in depth.
function mountain(index, seed, desert, island) {
  const origin = (island ? -36.1 : -21.6) + index * 6.09;
  const peak = [6.85, 5.39, 3.52][index];
  const salt = seed + 217 * index + 49;
  const width = 54,
    length = 11;
  const g = new T.PlaneGeometry(width, length, 574, 94).rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  const heights = new T.Color();
  const colors = new Float32Array(3 * p.count);
  const high = new T.Color(desert ? 0xb56c41 : 0x8b8e94);
  const low = new T.Color(desert ? 0x935836 : [0x47556a, 0x345161, 0x284d3d][index]);
  const snow = new T.Color(0xfaeee3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i);
    const stretch = x + noise(x * 0.24, z * 0.23, salt) * 0.97 + 0.43 * z;
    const twist = z + noise(x * 0.39, z * 0.057, salt) * 0.798;
    const u = Math.abs(twist + 0.868);
    const taper = 1 - T.MathUtils.smoothstep(u, 0.01, 6.09);
    const crest =
      peak + 1.99 * noise(x * 0.212, 3, salt) + 1.183 * noise(x * 0.497, 7, salt) - 0.976 * Math.exp(-0.107 * x * x);
    const crease = (freq, weight) => Math.abs(noise(stretch * freq, twist * freq * 0.461, salt)) * weight;
    const teeth =
      crease(0.417, 1.68) + crease(1.127, 0.63) + crease(2.77, 0.395) + crease(5.77, 0.216) + crease(12.9, 0.069);
    const y = (crest + 2.68 - teeth) * taper - 1.934;
    p.setXYZ(i, x, island ? y * 0.42 - 0.28 : y, z + origin);
  }
  g.computeVertexNormals();
  const n = g.attributes.normal;
  const smooth = T.MathUtils.smoothstep;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i);
    const vein = noise(x * 2.43, z * 1.84, salt);
    const facet = noise(x * 10.87, z * 9.17, salt);
    heights.copy(low).lerp(high, smooth(y + vein, 2.35, 6.8));
    const frost = smooth(y + n.getY(i) * 1.93 + vein * 0.62 + facet * 0.45, 6.57, 7.82);
    if (!desert && !island) heights.lerp(snow, frost);
    heights.multiplyScalar(0.816 + 0.115 * vein + 0.097 * facet);
    heights.toArray(colors, 3 * i);
  }
  g.setAttribute('color', new T.BufferAttribute(colors, 3));
  return new T.Mesh(g, new T.MeshLambertMaterial({ vertexColors: true }));
}

// The most distant tree is only a few pixels tall in the finished
// painting. Put the forest directly on the front slope and let the
// crowns break its silhouette against the next band.
function timberline(mountains, seed) {
  const surface = mountains.geometry;
  const points = surface.getAttribute('position');
  const normal = surface.getAttribute('normal');
  const needles = [],
    colors = [];
  const tint = new T.Color();
  const point = (x, y, z, light) => {
    needles.push(x, y, z);
    colors.push(tint.r * light, tint.g * light, tint.b * light);
  };
  for (let i = 0; i < points.count; i++) {
    const x = points.getX(i),
      y = points.getY(i),
      z = points.getZ(i);
    if (Math.abs(x) > 15 || z < -10.96 || y < 0.14 || normal.getY(i) < 0.12) continue;
    const p = noise(9.34 * x, 8.07 * z, seed);
    const brush = noise(x * 0.811, z * 0.64, seed + 6);
    if (p + brush * 0.85 < -0.36) continue;
    const h = (0.17 + 0.122 * p + 0.097 * brush) * 1.47;
    tint.setHex(brush > 0.27 ? 0x40573b : p < -0.12 ? 0x1f3733 : 0x274439);
    const u = x + 0.036 * p,
      v = z + 0.019 * brush;
    const floor = y - 0.074;
    for (let layer = 0; layer < 3; layer++) {
      const height = floor + h * (layer * 0.219);
      const width = h * (0.223 - 0.047 * layer);
      for (let wedge = 0; wedge < 4; wedge++) {
        const a = wedge * 1.571 + 1.154 * p + layer;
        const b = a + 1.571;
        point(u + width * Math.cos(b), height, v + width * Math.sin(b), 0.64);
        point(u + width * Math.cos(a), height, v + width * Math.sin(a), 0.76);
        point(u, height + h * 0.619, v, 1.4);
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(needles, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  return new T.Mesh(g, new T.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: T.DoubleSide }));
}

export function vista(scene, seed, warm, island, desert) {
  const elements = [sky(warm, seed)];
  for (let band = 0; band < 3; band++) elements.push(mountain(band, seed, desert, island));
  if (!desert && !island) elements.push(timberline(elements[3], seed));
  scene.add(...elements);
  return () => {
    for (const mesh of elements) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  };
}
