// Avis de nouvelle version, avec GitHub simulé : nouvelle version, à jour, erreurs, liens inattendus,
// pas d'Internet, hors ligne, avis désactivé, « Plus tard » et délais entre deux vérifications;
// bouton « Mettre à jour maintenant » de la copie installée (le lien advent-of-casper:// part, la page reste ouverte).
// Usage : node tests/maj.cjs [fichier HTML]
const path = require('path');
const { devices } = require('playwright');
const {
  VERSION, VERSIONS, DEPOT, API_GITHUB, PAGE, CAPTURES, HEURE, sansInsecables, executer, lancerNavigateur, versionPubliee, nouveauContexte, copieInstallee,
} = require('./outils.cjs');

const UNE_HEURE = 60 * 60 * 1000;
const UN_JOUR = 24 * UNE_HEURE;
const plus = (ms) => new Date(HEURE.getTime() + ms);
const [MAJEURE, MINEURE] = VERSION.split('.').map(Number);
const SUIVANTE = `${MAJEURE}.${MINEURE + 1}`;
const SURSUIVANTE = `${MAJEURE}.${MINEURE + 2}`;
const PRECEDENTE = VERSIONS[1]?.version || '0.1';
const PAGE_LATEST = `https://github.com/${DEPOT}/releases/latest`;

const texte = async (p, selecteur) => sansInsecables(await p.textContent(selecteur));
const LIEN_OUTIL = 'advent-of-casper://mettre-a-jour';

async function attendreQue(condition, message, delai = 5000) {
  const debut = Date.now();
  while (!condition()) {
    if (Date.now() - debut > delai) throw new Error(message);
    await new Promise((fin) => setTimeout(fin, 50));
  }
}
const etatMaj = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('casper:v1:maj') || '{}'));

// Attend que GitHub simulé ait reçu n requêtes, puis que l'état affiché soit à jour.
async function attendreRequetes(p, github, n) {
  const debut = Date.now();
  while (github.requetes.length < n) {
    if (Date.now() - debut > 10000) throw new Error(`GitHub simulé : ${github.requetes.length} requête(s) reçue(s) au lieu de ${n}`);
    await p.waitForTimeout(50);
  }
  await p.waitForFunction(() => !document.getElementById('etat-maj')?.textContent.includes('Vérification en cours'));
}

executer('Avis de nouvelle version', async (bilan) => {
  const { verifier } = bilan;
  bilan.permettre(/Failed to load resource.*api\.github\.com/); // réponses d'erreur simulées (404, 403, connexion coupée)
  bilan.permettre(/exemple\.org/); // essai volontaire bloqué par la CSP
  const navigateur = await lancerNavigateur();

  // Chaque étape a son propre contexte de navigateur : elles tournent en même temps.
  const etapes = [];
  const etape = (f) => etapes.push(f());

  /* ---------- Numéros de version et CSP ---------- */
  etape(async () => {
    const c = await nouveauContexte(navigateur);
    const p = bilan.surveiller(await c.newPage(), 'comparaison');
    await p.goto(`${PAGE}#jour`);
    const r = await p.evaluate(() => [
      numeroVersion('v1.10'), numeroVersion(' 1.6 '), numeroVersion('V2.0'), numeroVersion('v2.0-beta'), numeroVersion('latest'), numeroVersion(''), numeroVersion(null),
    ]);
    verifier(JSON.stringify(r) === JSON.stringify(['1.10', '1.6', '2.0', null, null, null, null]), `numéros lus dans les tags : ${JSON.stringify(r)}`);
    const c2 = await p.evaluate(() => [comparerVersions('1.10', '1.9') > 0, comparerVersions('1.5', '1.5.0') === 0, comparerVersions('1.4', '1.5') < 0, comparerVersions('2.0', '1.99') > 0]);
    verifier(c2.every(Boolean), 'comparaison : 1.10 > 1.9, 1.5 = 1.5.0, 1.4 < 1.5, 2.0 > 1.99');
    const systemes = await p.evaluate(() => [
      'file:///C:/Users/Jo%20Ann/AppData/Local/AdventOfCasper/advent-of-casper.html#jour/2026-12-04',
      'file:///c:/users/jo/appdata/local/adventofcasper/Advent-of-CASPer.html',
      'file:///Users/jo/Library/AdventOfCasper/advent-of-casper.html#reglages',
      'file:///Users/jo/Downloads/advent-of-casper-v1.6/fichiers/advent-of-casper.html',
      'file:///C:/Users/jo/Downloads/advent-of-casper-v1.6/fichiers/advent-of-casper.html',
      'file:///home/jo/AdventOfCasper/advent-of-casper.html',
      'file://serveur/partage/AdventOfCasper/advent-of-casper.html',
      'https://exemple.org/Library/AdventOfCasper/advent-of-casper.html',
      '',
      null,
    ].map((adresse) => systemeInstallation(adresse)));
    verifier(JSON.stringify(systemes) === JSON.stringify(['windows', 'windows', 'mac', null, null, null, null, null, null, null]),
      `copie installée reconnue à son emplacement seulement (Windows, Mac, puis 8 autres cas) : ${JSON.stringify(systemes)}`);
    const csp = await p.getAttribute('meta[http-equiv="Content-Security-Policy"]', 'content');
    verifier(/(^|; )connect-src https:\/\/api\.github\.com(;|$)/.test(csp), 'CSP : connexions permises seulement vers api.github.com');
    const autreSite = await p.evaluate(() => fetch('https://exemple.org/').then(() => 'permise', () => 'bloquée'));
    verifier(autreSite === 'bloquée', 'CSP : une connexion vers un autre site est bloquée');
    await c.close();
  });

  /* ---------- Nouvelle version publiée ---------- */
  etape(async () => {
    const c = await nouveauContexte(navigateur, { github: versionPubliee(SUIVANTE) });
    const p = bilan.surveiller(await c.newPage(), 'nouvelle version');
    await p.goto(`${PAGE}#jour`);
    await p.waitForSelector('#bandeau-maj:not([hidden])', { timeout: 10000 });
    const titre = await texte(p, '#bandeau-maj .bandeau-maj-titre');
    verifier(titre === `Nouvelle version disponible : Advent of CASPer ${SUIVANTE}`, `bandeau : « ${titre} »`);
    verifier((await texte(p, '#bandeau-maj')).includes('double-clique sur « Mettre à jour sur Windows » ou « Mettre à jour sur Mac »'), 'bandeau : marche à suivre pour installer');
    const zip = await p.getAttribute('#bandeau-maj .lien-telecharger-maj', 'href');
    verifier(zip === `https://github.com/${DEPOT}/releases/download/v${SUIVANTE}/advent-of-casper-v${SUIVANTE}.zip`, `« Télécharger » : lien direct vers le zip (${zip})`);
    verifier((await p.getAttribute('#bandeau-maj .lien-notes-maj', 'href')) === `https://github.com/${DEPOT}/releases/tag/v${SUIVANTE}`, 'lien vers les nouveautés de la version sur GitHub');
    const cibles = await p.$$eval('#bandeau-maj a', (liens) => liens.map((a) => `${a.target} ${a.rel}`));
    verifier(cibles.length === 2 && cibles.every((x) => x === '_blank noopener noreferrer'), 'liens du bandeau : nouvelle fenêtre, sans opener ni referrer');
    verifier(await p.locator('.btn-mettre-a-jour, .aide-maj').count() === 0, 'dossier décompressé (pas installé) : aucun bouton « Mettre à jour maintenant »');

    const [requete] = c.github.requetes;
    verifier(c.github.requetes.length === 1 && requete.url === API_GITHUB && requete.methode === 'GET', `une seule requête : GET ${requete?.url}`);
    const e = requete.entetes;
    verifier(e.accept === 'application/vnd.github+json' && !e.cookie && !e.authorization && !e.referer && !requete.url.includes('?'),
      `requête sans cookie, jeton, referrer ni paramètre (en-têtes : ${Object.keys(e).sort().join(', ')})`);
    const etat = await etatMaj(p);
    verifier(etat.derniere === SUIVANTE && etat.verifie === HEURE.getTime() && !etat.echec, 'état gardé : dernière version et heure de la vérification');
    await p.screenshot({ path: path.join(CAPTURES, 'maj-bandeau.png') });

    await p.click('.nav-principale >> text=Réglages');
    await p.waitForSelector('#vue-reglages:not([hidden])');
    const reglages = await texte(p, '#etat-maj');
    verifier(reglages.includes(`La version ${SUIVANTE} est disponible, publiée le 10 décembre 2026.`) && reglages.includes(`Tu utilises la version ${VERSION}.`), `Réglages : « ${reglages} »`);
    verifier(await p.isChecked('#case-verifier-maj'), 'Réglages : avis activé par défaut');
    await p.locator('.section-maj').screenshot({ path: path.join(CAPTURES, 'maj-reglages.png') });
    await p.click('.nav-principale >> text=Nouveautés');
    await p.waitForSelector('#vue-nouveautes:not([hidden])');
    verifier((await texte(p, '#etat-maj-nouveautes')).includes(`La version ${SUIVANTE} est disponible.`) && await p.isVisible('#etat-maj-nouveautes .lien-telecharger-maj'),
      'Nouveautés : version disponible et bouton « Télécharger »');

    await p.goto(`${PAGE}#jour`);
    await p.waitForSelector('#bandeau-maj:not([hidden])');
    await p.waitForTimeout(2500);
    verifier(c.github.requetes.length === 1, 'rechargement : bandeau gardé, aucune nouvelle requête avant 20 heures');

    await p.click('#bandeau-maj >> text=Plus tard');
    verifier(await p.isHidden('#bandeau-maj'), '« Plus tard » masque le bandeau');
    verifier((await p.evaluate(() => document.activeElement?.id)) === 'titre-vue-jour', '« Plus tard » : focus replacé sur le titre de la vue');
    await p.reload();
    await p.waitForSelector('#zone-exercice-jour .exercice');
    await p.waitForTimeout(2000);
    verifier(await p.isHidden('#bandeau-maj'), 'après rechargement : bandeau toujours masqué');

    await c.clock.setFixedTime(plus(2 * UN_JOUR));
    await p.reload();
    await attendreRequetes(p, c.github, 2);
    verifier(await p.isHidden('#bandeau-maj'), 'deux jours plus tard : nouvelle vérification, bandeau encore reporté');
    await c.clock.setFixedTime(plus(3 * UN_JOUR + UNE_HEURE));
    await p.reload();
    await p.waitForSelector('#bandeau-maj:not([hidden])');
    verifier(true, 'trois jours après « Plus tard » : le bandeau revient');
    await attendreRequetes(p, c.github, 3);

    await p.click('#bandeau-maj >> text=Plus tard');
    c.github.reponse = versionPubliee(SURSUIVANTE);
    await p.click('.nav-principale >> text=Réglages');
    await p.waitForSelector('#vue-reglages:not([hidden])');
    await p.click('#btn-verifier-maj');
    await attendreRequetes(p, c.github, 4);
    verifier(await p.isVisible('#bandeau-maj') && (await texte(p, '#bandeau-maj .bandeau-maj-titre')).endsWith(` ${SURSUIVANTE}`),
      `« Vérifier maintenant » : la ${SURSUIVANTE} s’affiche même si « Plus tard » a été choisi pour la ${SUIVANTE}`);
    await c.close();
  });

  /* ---------- Copie installée : bouton « Mettre à jour maintenant » ---------- */
  etape(async () => {
    const copie = copieInstallee(); // ~/Library/AdventOfCasper, comme « Installer sur Mac »
    try {
      const c = await nouveauContexte(navigateur, { github: versionPubliee(SUIVANTE) });
      await c.addInitScript(() => {
        window.__pagehide = 0;
        window.addEventListener('pagehide', () => { window.__pagehide += 1; });
      });
      const liensOutil = [];
      c.on('request', (r) => { if (!/^(file|https):/.test(r.url())) liensOutil.push(r.url()); });
      const p = bilan.surveiller(await c.newPage(), 'copie installée');
      await p.goto(`${copie.page}#jour`);
      await p.waitForSelector('#bandeau-maj:not([hidden]) .btn-mettre-a-jour', { timeout: 10000 });
      verifier(await p.locator('#bandeau-maj .lien-telecharger-maj').count() === 0 && (await texte(p, '#bandeau-maj .btn-mettre-a-jour')).trim() === 'Mettre à jour maintenant',
        'copie installée : bouton « Mettre à jour maintenant » à la place du lien de téléchargement');
      verifier((await p.getAttribute('#bandeau-maj .lien-notes-maj', 'href')) === `https://github.com/${DEPOT}/releases/tag/v${SUIVANTE}`, 'copie installée : lien vers les nouveautés gardé');
      const avant = await texte(p, '#bandeau-maj .aide-maj');
      verifier(avant === `« Mettre à jour maintenant » installe la version ${SUIVANTE}, puis l’ouvre dans une nouvelle fenêtre. Tes réponses sont gardées.`, `bandeau : « ${avant} »`);
      verifier((await p.getAttribute('#bandeau-maj .aide-maj', 'role')) === 'status', 'texte d’aide du bandeau annoncé par les lecteurs d’écran (role=status)');

      await p.evaluate(() => { window.__marqueur = 'même page'; });
      await p.click('#bandeau-maj .btn-mettre-a-jour');
      await attendreQue(() => liensOutil.length >= 1, 'le clic n’a ouvert aucun lien');
      verifier(JSON.stringify(liensOutil) === JSON.stringify([LIEN_OUTIL]), `clic : ouvre ${liensOutil.join(', ')} (outil de mise à jour de l’ordinateur)`);
      await p.waitForFunction(() => document.querySelector('#bandeau-maj .aide-maj')?.textContent.startsWith('Mise à jour lancée'));
      const apres = await texte(p, '#bandeau-maj .aide-maj');
      verifier(apres.startsWith(`Mise à jour lancée. Si ton navigateur demande d’ouvrir « Mettre à jour Advent of CASPer », accepte : après quelques secondes, la version ${SUIVANTE} s’ouvre dans une nouvelle fenêtre.`)
        && apres.includes('Rien ne se passe? Télécharge le zip') && apres.endsWith('puis double-clique sur « Mettre à jour sur Mac ».'), `après le clic : « ${apres} »`);
      verifier((await p.getAttribute('#bandeau-maj .lien-zip-maj', 'href')) === `https://github.com/${DEPOT}/releases/download/v${SUIVANTE}/advent-of-casper-v${SUIVANTE}.zip`
        && (await p.getAttribute('#bandeau-maj .lien-zip-maj', 'rel')) === 'noopener noreferrer', 'solution de rechange : lien direct vers le zip, dans une nouvelle fenêtre');
      const etatPage = await p.evaluate(() => ({
        marqueur: window.__marqueur,
        pagehide: window.__pagehide,
        focus: Boolean(document.activeElement?.matches('#bandeau-maj .btn-mettre-a-jour')),
      }));
      verifier(etatPage.marqueur === 'même page' && etatPage.pagehide === 0 && p.url().startsWith('file:'), 'la page reste ouverte (ni rechargement ni pagehide) : exercice, caméra et brouillon intacts');
      verifier(etatPage.focus, 'le focus reste sur le bouton');
      await p.locator('#bandeau-maj').screenshot({ path: path.join(CAPTURES, 'maj-bouton-installe.png') });

      await p.click('.nav-principale >> text=Réglages');
      await p.waitForSelector('#vue-reglages:not([hidden]) #etat-maj .btn-mettre-a-jour');
      verifier(await p.locator('#etat-maj .lien-telecharger-maj').count() === 0 && (await texte(p, '#etat-maj .aide-maj')).startsWith('Mise à jour lancée.'),
        'Réglages : bouton, et texte d’aide de la mise à jour lancée');
      await p.click('#etat-maj .btn-mettre-a-jour');
      await attendreQue(() => liensOutil.length >= 2, 'le bouton des Réglages n’a ouvert aucun lien');
      verifier(liensOutil.length === 2 && liensOutil[1] === LIEN_OUTIL, 'Réglages : le bouton relance l’outil');
      await p.locator('.section-maj').screenshot({ path: path.join(CAPTURES, 'maj-bouton-installe-reglages.png') });
      await p.click('.nav-principale >> text=Nouveautés');
      await p.waitForSelector('#vue-nouveautes:not([hidden]) #etat-maj-nouveautes .btn-mettre-a-jour');
      verifier((await texte(p, '#etat-maj-nouveautes .aide-maj')).startsWith('Mise à jour lancée.'), 'Nouveautés : bouton et texte d’aide');
      await p.reload();
      await p.waitForSelector('#bandeau-maj:not([hidden]) .aide-maj');
      const rechargee = await texte(p, '#bandeau-maj .aide-maj');
      verifier(rechargee.startsWith('« Mettre à jour maintenant » installe'), `page rechargée : texte d’aide de départ (« ${rechargee} »)`);
      verifier(liensOutil.length === 2, 'aucun lien ouvert sans clic');
      await c.close();

      const c2 = await nouveauContexte(navigateur, { github: versionPubliee(SUIVANTE), ...devices['iPhone 13'], colorScheme: 'dark' });
      const p2 = bilan.surveiller(await c2.newPage(), 'copie installée, mobile');
      await p2.goto(`${copie.page}#jour`);
      await p2.waitForSelector('#bandeau-maj:not([hidden]) .btn-mettre-a-jour', { timeout: 10000 });
      await p2.click('#bandeau-maj .btn-mettre-a-jour');
      await p2.waitForFunction(() => document.querySelector('#bandeau-maj .aide-maj')?.textContent.startsWith('Mise à jour lancée'));
      const debord = await p2.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      verifier(debord <= 0, `téléphone : bandeau de la copie installée sans défilement horizontal (${debord} px)`);
      await p2.screenshot({ path: path.join(CAPTURES, 'maj-bouton-installe-mobile-sombre.png') });
      await c2.close();
    } finally {
      copie.supprimer();
    }
  });

  /* ---------- Déjà à jour, ou version publiée plus ancienne (version en développement) ---------- */
  for (const [cas, version] of [['version à jour', VERSION], ['version publiée plus ancienne', PRECEDENTE]]) {
    etape(async () => {
      const c = await nouveauContexte(navigateur, { github: versionPubliee(version) });
      const p = bilan.surveiller(await c.newPage(), cas);
      await p.goto(`${PAGE}#reglages`);
      await attendreRequetes(p, c.github, 1);
      const etat = await texte(p, '#etat-maj');
      verifier(await p.isHidden('#bandeau-maj') && etat.startsWith('Tu as la version la plus récente.') && etat.includes('Dernière vérification : 4 déc. 2026'),
        `${cas} : pas de bandeau, « ${etat} »`);
      verifier((await p.getAttribute('#etat-maj', 'class')).includes('alerte-succes'), `${cas} : état affiché en vert`);
      await p.click('.nav-principale >> text=Nouveautés');
      await p.waitForSelector('#vue-nouveautes:not([hidden])');
      verifier(await p.isHidden('#etat-maj-nouveautes'), `${cas} : aucun avis dans Nouveautés`);
      await c.close();
    });
  }

  /* ---------- Aucune version publiée, GitHub en erreur, réponse illisible ---------- */
  for (const [cas, reponse, attendu, couleur] of [
    ['aucune version publiée (404)', { status: 404 }, 'Aucune version n’est encore publiée sur GitHub.', 'succes'],
    ['limite de GitHub atteinte (403)', { status: 403, json: { message: 'API rate limit exceeded' } }, 'La dernière vérification n’a pas pu se faire (GitHub n’a pas répondu correctement). Nouvel essai automatique dans une heure.', 'avert'],
    ['tag illisible', versionPubliee('2.0-beta'), 'GitHub n’a pas répondu correctement', 'avert'],
  ]) {
    etape(async () => {
      const c = await nouveauContexte(navigateur, { github: reponse });
      const p = bilan.surveiller(await c.newPage(), cas);
      await p.goto(`${PAGE}#reglages`);
      await attendreRequetes(p, c.github, 1);
      const etat = await texte(p, '#etat-maj');
      verifier(await p.isHidden('#bandeau-maj') && etat.includes(attendu) && (await p.getAttribute('#etat-maj', 'class')).includes(`alerte-${couleur}`), `${cas} : « ${etat} »`);
      await c.close();
    });
  }

  /* ---------- Liens inattendus dans la réponse, version sans zip ---------- */
  etape(async () => {
    const piege = versionPubliee(SUIVANTE, {
      html_url: 'https://exemple.invalid/version',
      assets: [{ name: `advent-of-casper-v${SUIVANTE}.zip`, browser_download_url: `https://exemple.invalid/github.com/${DEPOT}/releases/download/x.zip` }],
    });
    const c = await nouveauContexte(navigateur, { github: piege });
    const p = bilan.surveiller(await c.newPage(), 'liens');
    await p.goto(`${PAGE}#jour`);
    await p.waitForSelector('#bandeau-maj:not([hidden])', { timeout: 10000 });
    const liens = await p.$$eval('#bandeau-maj a', (a) => a.map((x) => x.href));
    verifier(liens.length === 2 && liens.every((l) => l === PAGE_LATEST), `liens hors du dépôt remplacés par ${PAGE_LATEST}`);
    await c.close();

    const c2 = await nouveauContexte(navigateur, { github: versionPubliee(SUIVANTE, { zip: false }) });
    const p2 = bilan.surveiller(await c2.newPage(), 'sans zip');
    await p2.goto(`${PAGE}#jour`);
    await p2.waitForSelector('#bandeau-maj:not([hidden])', { timeout: 10000 });
    verifier((await p2.getAttribute('#bandeau-maj .lien-telecharger-maj', 'href')) === `https://github.com/${DEPOT}/releases/tag/v${SUIVANTE}`, 'version sans zip : « Télécharger » mène à la page de la version');
    await c2.close();
  });

  /* ---------- Pas d'Internet : nouvel essai une heure plus tard ---------- */
  etape(async () => {
    const c = await nouveauContexte(navigateur, { github: 'reseau' });
    const p = bilan.surveiller(await c.newPage(), 'connexion coupée');
    await p.goto(`${PAGE}#reglages`);
    await attendreRequetes(p, c.github, 1);
    const etat = await texte(p, '#etat-maj');
    verifier(etat.includes('La dernière vérification n’a pas pu se faire (pas de connexion Internet, ou GitHub inaccessible). Nouvel essai automatique dans une heure.'), `connexion coupée : « ${etat} »`);
    verifier((await etatMaj(p)).echec === 'reseau' && await p.isHidden('#bandeau-maj'), 'connexion coupée : échec noté, pas de bandeau');
    await c.clock.setFixedTime(plus(30 * 60 * 1000));
    await p.reload();
    await p.waitForTimeout(2500);
    verifier(c.github.requetes.length === 1, '30 minutes plus tard : pas de nouvel essai');
    c.github.reponse = versionPubliee(SUIVANTE);
    await c.clock.setFixedTime(plus(61 * 60 * 1000));
    await p.reload();
    await attendreRequetes(p, c.github, 2);
    verifier(await p.isVisible('#bandeau-maj') && !(await etatMaj(p)).echec, 'une heure plus tard : nouvel essai réussi, bandeau affiché');
    await c.close();
  });

  /* ---------- Hors ligne : aucune requête, vérification au retour de la connexion ---------- */
  etape(async () => {
    const c = await nouveauContexte(navigateur, { github: versionPubliee(SUIVANTE) });
    const p = bilan.surveiller(await c.newPage(), 'hors ligne');
    await c.setOffline(true);
    await p.goto(`${PAGE}#jour`);
    await p.waitForSelector('#zone-exercice-jour .exercice');
    await p.waitForTimeout(2500);
    verifier(c.github.requetes.length === 0, 'hors ligne : aucune requête');
    await c.setOffline(false);
    await attendreRequetes(p, c.github, 1);
    await p.waitForSelector('#bandeau-maj:not([hidden])');
    verifier(true, 'retour de la connexion : vérification faite, bandeau affiché');
    await c.close();
  });

  /* ---------- Avis désactivé ---------- */
  etape(async () => {
    const c = await nouveauContexte(navigateur, { github: versionPubliee(SUIVANTE) });
    await c.addInitScript(({ suivante, avant }) => {
      if (localStorage.getItem('casper:v1:prefs') !== null) return;
      localStorage.setItem('casper:v1:prefs', JSON.stringify({ verifierMaj: false }));
      localStorage.setItem('casper:v1:maj', JSON.stringify({ essai: avant, verifie: avant, echec: null, derniere: suivante, page: null, zip: null, publiee: null }));
    }, { suivante: SUIVANTE, avant: HEURE.getTime() - UNE_HEURE });
    const p = bilan.surveiller(await c.newPage(), 'désactivé');
    await p.goto(`${PAGE}#reglages`);
    await p.waitForSelector('#vue-reglages:not([hidden])');
    await p.waitForTimeout(2500);
    verifier(c.github.requetes.length === 0, 'avis désactivé : aucune requête vers GitHub');
    verifier(await p.isHidden('#bandeau-maj') && !(await p.isChecked('#case-verifier-maj')), 'avis désactivé : case décochée, pas de bandeau même si une version plus récente est connue');
    verifier((await texte(p, '#etat-maj')).includes('L’avis de nouvelle version est désactivé'), 'Réglages : avis désactivé indiqué');
    await p.click('#btn-verifier-maj');
    await attendreRequetes(p, c.github, 1);
    verifier((await texte(p, '#etat-maj')).includes(`La version ${SUIVANTE} est disponible`) && await p.isHidden('#bandeau-maj'),
      '« Vérifier maintenant » : une seule vérification, résultat dans Réglages, toujours pas de bandeau');
    await p.check('#case-verifier-maj');
    await p.waitForSelector('#bandeau-maj:not([hidden])');
    const prefs = await p.evaluate(() => JSON.parse(localStorage.getItem('casper:v1:prefs')));
    verifier(prefs.verifierMaj === true && c.github.requetes.length === 1, 'case cochée : avis réactivé, bandeau affiché sans nouvelle requête');
    await c.close();
  });

  /* ---------- Téléphone, mode sombre : le bandeau tient dans l'écran ---------- */
  etape(async () => {
    const c = await nouveauContexte(navigateur, { github: versionPubliee(SUIVANTE), ...devices['iPhone 13'], colorScheme: 'dark' });
    const p = bilan.surveiller(await c.newPage(), 'mobile');
    await p.goto(`${PAGE}#jour`);
    await p.waitForSelector('#bandeau-maj:not([hidden])', { timeout: 10000 });
    const debord = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    verifier(debord <= 0, `téléphone : bandeau sans défilement horizontal (${debord} px)`);
    await p.screenshot({ path: path.join(CAPTURES, 'maj-bandeau-mobile-sombre.png') });
    await c.close();
  });

  const fins = await Promise.allSettled(etapes);
  for (const f of fins) if (f.status === 'rejected') verifier(false, `étape arrêtée : ${f.reason.message.split('\n')[0]}`);
  await navigateur.close();
});
