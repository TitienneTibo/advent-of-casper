// Audit d'accessibilité axe-core (WCAG 2.2 AA et bonnes pratiques), en mode clair et en mode sombre :
// toutes les vues, options de voix, dictée et enregistrement simulés, exercice de compétences, question personnelle,
// décompte, téléphone, mode sérieux, avis de nouvelle version, bouton « Mettre à jour maintenant » de la copie installée.
// Les parcours sont indépendants et tournent en même temps.
// Usage : node tests/accessibilite.cjs [fichier HTML]   (axe-core : npm install --prefix tests)
const fs = require('fs');
const { VERSION, PAGE, Z, P, SITUATIONS, executer, lancerNavigateur, nouveauContexte, versionPubliee, copieInstallee } = require('./outils.cjs');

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

  const parcoursPrincipal = async (schema) => {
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
  };

  // Compétences : avec la liste, corrigée, puis de mémoire.
  const parcoursCompetences = async (schema) => {
    const c = await nouveauContexte(navigateur, { colorScheme: schema });
    const p = bilan.surveiller(await c.newPage(), `${schema} compétences`);
    p.setDefaultTimeout(15000);
    const situationAffichee = async () => {
      const texte = (await p.textContent('#zone-situation .situation-texte p')).replace(/\u00a0/g, ' ');
      return SITUATIONS.find((s) => s.texte.replace(/'/g, '’').slice(0, 40) === texte.slice(0, 40));
    };
    await p.goto(`${PAGE}#competences`);
    await p.waitForSelector('#zone-situation .puce');
    // Une trouvée, une oubliée, une défendable et une en trop : tous les cas de la correction.
    const { presentes, defendables } = await situationAffichee();
    const connues = [...presentes, ...defendables].map((x) => x.competence);
    const enTrop = ['motivation', 'équité', 'résilience', 'collaboration', 'empathie', 'communication', 'éthique'].find((x) => !connues.includes(x));
    for (const nom of [presentes[0].competence, defendables[0].competence, enTrop]) await p.check(`#zone-situation .puce input[value="${nom}"]`);
    await auditer(c, p, `[${schema}] compétences : choix dans la liste`);
    await p.click('#zone-situation >> text="Vérifier"');
    await p.waitForSelector('#zone-situation .correction');
    await auditer(c, p, `[${schema}] compétences : correction (trouvée, oubliée, défendable, en trop)`);
    await p.click('text=Situation suivante');
    await p.check('#zone-situation input[name="mode-competences"][value="memoire"]');
    await p.click('#zone-situation >> text="Vérifier"');
    await p.waitForSelector('#aide-verification:not([hidden])');
    await auditer(c, p, `[${schema}] compétences : de mémoire, champ vide signalé`);
    await p.fill('#saisie-competences', 'empatie, travail d’équipe, courage');
    await auditer(c, p, `[${schema}] compétences : de mémoire, noms reconnus et inconnus`);
    await p.press('#saisie-competences', 'Enter');
    await p.waitForSelector('#zone-situation .correction');
    await auditer(c, p, `[${schema}] compétences : correction de mémoire`);
    await c.close();
  };

  // Question personnelle dans la pratique, puis décompte avec sa séance choisie et une date ajoutée.
  const parcoursPersonnel = async (schema) => {
    const c = await nouveauContexte(navigateur, { colorScheme: schema });
    const p = bilan.surveiller(await c.newPage(), `${schema} question personnelle`);
    p.setDefaultTimeout(15000);
    await p.goto(`${PAGE}#pratique`);
    await p.waitForSelector('#vue-pratique:not([hidden])');
    await p.check('#filtre-personnelles');
    await p.selectOption('#filtre-competence', 'motivation');
    for (let i = 0; i < 80 && !(await p.locator(`${P} .badge-personnelle`).count()); i += 1) await p.click('#btn-tirer');
    await auditer(c, p, `[${schema}] pratique : questions personnelles activées, question tirée`);
    await p.click(`${P} >> text="Commencer"`);
    await p.click(`${P} >> text=Afficher les questions`);
    await auditer(c, p, `[${schema}] pratique : réponse à une question personnelle`);
    await p.goto(`${PAGE}#jour`);
    await p.click('#carte-decompte summary');
    await p.fill('#date-ajoutee', '2027-04-22');
    await p.click('#carte-decompte form button');
    await p.click('#carte-decompte summary');
    await auditer(c, p, `[${schema}] jour : décompte, date ajoutée et choisie`);
    await c.close();
  };

  // Téléphone : onglets en bas, une colonne.
  const parcoursTelephone = async (schema) => {
    const c = await nouveauContexte(navigateur, { colorScheme: schema, viewport: { width: 390, height: 844 }, hasTouch: true });
    const p = bilan.surveiller(await c.newPage(), `${schema} téléphone`);
    p.setDefaultTimeout(15000);
    for (const vue of ['jour', 'pratique', 'competences', 'reglages', 'nouveautes']) {
      await p.goto(`${PAGE}#${vue}`);
      await p.waitForSelector(`#vue-${vue}:not([hidden]) h1`);
      await auditer(c, p, `[${schema}] téléphone : ${vue}`);
    }
    await c.close();
  };

  const parcoursMisesAJour = async (schema) => {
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
  };

  const parcours = [parcoursPrincipal, parcoursCompetences, parcoursPersonnel, parcoursTelephone, parcoursMisesAJour];
  const fins = await Promise.allSettled(['light', 'dark'].flatMap((schema) => parcours.map((f) => f(schema))));
  for (const fin of fins) if (fin.status === 'rejected') bilan.verifier(false, `parcours arrêté : ${fin.reason.message.split('\n')[0]}`);
  copie.supprimer();
  await navigateur.close();
});
