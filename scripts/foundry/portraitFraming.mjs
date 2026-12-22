// Keep the face legible at 28px. Reserve a clear margin for the crest or
// the tip of the muzzle, independently of the shaft in a soldier's hand.
// An elephant, a building or an engine needs its complete silhouette.
export function portraitCrop(bounds, head, width) {
  const [x1, y1, x2, y2] = bounds;
  if (x2 <= x1 || y2 <= y1) throw Error('Empty tile');
  if (!head) {
    const side = Math.max(x2 - x1, y2 - y1) * 1.09;
    return [(x1 + x2 - side) / 2, (y1 + y2 - side) / 2, side, side];
  }
  const { x, y, mounted, worker } = head;
  if (x < x1 || x > x2 || y < y1 || y > y2) throw Error('Clipped head');
  if (mounted) {
    const side = Math.max(width * 0.23, (x2 - x) / 0.642, (y - y1) / 0.405);
    return [x - side * 0.31, Math.min(y - side * 0.315, y1 - side * 0.04), side, side];
  }
  const side = Math.max(width * (worker ? 0.167 : 0.183), (y - y1) / 0.555);
  return [x - side * 0.5, Math.min(y1 - side * 0.04, y - side * 0.45), side, side];
}

// Point a bow, banner or throwing arm into the clear corner. Units sharing
// the same underlying model can still present a recognisable silhouette.
const yawByFamily = {
  'cavalry-archer': -0.58, 'heavy-cavalry-archer': -0.59, mangudai: -1.16,
  camel: -0.61, mameluke: -1.08, missionary: -0.45, 'war-elephant': -0.88,
  cataphract: -0.51, tarkan: -1.06, 'light-cavalry': -0.61,
  'hand-cannoneer': -0.7, 'throwing-axeman': 0.43, 'long-swordsman': -0.12,
  onager: -0.43, 'siege-onager': -1.52, 'heavy-scorpion': -0.52, 'bombard-cannon': -0.75,
  galleon: -0.72, 'trade-cart': -1.04, 'war-wagon': -0.6,
};

export function portraitYaw(type, fallback) {
  return yawByFamily[type.replace(/^elite-/, '')] ?? fallback;
}
