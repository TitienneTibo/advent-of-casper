/* ==========================================================================
   Avis de nouvelle version
   Au plus une fois toutes les 20 heures, l'application demande à GitHub le numéro de la dernière
   version publiée (releases/latest du dépôt DEPOT_GITHUB, injecté par construire.py depuis
   src/publication.json). Rien d'autre n'est envoyé. Si la version publiée est plus récente,
   un bandeau l'annonce. Réglages > Mises à jour permet de désactiver l'avis.
   Copie installée (Installer sur Windows ou sur Mac) : le bouton « Mettre à jour maintenant » ouvre le lien
   advent-of-casper://mettre-a-jour, que le navigateur confie, après sa propre demande de permission,
   à l'outil de mise à jour installé sur l'ordinateur (src/installateurs/mettre-a-jour-*.ps1 et .sh).
   Ailleurs (dossier décompressé), le bandeau propose de télécharger le zip.
   ========================================================================== */
(() => {
  const HEURE = 60 * 60 * 1000;
  const DELAI_VERIFICATION = 20 * HEURE; // environ une vérification par jour
  const DELAI_APRES_ECHEC = HEURE; // pas d'Internet ou GitHub indisponible : nouvel essai une heure plus tard
  const DELAI_PLUS_TARD = 3 * 24 * HEURE; // « Plus tard » : le bandeau revient trois jours après
  const DELAI_REPONSE = 10000;
  const ADRESSE_API = `https://api.github.com/repos/${DEPOT_GITHUB}/releases/latest`;
  const PAGE_VERSIONS = `https://github.com/${DEPOT_GITHUB}/releases`;
  const SYSTEME = systemeInstallation(window.location.href); // 'windows', 'mac' ou null
  const LIEN_OUTIL_MAJ = 'advent-of-casper://mettre-a-jour';
  // Nom de l'outil dans la demande de permission du navigateur, et fichier de la mise à jour à la main.
  const NOM_OUTIL = { windows: 'Windows PowerShell', mac: 'Mettre à jour Advent of CASPer' };
  const FICHIER_MISE_A_JOUR = { windows: 'Mettre à jour sur Windows', mac: 'Mettre à jour sur Mac' };
  let majLancee = null; // version dont la mise à jour a été lancée depuis cette fenêtre

  const bandeau = $('bandeau-maj');
  const caseAvis = $('case-verifier-maj');
  const btnVerifier = $('btn-verifier-maj');
  const etatReglages = $('etat-maj');
  const etatNouveautes = $('etat-maj-nouveautes');
  let verificationEnCours = null;

  // État gardé sous la clé « maj » : essai et verifie (horodatages), echec, derniere, page, zip, publiee, plusTard.
  function lireEtat() {
    const etat = stockage.lire('maj', {});
    return etat && typeof etat === 'object' && !Array.isArray(etat) ? etat : {};
  }
  const modifierEtat = (changements) => stockage.ecrire('maj', { ...lireEtat(), ...changements });
  const avisActive = () => preferences.lire().verifierMaj !== false;

  // Garde seulement une adresse https://github.com/<dépôt>/<chemin>… : c'est un lien montré à l'utilisateur.
  function lienDuDepot(adresse, chemin) {
    try {
      const url = new URL(String(adresse));
      const debut = `/${DEPOT_GITHUB}/${chemin}`.toLowerCase();
      return url.protocol === 'https:' && url.host === 'github.com' && url.pathname.toLowerCase().startsWith(debut) ? url.href : null;
    } catch {
      return null;
    }
  }

  async function demanderDerniereVersion() {
    const controleur = new AbortController();
    const minuterie = window.setTimeout(() => controleur.abort(), DELAI_REPONSE);
    try {
      const reponse = await fetch(ADRESSE_API, {
        headers: { Accept: 'application/vnd.github+json' },
        cache: 'no-store',
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        signal: controleur.signal,
      });
      if (reponse.status === 404) return { derniere: null }; // aucune version publiée pour l'instant
      if (!reponse.ok) return { echec: 'github' };
      let donnees;
      try {
        donnees = await reponse.json();
      } catch {
        return { echec: 'github' };
      }
      const derniere = numeroVersion(donnees?.tag_name);
      if (!derniere) return { echec: 'github' };
      const zip = (Array.isArray(donnees.assets) ? donnees.assets : [])
        .find((fichier) => /^advent-of-casper-v[\d.]+\.zip$/i.test(String(fichier?.name)));
      const publiee = Date.parse(donnees.published_at);
      return {
        derniere,
        page: lienDuDepot(donnees.html_url, 'releases/'),
        zip: zip ? lienDuDepot(zip.browser_download_url, 'releases/download/') : null,
        publiee: Number.isNaN(publiee) ? null : publiee,
      };
    } catch {
      return { echec: 'reseau' };
    } finally {
      window.clearTimeout(minuterie);
    }
  }

  function verificationDue() {
    if (!avisActive() || navigator.onLine === false) return false;
    const etat = lireEtat();
    const essai = Number(etat.essai) || 0;
    const maintenant = Date.now();
    if (!essai || essai > maintenant) return true; // jamais vérifié, ou horloge de l'ordinateur reculée
    return maintenant - essai >= (etat.echec ? DELAI_APRES_ECHEC : DELAI_VERIFICATION);
  }

  // Vérification automatique (seulement si elle est due) ou demandée avec « Vérifier maintenant ».
  function verifier({ demandee = false } = {}) {
    if (verificationEnCours) return verificationEnCours;
    if (!demandee && !verificationDue()) return Promise.resolve();
    modifierEtat({ essai: Date.now() }); // une autre fenêtre ouverte ne refait pas la même demande
    verificationEnCours = demanderDerniereVersion()
      .then((resultat) => {
        const maintenant = Date.now();
        if (resultat.echec) modifierEtat({ essai: maintenant, echec: resultat.echec });
        else modifierEtat({ essai: maintenant, verifie: maintenant, echec: null, page: null, zip: null, publiee: null, ...resultat });
      })
      .finally(() => {
        verificationEnCours = null;
        rendre();
      });
    rendre();
    return verificationEnCours;
  }

  /* ---------- Affichage : bandeau, Réglages, Nouveautés ---------- */

  // Version publiée plus récente que celle-ci, ou null.
  function versionPlusRecente(etat) {
    const derniere = numeroVersion(etat.derniere);
    return derniere && comparerVersions(derniere, VERSION) > 0 ? derniere : null;
  }

  const lienExterne = (href, classe, ...contenu) => el('a', { href, class: classe, target: '_blank', rel: 'noopener noreferrer' },
    ...contenu, el('span', { class: 'visuellement-cache' }, ' (s’ouvre dans une nouvelle fenêtre)'));

  const lienZip = (etat) => etat.zip || etat.page || `${PAGE_VERSIONS}/latest`;

  const liensVersion = (etat, version) => [
    SYSTEME
      ? el('button', { type: 'button', class: 'bouton bouton-principal btn-mettre-a-jour', onclick: () => lancerMiseAJour(version) },
        icone('telecharger', 18), 'Mettre à jour maintenant')
      : lienExterne(lienZip(etat), 'bouton bouton-principal lien-telecharger-maj', icone('telecharger', 18), `Télécharger la version ${version}`),
    lienExterne(etat.page || `${PAGE_VERSIONS}/latest`, 'bouton lien-notes-maj', `Nouveautés de la ${version}`),
  ];

  // Copie installée : ce que fait le bouton; une fois la mise à jour lancée, quoi accepter et quoi faire si rien ne se passe.
  function aideMaj(etat, version) {
    if (majLancee !== version) {
      return [`« Mettre à jour maintenant » installe la version ${version}, puis l’ouvre dans une nouvelle fenêtre. Tes réponses sont gardées.`];
    }
    const suite = SYSTEME === 'windows'
      ? `une fenêtre affiche la progression, puis la version ${version} s’ouvre dans une nouvelle fenêtre.`
      : `après quelques secondes, la version ${version} s’ouvre dans une nouvelle fenêtre.`;
    return [
      `Mise à jour lancée. Si ton navigateur demande d’ouvrir « ${NOM_OUTIL[SYSTEME]} », accepte : ${suite} Tu pourras fermer celle-ci. Rien ne se passe? `,
      lienExterne(lienZip(etat), 'lien-zip-maj', 'Télécharge le zip'),
      `, décompresse-le, puis double-clique sur « ${FICHIER_MISE_A_JOUR[SYSTEME]} ».`,
    ];
  }
  // data-version-maj, pas data-version : app.js écrit le numéro de la version courante dans les éléments data-version.
  const paragrapheAide = (etat, version, attributs = {}) => el('p', { class: 'aide-maj', 'data-version-maj': version, ...attributs }, ...aideMaj(etat, version));

  // Le navigateur confie le lien à l'outil de mise à jour de l'ordinateur. La page reste ouverte :
  // seul le texte d'aide change, et le bouton garde le focus.
  function lancerMiseAJour(version) {
    majLancee = version;
    const etat = lireEtat();
    for (const aide of document.querySelectorAll('.aide-maj')) aide.replaceChildren(...aideMaj(etat, aide.dataset.versionMaj));
    window.location.href = LIEN_OUTIL_MAJ;
  }

  function reporter(version) {
    modifierEtat({ plusTard: { version, jusqua: Date.now() + DELAI_PLUS_TARD } });
    rendre();
    document.querySelector('.vue:not([hidden]) h1')?.focus();
  }

  function rendreBandeau(etat) {
    const version = avisActive() ? versionPlusRecente(etat) : null;
    const reporte = version && etat.plusTard?.version === version && Date.now() < Number(etat.plusTard.jusqua);
    const cle = version && !reporte ? `${version} ${etat.zip} ${etat.page}` : '';
    if (bandeau.dataset.cle === cle) return; // rien n'a changé : on garde le focus dans le bandeau
    bandeau.dataset.cle = cle;
    bandeau.hidden = !cle;
    if (!cle) {
      bandeau.replaceChildren();
      return;
    }
    bandeau.replaceChildren(el('div', { class: 'conteneur' },
      el('div', { class: 'bandeau-maj-texte' },
        el('p', { class: 'bandeau-maj-titre' }, `Nouvelle version disponible : Advent of CASPer ${version}`),
        SYSTEME
          ? paragrapheAide(etat, version, { role: 'status' })
          : el('p', {}, 'Télécharge le zip, décompresse-le, puis double-clique sur « Mettre à jour sur Windows » ou « Mettre à jour sur Mac ». Tes réponses sont gardées.')),
      el('div', { class: 'groupe-boutons' },
        ...liensVersion(etat, version),
        el('button', { type: 'button', class: 'bouton', onclick: () => reporter(version) }, 'Plus tard'))));
  }

  function rendreReglages(etat) {
    caseAvis.checked = avisActive();
    const version = versionPlusRecente(etat);
    const derniereVerification = etat.verifie ? `Dernière vérification : ${formatDateHeure(etat.verifie)}.` : '';
    let type = 'info';
    let contenu;
    if (verificationEnCours) {
      contenu = [el('p', {}, 'Vérification en cours…')];
    } else if (version) {
      const publiee = etat.publiee ? `, publiée le ${formatDateSimple(jourDe(etat.publiee))}` : '';
      contenu = [
        el('p', {}, el('strong', {}, `La version ${version} est disponible${publiee}.`), ` Tu utilises la version ${VERSION}.`),
        el('div', { class: 'groupe-boutons' }, ...liensVersion(etat, version)),
        ...(SYSTEME ? [paragrapheAide(etat, version)] : []),
      ];
    } else if (etat.echec) {
      type = 'avert';
      const raison = etat.echec === 'reseau' ? 'pas de connexion Internet, ou GitHub inaccessible' : 'GitHub n’a pas répondu correctement';
      contenu = [el('p', {}, `La dernière vérification n’a pas pu se faire (${raison}).${avisActive() ? ' Nouvel essai automatique dans une heure.' : ''}`)];
      if (derniereVerification) contenu.push(el('p', {}, `Tu avais la version la plus récente à la vérification précédente. ${derniereVerification}`));
    } else if (etat.verifie) {
      type = 'succes';
      contenu = [el('p', {}, etat.derniere ? 'Tu as la version la plus récente.' : 'Aucune version n’est encore publiée sur GitHub.', ` ${derniereVerification}`)];
    } else {
      contenu = [el('p', {}, avisActive()
        ? 'La vérification se fait toute seule quand Advent of CASPer est ouvert et que l’ordinateur est connecté à Internet.'
        : 'Aucune vérification n’a encore été faite.')];
    }
    if (!avisActive() && !verificationEnCours) {
      contenu.push(el('p', {}, 'L’avis de nouvelle version est désactivé : « Vérifier maintenant » fait une seule vérification.'));
    }
    etatReglages.className = `alerte alerte-${type} etat-maj`;
    etatReglages.replaceChildren(...contenu);
  }

  function rendreNouveautes(etat) {
    const version = avisActive() ? versionPlusRecente(etat) : null;
    etatNouveautes.replaceChildren(...(version ? [
      el('p', {}, el('strong', {}, `La version ${version} est disponible.`), ` Tu utilises la version ${VERSION}.`),
      el('div', { class: 'groupe-boutons' }, ...liensVersion(etat, version)),
      ...(SYSTEME ? [paragrapheAide(etat, version)] : []),
    ] : []));
  }

  function rendre() {
    const etat = lireEtat();
    rendreBandeau(etat);
    rendreReglages(etat);
    rendreNouveautes(etat);
  }

  /* ---------- Événements ---------- */

  caseAvis.addEventListener('change', () => {
    preferences.modifier({ verifierMaj: caseAvis.checked });
    signaler('preferences', { verifierMaj: caseAvis.checked });
    rendre();
    verifier();
  });
  btnVerifier.addEventListener('click', () => verifier({ demandee: true }));
  window.addEventListener('storage', (evenement) => {
    if ([`${PREFIXE_STOCKAGE}maj`, `${PREFIXE_STOCKAGE}prefs`].includes(evenement.key)) rendre();
  });
  // Une fenêtre restée ouverte plusieurs jours vérifie aussi (toujours au plus une fois toutes les 20 heures).
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') verifier();
  });
  window.addEventListener('online', () => verifier());
  window.setInterval(() => verifier(), HEURE);

  rendre();
  window.setTimeout(() => verifier(), 1500);
})();
