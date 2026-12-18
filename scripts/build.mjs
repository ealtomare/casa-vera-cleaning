import { copyFile, mkdir, rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const dist = join(root, 'dist');
// Only these public assets should be available on the website.
const publicFiles = [
  'index.html', 'quote.html', 'booking.html', 'thank-you.html', 'privacy.html', '404.html',
  'styles.css', 'images/casa-vera-logo.png', 'sitemap.xml', 'robots.txt',
  'site.mjs', 'site-config.mjs', 'quote.js', 'booking.js', 'lib/domain.mjs', 'lib/request.mjs'
];

await rm(dist, { recursive: true, force: true });
for (const file of publicFiles) {
  const target = join(dist, file);
  await mkdir(dirname(target), { recursive: true });
  await copyFile(join(root, file), target);
}
console.log(`Built ${publicFiles.length} public files in dist/.`);
