// Refait les captures d'écran du README (docs/) à partir de la version construite dans dist/.
// Usage : node outils/captures-readme.cjs   (nécessite Playwright, Chromium et Pillow)
const { execFileSync } = require('child_process');
const path = require('path');
const { RACINE, FICHIER, Z, lancerNavigateur, nouveauContexte, repondre } = require('../tests/outils.cjs');

const page = `file://${FICHIER}`;
const heure = (jour) => new Date(`2026-12-${String(jour).padStart(2, '0')}T17:00:00Z`);

(async () => {
  const navigateur = await lancerNavigateur();
  const contexte = await nouveauContexte(navigateur, { heure: heure(5), viewport: { width: 1440, height: 1040 }, deviceScaleFactor: 2, colorScheme: 'light' });
  const p = await contexte.newPage();
  const ouvrir = async (vue) => {
    await p.goto('about:blank');
    await p.goto(`${page}#${vue}`);
    await p.evaluate(() => document.fonts.ready);
  };
  const capturer = async (nom) => {
    // WebP : les dégradés restent lisses, pour un fichier environ huit fois plus petit qu'en PNG.
    const image = await p.screenshot({ animations: 'disabled' });
    execFileSync('python3', ['-c', 'import io, sys; from PIL import Image; Image.open(io.BytesIO(sys.stdin.buffer.read())).convert("RGB").save(sys.argv[1], "WEBP", quality=90, method=6)', path.join(RACINE, 'docs', nom)], { input: image });
    console.log(`docs/${nom}`);
  };

  // Cinq jours de pratique, puis la question du 10 décembre, pas encore faite.
  for (const jour of [5, 6, 7, 8, 9]) {
    await contexte.clock.setFixedTime(heure(jour));
    await ouvrir('jour');
    await repondre(p, Z, 'Je prendrais d’abord le temps de parler avec la personne, en privé.', 'Je ferais un suivi quelques jours plus tard.');
  }
  await contexte.clock.setFixedTime(heure(10));
  await ouvrir('jour');
  await capturer('apercu.webp');
  await p.click('#btn-theme');
  await capturer('apercu-sombre.webp');
  await p.click('#btn-theme');

  await ouvrir('competences');
  for (const nom of ['empathie', 'communication']) await p.check(`.puce input[value="${nom}"]`, { force: true });
  await p.click('#zone-situation >> button:has-text("Vérifier")');
  await p.waitForSelector('.correction');
  await p.evaluate(() => window.scrollTo(0, 0));
  await capturer('competences.webp');
  await navigateur.close();
})();
