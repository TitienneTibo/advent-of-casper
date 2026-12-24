// Calendrier des questions du jour : la question d'un jour déjà publié ne doit jamais changer,
// même quand de nouveaux scénarios sont ajoutés (champ « depuis » de src/scenarios.json).
// Usage : node tests/calendrier.cjs [fichier HTML]          compare avec tests/calendrier.json
//         node tests/calendrier.cjs --ajouter=AAAA-MM        ajoute un mois au fichier de référence
const fs = require('fs');
const path = require('path');
const { PAGE, Z, sansInsecables, executer, lancerNavigateur, nouveauContexte } = require('./outils.cjs');

const REFERENCE = path.join(__dirname, 'calendrier.json');
const reference = fs.existsSync(REFERENCE) ? JSON.parse(fs.readFileSync(REFERENCE, 'utf8')) : {};
const ajout = process.argv.slice(2).find((a) => a.startsWith('--ajouter='))?.slice('--ajouter='.length);

// Le titre est comparé sans tenir compte de la typographie (apostrophe courbe, espaces insécables).
const titreSimple = (texte) => sansInsecables(texte).replace(/’/g, "'");

function joursDuMois(mois) {
  const [annee, numero] = mois.split('-').map(Number);
  return new Date(Date.UTC(annee, numero, 0)).getUTCDate();
}

// Titre de la question de chaque jour du mois, lu dans l'interface le dernier jour du mois (tous les jours débloqués).
async function titresDuMois(navigateur, mois, bilan) {
  const nombre = joursDuMois(mois);
  const contexte = await nouveauContexte(navigateur, { heure: new Date(`${mois}-${String(nombre).padStart(2, '0')}T17:00:00Z`) });
  const p = bilan.surveiller(await contexte.newPage(), mois);
  await p.goto(`${PAGE}#jour`);
  await p.waitForSelector(`${Z} .exercice`);
  const titres = [];
  for (let jour = 1; jour <= nombre; jour += 1) {
    await p.click(`.jour[data-date="${mois}-${String(jour).padStart(2, '0')}"]`);
    await p.click(`${Z} >> text="Commencer"`);
    titres.push(titreSimple(await p.textContent(`${Z} .exercice h2`)));
  }
  await contexte.close();
  return titres;
}

executer('Calendrier des questions du jour', async (bilan) => {
  const navigateur = await lancerNavigateur();
  if (ajout) {
    if (!/^\d{4}-\d{2}$/.test(ajout)) throw new Error('Format attendu : --ajouter=AAAA-MM');
    reference[ajout] = await titresDuMois(navigateur, ajout, bilan);
    const trie = Object.fromEntries(Object.entries(reference).sort(([a], [b]) => a.localeCompare(b)));
    fs.writeFileSync(REFERENCE, `${JSON.stringify(trie, null, 2)}\n`);
    bilan.verifier(true, `${ajout} ajouté à tests/calendrier.json`);
  }
  bilan.verifier(Object.keys(reference).length > 0, `mois de référence : ${Object.keys(reference).join(', ') || 'aucun'}`);
  for (const [mois, attendus] of Object.entries(reference)) {
    const titres = await titresDuMois(navigateur, mois, bilan);
    const differences = attendus.map((titre, i) => (titre === titres[i] ? null : i + 1)).filter(Boolean);
    bilan.verifier(titres.length === attendus.length && differences.length === 0,
      `${mois} : les ${attendus.length} questions du jour sont inchangées${differences.length ? ` (différences les ${differences.join(', ')})` : ''}`);
    bilan.verifier(new Set(titres).size === titres.length, `${mois} : aucune question répétée dans le mois`);
  }
  await navigateur.close();
});
