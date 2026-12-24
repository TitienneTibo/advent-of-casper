// Lance toutes les suites de tests, quelques-unes à la fois, et affiche un bilan. Code de sortie 1 si une suite échoue.
// Usage : node tests/tous.cjs [fichier HTML] [--complet pour voir chaque vérification]
const { spawn } = require('child_process');
const os = require('os');
const path = require('path');

const SUITES = ['accessibilite', 'apparence', 'maj', 'calendrier', 'fonctions', 'competences', 'personnelles', 'parcours', 'stockage', 'decompte', 'scripts'];
const EN_MEME_TEMPS = Math.max(2, Math.min(4, os.cpus().length));
const complet = process.argv.includes('--complet');
const fichier = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const attente = [...SUITES];
const debut = Date.now();
let total = 0;
let echecs = 0;

function lancer(nom) {
  return new Promise((fin) => {
    const depart = Date.now();
    const processus = spawn(process.execPath, [path.join(__dirname, `${nom}.cjs`), ...fichier.map((f) => path.resolve(f))]);
    let sortie = '';
    processus.stdout.on('data', (d) => { sortie += d; });
    processus.stderr.on('data', (d) => { sortie += d; });
    processus.on('close', (code) => {
      const bilan = /(\d+) vérification\(s\) réussie\(s\), (\d+) échec\(s\)/.exec(sortie);
      const rate = code !== 0 || !bilan || Number(bilan[1]) === 0;
      total += bilan ? Number(bilan[1]) : 0;
      if (rate) echecs += 1;
      console.log(`${rate ? 'ÉCHEC' : 'OK   '} ${nom.padEnd(14)} ${bilan ? bilan[0] : `arrêté (code ${code})`} en ${Math.round((Date.now() - depart) / 1000)} s`);
      if (complet || rate) console.log(sortie.split('\n').filter((l) => complet || !l.startsWith('OK')).join('\n'));
      fin();
    });
  });
}

async function ouvrier() {
  while (attente.length) await lancer(attente.shift());
}

Promise.all(Array.from({ length: EN_MEME_TEMPS }, ouvrier)).then(() => {
  console.log(`${total} vérifications réussies, ${echecs} suite(s) en échec, ${Math.round((Date.now() - debut) / 1000)} s`);
  process.exitCode = echecs ? 1 : 0;
});
