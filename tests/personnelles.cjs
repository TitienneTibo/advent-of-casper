// Questions personnelles : contenu, interrupteur de la pratique, tirage, série de 5, réponse, texte copié pour Claude,
// et absence dans la question du jour.
// Usage : node tests/personnelles.cjs [fichier HTML]
const {
  SCENARIOS, PERSONNELLES, PAGE, Z, P, sansInsecables, executer, lancerNavigateur, nouveauContexte, repondre, lireStockage, textesSuspects,
} = require('./outils.cjs');

const simple = (texte) => sansInsecables(texte).replace(/\s+/g, ' ').trim();
const GRILLE = ['collaboration', 'communication', 'empathie', 'équité', 'éthique', 'motivation', 'résolution de problèmes', 'professionnalisme', 'résilience', 'conscience de soi'];
const personnellesOfficielles = SCENARIOS.filter((s) => s.personnelle);
const situations = SCENARIOS.filter((s) => !s.personnelle);
const TOUTES = [...personnellesOfficielles, ...PERSONNELLES];

executer('Questions personnelles', async (bilan) => {
  const { verifier } = bilan;

  /* ---------- Contenu ---------- */
  verifier(PERSONNELLES.length >= 30 && new Set(PERSONNELLES.map((q) => q.id)).size === PERSONNELLES.length, `${PERSONNELLES.length} questions personnelles ajoutées, plus ${personnellesOfficielles.length} déjà dans les scénarios`);
  verifier(PERSONNELLES.every((q) => q.questions.length === 2 && q.competences.length >= 1 && q.competences.every((c) => GRILLE.includes(c))), 'chacune a deux questions et des compétences de la grille');
  const parCompetence = GRILLE.map((c) => [c, TOUTES.filter((q) => q.competences.includes(c)).length]);
  verifier(parCompetence.every(([, n]) => n >= 3), `chaque compétence du Casper est couverte (${parCompetence.map(([c, n]) => `${c} ${n}`).join(', ')})`);
  const enonces = [...SCENARIOS, ...PERSONNELLES].flatMap((s) => s.questions.map((q) => q.toLowerCase()));
  const personnelles = TOUTES.flatMap((s) => s.questions.map((q) => q.toLowerCase()));
  verifier(personnelles.every((q) => enonces.filter((e) => e === q).length === 1), 'aucune question personnelle en double');

  const navigateur = await lancerNavigateur();
  const contexte = await nouveauContexte(navigateur);
  const p = bilan.surveiller(await contexte.newPage(), 'personnelles');
  p.setDefaultTimeout(8000);
  const compte = async () => simple(await p.textContent('#compte-filtre'));
  const estPersonnelle = () => p.locator(`${P} .badge-personnelle`).count().then((n) => n > 0);

  /* ---------- Interrupteur ---------- */
  await p.goto(`${PAGE}#pratique`);
  await p.waitForSelector('#vue-pratique:not([hidden])');
  verifier(!(await p.isChecked('#filtre-personnelles')), 'interrupteur désactivé au départ');
  verifier(await compte() === `${situations.length} scénarios correspondent à tes filtres.`, `désactivé : ${await compte()}`);
  let vues = 0;
  for (let i = 0; i < 25; i += 1) {
    await p.click('#btn-tirer');
    if (await estPersonnelle()) vues += 1;
  }
  verifier(vues === 0, 'désactivé : 25 tirages, aucune question personnelle');

  await p.check('#filtre-personnelles');
  verifier(await compte() === `${situations.length + TOUTES.length} scénarios correspondent à tes filtres, dont ${TOUTES.length} questions personnelles.`, `activé : ${await compte()}`);
  await p.selectOption('#filtre-competence', 'motivation');
  const motivation = TOUTES.filter((q) => q.competences.includes('motivation')).length;
  verifier((await compte()).includes(`dont ${motivation} questions personnelles`), `se combine avec le filtre de compétence : ${await compte()}`);
  await p.selectOption('#filtre-competence', '');
  await p.reload();
  await p.waitForSelector('#vue-pratique:not([hidden])');
  verifier(await p.isChecked('#filtre-personnelles') && (await lireStockage(p, 'prefs')).filtres.personnelles === true, 'le choix est gardé après un rechargement');

  /* ---------- Séries de 5 : une ou deux questions personnelles ---------- */
  const bilanSeries = await p.evaluate(async () => {
    window.confirm = () => true;
    const comptes = [];
    for (let i = 0; i < 40; i += 1) {
      document.getElementById('btn-serie').click();
      const { ids } = JSON.parse(localStorage.getItem('casper:v1:serie'));
      const tous = [...scenariosOfficiels(), ...questionsPersonnelles()];
      const choix = ids.map((id) => tous.find((s) => s.id === id));
      comptes.push({ n: ids.length, uniques: new Set(ids).size, perso: choix.filter((s) => s.personnelle).length, video: choix.filter((s) => s.type === 'video').length });
    }
    return comptes;
  });
  verifier(bilanSeries.every((s) => s.n === 5 && s.uniques === 5 && s.perso >= 1 && s.perso <= 2), `séries : cinq scénarios différents, dont une ou deux questions personnelles (${bilanSeries.filter((s) => s.perso === 1).length} fois une, ${bilanSeries.filter((s) => s.perso === 2).length} fois deux)`);
  verifier(bilanSeries.every((s) => s.video === 2), 'séries : toujours 2 vidéos et 3 écrits');
  await p.uncheck('#filtre-personnelles');
  const sansPersonnelles = await p.evaluate(() => {
    let perso = 0;
    const tous = [...scenariosOfficiels(), ...questionsPersonnelles()];
    for (let i = 0; i < 25; i += 1) {
      document.getElementById('btn-serie').click();
      perso += JSON.parse(localStorage.getItem('casper:v1:serie')).ids.filter((id) => tous.find((s) => s.id === id).personnelle).length;
    }
    localStorage.removeItem('casper:v1:serie');
    return perso;
  });
  verifier(sansPersonnelles === 0, 'désactivé : 25 séries sans question personnelle');

  /* ---------- Répondre, puis copier pour la correction ---------- */
  await p.reload();
  await p.waitForSelector('#vue-pratique:not([hidden])');
  await p.check('#filtre-personnelles');
  await p.selectOption('#filtre-type', 'ecrit');
  for (let i = 0; i < 80 && !(await estPersonnelle()); i += 1) await p.click('#btn-tirer');
  verifier(await estPersonnelle() && (await p.textContent(`${P} .badge-personnelle`)).includes('Question personnelle'), 'tirage : la question personnelle est identifiée par une étiquette');
  verifier(simple(await p.textContent(`${P} .exercice`)).includes('Pars d’un exemple vécu et précis'), 'consigne adaptée avant de commencer');
  verifier(simple(await p.textContent(`${P} .exercice h2`)) === 'Question personnelle', 'le sujet reste caché avant « Commencer »');
  await p.click(`${P} >> text="Commencer"`);
  const lecture = simple(await p.textContent(`${P} .exercice`));
  verifier(!lecture.includes('Ton rôle :'), 'pas de rôle à jouer : la question porte sur toi');
  await p.click(`${P} >> text=Afficher les questions`);
  await p.fill(`${P} textarea >> nth=0`, 'Au camp d’été, j’ai mal planifié une journée et j’ai dû l’expliquer aux parents.');
  await p.fill(`${P} textarea >> nth=1`, 'Depuis, je demande une relecture à une collègue avant de confirmer un horaire.');
  await p.click(`${P} >> button:has-text("Terminer")`);
  await p.waitForSelector(`${P} .fin-exercice h3`);
  verifier((await textesSuspects(p)).length === 0, `fin de l’exercice : aucun texte « null » ${JSON.stringify(await textesSuspects(p))}`);
  await p.click(`${P} >> button:has-text("Copier pour la correction")`);
  await p.waitForTimeout(150);
  const copie = simple(await p.evaluate(() => navigator.clipboard.readText()));
  verifier(copie.includes('QUESTION PERSONNELLE') && !copie.includes('MISE EN SITUATION'), 'texte copié : présenté comme une question personnelle');
  verifier(!/\b(?:null|undefined)\b/.test(copie) && copie.includes('Au camp d’été') && copie.includes('Depuis, je demande'), 'texte copié : les deux réponses y sont');
  const [tentative] = await lireStockage(p, 'historique');
  verifier(TOUTES.some((q) => q.id === tentative.scenarioId) && tentative.scenario.personnelle === true, `réponse enregistrée avec sa nature (${tentative.scenarioId})`);
  await p.reload();
  await p.waitForSelector('#vue-pratique:not([hidden])');
  const historique = simple(await p.textContent('#vue-pratique'));
  verifier(historique.includes('Historique') && TOUTES.some((q) => historique.includes(simple(q.titre).replace(/'/g, '’'))), 'historique : la question personnelle y figure avec son titre');

  /* ---------- Question du jour : l'interrupteur, resté activé, n'y change rien ---------- */
  // Un an de questions : les seules qui sont personnelles sont celles des scénarios d'origine.
  const c2 = await nouveauContexte(navigateur, { heure: new Date('2027-11-30T17:00:00Z') });
  await c2.addInitScript(() => localStorage.setItem('casper:v1:prefs', JSON.stringify({ filtres: { personnelles: true }, modeStrict: false })));
  const p2 = bilan.surveiller(await c2.newPage(), 'un an');
  p2.setDefaultTimeout(8000);
  await p2.goto(`${PAGE}#pratique`);
  await p2.waitForSelector('#vue-pratique:not([hidden])');
  const interrupteurActif = await p2.isChecked('#filtre-personnelles');
  const parcourus = await p2.evaluate(async (zone) => {
    const personnels = [];
    let jours = 0;
    for (let jour = '2026-12-01'; jour <= '2027-11-30'; jour = decalerJour(jour, 1)) {
      window.location.hash = `#${jour}`;
      await new Promise((suite) => { window.addEventListener('hashchange', () => window.setTimeout(suite, 0), { once: true }); });
      const racine = document.querySelector(zone);
      if (!racine.querySelector('.exercice h2')) continue;
      jours += 1;
      if (!racine.querySelector('.badge-personnelle')) continue;
      [...racine.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Commencer').click();
      personnels.push(racine.querySelector('.exercice h2').textContent);
    }
    return { jours, personnels };
  }, Z);
  const titresPermis = personnellesOfficielles.map((s) => simple(s.titre).replace(/'/g, '’'));
  verifier(interrupteurActif && parcourus.jours === 365 && parcourus.personnels.length > 0 && parcourus.personnels.every((t) => titresPermis.includes(simple(t))),
    `un an de questions du jour (${parcourus.jours}) : ${parcourus.personnels.length} questions personnelles, toutes tirées des ${titresPermis.length} scénarios d’origine${parcourus.personnels.filter((t) => !titresPermis.includes(simple(t))).slice(0, 3).map((t) => ` [${t}]`).join('')}`);
  await c2.close();
  await p.goto(`${PAGE}#jour`);
  await p.waitForSelector(`${Z} .exercice`);
  await repondre(p, Z, 'Je m’informerais d’abord.', 'Je ferais un suivi.');
  await p.click(`${Z} >> button:has-text("Copier pour la correction")`);
  await p.waitForTimeout(150);
  verifier(!(await p.evaluate(() => navigator.clipboard.readText())).includes('QUESTION PERSONNELLE'), 'mise en situation ordinaire : consignes habituelles');
  await contexte.close();
  await navigateur.close();
});
