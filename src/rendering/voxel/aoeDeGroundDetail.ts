// The Natural style's ground textures (spec §14.5; the de-look plan's step 2): one tileable layer per surface,
// baked on the CPU from value noise, plus a large-scale macro field. Original and procedural, as every asset in
// this game is: no image file.
//
// WHY BAKED, NOT PER-PIXEL NOISE. The same noise evaluated in the fragment shader costs a few hundred operations
// a pixel, and CI's browser suite draws on SwiftShader, a CPU rasteriser, where that is every frame of every spec.
// Baked once per page, a surface costs the shader one mipmapped texture lookup, and the mipmaps keep fine grain
// from shimmering when the camera zooms out. The layers are the same bytes on every machine and rasteriser.
//
// Each layer spans DE_GROUND_DETAIL_SPAN world tiles and wraps at its edges. RGB is sRGB-encoded albedo; alpha is
// the surface's "height" (tufts and pebbles high, water low), which the shader uses to make the line between two
// surfaces follow the texture rather than a smooth curve. The vertical cut uses alpha for turf coverage.

import { bankPainter } from './aoeDeGroundBank';
import { type LayerPainter, Paint, type Rgb, smoothstep, TileFbm, wrap } from './aoeDeGroundBaking';
import { meadow } from './aoeDeGroundSward';
import { hash01 } from './aoeVoxelRecipeTypes';

/** Texels along each side of a layer. */
export const DE_GROUND_DETAIL_SIZE = 256;
/** World tiles one layer spans before it repeats: 64 texels a tile, about one texel a pixel at the default zoom. */
export const DE_GROUND_DETAIL_SPAN = 4;
/** Texels along each side of the macro field. */
export const DE_GROUND_MACRO_SIZE = 128;
/** World tiles the macro field spans, at four texels a tile. */
export const DE_GROUND_MACRO_SPAN = 32;

/** Offsets in detail texture turns. Shared by both pasture sampling tiers. */
export const pastureWarp = {
  broad: 0.04, fine: 0.014,
  reach: 0.265, rate: 1.144, angle: 0.744,
} as const;

/** Layer order in the texture array; the shader indexes the same numbers. */
export const DE_GROUND_LAYERS = ['grass', 'forest', 'hill', 'water', 'sand', 'dirt', 'bank'] as const;
export type DeGroundLayer = (typeof DE_GROUND_LAYERS)[number];

// The two open surfaces share the same blade shapes at different angles
// and levels of dryness. Keep a cooler, denser sward on low ground.
function meadowPainter(hill: boolean): LayerPainter {
  const seed = hill ? 7201 : 7001;
  // Keep strong contrast at a few texels (tufts, bent stems). The
  // four-tile swatch must not also carry the shape of a whole field.
  const mottle = new TileFbm(18, 3, seed);
  const clumps = new TileFbm(34, 2, seed + 10);
  const dryness = new TileFbm(22, 3, seed + 20);
  const { light, straw } = meadow(DE_GROUND_DETAIL_SIZE, seed + 30);
  const DARK: Rgb = hill ? [111, 119, 69] : [76, 110, 62];
  const LIGHT: Rgb = hill ? [123, 139, 79] : [98, 128, 64];
  const DRY: Rgb = hill ? [173, 150, 96] : [154, 142, 76];
  return (paint, u, v, s, t) => {
    const i = u + v * DE_GROUND_DETAIL_SIZE;
    const k = clumps.at(s, t);
    const m = mottle.at(s, t);
    const dry = smoothstep(0.58, 0.84, dryness.at(s, t) + 0.22 * (k - 0.5));
    paint
      .between(DARK, LIGHT, smoothstep(0.23, 0.77, m))
      .toward(DRY, dry * (hill ? 0.54 : 0.38) + straw[i]! * 0.7)
      .scale((0.84 + 0.32 * k) * (1 + 1.28 * light[i]!));
    return 0.26 + 0.28 * k + 0.22 * m + 0.31 * light[i]!;
  };
}

function forestPainter(): LayerPainter {
  const mottle = new TileFbm(6, 4, 7101);
  const litter = new TileFbm(20, 3, 7111);
  const needles = meadow(DE_GROUND_DETAIL_SIZE, 7121);
  const DARK: Rgb = [58, 74, 36];
  const LIGHT: Rgb = [87, 107, 59];
  const LEAF: Rgb = [103, 82, 43];
  const NEEDLE: Rgb = [141, 108, 61];
  return (paint, u, v, s, t) => {
    const m = mottle.at(s, t);
    const i = v * DE_GROUND_DETAIL_SIZE + u;
    const needle = needles.straw[i]!;
    paint
      .between(DARK, LIGHT, smoothstep(0.2, 0.8, m))
      .toward(LEAF, smoothstep(0.5, 0.7, litter.at(s, t)) * 0.5)
      .toward(NEEDLE, needle * 0.81)
      .scale(1 + needles.light[i]! * 0.92);
    return 0.29 + 0.4 * m + 0.27 * needle + needles.light[i]! * 0.32;
  };
}

function waterPainter(): LayerPainter {
  const swell = new TileFbm(4, 3, 7301);
  const ripple = new TileFbm(24, 2, 7311);
  const DEEP: Rgb = [34, 80, 104];
  const LIGHT: Rgb = [50, 104, 126];
  return (paint, _u, _v, s, t) => {
    paint.between(DEEP, LIGHT, smoothstep(0.3, 0.7, swell.at(s, t))).scale(0.96 + 0.08 * ripple.at(s, t));
    return 0;
  };
}

/** Deposit overlapping pockets of gravel on the wraparound bed. Bake
 * the lit pebble caps and contact shade once. The height channel lets
 * larger stones protrude through the last few centimetres of wash. */
function shingle(seed: number, radiusScale: number): Float32Array {
  const size = DE_GROUND_DETAIL_SIZE;
  const result = new Float32Array(size * size * 3);
  const pockets = new TileFbm(7, 3, seed - 8);
  for (let i = 0; i < 1780; i++) {
    const x = hash01(i, 0, seed) * size;
    const y = hash01(i, 1, seed) * size;
    const gravel = pockets.at(x / size, y / size);
    if (hash01(i, 2, seed) > smoothstep(0.29, 0.63, gravel)) continue;
    const radius = radiusScale * (0.82 + 3.22 * hash01(i, 3, seed) ** 2 * (0.54 + 0.81 * gravel));
    const theta = hash01(i, 4, seed) * Math.PI;
    const ratio = 1 + 0.91 * hash01(i, 5, seed);
    const c = Math.cos(theta),
      s = Math.sin(theta);
    const value = 77 + 116 * hash01(i, 6, seed);
    const reach = radius + 1.6;
    for (let v = Math.ceil(y - reach); v <= y + reach; v++) {
      for (let u = Math.ceil(x - reach); u <= x + reach; u++) {
        const dx = u - x,
          dy = v - y;
        const along = dx * c + dy * s;
        const across = (-dx * s + dy * c) * ratio;
        const dist = Math.sqrt(along * along + across * across);
        const offset = (wrap(v, size) * size + wrap(u, size)) * 3;
        if (dist < radius) {
          const cap = Math.sqrt(1 - (dist / radius) ** 2);
          const height = cap * (0.65 + 0.08 * radius);
          if (height < result[offset]!) continue;
          result[offset] = height;
          result[offset + 1] = value * (0.73 + 0.32 * cap - (0.25 * (dx + dy)) / radius);
        } else if (dist < reach) {
          const shade = 0.43 * (1 - smoothstep(radius, reach, dist));
          result[offset + 2] = Math.max(result[offset + 2]!, shade);
        }
      }
    }
  }
  return result;
}

function sandPainter(): LayerPainter {
  const mottle = new TileFbm(9, 4, 7401);
  const gravel = shingle(7439, 1);
  const WET: Rgb = [136, 109, 77];
  const DRY: Rgb = [206, 181, 133];
  return (paint, u, v, s, t) => {
    const i = (v * DE_GROUND_DETAIL_SIZE + u) * 3;
    const cap = gravel[i]!;
    const value = gravel[i + 1]!;
    const hue = smoothstep(0.27, 0.75, mottle.at(s, t));
    const grain = hash01(u, v, 7421);
    const amount = smoothstep(0, 0.42, cap);
    paint
      .between(WET, DRY, hue)
      .scale(1 - gravel[i + 2]!)
      .toward([value * (1.01 + 0.1 * hue), value, value * (0.97 - 0.18 * hue)], amount)
      .scale(0.88 + 0.24 * grain);
    return Math.min(1, 0.11 + 0.09 * hue + 0.11 * grain + cap * 0.83);
  };
}

function dirtPainter(): LayerPainter {
  const mottle = new TileFbm(6, 4, 7501);
  const hollows = new TileFbm(33, 3, 7511);
  const gravel = shingle(7539, 0.62);
  const DARK: Rgb = [90, 69, 50];
  const LIGHT: Rgb = [145, 117, 85];
  return (paint, u, v, s, t) => {
    const i = (v * DE_GROUND_DETAIL_SIZE + u) * 3;
    const cap = gravel[i]!;
    const tone = gravel[i + 1]!;
    const grain = hash01(u, v, 7521);
    const level = hollows.at(s, t);
    const dryness = smoothstep(0.23, 0.78, mottle.at(s, t) + (level - 0.5) * 0.44);
    paint
      .between(DARK, LIGHT, dryness)
      .scale((0.72 + 0.32 * level + 0.24 * grain) * (1 - gravel[i + 2]! * 0.67))
      .toward([tone * 1.06, tone * 0.95, tone * 0.84], smoothstep(0, 0.5, cap) * 0.76);
    return Math.min(1, 0.045 + 0.28 * level + 0.08 * grain + 0.13 * dryness + cap * 0.69);
  };
}

const PAINTERS: Record<DeGroundLayer, () => LayerPainter> = {
  grass: () => meadowPainter(false),
  forest: forestPainter,
  hill: () => meadowPainter(true),
  water: waterPainter,
  sand: sandPainter,
  dirt: dirtPainter,
  bank: () => bankPainter(DE_GROUND_DETAIL_SIZE),
};

function byte(value: number): number {
  return Math.max(0, Math.min(255, Math.round(value)));
}

/** Every layer, RGBA8, one after another: the bytes of a DataArrayTexture. */
export function bakeDeGroundDetail(): Uint8Array {
  const size = DE_GROUND_DETAIL_SIZE;
  const layerBytes = size * size * 4;
  const bytes = new Uint8Array(layerBytes * DE_GROUND_LAYERS.length);
  DE_GROUND_LAYERS.forEach((layer, layerIndex) => {
    const paintTexel = PAINTERS[layer]();
    const texel = new Paint();
    let offset = layerIndex * layerBytes;
    for (let v = 0; v < size; v += 1) {
      for (let u = 0; u < size; u += 1) {
        const height = paintTexel(texel, u, v, u / size, v / size);
        bytes[offset] = byte(texel.r);
        bytes[offset + 1] = byte(texel.g);
        bytes[offset + 2] = byte(texel.b);
        bytes[offset + 3] = byte(height * 255);
        offset += 4;
      }
    }
  });
  return bytes;
}

/**
 * The large-scale fields that keep the detail layers from reading as a repeat: R shifts hue (cool to warm grass,
 * dry hill patches, deep and light water), G shifts brightness, and B and A are two independent fields about a
 * tile across that wander the line between two surfaces. Linear bytes, RGBA8, wrapping.
 */
export function bakeDeGroundMacro(): Uint8Array {
  const size = DE_GROUND_MACRO_SIZE;
  const hue = new TileFbm(4, 3, 7601);
  const light = new TileFbm(6, 3, 7611);
  const grain = new TileFbm(5, 2, 7613);
  const wanderA = new TileFbm(24, 2, 7621);
  const wanderB = new TileFbm(24, 2, 7631);
  const bytes = new Uint8Array(size * size * 4);
  for (let v = 0; v < size; v += 1) {
    for (let u = 0; u < size; u += 1) {
      const s = u / size;
      const t = v / size;
      const offset = (v * size + u) * 4;
      // Break the round lattice islands into long runs with uneven
      // margins. Both grain coordinates continue through the map seam.
      const sun = light.at(s, t);
      const streak = grain.at(s + t, t + 0.113 * (sun - .5));
      const moisture = hue.at(s + .19 * (streak - .5), t + .145 * (sun - .5));
      bytes[offset] = byte(smoothstep(.24, .76, .68 * moisture + .32 * streak) * 255);
      bytes[offset + 1] = byte(smoothstep(.2, .8, sun) * 255);
      bytes[offset + 2] = byte(wanderA.at(s, t) * 255);
      bytes[offset + 3] = byte(wanderB.at(s, t) * 255);
    }
  }
  return bytes;
}

let bakedDetail: Uint8Array | null = null;
let bakedMacro: Uint8Array | null = null;

/** The detail layers, baked on first use and shared by every ground this page draws. */
export function deGroundDetailBytes(): Uint8Array {
  bakedDetail ??= bakeDeGroundDetail();
  return bakedDetail;
}

/** The macro field, baked on first use and shared by every ground this page draws. */
export function deGroundMacroBytes(): Uint8Array {
  bakedMacro ??= bakeDeGroundMacro();
  return bakedMacro;
}
