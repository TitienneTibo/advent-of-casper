// Apparence de la page : thème (clair ou sombre), taille et mode sérieux.
// Ce script est placé dans l'en-tête, avant les styles, pour que la page s'affiche tout de suite avec les bons réglages.
// Les réglages viennent de la clé « prefs » du stockage local (theme, taille, serieux).
function appliquerApparence() {
  let prefs = {};
  try {
    prefs = JSON.parse(localStorage.getItem('casper:v1:prefs')) || {};
  } catch {
    /* stockage indisponible : réglages par défaut */
  }
  const racine = document.documentElement;
  const sombre = prefs.theme === 'sombre' || (prefs.theme !== 'clair' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  racine.dataset.theme = sombre ? 'sombre' : 'clair';
  racine.dataset.taille = ['petite', 'grande', 'tres-grande'].includes(prefs.taille) ? prefs.taille : 'normale';
  racine.toggleAttribute('data-serieux', prefs.serieux === true);
  document.dispatchEvent(new CustomEvent('casper:apparence'));
}
appliquerApparence();
window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', appliquerApparence);
