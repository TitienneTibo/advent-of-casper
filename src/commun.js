'use strict';

/* ==========================================================================
   Advent of CASPer : code commun
   Les données (DONNEES_SCENARIOS, DONNEES_PERSONNELLES, SITUATIONS_COMPETENCES, DATES_CASPER, JOURNAL_VERSIONS)
   sont injectées à la construction (construire.py). Ce fichier définit sans rien lire : les modules (jour.js, pratique.js…) démarrent
   ensuite, quand le stockage local est prêt (stockagePret, dans apparence.js, comme appliquerApparence()).
   Tout le contenu dynamique est inséré avec textContent : aucun innerHTML.
   ========================================================================== */

const VERSION = JOURNAL_VERSIONS[0].version;
const COMPETENCES = [
  'collaboration',
  'communication',
  'empathie',
  'équité',
  'éthique',
  'motivation',
  'résolution de problèmes',
  'professionnalisme',
  'résilience',
  'conscience de soi',
];
const DUREES = { video: [60, 60], ecrit: [210] }; // secondes, format 2026-2027
const DUREE_REFLEXION = 30; // réflexion facultative avant les questions (Acuity Insights, 2026-2027)
const MAX_CARACTERES_REPONSE = 5000; // garde-fou pour le stockage du navigateur, pas une règle du test
const FUSEAU = 'America/Toronto'; // heure de l'Est : la question du jour change à minuit, heure du Québec
const PREFIXE_STOCKAGE = 'casper:v1:';
const MAX_HISTORIQUE = 200;
const LIMITES_SCENARIO = { titre: 120, role: 300, description: 4000, question: 600, competences: 5 };
const VUES = {}; // vues de l'application, enregistrées par chaque module (jour, pratique, competences, reglages)
const LIBELLES_FORMAT = { ecrit: 'Écrit', video: 'Vidéo simulée' };
const FORMATS_JOUR = ['ecrit', 'mixte', 'video']; // question du jour : écrit seulement (par défaut), mélangé ou vidéo seulement
const LONGUEURS = { courte: 'courte', moyenne: 'moyenne', longue: 'longue' };
const PALIERS_SERIE = [3, 7, 14, 21, 30, 50, 75, 100, 150, 200, 365];

// Événements internes : casper:historique (réponse enregistrée ou données restaurées),
// casper:preferences (réglage modifié), casper:nouveau-jour (minuit est passé, heure du Québec).
const signaler = (nom, detail = null) => document.dispatchEvent(new CustomEvent(`casper:${nom}`, { detail }));

/* ---------- Stockage local (tolérant aux erreurs : navigation privée, quota) ---------- */

const stockage = {
  lire(cle, defaut = null) {
    try {
      const brut = localStorage.getItem(PREFIXE_STOCKAGE + cle);
      return brut === null ? defaut : JSON.parse(brut);
    } catch {
      return defaut;
    }
  },
  ecrire(cle, valeur) {
    try {
      localStorage.setItem(PREFIXE_STOCKAGE + cle, JSON.stringify(valeur));
      return true;
    } catch {
      return false;
    }
  },
  supprimer(cle) {
    try {
      localStorage.removeItem(PREFIXE_STOCKAGE + cle);
    } catch {
      /* stockage indisponible */
    }
  },
  cles(prefixe = '') {
    const resultat = [];
    try {
      for (let i = 0; i < localStorage.length; i += 1) {
        const cle = localStorage.key(i);
        if (cle && cle.startsWith(PREFIXE_STOCKAGE + prefixe)) resultat.push(cle.slice(PREFIXE_STOCKAGE.length));
      }
    } catch {
      /* stockage indisponible */
    }
    return resultat;
  },
};

const preferences = {
  lire() {
    const p = stockage.lire('prefs', {});
    return p && typeof p === 'object' ? p : {};
  },
  modifier(changements) {
    stockage.ecrire('prefs', { ...this.lire(), ...changements });
  },
};

// Mode sérieux : aucun élément de jeu (flamme, série de jours, célébrations, paysages).
const modeSerieux = () => preferences.lire().serieux === true;
const themeSombre = () => document.documentElement.dataset.theme === 'sombre';

// Modifie un réglage d'affichage (theme, taille ou serieux), l'applique et prévient les autres modules.
function modifierApparence(changements) {
  preferences.modifier(changements);
  appliquerApparence();
  signaler('preferences', changements);
}

function formatJour() {
  const f = preferences.lire().formatJour;
  return FORMATS_JOUR.includes(f) ? f : 'ecrit';
}

/* ---------- Texte, nombres, dates ---------- */

const sansAccents = (texte) => String(texte).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

const ALIAS_COMPETENCES = new Map([
  ...COMPETENCES.map((nom) => [sansAccents(nom), nom]),
  ['empathy', 'empathie'],
  ['fairness', 'équité'],
  ['equity', 'équité'],
  ['ethics', 'éthique'],
  ['ethical', 'éthique'],
  ['problem solving', 'résolution de problèmes'],
  ['problem-solving', 'résolution de problèmes'],
  ['resolution de probleme', 'résolution de problèmes'],
  ['professionalism', 'professionnalisme'],
  ['resilience', 'résilience'],
  ['self-awareness', 'conscience de soi'],
  ['self awareness', 'conscience de soi'],
  ['teamwork', 'collaboration'],
]);

const normaliserCompetence = (valeur) =>
  typeof valeur === 'string' ? ALIAS_COMPETENCES.get(sansAccents(valeur)) || null : null;

function normaliserType(valeur) {
  const t = sansAccents(valeur ?? '');
  if (t === 'video') return 'video';
  if (['ecrit', 'texte', 'written', 'typed', 'text'].includes(t)) return 'ecrit';
  return null;
}

function normaliserLangue(valeur) {
  const l = sansAccents(valeur ?? '');
  if (['fr', 'francais', 'french'].includes(l)) return 'fr';
  if (['en', 'anglais', 'english'].includes(l)) return 'en';
  return null;
}

const MOTIF_MOT = /[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu;
const compterMots = (texte) => (String(texte).match(MOTIF_MOT) || []).length;
const majuscule = (texte) => (texte ? texte.charAt(0).toUpperCase() + texte.slice(1) : texte);
const deuxChiffres = (n) => String(n).padStart(2, '0');

function formatNombre(n, decimales = 0) {
  return new Intl.NumberFormat('fr-CA', { minimumFractionDigits: decimales, maximumFractionDigits: decimales }).format(n);
}

const pluriel = (n, singulier, plurielForme) => `${formatNombre(n)} ${n >= 2 ? plurielForme : singulier}`;

function formatMinuteur(secondes) {
  const s = Math.max(0, Math.floor(secondes));
  return `${Math.floor(s / 60)}:${deuxChiffres(s % 60)}`;
}

// FNV-1a 32 bits : empreinte stable d'une chaîne.
function hacher(texte) {
  let h = 0x811c9dc5;
  for (let i = 0; i < texte.length; i += 1) {
    h ^= texte.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

const nouvelId = (prefixe) => `${prefixe}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

const FORMAT_JOUR_FUSEAU = new Intl.DateTimeFormat('en-US', { timeZone: FUSEAU, year: 'numeric', month: '2-digit', day: '2-digit' });

// Date (AAAA-MM-JJ) à l'heure du Québec d'un instant donné.
function jourDe(instant) {
  const parties = {};
  for (const partie of FORMAT_JOUR_FUSEAU.formatToParts(new Date(instant))) parties[partie.type] = partie.value;
  return `${parties.year}-${parties.month}-${parties.day}`;
}

const dateDuJour = () => jourDe(Date.now());

function dateUtc(iso) {
  const [annee, mois, jour] = iso.split('-').map(Number);
  return new Date(Date.UTC(annee, mois - 1, jour || 1));
}

const isoDepuisUtc = (date) =>
  `${date.getUTCFullYear()}-${deuxChiffres(date.getUTCMonth() + 1)}-${deuxChiffres(date.getUTCDate())}`;

function decalerJour(iso, delta) {
  const date = dateUtc(iso);
  date.setUTCDate(date.getUTCDate() + delta);
  return isoDepuisUtc(date);
}

const FORMAT_DATE_LONGUE = new Intl.DateTimeFormat('fr-CA', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const FORMAT_JOUR_SEMAINE = new Intl.DateTimeFormat('fr-CA', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
const FORMAT_DATE_COURTE = new Intl.DateTimeFormat('fr-CA', { day: 'numeric', month: 'long', timeZone: 'UTC' });
const FORMAT_DATE_SIMPLE = new Intl.DateTimeFormat('fr-CA', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const FORMAT_MOIS = new Intl.DateTimeFormat('fr-CA', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const FORMAT_DATE_HEURE = new Intl.DateTimeFormat('fr-CA', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
const FORMAT_HEURE = new Intl.DateTimeFormat('fr-CA', { hour: 'numeric', minute: '2-digit' });

// Le premier du mois s'écrit « 1er » (« mardi 1er décembre »); le navigateur écrit « 1 ».
const premierDuMois = (texte) => texte.replace(/^(\p{L}+\s)?1(?=\s\p{L})/u, (_, jour) => `${jour || ''}1er`);
const formatDateLongue = (iso) => premierDuMois(FORMAT_DATE_LONGUE.format(dateUtc(iso)));
const formatJourSemaine = (iso) => premierDuMois(FORMAT_JOUR_SEMAINE.format(dateUtc(iso)));
const formatDateCourte = (iso) => premierDuMois(FORMAT_DATE_COURTE.format(dateUtc(iso)));
const formatDateSimple = (iso) => premierDuMois(FORMAT_DATE_SIMPLE.format(dateUtc(iso)));
const formatMois = (mois) => majuscule(FORMAT_MOIS.format(dateUtc(`${mois}-01`)));
const formatDateHeure = (isoComplet) => premierDuMois(FORMAT_DATE_HEURE.format(new Date(isoComplet)));

/* ---------- Numéros de version ---------- */

// « v1.10 » ou « 1.10 » donne « 1.10 »; tout le reste (« 2.0-beta », « latest ») donne null.
function numeroVersion(texte) {
  const correspondance = /^v?(\d{1,4}(?:\.\d{1,4}){0,3})$/i.exec(String(texte ?? '').trim());
  return correspondance ? correspondance[1] : null;
}

// Compare deux numéros partie par partie (1.9 vient avant 1.10) : négatif, zéro ou positif.
function comparerVersions(a, b) {
  const pa = String(a).split('.').map(Number);
  const pb = String(b).split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i += 1) {
    const ecart = (pa[i] || 0) - (pb[i] || 0);
    if (ecart !== 0) return ecart;
  }
  return 0;
}

// « windows » ou « mac » quand la page est la copie installée par « Installer sur Windows »
// (%LOCALAPPDATA%\AdventOfCasper) ou « Installer sur Mac » (~/Library/AdventOfCasper), sinon null :
// par exemple le dossier décompressé du zip. Seule la copie installée a l'outil du bouton « Mettre à jour maintenant ».
function systemeInstallation(adresse) {
  let url;
  try {
    url = new URL(String(adresse));
  } catch {
    return null;
  }
  const chemin = url.pathname.toLowerCase();
  if (url.protocol !== 'file:' || !chemin.endsWith('/adventofcasper/advent-of-casper.html')) return null;
  if (/^\/[a-z]:\//.test(chemin)) return 'windows';
  return chemin.endsWith('/library/adventofcasper/advent-of-casper.html') ? 'mac' : null;
}

/* ---------- Construction du DOM ---------- */

function el(balise, proprietes = {}, ...enfants) {
  const noeud = document.createElement(balise);
  for (const [cle, valeur] of Object.entries(proprietes || {})) {
    if (valeur === undefined || valeur === null || valeur === false) continue;
    if (cle === 'class') noeud.className = valeur;
    else if (cle.startsWith('on') && typeof valeur === 'function') noeud.addEventListener(cle.slice(2), valeur);
    else if (valeur === true) noeud.setAttribute(cle, '');
    else noeud.setAttribute(cle, String(valeur));
  }
  for (const enfant of enfants.flat(Infinity)) {
    if (enfant === null || enfant === undefined || enfant === false) continue;
    noeud.append(enfant instanceof Node ? enfant : document.createTextNode(String(enfant)));
  }
  return noeud;
}

// Remplace le contenu d'un nœud. Ignore null, undefined et false, que replaceChildren écrirait tels quels (« null »).
function remplir(noeud, ...enfants) {
  noeud.replaceChildren(...enfants.flat(Infinity).filter((enfant) => enfant !== null && enfant !== undefined && enfant !== false));
}

const $ = (id) => document.getElementById(id);

const NS_SVG = 'http://www.w3.org/2000/svg';
const TRACES_ICONES = {
  cadenas: ['M6 11h12v9H6z', 'M8.5 11V8a3.5 3.5 0 0 1 7 0v3'],
  coche: ['M5 12.5l4.5 4.5L19 7.5'],
  gauche: ['M15 5l-7 7 7 7'],
  droite: ['M9 5l7 7-7 7'],
  horloge: ['M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z', 'M12 7.5V12l3 2'],
  video: ['M3 7h12v10H3z', 'M15 10.5l6-3.5v10l-6-3.5'],
  recommencer: ['M4 12a8 8 0 1 0 2.4-5.7', 'M4 4v4.5h4.5'],
  crayon: ['M4 20h4L19 9l-4-4L4 16z', 'M13.5 6.5l4 4'],
  fleche: ['M5 12h14', 'M13 6l6 6-6 6'],
  copier: ['M9 9h11v11H9z', 'M5 15H4V4h11v1'],
  camera: ['M3 8h4l2-3h6l2 3h4v11H3z', 'M12 10a3.5 3.5 0 1 0 0 7a3.5 3.5 0 1 0 0-7z'],
  fermer: ['M6 6l12 12', 'M18 6L6 18'],
  coin: ['M4 9V4h5', 'M20 15v5h-5', 'M4 4l6 6', 'M20 20l-6-6'],
  telecharger: ['M12 4v11', 'M7 10l5 5 5-5', 'M5 20h14'],
  micro: ['M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0z', 'M5.5 11a6.5 6.5 0 0 0 13 0', 'M12 17.5V21', 'M8.5 21h7'],
  pause: ['M9 5v14', 'M15 5v14'],
  lecture: ['M7 4.5v15l12-7.5z'],
  enregistrer: ['M12 5.5a6.5 6.5 0 1 0 0 13a6.5 6.5 0 1 0 0-13z'],
  calendrier: ['M4 6h16v14H4z', 'M4 10.5h16', 'M8.5 3.5V8', 'M15.5 3.5V8'],
  hasard: ['M3 7h3.5c5 0 6 10 11 10H21', 'M18 14l3 3-3 3', 'M3 17h3.5c1.8 0 3-1.2 4-2.8', 'M13.4 9.8c1-1.6 2.3-2.8 4.1-2.8H21', 'M18 4l3 3-3 3'],
  etiquette: ['M3.5 4.5h8l9 9-7.5 7.5-9.5-9.5z', 'M8 9h.01'],
  reglages: ['M4 7h8', 'M18 7h2', 'M15 4.5a2.5 2.5 0 1 0 0 5a2.5 2.5 0 1 0 0-5z', 'M4 17h2', 'M12 17h8', 'M9 14.5a2.5 2.5 0 1 0 0 5a2.5 2.5 0 1 0 0-5z'],
  cloche: ['M6 17v-6a6 6 0 0 1 12 0v6l1.5 1.5h-15z', 'M10 21.5h4', 'M12 3v2'],
  lune: ['M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z'],
  personne: ['M12 4a4 4 0 1 0 0 8a4 4 0 1 0 0-8z', 'M4.5 20.5c.8-4 3.8-6 7.5-6s6.7 2 7.5 6'],
  drapeau: ['M5 21V4', 'M5 5h13l-3 4 3 4H5'],
  moins: ['M5.5 12h13'],
};

// Flamme de la série de jours : deux formes pleines (extérieur et cœur), colorées par la feuille de style.
const TRACES_FLAMME = [
  ['flamme-ext', 'M12 1.8c.7 3.1 4.9 5.4 5.9 9.5 1.1 4.6-1.7 9.9-5.9 9.9s-7.2-3.4-6.6-7.9c.3-2.6 1.9-4.2 2.9-5.7.4 1.4 1.1 2.4 2.1 2.9-.3-3.5.1-6.3 1.6-8.7z'],
  ['flamme-int', 'M12.1 11.6c.5 1.8 2.8 3 2.8 5.5 0 1.9-1.3 3.2-2.9 3.2s-2.9-1.3-2.9-3.2c0-1.7 1.2-2.6 1.9-3.8.2.6.5 1 .9 1.2-.1-1-.1-2 .2-2.9z'],
];

// Taille en rem (16 = 1 rem) : les icônes grossissent avec le reste de l'interface.
function dimensionner(svg, taille) {
  svg.style.width = `${taille / 16}rem`;
  svg.style.height = `${taille / 16}rem`;
}

function flamme(etat = 'allumee', taille = 24) {
  const svg = document.createElementNS(NS_SVG, 'svg');
  const attributs = { viewBox: '0 0 24 24', width: taille, height: taille, 'aria-hidden': 'true', focusable: 'false', class: `flamme flamme-${etat}` };
  for (const [cle, valeur] of Object.entries(attributs)) svg.setAttribute(cle, String(valeur));
  dimensionner(svg, taille);
  for (const [classe, trace] of TRACES_FLAMME) {
    const chemin = document.createElementNS(NS_SVG, 'path');
    chemin.setAttribute('class', classe);
    chemin.setAttribute('d', trace);
    svg.append(chemin);
  }
  return svg;
}

const libelleFormat = (type) => LIBELLES_FORMAT[type] || LIBELLES_FORMAT.ecrit;

// Relie un groupe de boutons radio (name) au réglage « format des questions du jour ».
function lierChoixFormat(nom) {
  const boutons = [...document.querySelectorAll(`input[type="radio"][name="${nom}"]`)];
  const synchroniser = () => {
    const actuel = formatJour();
    for (const bouton of boutons) bouton.checked = bouton.value === actuel;
  };
  for (const bouton of boutons) {
    bouton.addEventListener('change', () => {
      if (!bouton.checked || bouton.value === formatJour()) return;
      preferences.modifier({ formatJour: bouton.value });
      signaler('preferences', { formatJour: bouton.value });
    });
  }
  document.addEventListener('casper:preferences', synchroniser);
  synchroniser();
}
const badgeFormat = (type, balise = 'span') =>
  el(balise, { class: `badge badge-format badge-${type === 'video' ? 'video' : 'ecrit'}` }, icone(type === 'video' ? 'video' : 'crayon', 14), libelleFormat(type));

function icone(nom, taille = 18) {
  const svg = document.createElementNS(NS_SVG, 'svg');
  const attributs = {
    viewBox: '0 0 24 24', width: taille, height: taille, fill: 'none', stroke: 'currentColor',
    'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', focusable: 'false', class: 'icone',
  };
  for (const [cle, valeur] of Object.entries(attributs)) svg.setAttribute(cle, String(valeur));
  dimensionner(svg, taille);
  for (const trace of TRACES_ICONES[nom] || []) {
    const chemin = document.createElementNS(NS_SVG, 'path');
    chemin.setAttribute('d', trace);
    svg.append(chemin);
  }
  return svg;
}

const paragraphes = (texte) =>
  String(texte)
    .split(/\n\s*\n/)
    .map((bloc) => bloc.trim())
    .filter(Boolean)
    .map((bloc) => el('p', {}, bloc));

function afficherAlerte(conteneur, type, message) {
  if (!conteneur) return;
  conteneur.append(el('div', { class: `alerte alerte-${type}`, role: type === 'erreur' ? 'alert' : 'status' }, message));
}

function telechargerFichier(nom, contenu, type = 'application/json') {
  const url = URL.createObjectURL(contenu instanceof Blob ? contenu : new Blob([contenu], { type }));
  const lien = el('a', { href: url, download: nom, hidden: true });
  document.body.append(lien);
  lien.click();
  lien.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/* ---------- Scénarios ---------- */

// Valide un scénario (officiel ou importé). Renvoie { scenario } ou { erreur }.
function validerScenario(brut) {
  if (!brut || typeof brut !== 'object' || Array.isArray(brut)) return { erreur: 'ce n’est pas un objet JSON' };
  const texte = (v) => (typeof v === 'string' ? v.replace(/\r\n?/g, '\n').trim() : '');
  const langue = brut.langue === undefined || brut.langue === null || brut.langue === '' ? 'fr' : normaliserLangue(brut.langue);
  if (!langue) return { erreur: 'langue invalide (fr par défaut)' };
  const type = normaliserType(brut.type);
  if (!type) return { erreur: 'type manquant ou invalide (vidéo ou écrit)' };
  // Question personnelle : porte sur le vécu de la personne, sans rôle à jouer ni dilemme à analyser.
  const personnelle = brut.personnelle === true;
  const role = texte(brut.role ?? brut['rôle']);
  if (!role && !personnelle) return { erreur: 'rôle manquant' };
  if (role.length > LIMITES_SCENARIO.role) return { erreur: `rôle trop long (${LIMITES_SCENARIO.role} caractères au maximum)` };
  const description = texte(brut.description);
  if (!description) return { erreur: 'description manquante' };
  if (description.length > LIMITES_SCENARIO.description) {
    return { erreur: `description trop longue (${formatNombre(LIMITES_SCENARIO.description)} caractères au maximum)` };
  }
  const questions = Array.isArray(brut.questions) ? brut.questions.map(texte) : [];
  if (questions.length !== 2 || questions.some((q) => !q)) return { erreur: 'il faut exactement deux questions' };
  if (questions.some((q) => q.length > LIMITES_SCENARIO.question)) {
    return { erreur: `question trop longue (${LIMITES_SCENARIO.question} caractères au maximum)` };
  }
  const titre = texte(brut.titre);
  if (titre.length > LIMITES_SCENARIO.titre) return { erreur: `titre trop long (${LIMITES_SCENARIO.titre} caractères au maximum)` };
  const competences = [
    ...new Set((Array.isArray(brut.competences) ? brut.competences : []).map(normaliserCompetence).filter(Boolean)),
  ].slice(0, LIMITES_SCENARIO.competences);
  const id = typeof brut.id === 'string' && /^[\p{L}\p{N}_-]{1,80}$/u.test(brut.id) ? brut.id : null;
  // Mois (AAAA-MM) à partir duquel un scénario officiel peut être tiré comme question du jour.
  const depuis = typeof brut.depuis === 'string' && /^\d{4}-\d{2}$/.test(brut.depuis) ? brut.depuis : null;
  return { scenario: { id, titre: titre || null, langue, type, role, description, questions, competences, depuis, personnelle } };
}

const titreScenario = (s) => s.titre || `${s.description.split(/\s+/).slice(0, 7).join(' ')}…`;

// Longueur de la mise en situation, d'après le nombre de mots de la description.
function longueurScenario(s) {
  const n = compterMots(s?.description || '');
  if (n <= 50) return 'courte';
  return n < 105 ? 'moyenne' : 'longue';
}

let cacheScenarios = null;

// Scénarios officiels, intégrés au fichier : le site fonctionne sans serveur ni Internet.
function scenariosOfficiels() {
  if (!cacheScenarios) {
    cacheScenarios = DONNEES_SCENARIOS
      .map((brut) => validerScenario(brut).scenario)
      .filter((s) => s && s.id)
      .map((s) => ({ ...s, source: 'original', origine: 'officiel' }))
      // Ordre stable, indépendant de l'ordre du fichier : la question du jour en dépend.
      .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  }
  return cacheScenarios;
}

let cachePersonnelles = null;

// Questions personnelles de la pratique (interrupteur « Questions personnelles ») : jamais dans la question du jour.
function questionsPersonnelles() {
  if (!cachePersonnelles) {
    cachePersonnelles = DONNEES_PERSONNELLES
      .map((brut) => validerScenario({ ...brut, personnelle: true }).scenario)
      .filter((s) => s && s.id)
      .map((s) => ({ ...s, source: 'original', origine: 'officiel' }));
  }
  return cachePersonnelles;
}

// Scénarios importés par la personne qui utilise le site.
function scenariosPersonnels() {
  const liste = stockage.lire('scenarios-perso', []);
  if (!Array.isArray(liste)) return [];
  return liste
    .map((brut) => {
      const { scenario } = validerScenario(brut);
      return scenario && typeof brut.id === 'string' ? { ...scenario, id: brut.id, source: 'personnel', origine: 'personnel' } : null;
    })
    .filter(Boolean);
}

const instantaneScenario = (s) => ({
  id: s.id, titre: s.titre, langue: s.langue, type: s.type, role: s.role,
  description: s.description, questions: s.questions, competences: s.competences, origine: s.origine,
  ...(s.personnelle ? { personnelle: true } : {}),
});

/* ---------- Historique des réponses ---------- */

const tentativeValide = (t) => Boolean(
  t && typeof t.id === 'string' && Array.isArray(t.reponses) && t.reponses.length === 2 &&
    t.scenario && Array.isArray(t.scenario.questions),
);

const historique = {
  lister() {
    const liste = stockage.lire('historique', []);
    return Array.isArray(liste) ? liste.filter(tentativeValide) : [];
  },
  ajouter(tentative) {
    let liste = [...this.lister(), tentative].slice(-MAX_HISTORIQUE);
    // En cas de quota dépassé, on retire les plus anciennes réponses.
    while (!stockage.ecrire('historique', liste) && liste.length > 1) liste = liste.slice(Math.ceil(liste.length / 4));
    serieJours.noter(jourDe(tentative.date));
    signaler('historique', { tentative });
  },
  effacer() {
    stockage.supprimer('historique');
    signaler('historique', { efface: true });
  },
  trouver(id) {
    return id ? this.lister().find((t) => t.id === id) || null : null;
  },
};

/* ---------- Série de jours (la flamme) ---------- */

// Un jour compte dans la série dès qu'une réponse y est enregistrée (question du jour ou pratique), heure du Québec.
// Les jours sont aussi gardés à part de l'historique, qui est limité aux 200 dernières réponses.
const serieJours = {
  jours() {
    const ensemble = new Set();
    const stockes = stockage.lire('jours-actifs', []);
    if (Array.isArray(stockes)) {
      for (const jour of stockes) if (typeof jour === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(jour)) ensemble.add(jour);
    }
    for (const t of historique.lister()) {
      const instant = Date.parse(t.date);
      if (!Number.isNaN(instant)) ensemble.add(jourDe(instant));
    }
    return ensemble;
  },
  noter(jour) {
    const liste = stockage.lire('jours-actifs', []);
    const ensemble = new Set(Array.isArray(liste) ? liste : []);
    if (ensemble.has(jour)) return;
    ensemble.add(jour);
    stockage.ecrire('jours-actifs', [...ensemble].sort().slice(-2000));
  },
  fusionner(liste) {
    if (!Array.isArray(liste)) return 0;
    const avant = this.jours();
    const nouveaux = liste.filter((j) => typeof j === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(j) && !avant.has(j));
    const stockes = stockage.lire('jours-actifs', []);
    stockage.ecrire('jours-actifs', [...new Set([...(Array.isArray(stockes) ? stockes : []), ...nouveaux])].sort().slice(-2000));
    return nouveaux.length;
  },
  calculer(aujourdhui = dateDuJour()) {
    const jours = this.jours();
    const faitAujourdhui = jours.has(aujourdhui);
    const depart = faitAujourdhui ? aujourdhui : jours.has(decalerJour(aujourdhui, -1)) ? decalerJour(aujourdhui, -1) : null;
    let actuelle = 0;
    for (let jour = depart; jour && jours.has(jour); jour = decalerJour(jour, -1)) actuelle += 1;
    let record = 0;
    let courante = 0;
    let precedent = null;
    for (const jour of [...jours].filter((j) => j <= aujourdhui).sort()) {
      courante = precedent && decalerJour(precedent, 1) === jour ? courante + 1 : 1;
      record = Math.max(record, courante);
      precedent = jour;
    }
    const etat = faitAujourdhui ? 'allumee' : actuelle > 0 ? 'attente' : 'eteinte';
    return { actuelle, record, etat, faitAujourdhui, total: [...jours].filter((j) => j <= aujourdhui).length, jours, aujourdhui };
  },
};

const libelleSerie = (n) => pluriel(n, 'jour de suite', 'jours de suite');

function texteEtatSerie(serie) {
  if (serie.etat === 'allumee') return 'Ta flamme est allumée pour aujourd’hui. Reviens demain pour la garder.';
  if (serie.etat === 'attente') return 'Réponds à une question aujourd’hui pour garder ta flamme : elle s’éteint à minuit, heure du Québec.';
  return serie.record > 0
    ? 'Ta flamme s’est éteinte. Réponds à une question pour la rallumer.'
    : 'Réponds à ta première question pour allumer ta flamme.';
}

function formatTempsTentative(t) {
  if (!Array.isArray(t.temps) || !t.temps.length) return '—';
  if (t.temps.length === 2) {
    return t.temps.map((x, i) => `Q${i + 1} ${formatMinuteur(x.utilise)} sur ${formatMinuteur(x.alloue)}`).join(' · ');
  }
  return `${formatMinuteur(t.temps[0].utilise)} sur ${formatMinuteur(t.temps[0].alloue)}`;
}

const totalMots = (t) => (Array.isArray(t.mots) ? t.mots[0] + t.mots[1] : t.reponses.reduce((s, r) => s + compterMots(r), 0));

/* ---------- Texte à coller dans Claude pour la correction ---------- */

const CONSIGNES_CORRECTION = [
  'Tu es un évaluateur expérimenté de tests de jugement situationnel de type Casper. Corrige ma réponse ci-dessous pour m’aider à m’entraîner. Ta note est une estimation pédagogique, jamais une note officielle.',
  '',
  'Critères :',
  '- Reconnaître les perspectives de toutes les personnes concernées, sans présumer de leurs intentions.',
  '- Nommer clairement le problème central et traiter d’abord le plus urgent, souvent la sécurité d’une personne vulnérable.',
  '- Proposer une action concrète, réaliste, sécuritaire et proportionnée, souvent par étapes : s’informer avant de juger, agir, puis s’adresser à la bonne personne au besoin.',
  '- Expliquer le raisonnement (principes éthiques ou professionnels, conséquences, priorités), avec au besoin des possibilités « si… alors… ».',
  '- Communiquer clairement et avec respect.',
  '- Ne pas pénaliser la longueur, l’orthographe ni la mise en forme : seules comptent les idées et la qualité du raisonnement. Les deux questions comptent; une question sans réponse fait baisser la note.',
  '',
  'Réponds en français, en me tutoyant, avec :',
  '1. une note estimée de 1 à 9, prudente (une réponse moyenne vaut 4 ou 5), et le quartile correspondant (1 à 3 : Q1; 4 ou 5 : Q2; 6 ou 7 : Q3; 8 ou 9 : Q4);',
  '2. de trois à cinq compétences évaluées (faible, moyen ou solide), parmi : collaboration, communication, empathie, équité, éthique, motivation, résolution de problèmes, professionnalisme, résilience, conscience de soi;',
  '3. ce qui est bon;',
  '4. ce qui est à améliorer, avec une courte citation exacte de ma réponse et une piste concrète;',
  '5. une structure suggérée en 3 ou 4 étapes, sans rédiger de réponse modèle complète;',
  '6. les pièges évités ou présents.',
].join('\n');

const CONSIGNES_PERSONNELLES = 'Attention aux questions personnelles (indiquées ci-dessous) : elles portent sur mon vécu, pas sur un dilemme à résoudre. Évalue plutôt si je donne un exemple précis et crédible, si j’explique mon rôle et mes gestes concrets, si je porte un regard honnête sur moi-même, y compris sur mes torts, et si je dis ce que j’en ai appris et comment je l’applique aujourd’hui.';

const estDictee = (t) => Array.isArray(t?.dictee) && t.dictee.some(Boolean);

function blocScenarioTexte(s, type, numero = null, dictee = false) {
  const maniere = dictee ? 'j’ai répondu à voix haute et ma réponse a été transcrite automatiquement' : 'j’ai tapé ce que je dirais à l’oral';
  const nature = s.personnelle ? 'QUESTION PERSONNELLE' : 'MISE EN SITUATION';
  const lignes = [
    `=== ${nature}${numero ? ` ${numero}` : ''} ===`,
    `Format : ${type === 'video'
      ? `réponse vidéo simulée (2 questions, une à la fois, 1 minute par réponse; ${maniere})`
      : `réponse écrite (2 questions affichées ensemble, 3 min 30 pour les deux réponses${dictee ? '; réponse dictée au micro et transcrite automatiquement' : ''})`}`,
  ];
  if (s.titre) lignes.push(`Titre : ${s.titre}`);
  if (s.role) lignes.push(`Rôle : ${s.role}`);
  lignes.push(`${s.personnelle ? 'Mise en contexte' : 'Description'} : ${s.description}`);
  if (s.competences?.length) lignes.push(`Compétences ciblées : ${s.competences.join(', ')}`);
  return lignes.join('\n');
}

function blocReponsesTexte(t, etiquette = null) {
  const lignes = etiquette ? [`--- ${etiquette} ---`] : [];
  t.scenario.questions.forEach((question, i) => {
    const transcrite = t.dictee?.[i] ? ' (dictée au micro, transcription automatique)' : '';
    lignes.push(`Question ${i + 1} : ${question}`, `Ma réponse${transcrite} : ${t.reponses[i]?.trim() || '(aucune réponse)'}`, '');
  });
  lignes.push(`Temps utilisé : ${formatTempsTentative(t)}`);
  return lignes.join('\n');
}

// mode : « une » (une réponse), « serie » (plusieurs mises en situation) ou « comparaison » (deux versions).
function texteCorrection(tentatives, { consignes = true, mode = 'une' } = {}) {
  const parties = [];
  if (consignes) {
    parties.push(CONSIGNES_CORRECTION);
    if (tentatives.some((x) => x.scenario?.personnelle)) parties.push(CONSIGNES_PERSONNELLES);
    if (tentatives.some(estDictee)) {
      parties.push('Certaines réponses ont été dictées au micro et transcrites automatiquement : ne tiens pas compte des erreurs de transcription ni de la ponctuation, et évalue les idées comme pour une réponse orale.');
    }
    if (mode === 'serie' && tentatives.length > 1) {
      parties.push(`Il y a ${tentatives.length} mises en situation ci-dessous. Corrige chacune séparément avec les mêmes critères, puis termine par un bilan : mes forces et les 2 ou 3 compétences à travailler en priorité.`);
    }
    if (mode === 'comparaison') {
      parties.push('Voici deux versions de ma réponse à la même mise en situation. Corrige la nouvelle version, puis compare-la à la précédente : ce qui s’est amélioré, ce qui s’est perdu et laquelle est la meilleure.');
    }
  }
  if (mode === 'comparaison') {
    const [avant, apres] = tentatives;
    parties.push(blocScenarioTexte(apres.scenario, apres.type, null, estDictee(apres)), blocReponsesTexte(avant, 'VERSION PRÉCÉDENTE'), blocReponsesTexte(apres, 'NOUVELLE VERSION'));
  } else {
    tentatives.forEach((t, i) => {
      parties.push(`${blocScenarioTexte(t.scenario, t.type, tentatives.length > 1 ? i + 1 : null, estDictee(t))}\n\n${blocReponsesTexte(t)}`);
    });
  }
  return parties.join('\n\n');
}

async function copierTexte(texte) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(texte);
      return true;
    }
  } catch {
    /* méthode de secours ci-dessous */
  }
  const actif = document.activeElement;
  const zone = el('textarea', { class: 'visuellement-cache', 'aria-hidden': 'true', tabindex: '-1' });
  zone.value = texte;
  document.body.append(zone);
  zone.select();
  let reussi = false;
  try {
    reussi = document.execCommand('copy');
  } catch {
    reussi = false;
  }
  zone.remove();
  if (actif && typeof actif.focus === 'function') actif.focus();
  return reussi;
}

// Bloc « Copier pour la correction » : bouton, option des consignes, aperçu du texte.
function blocCopie(obtenirTentatives, { mode = 'une', libelle = 'Copier pour la correction' } = {}) {
  const uid = nouvelId('copie');
  const caseConsignes = el('input', { type: 'checkbox', id: `${uid}-consignes` });
  caseConsignes.checked = preferences.lire().consignesCopie !== false;
  const statut = el('p', { class: 'statut-copie', role: 'status' });
  const apercu = el('textarea', { class: 'apercu-copie', id: `${uid}-apercu`, rows: 10, readonly: true });
  const mettreAJour = () => {
    apercu.value = texteCorrection(obtenirTentatives(), { consignes: caseConsignes.checked, mode });
  };
  const details = el('details', { class: 'details-copie' },
    el('summary', {}, 'Voir le texte qui sera copié'),
    el('label', { class: 'visuellement-cache', for: `${uid}-apercu` }, 'Texte à coller dans Claude'),
    apercu);
  caseConsignes.addEventListener('change', () => {
    preferences.modifier({ consignesCopie: caseConsignes.checked });
    mettreAJour();
  });
  const bouton = el('button', {
    type: 'button',
    class: 'bouton bouton-principal',
    onclick: async () => {
      mettreAJour();
      const reussi = await copierTexte(apercu.value);
      statut.textContent = reussi
        ? 'Copié. Colle-le dans une conversation avec Claude (Ctrl+V sur Windows, Cmd+V sur Mac) pour obtenir ta correction.'
        : 'La copie automatique n’a pas fonctionné : sélectionne le texte ci-dessous et copie-le.';
      statut.classList.toggle('reussi', reussi);
      if (!reussi) {
        details.open = true;
        apercu.focus();
        apercu.select();
      }
    },
  }, icone('copier'), libelle);
  mettreAJour();
  return el('div', { class: 'bloc-copie' },
    el('div', { class: 'groupe-boutons' }, bouton),
    statut,
    el('p', { class: 'option-copie' }, el('label', { class: 'case', for: `${uid}-consignes` }, caseConsignes,
      el('span', {}, 'Inclure les consignes de correction (décoche si ta conversation avec Claude les contient déjà)'))),
    details);
}

/* ---------- Comparaison de deux versions ---------- */

function vueComparaison(avant, apres, idTitre) {
  const ligne = (critere, a, b) => el('tr', {}, el('th', { scope: 'row' }, critere), el('td', { class: 'nombre' }, a), el('td', { class: 'nombre' }, b));
  const motsDe = (t) => (Array.isArray(t.mots) ? `${t.mots[0]} + ${t.mots[1]}` : String(totalMots(t)));
  const blocTexte = (titre, tentative) => el('div', {},
    el('h4', {}, titre),
    tentative.scenario.questions.map((q, i) => [
      el('p', {}, el('strong', {}, `Question ${i + 1}`)),
      el('p', {}, tentative.reponses[i]?.trim() ? tentative.reponses[i] : '(sans réponse)'),
    ]));
  return el('section', { class: 'comparaison', 'aria-labelledby': idTitre },
    el('h3', { id: idTitre, tabindex: '-1' }, 'Comparaison avec ta version précédente'),
    el('div', { class: 'tableau-defilant' },
      el('table', { class: 'donnees' },
        el('caption', { class: 'visuellement-cache' }, 'Version précédente et nouvelle version'),
        el('thead', {}, el('tr', {},
          el('th', { scope: 'col' }, 'Critère'),
          el('th', { scope: 'col' }, 'Version précédente'),
          el('th', { scope: 'col' }, 'Nouvelle version'))),
        el('tbody', {},
          ligne('Mots (Q1 + Q2)', motsDe(avant), motsDe(apres)),
          ligne('Temps utilisé', formatTempsTentative(avant), formatTempsTentative(apres))))),
    el('details', { open: true },
      el('summary', {}, 'Les deux textes côte à côte'),
      el('div', { class: 'textes-comparaison' },
        blocTexte(`Version précédente (${formatDateHeure(avant.date)})`, avant),
        blocTexte(`Nouvelle version (${formatDateHeure(apres.date)})`, apres))),
    blocCopie(() => [avant, apres], { mode: 'comparaison', libelle: 'Copier les deux versions pour la correction' }));
}

/* ---------- Voix : dictée au micro et enregistrement de la réponse ---------- */

const ReconnaissanceVocale = window.SpeechRecognition || window.webkitSpeechRecognition || null;
const peutEnregistrer = () => Boolean(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);
const AIDE_DICTEE_SYSTEME = 'Solution de rechange : la dictée de ton ordinateur. Clique dans la zone de réponse, puis appuie sur Windows + H (Windows), ou sur la touche Micro du clavier ou Édition > Démarrer la dictée (Mac).';
const ERREURS_DICTEE = {
  'not-allowed': 'Le navigateur a refusé l’accès au micro pour la dictée.',
  'service-not-allowed': 'Le navigateur ne permet pas la dictée sur cette page.',
  'audio-capture': 'Aucun micro n’est disponible : vérifie qu’il est branché et qu’aucune autre application ne l’utilise.',
  network: 'La dictée du navigateur a besoin d’Internet, et la connexion a échoué.',
  'language-not-supported': 'Ce navigateur n’offre pas la dictée en français.',
};
const ERREURS_MEDIA = {
  NotAllowedError: 'Accès à la caméra et au micro refusé. Autorise-les pour ce site dans ton navigateur, puis réessaie.',
  NotFoundError: 'Aucune caméra ni aucun micro n’a été détecté.',
  NotReadableError: 'La caméra ou le micro est déjà utilisé par une autre application (Zoom, Teams…).',
  Indisponible: 'Ce navigateur ne permet pas d’enregistrer ici. Utilise Chrome ou Edge.',
};

// Dictée : reconnaissance vocale du navigateur, en continu, relancée automatiquement après un silence.
class Dictee {
  constructor({ surFinal, surProvisoire, surEtat }) {
    this.surFinal = surFinal;
    this.surProvisoire = surProvisoire;
    this.surEtat = surEtat; // états : connexion, ecoute, pause, arret, erreur
    this.reco = null;
    this.voulue = false;
    this.relanceVoulue = false;
    this.provisoire = '';
    this.relances = [];
    this.minuterie = null;
  }

  demarrer() {
    if (!ReconnaissanceVocale) {
      this.surEtat('erreur', 'Ce navigateur n’offre pas la dictée intégrée : elle fonctionne dans Chrome et Edge.');
      return;
    }
    if (this.voulue) return;
    this.voulue = true;
    this.relances = [];
    this.dejaEcoute = false;
    if (!this.reco) this.lancer();
  }

  lancer() {
    const reco = new ReconnaissanceVocale();
    reco.lang = 'fr-CA';
    reco.continuous = true;
    reco.interimResults = true;
    reco.maxAlternatives = 1;
    reco.onstart = () => {
      if (reco !== this.reco) return;
      this.dejaEcoute = true;
      this.surEtat('ecoute');
    };
    reco.onresult = (evenement) => this.surResultat(reco, evenement);
    reco.onerror = (evenement) => this.surErreur(reco, evenement);
    reco.onend = () => this.surFin(reco);
    this.reco = reco;
    if (!this.dejaEcoute) this.surEtat('connexion');
    try {
      reco.start();
    } catch {
      this.reco = null;
      this.voulue = false;
      this.surEtat('erreur', 'La dictée n’a pas pu démarrer.');
    }
  }

  surResultat(reco, evenement) {
    if (reco !== this.reco) return;
    let provisoire = '';
    for (let i = evenement.resultIndex; i < evenement.results.length; i += 1) {
      const resultat = evenement.results[i];
      const texte = resultat[0]?.transcript || '';
      if (resultat.isFinal) this.surFinal(texte);
      else provisoire += texte;
    }
    this.provisoire = provisoire.trim();
    this.surProvisoire(this.provisoire);
  }

  surErreur(reco, evenement) {
    if (reco !== this.reco) return;
    if (evenement.error === 'no-speech' || evenement.error === 'aborted') return; // relance automatique à la fin
    this.voulue = false;
    this.surEtat('erreur', ERREURS_DICTEE[evenement.error] || 'La dictée s’est arrêtée de façon inattendue.');
  }

  surFin(reco) {
    if (reco !== this.reco) return;
    this.reco = null;
    this.provisoire = '';
    this.surProvisoire('');
    if (!this.voulue) return;
    if (this.relanceVoulue) {
      this.relanceVoulue = false;
    } else {
      // Le navigateur arrête l'écoute après un silence : on relance, sans boucler indéfiniment.
      const maintenant = Date.now();
      this.relances = this.relances.filter((instant) => maintenant - instant < 15000);
      if (this.relances.length >= 6) {
        this.voulue = false;
        this.surEtat('erreur', 'La dictée s’arrête sans cesse.');
        return;
      }
      this.relances.push(maintenant);
    }
    window.clearTimeout(this.minuterie);
    this.minuterie = window.setTimeout(() => {
      if (this.voulue && !this.reco) this.lancer();
    }, 120);
  }

  // Écrit le texte encore provisoire (pas encore confirmé par le navigateur).
  vider() {
    const texte = this.provisoire;
    this.provisoire = '';
    this.surProvisoire('');
    if (texte) this.surFinal(texte);
  }

  // Changement de zone de réponse : écrit le texte provisoire à l'ancienne place, puis repart à zéro.
  relancer() {
    if (!this.voulue) return;
    this.vider();
    if (!this.reco) return;
    this.relanceVoulue = true;
    try {
      this.reco.abort();
    } catch {
      this.relanceVoulue = false;
    }
  }

  arreter(etat = 'arret') {
    const avaitTexte = Boolean(this.provisoire);
    this.voulue = false;
    this.relanceVoulue = false;
    window.clearTimeout(this.minuterie);
    if (avaitTexte) this.vider();
    const reco = this.reco;
    this.reco = null;
    if (reco) {
      try {
        reco.abort();
      } catch {
        /* déjà arrêtée */
      }
    }
    this.surEtat(etat);
  }
}

// Enregistrement local (caméra et micro, ou micro seul) : rien n'est envoyé.
class Enregistreur {
  constructor() {
    this.flux = null;
    this.video = false;
    this.typeMime = '';
    this.recorder = null;
    this.enCours = null;
    this.segments = [];
    this.attentes = [];
    this.libere = false;
  }

  static choisirType(video) {
    const candidats = video
      ? ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4']
      : ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'];
    return candidats.find((type) => window.MediaRecorder?.isTypeSupported?.(type)) || '';
  }

  async ouvrir() {
    if (!peutEnregistrer()) throw Object.assign(new Error('indisponible'), { name: 'Indisponible' });
    const audio = { echoCancellation: true, noiseSuppression: true };
    try {
      this.flux = await navigator.mediaDevices.getUserMedia({ audio, video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } } });
    } catch (erreur) {
      if (erreur?.name !== 'NotFoundError' && erreur?.name !== 'OverconstrainedError') throw erreur;
      this.flux = await navigator.mediaDevices.getUserMedia({ audio }); // pas de caméra : micro seulement
    }
    if (this.libere) {
      this.fermer();
      return null;
    }
    this.video = this.flux.getVideoTracks().length > 0;
    this.typeMime = Enregistreur.choisirType(this.video);
    return this.flux;
  }

  demarrer(etiquette) {
    if (!this.flux || this.recorder || this.libere) return false;
    let recorder;
    try {
      recorder = new MediaRecorder(this.flux, this.typeMime ? { mimeType: this.typeMime } : {});
    } catch {
      return false;
    }
    const morceaux = [];
    const debut = performance.now();
    recorder.ondataavailable = (evenement) => {
      if (evenement.data && evenement.data.size) morceaux.push(evenement.data);
    };
    const fini = new Promise((resoudre) => {
      recorder.onstop = () => {
        const type = (recorder.mimeType || this.typeMime || (this.video ? 'video/webm' : 'audio/webm')).split(';')[0];
        const blob = new Blob(morceaux, { type });
        if (this.libere || !blob.size) {
          resoudre(null);
          return;
        }
        resoudre({ etiquette, blob, type, debut, video: this.video, url: URL.createObjectURL(blob), duree: (performance.now() - debut) / 1000 });
      };
    });
    try {
      recorder.start(1000);
    } catch {
      return false;
    }
    this.recorder = recorder;
    this.enCours = fini;
    return true;
  }

  async arreter() {
    const recorder = this.recorder;
    const fini = this.enCours;
    this.recorder = null;
    this.enCours = null;
    if (!recorder) return null;
    try {
      if (recorder.state !== 'inactive') recorder.stop();
    } catch {
      return null;
    }
    this.attentes.push(fini);
    const segment = await fini;
    if (segment && this.libere) {
      URL.revokeObjectURL(segment.url);
      return null;
    }
    if (segment) {
      this.segments.push(segment);
      this.segments.sort((a, b) => a.debut - b.debut);
    }
    return segment;
  }

  // Arrête l'enregistrement en cours et attend que tous les morceaux soient prêts.
  async terminer() {
    await this.arreter();
    await Promise.all(this.attentes);
    this.fermer();
  }

  fermer() {
    this.flux?.getTracks().forEach((piste) => piste.stop());
    this.flux = null;
  }

  liberer() {
    this.libere = true;
    if (this.recorder) {
      try {
        this.recorder.stop();
      } catch {
        /* déjà arrêté */
      }
      this.recorder = null;
    }
    this.fermer();
    for (const segment of this.segments) URL.revokeObjectURL(segment.url);
    this.segments = [];
  }
}

function nomFichierEnregistrement(titre, segment) {
  const morceau = (texte) => sansAccents(texte).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
  const extension = segment.type.includes('mp4') ? (segment.video ? 'mp4' : 'm4a') : 'webm';
  return `advent-of-casper-${dateDuJour()}-${morceau(titre)}-${morceau(segment.etiquette)}.${extension}`;
}

/* ---------- Composant d'exercice : réflexion, minuteur, voix, brouillon, fin de réponse ---------- */

function blocCelebration(apres, avant) {
  const nouveauRecord = apres.actuelle > 1 && apres.actuelle > avant.record;
  const palier = PALIERS_SERIE.includes(apres.actuelle);
  const details = [];
  if (palier) details.push(`Palier de ${pluriel(apres.actuelle, 'jour', 'jours')} atteint.`);
  if (nouveauRecord) details.push('Nouveau record personnel.');
  if (!details.length) details.push('Reviens demain pour la garder allumée.');
  return el('div', { class: `celebration ludique${palier || nouveauRecord ? ' palier' : ''}` },
    flamme('allumee', 40),
    el('p', {}, el('strong', {}, `Flamme allumée : ${libelleSerie(apres.actuelle)}.`), ' ', details.join(' ')));
}

class Exercice {
  // format : « ecrit » ou « video » pour imposer le format de réponse (question du jour); sinon celui du scénario.
  constructor({ racine, scenario, format = null, cleBrouillon, source, jour = null, surtitre = null, tentativeExistante = null, surEnregistrement = null }) {
    this.racine = racine;
    this.scenario = scenario;
    this.cleBrouillon = cleBrouillon;
    this.source = source;
    this.jour = jour;
    this.surtitre = surtitre;
    this.surEnregistrement = surEnregistrement;
    this.uid = `ex-${Math.random().toString(36).slice(2, 8)}`;
    this.format = format === 'video' || format === 'ecrit' ? format : scenario.type;
    this.video = this.format === 'video';
    this.durees = this.video ? DUREES.video : DUREES.ecrit;
    this.etat = 'pret'; // pret | lecture | en_cours | fini
    this.phase = 0; // vidéo : 0 = question 1, 1 = question 2
    this.ecoule = this.durees.map(() => 0);
    this.debutChrono = null;
    this.intervalle = null;
    this.intervalleReflexion = null;
    this.jalons = new Set();
    this.strict = preferences.lire().strict !== false;
    const voix = preferences.lire().voix?.[this.format] || {};
    this.optionsVoix = { dictee: voix.dictee === true, enregistrement: voix.enregistrement === true };
    this.dicte = [false, false];
    this.cibleEcrit = 0;
    this.dictee = null;
    this.etatDictee = null;
    this.testDictee = null;
    this.enregistreur = null;
    this.microAutorise = false;
    this.zoneEnregistrements = null;
    this.tentativeCourante = null;
    this.tentativePrecedente = null;
    this.derniereSauvegarde = 0;
    this.detruit = false;
    this.zoneSuite = null;

    this.construire();
    if (tentativeExistante) this.afficherTentative(tentativeExistante);
    else this.restaurerBrouillon();

    this.surQuitter = () => {
      if (this.etat === 'en_cours') this.enregistrerBrouillon();
    };
    this.surVisibilite = () => {
      if (document.visibilityState === 'hidden') this.surQuitter();
    };
    window.addEventListener('pagehide', this.surQuitter);
    document.addEventListener('visibilitychange', this.surVisibilite);
  }

  construire() {
    const s = this.scenario;
    const lang = s.langue === 'en' ? 'en' : null;
    const id = (suffixe) => `${this.uid}-${suffixe}`;

    this.caseStrict = el('input', { type: 'checkbox', id: id('strict') });
    this.caseStrict.checked = this.strict;
    this.caseStrict.addEventListener('change', () => {
      this.strict = this.caseStrict.checked;
      preferences.modifier({ strict: this.strict });
    });

    this.btnCommencer = el('button', { type: 'button', class: 'bouton bouton-principal bouton-grand', onclick: () => this.commencer() }, 'Commencer');
    this.zoneDepart = el('div', { class: 'groupe-boutons' }, this.btnCommencer);
    this.btnQuestions = el('button', { type: 'button', class: 'bouton bouton-principal', onclick: () => this.demarrer() }, 'Afficher les questions maintenant');
    this.reflexionTemps = el('span', { class: 'temps' }, formatMinuteur(DUREE_REFLEXION));
    this.reflexionBarre = el('span', { class: 'barre-temps-remplissage' });
    this.reflexion = el('div', { class: 'minuteur minuteur-reflexion', role: 'timer', 'aria-label': 'Réflexion' }, icone('horloge', 22), this.reflexionTemps,
      el('span', { class: 'libelle-minuteur' }, 'Réflexion facultative · les questions s’afficheront automatiquement'),
      el('span', { class: 'barre-temps', 'aria-hidden': 'true' }, this.reflexionBarre));
    this.zoneLecture = el('div', { class: 'zone-lecture', hidden: true }, this.reflexion, el('div', { class: 'groupe-boutons' }, this.btnQuestions));
    this.infoBrouillon = el('p', { class: 'alerte alerte-info info-brouillon', hidden: true });

    this.minuteurTemps = el('span', { class: 'temps' }, formatMinuteur(this.durees[0]));
    this.minuteurLibelle = el('span', { class: 'libelle-minuteur' });
    this.minuteurBarre = el('span', { class: 'barre-temps-remplissage' });
    this.minuteur = el('div', { class: 'minuteur', role: 'timer', 'aria-label': 'Minuteur' }, icone('horloge', 22), this.minuteurTemps, this.minuteurLibelle,
      el('span', { class: 'barre-temps', 'aria-hidden': 'true' }, this.minuteurBarre));

    this.q = s.questions.map((texte, i) => {
      const zone = el('textarea', {
        class: 'reponse', id: id(`r${i}`), name: `reponse-${i + 1}`, rows: 7, spellcheck: 'true', lang: s.langue,
        'aria-describedby': id(`c${i}`),
      });
      zone.maxLength = MAX_CARACTERES_REPONSE;
      zone.addEventListener('input', () => this.surSaisie());
      zone.addEventListener('focus', () => this.surFocusZone(i));
      for (const type of ['paste', 'drop']) {
        zone.addEventListener(type, (evenement) => {
          if (!this.strict) return;
          evenement.preventDefault();
          this.afficherErreur('Le copier-coller est désactivé en mode strict, comme dans le test : tape ta réponse.');
        });
      }
      const compteur = el('p', { class: 'compteur', id: id(`c${i}`) });
      const bloc = el('div', { class: 'question' },
        el('label', { for: id(`r${i}`) },
          el('span', { class: 'numero-question' }, `Question ${i + 1}`),
          el('span', { class: 'texte-question', lang }, texte)),
        zone, compteur);
      return { bloc, zone, compteur };
    });

    this.btnSuivante = el('button', { type: 'button', class: 'bouton bouton-principal', onclick: () => this.terminerPhase(false) }, 'Passer à la question 2', icone('fleche'));
    this.btnTerminer = el('button', { type: 'button', class: 'bouton bouton-principal', onclick: () => this.terminer(false) }, icone('coche'), 'Terminer');
    this.btnRecommencer = el('button', { type: 'button', class: 'bouton', onclick: () => this.recommencer() }, icone('recommencer'), 'Recommencer');
    this.zoneActions = el('div', { class: 'groupe-boutons' }, this.btnSuivante, this.btnTerminer, this.btnRecommencer);
    this.erreur = el('div', { class: 'alerte alerte-erreur', role: 'alert' });
    this.statutBrouillon = el('p', { class: 'statut-brouillon' });

    this.construireVoix(id);

    this.zoneQuestions = el('div', { class: 'zone-questions', hidden: true },
      this.minuteur, this.q.map((q) => q.bloc), this.erreur, this.zoneActions, this.statutBrouillon);
    this.annonce = el('div', { class: 'visuellement-cache', 'aria-live': 'polite' });
    this.resultat = el('div', { class: 'resultat' });

    const longueur = longueurScenario(s);
    const badges = el('ul', { class: 'badges', 'aria-label': 'Caractéristiques du scénario' },
      badgeFormat(this.format, 'li'),
      s.personnelle
        ? el('li', { class: 'badge badge-personnelle' }, icone('personne', 14), 'Question personnelle')
        : el('li', { class: `badge badge-longueur longueur-${longueur}` }, el('span', { class: 'jauge-longueur', 'aria-hidden': 'true' }, el('span'), el('span'), el('span')),
          `Mise en situation ${LONGUEURS[longueur]}`),
      s.langue === 'en' ? el('li', { class: 'badge' }, 'Anglais') : null,
      s.competences.map((c) => el('li', { class: 'badge' }, majuscule(c))),
      s.origine === 'personnel' ? el('li', { class: 'badge' }, 'Scénario importé') : null);

    // Avant de commencer : l'essentiel du déroulement et le bouton d'abord, les options à côté ou dessous.
    this.nomCache = s.personnelle ? 'Question personnelle' : 'Mise en situation';
    const faits = [
      ['2 questions', this.video ? 'une à la fois' : 'affichées ensemble'],
      this.video ? ['1 minute', 'par réponse'] : ['3 min 30', 'pour les deux réponses'],
      ['30 s', 'de réflexion avant, si tu veux'],
    ];
    const consignes = [
      s.personnelle
        ? 'Pars d’un exemple vécu et précis : ce qui s’est passé, ce que tu as fait et ce que tu en retiens.'
        : 'La mise en situation reste cachée jusqu’à ce que tu cliques sur Commencer, comme dans le test.',
      this.video ? 'Réponds à voix haute avec la dictée, ou tape l’essentiel de ce que tu dirais devant la caméra.' : null,
      'À la fin, un bouton copie ta réponse pour la faire corriger par Claude.',
    ].filter(Boolean).join(' ');
    this.titre = el('h2', { id: id('titre'), tabindex: '-1' }, this.nomCache);
    this.zoneScenario = el('div', { class: 'zone-scenario', hidden: true },
      s.role ? el('p', { class: 'role', lang }, el('span', { lang: 'fr' }, 'Ton rôle : '), s.role) : null,
      el('div', { class: 'scenario-texte', lang },
        s.type === 'video' && !s.personnelle ? el('p', { class: 'etiquette-video', lang: 'fr' }, icone('video'), 'Vidéo à imaginer (1 à 2 minutes)') : null,
        paragraphes(s.description)));
    this.depart = el('div', { class: 'depart' },
      el('ul', { class: 'faits', 'aria-label': 'Déroulement' }, faits.map(([chiffre, detail]) => el('li', {}, el('strong', {}, chiffre), ' ', detail))),
      el('p', { class: 'consignes' }, consignes),
      this.zoneDepart);
    this.preparation = el('div', { class: 'preparation' },
      this.depart,
      el('div', { class: 'options-depart' },
        el('p', {}, el('label', { class: 'case', for: id('strict') }, this.caseStrict,
          el('span', {}, el('strong', {}, 'Mode strict. '), 'Comme dans le test, la saisie se verrouille à la fin du temps et le copier-coller est désactivé.'))),
        this.optionsVoixZone));
    this.corps = el('div', { class: 'ex-corps' },
      this.zoneScenario,
      el('div', { class: 'ex-action' },
        this.infoBrouillon,
        this.zoneLecture,
        this.preparation,
        this.zoneVoix,
        this.zoneQuestions));

    this.article = el('article', { class: `exercice format-${this.format}${s.personnelle ? ' personnelle' : ''}`, 'aria-labelledby': id('titre') },
      this.surtitre ? el('p', { class: 'surtitre' }, this.surtitre) : null,
      badges,
      this.titre,
      this.corps,
      this.annonce,
      this.resultat);
    this.racine.replaceChildren(this.article);
    this.mettreAJourCompteurs();
  }

  // Options « Répondre à voix haute » et panneau affiché pendant la réponse.
  construireVoix(id) {
    this.caseDictee = el('input', { type: 'checkbox', id: id('dictee') });
    this.caseDictee.checked = this.optionsVoix.dictee;
    this.caseEnregistrement = el('input', { type: 'checkbox', id: id('enregistrement') });
    this.caseEnregistrement.checked = this.optionsVoix.enregistrement;
    const memoriser = () => {
      this.optionsVoix = { dictee: this.caseDictee.checked, enregistrement: this.caseEnregistrement.checked };
      preferences.modifier({ voix: { ...(preferences.lire().voix || {}), [this.format]: this.optionsVoix } });
      if (!this.optionsVoix.enregistrement && this.enregistreur) {
        this.enregistreur.liberer();
        this.enregistreur = null;
        this.voixApercu.srcObject = null;
      }
      if (this.etat === 'lecture') this.preparerVoix();
      this.majVoix();
    };
    this.caseDictee.addEventListener('change', memoriser);
    this.caseEnregistrement.addEventListener('change', memoriser);
    this.texteTest = el('span', {}, 'Tester la dictée');
    this.btnTesterDictee = el('button', { type: 'button', class: 'bouton bouton-petit', onclick: () => this.testerDictee() }, icone('micro', 16), this.texteTest);
    this.etatTest = el('p', { class: 'etat-test', role: 'status' });
    this.provisoireTest = el('p', { class: 'dictee-provisoire', 'aria-hidden': 'true' });
    this.optionsVoixZone = el('fieldset', { class: 'options-voix' },
      el('legend', {}, icone('micro', 18), 'Répondre à voix haute (facultatif)'),
      el('div', { class: 'option-voix' },
        el('label', { class: 'case', for: id('dictee') }, this.caseDictee,
          el('span', {}, el('strong', {}, 'Dicter mes réponses au micro. '), 'Ce que tu dis s’écrit dans la zone de réponse.')),
        el('div', { class: 'groupe-boutons' }, this.btnTesterDictee),
        this.etatTest,
        this.provisoireTest),
      el('div', { class: 'option-voix' },
        el('label', { class: 'case', for: id('enregistrement') }, this.caseEnregistrement,
          el('span', {}, el('strong', {}, 'M’enregistrer avec la caméra et le micro. '), 'Tu te revois à la fin.'))),
      el('details', { class: 'details-voix' },
        el('summary', {}, 'À savoir avant d’utiliser le micro'),
        el('ul', {},
          el('li', {}, 'La dictée utilise la reconnaissance vocale de Chrome ou d’Edge : ta voix est envoyée aux serveurs de Google ou de Microsoft pour être transcrite, ce qui demande une connexion Internet.'),
          el('li', {}, 'Pour la correction, c’est la transcription écrite qui est copiée : Claude travaille à partir du texte. Tu peux corriger la transcription au clavier avant de terminer.'),
          el('li', {}, 'L’enregistrement reste sur ton ordinateur : rien n’est envoyé. Il disparaît quand tu passes à une autre question ou fermes la page, sauf si tu le télécharges.'),
          el('li', {}, AIDE_DICTEE_SYSTEME))));

    this.voixApercu = el('video', { class: 'voix-apercu', playsinline: true, autoplay: true, 'aria-hidden': 'true', hidden: true });
    this.voixApercu.muted = true;
    this.voyantEnregistrement = el('span', { class: 'voyant', 'aria-hidden': 'true' });
    this.texteEnregistrement = el('span');
    this.ligneEnregistrement = el('p', { class: 'voix-ligne' }, this.voyantEnregistrement, this.texteEnregistrement);
    this.voyantDictee = el('span', { class: 'voyant', 'aria-hidden': 'true' });
    this.texteDictee = el('span');
    this.ligneDictee = el('p', { class: 'voix-ligne', role: 'status' }, this.voyantDictee, this.texteDictee);
    this.texteBtnDictee = el('span', {}, 'Mettre la dictée en pause');
    this.btnDictee = el('button', { type: 'button', class: 'bouton bouton-petit', onclick: () => this.basculerDictee() }, icone('micro', 16), this.texteBtnDictee);
    this.provisoireDictee = el('p', { class: 'dictee-provisoire', 'aria-hidden': 'true' });
    this.aideDictee = el('p', { class: 'aide aide-dictee' });
    this.messageVoix = el('p', { class: 'alerte alerte-avert message-voix' });
    this.zoneVoix = el('div', { class: 'zone-voix', hidden: true },
      this.voixApercu,
      el('div', { class: 'voix-infos' },
        this.ligneEnregistrement,
        this.ligneDictee,
        this.provisoireDictee,
        el('div', { class: 'groupe-boutons' }, this.btnDictee),
        this.aideDictee,
        this.messageVoix));
  }

  /* --- États et affichage --- */

  rafraichir() {
    const e = this.etat;
    const enCours = e === 'en_cours';
    const cache = e === 'pret';
    this.preparation.hidden = e !== 'pret' && e !== 'lecture';
    this.preparation.classList.toggle('sans-depart', e !== 'pret');
    this.depart.hidden = e !== 'pret';
    this.zoneLecture.hidden = e !== 'lecture';
    this.zoneScenario.hidden = cache;
    this.corps.classList.toggle('cote-a-cote', !cache);
    this.article.classList.toggle('en-reponse', enCours || e === 'lecture');
    this.titre.textContent = cache ? this.nomCache : titreScenario(this.scenario);
    if (cache) this.titre.removeAttribute('lang');
    else if (this.scenario.langue === 'en') this.titre.setAttribute('lang', 'en');
    this.zoneQuestions.hidden = e === 'pret' || e === 'lecture';
    this.caseStrict.disabled = e !== 'pret' && e !== 'lecture';
    this.minuteur.classList.toggle('actif', enCours);
    this.q[1].bloc.hidden = this.video && this.phase === 0;
    this.q.forEach((q, i) => {
      q.zone.readOnly = !(enCours && (!this.video || this.phase === i));
    });
    const attenteQuestion2 = this.video && this.phase === 0;
    this.btnSuivante.hidden = !(enCours && attenteQuestion2);
    this.btnTerminer.hidden = !(enCours && !attenteQuestion2);
    this.btnRecommencer.hidden = !enCours;
    this.zoneActions.hidden = !enCours;
    if (e === 'fini') this.afficherTempsFinal();
    this.majVoix();
  }

  zoneActive() {
    if (this.etat !== 'en_cours') return null;
    return this.video ? this.q[this.phase].zone : this.q.find((q) => !q.zone.value.trim())?.zone || this.q[0].zone;
  }

  // Ramène l'exercice en haut de l'écran quand la mise en situation ou les questions apparaissent.
  montrer() {
    const { top } = this.racine.getBoundingClientRect();
    if (top < 0 || top > window.innerHeight * 0.25) this.racine.scrollIntoView({ block: 'start' });
  }

  annoncer(texte) {
    this.annonce.textContent = '';
    window.setTimeout(() => {
      this.annonce.textContent = texte;
    }, 60);
  }

  afficherErreur(message) {
    this.erreur.textContent = message;
  }

  masquerErreur() {
    this.erreur.textContent = '';
  }

  mettreAJourCompteurs() {
    this.q.forEach((q) => {
      q.compteur.textContent = pluriel(compterMots(q.zone.value), 'mot', 'mots');
    });
  }

  surSaisie() {
    this.mettreAJourCompteurs();
    this.masquerErreur();
    window.clearTimeout(this.minuterieSauvegarde);
    this.minuterieSauvegarde = window.setTimeout(() => this.enregistrerBrouillon(), 500);
  }

  afficherTemps(restant) {
    const depasse = restant < 0;
    const presque = !depasse && restant <= (this.video ? 10 : 30);
    this.minuteurTemps.textContent = depasse ? `+${formatMinuteur(-restant)}` : formatMinuteur(Math.ceil(restant));
    this.minuteur.classList.toggle('depasse', depasse);
    this.minuteur.classList.toggle('presque', presque);
    const portee = this.video ? `Question ${this.phase + 1} sur 2` : 'Les deux réponses';
    this.minuteurLibelle.textContent = `${portee} · ${depasse ? 'temps dépassé' : 'temps restant'}`;
    const fraction = depasse ? 1 : Math.min(1, Math.max(0, restant / this.durees[this.phase]));
    this.minuteurBarre.style.transform = `scaleX(${fraction})`;
  }

  afficherTempsFinal() {
    const depasse = this.ecoule.some((e, i) => e > this.durees[i] + 0.5);
    this.minuteur.classList.remove('presque');
    this.minuteur.classList.toggle('depasse', depasse);
    this.minuteur.classList.add('fini');
    if (this.video) {
      this.minuteurTemps.textContent = `${formatMinuteur(this.ecoule[0])} + ${formatMinuteur(this.ecoule[1])}`;
      this.minuteurLibelle.textContent = 'Temps utilisé (question 1 + question 2), 1:00 alloué par question';
    } else {
      this.minuteurTemps.textContent = formatMinuteur(this.ecoule[0]);
      this.minuteurLibelle.textContent = 'Temps utilisé sur 3:30';
    }
    const utilise = this.ecoule.reduce((a, b) => a + b, 0) / this.durees.reduce((a, b) => a + b, 0);
    this.minuteurBarre.style.transform = `scaleX(${Math.min(1, Math.max(0, utilise))})`;
  }

  /* --- Minuteur --- */

  demarrerChrono() {
    this.arreterIntervalle();
    this.debutChrono = performance.now() - this.ecoule[this.phase] * 1000;
    this.intervalle = window.setInterval(() => this.tic(), 250);
    this.tic();
  }

  arreterChrono() {
    if (this.debutChrono !== null) this.ecoule[this.phase] = (performance.now() - this.debutChrono) / 1000;
    this.debutChrono = null;
    this.arreterIntervalle();
  }

  arreterIntervalle() {
    if (this.intervalle !== null) window.clearInterval(this.intervalle);
    this.intervalle = null;
  }

  tic() {
    if (this.debutChrono === null || this.etat !== 'en_cours') return;
    const i = this.phase;
    this.ecoule[i] = (performance.now() - this.debutChrono) / 1000;
    const restant = this.durees[i] - this.ecoule[i];
    this.afficherTemps(restant);
    for (const seuil of this.video ? [30, 10] : [60, 30]) {
      const cle = `${i}-${seuil}`;
      if (restant <= seuil && restant > 0 && !this.jalons.has(cle)) {
        this.jalons.add(cle);
        this.annoncer(seuil === 60 ? 'Il reste 1 minute.' : `Il reste ${seuil} secondes.`);
      }
    }
    if (restant <= 0) {
      if (this.strict) {
        this.terminerPhase(true);
        return;
      }
      if (!this.jalons.has(`${i}-0`)) {
        this.jalons.add(`${i}-0`);
        this.annoncer('Temps écoulé. Le minuteur compte maintenant le dépassement.');
      }
    }
    if (performance.now() - this.derniereSauvegarde > 5000) this.enregistrerBrouillon();
  }

  /* --- Actions --- */

  // Étape 1 : révèle la mise en situation et lance 30 secondes de réflexion (sauf reprise d'un brouillon).
  commencer() {
    if (this.etat !== 'pret') return;
    this.testDictee?.arreter();
    const dejaCommence = this.ecoule.some((e) => e > 0) || this.q.some((q) => q.zone.value.trim());
    if (dejaCommence) {
      this.demarrer();
      return;
    }
    this.etat = 'lecture';
    this.rafraichir();
    this.montrer();
    this.titre.focus({ preventScroll: true });
    this.annoncer('Mise en situation affichée. Tu as 30 secondes de réflexion avant l’affichage des questions.');
    this.preparerVoix();
    const debut = performance.now();
    const ticReflexion = () => {
      const restant = DUREE_REFLEXION - (performance.now() - debut) / 1000;
      this.reflexionTemps.textContent = formatMinuteur(Math.max(0, Math.ceil(restant)));
      this.reflexion.classList.toggle('presque', restant <= 10);
      this.reflexionBarre.style.transform = `scaleX(${Math.min(1, Math.max(0, restant / DUREE_REFLEXION))})`;
      if (restant <= 0) this.demarrer();
    };
    this.arreterReflexion();
    this.intervalleReflexion = window.setInterval(ticReflexion, 250);
    ticReflexion();
  }

  arreterReflexion() {
    if (this.intervalleReflexion !== null) window.clearInterval(this.intervalleReflexion);
    this.intervalleReflexion = null;
    this.reflexionTemps.textContent = formatMinuteur(DUREE_REFLEXION);
    this.reflexion.classList.remove('presque');
    this.reflexionBarre.style.transform = 'scaleX(1)';
  }

  // Étape 2 : affiche les questions et démarre le minuteur.
  demarrer() {
    if (this.etat !== 'pret' && this.etat !== 'lecture') return;
    this.testDictee?.arreter();
    this.arreterReflexion();
    this.etat = 'en_cours';
    this.infoBrouillon.hidden = true;
    this.masquerErreur();
    this.rafraichir();
    this.demarrerChrono();
    this.montrer();
    this.zoneActive()?.focus();
    this.lancerVoix();
    const reprise = this.ecoule[this.phase] > 0;
    if (this.video) {
      this.annoncer(reprise ? `Reprise de la question ${this.phase + 1}.` : 'Question 1 affichée. Tu as 1 minute.');
    } else {
      this.annoncer(reprise ? 'Reprise du minuteur.' : 'Questions affichées. Tu as 3 minutes 30 pour les deux réponses.');
    }
    this.enregistrerBrouillon();
  }

  terminerPhase(automatique) {
    if (this.etat !== 'en_cours') return;
    if (this.video && this.phase === 0) {
      this.dictee?.vider(); // le texte encore provisoire va à la question 1
      this.arreterChrono();
      this.phase = 1;
      this.rafraichir();
      this.demarrerChrono();
      this.changerSegment();
      this.dictee?.relancer();
      if (this.etatDictee === 'ecoute') this.majEtatDictee('ecoute');
      this.q[1].zone.focus();
      this.annoncer(automatique ? 'Temps écoulé pour la question 1. Question 2 affichée : tu as 1 minute.' : 'Question 2 affichée : tu as 1 minute.');
      this.enregistrerBrouillon();
    } else {
      this.terminer(automatique);
    }
  }

  // Fin de la réponse : enregistre dans l'historique et affiche le bouton de copie.
  terminer(automatique) {
    if (this.etat !== 'en_cours') return;
    this.dictee?.vider();
    this.arreterChrono();
    window.clearTimeout(this.minuterieSauvegarde);
    const reponses = this.q.map((q) => q.zone.value);
    const mots = reponses.map(compterMots);
    this.etat = 'fini';
    this.arreterDictee();
    this.finirEnregistrement();
    this.masquerErreur();
    this.rafraichir();
    stockage.supprimer(this.cleBrouillon);
    this.statutBrouillon.textContent = '';
    if (mots[0] + mots[1] === 0) {
      this.tentativeCourante = null;
      const idTitre = `${this.uid}-fin-vide`;
      this.zoneSuite = el('div', { class: 'groupe-boutons zone-suite' },
        el('button', { type: 'button', class: 'bouton bouton-principal', onclick: () => this.reessayer() }, icone('recommencer'), 'Réessayer cette question'));
      this.zoneEnregistrements = this.enregistreur ? el('section', { class: 'zone-enregistrements', 'aria-label': 'Enregistrement de ta réponse' }, el('p', { class: 'aide' }, 'Préparation de ton enregistrement…')) : null;
      remplir(this.resultat, el('section', { class: 'fin-exercice', 'aria-labelledby': idTitre },
        el('h3', { id: idTitre, tabindex: '-1' }, automatique ? 'Temps écoulé' : 'Exercice terminé'),
        el('p', {}, this.enregistreur
          ? 'Tu n’as rien écrit : rien n’a été ajouté à ton historique. Tu peux quand même revoir ton enregistrement ci-dessous.'
          : 'Tu n’as rien écrit, donc rien n’a été ajouté à ton historique.'),
        this.zoneSuite), this.zoneEnregistrements);
      this.afficherEnregistrements();
      $(idTitre)?.focus();
      return;
    }
    const precedente = this.tentativePrecedente;
    const tentative = {
      id: nouvelId('t'),
      date: new Date().toISOString(),
      source: this.source,
      jour: this.jour,
      scenarioId: this.scenario.id,
      titre: titreScenario(this.scenario),
      langue: this.scenario.langue,
      type: this.format,
      scenario: instantaneScenario(this.scenario),
      reponses,
      mots,
      temps: this.durees.map((alloue, i) => ({ alloue, utilise: Math.round(this.ecoule[i]) })),
      dictee: [...this.dicte],
      precedenteId: precedente?.id || null,
    };
    const avant = serieJours.calculer();
    historique.ajouter(tentative);
    const apres = serieJours.calculer();
    const celebration = !modeSerieux() && !avant.faitAujourdhui && apres.faitAujourdhui ? blocCelebration(apres, avant) : null;
    this.tentativeCourante = tentative;
    this.tentativePrecedente = null;
    this.afficherResultat(tentative, precedente, { focaliser: true, automatique, celebration });
    const annonceSerie = celebration ? ` Flamme allumée : ${libelleSerie(apres.actuelle)}.` : '';
    this.annoncer(`${automatique ? 'Temps écoulé. Ta réponse est enregistrée.' : 'Ta réponse est enregistrée.'}${annonceSerie}`);
    if (!this.detruit) this.surEnregistrement?.(tentative, this);
  }

  recommencer() {
    const texte = this.q.some((q) => q.zone.value.trim());
    if (texte && !window.confirm('Effacer tes réponses et recommencer ce scénario?')) return;
    this.reinitialiser();
    this.afficherNotePrecedente();
    this.btnCommencer.focus();
  }

  reinitialiser() {
    this.arreterVoix();
    this.arreterChrono();
    this.arreterReflexion();
    window.clearTimeout(this.minuterieSauvegarde);
    this.etat = 'pret';
    this.phase = 0;
    this.ecoule = this.durees.map(() => 0);
    this.jalons.clear();
    this.dicte = [false, false];
    this.cibleEcrit = 0;
    this.q.forEach((q) => {
      q.zone.value = '';
    });
    this.btnCommencer.textContent = 'Commencer';
    this.infoBrouillon.hidden = true;
    this.statutBrouillon.textContent = '';
    this.minuteur.classList.remove('fini');
    this.masquerErreur();
    stockage.supprimer(this.cleBrouillon);
    this.mettreAJourCompteurs();
    this.afficherTemps(this.durees[0]);
    this.rafraichir();
  }

  reessayer() {
    if (this.tentativeCourante) this.tentativePrecedente = this.tentativeCourante;
    this.tentativeCourante = null;
    this.reinitialiser();
    this.afficherNotePrecedente();
    this.btnCommencer.focus();
  }

  afficherNotePrecedente() {
    const p = this.tentativePrecedente;
    this.resultat.replaceChildren(...(p
      ? [el('p', { class: 'note-precedente' },
        `Nouvelle version en cours : ta version précédente (${pluriel(totalMots(p), 'mot', 'mots')}, ${formatDateHeure(p.date)}) s’affichera à côté de la nouvelle quand tu auras terminé.`)]
      : []));
  }

  afficherResultat(tentative, precedente, { focaliser = false, automatique = false, ancienne = false, celebration = null } = {}) {
    const idTitre = `${this.uid}-fin-${tentative.id}`;
    const idComparaison = `${this.uid}-comparaison-${tentative.id}`;
    const titre = ancienne
      ? `Réponse du ${formatDateHeure(tentative.date)}`
      : automatique ? 'Temps écoulé : réponse enregistrée' : 'Réponse enregistrée';
    this.zoneSuite = el('div', { class: 'groupe-boutons zone-suite' },
      el('button', { type: 'button', class: 'bouton', onclick: () => this.reessayer() }, icone('recommencer'), 'Réessayer cette question'));
    this.zoneEnregistrements = !ancienne && this.enregistreur
      ? el('section', { class: 'zone-enregistrements', 'aria-label': 'Enregistrement de ta réponse' }, el('p', { class: 'aide' }, 'Préparation de ton enregistrement…'))
      : null;
    const dictee = estDictee(tentative);
    remplir(this.resultat,
      el('section', { class: `fin-exercice${ancienne ? '' : ' reussie'}`, 'aria-labelledby': idTitre },
        el('h3', { id: idTitre, tabindex: '-1' }, ancienne ? null : icone('coche', 20), titre),
        celebration,
        el('p', {}, `${pluriel(totalMots(tentative), 'mot', 'mots')} · temps utilisé : ${formatTempsTentative(tentative)}${dictee ? ' · réponse dictée au micro' : ''}. Ta réponse est dans ton historique.`),
        el('p', { class: 'aide' }, 'Pour la faire corriger, copie-la, puis colle-la dans une conversation avec Claude.'),
        blocCopie(() => [tentative], { mode: 'une', libelle: 'Copier pour la correction' })),
      this.zoneEnregistrements,
      ...(precedente ? [vueComparaison(precedente, tentative, idComparaison)] : []),
      this.zoneSuite);
    this.afficherEnregistrements();
    if (focaliser) $(idTitre)?.focus();
  }

  afficherTentative(tentative) {
    this.q.forEach((q, i) => {
      q.zone.value = tentative.reponses?.[i] || '';
    });
    if (Array.isArray(tentative.temps) && tentative.temps.length === this.durees.length) {
      this.ecoule = tentative.temps.map((t) => Number(t.utilise) || 0);
    }
    this.phase = this.video ? 1 : 0;
    this.etat = 'fini';
    this.tentativeCourante = tentative;
    this.mettreAJourCompteurs();
    this.rafraichir();
    this.statutBrouillon.textContent = '';
    this.afficherResultat(tentative, historique.trouver(tentative.precedenteId), { ancienne: true });
  }

  /* --- Voix : dictée et enregistrement --- */

  cibleDictee() {
    return this.video ? this.phase : this.cibleEcrit;
  }

  // Pendant la réflexion : demande déjà l'accès au micro (et à la caméra), pour ne pas perdre de temps de réponse.
  preparerVoix() {
    if (this.optionsVoix.enregistrement) {
      this.ouvrirEnregistreur();
    } else if (this.optionsVoix.dictee && ReconnaissanceVocale && navigator.mediaDevices?.getUserMedia && !this.microAutorise) {
      this.microAutorise = true;
      navigator.mediaDevices.getUserMedia({ audio: true })
        .then((flux) => flux.getTracks().forEach((piste) => piste.stop()))
        .catch(() => {});
    }
    this.majVoix();
  }

  lancerVoix() {
    if (this.optionsVoix.enregistrement) {
      if (this.enregistreur?.flux) this.demarrerSegment();
      else this.ouvrirEnregistreur(); // l'enregistrement commencera dès que la caméra sera prête
    }
    if (this.optionsVoix.dictee) this.demarrerDictee();
    this.majVoix();
  }

  ouvrirEnregistreur() {
    if (this.enregistreur) return;
    const enregistreur = new Enregistreur();
    this.enregistreur = enregistreur;
    this.messageVoix.textContent = '';
    enregistreur.ouvrir().then((flux) => {
      if (this.enregistreur !== enregistreur || !flux) {
        enregistreur.liberer();
        return;
      }
      if (this.etat === 'fini' || this.detruit) {
        enregistreur.fermer();
        this.afficherEnregistrements();
        return;
      }
      if (enregistreur.video) {
        this.voixApercu.srcObject = flux;
        this.voixApercu.play().catch(() => {});
      }
      if (this.etat === 'en_cours') this.demarrerSegment();
      this.majVoix();
    }).catch((erreur) => {
      if (this.enregistreur !== enregistreur) return;
      this.enregistreur = null;
      this.messageVoix.textContent = `${ERREURS_MEDIA[erreur?.name] || 'Impossible d’activer la caméra et le micro.'} Tu peux continuer sans enregistrement.`;
      this.majVoix();
    });
    this.majVoix();
  }

  demarrerSegment() {
    const enregistreur = this.enregistreur;
    if (!enregistreur?.flux || enregistreur.recorder || this.etat !== 'en_cours') return;
    enregistreur.demarrer(this.video ? `Question ${this.phase + 1}` : 'Questions 1 et 2');
    this.majVoix();
  }

  // Vidéo : un enregistrement par question, comme dans le test.
  changerSegment() {
    const enregistreur = this.enregistreur;
    if (!enregistreur?.recorder) return;
    enregistreur.arreter(); // la question 1 se finalise en arrière-plan
    this.demarrerSegment();
  }

  finirEnregistrement() {
    const enregistreur = this.enregistreur;
    if (!enregistreur) return;
    enregistreur.terminer().then(() => {
      if (this.enregistreur !== enregistreur) return;
      this.voixApercu.srcObject = null;
      this.afficherEnregistrements();
      this.majVoix();
    });
  }

  afficherEnregistrements() {
    const zone = this.zoneEnregistrements;
    const enregistreur = this.enregistreur;
    if (!zone || !enregistreur || enregistreur.recorder || enregistreur.flux) return; // encore en cours : on attend la fin
    const segments = enregistreur.segments;
    if (!segments.length) {
      zone.replaceChildren(el('p', { class: 'aide' }, 'Aucun enregistrement n’a pu être créé.'));
      return;
    }
    const titre = titreScenario(this.scenario);
    zone.replaceChildren(
      el('h4', {}, icone('lecture', 18), segments.length > 1 ? 'Revoir tes réponses enregistrées' : 'Revoir ta réponse enregistrée'),
      el('p', { class: 'aide' }, 'Observe ton langage non verbal, ton débit et la clarté de tes idées. Ces enregistrements restent sur cet ordinateur et disparaîtront quand tu passeras à une autre question : télécharge-les pour les garder.'),
      el('div', { class: 'liste-enregistrements' }, segments.map((segment) => el('figure', { class: 'enregistrement' },
        segment.video
          ? el('video', { src: segment.url, controls: true, playsinline: true, preload: 'metadata', 'aria-label': `Enregistrement : ${segment.etiquette}` })
          : el('audio', { src: segment.url, controls: true, preload: 'metadata', 'aria-label': `Enregistrement audio : ${segment.etiquette}` }),
        el('figcaption', {},
          el('span', {}, `${segment.etiquette} · ${formatMinuteur(segment.duree)}`),
          el('button', {
            type: 'button',
            class: 'bouton bouton-petit',
            'aria-label': `Télécharger l’enregistrement : ${segment.etiquette}`,
            onclick: () => telechargerFichier(nomFichierEnregistrement(titre, segment), segment.blob),
          }, icone('telecharger', 16), 'Télécharger'))))));
  }

  demarrerDictee() {
    if (!this.dictee) {
      this.dictee = new Dictee({
        surFinal: (texte) => this.insererDictee(texte),
        surProvisoire: (texte) => {
          this.provisoireDictee.textContent = texte ? `« ${texte} »` : '';
        },
        surEtat: (etat, message) => this.majEtatDictee(etat, message),
      });
    }
    this.dictee.demarrer();
  }

  arreterDictee() {
    this.dictee?.arreter();
    this.dictee = null;
    this.etatDictee = null;
    this.provisoireDictee.textContent = '';
  }

  basculerDictee() {
    if (this.dictee?.voulue) this.dictee.arreter('pause');
    else this.demarrerDictee();
    this.q[this.cibleDictee()]?.zone.focus();
  }

  majEtatDictee(etat, message = '') {
    this.etatDictee = etat;
    const textes = {
      connexion: 'Connexion au micro…',
      ecoute: `Micro actif : ce que tu dis s’écrit dans la question ${this.cibleDictee() + 1}.`,
      pause: 'Dictée en pause : tu peux taper au clavier.',
      arret: 'Dictée arrêtée.',
      erreur: `Dictée indisponible. ${message}`,
    };
    const texte = textes[etat] || '';
    if (this.texteDictee.textContent !== texte) this.texteDictee.textContent = texte;
    this.voyantDictee.className = `voyant voyant-${etat}`;
    this.texteBtnDictee.textContent = etat === 'ecoute' || etat === 'connexion'
      ? 'Mettre la dictée en pause'
      : etat === 'erreur' ? 'Réessayer la dictée' : 'Reprendre la dictée';
    this.aideDictee.textContent = etat === 'erreur' ? AIDE_DICTEE_SYSTEME : '';
    this.majVoix();
  }

  insererDictee(texte) {
    if (this.etat !== 'en_cours') return;
    const i = this.cibleDictee();
    const zone = this.q[i]?.zone;
    let ajout = String(texte).replace(/\s+/g, ' ').trim();
    if (!zone || !ajout) return;
    const actuel = zone.value;
    if (!actuel.trim() || /[.!?…]\s*$/.test(actuel)) ajout = majuscule(ajout);
    const separateur = actuel && !/\s$/.test(actuel) ? ' ' : '';
    zone.value = `${actuel}${separateur}${ajout}`.slice(0, MAX_CARACTERES_REPONSE);
    zone.scrollTop = zone.scrollHeight;
    this.dicte[i] = true;
    this.surSaisie();
  }

  // Écrit : la dictée suit la zone de réponse où se trouve le curseur.
  surFocusZone(i) {
    if (this.video || this.cibleEcrit === i) return;
    if (this.etat === 'en_cours' && this.dictee?.voulue) {
      this.dictee.vider();
      this.cibleEcrit = i;
      this.dictee.relancer();
      if (this.etatDictee) this.majEtatDictee(this.etatDictee);
    } else {
      this.cibleEcrit = i;
    }
  }

  testerDictee() {
    if (this.testDictee) {
      this.testDictee.arreter();
      return;
    }
    this.provisoireTest.textContent = '';
    if (!ReconnaissanceVocale) {
      this.etatTest.textContent = `Ce navigateur n’offre pas la dictée intégrée (elle fonctionne dans Chrome et Edge). ${AIDE_DICTEE_SYSTEME}`;
      return;
    }
    let entendu = '';
    let erreur = false;
    let minuterie = null;
    const finTest = () => {
      window.clearTimeout(minuterie);
      this.testDictee = null;
      this.texteTest.textContent = 'Tester la dictée';
      this.provisoireTest.textContent = '';
    };
    const test = new Dictee({
      surFinal: (texte) => {
        entendu = `${entendu} ${texte.trim()}`.trim();
        this.etatTest.textContent = `Entendu : « ${entendu} ». La dictée fonctionne.`;
      },
      surProvisoire: (texte) => {
        this.provisoireTest.textContent = texte ? `« ${texte} »` : '';
      },
      surEtat: (etat, message) => {
        if (etat === 'connexion') this.etatTest.textContent = 'Connexion au micro…';
        else if (etat === 'ecoute' && !entendu) this.etatTest.textContent = 'Le micro écoute : dis une phrase.';
        else if (etat === 'erreur') {
          erreur = true;
          this.etatTest.textContent = `${message} ${AIDE_DICTEE_SYSTEME}`;
          finTest();
        } else if (etat === 'arret') {
          if (!entendu && !erreur) this.etatTest.textContent = 'Test terminé sans parole détectée. Vérifie ton micro, puis réessaie.';
          finTest();
        }
      },
    });
    this.testDictee = test;
    this.texteTest.textContent = 'Arrêter le test';
    test.demarrer();
    minuterie = window.setTimeout(() => this.testDictee === test && test.arreter(), 12000);
  }

  majVoix() {
    if (!this.zoneVoix) return;
    const e = this.etat;
    const { dictee, enregistrement } = this.optionsVoix;
    const actif = (e === 'lecture' || e === 'en_cours') && (dictee || enregistrement || Boolean(this.messageVoix.textContent));
    this.zoneVoix.hidden = !actif;
    if (!actif) return;
    const enregistreur = this.enregistreur;
    this.voixApercu.hidden = !(enregistreur?.flux && enregistreur.video);
    this.ligneEnregistrement.hidden = !(enregistrement && enregistreur);
    if (enregistreur) {
      const enCours = Boolean(enregistreur.recorder);
      this.voyantEnregistrement.className = `voyant ${enCours ? 'voyant-rec' : 'voyant-attente'}`;
      const portee = this.video ? `question ${this.phase + 1}` : 'questions 1 et 2';
      const texte = enCours
        ? `Enregistrement en cours (${portee})${enregistreur.video ? '' : ', micro seulement'}`
        : enregistreur.flux ? 'Caméra et micro prêts : l’enregistrement commencera avec les questions.' : 'Activation de la caméra et du micro…';
      if (this.texteEnregistrement.textContent !== texte) this.texteEnregistrement.textContent = texte;
    }
    this.ligneDictee.hidden = !dictee;
    this.provisoireDictee.hidden = !dictee || e !== 'en_cours';
    this.btnDictee.parentElement.hidden = !dictee || e !== 'en_cours';
    if (dictee && e === 'lecture') {
      this.voyantDictee.className = 'voyant voyant-attente';
      const texte = 'La dictée commencera avec les questions.';
      if (this.texteDictee.textContent !== texte) this.texteDictee.textContent = texte;
    }
  }

  arreterVoix() {
    this.testDictee?.arreter();
    this.arreterDictee();
    this.enregistreur?.liberer();
    this.enregistreur = null;
    if (this.voixApercu) this.voixApercu.srcObject = null;
    this.zoneEnregistrements = null;
    if (this.messageVoix) this.messageVoix.textContent = '';
  }

  /* --- Brouillon --- */

  enregistrerBrouillon() {
    this.derniereSauvegarde = performance.now();
    if (this.etat !== 'en_cours') return;
    if (this.debutChrono !== null) this.ecoule[this.phase] = (performance.now() - this.debutChrono) / 1000;
    const brouillon = {
      v: 2,
      phase: this.phase,
      ecoule: this.ecoule.map((e) => Math.round(e * 10) / 10),
      reponses: this.q.map((q) => q.zone.value),
      dicte: [...this.dicte],
      precedenteId: this.tentativePrecedente?.id || null,
      maj: Date.now(),
    };
    this.statutBrouillon.textContent = stockage.ecrire(this.cleBrouillon, brouillon)
      ? `Brouillon sauvegardé dans ce navigateur à ${FORMAT_HEURE.format(new Date())}.`
      : 'Le brouillon n’a pas pu être sauvegardé (stockage du navigateur indisponible).';
  }

  restaurerBrouillon() {
    const b = stockage.lire(this.cleBrouillon, null);
    if (!b || !Array.isArray(b.reponses) || b.reponses.length !== 2) {
      this.afficherTemps(this.durees[0]);
      this.rafraichir();
      return;
    }
    this.q.forEach((q, i) => {
      q.zone.value = String(b.reponses[i] ?? '').slice(0, MAX_CARACTERES_REPONSE);
    });
    this.phase = this.video && b.phase === 1 ? 1 : 0;
    this.ecoule = this.durees.map((_, i) => Math.max(0, Number(b.ecoule?.[i]) || 0));
    this.dicte = [0, 1].map((i) => Array.isArray(b.dicte) && b.dicte[i] === true);
    this.tentativePrecedente = historique.trouver(b.precedenteId);
    this.mettreAJourCompteurs();
    this.afficherNotePrecedente();
    const restant = this.durees[this.phase] - this.ecoule[this.phase];
    const mots = this.q.reduce((somme, q) => somme + compterMots(q.zone.value), 0);
    this.etat = 'pret';
    this.btnCommencer.textContent = 'Reprendre';
    this.infoBrouillon.textContent = `Brouillon restauré (${pluriel(mots, 'mot', 'mots')}). Le minuteur est en pause à ${
      restant >= 0 ? formatMinuteur(Math.ceil(restant)) : `+${formatMinuteur(-restant)}`
    }${this.video ? ` sur la question ${this.phase + 1}` : ''}.`;
    this.infoBrouillon.hidden = false;
    this.afficherTemps(restant);
    this.rafraichir();
  }

  detruire() {
    this.dictee?.vider();
    if (this.etat === 'en_cours') this.enregistrerBrouillon();
    this.arreterVoix();
    this.arreterIntervalle();
    this.arreterReflexion();
    window.clearTimeout(this.minuterieSauvegarde);
    window.removeEventListener('pagehide', this.surQuitter);
    document.removeEventListener('visibilitychange', this.surVisibilite);
    this.detruit = true;
  }
}
