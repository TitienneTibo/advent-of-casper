// Installateur Mac et outil du bouton « Mettre à jour maintenant » exécutés pour vrai (bash), dans un dossier
// personnel temporaire, avec GitHub et les commandes propres à macOS simulés (curl, ditto, osascript, open, xattr,
// lsregister). Scripts Windows : PowerShell n'est pas disponible ici; ils sont contrôlés sans être exécutés
// (encodage, chaînes et accolades, variables, noms et arguments dont dépendent les outils déjà installés).
// Usage : node tests/scripts.cjs   (après python3 construire.py)
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync, execFileSync } = require('child_process');
const { RACINE, VERSION, DEPOT, FICHIER, sansInsecables, executer } = require('./outils.cjs');

const NOM = `advent-of-casper-v${VERSION}`;
const DIST = path.join(RACINE, 'dist', NOM);
const ZIP_DIST = path.join(RACINE, 'dist', `${NOM}.zip`);
const [MAJEURE, MINEURE] = VERSION.split('.').map(Number);
const SUIVANTE = `${MAJEURE}.${MINEURE + 1}`;
const SURSUIVANTE = `${MAJEURE}.${MINEURE + 2}`;
const GITHUB = `https://github.com/${DEPOT}`;
const NOM_OUTIL = 'Mettre à jour Advent of CASPer'; // nom affiché par le navigateur avant d'ouvrir l'outil (Mac)
const meme = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const lire = (...chemin) => fs.readFileSync(path.join(...chemin), 'utf8');
const executable = (chemin) => fs.existsSync(chemin) && (fs.statSync(chemin).mode & 0o111) !== 0;
const lirePlist = (chemin) => JSON.parse(execFileSync('python3', ['-c',
  'import json, plistlib, sys; print(json.dumps(plistlib.load(open(sys.argv[1], "rb"))))', chemin], { encoding: 'utf8' }));

/* ---------- Commandes simulées ---------- */

// Chaque appel note ses arguments (séparés par NUL) dans $SIM_JOURNAL/<commande>.<n>.
const noter = (nom) => `#!/bin/bash\nn=1; while [ -e "$SIM_JOURNAL/${nom}.$n" ]; do n=$((n+1)); done; printf '%s\\0' "$@" > "$SIM_JOURNAL/${nom}.$n"\n`;
const COMMANDES = {
  open: noter('open'),
  xattr: noter('xattr'),
  lsregister: `${noter('lsregister')}[ -z "$SIM_LSREGISTER_ECHEC" ]\n`,
  // Répond le bouton choisi dans $SIM_BOUTON (le message est le dernier argument).
  osascript: `${noter('osascript')}printf '%s' "$SIM_BOUTON"\n`,
  ditto: `${noter('ditto')}[ "$1 $2" = "-x -k" ] || exit 64\nexec python3 -m zipfile -e "$3" "$4"\n`,
  // GitHub : releases/latest « redirige » vers $SIM_FINALE; le zip téléchargé est $SIM_ZIP. $SIM_ECHEC : latest ou zip.
  curl: `${noter('curl')}sortie=""; format=""; adresse=""
while [ $# -gt 0 ]; do
  case "$1" in
    -o) sortie="$2"; shift 2 ;;
    -w) format="$2"; shift 2 ;;
    --max-time) shift 2 ;;
    -*) shift ;;
    *) adresse="$1"; shift ;;
  esac
done
case "$adresse" in
  "$SIM_GITHUB/releases/latest")
    [ "$SIM_ECHEC" = latest ] && exit 6
    [ "$format" = '%{url_effective}' ] && printf '%s' "$SIM_FINALE"
    exit 0 ;;
  "$SIM_GITHUB/releases/download/"*)
    [ "$SIM_ECHEC" = zip ] && exit 22
    cp "$SIM_ZIP" "$sortie" ;;
  *) exit 6 ;;
esac
`,
};

/* ---------- Contrôle des scripts PowerShell (sans PowerShell) ---------- */

// PowerShell traite aussi ‘ ’ ‚ ‛ comme des apostrophes et “ ” „ comme des guillemets.
const SIMPLES = '\'‘’‚‛';
const DOUBLES = '"“”„';

// Suit les chaînes ('…', "…" avec $(…) imbriqués), les commentaires et les parenthèses, accolades et crochets.
// Rend la première erreur de structure et le code sans commentaires ni contenu des chaînes entre apostrophes.
function structurePowerShell(texte) {
  const ouvrant = { ')': '(', '}': '{', ']': '[' };
  const pile = [];
  let code = '';
  let ligne = 1;
  let i = 0;
  const fin = (erreur) => ({ erreur: erreur ? `ligne ${ligne} : ${erreur}` : null, code });
  while (i < texte.length) {
    const c = texte[i];
    const suivant = texte[i + 1] ?? '';
    if (c === '\n') ligne += 1;
    if (pile.at(-1) === '"') {
      if (c === '`') { code += c + suivant; ligne += suivant === '\n' ? 1 : 0; i += 2; continue; }
      if (DOUBLES.includes(c) && suivant && DOUBLES.includes(suivant)) { code += '""'; i += 2; continue; }
      if (DOUBLES.includes(c)) { pile.pop(); code += '"'; i += 1; continue; }
      if (c === '$' && suivant === '(') { pile.push('$('); code += '$('; i += 2; continue; }
      code += c; i += 1; continue;
    }
    if (c === '#') { while (i < texte.length && texte[i] !== '\n') { code += ' '; i += 1; } continue; }
    if (c === '<' && suivant === '#') return fin('commentaire <# #> non pris en charge par ce contrôle');
    if (c === '@' && suivant && (SIMPLES + DOUBLES).includes(suivant)) return fin('chaîne @" "@ non prise en charge par ce contrôle');
    if (c === '`') { code += c + suivant; ligne += suivant === '\n' ? 1 : 0; i += 2; continue; }
    if (SIMPLES.includes(c)) {
      const debut = ligne;
      code += "'";
      i += 1;
      for (;;) {
        if (i >= texte.length) { ligne = debut; return fin('chaîne entre apostrophes jamais fermée'); }
        if (SIMPLES.includes(texte[i]) && texte[i + 1] && SIMPLES.includes(texte[i + 1])) { code += '  '; i += 2; continue; }
        if (SIMPLES.includes(texte[i])) break;
        if (texte[i] === '\n') ligne += 1;
        code += texte[i] === '\n' ? '\n' : ' ';
        i += 1;
      }
      code += "'";
      i += 1;
      continue;
    }
    if (DOUBLES.includes(c)) { pile.push('"'); code += '"'; i += 1; continue; }
    if ('({['.includes(c)) { pile.push(c); code += c; i += 1; continue; }
    if (')}]'.includes(c)) {
      const haut = pile.pop();
      if (haut !== ouvrant[c] && !(c === ')' && haut === '$(')) return fin(`« ${c} » ne ferme pas « ${haut ?? 'rien'} »`);
      code += c;
      i += 1;
      continue;
    }
    code += c;
    i += 1;
  }
  return fin(pile.length ? `fin du fichier atteinte avec ${pile.join(' ')} encore ouvert` : null);
}

// PowerShell remplace sans erreur une variable jamais définie par $null : une faute de frappe passerait inaperçue.
const AUTOMATIQUES = ['_', 'args', 'env', 'false', 'host', 'lastexitcode', 'matches', 'null', 'pscommandpath', 'psscriptroot', 'true'];
function variablesNonDefinies(code) {
  const definies = new Set(AUTOMATIQUES);
  for (const [, nom] of code.matchAll(/\$(\w+)\s*(?:=(?!=)|\+=)/g)) definies.add(nom.toLowerCase());
  for (const [, nom] of code.matchAll(/foreach\s*\(\s*\$(\w+)\s+in\b/gi)) definies.add(nom.toLowerCase());
  for (const [, nom] of code.matchAll(/\[switch\]\s*\$(\w+)/gi)) definies.add(nom.toLowerCase());
  const utilisees = new Set([...code.matchAll(/\$(\w+)/g)].map(([, nom]) => nom.toLowerCase()));
  return [...utilisees].filter((nom) => !definies.has(nom)).sort();
}

executer('Scripts d’installation et de mise à jour', async (bilan) => {
  const { verifier } = bilan;
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'advent-of-casper-scripts-'));
  try {
    const commandes = path.join(temp, 'commandes');
    const journal = path.join(temp, 'journal');
    const tmp = path.join(temp, 'tmp');
    for (const dossier of [commandes, journal, tmp]) fs.mkdirSync(dossier, { recursive: true });
    for (const [nom, contenu] of Object.entries(COMMANDES)) fs.writeFileSync(path.join(commandes, nom), contenu, { mode: 0o755 });

    const appels = (nom) => fs.readdirSync(journal).filter((f) => f.startsWith(`${nom}.`))
      .sort((a, b) => Number(a.slice(nom.length + 1)) - Number(b.slice(nom.length + 1)))
      .map((f) => lire(journal, f).split('\0').slice(0, -1));
    const restesTemporaires = () => fs.readdirSync(tmp).filter((f) => f.startsWith('advent-of-casper-maj.'));
    function lancer(commande, args, maison, simulation = {}) {
      for (const f of fs.readdirSync(journal)) fs.rmSync(path.join(journal, f));
      return spawnSync(commande, args, {
        encoding: 'utf8',
        timeout: 60000,
        stdio: ['ignore', 'pipe', 'pipe'],
        env: { HOME: maison, PATH: `${commandes}:${process.env.PATH}`, TMPDIR: tmp, LANG: 'C.UTF-8', SIM_JOURNAL: journal, SIM_GITHUB: GITHUB, ...simulation },
      });
    }
    const nouvelleMaison = (nom) => {
      const maison = path.join(temp, nom);
      fs.mkdirSync(path.join(maison, 'Desktop'), { recursive: true });
      return maison;
    };

    // Copie du dossier construit. lsregister a un chemin absolu dans installer-mac.sh : il est remplacé par la commande
    // simulée. Une autre version reçoit son numéro et une marque dans la page et l'outil, pour suivre leur remplacement.
    function preparerPaquet(version, marque) {
      const dossier = path.join(temp, 'paquets', `advent-of-casper-v${version}`);
      fs.cpSync(DIST, dossier, { recursive: true });
      const installeur = path.join(dossier, 'fichiers', 'installer-mac.sh');
      let texte = lire(installeur);
      for (const [motif, valeur] of [[/^LSREGISTER=".*"$/m, `LSREGISTER="${path.join(commandes, 'lsregister')}"`], [/^VERSION=".*"$/m, `VERSION="${version}"`]]) {
        if (!motif.test(texte)) throw new Error(`installer-mac.sh : ligne ${motif} introuvable`);
        texte = texte.replace(motif, () => valeur);
      }
      fs.writeFileSync(installeur, texte);
      if (marque) {
        fs.appendFileSync(path.join(dossier, 'fichiers', 'advent-of-casper.html'), `\n<!-- ${marque} -->\n`);
        fs.appendFileSync(path.join(dossier, 'fichiers', 'mettre-a-jour-mac.sh'), `# ${marque}\n`);
      }
      return dossier;
    }
    function zipper(dossier) {
      execFileSync('python3', ['-m', 'zipfile', '-c', `${dossier}.zip`, path.basename(dossier)], { cwd: path.dirname(dossier) });
      return `${dossier}.zip`;
    }

    /* ---------- Mac : installation ---------- */
    const maison = nouvelleMaison('maison');
    const dossierApp = path.join(maison, 'Library', 'AdventOfCasper');
    const app = path.join(maison, 'Applications', 'Advent of CASPer.app');
    const outil = path.join(dossierApp, `${NOM_OUTIL}.app`);
    const lanceurOutil = path.join(outil, 'Contents', 'MacOS', 'mettre-a-jour');
    const scriptOutil = path.join(outil, 'Contents', 'Resources', 'mettre-a-jour.sh');
    const lireVersion = () => lire(dossierApp, 'version.txt').trim();
    const journalOutil = () => sansInsecables(lire(dossierApp, 'mise-a-jour.log'));

    const paquet = preparerPaquet(VERSION);
    const installation = lancer('/bin/bash', [path.join(paquet, 'Installer sur Mac.command')], maison);
    const sortie = sansInsecables(installation.stdout);
    verifier(installation.status === 0 && sortie.includes(`Installation terminée (version ${VERSION}).`),
      `Mac, installation : terminée (code ${installation.status})${installation.stderr ? ` ${installation.stderr.trim()}` : ''}`);
    verifier(sortie.includes('Pour les prochaines versions, clique sur « Mettre à jour maintenant »'), 'Mac, installation : annonce le bouton « Mettre à jour maintenant »');
    verifier(lireVersion() === VERSION && lire(dossierApp, 'advent-of-casper.html') === lire(FICHIER), 'Mac, installation : site et version.txt dans ~/Library/AdventOfCasper');
    const plist = lirePlist(path.join(outil, 'Contents', 'Info.plist'));
    verifier(plist.CFBundleExecutable === 'mettre-a-jour' && plist.CFBundleName === NOM_OUTIL && plist.CFBundleDisplayName === NOM_OUTIL
      && plist.CFBundleIdentifier === 'local.adventofcasper.miseajour' && plist.LSUIElement === true && plist.CFBundleShortVersionString === VERSION,
    `Mac, outil du bouton : app cachée « ${plist.CFBundleDisplayName} » (Info.plist lisible)`);
    verifier(meme(plist.CFBundleURLTypes?.map((t) => t.CFBundleURLSchemes), [['advent-of-casper']]), 'Mac, outil du bouton : reçoit les liens advent-of-casper://');
    verifier(executable(lanceurOutil) && lire(scriptOutil) === lire(DIST, 'fichiers', 'mettre-a-jour-mac.sh') && fs.existsSync(path.join(outil, 'Contents', 'Resources', 'icone.icns')),
      'Mac, outil du bouton : lanceur exécutable, script et icône en place');
    verifier(meme(appels('lsregister'), [['-f', outil]]), 'Mac, outil du bouton : enregistré auprès de macOS (lsregister -f)');
    verifier(meme(appels('xattr'), [['-cr', app, dossierApp]]), 'Mac : quarantaine retirée de l’app et du dossier qui contient l’outil');
    verifier(meme(appels('open'), [[app]]) && fs.readlinkSync(path.join(maison, 'Desktop', 'Advent of CASPer')) === app, 'Mac, installation : raccourci sur le Bureau, app ouverte');

    /* ---------- Mac : bouton, déjà à jour ---------- */
    let r = lancer(lanceurOutil, [], maison, { SIM_FINALE: `${GITHUB}/releases/tag/v${VERSION}` });
    let dialogues = appels('osascript');
    verifier(r.status === 0 && r.stdout === '' && journalOutil().includes(`Déjà à jour : version ${VERSION}.`), `Mac, bouton sans nouvelle version : rien à faire (code ${r.status})`);
    verifier(dialogues.length === 1 && dialogues[0].includes('on run argv') && dialogues[0].at(-1) === `Advent of CASPer est déjà à jour (version ${VERSION}) : rien n’a été changé.`,
      `Mac, bouton sans nouvelle version : fenêtre « ${dialogues[0]?.at(-1)} »`);
    verifier(appels('curl').length === 1 && appels('open').length === 0 && restesTemporaires().length === 0, 'Mac, bouton sans nouvelle version : rien téléchargé, copie temporaire de l’outil supprimée');

    /* ---------- Mac : bouton, nouvelle version ---------- */
    const marque = `version de test ${SUIVANTE}`;
    const zipSuivante = zipper(preparerPaquet(SUIVANTE, marque));
    r = lancer(lanceurOutil, [], maison, { SIM_FINALE: `${GITHUB}/releases/tag/v${SUIVANTE}`, SIM_ZIP: zipSuivante });
    const journalMaj = journalOutil();
    verifier(r.status === 0 && lireVersion() === SUIVANTE && journalMaj.includes(`de la version ${VERSION} à la version ${SUIVANTE}`) && journalMaj.includes(`Mise à jour terminée : version ${SUIVANTE}.`),
      `Mac, bouton : mise à jour de la ${VERSION} à la ${SUIVANTE} (code ${r.status})`);
    verifier(meme(appels('curl').map((a) => a.at(-1)), [`${GITHUB}/releases/latest`, `${GITHUB}/releases/download/v${SUIVANTE}/advent-of-casper-v${SUIVANTE}.zip`]),
      'Mac, bouton : demande la dernière version à GitHub, puis télécharge son zip');
    verifier(lire(dossierApp, 'advent-of-casper.html').includes(marque) && lire(scriptOutil).includes(marque)
      && lirePlist(path.join(outil, 'Contents', 'Info.plist')).CFBundleShortVersionString === SUIVANTE && meme(appels('lsregister'), [['-f', outil]]),
    'Mac, bouton : site et outil remplacés par ceux de la nouvelle version, lien advent-of-casper:// réenregistré');
    verifier(meme(appels('open'), [[app]]) && appels('osascript').length === 0 && restesTemporaires().length === 0,
      'Mac, bouton : nouvelle version ouverte, aucune fenêtre de message, fichiers temporaires supprimés');

    /* ---------- Mac : bouton, échecs (rien n'est installé, un message explique quoi faire) ---------- */
    const abime = path.join(temp, 'abime.zip');
    fs.writeFileSync(abime, 'pas un zip');
    const tagSursuivante = `${GITHUB}/releases/tag/v${SURSUIVANTE}`;
    for (const [cas, simulation, raison, requetes] of [
      ['GitHub injoignable', { SIM_ECHEC: 'latest', SIM_BOUTON: 'Ouvrir la page des versions' }, 'impossible de joindre GitHub.', 1],
      ['redirection hors du dépôt', { SIM_FINALE: `https://exemple.invalid/${DEPOT}/releases/tag/v9.9` }, 'aucune version publiée n’a été trouvée sur GitHub.', 1],
      ['numéro de version inattendu', { SIM_FINALE: `${tagSursuivante}-beta` }, `numéro de version inattendu sur GitHub (v${SURSUIVANTE}-beta).`, 1],
      ['téléchargement interrompu', { SIM_FINALE: tagSursuivante, SIM_ECHEC: 'zip' }, `le téléchargement de la version ${SURSUIVANTE} a échoué.`, 2],
      ['zip abîmé', { SIM_FINALE: tagSursuivante, SIM_ZIP: abime }, 'le fichier téléchargé est abîmé.', 2],
      ['zip sans installateur', { SIM_FINALE: tagSursuivante, SIM_ZIP: zipSuivante }, `l’installateur de la version ${SURSUIVANTE} est introuvable dans le zip.`, 2],
    ]) {
      r = lancer(lanceurOutil, [], maison, { SIM_BOUTON: 'Fermer', ...simulation });
      dialogues = appels('osascript');
      const message = dialogues[0]?.at(-1) || '';
      verifier(r.status === 1 && dialogues.length === 1 && message.startsWith(`La mise à jour n’a pas pu se faire : ${raison}`) && message.includes('double-clique sur « Mettre à jour sur Mac »'),
        `Mac, ${cas} : « ${message.split('\n')[0]} »`);
      verifier(appels('curl').length === requetes && lireVersion() === SUIVANTE && restesTemporaires().length === 0, `Mac, ${cas} : rien d’installé, fichiers temporaires supprimés`);
      const ouverts = appels('open');
      verifier(simulation.SIM_BOUTON ? meme(ouverts, [[`${GITHUB}/releases/latest`]]) : ouverts.length === 0,
        `Mac, ${cas} : ${simulation.SIM_BOUTON ? '« Ouvrir la page des versions » ouvre la dernière version sur GitHub' : '« Fermer » n’ouvre rien'}`);
    }

    /* ---------- Mac : « Mettre à jour sur Mac » d'un dossier plus ancien, lsregister en échec ---------- */
    r = lancer('/bin/bash', [path.join(paquet, 'Mettre à jour sur Mac.command')], maison);
    verifier(r.status === 0 && sansInsecables(r.stdout).includes(`La version installée (${SUIVANTE}) est plus récente que celle de ce dossier (${VERSION}) : rien n'a été changé.`) && lireVersion() === SUIVANTE,
      'Mac : un dossier plus ancien ne remplace pas la version installée');
    r = lancer('/bin/bash', [path.join(paquet, 'fichiers', 'installer-mac.sh'), 'installer'], nouvelleMaison('maison-2'), { SIM_LSREGISTER_ECHEC: '1' });
    const sortie2 = sansInsecables(r.stdout);
    verifier(r.status === 0 && sortie2.includes(`Installation terminée (version ${VERSION}).`) && sortie2.includes('(Le bouton « Mettre à jour maintenant » ne pourra pas servir sur ce Mac.)')
      && sortie2.includes('utilise « Mettre à jour sur Mac »'), 'Mac, lsregister en échec : installation terminée, le zip reste proposé pour les mises à jour');

    /* ---------- Mac : bash 3.2 de macOS ---------- */
    const bash4 = /declare -A|\bmapfile\b|\breadarray\b|\$\{\w+(?:,,?|\^\^?)\}|\|&|&>>|\bcoproc\b|;;&|local -n/;
    for (const nom of ['fichiers/installer-mac.sh', 'fichiers/mettre-a-jour-mac.sh', 'Installer sur Mac.command', 'Mettre à jour sur Mac.command']) {
      verifier(!bash4.test(lire(DIST, nom)), `Mac, ${path.basename(nom)} : aucune tournure de bash 4 (macOS fournit bash 3.2)`);
    }

    /* ---------- Windows : contrôles des scripts (PowerShell n'est pas exécuté ici) ---------- */
    for (const nom of ['installer-windows.ps1', 'mettre-a-jour-windows.ps1']) {
      const brut = fs.readFileSync(path.join(DIST, 'fichiers', nom));
      const texte = brut.toString('utf8').replace(/^﻿/, '');
      verifier(brut[0] === 0xef && brut[1] === 0xbb && brut[2] === 0xbf && !/[^\r]\n/.test(texte) && !texte.includes('{{'),
        `Windows, ${nom} : UTF-8 avec BOM, fins de ligne Windows, gabarit rempli`);
      const structure = structurePowerShell(texte);
      verifier(structure.erreur === null, `Windows, ${nom} : chaînes fermées, parenthèses et accolades équilibrées${structure.erreur ? ` (${structure.erreur})` : ''}`);
      const inconnues = variablesNonDefinies(structure.code);
      verifier(inconnues.length === 0, `Windows, ${nom} : toutes les variables utilisées sont définies${inconnues.length ? ` (inconnues : ${inconnues.join(', ')})` : ''}`);
    }
    const outilWindows = lire(DIST, 'fichiers', 'mettre-a-jour-windows.ps1');
    const installeurWindows = lire(DIST, 'fichiers', 'installer-windows.ps1');
    const exemple = structurePowerShell(outilWindows.replace(/^﻿/, '').replace(/\}(?=[^}]*$)/, '')).erreur
      && variablesNonDefinies(structurePowerShell(outilWindows.replace('-LiteralPath $fichierVersion)', () => '-LiteralPath $fichierVerison)')).code).includes('fichierverison');
    verifier(Boolean(exemple), 'Windows : le contrôle détecte bien une accolade manquante et une faute de frappe dans une variable');
    verifier(outilWindows.includes(`$depot = '${DEPOT}'`) && outilWindows.includes("'System32\\WindowsPowerShell\\v1.0\\powershell.exe'")
      && outilWindows.includes('$commande.SetValue(\'\', "`"$powershell`" -NoProfile -ExecutionPolicy Bypass -File `"$outil`"")'),
    'Windows : lien advent-of-casper:// confié à Windows PowerShell et à l’outil, sans le contenu du lien');
    verifier(/^param\(\[switch\]\$MiseAJour\)/m.test(installeurWindows) && outilWindows.includes('-File $installeur -MiseAJour')
      && outilWindows.includes('"advent-of-casper-$tag.zip"') && outilWindows.includes('"advent-of-casper-$tag\\fichiers\\installer-windows.ps1"'),
    'Windows : l’outil télécharge advent-of-casper-vX.Y.zip et lance son installer-windows.ps1 -MiseAJour');
    verifier(installeurWindows.includes("& (Join-Path $PSScriptRoot 'mettre-a-jour-windows.ps1') -Preparer"), 'Windows : l’installateur prépare le bouton');

    /* ---------- Page et zip publiés : ce dont dépendent les outils déjà installés ---------- */
    const page = lire(FICHIER);
    verifier(page.includes(`windows: 'Windows PowerShell', mac: '${NOM_OUTIL}'`), 'page : nomme l’outil comme le navigateur le fera (Windows PowerShell, Mettre à jour Advent of CASPer)');
    const contenuZip = JSON.parse(execFileSync('python3', ['-c', 'import json, sys, zipfile; print(json.dumps(zipfile.ZipFile(sys.argv[1]).namelist()))', ZIP_DIST], { encoding: 'utf8' }));
    const attendus = ['advent-of-casper.html', 'installer-windows.ps1', 'mettre-a-jour-windows.ps1', 'installer-mac.sh', 'mettre-a-jour-mac.sh'].map((f) => `${NOM}/fichiers/${f}`);
    verifier(attendus.every((f) => contenuZip.includes(f)), `zip ${NOM}.zip : dossier ${NOM}/fichiers attendu par les outils déjà installés`);
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
});
