import { roundel } from './roundel.mjs';
import { headband, desertWrap } from './headcloth.mjs';
import { northernCap, courtCap, hideCap } from './militaryCaps.mjs';
import { wolfHood, jaguarHood } from './mantles.mjs';
import { crest } from './feathers.mjs';
// Small original costume pieces use the same faceted materials as the
// settlement. Select named subassemblies of the larger studio props
// so a helmet crest never drags its display stand through the battlefield.
import { recipe } from './studio.mjs';
import { box, round, group, fit, team, brass, beam } from './joinery.mjs';

function detail(id, piece, w, d, h) {
  const source = recipe(id);
  const part = source.getObjectByName(piece);
  if (!part) throw new Error('Missing Form Foundry component ' + id + '/' + piece);
  const root = group();
  fit(root, part.removeFromParent(), 0, 0, w, d, h);
  return root;
}

function torchlight() {
  const root = group();
  round(root, beam, 0, 0.495, 0, 0.029, 0.99);
  const lamp = detail('lantern-signpost', 'HangingLantern', 0.214, 0.214, 0.315);
  lamp.position.set(0, 0.657, 0.157);
  root.add(lamp);
  box(root, brass, 0, 0.969, 0.114, 0.063, 0.052, 0.337);
  return root;
}

function streamer() {
  const root = group();
  round(root, beam, 0, 0.493, 0, 0.025, 0.986);
  for (let i = 0; i < 5; i++) {
    const height = 0.263 - 0.045 * i;
    box(root, i === 1 ? brass : team, 0.033 * Math.cos(i), 0.837 - 0.018 * i, -0.044 - i * 0.088, 0.052, height, 0.104);
  }
  round(root, brass, 0, 1.01, 0, 0.049, 0.097, 0.003);
  return root;
}

export function insignia() {
  return {
    crown: detail('jeweled-crown-cushion', 'RoyalCrown', 0.358, 0.358, 0.236),
    armet: crest('royal'),
    streamer: streamer(),
    lamp: torchlight(),
    roundel: roundel(),
    hideCap: hideCap(),
    wolfHood: wolfHood(),
    jaguarHood: jaguarHood(),
    northernCap: northernCap(),
    headband: headband(),
    courtCap: courtCap(),
    desertWrap: desertWrap(),
  };
}
