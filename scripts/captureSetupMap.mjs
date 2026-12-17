import { readFile } from 'node:fs/promises';

// Playwright API requests bypass page routing. Use the same socket as
// the page when the caller has reserved a local capture port.
async function readPicture(page, url, client) {
  if (client) {
    const served = await client.read(url);
    return served.status === 200 ? served.body : null;
  }
  const served = await page.request.get(url);
  return served.ok() ? served.body() : null;
}

// SETUP=arena visits the actual map picker. The product starts no simulation
// or renderer here. Vite copies these inputs without content hashes, so the
// source/bundle check alone cannot detect a stale picture.
/** @param {{read(url: string): Promise<{status: number, body: Buffer}>} | null} [client] */
export async function captureSetupMap(page, port, key, outputPath, client) {
  await page.goto(`http://127.0.0.1:${port}/`);
  const select = page.locator('[data-setup="map"]');
  const options = await select.locator('option').evaluateAll(nodes => nodes.map(node => node.value));
  if (!options.includes(key)) throw new Error('SETUP must be a playable map. Choose ' + options.join(', '));
  await select.selectOption(key);
  const url = await page.locator('[data-setup-scene]').evaluate(async image => {
    await image.decode();
    return image.src;
  });
  const name = `scenes/${key}.webp`;
  if (url !== new URL(name, page.url()).href) throw new Error('Wrong setup image for ' + key);
  const source = await readFile('public/' + name);
  const served = await readPicture(page, url, client);
  if (!served || !source.equals(served) || !source.equals(await readFile('dist/' + name))) {
    throw new Error('The setup illustration is stale. Rebuild before capturing ' + key);
  }
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.screenshot({ path: outputPath, animations: 'disabled', fullPage: false });
  console.log('saved ' + outputPath);
}
