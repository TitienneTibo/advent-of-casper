// Fonctions principales : question du jour (formats écrit, vidéo, mélangé), dictée simulée, enregistrement
// avec caméra et micro simulés, série de jours, mode sérieux, filtres, sauvegarde et restauration,
// ancien brouillon sans format, dictée refusée, téléphone en mode sombre.
// Usage : node tests/fonctions.cjs [fichier HTML]
const fs = require('fs');
const path = require('path');
const { devices } = require('playwright');
const {
  VERSION, SCENARIOS, PAGE, CAPTURES, AUJOURDHUI, Z, P, sansInsecables, executer, lancerNavigateur, nouveauContexte, repondre, lireStockage,
} = require('./outils.cjs');

executer('Fonctions principales', async (bilan) => {
  const { verifier } = bilan;
  const navigateur = await lancerNavigateur();
  const contexte = await nouveauContexte(navigateur);
  const p = bilan.surveiller(await contexte.newPage(), 'bureau');
  const lirePressePapiers = () => p.evaluate(() => navigator.clipboard.readText());

  await p.goto(PAGE);
  await p.waitForSelector(`${Z} .exercice h2`);
  verifier((await p.textContent('.badge-version [data-version]')) === `v${VERSION}`, `version v${VERSION} affichée dans l’en-tête`);
  verifier(p.url().endsWith(`#jour/${AUJOURDHUI}`), `adresse : ${p.url().split('#')[1]}`);
  verifier(await p.isChecked('input[name="format-jour"][value="ecrit"]'), 'format du jour : « Écrit seulement » par défaut');
  verifier((await p.getAttribute(`${Z} .exercice`, 'class')).includes('format-ecrit'), 'question d’aujourd’hui en format écrit');
  verifier(await p.isVisible('#carte-serie') && (await p.textContent('#titre-serie-jours')) === 'Aucune série en cours', 'carte de la série : aucune série au départ');
  verifier((await p.$$('#carte-serie .semaine li')).length === 7, 'carte de la série : 7 derniers jours');
  verifier((await p.locator('#carte-serie .serie-record').count()) === 0 && !(await p.textContent('#carte-serie')).includes('null'), 'carte de la série : pas de record avant la première réponse');
  await p.screenshot({ path: path.join(CAPTURES, 'jour.png') });

  // Un jour dont la mise en situation est une vidéo s'ouvre quand même à l'écrit.
  let jourVideo = null;
  for (let d = Number(AUJOURDHUI.slice(8)); d >= 1 && !jourVideo; d -= 1) {
    const iso = `${AUJOURDHUI.slice(0, 8)}${String(d).padStart(2, '0')}`;
    await p.click(`.jour[data-date="${iso}"]`);
    await p.click(`${Z} >> text="Commencer"`);
    if (await p.isVisible(`${Z} .etiquette-video`)) jourVideo = iso;
  }
  verifier(Boolean(jourVideo), `jour de décembre avec une mise en situation vidéo : ${jourVideo}`);
  if (jourVideo) {
    verifier((await p.getAttribute(`${Z} .exercice`, 'class')).includes('format-ecrit'), `scénario vidéo du ${jourVideo} ouvert à l’écrit par défaut`);
    verifier((await p.textContent(`${Z} .badge-format`)).includes('Écrit'), 'badge de format : Écrit');
    await p.click(`${Z} >> text=Afficher les questions`);
    verifier(await p.isVisible(`${Z} textarea >> nth=1`), 'format écrit : les deux questions affichées ensemble');
    await p.click(`${Z} >> button:has-text("Recommencer")`);
  }

  /* ---------- Dictée au micro (reconnaissance vocale simulée) ---------- */
  await p.click(`.jour[data-date="${AUJOURDHUI}"]`);
  await p.waitForSelector(`${Z} .exercice .options-voix`);
  await p.check(`${Z} .options-voix input >> nth=0`);
  await p.click(`${Z} >> button:has-text("Tester la dictée")`);
  await p.waitForFunction(() => document.querySelector('#zone-exercice-jour .etat-test')?.textContent.includes('Le micro écoute'));
  await p.evaluate(() => window.__dire('Bonjour, ceci est un test'));
  verifier(sansInsecables(await p.textContent(`${Z} .etat-test`)).includes('Entendu : « Bonjour, ceci est un test ». La dictée fonctionne.'), 'test de la dictée : phrase entendue');
  await p.click(`${Z} >> button:has-text("Arrêter le test")`);
  await p.waitForFunction(() => !window.__recoActive);

  await p.click(`${Z} >> text="Commencer"`);
  verifier((await p.textContent(`${Z} .zone-voix`)).includes('La dictée commencera avec les questions.'), 'lecture : la dictée attend les questions');
  await p.click(`${Z} >> text=Afficher les questions`);
  await p.waitForFunction(() => document.querySelector('#zone-exercice-jour .zone-voix')?.textContent.includes('Micro actif'));
  verifier((await p.textContent(`${Z} .zone-voix`)).includes('question 1'), 'dictée active sur la question 1');
  await p.evaluate(() => window.__dire('je commencerais par écouter chaque personne'));
  verifier((await p.inputValue(`${Z} textarea >> nth=0`)) === 'Je commencerais par écouter chaque personne', 'texte dicté inséré dans la question 1, avec majuscule');
  await p.evaluate(() => window.__dire('avant de décider', false));
  verifier((await p.textContent(`${Z} .zone-voix .dictee-provisoire`)).includes('avant de décider'), 'texte provisoire affiché pendant la dictée');
  const recosAvant = await p.evaluate(() => window.__recos.length);
  await p.click(`${Z} textarea >> nth=1`);
  await p.waitForFunction((n) => window.__recos.length > n && window.__recoActive, recosAvant);
  verifier((await p.inputValue(`${Z} textarea >> nth=0`)) === 'Je commencerais par écouter chaque personne avant de décider', 'changement de zone : le texte provisoire reste dans la question 1');
  await p.waitForFunction(() => document.querySelector('#zone-exercice-jour .zone-voix')?.textContent.includes('question 2'));
  await p.evaluate(() => window.__dire('je ferais un suivi le lendemain.'));
  verifier((await p.inputValue(`${Z} textarea >> nth=1`)) === 'Je ferais un suivi le lendemain.', 'la dictée suit le curseur : texte inséré dans la question 2');
  const recosSilence = await p.evaluate(() => window.__recos.length);
  await p.evaluate(() => window.__silence());
  await p.waitForFunction((n) => window.__recos.length > n && window.__recoActive, recosSilence);
  verifier((await p.textContent(`${Z} .zone-voix`)).includes('Micro actif'), 'après un silence, la dictée repart toute seule');
  await p.click(`${Z} >> button:has-text("Mettre la dictée en pause")`);
  await p.waitForFunction(() => document.querySelector('#zone-exercice-jour .zone-voix')?.textContent.includes('Dictée en pause'));
  verifier(await p.evaluate(() => !window.__recoActive), 'pause : le micro est relâché');
  await p.type(`${Z} textarea >> nth=1`, ' Et je noterais tout.');
  await p.click(`${Z} >> button:has-text("Terminer")`);
  await p.waitForSelector(`${Z} .fin-exercice h3`);
  verifier(await p.isVisible(`${Z} .celebration`) && (await p.textContent(`${Z} .celebration`)).includes('Flamme allumée'), 'fin : « Flamme allumée » affiché');
  verifier((await p.textContent('#lien-serie .nombre-serie')) === '1' && (await p.getAttribute('#lien-serie', 'class')).includes('serie-allumee'), 'en-tête : série de 1 jour, flamme allumée');
  verifier((await p.textContent('#titre-serie-jours')) === '1 jour de suite', `carte de la série : ${await p.textContent('#titre-serie-jours')}`);
  const tentative = (await lireStockage(p, 'historique')).at(-1);
  verifier(tentative.type === 'ecrit' && tentative.dictee[0] === true && tentative.dictee[1] === true, 'historique : format écrit, deux réponses dictées');
  await p.click(`${Z} >> button:has-text("Copier pour la correction")`);
  const copie = await lirePressePapiers();
  verifier(copie.includes('(dictée au micro, transcription automatique)') && copie.includes('erreurs de transcription'), 'copie pour Claude : réponses marquées comme dictées et consigne sur la transcription');

  /* ---------- Vidéo seulement, enregistrement caméra et micro ---------- */
  await p.check('input[name="format-jour"][value="video"]');
  await p.waitForSelector(`${Z} >> button:has-text("Refaire en vidéo simulée")`);
  verifier(true, 'question déjà faite à l’écrit : bouton « Refaire en vidéo simulée »');
  await p.click(`${Z} >> button:has-text("Refaire en vidéo simulée")`);
  await p.waitForSelector(`${Z} .exercice.format-video`);
  verifier(await p.isVisible(`${Z} .note-precedente`), 'refaire en vidéo : la version écrite servira de comparaison');
  verifier(!(await p.isChecked(`${Z} .options-voix input >> nth=0`)), 'options de voix mémorisées par format (dictée non cochée en vidéo)');
  await p.check(`${Z} .options-voix input >> nth=1`);
  await p.click(`${Z} >> text="Commencer"`);
  await p.waitForFunction(() => document.querySelector('#zone-exercice-jour .voix-apercu')?.videoWidth > 0, null, { timeout: 10000 });
  verifier((await p.textContent(`${Z} .zone-voix`)).includes('Caméra et micro prêts'), 'aperçu de la caméra pendant la réflexion');
  verifier(await p.evaluate(() => document.querySelector('#zone-exercice-jour .voix-apercu').muted), 'aperçu en sourdine (pas d’écho)');
  await p.click(`${Z} >> text=Afficher les questions`);
  await p.waitForFunction(() => document.querySelector('#zone-exercice-jour .zone-voix')?.textContent.includes('Enregistrement en cours (question 1)'));
  verifier(true, 'enregistrement en cours pendant la question 1');
  await p.fill(`${Z} textarea >> nth=0`, 'Je prendrais le temps de comprendre la situation.');
  await p.waitForTimeout(1600);
  await p.click(`${Z} >> text=Passer à la question 2`);
  await p.waitForFunction(() => document.querySelector('#zone-exercice-jour .zone-voix')?.textContent.includes('Enregistrement en cours (question 2)'));
  verifier(true, 'nouvel enregistrement pour la question 2');
  await p.fill(`${Z} textarea >> nth=1`, 'Je ferais un suivi.');
  await p.waitForTimeout(1600);
  await p.click(`${Z} >> button:has-text("Terminer")`);
  await p.waitForSelector(`${Z} .zone-enregistrements video`, { timeout: 10000 });
  const lecteurs = await p.$$eval(`${Z} .zone-enregistrements video`, (v) => v.map((x) => x.src));
  verifier(lecteurs.length === 2 && lecteurs.every((s) => s.startsWith('blob:')), `deux enregistrements à revoir (${lecteurs.length})`);
  await p.waitForFunction(() => [...document.querySelectorAll('#zone-exercice-jour .zone-enregistrements video')].every((v) => v.readyState >= 1), null, { timeout: 10000 });
  verifier(true, 'les enregistrements se chargent dans le lecteur (CSP media-src blob:)');
  const [telechargement] = await Promise.all([p.waitForEvent('download'), p.click(`${Z} .zone-enregistrements button >> nth=0`)]);
  const nomFichier = telechargement.suggestedFilename();
  verifier(/^advent-of-casper-2026-12-04-.+\.(webm|mp4)$/.test(nomFichier), `téléchargement de l’enregistrement : ${nomFichier}`);
  const cheminVideo = path.join(CAPTURES, nomFichier);
  await telechargement.saveAs(cheminVideo);
  verifier(fs.statSync(cheminVideo).size > 1000, `fichier vidéo non vide (${fs.statSync(cheminVideo).size} octets)`);
  verifier(await p.isVisible(`${Z} .comparaison`), 'comparaison écrit / vidéo affichée');
  verifier(!(await p.isVisible(`${Z} .celebration`)), 'pas de deuxième célébration le même jour');
  const derniere = (await lireStockage(p, 'historique')).at(-1);
  verifier(derniere.type === 'video' && derniere.source === 'jour' && derniere.jour === AUJOURDHUI, 'historique : réponse vidéo de la question du jour');

  /* ---------- Écrit et vidéo (mélangé) ---------- */
  await p.check('input[name="format-jour"][value="mixte"]');
  await p.waitForFunction(() => document.querySelector('.jour.marque-video, .jour.marque-ecrit'));
  const marques = await p.$$eval('#corps-grille .jour', (b) => b.filter((x) => /marque-(video|ecrit)/.test(x.className)).length);
  verifier(marques === Number(AUJOURDHUI.slice(8)), `mélangé : format indiqué sur les ${marques} jours déjà débloqués (pas sur les jours verrouillés)`);
  verifier(await p.isVisible('.legende [data-mixte]'), 'mélangé : légende des formats affichée');
  if (jourVideo) {
    await p.click(`.jour[data-date="${jourVideo}"]`);
    await p.waitForSelector(`${Z} .exercice.format-video`);
    verifier(true, `mélangé : le ${jourVideo} s’ouvre en vidéo`);
  }

  /* ---------- Réglages : format partagé, mode sérieux ---------- */
  await p.click('.nav-principale >> text=Réglages');
  await p.waitForSelector('#vue-reglages:not([hidden])');
  verifier((await p.title()).startsWith('Réglages'), `titre : ${await p.title()}`);
  verifier(await p.isChecked('input[name="format-jour-reglages"][value="mixte"]'), 'Réglages : le format choisi sous le calendrier est repris');
  await p.check('input[name="format-jour-reglages"][value="ecrit"]');
  await p.check('#case-serieux');
  verifier(await p.evaluate(() => document.documentElement.hasAttribute('data-serieux')), 'mode sérieux activé');
  verifier(await p.isHidden('#lien-serie'), 'mode sérieux : flamme de l’en-tête masquée');
  await p.click('.nav-principale >> text=Question du jour');
  await p.waitForSelector('#vue-jour:not([hidden])');
  verifier(await p.isHidden('#carte-serie'), 'mode sérieux : carte de la série masquée');
  verifier(await p.isChecked('input[name="format-jour"][value="ecrit"]'), 'format « Écrit seulement » repris sous le calendrier');

  // Pratique en mode sérieux : pas de célébration, tuiles de série masquées, filtre par longueur.
  await p.click('.nav-principale >> text=Pratique illimitée');
  await p.waitForSelector('#vue-pratique:not([hidden])');
  const dates = await p.evaluate(() => [formatDateLongue('2026-12-01'), formatDateLongue('2026-12-11'), formatDateSimple('2027-01-01'), formatDateHeure('2027-01-13T06:05:00Z')]);
  verifier(dates.map(sansInsecables).join(' | ') === 'mardi 1er décembre 2026 | vendredi 11 décembre 2026 | 1er janvier 2027 | 13 janv. 2027, 1 h 05', `dates en français : ${dates.join(', ')}`);
  const situations = SCENARIOS.filter((s) => !s.personnelle).length;
  verifier((await p.textContent('#compte-filtre')).includes(`${situations} scénarios`), `compte, sans les questions personnelles : ${await p.textContent('#compte-filtre')}`);
  verifier(await p.isHidden('.tuile-serie >> nth=0'), 'mode sérieux : tuiles de la série masquées');
  await p.selectOption('#filtre-longueur', 'courte');
  const compteCourtes = await p.textContent('#compte-filtre');
  verifier(/\b\d+ scénarios?\b/.test(compteCourtes) && !compteCourtes.includes(`${situations} `), `filtre longueur courte : ${compteCourtes}`);
  await p.click('#btn-tirer');
  await p.waitForSelector(`${P} .exercice`);
  verifier((await p.textContent(`${P} .badge-longueur`)).includes('courte'), 'scénario tiré : mise en situation courte');
  await p.selectOption('#filtre-longueur', 'longue');
  await p.click('#btn-tirer');
  await p.waitForSelector(`${P} .badge-longueur.longueur-longue`);
  verifier(true, 'filtre longueur longue : scénario long tiré');
  await repondre(p, P, 'Une réponse de pratique en mode sérieux.', 'Une deuxième réponse.');
  verifier(await p.isHidden(`${P} .celebration`), 'mode sérieux : aucune célébration');
  const colonnes = await p.$$eval('.section-historique thead th', (t) => t.map((x) => x.textContent.trim()));
  verifier(colonnes.includes('Format'), `historique : colonne « Format » (${colonnes.join(' / ')})`);
  await p.selectOption('#filtre-longueur', '');

  // Sauvegarde (avec la série de jours) depuis Réglages.
  await p.click('.nav-principale >> text=Réglages');
  await p.waitForSelector('#vue-reglages:not([hidden])');
  await p.uncheck('#case-serieux');
  verifier(await p.evaluate(() => !document.documentElement.hasAttribute('data-serieux')) && await p.isVisible('#lien-serie'), 'mode sérieux désactivé : la flamme revient');
  const [sauvegarde] = await Promise.all([p.waitForEvent('download'), p.click('#btn-sauvegarder')]);
  const cheminSauvegarde = path.join(CAPTURES, sauvegarde.suggestedFilename());
  await sauvegarde.saveAs(cheminSauvegarde);
  const contenu = JSON.parse(fs.readFileSync(cheminSauvegarde, 'utf8'));
  verifier(contenu.version === VERSION && contenu.donnees.historique.length === 3 && (contenu.donnees['jours-actifs'] || []).includes(AUJOURDHUI),
    `sauvegarde : version ${contenu.version}, ${contenu.donnees.historique.length} réponses et jours de série (${(contenu.donnees['jours-actifs'] || []).join(', ')})`);
  await contexte.close();

  /* ---------- Série sur plusieurs jours, restauration ---------- */
  {
    const c = await nouveauContexte(navigateur);
    const ps = bilan.surveiller(await c.newPage(), 'série');
    await ps.goto(PAGE);
    await ps.waitForSelector(`${Z} .exercice`);
    await ps.evaluate(() => localStorage.setItem('casper:v1:jours-actifs', JSON.stringify(['2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03'])));
    await ps.reload();
    await ps.waitForSelector(`${Z} .exercice`);
    verifier((await ps.textContent('#titre-serie-jours')) === '5 jours de suite' && (await ps.getAttribute('#carte-serie', 'class')).includes('serie-attente'),
      `série de 5 jours en attente : ${await ps.textContent('#titre-serie-jours')}`);
    verifier((await ps.textContent('#carte-serie .serie-etat')).includes('elle s’éteint à minuit'), 'rappel : la flamme s’éteint à minuit');
    await ps.click('.nav-principale >> text=Réglages');
    await ps.waitForSelector('#vue-reglages:not([hidden])');
    await ps.setInputFiles('#fichier-restaurer', cheminSauvegarde);
    await ps.waitForSelector('#resultat-sauvegarde p');
    verifier((await ps.textContent('#resultat-sauvegarde')).includes('3 réponses ajoutées'), `restauration : ${(await ps.textContent('#resultat-sauvegarde')).slice(0, 70)}…`);
    await ps.click('.nav-principale >> text=Question du jour');
    await ps.waitForSelector('#vue-jour:not([hidden])');
    verifier((await ps.textContent('#titre-serie-jours')) === '6 jours de suite' && (await ps.getAttribute('#carte-serie', 'class')).includes('serie-allumee'),
      `après restauration : ${await ps.textContent('#titre-serie-jours')}, flamme allumée`);
    await c.close();
  }

  /* ---------- Réglages d'une sauvegarde : seulement ceux qui n'ont jamais été choisis ici ---------- */
  {
    const c = await nouveauContexte(navigateur, { colorScheme: 'light' });
    const pr = bilan.surveiller(await c.newPage(), 'réglages restaurés');
    const autreFichier = path.join(CAPTURES, 'sauvegarde-reglages.json');
    const prefs = { theme: 'sombre', taille: 'grande', testCasper: '2027-02-18', modeCompetences: 'memoire', formatJour: 'video', verifierMaj: false, serieux: null };
    fs.writeFileSync(autreFichier, JSON.stringify({ ...contenu, donnees: { historique: [], prefs } }));
    await pr.goto(`${PAGE}#competences`);
    await pr.waitForSelector('.puces-liste');
    await pr.click('.nav-principale >> text=Réglages');
    await pr.check('input[name="taille"][value="petite"]', { force: true });
    await pr.setInputFiles('#fichier-restaurer', autreFichier);
    await pr.waitForSelector('#resultat-sauvegarde p');
    const obtenus = await lireStockage(pr, 'prefs');
    verifier(obtenus.theme === 'sombre' && obtenus.taille === 'petite' && obtenus.testCasper === '2027-02-18' && !('verifierMaj' in obtenus) && !obtenus.serieux,
      `réglages restaurés sans remplacer ceux d’ici : ${JSON.stringify({ ...obtenus, filtres: undefined })}`);
    verifier(await pr.evaluate(() => document.documentElement.dataset.theme) === 'sombre' && await pr.isChecked('input[name="theme"][value="sombre"]') && await pr.isChecked('input[name="format-jour-reglages"][value="video"]')
      && (await pr.textContent('#resultat-sauvegarde')).includes('Les réglages que tu n’avais pas encore choisis ici viennent de la sauvegarde.'), 'réglages restaurés appliqués tout de suite');
    await pr.click('.nav-principale >> text=Compétences');
    await pr.waitForSelector('#vue-competences:not([hidden])');
    verifier(await pr.isVisible('#saisie-competences') && await pr.isVisible('text=Afficher la liste quand même'), 'section Compétences déjà ouverte : passe au mode « De mémoire » restauré');
    await pr.click('.nav-principale >> text=Question du jour');
    await pr.waitForSelector('#vue-jour:not([hidden])');
    verifier((await pr.textContent('.seance.choisie')).includes('18 février 2027') && await pr.locator(`${Z} .exercice.format-video`).count() === 1, 'test choisi et format du jour restaurés');
    await c.close();
  }

  /* ---------- Ancien brouillon sans format (versions 1.3 et moins) ---------- */
  if (jourVideo) {
    const c = await nouveauContexte(navigateur);
    const pb = bilan.surveiller(await c.newPage(), 'brouillon');
    await pb.goto(PAGE);
    await pb.waitForSelector(`${Z} .exercice`);
    await pb.evaluate((iso) => localStorage.setItem(`casper:v1:brouillon:jour:${iso}`, JSON.stringify({ phase: 0, ecoule: [12.5, 0], reponses: ['Brouillon commencé avec la v1.3.', ''], maj: Date.now() })), jourVideo);
    await pb.reload();
    await pb.waitForSelector(`${Z} .exercice`);
    verifier((await pb.getAttribute(`.jour[data-date="${jourVideo}"]`, 'class')).includes('en-cours'), 'calendrier : le jour de l’ancien brouillon est « en cours »');
    await pb.click(`.jour[data-date="${jourVideo}"]`);
    await pb.waitForSelector(`${Z} .info-brouillon:not([hidden])`);
    verifier((await pb.getAttribute(`${Z} .exercice`, 'class')).includes('format-video'), 'ancien brouillon d’un jour vidéo : rouvert en vidéo malgré le format écrit par défaut');
    verifier((await pb.inputValue(`${Z} textarea >> nth=0`)) === 'Brouillon commencé avec la v1.3.', 'texte de l’ancien brouillon restauré');
    const cles = await pb.evaluate(() => Object.keys(localStorage).filter((k) => k.includes('brouillon:jour:')));
    verifier(cles.length === 1 && cles[0].endsWith(`${jourVideo}:video`), `brouillon migré vers ${cles[0]}`);
    await c.close();
  }

  /* ---------- Dictée refusée par le navigateur ---------- */
  {
    const c = await nouveauContexte(navigateur);
    const pr = bilan.surveiller(await c.newPage(), 'refus');
    await pr.goto(`${PAGE}#pratique`);
    await pr.waitForSelector('#vue-pratique:not([hidden])');
    await pr.evaluate(() => { window.__refuserReco = true; });
    await pr.click('#btn-tirer');
    await pr.waitForSelector(`${P} .options-voix`);
    await pr.check(`${P} .options-voix input >> nth=0`);
    await pr.click(`${P} >> button:has-text("Tester la dictée")`);
    await pr.waitForFunction(() => /Windows \+ H|Windows\+H/.test(document.querySelector('#zone-exercice-pratique .etat-test')?.textContent || ''));
    verifier(true, `dictée refusée : solution de rechange proposée (« ${(await pr.textContent(`${P} .etat-test`)).slice(0, 90)}… »)`);
    await pr.click(`${P} >> text="Commencer"`);
    await pr.click(`${P} >> text=Afficher les questions`);
    await pr.waitForFunction(() => document.querySelector('#zone-exercice-pratique .zone-voix')?.textContent.includes('Dictée indisponible'));
    verifier(await pr.isVisible(`${P} >> button:has-text("Réessayer la dictée")`), 'pendant la réponse : « Dictée indisponible » et bouton « Réessayer la dictée »');
    verifier(await pr.evaluate(() => !document.querySelector('#zone-exercice-pratique textarea').readOnly), 'la saisie au clavier reste possible');
    await c.close();
  }

  /* ---------- Téléphone, mode sombre ---------- */
  {
    const c = await nouveauContexte(navigateur, { ...devices['iPhone 13'], colorScheme: 'dark' });
    const pm = bilan.surveiller(await c.newPage(), 'mobile');
    for (const vue of ['jour', 'pratique', 'competences', 'reglages', 'nouveautes']) {
      await pm.goto(`${PAGE}#${vue}`);
      await pm.waitForSelector(`#vue-${vue}:not([hidden])`);
      const debord = await pm.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      verifier(debord <= 0, `téléphone, vue ${vue} : aucun défilement horizontal (${debord} px)`);
    }
    await pm.goto(`${PAGE}#jour`);
    await pm.waitForSelector(`${Z} .exercice`);
    await pm.screenshot({ path: path.join(CAPTURES, 'mobile-sombre.png'), fullPage: true });
    await c.close();
  }

  await navigateur.close();
});
