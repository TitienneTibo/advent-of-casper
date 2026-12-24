// Outils communs des tests de bout en bout (Playwright et Chromium).
// La page testée est celle construite dans dist/ par « python3 construire.py », ou le fichier donné en argument.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');

const RACINE = path.resolve(__dirname, '..');
const lireJson = (...chemin) => JSON.parse(fs.readFileSync(path.join(RACINE, ...chemin), 'utf8'));
const VERSIONS = lireJson('src', 'versions.json');
const VERSION = VERSIONS[0].version;
const SCENARIOS = lireJson('src', 'scenarios.json');
const PERSONNELLES = lireJson('src', 'questions-personnelles.json');
const SITUATIONS = lireJson('src', 'situations-competences.json');
const DATES = lireJson('src', 'dates-casper.json');
const DEPOT = lireJson('src', 'publication.json').depot_github;
const API_GITHUB = `https://api.github.com/repos/${DEPOT}/releases/latest`;

const ARGUMENT_FICHIER = process.argv.slice(2).find((a) => !a.startsWith('--'));
const FICHIER = path.resolve(ARGUMENT_FICHIER || path.join(RACINE, 'dist', `advent-of-casper-v${VERSION}`, 'fichiers', 'advent-of-casper.html'));
if (!fs.existsSync(FICHIER)) {
  console.error(`Page introuvable : ${FICHIER}\nLance d’abord : python3 construire.py`);
  process.exit(1);
}
const PAGE = `file://${FICHIER}`;
const CAPTURES = path.join(__dirname, 'captures');
fs.mkdirSync(CAPTURES, { recursive: true });

const HEURE = new Date('2026-12-04T17:00:00Z'); // vendredi 4 décembre 2026, midi à Montréal
const AUJOURDHUI = '2026-12-04';
const Z = '#zone-exercice-jour';
const P = '#zone-exercice-pratique';
const sansInsecables = (texte) => String(texte ?? '').replace(/ /g, ' ');

// Une ligne OK ou ÉCHEC par vérification, puis le bilan; les erreurs de console et de page font échouer le test.
function creerBilan(titre) {
  const lignes = [];
  const erreurs = [];
  const permises = [];
  let pagesSurveillees = 0;
  const bilan = {
    verifier(condition, message) {
      lignes.push(`${condition ? 'OK   ' : 'ÉCHEC'} ${message}`);
      if (!condition) process.exitCode = 1;
    },
    // Erreurs de console attendues (par exemple une réponse 404 simulée de GitHub).
    permettre(motif) {
      permises.push(motif);
    },
    surveiller(page, etiquette = '') {
      pagesSurveillees += 1;
      page.on('console', (m) => {
        if (!['error', 'warning'].includes(m.type())) return;
        const texte = `${m.text()} ${m.location()?.url || ''}`;
        if (!permises.some((motif) => motif.test(texte))) erreurs.push(`${etiquette} ${m.type()}: ${m.text()}`.trim());
      });
      page.on('pageerror', (e) => erreurs.push(`${etiquette} pageerror: ${e.message}`.trim()));
      return page;
    },
    afficher() {
      if (pagesSurveillees) bilan.verifier(erreurs.length === 0, `aucune erreur de console ni violation CSP${erreurs.length ? ` :\n  ${erreurs.join('\n  ')}` : ''}`);
      const echecs = lignes.filter((l) => l.startsWith('ÉCHEC')).length;
      console.log(`${titre}\n${lignes.join('\n')}\n${lignes.length - echecs} vérification(s) réussie(s), ${echecs} échec(s)`);
    },
  };
  return bilan;
}

// Lance un test : le bilan est affiché même si une étape plante. Un navigateur resté ouvert ne bloque pas la fin.
function executer(titre, test) {
  const bilan = creerBilan(titre);
  test(bilan)
    .catch((erreur) => {
      bilan.verifier(false, `le test s’est arrêté : ${erreur.message.split('\n')[0]}`);
      console.error(erreur);
    })
    .finally(() => {
      bilan.afficher();
      setTimeout(() => process.exit(), 1000).unref();
    });
}

const lancerNavigateur = () => chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });

/* ---------- GitHub simulé : aucune requête ne sort vers Internet pendant les tests ---------- */

// Réponse de releases/latest pour une version publiée.
function versionPubliee(version, { zip = true, publiee = '2026-12-10T15:00:00Z', ...autres } = {}) {
  const tag = `v${version}`;
  return {
    status: 200,
    json: {
      tag_name: tag,
      name: `Advent of CASPer ${version}`,
      html_url: `https://github.com/${DEPOT}/releases/tag/${tag}`,
      published_at: publiee,
      draft: false,
      prerelease: false,
      body: 'Notes de version.',
      assets: zip ? [{ name: `advent-of-casper-${tag}.zip`, browser_download_url: `https://github.com/${DEPOT}/releases/download/${tag}/advent-of-casper-${tag}.zip` }] : [],
      ...autres,
    },
  };
}

// Simule l'API GitHub. reponse : objet { status, json }, fonction (requête) => réponse, ou 'reseau' (connexion impossible).
async function simulerGitHub(contexte, reponse = versionPubliee(VERSION)) {
  const github = { requetes: [], reponse };
  await contexte.route('https://api.github.com/**', async (route) => {
    const requete = route.request();
    github.requetes.push({ url: requete.url(), methode: requete.method(), entetes: await requete.allHeaders() });
    const r = typeof github.reponse === 'function' ? github.reponse(requete) : github.reponse;
    if (r === 'reseau') return route.abort('internetdisconnected');
    return route.fulfill({
      status: r.status,
      contentType: 'application/json; charset=utf-8',
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify(r.json ?? { message: 'Not Found', status: String(r.status) }),
    });
  });
  return github;
}

/* ---------- Reconnaissance vocale simulée ---------- */
// window.__dire(texte, final) produit un résultat, window.__silence() coupe l'écoute, window.__refuserReco simule un refus.
function recoSimulee() {
  window.__recos = [];
  window.__recoActive = null;
  class RecoSimulee {
    constructor() { window.__recos.push(this); this.actif = false; }
    start() {
      if (this.actif) throw new DOMException('déjà démarrée', 'InvalidStateError');
      if (window.__refuserReco) {
        setTimeout(() => { this.onerror?.({ error: 'not-allowed' }); this.onend?.(); }, 20);
        return;
      }
      this.actif = true;
      window.__recoActive = this;
      setTimeout(() => this.onstart?.(), 20);
    }
    stop() { this.fin(); }
    abort() {
      if (!this.actif) return;
      setTimeout(() => this.onerror?.({ error: 'aborted' }), 5);
      this.fin();
    }
    fin() {
      if (!this.actif) return;
      this.actif = false;
      if (window.__recoActive === this) window.__recoActive = null;
      setTimeout(() => this.onend?.(), 15);
    }
  }
  window.SpeechRecognition = RecoSimulee;
  window.__dire = (texte, final = true) => {
    const r = window.__recoActive;
    if (!r) return false;
    const resultat = [{ transcript: texte, confidence: 0.9 }];
    resultat.isFinal = final;
    r.onresult?.({ resultIndex: 0, results: [resultat] });
    return true;
  };
  window.__silence = () => window.__recoActive?.fin();
}

// Textes visibles qui trahissent une valeur oubliée (« null », « undefined », « NaN », « [object Object] »).
const textesSuspects = (p) => p.evaluate(() => {
  const trouves = [];
  const parcours = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let noeud = parcours.nextNode(); noeud; noeud = parcours.nextNode()) {
    const parent = noeud.parentElement;
    if (!parent || ['SCRIPT', 'STYLE'].includes(parent.tagName) || !parent.checkVisibility()) continue;
    if (/\b(?:null|undefined|NaN)\b|\[object /.test(noeud.textContent)) trouves.push(noeud.textContent.trim().slice(0, 60));
  }
  return trouves;
});

// Contexte de navigateur : heure fixe (4 décembre 2026), fuseau du Québec, caméra et micro simulés, GitHub simulé.
async function nouveauContexte(navigateur, { heure = HEURE, github = versionPubliee(VERSION), ...options } = {}) {
  const contexte = await navigateur.newContext({
    viewport: { width: 1280, height: 900 }, timezoneId: 'America/Toronto', locale: 'fr-CA', acceptDownloads: true, ...options,
  });
  await contexte.grantPermissions(['clipboard-read', 'clipboard-write', 'camera', 'microphone']);
  await contexte.clock.setFixedTime(heure);
  await contexte.addInitScript(recoSimulee);
  contexte.github = await simulerGitHub(contexte, github);
  // L'app démarre après une question au navigateur (src/apparence.js) : « page ouverte » veut dire ici « app démarrée ».
  const nouvellePage = contexte.newPage.bind(contexte);
  contexte.newPage = async () => {
    const p = await nouvellePage();
    for (const nom of ['goto', 'reload']) {
      const action = p[nom].bind(p);
      p[nom] = async (...arguments_) => {
        const reponse = await action(...arguments_);
        await p.waitForSelector('html:not([data-attente])', { state: 'attached', timeout: 8000 });
        return reponse;
      };
    }
    return p;
  };
  return contexte;
}

// Remplit le stockage avant d'ouvrir l'app, depuis une page vide (les pages file:// partagent le même stockage).
// Jamais avec addInitScript : Chrome perd parfois un stockage touché si tôt, c'est le défaut que src/apparence.js évite.
async function remplirStockage(contexte, donnees) {
  const vide = path.join(CAPTURES, 'vide.html');
  if (!fs.existsSync(vide)) fs.writeFileSync(vide, '<!DOCTYPE html><title>Vide</title>');
  const p = await contexte.newPage();
  await p.goto(pathToFileURL(vide).href);
  await p.evaluate((d) => { for (const [cle, valeur] of Object.entries(d)) localStorage.setItem(`casper:v1:${cle}`, JSON.stringify(valeur)); }, donnees);
  await p.close();
}

async function repondre(p, racine, texte1, texte2) {
  await p.click(`${racine} >> text="Commencer"`);
  await p.click(`${racine} >> text=Afficher les questions`);
  await p.fill(`${racine} textarea >> nth=0`, texte1);
  if (await p.isVisible(`${racine} >> text=Passer à la question 2`)) await p.click(`${racine} >> text=Passer à la question 2`);
  await p.fill(`${racine} textarea >> nth=1`, texte2);
  await p.click(`${racine} >> button:has-text("Terminer")`);
  await p.waitForSelector(`${racine} .fin-exercice h3`);
}

// Copie de la page à l'endroit où « Installer sur Mac » la met (~/Library/AdventOfCasper) : elle s'y reconnaît comme
// installée et affiche le bouton « Mettre à jour maintenant ». L'emplacement Windows (C:\…) ne peut pas être reproduit ici.
function copieInstallee() {
  const racine = fs.mkdtempSync(path.join(os.tmpdir(), 'advent-of-casper-installe-'));
  const fichier = path.join(racine, 'Library', 'AdventOfCasper', 'advent-of-casper.html');
  fs.mkdirSync(path.dirname(fichier), { recursive: true });
  fs.copyFileSync(FICHIER, fichier);
  return { page: pathToFileURL(fichier).href, supprimer: () => fs.rmSync(racine, { recursive: true, force: true }) };
}

const lireStockage = (p, cle) => p.evaluate((c) => JSON.parse(localStorage.getItem(`casper:v1:${c}`)), cle);

module.exports = {
  RACINE, VERSIONS, VERSION, SCENARIOS, PERSONNELLES, SITUATIONS, DATES, DEPOT, API_GITHUB, FICHIER, PAGE, CAPTURES, HEURE, AUJOURDHUI, Z, P,
  sansInsecables, executer, lancerNavigateur, versionPubliee, simulerGitHub, recoSimulee, nouveauContexte, remplirStockage, copieInstallee, repondre, lireStockage, textesSuspects,
};
