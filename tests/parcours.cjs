// Parcours complets : ancien lien, série de 5 et copie, graphique, import de scénarios personnels,
// page Nouveautés, caméra, bandeau après une mise à jour, historique conservé.
// Usage : node tests/parcours.cjs [fichier HTML]
const fs = require('fs');
const path = require('path');
const {
  VERSION, VERSIONS, PAGE, CAPTURES, P, executer, lancerNavigateur, nouveauContexte, repondre,
} = require('./outils.cjs');

// Scénarios personnels de test (textes originaux) : une courte, une moyenne, une longue et une entrée invalide.
const IMPORT = [
  {
    id: 'test-courte',
    type: 'written',
    titre: 'L’accueil des invités',
    role: 'Tu fais partie d’un comité étudiant.',
    description: 'La veille d’une activité, un membre annonce qu’il ne pourra pas s’occuper de l’accueil des invités, comme prévu. Personne ne s’est porté volontaire pour le remplacer.',
    questions: ['Que fais-tu dans les prochaines heures?', 'Comment évites-tu que la situation se reproduise?'],
    competences: ['teamwork', 'communication'],
  },
  {
    id: 'test-moyenne',
    type: 'vidéo',
    titre: 'La file d’attente',
    role: 'Tu travailles à temps partiel dans une pharmacie.',
    description: 'Une cliente âgée revient pour la troisième fois cette semaine parce qu’elle ne comprend pas comment prendre son nouveau médicament. La file d’attente s’allonge derrière elle et un client impatient commence à faire des commentaires à voix haute. Ta collègue te fait signe qu’elle a besoin d’aide à la caisse. La cliente semble inquiète et te demande de tout lui réexpliquer depuis le début.',
    questions: ['Que dis-tu à la cliente?', 'Comment gères-tu le client impatient et ta collègue?'],
    competences: ['empathy', 'professionalism'],
  },
  {
    id: 'test-longue',
    type: 'écrit',
    titre: 'Les produits frais',
    role: 'Tu es bénévole dans un organisme de dépannage alimentaire.',
    description: 'L’organisme distribue des paniers de nourriture chaque samedi matin. Depuis quelques semaines, tu remarques qu’un autre bénévole, très apprécié de l’équipe, met de côté plusieurs produits frais avant l’ouverture et les rapporte chez lui à la fin de la journée. Quand tu lui en parles discrètement, il t’explique que sa famille traverse une période difficile et qu’il prend seulement ce qui risque d’être jeté. La responsable de l’organisme t’a pourtant rappelé la semaine dernière que les surplus doivent être offerts aux familles inscrites sur la liste d’attente. Plusieurs familles sont reparties sans produits frais samedi dernier. Le bénévole te demande de ne rien dire, car il a honte de sa situation.',
    questions: ['Que fais-tu? Explique ton raisonnement.', 'Comment peux-tu aider ce bénévole tout en respectant les règles de l’organisme?'],
    competences: ['ethics', 'résolution de problèmes'],
  },
  { type: 'écrit', role: 'Entrée invalide', description: 'Il manque une question.', questions: ['Une seule question?'] },
];

executer('Parcours complets', async (bilan) => {
  const { verifier } = bilan;
  const navigateur = await lancerNavigateur();
  const contexte = await nouveauContexte(navigateur);
  const p = bilan.surveiller(await contexte.newPage(), 'parcours');
  const lirePressePapiers = () => p.evaluate(() => navigator.clipboard.readText());

  // Ancien lien #AAAA-MM-JJ
  await p.goto(`${PAGE}#2026-12-02`);
  await p.waitForFunction(() => document.querySelector('#zone-exercice-jour .surtitre')?.textContent.includes('2 décembre'));
  verifier(p.url().endsWith('#jour/2026-12-02'), 'ancien lien #AAAA-MM-JJ redirigé vers la vue du jour');

  // Série de 5 et copie de la série
  await p.click('.nav-principale >> text=Pratique illimitée');
  await p.waitForSelector('#vue-pratique:not([hidden])');
  verifier((await p.evaluate(() => document.activeElement?.id)) === 'titre-vue-pratique', 'focus sur le titre de la vue Pratique');
  await p.click('#btn-serie');
  await p.waitForSelector('#zone-serie:not([hidden])');
  await repondre(p, P, 'Réponse un de la série.', 'Deuxième réponse de la série.');
  verifier(await p.isVisible(`${P} .celebration`), 'première réponse du jour en pratique : flamme allumée');
  await p.click(`${P} >> text=Scénario suivant`);
  await repondre(p, P, 'Autre réponse de la série.', 'Encore une réponse.');
  verifier(!(await p.isVisible(`${P} .celebration`)), 'deuxième réponse du jour : pas de nouvelle célébration');
  await p.click(`${P} >> text=Scénario suivant`);
  while (await p.isVisible('text=Passer ce scénario')) await p.click('text=Passer ce scénario');
  await p.waitForSelector('#titre-bilan');
  verifier((await p.textContent('.bilan')).includes('2 réponses enregistrées sur 5'), 'bilan de série : 2 réponses sur 5');
  await p.click('.bilan >> button:has-text("Copier toute la série")');
  const serie = await lirePressePapiers();
  verifier(serie.includes('Il y a 2 mises en situation') && serie.includes('=== MISE EN SITUATION 2 ==='), 'copie de la série complète');
  await p.click('text=Fermer le bilan');

  // Graphique et infobulle
  await p.hover('.graphe-competences .ligne-graphe >> nth=0');
  verifier(await p.isVisible('.infobulle'), 'infobulle du graphique des compétences');

  // Import : modèle, puis scénarios personnels de longueurs différentes
  const [modele] = await Promise.all([p.waitForEvent('download'), p.click('#btn-modele')]);
  verifier(modele.suggestedFilename() === 'modele-scenarios.json', 'téléchargement du modèle d’import');
  const fichierImport = path.join(CAPTURES, 'import-test.json');
  fs.writeFileSync(fichierImport, JSON.stringify(IMPORT, null, 2));
  await p.setInputFiles('#fichier-import', fichierImport);
  await p.waitForSelector('#resultat-import p');
  const resultatImport = (await p.textContent('#resultat-import')).replace(/ /g, ' ');
  verifier(resultatImport.includes('Import terminé : 3 scénarios ajoutés, 0 remplacé.') && resultatImport.includes('1 entrée ignorée') && resultatImport.includes('entrée 4 : il faut exactement deux questions'),
    `import : ${resultatImport.slice(0, 120)}`);
  const importes = await p.evaluate(() => JSON.parse(localStorage.getItem('casper:v1:scenarios-perso')).map((s) => [s.type, longueurScenario(s), s.competences.join('+')]));
  verifier(JSON.stringify(importes) === JSON.stringify([['ecrit', 'courte', 'collaboration+communication'], ['video', 'moyenne', 'empathie+professionnalisme'], ['ecrit', 'longue', 'éthique+résolution de problèmes']]),
    `scénarios importés (format, longueur, compétences) : ${JSON.stringify(importes)}`);
  await p.selectOption('#filtre-longueur', 'longue');
  verifier((await p.textContent('#compte-filtre')).length > 0, `compte avec le filtre « longue » : ${await p.textContent('#compte-filtre')}`);
  await p.selectOption('#filtre-longueur', '');

  // Nouveautés
  await p.click('.nav-principale >> text=Nouveautés');
  await p.waitForSelector('#vue-nouveautes:not([hidden])');
  const premiere = await p.textContent('.version >> nth=0');
  verifier((await p.$$eval('.version', (v) => v.length)) === VERSIONS.length && premiere.includes('actuelle') && premiere.includes(`Version ${VERSION}`),
    `Nouveautés : ${VERSIONS.length} versions, la ${VERSION} marquée « actuelle »`);
  await p.screenshot({ path: path.join(CAPTURES, 'nouveautes.png'), fullPage: true });

  // Caméra dans un coin
  await p.click('#btn-camera');
  await p.waitForFunction(() => document.getElementById('camera-video').videoWidth > 0, null, { timeout: 10000 });
  await p.click('#camera-coin');
  verifier((await p.getAttribute('#camera', 'class')).includes('coin-bas-gauche'), 'aperçu de la caméra déplacé dans un autre coin');
  await p.click('#camera-fermer');
  verifier(await p.evaluate(() => document.getElementById('camera-video').srcObject === null), 'caméra fermée et flux arrêté');

  // Bandeau après une mise à jour depuis la version précédente (la page Nouveautés le marque comme vu : on part du jour)
  if (VERSIONS[1]) {
    await p.goto(`${PAGE}#jour`);
    await p.waitForSelector('#zone-exercice-jour .exercice');
    await p.evaluate((precedente) => {
      const prefs = JSON.parse(localStorage.getItem('casper:v1:prefs'));
      prefs.derniereVersionVue = precedente;
      localStorage.setItem('casper:v1:prefs', JSON.stringify(prefs));
    }, VERSIONS[1].version);
    await p.reload();
    await p.waitForSelector('#bandeau-version:not([hidden])');
    verifier((await p.textContent('#texte-bandeau-version')).includes(`version ${VERSION}`), `bandeau après la mise à jour : ${(await p.textContent('#texte-bandeau-version')).slice(0, 80)}`);
    await p.reload();
    verifier(await p.isHidden('#bandeau-version'), 'bandeau de mise à jour affiché une seule fois');
  }
  verifier((await p.evaluate(() => JSON.parse(localStorage.getItem('casper:v1:historique')).length)) === 2, 'historique conservé après rechargement');
  verifier(await p.isHidden('#bandeau-maj'), 'version à jour : aucun avis de nouvelle version');

  await navigateur.close();
});
