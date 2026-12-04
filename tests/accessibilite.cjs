// Audit d'accessibilité axe-core (WCAG 2.2 AA et bonnes pratiques), en mode clair et en mode sombre :
// toutes les vues, options de voix, dictée et enregistrement simulés, mode sérieux, avis de nouvelle version,
// bouton « Mettre à jour maintenant » de la copie installée.
// Usage : node tests/accessibilite.cjs [fichier HTML]   (axe-core : npm install --prefix tests)
const fs = require('fs');
const { VERSION, PAGE, Z, executer, lancerNavigateur, nouveauContexte, versionPubliee, copieInstallee } = require('./outils.cjs');

let axe;
try {
  axe = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
} catch {
  console.error('axe-core est introuvable. Installe-le avec : npm install --prefix tests');
  process.exit(1);
}
const [MAJEURE, MINEURE] = VERSION.split('.').map(Number);
const SUIVANTE = `${MAJEURE}.${MINEURE + 1}`;

executer('Accessibilité (axe-core)', async (bilan) => {
  bilan.permettre(/Failed to load resource.*api\.github\.com/); // connexion coupée simulée
  const navigateur = await lancerNavigateur();
  const copie = copieInstallee();

  async function auditer(contexte, p, nom) {
    const cdp = await contexte.newCDPSession(p);
    await cdp.send('Runtime.evaluate', { expression: axe });
    const { result } = await cdp.send('Runtime.evaluate', {
      expression: `axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice'] }).then((r) => JSON.stringify(r.violations.map((v) => ({
        id: v.id, impact: v.impact, n: v.nodes.length, cible: v.nodes.slice(0, 3).map((n) => n.target.join(' ')), resume: v.nodes[0]?.failureSummary?.slice(0, 260),
      }))))`,
      awaitPromise: true,
      returnByValue: true,
    });
    const violations = JSON.parse(result.value);
    const details = violations.map((v) => `\n    - ${v.id} (${v.impact}, ${v.n}) ${v.cible.join(' | ')}\n      ${v.resume}`).join('');
    bilan.verifier(violations.length === 0, `${nom} : ${violations.length} violation(s)${details}`);
  }

  for (const schema of ['light', 'dark']) {
    const c = await nouveauContexte(navigateur, { colorScheme: schema, github: versionPubliee(SUIVANTE) });
    const p = bilan.surveiller(await c.newPage(), schema);
    await p.goto(`${PAGE}#jour`);
    await p.waitForSelector(`${Z} .exercice`);
    await p.waitForSelector('#bandeau-maj:not([hidden])', { timeout: 10000 });
    await p.check('input[name="format-jour"][value="mixte"]');
    await p.click(`${Z} .details-voix summary`);
    await p.check(`${Z} .options-voix input >> nth=0`);
    await p.check(`${Z} .options-voix input >> nth=1`);
    await p.click(`${Z} >> button:has-text("Tester la dictée")`);
    await p.waitForTimeout(100);
    await p.evaluate(() => window.__dire('un essai', true));
    await auditer(c, p, `[${schema}] jour : bandeau de nouvelle version, format mélangé, options de voix, test de la dictée`);
    await p.click(`${Z} >> text="Commencer"`);
    await p.waitForFunction(() => document.querySelector('#zone-exercice-jour .voix-apercu')?.videoWidth > 0, null, { timeout: 10000 });
    await auditer(c, p, `[${schema}] jour : réflexion avec aperçu de la caméra`);
    await p.click(`${Z} >> text=Afficher les questions`);
    await p.waitForTimeout(300);
    await p.evaluate(() => window.__dire('je parlerais calmement', false));
    await auditer(c, p, `[${schema}] jour : réponse en cours (dictée et enregistrement)`);
    await p.evaluate(() => window.__dire('je parlerais calmement à la personne', true));
    if (await p.isVisible(`${Z} >> text=Passer à la question 2`)) await p.click(`${Z} >> text=Passer à la question 2`);
    await p.waitForTimeout(300);
    await p.evaluate(() => window.__dire('et je ferais un suivi', true));
    await p.waitForTimeout(1200);
    await p.click(`${Z} >> button:has-text("Terminer")`);
    await p.waitForSelector(`${Z} .zone-enregistrements video`, { timeout: 10000 });
    await p.click(`${Z} .details-copie summary`);
    await auditer(c, p, `[${schema}] jour : fin, célébration, enregistrements, texte copié`);
    await p.goto(`${PAGE}#pratique`);
    await p.waitForSelector('#vue-pratique:not([hidden]) .figure-graphe');
    await p.selectOption('#filtre-longueur', 'moyenne');
    await p.click('.vue-tableau summary');
    await p.click('#btn-serie');
    await auditer(c, p, `[${schema}] pratique : filtres, tuiles de série, historique, série de 5`);
    await p.goto(`${PAGE}#reglages`);
    await p.waitForSelector('#vue-reglages:not([hidden]) #etat-maj .lien-telecharger-maj');
    await auditer(c, p, `[${schema}] réglages : nouvelle version disponible`);
    await p.check('#case-serieux');
    await auditer(c, p, `[${schema}] réglages : mode sérieux`);
    await p.goto(`${PAGE}#jour`);
    await p.waitForSelector(`${Z} .exercice`);
    await auditer(c, p, `[${schema}] jour : mode sérieux`);
    await p.goto(`${PAGE}#nouveautes`);
    await p.waitForSelector('#vue-nouveautes:not([hidden]) #etat-maj-nouveautes .lien-telecharger-maj');
    await auditer(c, p, `[${schema}] nouveautés : nouvelle version disponible`);
    await c.close();

    // État de la vérification : à jour (vert) et échec (ambre).
    for (const [cas, github] of [['version à jour', versionPubliee(VERSION)], ['vérification impossible', 'reseau']]) {
      const c2 = await nouveauContexte(navigateur, { colorScheme: schema, github });
      const p2 = bilan.surveiller(await c2.newPage(), `${schema} ${cas}`);
      await p2.goto(`${PAGE}#reglages`);
      await p2.waitForFunction(() => /plus récente|pas pu se faire/.test(document.getElementById('etat-maj').textContent), null, { timeout: 10000 });
      await auditer(c2, p2, `[${schema}] réglages : ${cas}`);
      await c2.close();
    }

    // Copie installée : bouton « Mettre à jour maintenant », puis texte d'aide de la mise à jour lancée.
    const c3 = await nouveauContexte(navigateur, { colorScheme: schema, github: versionPubliee(SUIVANTE) });
    const p3 = bilan.surveiller(await c3.newPage(), `${schema} copie installée`);
    await p3.goto(`${copie.page}#reglages`);
    await p3.waitForSelector('#bandeau-maj:not([hidden]) .btn-mettre-a-jour', { timeout: 10000 });
    await auditer(c3, p3, `[${schema}] copie installée : bouton « Mettre à jour maintenant » (bandeau et réglages)`);
    await p3.click('#bandeau-maj .btn-mettre-a-jour');
    await p3.waitForSelector('#etat-maj .aide-maj .lien-zip-maj');
    await auditer(c3, p3, `[${schema}] copie installée : mise à jour lancée`);
    await c3.close();
  }
  copie.supprimer();
  await navigateur.close();
});
