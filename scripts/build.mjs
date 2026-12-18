import { createHash } from 'node:crypto';
import { copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const dist = join(root, 'dist');
// Only the files named below belong on the public site.
const pages = ['index.html', 'quote.html', 'booking.html', 'thank-you.html', 'privacy.html', '404.html'];
const staticFiles = ['images/casa-vera-logo.png', 'sitemap.xml', 'robots.txt'];
const assets = [
  'styles.css', 'site.mjs', 'site-config.mjs', 'quote.js', 'booking.js',
  'lib/domain.mjs', 'lib/request.mjs'
];

// Keep ES modules together so their relative imports work. A change to any
// stylesheet or module gets a fresh URL even behind a second caching layer.
const hash = createHash('sha256');
for (const name of assets) hash.update(name).update(await readFile(join(root, name)));
const assetDir = 'assets/' + hash.digest('hex').slice(0, 16);
await rm(dist, { recursive: true, force: true });
for (const file of [...staticFiles, ...assets]) {
  const target = join(dist, assets.includes(file) ? assetDir : '', file);
  await mkdir(dirname(target), { recursive: true });
  await copyFile(join(root, file), target);
}
for (const file of pages) {
  const html = await readFile(join(root, file), 'utf8');
  const output = html.replace(/(href|src)="\/?([^"]+)"/g, (match, attr, name) =>
    assets.includes(name) ? attr + '="/' + assetDir + '/' + name + '"' : match);
  if (!output.includes('/' + assetDir + '/styles.css')) throw new Error('Check stylesheet in ' + file);
  await writeFile(join(dist, file), output);
}
console.log('Built ' + pages.length + ' pages with ' + assetDir);
