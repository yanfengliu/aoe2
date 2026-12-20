// Original 32-pixel emblems. A technology line keeps its silhouette as it
// improves. The metal and the number of studs both identify the tier.
import type { ResearchableTechnologyType, UnitType } from '../../../game/simulation/types';
import { portrait } from './portrait';
import { unitGlyphRole, unitRoleGlyph } from './unitGlyphs';
import { researchGlyph } from './glyphs';

const gold = 'var(--hud-gold)';
const steel = 'var(--hud-stone)';
const oak = 'var(--hud-brass)';
const light = 'var(--hud-text)';
const cloth = 'var(--hud-portrait-mid)';
const ink = 'var(--hud-solid)';
const red = 'var(--hud-danger)';
const green = 'var(--hud-food)';
const stroke = (d: string, color = light, width = 1.6) =>
  '<path d="' + d + '" stroke="' + color + '" stroke-width="' + width + '" fill="none"/>';
const shape = (d: string, fill: string, edge = ink) =>
  '<path d="' + d + '" fill="' + fill + '" stroke="' + edge + '" stroke-width="1"/>';
const dot = (cx: number, cy: number, r: number, fill: string) =>
  '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="' + fill + '" stroke="' + ink + '" stroke-width="1"/>';
const metal = [oak, steel, gold];
const sword = (c: string) => shape('M9 20 22 4 29 2 27 10 12 23Z', c)
  + stroke('M12 20 26 5',light,1.3) + stroke('M10 22 5 27',oak,4)
  + stroke('M5 16 16 27',ink,4) + stroke('M5 16 16 27',gold,2) + dot(4,28,2,gold);
const mail = (c: string) => shape('M10 4Q16 13 22 4L29 10 26 17 22 15 23 26H9L10 15 6 17 3 10Z',c)
  + stroke('M9 8Q16 16 23 8M10 17H22M10 21H22',ink,1.4) + stroke('M7 11 10 9M22 9 25 11');
const rider = (c: string) => shape('M6 26Q7 18 15 14L11 13 7 17 3 14 10 5 11 1 15 5Q28 5 27 26Z',c)
  + stroke('M17 6Q25 9 23 22M15 8 8 15',ink) + stroke('M13 18 23 21M16 14 24 17') + dot(11,9,1.4,ink);
const archer = (c: string) => shape('M9 4H13L16 10 19 4H23Q19 13 24 15L22 26H10L8 15Q13 13 9 4Z',c)
  + stroke('M16 10V24M12 13L20 17M20 13L12 17M10 21H22',ink) + stroke('M11 6 14 11M21 6 18 11');
const arrow = (c: string) => stroke('M5 26 23 8',oak,3) + shape('M15 9 29 2 24 16 21 10Z',c,light)
  + shape('M3 19 11 12 10 20 3 27Z',red) + shape('M6 28 14 20 20 20 12 28Z',light);
const axe = shape('M8 4 21 14Q27 12 28 3Q22 7 19 3L14 7Z',steel)
  + stroke('M18 6 6 26',oak,4) + stroke('M18 6 6 26',light,1);
const pick = stroke('M21 6 6 26',oak,4) + shape('M7 4Q24 1 29 22L19 11Z',steel,light);
const saw = shape('M2 20 22 5 26 11 21 11 20 15 16 15 15 19 11 19 10 23 6 23Z',steel,light)
  + shape('M21 6 25 2 31 10 27 13Z',oak);
const cart = shape('M5 10 25 10 22 19H9Z',oak) + stroke('M8 15H23M9 11 12 18M20 11 18 18',ink)
  + stroke('M2 6 7 9 9 19H27',light,2) + dot(22,24,5,steel) + dot(22,24,1.5,ink);
const grain = stroke('M7 27 22 8',gold,2) + shape('M12 20Q5 17 10 10L14 17Q11 11 16 6L18 12 22 4 27 3 25 10 20 14 27 14 22 19 16 19 22 22Q13 26 12 20Z',gold)
  + stroke('M10 24 23 8',oak);
const book = shape('M3 6Q12 3 16 9 22 3 29 6V25Q21 22 16 27 9 22 3 25Z',light)
  + stroke('M16 9V26M6 13 12 15M6 17 12 19M20 14 26 12M20 18 26 16',oak);
const cross = shape('M13 2H19V9H26V15H19V28H13V15H6V9H13Z',gold,light);
const tower = shape('M6 26 9 13 6 10V4H11V8H15V4H19V8H23V4H27V10L24 13 26 26Z',steel)
  + stroke('M9 13H24M16 18V25',ink,2.5) + stroke('M10 15V23',light);
const wall = shape('M3 6H8V10H13V6H18V10H24V6H29V25H3Z',steel)
  + stroke('M3 14H29M3 20H29M10 14V20M21 14V20M16 20V25M5 20V25M26 20V25',ink,1.3);
const age = (n: number) => shape('M3 26V15L10 9 17 15V26Z',oak) + stroke('M2 15 10 7 18 15',light,2)
  + (n > 1 ? tower : shape('M15 26V12L22 4 28 12V26Z',steel))
  + (n > 2 ? shape('M3 10 2 2 8 6 13 1 18 6 25 2 23 10Z',gold) : '')
  + stroke('M19 25V13M14 18 19 12 24 18',ink,5) + stroke('M19 25V13M14 18 19 12 24 18',gold,2.6);
const shield = shape('M5 6 16 2 27 6 25 20 16 28 7 20Z',cloth,gold)
  + shape('M16 4 24 7 23 19 16 25Z',steel);
const bow = stroke('M5 4Q38 6 26 26',oak,3) + stroke('M5 4 26 26',light,1) + arrow(gold);
const ship = shape('M2 18Q19 21 30 15L25 25H8Z',oak)
  + shape('M15 2 15 16 4 16Z',light) + shape('M18 5 27 14 18 16Z',red)
  + stroke('M4 27Q9 25 15 27T28 27',steel);
const coin = dot(13,16,10,gold) + dot(13,16,7,oak) + shape('M13 10 18 16 13 22 8 16Z',gold);
const fire = shape('M15 29Q2 25 9 11L13 17Q17 11 14 2Q25 10 24 18L28 14Q30 28 15 29Z',red)
  + shape('M16 28Q11 27 13 20L16 22 20 15Q24 26 16 28Z',gold);
const wheel = dot(16,16,12,oak) + dot(16,16,9,ink)
  + stroke('M16 6V26M6 16H26M9 9 23 23M23 9 9 23',steel) + dot(16,16,3,gold);
const eye = shape('M2 16Q16 -1 30 16Q16 33 2 16Z',light) + dot(16,16,7,cloth) + dot(16,16,4,ink) + dot(18,14,1.5,light);
const scope = dot(16,16,10,red)+dot(16,16,6,light)+dot(16,16,3,ink)+stroke('M16 2V9M16 23V30M2 16H9M23 16H30',gold,2);
const trumpet = shape('M5 20 22 9 22 4 30 17 25 16 7 24Z',gold) + stroke('M10 20 14 26 21 21 19 15',red,2);
const banner = stroke('M7 3V28',oak,3) + shape('M8 4Q14 1 20 5L29 3 24 10 29 17Q22 21 16 16L8 17Z',red,gold);
const mill = shape('M10 28 12 13 20 13 22 28Z',oak) + stroke('M7 4 25 22M25 4 7 22',light,4)+dot(16,13,3,gold);
const ring = dot(16,16,11,gold)+dot(16,16,7,ink)+shape('M9 6 16 1 23 6 16 12Z',cloth,light);
const helmet = shape('M4 18Q4 3 16 3Q29 3 28 18L24 28 19 23V16H13V23L8 28Z',steel)
  + stroke('M6 14H26M16 4V21',gold,2.5);
const clothRoll = shape('M5 4H27V28H5Z',oak) + shape('M8 7H24V25H8Z',ink)
  + stroke('M11 7V25M16 7V25M21 7V25',light,2) + stroke('M8 11H24M8 15H24M8 19H24',red,2.5)
  + stroke('M4 5H28M4 27H28',gold,2.5);
const flask = shape('M12 3H20L19 12 27 24 24 28H8L5 24 13 12Z',cloth,light)
  + shape('M10 18H22L26 25 23 27H9L6 25Z',green) + dot(14,16,2,light)+dot(18,10,1.5,gold);
const crown = shape('M4 24 2 8 10 14 16 4 22 14 30 8 28 24Z',gold)
  + stroke('M5 20H27',red,2)+dot(16,15,2,light);
const rock = (c:string) => shape('M11 28 16 21 26 18 30 24 27 28Z',c) + stroke('M16 22 23 21 20 26',light,1);

function rank(picture: string, tier: number): string {
  let marks = '';
  for (let i = 0; i < tier; i++) marks += dot(16 + (i - (tier - 1) / 2) * 6, 29, 2.3, metal[tier - 1]!);
  return picture + marks;
}

// Secondary symbols identify the subject of a specialty. Use the broad
// silhouette for the subject, and a rim to separate the emblem at play size.
function withMark(picture: string, emblem: string): string {
  return picture + dot(23,23,9,ink) + '<g transform="translate(15 15) scale(.5)">' + emblem + '</g>';
}

type Study = Exclude<ResearchableTechnologyType, `${string}-upgrade`>;
const studies = {
  'feudal-age': age(1), 'castle-age': age(2), 'imperial-age': age(3),
  loom: clothRoll, wheelbarrow: cart, 'hand-cart': cart + dot(10,24,5,steel) + dot(10,24,1.5,ink),
  'town-watch': eye, 'town-patrol': withMark(eye, tower),
  forging: rank(sword(oak),1), 'iron-casting': rank(sword(steel),2), 'blast-furnace': rank(sword(gold),3),
  'scale-mail-armor': rank(mail(oak),1), 'chain-mail-armor': rank(mail(steel),2), 'plate-mail-armor': rank(mail(gold),3),
  'scale-barding-armor': rank(rider(oak),1), 'chain-barding-armor': rank(rider(steel),2), 'plate-barding': rank(rider(gold),3),
  fletching: rank(arrow(oak),1), 'bodkin-arrow': rank(arrow(steel),2), bracer: rank(arrow(gold),3),
  'padded-archer-armor': rank(archer(oak),1), 'leather-archer-armor': rank(archer(steel),2), 'ring-archer-armor': rank(archer(gold),3),
  'double-bit-axe': axe, 'bow-saw': saw, 'two-man-saw': saw + stroke('M3 17 9 26',oak,4),
  'gold-mining': pick + rock(gold), 'gold-shaft-mining': rank(pick + rock(gold),2),
  'stone-mining': pick + rock(steel), 'stone-shaft-mining': rank(pick + rock(steel),2),
  'horse-collar': ring, 'heavy-plow': withMark(grain, wheel), 'crop-rotation': withMark(grain,mill),
  'siege-engineers': withMark(wheel, axe), sappers: withMark(pick,wall), hoardings: withMark(wall,shield),
  guilds: withMark(coin,axe), coinage: coin, caravan: withMark(cart,coin), spies: withMark(eye,coin),
  banking: withMark(coin,crown), chemistry: flask, bloodlines: withMark(rider(steel),cross),
  husbandry: rider(oak), squires: withMark(helmet, sword(steel)),
  'block-printing': book, sanctity: withMark(cross,shield), faith: cross, illumination: withMark(book,fire),
  theocracy: withMark(cross,crown), 'herbal-medicine': withMark(flask,cross), heresy: withMark(fire,cross),
  redemption: withMark(book,tower), atonement: withMark(book,cross), fervor: withMark(cross,fire),
  'murder-holes': withMark(tower,arrow(steel)), 'guard-tower': tower, keep: withMark(tower,crown),
  conscription: trumpet, ballistics: scope, 'thumb-ring': withMark(ring,arrow(steel)), 'parthian-tactics': withMark(bow,rider(oak)),
  careening: withMark(ship,shield), 'dry-dock': withMark(ship,wall), shipwright: withMark(ship,axe),
  'cannon-galleon-unlock': withMark(ship,fire), 'bombard-tower-unlock': withMark(tower,fire),
  masonry: wall, architecture: withMark(wall,tower), 'treadmill-crane': wheel, 'heated-shot': withMark(fire,arrow(gold)),
  'fortified-wall': rank(wall,2), crenellations: withMark(tower,wall),
  atheism: withMark(banner,cross), berserkergang: withMark(axe,fire), 'el-dorado': withMark(helmet,coin),
  shatagni: withMark(fire,scope), 'recurve-bow': bow, farimba: withMark(rider(gold),sword(steel)),
  kasbah: withMark(tower,banner), sultans: withMark(crown,coin), carrack: ship, 'garland-wars': withMark(sword(gold),grain),
  yeomen: withMark(bow,tower), logistica: withMark(rider(steel),helmet), 'furor-celtica': withMark(wheel,fire),
  rocketry: withMark(arrow(gold),fire), 'bearded-axe': withMark(axe,arrow(steel)), anarchy: withMark(helmet,banner),
  perfusion: withMark(helmet,trumpet), kataparuto: withMark(wheel,arrow(gold)), shinkichon: withMark(wheel,scope),
  drill: withMark(wheel,trumpet), mahouts: withMark(banner,rider(steel)), zealotry: withMark(rider(oak),fire),
  supremacy: withMark(crown,sword(gold)), artillery: withMark(scope,fire),
} satisfies Record<Study, string>;

export function technologyPicture(tech: string, cls = 'hud-command-glyph'): string {
  if (tech.endsWith('-upgrade')) {
    const type = tech.slice(0, -8) as UnitType;
    const unit = portrait(type);
    if (unit) return '<span class="hud-promotion">' + unit + unitRoleGlyph(unitGlyphRole(type), cls) + '</span>';
  }
  if (!Object.hasOwn(studies, tech)) return researchGlyph(cls);
  return '<svg class="' + cls + '" viewBox="0 0 32 32" aria-hidden="true" focusable="false" stroke-linejoin="round" stroke-linecap="round">'
    + studies[tech as Study] + '</svg>';
}
