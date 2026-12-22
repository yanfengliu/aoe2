import { BufferAttribute, BufferGeometry, Color } from 'three';
import { footPads, type FootPad } from './footPads';
import { solePoints, type Sole } from './soleContact';
import { excavate, type QuarryDetail } from './quarry';
import type { ConstructionStage } from './constructionStage';
import type { CropDetail } from './cropPlots';
import type { ArtworkId } from './artwork';
import { liftRelic } from './reliquary';
import { Finish, surfaceType } from './surfaceTypes';
import { unzlibSync } from 'three/addons/libs/fflate.module.js';

export type Socket = 'hand' | 'left' | 'head' | 'back';
type BindFrames = Readonly<Record<Socket, readonly number[]>>;

export interface AnimationFrames {
  readonly sole?: Sole;
  readonly feet?: readonly FootPad[];
  readonly sockets?: BindFrames;
  readonly joints: number;
  readonly idle: Float32Array;
  readonly walk: Float32Array;
  readonly action?: Float32Array;
  readonly mine?: Float32Array;
  readonly harvest?: Float32Array;
  readonly ride?: Float32Array;
}

interface PackedFrames {
  readonly sockets?: BindFrames;
  readonly joints: number;
  readonly idle: string;
  readonly walk: string;
  readonly action?: string;
  readonly mine?: string;
  readonly harvest?: string;
  readonly ride?: string;
}

export type ArtworkDetail = number | 'inHand' | 'close' | 'field' | 'oneBerry' | 'twoBerries' | CropDetail | QuarryDetail | ConstructionStage;

interface PackedSurface {
  readonly points: string;
  readonly faces: string;
  /** Index counts for one and two berries per bunch. Full bushes use every face. */
  readonly berryCutoffs?: readonly number[];
  /** Offset after the scarecrow, then the end of the seedbed and each complete row. */
  readonly furrows?: { readonly start: number; readonly ends: readonly number[] };
}

export interface RidingPoints {
  readonly center: readonly number[];
  readonly left: readonly number[];
  readonly right: readonly number[];
  readonly reins: readonly number[];
}
export interface Rider extends RidingPoints {
  /** Two palm centers per frame in the packed ride clip. */
  readonly grips: readonly number[];
}
export interface Saddle extends RidingPoints {
  readonly halfSpan: number;
  readonly joint: number;
}
export interface PackedArtwork extends PackedSurface {
  /** Axle centers relative to the vehicle’s packed footprint. */
  readonly axles?: readonly { x: number; z: number }[];
  readonly rider?: Rider;
  readonly saddle?: Saddle;
  readonly size: readonly number[];
  readonly origin: readonly number[];
  /** Index counts for a distant silhouette and the full set of leaf sprays. */
  readonly canopy?: readonly number[];
  /** Close-up mesh, quantized in the same frame as the field silhouette. */
  readonly close?: PackedSurface;
  readonly hull?: { readonly slabs: readonly number[][]; readonly fire: readonly number[][] };
  readonly shade?: { readonly span: number; readonly points: readonly number[]; readonly coverage: string };
  readonly seated?: { readonly slabs: readonly number[][] };
  /** First index after the character's base clothing and equipment. */
  readonly detailStart?: number;
  /** Pairs of offsets in the original index buffer for sculpted surfaces. */
  readonly finishes?: Partial<Record<keyof typeof Finish, readonly number[]>>;
  /** Alternate faces following the unchanged body. Both levels share the bind vertices. */
  readonly field?: string;
  /** Packed support vertices shared by both levels of human footwear. */
  readonly sole?: readonly number[];
  readonly rig?: PackedFrames;
}

export interface Artwork {
  readonly geometry: BufferGeometry;
  readonly rig?: AnimationFrames;
}

export function unpackBytes(value: string): Uint8Array {
  const raw = atob(value);
  const compressed = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) compressed[i] = raw.charCodeAt(i);
  return unzlibSync(compressed);
}

// Multiple farms in one frame may need different slices of the same
// mesh. Inflate each farm just once at either distance.
const grains = new WeakMap<PackedSurface, { faces: Uint8Array; points: Uint8Array }>();

function grainBuffers(mesh: PackedSurface) {
  let packed = grains.get(mesh);
  if (!packed) {
    packed = { faces: unpackBytes(mesh.faces), points: unpackBytes(mesh.points) };
    grains.set(mesh, packed);
  }
  return packed;
}

function frames(value: string): Float32Array {
  const packed = unpackBytes(value);
  const data = new DataView(packed.buffer, packed.byteOffset, packed.byteLength);
  const result = new Float32Array(packed.byteLength / 2);
  for (let i = 0; i < result.length; i++) result[i] = data.getInt16(2 * i, true) / 4096;
  return result;
}

function decodeRig(source: PackedFrames): AnimationFrames {
  return {
    joints: source.joints,
    sockets: source.sockets,
    idle: frames(source.idle),
    walk: frames(source.walk),
    ...(source.action ? { action: frames(source.action) } : {}),
    ...(source.mine ? { mine: frames(source.mine) } : {}),
    ...(source.harvest ? { harvest: frames(source.harvest) } : {}),
    ...(source.ride ? { ride: frames(source.ride) } : {}),
  };
}

/** Decode just once per model as it enters the scene. Meshes use metres, Y up.
 * Actors keep their bind origin. Static meshes are centred on their footprint. */
export function decodeArtwork(
  source: PackedArtwork,
  detail: ArtworkDetail | undefined = source.canopy?.[0],
  finishFor?: ArtworkId,
): Artwork {
  const bunch = detail === 'oneBerry' ? 0 : detail === 'twoBerries' ? 1 : undefined;
  const surface = typeof detail === 'object' ? detail : undefined;
  const crop = surface && 'rows' in surface ? surface : undefined;
  const mesh = detail === 'close' || bunch !== undefined || surface?.close ? source.close : source;
  if (!mesh) throw new RangeError('No close-up mesh for this model');
  const cutoff = bunch === undefined ? undefined : mesh.berryCutoffs?.[bunch];
  if (bunch !== undefined && cutoff === undefined) throw new RangeError('No fruit for this harvest stage');
  const first = crop && !crop.scarecrow ? mesh.furrows?.start : 0;
  const limit = crop ? mesh.furrows?.ends[crop.rows] : undefined;
  if (first === undefined || first < 0 || first % 3 || (crop && limit === undefined))
    throw new RangeError('Invalid crop stage');
  const indexCount = typeof detail === 'number' ? detail : limit ?? cutoff;
  const field = detail === 'field' && source.field;
  const grain = mesh.furrows && !field ? grainBuffers(mesh) : undefined;
  const triangles = grain?.faces ?? unpackBytes(field && !source.detailStart ? field : mesh.faces);
  const end = indexCount ?? triangles.byteLength / 2;
  if (!Number.isInteger(end) || end <= first || end % 3 !== 0 || end * 2 > triangles.byteLength) {
    throw new RangeError('Expected a nonempty prefix of complete triangles');
  }
  const view = new DataView(triangles.buffer, triangles.byteOffset, triangles.byteLength);
  const short = field && source.detailStart ? unpackBytes(field) : null;
  // No vertex crosses from the optional scarecrow into the seedbed.
  // Rebase those indices to keep hidden points out of culling and picking.
  const base = first ? view.getUint16(first * 2, true) : 0;
  const start = short ? source.detailStart! : end - first;
  const indices = new Uint16Array(start + (short?.byteLength ?? 0) / 2);
  for (let i = 0; i < start; i++) indices[i] = view.getUint16((i + first) * 2, true) - base;
  if (short) {
    const tail = new DataView(short.buffer, short.byteOffset, short.byteLength);
    for (let i = start; i < indices.length; i++) indices[i] = tail.getUint16(2 * (i - start), true);
  }
  const stride = source.rig ? 14 : 11;
  const data = grain ? grain.points.subarray(base * stride) : unpackBytes(mesh.points);
  const words = new DataView(data.buffer, data.byteOffset, data.byteLength);
  // The packer numbers vertices on first use. Match the shortened index
  // buffer so culling and hit surfaces also drop the removed parts.
  const count =
    indexCount || field ? indices.reduce((n, index) => Math.max(n, index + 1), 0) : data.byteLength / stride;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const marks = new Uint8Array(count);
  const ambient = new Uint8Array(count);
  const skin = source.rig ? new Float32Array(count * 3) : null;
  const finish = finishFor ? new Uint8Array(count) : null;
  const swatch = finishFor ? surfaceType(finishFor, !!source.rig) : null;
  const tint = new Color();
  for (let i = 0, offset = 0; i < count; i++, offset += stride) {
    for (let axis = 0; axis < 3; axis++) {
      const low = axis === 1 ? 0 : source.rig ? source.origin[axis] : -source.size[axis] * 0.5;
      positions[i * 3 + axis] = low + (words.getUint16(offset + axis * 2, true) * source.size[axis]) / 65535;
    }
    const rgb = (data[offset + 6] << 16) | (data[offset + 7] << 8) | data[offset + 8];
    if (finish && swatch) finish[i] = swatch(rgb, data[offset + 9]);
    tint.setHex(rgb);
    tint.toArray(colors, i * 3);
    marks[i] = data[offset + 9];
    ambient[i] = data[offset + stride - 1];
    if (skin) {
      skin[i * 3] = data[offset + 10];
      skin[i * 3 + 1] = data[offset + 11];
      skin[i * 3 + 2] = data[offset + 12] / 255;
    }
  }
  // Use the original faces for material boundaries at either distance.
  // A material can use the same swatch as another part of the garment.
  if (finish && source.finishes) {
    // On a fully simplified animal the active index buffer no longer
    // follows the original material ranges. Look up only the surviving
    // vertex IDs in the source faces, just as for a human clothing prefix.
    const sourceFaces = field && !source.detailStart ? unpackBytes(mesh.faces) : triangles;
    const original = new DataView(sourceFaces.buffer, sourceFaces.byteOffset, sourceFaces.byteLength);
    for (const [type, ranges] of Object.entries(source.finishes)) {
      const surface = Finish[type as keyof typeof Finish];
      for (let i = 0; i < ranges.length; i += 2) {
        const end = Math.min(ranges[i + 1], original.byteLength / 2);
        for (let j = ranges[i]; j < end; j++) {
          const vertex = original.getUint16(j * 2, true);
          if (vertex < count) finish[vertex] = surface;
        }
      }
    }
  }
  if (surface && 'cut' in surface) excavate(positions, colors, source.size, surface.cut);
  const geometry = new BufferGeometry();
  geometry.setIndex(new BufferAttribute(indices, 1));
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('color', new BufferAttribute(colors, 3));
  geometry.setAttribute('ambient', new BufferAttribute(ambient, 1, true));
  geometry.setAttribute('heraldry', new BufferAttribute(marks, 1, true));
  if (finish) geometry.setAttribute('finish', new BufferAttribute(finish, 1));
  if (skin) geometry.setAttribute('joints', new BufferAttribute(skin, 3));
  if (detail === 'inHand') liftRelic(geometry);
  if (!source.rig || !skin) return { geometry };
  const rig = decodeRig(source.rig);
  const feet = footPads(finishFor, positions, skin);
  if (feet) return { geometry, rig: { ...rig, feet } };
  if (!source.sole) return { geometry, rig };
  return { geometry, rig: { ...rig, sole: solePoints(source.sole, positions, skin) } };
}
