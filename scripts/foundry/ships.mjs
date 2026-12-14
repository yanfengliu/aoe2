import { Box3, BoxGeometry, Mesh, MeshStandardMaterial } from 'three';
import { recipe } from './studio.mjs';
import { dragonDeck, fishingDeck, galleyPlanks } from './coastalCraft.mjs';
import { fairHull, shellRoof } from './shipyard.mjs';
import { rakedSail, rigGalleon, rigMerchant, rigSeaFort } from './canvas.mjs';
import {
  barrel,
  beam,
  box,
  brass,
  cream,
  fit,
  flag,
  group,
  oak,
  round,
  slate,
  team,
  timber,
  trim,
  wood,
} from './joinery.mjs';

const coral = 0xc9412b;

// Studio scenes start with a stand or a miniature sea. Validate that
// boundary before cutting it away so a changed recipe cannot cost a hull.
function afloat(id, name, base, colors) {
  const model = recipe(id);
  const body = model.getObjectByName(name);
  const stand = body?.children.slice(0, colors.length);
  const hull = body?.children[colors.length];
  if (
    !hull || hull.material?.name !== 'Primary paint' ||
    stand.some((part, i) => part.material?.name !== colors[i]) ||
    Math.abs(new Box3().setFromObject(hull).min.y - base) > 0.001
  ) throw Error('Unexpected studio base for ' + name);
  body.remove(...stand);
  return model;
}

const rowlocks = [-0.64, -0.22, 0.2, 0.62];

// Retain the four studio shafts. Straighten them into a single instanced
// bank in the rowlocks' frame, then taper each blade towards the grip.
function oars(hull) {
  const bank = hull.getObjectByName('OarBankL');
  const other = hull.getObjectByName('OarBankR');
  if (bank?.children.length !== rowlocks.length || other?.children.length !== rowlocks.length) {
    throw new Error('Unexpected longship oars');
  }
  hull.remove(bank, other);
  bank.position.set(0, 0, 0);
  for (const [i, z] of rowlocks.entries()) {
    const shaft = bank.children[i];
    shaft.position.set(0.235, 0, z);
    shaft.rotation.set(0, 0, -Math.PI / 2);
    shaft.material = new MeshStandardMaterial({ color: oak });
    const blade = box(bank, team, 0.584, 0, z, 0.276, 0.125, 0.047);
    const p = blade.geometry.attributes.position;
    for (let j = 0; j < p.count; j++) {
      if (p.getX(j) < 0) p.setY(j, p.getY(j) * 0.43);
    }
    box(bank, brass, 0.472, 0, z, 0.042, 0.076, 0.056);
  }
  return bank;
}

// The studio stripes are narrow sails bent about separate axes. Carry
// those colors across both faces of one continuous, bellied sail.
function galleySail(hull) {
  const cloth = hull.children.filter((part) => part.position.y === 0.94 || part.position.y === 0.96);
  if (cloth.length !== 4 || cloth.some((part, i) => part.material?.name !== (i ? 'Trim paint' : 'Ivory marking'))) {
    throw new Error('Unexpected studio longship sail');
  }
  hull.remove(...cloth);
  panels(hull, 0.097, 0.94, 1.22, 1.54, [cream, team, cream, team, cream, team, cream]);
  for (const side of [-1, 1]) {
    timber(hull, cream, [side * 0.47, 0.56, 0.78], [side * 0.66, 1.021, 0.095], 0.016);
    round(hull, brass, side * 0.813, 2.18, 0.04, 0.041, 0.065).rotation.z = Math.PI / 2;
  }
}

export function longship() {
  const foam = 'Ivory marking';
  const sea = 'Sea crest';
  const ship = afloat('viking-dragon-longship', 'Longship', 0.11, [sea, foam, sea, foam, sea]);
  const hull = ship.getObjectByName('Longship');
  galleySail(hull);
  galleyPlanks(hull);
  const oarBank = oars(hull);
  // Thwarts, painted gunwales, shield bosses and a pair of water casks.
  for (const z of rowlocks) {
    box(ship, oak, 0, 0.515, z, 0.978, 0.066, 0.177);
    for (const side of [-1, 1]) {
      round(ship, brass, side * 0.59, 0.52, z, 0.063, 0.041, 0.046).rotation.z = -side * Math.PI / 2;
    }
  }
  for (const side of [-1, 1]) {
    box(ship, beam, side * 0.477, 0.494, 0, 0.091, 0.136, 2.102);
    box(ship, brass, side * 0.477, 0.567, 0, 0.098, 0.044, 2.125);
    for (const end of [-1, 1]) {
      timber(ship, oak, [side * 0.481, 0.526, end * 1.03], [0, 0.56, end * 1.374], 0.095);
    }
    barrel(ship, side * 0.159, 0.469, -0.947, 0.325);
    round(ship, brass, side * 0.112, 1.435, 1.466, 0.043, 0.039).rotation.z = Math.PI / 2;
    round(ship, beam, side * 0.134, 1.434, 1.471, 0.022, 0.014).rotation.z = Math.PI / 2;
    timber(ship, trim, [side * 0.09, 1.514, 1.395], [side * 0.104, 1.498, 1.562], 0.05);
  }
  box(ship, brass, 0, 1.353, 1.559, 0.183, 0.084, 0.163);
  return { longship: ship, oarBank };
}

export function skiff() {
  const ship = afloat('coastal-sailboat', 'Boat', 0.35, ['Graphite chassis', 'Machined edge']);
  fishingDeck(ship.getObjectByName('Boat'));
  // Turn the boom off centre and dress the
  // stern with a row of wicker pots, each with its own rope and float.
  const boom = ship.getObjectByName('MainBoom');
  boom.rotation.y = -0.345;
  for (const side of [-1, 1]) {
    const x = side * 0.22;
    box(ship, oak, side * 0.504, 0.684, -0.116, 0.065, 0.098, 1.668);
    box(ship, brass, side * 0.504, 0.74, -0.116, 0.061, 0.04, 1.676);
    round(ship, wood, x, 0.951, -0.611, 0.171, 0.267, 0.111);
    for (const y of [0.874, 0.966, 1.058]) {
      round(ship, 0xe3ae5b, x, y, -0.611, 0.18 - (y - 0.853) * 0.215, 0.039);
    }
    round(ship, beam, x, 1.092, -0.611, 0.071, 0.021);
    timber(ship, cream, [x, 1.059, -0.625], [side * 0.53, 0.657, -0.467], 0.028);
    round(ship, coral, side * 0.543, 0.666, -0.467, 0.074, 0.149, 0.058);
    round(ship, cream, side * 0.543, 0.675, -0.467, 0.078, 0.059, 0.073);
  }
  flag(ship, 0, 3.285, 0.16, 0.704);
  return ship;
}

function sloop(role) {
  const scene = afloat('pirate-galleon-sloop', 'PirateSloop', 0.23, Array(3).fill('Graphite chassis'));
  return fairHull(scene, role);
}

export function galleonHull() {
  const ship = sloop('galleon');
  rigGalleon(ship);
  return ship;
}

// One shared curve at every seam keeps the strips together from either side.
// A modest bulge in Z and a slight rise at the corners sell a filled sail.
function topsail(ship, z, bottom, height, width, fabrics, base = 0.63) {
  const top = bottom + height;
  round(ship, beam, 0, (base + top + 0.08) / 2, z, 0.061, top + 0.08 - base, 0.041);
  box(ship, oak, 0, top + 0.033, z + 0.041, width + 0.2, 0.079, 0.078);
  panels(ship, z + 0.078, bottom, height, width, fabrics);
  return top;
}

function panels(ship, z, bottom, height, width, fabrics) {
  for (const [i, color] of fabrics.entries()) {
    const geometry = new BoxGeometry(1, 1, 1, 1, 7, 1);
    const p = geometry.attributes.position;
    for (let j = 0; j < p.count; j++) {
      const across = (i + 0.5 + p.getX(j)) / fabrics.length - 0.5;
      const t = p.getY(j) + 0.5;
      const billow = Math.sin(Math.PI * t) * height * 0.137;
      p.setXYZ(
        j,
        width * across * (0.87 + 0.13 * t),
        bottom + height * t + Math.abs(across) * 0.19 * (1 - t),
        z + billow + p.getZ(j) * 0.033,
      );
    }
    ship.add(new Mesh(geometry, new MeshStandardMaterial({ color })));
  }
}

function cargo(ship, x, z, color) {
  const crate = group(ship, x, 1.072, z);
  for (let i = 0; i < 4; i++) box(crate, i % 2 ? color : oak, 0, -.119 + .08 * i, 0, .36, .078, .372);
  for (const d of [-.125, .125]) box(crate, beam, d, 0, 0, .028, .341, .396);
}

function merchant() {
  const ship = sloop('merchant');
  rigMerchant(ship);
  flag(ship, 0, 2.713, -.206, .725);
  for (const side of [-1, 1]) {
    barrel(ship, side * .171, .83, .754, .384);
    cargo(ship, side * .201, -.78, side < 0 ? 0x827350 : 0xa45137);
    barrel(ship, side * .164, 1.084, -1.226, .293);
  }
  return ship;
}

// Shorter ships carry one large raked sail. The next tier steps a second
// mast behind it. Both keep a warm stripe and shields along the wale.
function fireRaft(swift) {
  const ship = sloop('fire');
  if (swift) {
    rakedSail(ship, .431, 1.026, -.22);
    rakedSail(ship, -.618, .806, .24);
    timber(ship, beam, [0, 2.71, .431], [0, 2.314, -.618], .019);
  } else rakedSail(ship, -.116, .992, -.297);
  const mast = swift ? .431 : -.116;
  timber(ship, beam, [0, swift ? 2.707 : 2.635, mast], [0, 1.161, 1.928], .018);
  for (const side of [-1, 1]) {
    barrel(ship, side * .18, .872, -1.046, .334);
    for (let i = 0; i < 5; i++) {
      const z = -.881 + i * .429;
      const badge = group(ship, side * (.637 - .092 * z * z), .778 + .076 * z * z, z, -.2 * side * z);
      badge.rotation.z = (-side * Math.PI) / 2;
      round(badge, beam, 0, 0, 0, .164, .041, .161, 10);
      round(badge, i % 2 ? team : 0xa63d29, 0, .027, 0, .143, .019, .14, 10);
      round(badge, 0xb98845, 0, .049, 0, .05, .046, .024);
    }
  }
  return ship;
}

function cask(ship, x, y, z) {
  const b = group(ship, x, y, z);
  round(b, 0x793623, 0, .131, 0, .197, .262, .226, 10);
  round(b, 0x94462a, 0, .402, 0, .226, .28, .195, 10);
  for (const h of [.064, .257, .474]) {
    round(b, h === .257 ? 0x9e6d3c : 0x493931, 0, h, 0, h === .257 ? .238 : .216, .032, undefined, 10);
  }
  round(b, 0xad6536, 0, .546, 0, .168, .017);
  round(b, 0x4f3024, .065, .554, 0, .027, .025, .021, 6);
}

// Crossed canvas banner and cargo under rope lashings. On the larger
// vessel a cradled rack raises the barrels above the reinforced deck.
function demolition(heavy) {
  const ship = sloop('cargo');
  const deck = heavy ? 1.063 : .817;
  if (heavy) {
    for (const side of [-1, 1]) {
      box(ship, beam, side * .401, .906, -.049, .117, .237, 1.708);
      for (let i = -3; i <= 3; i++) {
        box(ship, side < 0 ? wood : oak, side * .265, 1.022, -.05 + i * .243, .53, .08, .24);
      }
    }
  }
  for (const side of [-1, 1]) {
    for (const z of [-.591, -.049, .493]) {
      cask(ship, side * .234, deck, z);
      const lash = .589 + deck;
      timber(ship, cream, [0, lash, z], [side * .402, lash - .021, z], .021);
      timber(ship, cream, [side * .402, lash - .021, z], [side * .552, .854, z], .021);
    }
    if (heavy) {
      box(ship, team, side * .51, 1.071, -.041, .057, .16, 1.571);
      timber(ship, beam, [side * .512, .783, -.622], [side * .512, 1.161, .563], .068);
      timber(ship, beam, [side * .512, .783, .563], [side * .512, 1.161, -.622], .068);
    }
  }
  const width = heavy ? 1.201 : .866;
  const height = heavy ? .747 : .544;
  const center = deck + .964;
  round(ship, beam, 0, (center + height * .5 + .962) / 2, -1.051, .049, center + height * .5 - .83);
  box(ship, slate, 0, center, -.978, width, height, .047);
  box(ship, oak, 0, center + height * .5, -.978, width + .187, .041, .076);
  for (const z of [-1.009, -.946]) {
    for (const side of [-1, 1]) {
      timber(ship, cream, [-.45 * width, center - height * .427 * side, z],
        [.45 * width, center + height * .427 * side, z], .068, .018);
    }
  }
  if (heavy) {
    flag(ship, 0, center + .392, -1.051, .682);
    for (const side of [-1, 1]) {
      box(ship, 0xb88949, side * .588, center, -.978, .039, height + .028, .066);
    }
  }
  return ship;
}

function seaFort() {
  const ship = sloop('seaFort');
  rigSeaFort(ship);
  for (const side of [-1, 1]) {
    const x = side * .356;
    flag(ship, x, 1.329, -1.276, .862);
    box(ship, team, side * .38, 1.52, -1.282, .091, .156, .141);
    round(ship, brass, x, 1.656, -1.276, .075, .052, .031);
  }
  return ship;
}

function turtleBoat() {
  const ship = sloop('turtle');
  ship.scale.x = 1.226;
  shellRoof(ship);
  flag(ship, 0, 1.47, -.943, .936);
  return ship;
}

// The long Polyfork hull reads as a line when viewed along the keel.
// Keep the raised prow visible below a separate, gently bowed square sail.
export function dragonShip(hull) {
  const ship = group();
  fit(ship, hull, 0, 0, 1.157, 4.793, 1.308);
  dragonDeck(ship);
  const top = topsail(ship, -0.367, 1.164, 1.334, 1.895, [team, cream, team, brass, team, cream, team], 0.305);
  flag(ship, 0, top, -0.367, 0.819);
  return ship;
}

export function vesselVariants() {
  return {
    merchantCog: merchant(),
    fireRaft: fireRaft(false),
    swiftRaft: fireRaft(true),
    demolition: demolition(false),
    heavyDemolition: demolition(true),
    seaFort: seaFort(),
    turtleBoat: turtleBoat(),
  };
}
