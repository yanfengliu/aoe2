// Turn each weapon as a single rigid object, including its fittings. The
// two blades spin about local Z. A flame travels along local +Z instead.
import type { GeometryResourceV1 } from 'voxel/core';
import { shade } from './aoeVoxelRecipeTypes';
import { facetedGeometry } from './aoeVoxelTerrainFacets';

export const AXE_KEY = 'aoe2:geometry:axe';
export const SCIMITAR_KEY = 'aoe2:geometry:scimitar';
export const FLAME_KEY = 'aoe2:geometry:flame';

type Triple = readonly [number, number, number];

class PaintedMesh {
  private readonly vertices: Triple[] = [];
  private readonly faces: Triple[] = [];
  private readonly colors: number[] = [];

  point(x: number, y: number, z: number) {
    return this.vertices.push([.5 + x, .5 + y, .5 + z]) - 1;
  }

  face(a: number, b: number, c: number, ca: number, cb = ca, cc = ca) {
    this.faces.push([a, b, c]);
    for (const tint of [ca, cb, cc]) this.colors.push(tint >> 16, (tint >> 8) & 255, tint & 255);
  }

  cap(ring: number[], point: number, tint: number, tip = tint) {
    ring.forEach((a, i) => this.face(a, ring[(i + 1) % ring.length], point, tint, tint, tip));
  }

  join(from: number[], to: number[], colors: number[], next = colors) {
    from.forEach((a, i) => {
      const j = (i + 1) % from.length;
      this.face(a, from[j], to[i], colors[i], colors[i], next[i]);
      this.face(to[i], from[j], to[j], next[i], colors[i], next[i]);
    });
  }

  geometry(key: string): GeometryResourceV1 {
    return { ...facetedGeometry(key, this.vertices, this.faces), colors: new Uint8Array(this.colors) };
  }
}

// A bent wooden handle or metal fitting. Colour the six planes separately
// to keep a bright rim and a dark side readable at a few pixels across.
type Band = [along: number, offset: number, radius: number, color: number];
function grip(mesh: PaintedMesh, rows: Band[], horizontal = false) {
  const point = (y: number, x: number, z: number) => horizontal ? mesh.point(y, x, z) : mesh.point(x, y, z);
  const light = [1.15, 1.4, .82, .49, .67, 1];
  let previous: number[] = [];
  for (const [y, x, r, color] of rows) {
    const ring = light.map((_, i) => point(y, x + r * Math.cos(i * Math.PI / 3), r * Math.sin(i * Math.PI / 3)));
    if (previous.length) mesh.join(previous, ring, light.map(k => shade(color, k)));
    else mesh.cap(ring, point(y, x, 0), color);
    previous = ring;
  }
  const [y, x, , color] = rows[rows.length - 1];
  mesh.cap(previous, point(y, x, 0), color);
}

// A polished bevel along the cutting edge, the darker body of the blade,
// then a narrow ground spine. Each section has a back and a front face.
type Section = [y: number, edge: number, back: number, thickness: number];
function steel(mesh: PaintedMesh, start: Triple, rows: Section[], end: Triple) {
  const bright = [0xf6f6e9, 0x91a5b3, 0x344653, 0x445261, 0x748b99, 0xeaf2ec];
  const dark = [0xbac9d2, 0x4b606e, 0x273443, 0x31404c, 0x506778, 0xe0e4df];
  let previous: number[] = [];
  for (const [i, [y, edge, back, d]] of rows.entries()) {
    const bevel = edge + (back - edge) * .31;
    const spine = back - (back - edge) * .15;
    const ring = [
      mesh.point(edge, y, 0), mesh.point(bevel, y, d), mesh.point(spine, y, d * .78),
      mesh.point(back, y, 0), mesh.point(spine, y, -d * .78), mesh.point(bevel, y, -d),
    ];
    if (previous.length) {
      const sheen = i > rows.length / 2 ? bright : dark;
      mesh.join(previous, ring, sheen, i === 2 ? bright : sheen);
    } else mesh.cap(ring, mesh.point(...start), 0x748795);
    previous = ring;
  }
  mesh.cap(previous, mesh.point(...end), 0xd7e4e9, 0xffffff);
}

function axeGeometry() {
  const mesh = new PaintedMesh();
  // Hickory haft, bound grip, brass collars and a steel socket.
  grip(mesh, [
    [-.49, .024, .042, 0x6a351d], [-.46, .018, .055, 0xb97c39],
    [-.437, .014, .052, 0xe0a24f], [-.394, .012, .046, 0x673821],
    [-.372, .013, .049, 0xb26a37], [-.325, .017, .045, 0x6b341f],
    [-.3, .018, .049, 0xb26133], [-.23, .025, .041, 0x632f1f],
    [-.203, .03, .048, 0xc08a44], [.072, .057, .043, 0xa76535],
    [.097, .059, .061, 0xe3b769], [.251, .062, .078, 0x536373],
    [.275, .064, .066, 0xaab5bb], [.295, .065, .044, 0x805332],
  ]);
  steel(mesh, [-.276, -.079, 0], [
    [-.06, -.299, -.246, .012], [-.009, -.321, -.201, .021],
    [.049, -.334, -.133, .028], [.088, -.337, -.028, .032],
    [.115, -.34, .166, .043], [.18, -.332, .187, .05],
    [.235, -.312, .182, .043], [.255, -.302, .05, .034],
    [.281, -.281, -.128, .021],
  ], [-.242, .329, 0]);
  return mesh.geometry(AXE_KEY);
}

function scimitarGeometry() {
  const mesh = new PaintedMesh();
  // The grip curves into a rounded pommel. Both quillons sweep back.
  grip(mesh, [
    [-.488, .122, .037, 0x865021], [-.456, .105, .067, 0xe9b646],
    [-.417, .082, .046, 0xb2722a], [-.37, .073, .043, 0x6e271f],
    [-.348, .07, .045, 0xab5731], [-.3, .064, .04, 0x541d19],
    [-.278, .06, .045, 0xaa5531], [-.222, .056, .043, 0x69231d],
    [-.193, .055, .062, 0xde9b31],
  ]);
  grip(mesh, [
    [-.139, -.224, .019, 0xc68936], [-.095, -.194, .029, 0xfad572],
    [.054, -.18, .05, 0xc08428], [.202, -.19, .025, 0xe9ad4f],
    [.247, -.214, .014, 0xf8cd6f],
  ], true);
  steel(mesh, [.05, -.212, 0], [
    [-.167, -.009, .12, .035], [-.127, -.037, .1, .03],
    [-.071, -.074, .067, .026], [.007, -.111, .036, .025],
    [.088, -.13, .027, .027], [.162, -.126, .039, .032],
    [.231, -.104, .068, .031], [.31, -.055, .101, .026],
    [.389, .019, .144, .02], [.454, .122, .184, .011],
  ], [.218, .5, 0]);
  return mesh.geometry(SCIMITAR_KEY);
}

// Interlocking jets with independent tails and a few hot cinders. Warm
// gradients follow the actual surface, including the sides facing away.
function flameGeometry() {
  const mesh = new PaintedMesh();
  const tongue = (x: number, y: number, z: number, r: number, tail: Triple, core: number) => {
    const ring = (cx: number, cy: number, cz: number, radius: number) => Array.from({ length: 6 }, (_, i) => {
      const angle = i * Math.PI / 3;
      return mesh.point(cx + radius * Math.cos(angle), cy + radius * Math.sin(angle), cz);
    });
    const wake = ring(x * 1.18, y * 1.13, z - .32, r * .38);
    const plume = ring(x, y, z - .14, r);
    const nose = ring(x * .87, y * .85, z + .025, r * .78);
    const levels = [1, 1.12, .91, .74, .81, 1.03];
    const tints = (tint: number) => levels.map(k => shade(tint, k));
    mesh.cap(wake, mesh.point(...tail), 0xf9740a, 0xb62405);
    mesh.join(wake, plume, tints(0xff5b0b), tints(0xffb314));
    mesh.join(plume, nose, tints(0xffb211), tints(core));
    mesh.cap(nose, mesh.point(x * .66, y * .62, z + .145), core, 0xff8b07);
  };
  tongue(0, 0, .35, .308, [-.056, .131, -.493], 0xfff4b2);
  tongue(.247, .071, .204, .166, [.379, .247, -.454], 0xffca29);
  tongue(-.183, -.115, .225, .193, [-.387, -.058, -.39], 0xffdc3e);
  tongue(-.035, .219, .146, .156, [.117, .367, -.362], 0xffd74b);
  tongue(.093, -.228, .091, .106, [.006, -.335, -.478], 0xff9f15);
  for (const [x, y, z] of [[.29, -.21, -.34], [-.33, .21, -.4], [-.28, -.36, -.175], [.42, .01, -.28]]) {
    const ember = [
      mesh.point(x + .035, y, z), mesh.point(x, y + .035, z),
      mesh.point(x - .035, y, z), mesh.point(x, y - .035, z),
    ];
    mesh.cap(ember, mesh.point(x, y, z - .063), 0xffc421, 0xf8500d);
    mesh.cap(ember, mesh.point(x, y, z + .029), 0xffc421, 0xfff28f);
  }
  return mesh.geometry(FLAME_KEY);
}

export function arsenalGeometry(): GeometryResourceV1[] {
  return [axeGeometry(), scimitarGeometry(), flameGeometry()];
}
