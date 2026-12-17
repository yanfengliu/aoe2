// Keep all frames in one paused match. Screenshot duration varies by GPU
// and must never decide how far an object moves between two pictures.
export function frameSequence(env) {
  function positive(key, fallback, max) {
    const value = env[key] ?? String(fallback);
    if (!/^[1-9]\d*$/.test(value) || Number(value) > max) {
      throw new Error(`${key} requires an integer from 1 to ${max}.`);
    }
    return Number(value);
  }
  return {
    count: positive('FRAMES', 1, 600),
    ms: positive('FRAME_MS', 100, 100),
    finished: env.FINISH_MS !== undefined,
  };
}

export async function captureSequence(page, path, { count, ms, finished }) {
  let first;
  let previous;
  for (let frame = 0; frame < count; frame++) {
    if (frame > 0) {
      const { tick, after, ticksAdvanced, refusedBecause } = await page.evaluate(delta => {
        const current = () => window.__AOE2_TEST__.getRenderState().tick;
        const tick = current();
        const report = window.advanceTime(delta);
        return { tick, after: current(), ...report };
      }, ms);
      first ??= tick;
      const expected = first + (finished ? 0 : Math.floor(frame * ms / 100));
      if (tick !== (previous ?? first) || after !== expected || ticksAdvanced !== after - tick
        || refusedBecause !== (finished ? 'match-over' : null)) {
        throw new Error(`Frame ${frame} expected tick ${expected}, got ${tick} to ${after} (${refusedBecause ?? 'live'}).`);
      }
      previous = after;
    }
    const file = frame === 0 ? path : `${path.slice(0, -4)}-${String(frame).padStart(3, '0')}.png`;
    await page.screenshot({ path: file, fullPage: false });
    console.log(`saved ${file}`);
  }
}
