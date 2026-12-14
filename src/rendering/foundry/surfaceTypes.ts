import type { ArtworkId } from './artwork';

// Identify the surface from the original swatch before applying lighting
// or player colors. Ship a byte per vertex to the visible batch only.
// The paint and placement previews, pose and hit data stay unchanged.
export const Finish = {
  leaf: 1,
  wood: 2,
  stone: 3,
  roof: 4,
  cloth: 5,
  metal: 6,
  gold: 7,
  fur: 8,
  skin: 9,
  bristle: 10,
  leather: 11,
  bark: 12,
} as const;
export type Finish = (typeof Finish)[keyof typeof Finish];

const thatch = new Set([
  0xb38850, 0xc39859, 0xbe9155, 0xb58e53, 0xac8147, 0xc19b65, 0x986731, 0x986538, 0xa27647, 0xe4b876, 0xd6a55f,
  0xebc88d, 0xae743b,
]);
const forgeBricks = new Set([0x795141, 0x894d3f, 0x8c5c4a, 0x995d48, 0x855744]);
const craftYards = new Set<ArtworkId>(['forge', 'range', 'workshop']);
const timber = new Set([0x7c4c2a, 0xaa7140, 0x4a3025, 0x523126, 0x99603f, 0x5e3321, 0x603922, 0x624533, 0x855031]);
const sawnTimber = new Set([
  0x493425, 0x6c4630, 0x573a29, 0x704931, 0x684937, 0x865b39, 0x593b30, 0xd69a55, 0xe8b86f, 0xc5884a, 0xe0ab68,
  0xbb7d46, 0xd5a367, 0xbc8552, 0xd29659, 0xa57448, 0xc9925d,
]);
const tiles = new Set([
  0x49535f, 0x5a6571, 0x57606a, 0x414a54, 0x505a69, 0x343841, 0x535964, 0x626972, 0xbd6948, 0xb85b3d, 0xbc6042,
  0xc46b4a, 0xb85c3b, 0x994d36, 0xbe6740, 0xad543b,
]);
const trees = new Set<ArtworkId>(['oak', 'elm', 'maple', 'birch', 'linden', 'pine', 'fir', 'cedar']);
const shrubs = new Set<ArtworkId>(['berries', 'berryTrail', 'berryDome']);
const stone = new Set<ArtworkId>(['gold', 'goldVein', 'goldLode', 'limestone', 'stoneLedge', 'splitStone']);
const beasts = new Set<ArtworkId>([
  'horse',
  'barded',
  'dray',
  'paddockHorse',
  'sheep',
  'wolf',
  'boar',
  'deer',
  'elephant',
  'camel',
]);
const ships = new Set<ArtworkId>([
  'galleon',
  'ferry',
  'trireme',
  'fishingBoat',
  'longship',
  'merchantCog',
  'seaFort',
  'swiftRaft',
  'demolition',
  'heavyDemolition',
  'dragonBoat',
  'turtleBoat',
  'fireRaft',
]);

export function surfaceType(id: ArtworkId, rigged: boolean) {
  const craft = craftYards.has(id);
  const tree = trees.has(id);
  const shrub = shrubs.has(id);
  const deposit = stone.has(id);
  const animal = beasts.has(id);
  const vessel = ships.has(id);
  return (color: number, dye: number): Finish => {
    if (id === 'plume' || id === 'armet' || id === 'featherFan' || id === 'wings')
      return color === 0xffbe48 || color === 0xc88e40 ? Finish.gold : Finish.fur;
    if (id === 'northernCap' || id === 'courtCap' || id === 'desertWrap' || id === 'headband') {
      if (color === 0xffbe48 || color === 0xc88e40) return Finish.gold;
      return id === 'northernCap' && !dye ? Finish.metal : Finish.cloth;
    }
    if (id === 'wolfHood' || id === 'jaguarHood') return Finish.fur;
    if (id === 'hideCap') return color === 0xffbe48 ? Finish.gold : Finish.leather;
    if (id === 'roundel') {
      if (color === 0xc9943c || color === 0xffbe48) return Finish.gold;
      if (color === 0x59676a || color === 0x25282a || color === 0x9aaba9 || color === 0x80919b) return Finish.metal;
      return Finish.wood;
    }
    if (id === 'market' && (color === 0xe4ca9e || color === 0xb89560)) return Finish.cloth;
    if (id === 'logging') {
      // Felled trunks lie along X. Keep the horizontal grain and leave the
      // living-tree shading at the forest edge off the stacked timber.
      if (sawnTimber.has(color)) return Finish.wood;
      if (color === 0xd0ac72) return Finish.cloth;
      if (color === 0x443f39 || color === 0xc9b69d || color === 0x474441 || color === 0x302b29) return Finish.metal;
    }
    if (id === 'mining') {
      if (color === 0x443f39 || color === 0x3e4246 || color === 0x6f787d || color === 0x817566) return Finish.metal;
      if (color === 0xd0ac72 || color === 0x9b753f) return Finish.cloth;
      if (color === 0xe2a63e || color === 0xffda77) return Finish.gold;
    }
    if (craft) {
      if (color === 0x443f39 || color === 0x333232 || color === 0x706a61 || color === 0x4d4946) return Finish.metal;
      if (
        color === 0x443730 ||
        color === 0x392e29 ||
        color === 0x292320 ||
        color === 0x1c1918 ||
        color === 0x59443b ||
        (id === 'forge' && forgeBricks.has(color))
      )
        return Finish.stone;
      if (color === 0xddaf68 || color === 0x985935 || color === 0x8d663b) return Finish.wood;
      if (color === 0xc8a366 || color === 0x995437 || color === 0x635641) return Finish.cloth;
    }
    if (id === 'stable' || id === 'logging' || id === 'mining' || craft) {
      if (color === 0x977756 || color === 0x997857 || color === 0x9b7b59 || color === 0x987858 || color === 0x947353) {
        return Finish.stone;
      }
      if (color === 0x618a93) return Finish.metal;
    }
    if (id === 'university' && color === 0xa58446) return Finish.gold;
    if (dye > 0) return Finish.cloth;
    const r = color >> 16,
      g = (color >> 8) & 255,
      b = color & 255;
    if (tree) {
      const silver = id === 'birch' && r >= g && g > b && r - b < 63;
      return silver || (g < r && b < g && r < 173 && g > 0.51 * r) ? Finish.bark : Finish.leaf;
    }
    if (shrub) return g < r && b < g && r < 171 ? Finish.wood : Finish.leaf;
    if (id === 'farm') {
      if (color === 0x705038 || color === 0x866044 || color === 0x785339 || color === 0x916845 || color === 0x83593d)
        return Finish.stone;
      if (timber.has(color)) return Finish.wood;
      if (color === 0xcdab76 || color === 0xa06243 || color === 0x4c733d || color === 0x927151) return Finish.cloth;
      return Finish.leaf;
    }
    if (deposit) return r > 211 && r > b + 76 ? Finish.gold : Finish.stone;
    if (color === 0xffbe48 || (id === 'relic' && r > 166 && r > b + 43)) return Finish.gold;
    if (id === 'rank') return r > 149 ? Finish.gold : Finish.metal;
    if (id === 'boar') return Finish.bristle;
    if (id === 'sheep' || id === 'deer' || id === 'wolf') return Finish.fur;
    if (animal || rigged) {
      if (r > 71 && b > r - 19 && Math.abs(r - g) < 29) return Finish.metal;
      if (animal) return Finish.fur;
      if (r > 133 && g < r - 17 && b < g - 9 && b > 78 && g < 200) return Finish.skin;
      return Finish.cloth;
    }
    if (id === 'beltCase') return color === 0xd4a052 ? Finish.gold : Finish.leather;
    if (id === 'sidearm' || id === 'courtSteel' || id === 'lacquer' || id === 'jade' || id === 'quiver') {
      if (color === 0xa17135 || color === 0xd4a052) return Finish.gold;
      if (id === 'jade' && (color === 0x9c5733 || color === 0x352e30)) return Finish.wood;
      if (id === 'jade' && g > r) return Finish.stone;
      if (id === 'quiver') {
        if (color === 0x955f35) return Finish.wood;
        if (color === 0xc68849) return Finish.gold;
        return r > 165 ? Finish.bristle : Finish.leather;
      }
      if (b < r - 20 && b < 80) return Finish.leather;
      return Finish.metal;
    }
    if (id === 'warWagon') {
      if (color === 0x443f39 || color === 0x776350) return Finish.metal;
      if (color === 0xe3af63) return Finish.cloth;
      if (color === 0x4c3424) return Finish.leather;
    }
    if (id === 'cart') {
      if (color === 0x443f39 || color === 0x776350 || color === 0x474441 || color === 0x302b29) return Finish.metal;
      if (color === 0xe3af63 || color === 0xbb8953 || color === 0x966833 || color === 0xd2ad79) return Finish.cloth;
      if (color === 0x4c3424) return Finish.leather;
      return Finish.wood;
    }
    if (id === 'cartAxle' || id === 'highAxle' || id === 'lowAxle') return r - b > 33 ? Finish.wood : Finish.metal;
    // Cut reeds and upright bark both take grain along the stem.
    if (id === 'cottage' && thatch.has(color)) return Finish.bark;
    if (tiles.has(color)) return Finish.roof;
    if (timber.has(color)) return Finish.wood;
    if (vessel) return r > 203 && g > 160 ? Finish.cloth : r < g ? Finish.metal : Finish.wood;
    if (id === 'crown' || (id === 'pick' && b >= r - 9)) return Finish.metal;
    if (id === 'sails') {
      if (color === 0x453f3d || color === 0xb18e52) return Finish.metal;
      return r > 202 ? Finish.cloth : Finish.wood;
    }
    if (id === 'pennant' || id === 'streamer') return Finish.cloth;
    if (g < r - 19 && g > b + 7 && r < 191 && r > b * 1.44) return Finish.wood;
    return Finish.stone;
  };
}
