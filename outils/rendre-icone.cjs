// Rend src/icone.svg en PNG 1024 x 1024 (fond transparent) : python3 construire.py en tire .ico, .icns et .png.
// Usage : node outils/rendre-icone.cjs   (nécessite Playwright et Chromium)
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

(async () => {
  const racine = path.resolve(__dirname, '..');
  const svg = fs.readFileSync(path.join(racine, 'src', 'icone.svg'), 'utf8');
  const navigateur = await chromium.launch();
  const page = await navigateur.newPage({ viewport: { width: 1024, height: 1024 }, deviceScaleFactor: 1 });
  await page.setContent(`<!doctype html><html><body style="margin:0;background:transparent">${svg.replace('<svg ', '<svg width="1024" height="1024" ')}</body></html>`);
  await page.screenshot({ path: path.join(racine, 'src', 'icone-1024.png'), omitBackground: true, clip: { x: 0, y: 0, width: 1024, height: 1024 } });
  await navigateur.close();
  console.log('src/icone-1024.png');
})();
