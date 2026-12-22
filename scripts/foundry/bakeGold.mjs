import { packGeometry } from './packing.mjs';
import { dapple } from './dapple.mjs';
import { silhouette } from './silhouette.mjs';
import { lodes, nativeGold } from './nativeGold.mjs';

function neutral(hex) {
  return [hex, 0];
}

export function bakeGold() {
  return Object.fromEntries(
    lodes.map((id) => {
      const body = nativeGold(id, false);
      const close = nativeGold(id, true);
      try {
        const frame = body.boundingBox.clone().union(close.boundingBox);
        const result = packGeometry(body, neutral, undefined, frame);
        const { points, faces } = packGeometry(close, neutral, undefined, frame);
        result.close = { points, faces };
        result.hull = silhouette(body, false, false, frame);
        result.shade = dapple(id, body, frame);
        return [id, result];
      } finally {
        body.dispose();
        close.dispose();
      }
    }),
  );
}
