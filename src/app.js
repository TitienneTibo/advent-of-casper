/* ==========================================================================
   Application : navigation, thème, série de jours (flamme), aperçu de la caméra, nouveautés
   ========================================================================== */
(() => {
  /* ---------- Version et nouveautés ---------- */

  for (const noeud of document.querySelectorAll('[data-version]')) noeud.textContent = `v${VERSION}`;

  $('journal-versions').replaceChildren(...JOURNAL_VERSIONS.map((v, i) => el('article', { class: 'version', 'aria-labelledby': `version-${i}` },
    el('h2', { id: `version-${i}` }, `Version ${v.version}`, i === 0 ? el('span', { class: 'badge badge-accent' }, 'actuelle') : null),
    el('p', { class: 'date-version' }, formatDateSimple(v.date)),
    el('ul', {}, v.changements.map((changement) => el('li', {}, changement))))));

  // Bandeau affiché une fois après une mise à jour.
  const bandeau = $('bandeau-version');
  const derniereVue = preferences.lire().derniereVersionVue;
  if (derniereVue && derniereVue !== VERSION) {
    bandeau.hidden = false;
    $('texte-bandeau-version').textContent = `Advent of CASPer est maintenant à la version ${VERSION}.`;
  }
  preferences.modifier({ derniereVersionVue: VERSION });
  $('fermer-bandeau-version').addEventListener('click', () => {
    bandeau.hidden = true;
  });

  /* ---------- Navigation entre les vues (une seule page, sans serveur) ---------- */

  const NOMS_VUES = ['jour', 'pratique', 'competences', 'reglages', 'nouveautes'];
  const TITRES = { jour: 'Question du jour', pratique: 'Pratique illimitée', competences: 'Compétences', reglages: 'Réglages', nouveautes: 'Nouveautés' };
  let vueActive = null;

  function lireAdresse() {
    const brut = decodeURIComponent(window.location.hash.slice(1));
    if (/^\d{4}-\d{2}-\d{2}$/.test(brut)) return { vue: 'jour', param: brut }; // anciens liens #AAAA-MM-JJ
    const [vue, param] = brut.split('/');
    return NOMS_VUES.includes(vue) ? { vue, param: param || null } : { vue: 'jour', param: null };
  }

  function afficherVue({ vue, param }, focaliser) {
    if (vueActive && vueActive !== vue) VUES[vueActive]?.quitter?.();
    for (const nom of NOMS_VUES) $(`vue-${nom}`).hidden = nom !== vue;
    for (const lien of document.querySelectorAll('.nav-principale [data-vue]')) {
      if (lien.dataset.vue === vue) lien.setAttribute('aria-current', 'page');
      else lien.removeAttribute('aria-current');
    }
    document.title = `${TITRES[vue]} · Advent of CASPer`;
    vueActive = vue;
    VUES[vue]?.entrer?.(param);
    if (vue === 'nouveautes') bandeau.hidden = true;
    if (focaliser) {
      window.scrollTo(0, 0);
      $(`titre-vue-${vue}`)?.focus({ preventScroll: true });
    }
  }

  window.addEventListener('hashchange', () => afficherVue(lireAdresse(), true));

  /* ---------- Thème : bouton du menu (les trois choix sont dans Réglages) ---------- */

  const btnTheme = $('btn-theme');
  const majTheme = () => btnTheme.setAttribute('aria-pressed', themeSombre() ? 'true' : 'false');
  btnTheme.addEventListener('click', () => modifierApparence({ theme: themeSombre() ? 'clair' : 'sombre' }));
  document.addEventListener('casper:apparence', majTheme);
  majTheme();
  // Réglage changé dans une autre fenêtre.
  window.addEventListener('storage', (evenement) => {
    if (evenement.key !== `${PREFIXE_STOCKAGE}prefs`) return;
    appliquerApparence();
    signaler('preferences', { autreFenetre: true });
  });

  /* ---------- Date du jour (heure du Québec) ---------- */

  const rendreDate = () => {
    $('date-jour').textContent = majuscule(formatDateLongue(dateDuJour()));
  };
  rendreDate();
  document.addEventListener('casper:nouveau-jour', rendreDate);

  /* ---------- Série de jours : flamme dans le menu et carte du calendrier ---------- */

  const lienSerie = $('lien-serie');
  const carteSerie = $('carte-serie');
  const INITIALES = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];

  function rendreSerie() {
    const serie = serieJours.calculer();
    const etatTexte = { allumee: 'flamme allumée aujourd’hui', attente: 'flamme pas encore allumée aujourd’hui', eteinte: 'flamme éteinte' }[serie.etat];
    lienSerie.className = `badge-serie ludique serie-${serie.etat}`;
    lienSerie.replaceChildren(flamme(serie.etat, 24), el('strong', { class: 'nombre-serie' }, formatNombre(serie.actuelle)),
      el('span', { class: 'detail', 'aria-hidden': 'true' }, serie.actuelle >= 2 ? 'jours de suite' : 'jour de suite'),
      el('span', { class: 'visuellement-cache' }, ` : série de ${libelleSerie(serie.actuelle)}, ${etatTexte}. Voir le calendrier.`));

    const semaine = Array.from({ length: 7 }, (_, i) => decalerJour(serie.aujourdhui, i - 6));
    carteSerie.className = `carte carte-serie ludique serie-${serie.etat}`;
    carteSerie.replaceChildren(
      el('div', { class: 'serie-entete' },
        flamme(serie.etat, 56),
        el('div', {},
          el('h2', { id: 'titre-serie-jours' }, serie.actuelle ? libelleSerie(serie.actuelle) : 'Aucune série en cours'),
          el('p', { class: 'serie-etat' }, texteEtatSerie(serie)))),
      el('ol', { class: 'semaine', 'aria-label': 'Tes 7 derniers jours' }, semaine.map((jour) => {
        const fait = serie.jours.has(jour);
        const estAujourdhui = jour === serie.aujourdhui;
        return el('li', { class: `${fait ? 'fait' : 'pas-fait'}${estAujourdhui ? ' aujourdhui' : ''}` },
          el('span', { class: 'initiale', 'aria-hidden': 'true' }, INITIALES[dateUtc(jour).getUTCDay()]),
          flamme(fait ? 'allumee' : 'eteinte', 22),
          el('span', { class: 'visuellement-cache' }, `${formatJourSemaine(jour)}${estAujourdhui ? ' (aujourd’hui)' : ''} : ${fait ? 'au moins une réponse' : 'aucune réponse'}`));
      })),
      ...(serie.total > 0 ? [el('p', { class: 'serie-record' }, `Meilleure série : ${libelleSerie(serie.record)} · ${pluriel(serie.total, 'jour de pratique', 'jours de pratique')} au total`)] : []),
      el('button', {
        type: 'button',
        class: 'bouton-lien',
        onclick: () => {
          modifierApparence({ serieux: true });
          $('titre-vue-jour')?.focus();
          annoncerGlobal('Mode sérieux activé : la flamme et les paysages sont masqués. Tu peux les réafficher dans Réglages.');
        },
      }, 'Masquer la flamme (mode sérieux)'));
  }

  const annonceGlobale = el('div', { class: 'visuellement-cache', 'aria-live': 'polite' });
  document.body.append(annonceGlobale);
  function annoncerGlobal(texte) {
    annonceGlobale.textContent = '';
    window.setTimeout(() => {
      annonceGlobale.textContent = texte;
    }, 60);
  }

  document.addEventListener('casper:historique', rendreSerie);
  document.addEventListener('casper:nouveau-jour', rendreSerie);
  document.addEventListener('casper:preferences', rendreSerie);
  window.addEventListener('storage', (evenement) => {
    if (evenement.key?.startsWith(PREFIXE_STOCKAGE)) rendreSerie();
  });

  // Minuit, heure du Québec : la flamme et le calendrier passent au jour suivant, même si la page reste ouverte.
  let jourAffiche = dateDuJour();
  const verifierJour = () => {
    const jour = dateDuJour();
    if (jour === jourAffiche) return;
    jourAffiche = jour;
    signaler('nouveau-jour', { jour });
  };
  window.setInterval(verifierJour, 30000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') verifierJour();
  });
  rendreSerie();

  /* ---------- Aperçu de la caméra (rien n'est enregistré ni envoyé) ---------- */

  const btnCamera = $('btn-camera');
  const panneau = $('camera');
  const video = $('camera-video');
  const messageCamera = $('camera-message');
  const COINS = ['bas-droite', 'bas-gauche', 'haut-gauche', 'haut-droite'];
  let flux = null;

  function appliquerCoin(coin) {
    for (const c of COINS) panneau.classList.toggle(`coin-${c}`, c === coin);
  }
  appliquerCoin(COINS.includes(preferences.lire().coinCamera) ? preferences.lire().coinCamera : 'bas-droite');

  function majBouton() {
    const actif = Boolean(flux);
    btnCamera.setAttribute('aria-pressed', actif ? 'true' : 'false');
    $('btn-camera-texte').textContent = actif ? 'Masquer la caméra' : 'Caméra';
  }

  async function activerCamera() {
    messageCamera.textContent = '';
    if (!navigator.mediaDevices?.getUserMedia) {
      messageCamera.textContent = 'Ce navigateur ne permet pas d’utiliser la caméra ici. Ouvre Advent of CASPer avec Chrome ou Edge.';
      panneau.hidden = false;
      return;
    }
    try {
      flux = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false });
      video.srcObject = flux;
      panneau.hidden = false;
      await video.play().catch(() => {});
    } catch (erreur) {
      flux = null;
      const messages = {
        NotAllowedError: 'Accès à la caméra refusé. Autorise la caméra pour ce site dans ton navigateur, puis réessaie.',
        NotFoundError: 'Aucune caméra n’a été détectée sur cet appareil.',
        NotReadableError: 'La caméra est déjà utilisée par une autre application (Zoom, Teams…). Ferme-la, puis réessaie.',
      };
      messageCamera.textContent = messages[erreur?.name] || 'Impossible d’activer la caméra.';
      panneau.hidden = false;
    }
    majBouton();
  }

  function desactiverCamera() {
    flux?.getTracks().forEach((piste) => piste.stop());
    flux = null;
    video.srcObject = null;
    panneau.hidden = true;
    messageCamera.textContent = '';
    majBouton();
  }

  btnCamera.addEventListener('click', () => {
    if (flux || !panneau.hidden) desactiverCamera();
    else activerCamera();
  });
  $('camera-fermer').addEventListener('click', () => {
    desactiverCamera();
    btnCamera.focus();
  });
  $('camera-coin').addEventListener('click', () => {
    const actuel = COINS.find((c) => panneau.classList.contains(`coin-${c}`)) || 'bas-droite';
    const suivant = COINS[(COINS.indexOf(actuel) + 1) % COINS.length];
    appliquerCoin(suivant);
    preferences.modifier({ coinCamera: suivant });
  });
  window.addEventListener('pagehide', () => flux?.getTracks().forEach((piste) => piste.stop()));
  majBouton();

  /* ---------- Démarrage ---------- */

  afficherVue(lireAdresse(), false);
})();
