/* ==========================================================================
   Décompte avant le Casper : jours restants avant chaque séance officielle (src/dates-casper.json),
   dans la carte de la question du jour et dans le menu. La personne peut choisir sa séance
   (réglage testCasper) et ajouter une autre date (réglage testAjoute).
   ========================================================================== */
(() => {
  const carte = $('carte-decompte');
  const lien = $('lien-decompte');
  const DATE = /^\d{4}-\d{2}-\d{2}$/;

  const joursAvant = (iso) => Math.round((dateUtc(iso) - dateUtc(dateDuJour())) / 86_400_000);
  const dateReelle = (iso) => typeof iso === 'string' && DATE.test(iso) && isoDepuisUtc(dateUtc(iso)) === iso;
  const formatHeure = (heure) => {
    const [h, m] = heure.split(':').map(Number);
    return m ? `${h} h ${deuxChiffres(m)}` : `${h} h`;
  };

  // Séances à venir (le jour même compris), officielles et ajoutée, de la plus proche à la plus lointaine.
  function seancesAVenir() {
    const ajoutee = preferences.lire().testAjoute;
    const liste = DATES_CASPER.seances.map((s) => ({ ...s, officielle: true }));
    if (dateReelle(ajoutee) && !liste.some((s) => s.date === ajoutee)) liste.push({ date: ajoutee, heure: null, officielle: false });
    return liste.filter((s) => joursAvant(s.date) >= 0).sort((a, b) => a.date.localeCompare(b.date));
  }

  function texteReste(n) {
    if (n === 0) return { valeur: 'Aujourd’hui', unite: null };
    if (n === 1) return { valeur: 'Demain', unite: null };
    return { valeur: formatNombre(n), unite: 'jours' };
  }

  function choisir(date) {
    preferences.modifier({ testCasper: date });
    signaler('preferences', { testCasper: date });
  }

  // Redessine la carte, puis replace le focus sur le même bouton (ou sur le titre s'il a disparu).
  function redessiner(cible) {
    rendre();
    (cible ? carte.querySelector(cible) : null)?.focus();
    if (!carte.contains(document.activeElement)) $('titre-decompte')?.focus();
  }

  function rendreSeance(seance, choisie) {
    const n = joursAvant(seance.date);
    const { valeur, unite } = texteReste(n);
    const estChoisie = seance.date === choisie;
    return el('li', { class: `seance${estChoisie ? ' choisie' : ''}` },
      el('p', { class: `reste${unite ? '' : ' mot'}` }, el('strong', {}, valeur), unite ? ` ${unite}` : null),
      el('p', { class: 'quand' }, majuscule(formatDateLongue(seance.date))),
      el('p', { class: 'heure' }, seance.heure ? `à ${formatHeure(seance.heure)}` : 'Date que tu as ajoutée'),
      el('div', { class: 'groupe-boutons' },
        el('button', {
          type: 'button',
          class: 'bouton bouton-petit',
          'data-seance': seance.date,
          'aria-pressed': estChoisie ? 'true' : 'false',
          'aria-label': `C’est mon test : ${formatDateLongue(seance.date)}`,
          onclick: () => {
            choisir(estChoisie ? null : seance.date);
            redessiner(`[data-seance="${seance.date}"]`);
          },
        }, estChoisie ? icone('coche', 16) : null, estChoisie ? 'Mon test' : 'C’est mon test'),
        seance.officielle ? null : el('button', {
          type: 'button',
          class: 'bouton bouton-petit',
          onclick: () => {
            preferences.modifier({ testAjoute: null, ...(estChoisie ? { testCasper: null } : {}) });
            signaler('preferences', { testCasper: null });
            redessiner(null);
          },
        }, 'Retirer')));
  }

  function formulaireDate() {
    const champ = el('input', { type: 'date', id: 'date-ajoutee', min: dateDuJour(), required: true });
    const formulaire = el('form', { class: 'ajout-date' },
      el('div', { class: 'champ' }, el('label', { for: 'date-ajoutee' }, 'Date de ton test'), champ),
      el('button', { type: 'submit', class: 'bouton' }, 'Ajouter'));
    formulaire.addEventListener('submit', (evenement) => {
      evenement.preventDefault();
      if (!dateReelle(champ.value) || joursAvant(champ.value) < 0) return;
      preferences.modifier({ testAjoute: champ.value });
      choisir(champ.value);
      redessiner(`[data-seance="${champ.value}"]`);
    });
    return el('details', {}, el('summary', {}, 'Ajouter une autre date'), formulaire);
  }

  function rendre() {
    const seances = seancesAVenir();
    const voulue = preferences.lire().testCasper;
    const choisie = seances.some((s) => s.date === voulue) ? voulue : null;
    remplir(carte,
      el('h2', { id: 'titre-decompte', tabindex: '-1' }, 'Décompte avant le Casper'),
      seances.length
        ? el('ul', { class: 'seances' }, seances.map((s) => rendreSeance(s, choisie)))
        : el('p', {}, `Aucune séance à venir n’est connue pour le cycle ${DATES_CASPER.cycle}.`),
      el('p', { class: 'aide' },
        `Séances du Casper en français, cycle ${DATES_CASPER.cycle}, à l’heure du Québec, vérifiées le ${formatDateSimple(DATES_CASPER.verifie)}. Certains programmes n’acceptent pas les dernières séances, et il faut réserver au moins trois jours d’avance : confirme sur la page `,
        el('a', { href: DATES_CASPER.page_officielle, target: '_blank', rel: 'noopener noreferrer' },
          'Dates et frais d’Acuity Insights', el('span', { class: 'visuellement-cache' }, ' (s’ouvre dans une nouvelle fenêtre)')), '.'),
      formulaireDate());

    const principale = seances.find((s) => s.date === choisie) || seances[0];
    lien.hidden = !principale;
    if (!principale) return;
    const n = joursAvant(principale.date);
    const quand = n === 0 ? 'aujourd’hui' : n === 1 ? 'demain' : `dans ${pluriel(n, 'jour', 'jours')}`;
    lien.replaceChildren(
      icone('drapeau', 22),
      el('strong', { 'aria-hidden': 'true' }, formatNombre(n)),
      el('span', { class: 'detail', 'aria-hidden': 'true' }, `${n >= 2 ? 'jours' : 'jour'} avant le test`),
      el('span', { class: 'visuellement-cache' }, `${choisie ? 'Ton test Casper' : 'Prochain test Casper'} : ${quand}, le ${formatDateLongue(principale.date)}. Voir le décompte.`));
  }

  // Le lien du menu mène à la carte, même si une autre vue est affichée.
  lien.addEventListener('click', (evenement) => {
    evenement.preventDefault();
    if ($('vue-jour').hidden) window.location.hash = '#jour';
    window.setTimeout(() => {
      carte.scrollIntoView({ block: 'start' });
      $('titre-decompte')?.focus({ preventScroll: true });
    }, 60);
  });

  document.addEventListener('casper:nouveau-jour', rendre);
  document.addEventListener('casper:preferences', (evenement) => {
    const detail = evenement.detail || {};
    if ('restauration' in detail || 'autreFenetre' in detail) rendre();
    else if ('testCasper' in detail && !carte.contains(document.activeElement)) rendre();
  });
  rendre();
})();
