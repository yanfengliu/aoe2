import { readFile } from 'node:fs/promises';

// SETUP=arena visits the actual map picker. The product starts no simulation
// or renderer here. Vite copies these inputs without content hashes, so the
// source/bundle check alone cannot detect a stale picture.
export async function captureSetupMap(page, port, key, outputPath) {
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
  const served = await page.request.get(url);
  if (!served.ok() || !source.equals(await served.body()) || !source.equals(await readFile('dist/' + name))) {
    throw new Error('The setup illustration is stale. Rebuild before capturing ' + key);
  }
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.screenshot({ path: outputPath, animations: 'disabled', fullPage: false });
  console.log('saved ' + outputPath);
}
