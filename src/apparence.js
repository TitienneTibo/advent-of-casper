// Démarrage et apparence de la page : lecture du stockage, thème (clair ou sombre), taille et mode sérieux.
// Ce script est placé dans l'en-tête, avant les styles.

// Stockage local prêt à être lu. Dans Chrome et Edge, une page ouverte depuis un fichier qui touche à son stockage trop tôt, avant
// que le navigateur ait fini d'enregistrer l'ouverture de la page, le voit vide jusqu'à sa fermeture : historique absent et réponses
// perdues. Seul le navigateur connaît l'état d'une autorisation : sa réponse arrive donc toujours après cet enregistrement.
// Rien ne touche au stockage avant cette promesse, ni ici ni dans le reste du code (vérifié par tests/stockage.cjs).
const stockagePret = (async () => {
  try {
    await Promise.race([
      navigator.permissions.query({ name: 'microphone' }),
      new Promise((suite) => { setTimeout(suite, 3000); }),
    ]);
  } catch {
    /* question impossible dans ce navigateur : l'app démarre tout de suite */
  }
})();

function poserApparence({ theme, taille, serieux } = {}) {
  const racine = document.documentElement;
  const sombre = theme === 'sombre' || (theme !== 'clair' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  racine.dataset.theme = sombre ? 'sombre' : 'clair';
  racine.dataset.taille = ['petite', 'grande', 'tres-grande'].includes(taille) ? taille : 'normale';
  racine.toggleAttribute('data-serieux', serieux === true);
}

// Applique les réglages enregistrés (clé « prefs » du stockage local).
function appliquerApparence() {
  let prefs = {};
  try {
    prefs = JSON.parse(localStorage.getItem('casper:v1:prefs')) || {};
  } catch {
    /* stockage indisponible : réglages par défaut */
  }
  poserApparence(prefs);
  document.dispatchEvent(new CustomEvent('casper:apparence'));
}

// En attendant : fond aux couleurs de l'ordinateur et contenu caché. La page s'affiche d'un coup, avec les bons réglages,
// quand le script principal a démarré (construire.py retire data-attente à ce moment).
poserApparence();
document.documentElement.setAttribute('data-attente', '');
stockagePret.then(() => {
  appliquerApparence();
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', appliquerApparence);
});
