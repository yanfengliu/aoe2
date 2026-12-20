/** Run in the browser with page.evaluate. Compare every byte of the same
 * PNG captures without copying megabytes of image text into Playwright's
 * protocol and trace. Read the tick and renderer counters before yielding. */
export async function measureFrame() {
  const api = window.__AOE2_TEST__!;
  const tick = api.getRenderState().tick;
  const image = api.captureWorldFrame().dataUrl;
  const { metrics, projectedShadowTriangles: projected } = api.getWorldRendererState();
  if (!image.startsWith('data:image/png;base64,')) throw Error('Expected a PNG capture');
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(image));
  return { tick, metrics, projected, digest: Array.from(new Uint8Array(digest)) };
}
