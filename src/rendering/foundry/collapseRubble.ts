import { BufferAttribute, BufferGeometry, Matrix4, Vector3 } from 'three';
import { hash01 } from '../../game/content/visualHash';
import type { ProjectedBuildingLossView } from '../../game/simulation/renderViewTypes';
import { smoothstep } from '../voxel/voxelMath';
import { markWeather } from './buildingWear';
import type { ModelBatch } from './ModelBatch';
import { SiteMesh } from './SiteMesh';
import { Finish } from './surfaceTypes';

interface Mix {
  timber: number;
  tile: number;
}

// Estimate from the surfaces that actually survived the siege. A scaffold
// contributes its posts, a roofless shell mostly its remaining stone.
export function salvage(geometry: BufferGeometry): Mix {
  const path = geometry.index!.array;
  const position = geometry.getAttribute('position');
  const finish = geometry.getAttribute('finish');
  const a = new Vector3(), b = new Vector3(), c = new Vector3();
  let timber = 0, tile = 0, stone = 0;
  for (let i = 0; i < path.length; i += 3) {
    a.fromBufferAttribute(position, path[i]);
    b.fromBufferAttribute(position, path[i + 1]).sub(a);
    c.fromBufferAttribute(position, path[i + 2]).sub(a);
    const area = b.cross(c).length();
    const surface = finish.getX(path[i]);
    if (surface === Finish.wood || surface === Finish.bark) timber += area;
    if (surface === Finish.roof) tile += area;
    if (surface === Finish.stone) stone += area;
  }
  const total = timber + tile + stone || 1;
  return { timber: timber / total, tile: tile / total };
}

type Random = () => number;

// Roughly rectangular cut stone with a missing corner, tapered shoulders
// and a sloping, split top. Its underside matters as it tumbles.
function chip(
  mesh: SiteMesh, rand: Random, x: number, z: number, w: number, d: number, h: number,
  colour: number, material: Finish = Finish.stone,
) {
  const first = mesh.surface.length;
  const a = rand() * Math.PI;
  const cos = Math.cos(a), sin = Math.sin(a);
  const points = [[-0.5, -0.32], [-0.48, 0.45], [0.2, 0.5], [0.5, 0.24], [0.46, -0.47], [-0.23, -0.5]];
  const slope = 0.4 * rand();
  for (const [u, v] of points) {
    const dx = (u * w * cos - v * d * sin) * (0.87 + 0.24 * rand());
    const dz = (u * w * sin + v * d * cos) * (0.87 + 0.24 * rand());
    mesh.corner(x + dx, -0.03, z + dz, colour, material, 0, 80);
    mesh.corner(x + dx * 0.92, h * (0.76 + slope * u + 0.13 * rand()), z + dz * 0.91, colour, material, 0, 176);
    mesh.corner(x + dx * 0.78, h * (0.92 + slope * u), z + dz * 0.75, colour, material, 0, 242);
  }
  for (let i = 0; i < points.length; i++) {
    const j = first + i * 3, k = first + ((i + 1) % points.length) * 3;
    mesh.quad(j, k, k + 1, j + 1);
    mesh.quad(j + 1, k + 1, k + 2, j + 2);
    if (i && i < points.length - 1) mesh.faces.push(first + 2, j + 2, k + 2, first, k, j);
  }
}

function joist(mesh: SiteMesh, rand: Random, height: number, width: number) {
  const end = 0.29 + 0.18 * rand();
  const colour = rand() < 0.5 ? 0x55331e : 0x35261c;
  mesh.beam([-0.47, 0.04, -0.09], [end, height, 0.13], width, 0.106, colour);
  // The far end split along the grain, exposing two fingers of pale sapwood.
  for (const side of [-1, 1]) {
    mesh.beam([end - 0.06, height, 0.113 + side * 0.036],
      [end + 0.04 + 0.09 * rand(), height + 0.03, 0.167 + side * 0.043], 0.036, 0.038, 0xad7745);
  }
}

const stone = [0x857565, 0x665447, 0x938772, 0x53483d, 0xa9957c];
function fragment(batch: ModelBatch, kind: 'bed' | 'splinters' | 'wood' | 'stone' | 'tile', seed: number) {
  const mesh = new SiteMesh(new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(), 3)));
  let n = 0;
  const rand = () => hash01(seed, ++n, 921);
  const shade = () => stone[Math.floor(rand() * stone.length)];
  if (kind === 'bed') {
    chip(mesh, rand, 0, 0, 0.84, 0.74, 0.054, 0x483728);
    for (let i = 0; i < 13; i++) {
      const a = i * 2.4;
      const r = (0.4 + rand() * 0.11) * Math.sqrt(i / 13);
      const w = 0.38 - 0.018 * i + rand() * 0.09;
      chip(mesh, rand, Math.cos(a) * r, Math.sin(a) * r, w, w * 0.82,
        w * (0.44 + rand() * 0.22), i % 4 ? shade() : 0x40332a);
    }
  } else if (kind === 'splinters') {
    // Charred wall boards come down in courses. A crosspiece breaks the
    // grain of the stack. Loose ends fall to either side, at ground level.
    const timber = [0x4f3322, 0x765037, 0x35251e, 0x674129, 0x875637];
    for (let j = -2; j <= 2; j++) {
      const z = j * 0.151, lean = (rand() - 0.5) * 0.13;
      mesh.beam([-0.52 + 0.32 * rand(), 0.05, z - lean], [0.24 + 0.29 * rand(), 0.10 + 0.07 * rand(), z + lean],
        0.157 + rand() * 0.04, 0.113, timber[j + 2]);
    }
    mesh.beam([-0.27, 0.05, -0.43], [0.04 + rand() * 0.28, 0.23, 0.32], 0.157, 0.089, 0x4d2e19);
    for (let j = 0; j < 7; j++) {
      const x = 0.88 * (rand() - 0.5), z = (j % 2 ? 1 : -1) * (0.24 + 0.21 * rand());
      mesh.beam([x, 0.02, z], [x * 0.49, 0.05 + rand() * 0.14, z * 0.54], 0.037 + 0.05 * rand(), 0.053,
        j % 3 ? 0x3c2618 : 0x9f744f);
    }
  } else if (kind === 'wood') {
    joist(mesh, rand, 0.18, 0.132);
    mesh.beam([0.2, 0.03, -0.38], [-0.29, 0.1, 0.22], 0.09, 0.07, 0x774527);
  } else if (kind === 'tile') {
    chip(mesh, rand, 0, 0, 0.38, 0.32, 0.094, 0x9f4b2c, Finish.roof);
    chip(mesh, rand, 0.18, -0.07, 0.26, 0.24, 0.14, 0xb9673a, Finish.roof);
  } else {
    chip(mesh, rand, -0.09, -0.02, 0.41 + 0.12 * rand(), 0.32, 0.24, shade());
    chip(mesh, rand, 0.22, 0.13, 0.35, 0.28, 0.16, shade());
  }
  mesh.write();
  markWeather(mesh.source, true);
  return batch.section(mesh.source);
}

function fragments(batch: ModelBatch) {
  const cuts = (kind: Parameters<typeof fragment>[1]) =>
    Array.from({ length: 4 }, (_, n) => fragment(batch, kind, n + 93));
  return { bed: cuts('bed'), splinters: cuts('splinters'), wood: cuts('wood'), stone: cuts('stone'), tile: cuts('tile') };
}

const banks = new WeakMap<ModelBatch, ReturnType<typeof fragments>>();
const pose = new Matrix4();
const roll = new Matrix4();
const scale = new Vector3();

// Pack smaller fragments under each fall. Sections hit the ground in a
// wave from the struck side. The larger stones and spars kick out of the
// dust on a ballistic arc and lose most of their speed at the first bounce.
export function drawRubble(
  batch: ModelBatch, loss: ProjectedBuildingLossView, mix: Mix, seconds: number, dye: number,
) {
  let bank = banks.get(batch);
  if (!bank) banks.set(batch, (bank = fragments(batch)));
  if (seconds < 0.44) return;
  const { x, y, footprintWidth: w, footprintHeight: d, buildProgress } = loss.building;
  const nx = Math.min(6, Math.ceil(w * 1.2)), nz = Math.min(6, Math.ceil(d * 1.2));
  const size = Math.min(w / nx, d / nz);
  const px = loss.push?.x ?? 0, pz = loss.push?.y ?? 0;
  const progress = Math.sqrt(buildProgress ?? 1);
  // Stratify the mix over the lot. Independent tosses can turn a mostly
  // wooden house into stone when there are only four or nine piles.
  // Seven is coprime to every grid dimension above, so each rank occurs once.
  const count = nx * nz;
  const offset = Math.floor(hash01(x, y, 561) * count);
  for (let i = 0; i < count; i++) {
    const rand = (salt: number) => hash01(x, y, 621 + i * 17 + salt);
    if (rand(0) > 0.28 + progress) continue;
    const u = (i % nx + 0.24 + 0.52 * rand(1)) / nx - 0.5;
    const v = (Math.floor(i / nx) + 0.24 + 0.52 * rand(2)) / nz - 0.5;
    const across = Math.max(0, 0.5 + px * u + pz * v);
    const age = seconds - (0.44 + 0.08 * across + 0.093 * rand(3));
    if (age <= 0) continue;
    const cx = x + w * (0.5 + u), cz = y + d * (0.5 + v);
    const angle = rand(4) * Math.PI * 2;
    const width = size * (0.9 + 0.33 * rand(5));
    const depth = size * (0.76 + 0.52 * rand(6));
    const edge = smoothstep((Math.hypot(u, v) - 0.21) / 0.33);
    const height = (0.93 + 0.2 * rand(7) - 0.62 * edge) * (0.54 + progress * 0.46);
    const sink = 0.56 * smoothstep((seconds - 1.27 - rand(8) * 0.16) / 0.35);
    const bottom = -0.31 * (1 - smoothstep(age / 0.145)) - sink;
    pose.makeRotationY(angle).scale(scale.set(width, height, depth)).setPosition(cx, bottom, cz);
    const rank = ((7 * i + offset) % count + 0.5) / count;
    const bed = rank < mix.timber ? bank.splinters : bank.bed;
    bed[Math.floor(rand(14) * 4)](pose, dye);

    const material = 1 - rank;
    const kind = material < mix.timber ? 'wood' : material < mix.timber + mix.tile ? 'tile' : 'stone';
    const flight = 0.19 + 0.13 * rand(10);
    const phase = Math.min(1, age / flight);
    const after = age - flight;
    const loft = 8 * (after <= 0 ? age * -after : Math.max(0, after * (flight * 0.31 - after)));
    const drift = size * (phase - 0.67) * 0.46;
    const turn = (1 - phase) * (rand(11) - 0.5) * 4;
    pose.makeRotationY(angle + phase).multiply(roll.makeRotationZ(turn)).scale(scale.set(size, height, size));
    pose.setPosition(cx + drift * Math.cos(angle), bottom + 0.134 * height + loft, cz + drift * Math.sin(angle));
    bank[kind][Math.floor(rand(12) * 4)](pose, dye);
  }
}
