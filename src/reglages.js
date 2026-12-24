/* ==========================================================================
   Vue « Réglages » : thème, taille, mode sérieux, format des questions du jour, sauvegarde des données
   ========================================================================== */
(() => {
  const caseSerieux = $('case-serieux');
  const etatSerieux = $('etat-serieux');
  const btnSauvegarder = $('btn-sauvegarder');
  const champRestaurer = $('fichier-restaurer');
  const resultatSauvegarde = $('resultat-sauvegarde');

  /* ---------- Thème et taille ---------- */

  // Relie un groupe de boutons radio à un réglage d'affichage (theme ou taille).
  function lierApparence(nom, defaut) {
    const boutons = [...document.querySelectorAll(`input[type="radio"][name="${nom}"]`)];
    const synchroniser = () => {
      const actuel = preferences.lire()[nom];
      const valeur = boutons.some((b) => b.value === actuel) ? actuel : defaut;
      for (const bouton of boutons) bouton.checked = bouton.value === valeur;
    };
    for (const bouton of boutons) {
      bouton.addEventListener('change', () => {
        if (bouton.checked) modifierApparence({ [nom]: bouton.value });
      });
    }
    document.addEventListener('casper:preferences', synchroniser);
    synchroniser();
  }
  lierApparence('theme', 'auto');
  lierApparence('taille', 'normale');

  /* ---------- Mode sérieux ---------- */

  function rendreSerieux() {
    caseSerieux.checked = modeSerieux();
    etatSerieux.textContent = modeSerieux()
      ? 'Mode sérieux activé : la flamme, la série de jours, les messages d’encouragement et les paysages sont masqués.'
      : 'La flamme et la série de jours sont affichées.';
  }

  caseSerieux.addEventListener('change', () => modifierApparence({ serieux: caseSerieux.checked }));
  document.addEventListener('casper:preferences', rendreSerieux);

  lierChoixFormat('format-jour-reglages');

  /* ---------- Sauvegarde et restauration des données ---------- */

  // Réglages repris d'une sauvegarde quand ils n'ont jamais été choisis ici : ceux de cet ordinateur gardent la priorité.
  const REGLAGES_SAUVEGARDES = ['theme', 'taille', 'serieux', 'formatJour', 'strict', 'consignesCopie', 'modeCompetences', 'testCasper', 'testAjoute'];

  async function lireJson(fichier) {
    if (fichier.size > 5_000_000) throw new Error('Fichier trop volumineux (5 Mo au maximum).');
    try {
      return JSON.parse(await fichier.text());
    } catch {
      throw new Error('Ce fichier ne contient pas de JSON valide.');
    }
  }

  btnSauvegarder.addEventListener('click', () => {
    const donnees = {};
    for (const cle of stockage.cles('')) donnees[cle] = stockage.lire(cle, null);
    donnees['jours-actifs'] = [...serieJours.jours()].sort();
    const sauvegarde = { application: 'advent-of-casper', version: VERSION, date: new Date().toISOString(), donnees };
    telechargerFichier(`advent-of-casper-sauvegarde-${dateDuJour()}.json`, JSON.stringify(sauvegarde, null, 2));
    resultatSauvegarde.className = 'alerte alerte-succes';
    resultatSauvegarde.replaceChildren(el('p', {},
      `Sauvegarde téléchargée (${pluriel(historique.lister().length, 'réponse', 'réponses')}). Garde ce fichier : il permet de retrouver tes données dans un autre navigateur ou sur un autre ordinateur.`));
  });

  // Fusionne une sauvegarde avec les données actuelles, sans rien effacer.
  function restaurer(sauvegarde) {
    if (!sauvegarde || sauvegarde.application !== 'advent-of-casper' || !sauvegarde.donnees || typeof sauvegarde.donnees !== 'object') {
      throw new Error('Ce fichier n’est pas une sauvegarde d’Advent of CASPer.');
    }
    const d = sauvegarde.donnees;
    let reponses = 0;
    if (Array.isArray(d.historique)) {
      const parId = new Map(historique.lister().map((t) => [t.id, t]));
      for (const t of d.historique.filter(tentativeValide)) {
        if (!parId.has(t.id)) reponses += 1;
        parId.set(t.id, t);
      }
      const fusion = [...parId.values()].sort((a, b) => String(a.date).localeCompare(String(b.date))).slice(-MAX_HISTORIQUE);
      stockage.ecrire('historique', fusion);
      for (const t of fusion) {
        const instant = Date.parse(t.date);
        if (!Number.isNaN(instant)) serieJours.noter(jourDe(instant));
      }
    }
    serieJours.fusionner(d['jours-actifs']);
    let scenarios = 0;
    if (Array.isArray(d['scenarios-perso'])) {
      const parId = new Map((stockage.lire('scenarios-perso', []) || []).map((s) => [s.id, s]));
      for (const s of d['scenarios-perso']) {
        if (s && typeof s.id === 'string' && validerScenario(s).scenario) {
          if (!parId.has(s.id)) scenarios += 1;
          parId.set(s.id, s);
        }
      }
      stockage.ecrire('scenarios-perso', [...parId.values()].slice(-200));
    }
    const situations = resultatsCompetences.fusionner(d.competences);
    let brouillons = 0;
    for (const [cle, valeur] of Object.entries(d)) {
      const permise = cle.startsWith('brouillon:') || cle === 'serie';
      if (permise && stockage.lire(cle, null) === null) {
        stockage.ecrire(cle, valeur);
        if (cle.startsWith('brouillon:')) brouillons += 1;
      }
    }
    const ici = preferences.lire();
    const reglages = Object.fromEntries(REGLAGES_SAUVEGARDES
      .filter((nom) => (ici[nom] ?? null) === null && (d.prefs?.[nom] ?? null) !== null)
      .map((nom) => [nom, d.prefs[nom]]));
    preferences.modifier(reglages);
    appliquerApparence();
    return { reponses, scenarios, situations, brouillons, reglages };
  }

  champRestaurer.addEventListener('change', async () => {
    const fichier = champRestaurer.files?.[0];
    if (!fichier) return;
    resultatSauvegarde.replaceChildren();
    let reglages = {};
    try {
      const bilan = restaurer(await lireJson(fichier));
      reglages = bilan.reglages;
      resultatSauvegarde.className = 'alerte alerte-succes';
      resultatSauvegarde.append(el('p', {},
        `Sauvegarde restaurée : ${pluriel(bilan.reponses, 'réponse ajoutée', 'réponses ajoutées')}, ${pluriel(bilan.situations, 'situation de compétences ajoutée', 'situations de compétences ajoutées')}, ${pluriel(bilan.scenarios, 'scénario importé ajouté', 'scénarios importés ajoutés')}, ${pluriel(bilan.brouillons, 'brouillon ajouté', 'brouillons ajoutés')}. Rien n’a été effacé.${Object.keys(reglages).length ? ' Les réglages que tu n’avais pas encore choisis ici viennent de la sauvegarde.' : ''}`));
    } catch (erreur) {
      resultatSauvegarde.className = 'alerte alerte-erreur';
      resultatSauvegarde.append(el('p', {}, erreur.message));
    } finally {
      champRestaurer.value = '';
      signaler('historique', { restauration: true });
      signaler('preferences', { ...reglages, restauration: true });
    }
  });

  VUES.reglages = {
    entrer() {
      rendreSerieux();
    },
  };
  rendreSerieux();
})();
