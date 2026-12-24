// Vue Compétences : contenu des situations, réponse avec la liste et de mémoire, correction et indices surlignés,
// progrès, ordre des situations, sauvegarde et restauration.
// Usage : node tests/competences.cjs [fichier HTML]
const fs = require('fs');
const path = require('path');
const {
  SITUATIONS, PAGE, CAPTURES, sansInsecables, executer, lancerNavigateur, nouveauContexte, lireStockage, textesSuspects,
} = require('./outils.cjs');

const S = '#zone-situation';
const R = '#reperes-competences';
const NOMS = ['collaboration', 'communication', 'empathie', 'équité', 'éthique', 'motivation', 'résolution de problèmes', 'professionnalisme', 'résilience', 'conscience de soi'];
const simple = (texte) => sansInsecables(texte).replace(/\s+/g, ' ').trim();
const nomsDe = (liste) => liste.map((c) => c.competence);

executer('Compétences', async (bilan) => {
  const { verifier } = bilan;

  /* ---------- Contenu ---------- */
  const principales = SITUATIONS.flatMap((s) => nomsDe(s.presentes));
  const comptes = NOMS.map((nom) => principales.filter((c) => c === nom).length);
  verifier(SITUATIONS.length >= 40 && Math.min(...comptes) >= 8, `${SITUATIONS.length} situations; chaque compétence y est principale au moins 8 fois (${NOMS.map((n, i) => `${n} ${comptes[i]}`).join(', ')})`);
  verifier(SITUATIONS.every((s) => s.presentes.length >= 2 && s.presentes.length <= 3), 'deux ou trois compétences principales par situation, comme le dit la consigne');
  const longueurs = SITUATIONS.map((s) => s.texte.split(/\s+/).length);
  verifier(Math.max(...longueurs) <= 75, `situations courtes : de ${Math.min(...longueurs)} à ${Math.max(...longueurs)} mots`);
  verifier(new Set(SITUATIONS.map((s) => s.texte)).size === SITUATIONS.length, 'aucune situation en double');

  const navigateur = await lancerNavigateur();
  const contexte = await nouveauContexte(navigateur);
  const p = bilan.surveiller(await contexte.newPage(), 'compétences');
  p.setDefaultTimeout(8000);
  const parTexte = new Map(SITUATIONS.map((s) => [simple(s.texte).replace(/'/g, '’'), s]));
  const situationAffichee = async () => parTexte.get(simple(await p.textContent(`${S} .situation-texte p`)));
  const cocher = async (noms) => { for (const nom of noms) await p.check(`${S} .puce input[value="${nom}"]`); };
  const verifierReponse = () => p.click(`${S} >> text="Vérifier"`);

  /* ---------- Avec la liste ---------- */
  await p.goto(`${PAGE}#jour`);
  await p.click('.nav-principale >> text=Compétences');
  await p.waitForSelector(`${S} .puce`);
  verifier((await p.title()).startsWith('Compétences') && (await p.evaluate(() => document.activeElement?.id)) === 'titre-vue-competences', 'menu : ouvre la vue Compétences, focus sur le titre');
  verifier((await p.$$eval(`${S} .puce input`, (x) => x.map((e) => e.value))).join() === NOMS.join(), 'les dix compétences sont proposées');
  verifier((await p.locator(`${R} .liste-reperes li`).count()) === 10, 'repères : dix définitions affichées à côté');
  await verifierReponse();
  verifier((await p.textContent('#aide-verification')) === 'Choisis au moins une compétence.' && await p.locator(`${S} .correction`).count() === 0, 'sans choix : un message, pas de correction');

  let situation = await situationAffichee();
  verifier(Boolean(situation), `situation affichée : ${situation?.id}`);
  await cocher(nomsDe(situation.presentes));
  verifier(await p.isHidden('#aide-verification'), 'le message disparaît dès qu’une compétence est cochée');
  await verifierReponse();
  await p.waitForSelector(`${S} .correction`);
  const enLettres = { 2: 'deux', 3: 'trois' };
  verifier((await p.textContent('#titre-correction')) === `Tu as trouvé les ${enLettres[situation.presentes.length]}.` && (await p.evaluate(() => document.activeElement?.id)) === 'titre-correction',
    `bonne réponse complète : « ${await p.textContent('#titre-correction')} », focus sur le résultat`);
  // Indices surlignés, numérotés dans l'ordre du texte comme dans la correction.
  const ordre = [...situation.presentes].sort((a, b) => situation.texte.indexOf(a.indice) - situation.texte.indexOf(b.indice));
  const marques = await p.$$eval(`${S} mark.indice`, (m) => m.map((x) => [x.firstChild.textContent, x.querySelector('.renvoi').childNodes[1].textContent]));
  verifier(JSON.stringify(marques.map(([texte, n]) => [sansInsecables(texte), n])) === JSON.stringify(ordre.map((c, i) => [sansInsecables(c.indice), String(i + 1)])),
    `indices surlignés et numérotés dans l’ordre du texte (${marques.length})`);
  const lignes = await p.$$eval(`${S} .correction-liste >> nth=0 >> li`, (l) => l.map((x) => x.textContent)).catch(async () => p.$$eval(`${S} .correction .correction-liste:first-of-type li`, (l) => l.map((x) => x.textContent)));
  verifier(ordre.every((c, i) => simple(lignes[i]).toLowerCase().includes(c.competence) && simple(lignes[i]).includes(simple(c.pourquoi))), 'correction : chaque compétence principale est expliquée, dans le même ordre');
  verifier(simple(await p.textContent(`${S} .situation-texte p`)).replace(/ \(indice \d\)/g, '').length === simple(situation.texte).length, 'le texte de la situation reste intact une fois surligné');
  await p.screenshot({ path: path.join(CAPTURES, 'competences-correction.png'), fullPage: true });

  // Réponse partielle avec une compétence en trop.
  await p.click('text=Situation suivante');
  await p.waitForSelector(`${S} .puce`);
  verifier((await p.evaluate(() => document.activeElement?.id)) === 'titre-situation', '« Situation suivante » : nouvelle situation, focus sur son titre');
  const precedente = situation;
  situation = await situationAffichee();
  verifier(situation.id !== precedente.id, `autre situation : ${situation.id}`);
  const connues = [...nomsDe(situation.presentes), ...nomsDe(situation.defendables)];
  const enTrop = NOMS.find((nom) => !connues.includes(nom));
  const defendable = situation.defendables[0].competence;
  await cocher([situation.presentes[0].competence, enTrop, defendable]);
  await verifierReponse();
  await p.waitForSelector(`${S} .correction`);
  const correction = simple(await p.textContent(`${S} .correction`));
  verifier(/^Une sur (deux|trois)\./.test(correction), `réponse partielle : « ${await p.textContent('#titre-correction')} »`);
  verifier((await p.locator(`${S} .trouvee`).count()) === 1 && (await p.locator(`${S} .oubliee`).count()) === situation.presentes.length - 1, 'trouvées et oubliées distinguées (texte, icône et couleur)');
  verifier(correction.includes('Pas vraiment en jeu ici') && correction.includes('Rien dans cette situation ne la met directement à l’épreuve.'), `compétence en trop signalée : ${enTrop}`);
  verifier(correction.includes('tu y as pensé'), `compétence défendable reconnue : ${defendable}`);
  const stocke = await lireStockage(p, 'competences');
  verifier(Object.keys(stocke).length === 2 && stocke[situation.id].oubliees.length === situation.presentes.length - 1 && stocke[situation.id].surplus.join() === enTrop, 'résultats gardés dans le navigateur');
  verifier(simple(await p.textContent(`${R} .bilan-competences`)).startsWith(`2 situations faites sur ${SITUATIONS.length}.`), `progrès : ${simple(await p.textContent(`${R} .bilan-competences`))}`);
  verifier(/trouvée \d fois sur \d/.test(await p.textContent(R)), 'repères : score par compétence');

  /* ---------- De mémoire ---------- */
  await p.click('text=Situation suivante');
  await p.check(`${S} input[name="mode-competences"][value="memoire"]`);
  verifier(await p.locator(`${S} .puce`).count() === 0 && await p.isVisible('#saisie-competences'), 'de mémoire : la liste fait place à un champ');
  verifier(await p.locator(`${R} .liste-reperes`).count() === 0, 'de mémoire : les définitions sont cachées');
  const lues = [];
  for (const texte of [
    'empathie, équité et éthique', 'EMPATIE; colaboration', 'résolution de problème', 'la conscience de soi, professionalisme', 'travail d’équipe', 'honnêteté et justice',
    'courage, patience', ' ', 'empathie, empathie', 'resilience.', 'Résolution de problèmes / motivation', '',
  ]) {
    await p.fill('#saisie-competences', texte);
    lues.push(await p.$eval('.reconnues', (zone) => {
      const lire = (choix) => [...zone.querySelectorAll(choix)].map((e) => e.textContent.replace(/\s+:\s+pas dans la grille$/, '').toLowerCase()).join('+');
      return [lire('.badge:not(.inconnue)'), lire('.badge.inconnue')];
    }));
  }
  const attendues = [
    ['empathie+équité+éthique', ''], ['empathie+collaboration', ''], ['résolution de problèmes', ''], ['conscience de soi+professionnalisme', ''], ['collaboration', ''], ['éthique+équité', ''],
    ['', 'courage+patience'], ['', ''], ['empathie', ''], ['résilience', ''], ['résolution de problèmes+motivation', ''], ['', ''],
  ];
  verifier(JSON.stringify(lues) === JSON.stringify(attendues), `noms tapés : accents, fautes de frappe, articles et synonymes compris${JSON.stringify(lues) === JSON.stringify(attendues) ? '' : ` (${JSON.stringify(lues)})`}`);
  await p.press('#saisie-competences', 'Enter');
  verifier((await p.textContent('#aide-verification')).includes('Écris au moins une compétence'), 'champ vide : un message, pas de correction');
  situation = await situationAffichee();
  await p.fill('#saisie-competences', `${nomsDe(situation.presentes).join(', ')}, courage`);
  verifier((await p.textContent('.reconnues')).includes('courage : pas dans la grille') || sansInsecables(await p.textContent('.reconnues')).includes('courage : pas dans la grille'), 'pendant la saisie : noms reconnus et mot hors de la grille affichés');
  await p.press('#saisie-competences', 'Enter');
  await p.waitForSelector(`${S} .correction`);
  verifier((await p.textContent('#titre-correction')).startsWith('Tu as trouvé les'), 'touche Entrée : vérifie la réponse tapée');
  verifier(simple(await p.textContent(`${S} .correction`)).includes('Hors de la grille du Casper : « courage ».'), 'correction : le mot hors de la grille est rappelé');
  verifier((await p.locator(`${R} .liste-reperes li`).count()) === 10, 'après la correction, les définitions reviennent');
  await p.click('text=Situation suivante');
  verifier(await p.isVisible('#saisie-competences'), 'le mode « De mémoire » est gardé pour la suite');
  await p.click('text=Afficher la liste quand même');
  verifier((await p.locator(`${R} .liste-reperes li`).count()) === 10, '« Afficher la liste quand même » montre les définitions');
  await p.click('#zone-situation >> text=Passer');
  verifier((await p.locator(`${R} .liste-reperes li`).count()) === 0 && await p.isVisible('text=Afficher la liste quand même'), 'situation suivante : la liste se cache de nouveau');
  verifier((await textesSuspects(p)).length === 0, `aucun texte « null » ou « undefined » ${JSON.stringify(await textesSuspects(p))}`);

  // La situation en cours et la réponse restent quand on change de vue.
  await p.fill('#saisie-competences', 'empathie');
  const avant = (await situationAffichee()).id;
  await p.click('.nav-principale >> text=Réglages');
  await p.click('.nav-principale >> text=Compétences');
  verifier((await situationAffichee()).id === avant && (await p.inputValue('#saisie-competences')) === 'empathie', 'aller-retour vers une autre vue : situation et réponse gardées');

  /* ---------- Ordre : jamais vues, puis celles où il manquait une compétence ---------- */
  const ordreSituations = await p.evaluate((ids) => {
    const complet = { date: '2026-12-01T12:00:00.000Z', trouvees: ['empathie'], oubliees: [], surplus: [] };
    const tous = Object.fromEntries(ids.map((id) => [id, complet]));
    localStorage.setItem('casper:v1:competences', JSON.stringify({ ...tous, c07: undefined }));
    return true;
  }, SITUATIONS.map((s) => s.id));
  await p.click(`${S} >> text="Passer"`);
  verifier(ordreSituations && (await situationAffichee()).id === 'c07', 'une situation jamais faite passe avant les autres');
  await p.evaluate((ids) => {
    const tous = Object.fromEntries(ids.map((id, i) => [id, { date: `2026-12-0${1 + (i % 9)}T12:00:00.000Z`, trouvees: ['empathie'], oubliees: id === 'c23' ? ['collaboration'] : [], surplus: [] }]));
    localStorage.setItem('casper:v1:competences', JSON.stringify(tous));
  }, SITUATIONS.map((s) => s.id));
  await p.click(`${S} >> text="Passer"`);
  verifier((await situationAffichee()).id === 'c23', 'toutes faites : celle où il manquait une compétence revient d’abord');

  /* ---------- Sauvegarde et restauration ---------- */
  await p.click('.nav-principale >> text=Réglages');
  const [telechargement] = await Promise.all([p.waitForEvent('download'), p.click('#btn-sauvegarder')]);
  const chemin = path.join(CAPTURES, 'sauvegarde-competences.json');
  await telechargement.saveAs(chemin);
  verifier(Object.keys(JSON.parse(fs.readFileSync(chemin, 'utf8')).donnees.competences).length === SITUATIONS.length, 'sauvegarde : résultats des compétences inclus');
  const c2 = await nouveauContexte(navigateur);
  const p2 = bilan.surveiller(await c2.newPage(), 'restauration');
  p2.setDefaultTimeout(8000);
  await p2.goto(`${PAGE}#reglages`);
  await p2.evaluate(() => localStorage.setItem('casper:v1:competences', JSON.stringify({ c01: { date: '2026-12-31T12:00:00.000Z', trouvees: ['empathie'], oubliees: ['collaboration'], surplus: [] } })));
  await p2.setInputFiles('#fichier-restaurer', chemin);
  await p2.waitForSelector('#resultat-sauvegarde p');
  const fusion = await lireStockage(p2, 'competences');
  verifier(Object.keys(fusion).length === SITUATIONS.length && fusion.c01.oubliees.length === 1 && sansInsecables(await p2.textContent('#resultat-sauvegarde')).includes(`${SITUATIONS.length - 1} situations de compétences ajoutées`),
    'restauration : résultats fusionnés, le plus récent est gardé');
  await p2.click('.nav-principale >> text=Compétences');
  await p2.waitForSelector('#saisie-competences');
  verifier(await p2.isChecked('input[name="mode-competences"][value="memoire"]'), 'restauration : le mode « De mémoire » suit la sauvegarde');
  p2.on('dialog', (d) => d.accept());
  await p2.click('text=Effacer mes résultats');
  verifier((await lireStockage(p2, 'competences')) === null && await p2.locator(`${R} .bilan-competences`).count() === 0, '« Effacer mes résultats » remet le progrès à zéro');
  // Données abîmées : la vue s'ouvre quand même.
  await p2.evaluate(() => localStorage.setItem('casper:v1:competences', JSON.stringify({ c01: 'x', inconnu: { trouvees: [], oubliees: [] }, c02: { trouvees: 1 } })));
  await p2.reload();
  await p2.waitForSelector('#saisie-competences');
  verifier(await p2.locator(`${R} .bilan-competences`).count() === 0, 'données illisibles ignorées sans erreur');
  await c2.close();
  await contexte.close();
  await navigateur.close();
});
