// Equipment and civic emblems use a 32-unit drawing board.
import type { ResearchableTechnologyType, UnitType } from '../../../game/simulation/types';
import { archerCoats, bodkin, feather, barding, infantryMail, missiles, swordStudies } from './armouryArt';
import { ages, barrow, loom, wagon, watch as eye, watchtower as tower } from './townArt';
import { portrait } from './portrait';
import { unitGlyphRole, unitRoleGlyph } from './unitGlyphs';
import { researchGlyph } from './glyphs';
import { axe, collar, crosscut, frameSaw, mining, pick, plough, wheat, wheel } from './craftArt';
import { book, candle, coin, cross, crown, fire, flask, mill, mitre, ring, withMark } from './illuminatedArt';
import { bay, bow, helmet, shield, standard, sword, target, trumpet } from './militaryArt';
import { battlements, bombard, masonry, ship } from './engineeringArt';

type Study = Exclude<ResearchableTechnologyType, `${string}-upgrade`>;
const studies = {
  'feudal-age': ages[0], 'castle-age': ages[1], 'imperial-age': ages[2],
  loom, wheelbarrow: barrow, 'hand-cart': wagon,
  'town-watch': eye, 'town-patrol': withMark(eye, tower),
  forging: swordStudies[0], 'iron-casting': swordStudies[1], 'blast-furnace': swordStudies[2],
  'scale-mail-armor': infantryMail[0], 'chain-mail-armor': infantryMail[1], 'plate-mail-armor': infantryMail[2],
  'scale-barding-armor': barding[0], 'chain-barding-armor': barding[1], 'plate-barding': barding[2],
  fletching: missiles[0], 'bodkin-arrow': missiles[1], bracer: missiles[2],
  'padded-archer-armor': archerCoats[0], 'leather-archer-armor': archerCoats[1], 'ring-archer-armor': archerCoats[2],
  'double-bit-axe': axe, 'bow-saw': frameSaw, 'two-man-saw': crosscut,
  'gold-mining': mining(true), 'gold-shaft-mining': mining(true, true),
  'stone-mining': mining(false), 'stone-shaft-mining': mining(false, true),
  'horse-collar': collar, 'heavy-plow': plough, 'crop-rotation': withMark(wheat, mill),
  'siege-engineers': withMark(wheel, axe), sappers: withMark(pick, masonry), hoardings: withMark(battlements, shield),
  guilds: withMark(coin, axe), coinage: coin, caravan: withMark(wagon, coin), spies: withMark(eye, coin),
  banking: withMark(coin, crown), chemistry: flask, bloodlines: withMark(bay, cross),
  husbandry: bay, squires: withMark(helmet, sword),
  'block-printing': book, sanctity: withMark(mitre, shield), faith: cross, illumination: withMark(book, candle),
  theocracy: withMark(mitre, crown), 'herbal-medicine': withMark(flask, cross), heresy: withMark(fire, cross),
  redemption: withMark(book, tower), atonement: withMark(book, cross), fervor: withMark(cross, fire),
  'murder-holes': withMark(tower, bodkin), 'guard-tower': tower, keep: withMark(tower, crown),
  conscription: trumpet, ballistics: target, 'thumb-ring': ring, 'parthian-tactics': withMark(bow, bay),
  careening: withMark(ship, shield), 'dry-dock': withMark(ship, masonry), shipwright: withMark(ship, axe),
  'cannon-galleon-unlock': withMark(ship, bombard), 'bombard-tower-unlock': withMark(tower, bombard),
  masonry, architecture: withMark(masonry, tower), 'treadmill-crane': wheel, 'heated-shot': withMark(fire, feather),
  'fortified-wall': battlements, crenellations: withMark(tower, battlements),
  atheism: withMark(standard, cross), berserkergang: withMark(axe, fire), 'el-dorado': withMark(helmet, coin),
  shatagni: withMark(fire, target), 'recurve-bow': bow, farimba: withMark(bay, sword),
  kasbah: withMark(tower, standard), sultans: withMark(crown, coin), carrack: ship, 'garland-wars': withMark(sword, wheat),
  yeomen: withMark(bow, tower), logistica: withMark(bay, helmet), 'furor-celtica': withMark(wheel, fire),
  rocketry: withMark(feather, fire), 'bearded-axe': withMark(axe, bodkin), anarchy: withMark(helmet, standard),
  perfusion: withMark(helmet, trumpet), kataparuto: withMark(wheel, feather), shinkichon: withMark(wheel, target),
  drill: withMark(wheel, trumpet), mahouts: withMark(standard, bay), zealotry: withMark(bay, fire),
  supremacy: withMark(crown, sword), artillery: withMark(bombard, fire),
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
