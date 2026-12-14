import { setWindmillRotor } from '../../src/rendering/foundry/windshaft.ts';
import { axleModel, cartLayout } from '../../src/rendering/foundry/rolling.ts';
import * as T from 'three';
import { PLAYABLE_MAPS } from '../../src/game/simulation/mapGeneration/playableMaps.ts';
import { decodeArtwork } from '../../src/rendering/foundry/decodeArtwork.ts';
import { finishTexture } from '../../src/rendering/foundry/finishTexture.ts';
import { applyFinish, shadePose } from '../../src/rendering/foundry/surfaceShader.ts';
import { artwork } from '../../src/rendering/foundry/artwork.ts';
import { setOarMatrix } from '../../src/rendering/foundry/rowing.ts';
import { shipSection } from '../../src/rendering/foundry/shipSection.ts';
import { inlet, wake } from './previewSea.mjs';
import { waterline } from './previewWave.mjs';
import { verge } from './verge.mjs';
import { land } from './previewLand.mjs';
import { terrace } from './previewShore.mjs';
import { vista } from './ridges.mjs';

export const keys = PLAYABLE_MAPS.map((map) => map.seed);
const { PI, sin, cos, hypot, abs } = Math;
const renderer = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(1584, 1440);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFShadowMap;
const material = new T.MeshLambertMaterial({ flatShading: true, vertexColors: true });
const grain = finishTexture();
material.onBeforeCompile = (shader) => applyFinish(shader, grain);
const figures = material.clone();
figures.onBeforeCompile = (shader) => {
  applyFinish(shader, grain);
  // Here the CPU already bent the vertices and computed their normals.
  shadePose(shader, false);
};

// Pose a still-life directly from the game's sampled joint rows. The human
// and horse rest meshes are never used unposed in a preview.
function illustrateMesh(key, tint, mounted) {
  const { geometry, rig } = decodeArtwork(artwork[key], artwork[key].close ? 'close' : undefined, key);
  const { color, position, joints, heraldry, ambient } = geometry.attributes;
  const dye = new T.Color(tint),
    base = new T.Color();
  const point = new T.Vector3(),
    moved = new T.Vector3(),
    target = new T.Vector3();
  const pose = mounted ? rig?.ride : rig?.idle;
  for (let i = 0; i < color.count; i++) {
    base.fromBufferAttribute(color, i).lerp(dye, heraldry.getX(i)).multiplyScalar(ambient.getX(i));
    color.setXYZ(i, base.r, base.g, base.b);
    if (pose) {
      point.fromBufferAttribute(position, i);
      target.setScalar(0);
      for (let j = 0; j < 2; j++) {
        const k = joints.getComponent(i, j) * 12;
        const row = (n) => pose[n] * point.x + pose[n + 1] * point.y + pose[n + 2] * point.z + pose[n + 3];
        moved.set(row(k), row(k + 4), row(k + 8));
        target.addScaledVector(moved, j === 0 ? 1 - joints.getZ(i) : joints.getZ(i));
      }
      position.setXYZ(i, target.x, target.y, target.z);
    }
  }
  geometry.computeVertexNormals();
  return geometry;
}
const geo = new Map();
const box = new T.BoxGeometry(1, 1, 1);

export function render(key) {
  // Three sorts opaque meshes by material. Sharing a lazy color cache
  // between maps made shadows depend on the order of the previous scenes.
  const flat = new Map();
  function paint(color) {
    if (!flat.has(color)) flat.set(color, new T.MeshLambertMaterial({ color, flatShading: true }));
    return flat.get(color);
  }
  const index = keys.indexOf(key);
  let seed = (index + 64) * 968;
  const rng = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const desert = key === 'arabia',
    forest = key === 'black-forest',
    island = key === 'islands';
  const port = key === 'coastal' || island;
  const arena = key === 'arena', fortress = key === 'fortress';
  const wild = key === 'nomad',
    ore = key === 'gold-rush';
  const standard = key === 'aoe2-prototype';
  const colors = [0x226cc0, 0xb13221, 0x1975bb, 0x208c91, 0x226db1, 0xc32728, 0x395b92, 0xbb3221, 0x2e7c75];
  const tint = colors[index];
  const scene = new T.Scene();
  scene.fog = new T.Fog(desert ? 0xffcf9a : forest ? 0xc4dee0 : 0xeadcc4, 19.6, 49.2);
  const camera = new T.PerspectiveCamera(33.5, 1.1, 0.1, 136);
  camera.position.set(0, 7.95, 19.5);
  camera.lookAt(0, 2.97, -0.21);
  const sun = new T.DirectionalLight(0xffdec1, 2.74);
  sun.position.set(9, 14, 7);
  if (island) {
    camera.position.set(0, 12.954, 17.601);
    camera.lookAt(0, 0.794, -0.669);
    sun.position.set(9, 12, 6);
    scene.fog.color.setHex(0xbce2ed);
    scene.fog.near = 20.3;
  } else if (port) {
    camera.position.set(0, 9.58, 19.392);
    camera.lookAt(0, 1.606, -0.021);
  } else if (arena) {
    camera.position.set(0, 14.042, 16.464);
    camera.lookAt(0, 1.018, 0.693);
    sun.position.set(9, 16, 6);
  } else if (fortress) {
    camera.position.set(0, 8.141, 18.728);
    camera.lookAt(0, 3.154, -0.092);
    sun.position.set(-12, 9, 7);
    sun.color.setHex(0xffce99);
    sun.intensity = 3.06;
    scene.fog.color.setHex(0xffcb9c);
  }
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 0.1, far: 44 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias = 0.013;
  sun.shadow.bias = -0.00016;
  sun.shadow.radius = 1.65;
  scene.add(sun, new T.HemisphereLight(0xcfeaff, 0xffdda5, 1.42));
  const release = [vista(scene, index, desert || fortress, island, desert)];
  const pads = [],
    path = [],
    plots = [],
    obstacles = [];
  const house = (id, x, z, width, yaw, h) => {
    const radius = width * 0.61;
    plots.push([id, x, z, width, yaw, h]);
    pads.push([x, z, radius, h]);
    obstacles.push([x, z, radius]);
  };
  if (standard) {
    house('town', -1.594, -0.34, 4.154, 0.38, 1.302);
    house('mill', 3.661, -1.68, 1.595, -0.489, 1.065);
    house('gable', -4.627, -2.31, 2.246, 0.49, 1.438);
    house('cottage', -5.024, 1.335, 1.949, 0.86, 1.098);
    house('farm', 3.736, 0.79, 2.094, -0.345, 0.751);
    house('watch', -2.817, -5.451, 1.391, 0.428, 2.377);
    pads.push([-2.098, 3.281, 1.495, 0.781]);
    path.push([-1.33, 0.67], [-0.483, 2.51], [-1.719, 4.39], [-1.04, 5.58], [-3.145, 9]);
  } else if (island) {
    house('lagoonHall', -4.41, -4.107, 3.764, 0.713, 1.091);
    house('lagoonHouse', -5.572, -1.726, 1.362, 0.212, 0.716);
    house('dock', -2.844, -0.883, 1.894, 0.544, 0.086);
    house('lagoonKeep', 4.627, -5.291, 3.119, -0.813, 1.141);
    house('tower', 2.561, -4.196, 0.992, -0.339, 0.757);
    house('lagoonHouse', 4.014, -2.081, 1.478, 0.427, 0.45);
    house('pine', 2.642, -6.17, 0.908, 0.31, 0.867);
    house('pine', 2.376, -5.321, 0.662, 0.986, 0.528);
    house('oak', -2.426, -3.144, 0.889, 0.317, 0.772);
  } else if (port) {
    house('town', -2.34, -3.47, 4.18, 0.42, 1.188);
    house('cottage', -4.82, -0.9, 1.9, 0.48, 0.723);
    house('watch', 4.235, -4.485, 1.544, -0.338, 0.987);
    house('dock', -2.2, -0.205, 2.412, 0.145, 0.089);
    house('croft', 0.782, -4.767, 1.711, -0.221, 0.733);
  } else if (arena) {
    // Arena protects an early woodline and leaves a way out of the ring.
    // Only the two shoulders of the entrance need large end posts.
    pads.push([0, 0, 5.1, 1.19]);
    house('town', -0.694, -0.817, 3.62, 0.529, 1.19);
    for (let i = 2; i <= 30; i++) {
      const a = i * PI / 16 + 0.218;
      const end = i === 2 || i === 30;
      const stone = end ? 'stonePier' : i % 4 === 0 ? 'stoneWall' : 'stonePlain';
      house(stone, sin(a) * 4.85, cos(a) * 4.85, end ? 1.06 : 1.001, a, 1.19);
    }
    for (const [x, z, w, id] of [
      [1.43, -2.86, 1.314, 'pine'], [2.37, -2.35, 1.23, 'elm'], [3.18, -1.75, 1.262, 'pine'],
      [1.93, -1.53, 1.206, 'oak'], [2.747, -0.643, 1.39, 'pine'], [3.54, -0.155, 1.03, 'birch'],
      [-3.342, -0.033, 1.107, 'berries'], [-3.092, 0.855, 1.156, 'berryTrail'],
      [-2.54, 1.572, 1.053, 'berryDome'], [2.873, 1.219, 1.266, 'gold'], [2.32, 1.878, 0.867, 'gold'],
    ]) house(id, x, z, w, x + z, 1.19);
    path.push([-0.14, 0.561], [0.092, 1.87], [1.158, 3.818], [0.883, 5.699], [2.443, 9]);
  } else if (fortress) {
    // Lead with the existing castle, set high enough to see the entire
    // facade from the road. The flank and the entrance stay below its eaves.
    house('keep', -1.092, -1.894, 5.512, 0.525, 2.314);
    house('watch', 4.244, -1.432, 1.813, -0.397, 1.992);
    house('tower', -5.128, -3.218, 1.827, 0.268, 2.017);
    const angle = 0.21;
    for (let k = -6; k <= 6; k++) {
      if (k === 2 || k === 3 || k === -4) continue;
      house(k % 3 === 0 ? 'stoneWall' : 'stonePlain', k * cos(angle), 2.258 - k * sin(angle), 1.03, angle, 1.05);
    }
    house('gate', 2.5 * cos(angle), 2.258 - 2.5 * sin(angle), 2.036, angle, 1.05);
    house('stonePier', -4 * cos(angle), 2.258 + 4 * sin(angle), 1.244, angle, 1.05);
    path.push([0.092, 0.241], [0.868, 1.625], [2.365, 1.726], [2.743, 2.581], [0.572, 3.97], [-0.824, 5.415], [-3.671, 9]);
  } else if (desert) {
    house('market', 0.278, -1.376, 4.076, -0.32, 1.273);
    house('cottage', -3.197, -0.301, 2.212, 0.63, 1.228);
    house('university', 3.477, -2.787, 2.889, -0.674, 1.223);
    house('tower', -2.823, -4.886, 1.998, 0.331, 1.967);
    path.push([0.12, -2], [-1.381, 1.732], [-1.097, 3.78], [0.28, 5.386], [3, 8]);
  } else if (ore) {
    house('mining', -1.617, 0.113, 3.629, 0.487, 1.61);
    house('tower', 1.754, -2.28, 2.169, -0.41, 2.003);
    house('cottage', -4.732, -2.297, 2.192, 0.216, 1.371);
    path.push([-2, 0], [-0.852, 2.18], [-1.9, 4.07], [-0.356, 6.1], [0.287, 9]);
  } else if (forest) {
    house('logging', -0.593, 0.327, 3.553, 0.312, 1.102);
    house('outpost', 1.732, -2.987, 1.819, -0.186, 1.644);
    house('cottage', -2.157, -2.614, 2.474, 0.15, 1.61);
    path.push([-0.093, 0.106], [-0.65, 1.773], [0.686, 4.653], [0.25, 5.559], [2, 9]);
  } else {
    pads.push([-1.725, 0.189, 2.574, 1.101]);
    path.push([-1, -7], [-0.534, -4.217], [-1.875, -0.125], [-1.37, 2.229], [-3.249, 4.236], [-3, 6.843]);
  }
  const { ground, level, pathWidth } = land(index, key, pads, path, standard || wild, desert, forest);
  scene.add(ground);
  function object(g, m, x, y, z, w, h, d, turn = 0) {
    const o = new T.Mesh(g, m);
    o.position.set(x, y, z);
    o.scale.set(w, h, d);
    o.rotation.y = turn;
    o.castShadow = true;
    o.receiveShadow = true;
    scene.add(o);
    return o;
  }
  function model(k, x, z, w, angle = 0, y = level(x, z), mounted = false) {
    const dye = island && x > 2 ? 0x254d99 : tint;
    const id = k + '-' + dye + '-' + mounted;
    if (!geo.has(id)) geo.set(id, illustrateMesh(k, dye, mounted));
    const size = artwork[k].size;
    const s = w / Math.max(size[0], size[2]);
    const m = object(geo.get(id), artwork[k].rig ? figures : material, x, y, z, s, s, s, angle);
    const centers = artwork[k].axles;
    if (centers) {
      for (const [i, { x: cross, z: along }] of centers.entries()) {
        const pair = axleModel(k, i);
        const span = Math.max(artwork[pair].size[0], artwork[pair].size[2]) * s;
        model(
          pair,
          x + s * (cross * cos(angle) + along * sin(angle)),
          z + s * (along * cos(angle) - cross * sin(angle)),
          span,
          angle,
          y,
        );
      }
    }
    if (k === 'cart') {
      const { across, along, lead } = cartLayout();
      const span = Math.max(artwork.dray.size[0], artwork.dray.size[2]) * s;
      model(
        'dray',
        x + s * ((lead - along) * sin(angle) - across * cos(angle)),
        z + s * ((lead - along) * cos(angle) + across * sin(angle)),
        span,
        angle,
        y,
      );
    }
    if (k === 'mill') {
      const sail = model('sails', x, z, w, angle, y);
      m.updateMatrix();
      sail.matrixAutoUpdate = false;
      setWindmillRotor(sail.matrix, m.matrix, 0.616, artwork.mill, artwork.sails);
    }
    return m;
  }
  for (const [id, x, z, w, yaw, h] of plots) {
    const placed = model(id, x, z, w, yaw, h - 0.036);
    if (['keep', 'town', 'lagoonHall', 'lagoonKeep', 'market', 'cottage', 'mill', 'gable', 'watch'].includes(id)) {
      terrace(placed, level, box, paint);
    }
  }
  if (fortress) {
    // Set each tread down into the hillside. Its front starts on the
    // threshold of the keep and the road turns at the foot of the stairs.
    for (let i = 0; i < 9; i++) {
      const offset = 2.364 + 0.19 * i;
      const top = 2.563 - 0.17 * i;
      object(box, paint(0xbba88e), -1.092 + sin(0.525) * offset, top - 0.82, -1.894 + cos(0.525) * offset,
        1.384, 1.64, 0.24, 0.525);
    }
  }
  const wakes = [];
  function sail(id, x, z, width, yaw) {
    const hull = shipSection(id);
    const scale = width / Math.max(artwork[id].size[0], artwork[id].size[2]);
    const boat = model(id, x, z, width, yaw, waterline - hull.draft * scale);
    if (id === 'longship') {
      boat.updateMatrix();
      for (const side of [-1, 1]) {
        const bank = model('oarBank', x, z, width, yaw, waterline);
        bank.matrixAutoUpdate = false;
        setOarMatrix(bank.matrix, boat.matrix, side, 0, 0);
      }
    }
    wakes.push(wake(boat, hull));
  }
  if (island) {
    sail('merchantCog', 0.367, 1.756, 4.018, -0.902);
    sail('ferry', 0.046, -5.96, 1.952, 0.674);
    sail('fishingBoat', 3.728, 0.575, 1.832, -0.481);
  } else if (port) {
    sail('longship', 1.28, 2.376, 3.751, -0.924);
    sail('fishingBoat', -3.815, 2.967, 1.541, 0.76);
  }
  if (ore) {
    for (const [deposit, x, z, w] of [
      ['gold', 2.42, 1.717, 2.07],
      ['goldVein', 3.734, 0.453, 1.877],
      ['goldLode', 0.927, 2.057, 1.541],
      ['gold', 3.231, 2.951, 1.427],
    ]) {
      const h = level(x, z);
      model(deposit, x, z, w, rng() * 3, h - 0.12);
      obstacles.push([x, z, w * 0.56]);
    }
  }
  if (wild) {
    model('cart', -2.197, -0.43, 2.485, 0.753);
    model('farmer', 0.211, 0.887, 1.167, -1.17);
    model('villager', -2.322, 1.673, 1.163, 0.943);
    model('farmer', -3.216, 0.973, 1.202, 0.719);
    obstacles.push([-2, 0, 2.506]);
  }
  if (arena) {
    model('farmer', -1.437, 1.995, 1.071, -1.123);
    model('villager', 1.458, 0.337, 1.094, 0.534);
    model('sheep', -1.933, 2.911, 0.845, 0.55);
    model('sheep', -0.632, 2.372, 0.816, 0.964);
    obstacles.push([-1.2, 2, 1.312], [1.45, 0.29, 0.84]);
  }
  if (!wild && !port) {
    const [x, z, angle] = {
      'black-forest': [0.392, 3.51, -0.697],
      arabia: [-0.824, 3.83, 0.858],
      'gold-rush': [-1.712, 3.83, 0.858],
      arena: [0.827, 3.027, -0.549],
      fortress: [0.182, 3.721, 0.813],
    }[key] ?? [-1.253, 3.83, 0.858];
    const y = level(x, z) + 0.022;
    if (desert) model('camel', x, z, 2.266, angle, y);
    else {
      model('horse', x, z, 1.976, angle, y);
      model(fortress ? 'knight' : 'guard', x + 0.071 * sin(angle), z + 0.071 * cos(angle), 1.224, angle, y + 0.179, true);
    }
    obstacles.push([x, z, 1.333]);
    if (!arena && !fortress) model('farmer', x - 0.973, z - 0.849, 1.058, angle + 0.418);
    if (standard) {
      model('sheep', x - 1.736, z - 0.334, 0.899, -0.664);
      obstacles.push([x - 1.736, z - 0.334, 0.563]);
    }
  }
  const meadow = (x, z, r) =>
    level(x, z) > 0.245 && pathWidth(x, z) > r + 0.414 && !obstacles.some(([a, b, s]) => hypot(a - x, b - z) < s + r * 0.716);
  for (let i = 0; i < (forest ? 914 : 411); i++) {
    const x = rng() * 21 - 10.5,
      z = rng() * 16 - 10.62;
    if (abs(x) < 4.15 && z > -4.8 && z < 4.41) continue;
    if (z < -6.861 || (z > 3 && abs(x) < 3.41)) continue;
    if (desert && rng() < 0.89) continue;
    const w = 0.51 + rng() * (forest ? 0.995 : 0.84);
    if (!meadow(x, z, w * 0.5)) continue;
    const id = desert ? 'birch' : forest || rng() < 0.43 ? 'pine' : rng() < 0.36 ? 'maple' : rng() < 0.43 ? 'oak' : 'elm';
    // Vary the canopy without drawing a new random number and moving the rest of the scene.
    const yaw = rng() * PI;
    const crown = id === 'pine' && yaw < 1.16 ? 'fir' : id === 'elm' && yaw > 1.85 ? 'cedar'
      : id === 'oak' && yaw < 1.17 ? 'linden' : id;
    model(crown, x, z, w, yaw, level(x, z) - 0.105);
    obstacles.push([x, z, w * 0.46]);
  }
  release.push(verge(scene, level, meadow, pathWidth, desert, forest, rng));
  release.push(inlet(scene, level, renderer, camera, wakes));
  renderer.render(scene, camera);
  let img;
  for (const quality of [0.919, 0.9, 0.879, 0.848, 0.816, 0.784, 0.745]) {
    img = renderer.domElement.toDataURL('image/webp', quality);
    if (img.length < (512 * 1024 * 4) / 3) break;
  }
  for (const dispose of release) dispose();
  for (const mat of flat.values()) mat.dispose();
  ground.geometry.dispose();
  ground.material.dispose();
  sun.shadow.dispose();
  return img;
}
