/* ==========================================================================
   Vue « Question du jour » : calendrier, sélection déterministe, format des réponses
   ========================================================================== */
(() => {
  const zoneExercice = $('zone-exercice-jour');
  const titreMois = $('titre-mois');
  const corpsGrille = $('corps-grille');
  const btnPrecedent = $('mois-precedent');
  const btnSuivant = $('mois-suivant');
  const messageCalendrier = $('message-calendrier');

  const MOIS_ARCHIVES = 12;
  let aujourdhui = dateDuJour();
  let moisCourant = aujourdhui.slice(0, 7);
  const etat = { scenarios: scenariosOfficiels(), mois: moisCourant, selection: aujourdhui, focus: aujourdhui, exercice: null };

  function decalerMois(mois, delta) {
    const [annee, numero] = mois.split('-').map(Number);
    return isoDepuisUtc(new Date(Date.UTC(annee, numero - 1 + delta, 1))).slice(0, 7);
  }

  let moisMinimum = decalerMois(moisCourant, -MOIS_ARCHIVES);

  function joursDansMois(mois) {
    const [annee, numero] = mois.split('-').map(Number);
    return new Date(Date.UTC(annee, numero, 0)).getUTCDate();
  }

  function memeJourAutreMois(iso, delta) {
    const mois = decalerMois(iso.slice(0, 7), delta);
    return `${mois}-${deuxChiffres(Math.min(Number(iso.slice(8)), joursDansMois(mois)))}`;
  }

  // Générateur pseudo-aléatoire reproductible (mulberry32).
  function generateur(graine) {
    let a = graine >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Scénarios qui peuvent être tirés un mois donné : un nouveau scénario n'entre au calendrier qu'à partir
  // de son mois « depuis », pour que les questions des mois déjà commencés ne changent jamais.
  const bassinDuMois = (mois) => etat.scenarios.filter((s) => !s.depuis || s.depuis <= mois);

  // Sélection déterministe : chaque mois reçoit une permutation des scénarios officiels, calculée à partir du mois.
  // Tout le monde voit donc la même question le même jour, et aucune question ne revient dans un même mois
  // tant qu'il y a au moins 31 scénarios officiels. Les scénarios importés n'entrent jamais dans ce calcul.
  function scenarioDuJour(iso) {
    const liste = bassinDuMois(iso.slice(0, 7));
    const alea = generateur(hacher(`advent-of-casper:${iso.slice(0, 7)}`));
    const ordre = liste.map((_, i) => i);
    for (let i = ordre.length - 1; i > 0; i -= 1) {
      const j = Math.floor(alea() * (i + 1));
      [ordre[i], ordre[j]] = [ordre[j], ordre[i]];
    }
    return liste[ordre[(Number(iso.slice(8, 10)) - 1) % ordre.length]];
  }

  // Format de réponse : écrit seulement (par défaut), vidéo seulement, ou celui du scénario (mélangé).
  const formatPour = (scenario) => (formatJour() === 'mixte' ? scenario.type : formatJour());
  const cleBrouillon = (iso, format) => `brouillon:jour:${iso}:${format}`;

  // Les brouillons de la version 1.3 n'avaient pas de format : ils étaient dans le format du scénario.
  function migrerBrouillon(iso, scenario) {
    const ancien = stockage.lire(`brouillon:jour:${iso}`, null);
    if (!ancien) return;
    const cle = cleBrouillon(iso, scenario.type);
    if (stockage.lire(cle, null) === null) stockage.ecrire(cle, ancien);
    stockage.supprimer(`brouillon:jour:${iso}`);
  }

  // Une question commencée rouvre dans le format de son brouillon, même si le format préféré a changé depuis.
  function formatAvecBrouillon(iso, prefere) {
    const autre = prefere === 'video' ? 'ecrit' : 'video';
    const brouillon = (format) => stockage.lire(cleBrouillon(iso, format), null) !== null;
    return !brouillon(prefere) && brouillon(autre) ? autre : prefere;
  }

  function dateValide(iso) {
    if (typeof iso !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
    const date = dateUtc(iso);
    return !Number.isNaN(date.getTime()) && isoDepuisUtc(date) === iso && iso <= aujourdhui && iso.slice(0, 7) >= moisMinimum;
  }

  const tentativesDuJour = (iso, liste) => liste.filter((t) => t.source === 'jour' && t.jour === iso);

  function boutonJour(iso, liste, joursBrouillon) {
    const futur = iso > aujourdhui;
    const faite = !futur && tentativesDuJour(iso, liste).length > 0;
    const brouillon = !futur && !faite && joursBrouillon.has(iso);
    const classes = ['jour'];
    const libelle = [formatDateLongue(iso)];
    let texteEtat = iso === aujourdhui ? 'Aujourd’hui' : 'Disponible';
    let nomIcone = null;
    if (iso === aujourdhui) {
      classes.push('aujourdhui');
      libelle.push('aujourd’hui');
    }
    if (futur) {
      classes.push('verrouille');
      texteEtat = 'Verrouillée';
      nomIcone = 'cadenas';
      libelle.push('verrouillée');
    } else if (faite) {
      classes.push('fait');
      texteEtat = 'Faite';
      nomIcone = 'coche';
      libelle.push('faite, réponse enregistrée');
    } else if (brouillon) {
      classes.push('en-cours');
      texteEtat = 'En cours';
      nomIcone = 'crayon';
      libelle.push('brouillon en cours');
    } else {
      libelle.push('question disponible');
    }
    if (!futur && formatJour() === 'mixte') {
      const type = scenarioDuJour(iso).type;
      classes.push(`marque-${type}`);
      libelle.push(type === 'video' ? 'format vidéo simulée' : 'format écrit');
    }
    if (iso === etat.selection) {
      classes.push('selectionne');
      libelle.push('affichée');
    }
    return el('button', {
      type: 'button',
      class: classes.join(' '),
      'data-date': iso,
      tabindex: iso === etat.focus ? '0' : '-1',
      'aria-label': libelle.join(', '),
      'aria-disabled': futur ? 'true' : null,
      'aria-current': iso === aujourdhui ? 'date' : null,
    },
    el('span', { class: 'numero' }, String(Number(iso.slice(8)))),
    el('span', { class: 'etat' }, nomIcone ? icone(nomIcone, 14) : null, el('span', { class: 'etat-texte' }, texteEtat)));
  }

  function rendreCalendrier() {
    const mois = etat.mois;
    titreMois.textContent = formatMois(mois);
    btnPrecedent.disabled = mois <= moisMinimum;
    btnSuivant.disabled = mois >= moisCourant;
    if (!etat.focus.startsWith(mois)) {
      etat.focus = etat.selection.startsWith(mois) ? etat.selection : mois === moisCourant ? aujourdhui : `${mois}-01`;
    }
    const liste = historique.lister();
    const joursBrouillon = new Set(stockage.cles('brouillon:jour:').map((cle) => cle.slice('brouillon:jour:'.length, 'brouillon:jour:'.length + 10)));
    const lignes = [];
    let cellules = [];
    for (let i = 0; i < dateUtc(`${mois}-01`).getUTCDay(); i += 1) cellules.push(el('td'));
    for (let jour = 1; jour <= joursDansMois(mois); jour += 1) {
      cellules.push(el('td', {}, boutonJour(`${mois}-${deuxChiffres(jour)}`, liste, joursBrouillon)));
      if (cellules.length === 7) {
        lignes.push(el('tr', {}, cellules));
        cellules = [];
      }
    }
    if (cellules.length) {
      while (cellules.length < 7) cellules.push(el('td'));
      lignes.push(el('tr', {}, cellules));
    }
    corpsGrille.replaceChildren(...lignes);
    const mixte = formatJour() === 'mixte';
    for (const item of document.querySelectorAll('.legende [data-mixte]')) item.hidden = !mixte;
  }

  // formatForce : refaire une question déjà faite dans l'autre format.
  function ouvrirJour(iso, focaliser, formatForce = null) {
    etat.selection = iso;
    etat.focus = iso;
    etat.mois = iso.slice(0, 7);
    messageCalendrier.textContent = '';
    history.replaceState(null, '', `#jour/${iso}`);
    etat.exercice?.detruire();
    const conteneur = el('div');
    zoneExercice.replaceChildren(conteneur);
    const liste = historique.lister();
    const officiel = scenarioDuJour(iso);
    migrerBrouillon(iso, officiel);
    const derniere = formatForce ? null : tentativesDuJour(iso, liste).at(-1) || null;
    let scenario = officiel;
    if (derniere && derniere.scenarioId !== officiel.id) {
      const { scenario: instantane } = validerScenario(derniere.scenario || {});
      if (instantane) scenario = { ...instantane, id: derniere.scenarioId, origine: 'officiel', source: 'original' };
    }
    const format = derniere ? (derniere.type === 'video' ? 'video' : 'ecrit') : formatForce || formatAvecBrouillon(iso, formatPour(scenario));
    const exercice = new Exercice({
      racine: conteneur,
      scenario,
      format,
      cleBrouillon: cleBrouillon(iso, format),
      source: 'jour',
      jour: iso,
      surtitre: `Question du ${formatDateLongue(iso)}${iso === aujourdhui ? ' (aujourd’hui)' : ''}`,
      tentativeExistante: derniere,
      surEnregistrement: () => rendreCalendrier(),
    });
    etat.exercice = exercice;
    if (formatForce) {
      const precedente = tentativesDuJour(iso, liste).at(-1);
      if (precedente && !exercice.tentativePrecedente) {
        exercice.tentativePrecedente = precedente;
        exercice.afficherNotePrecedente();
      }
    } else if (derniere) {
      const autre = formatPour(scenario);
      if (autre !== format) {
        exercice.zoneSuite?.append(el('button', {
          type: 'button',
          class: 'bouton',
          onclick: () => ouvrirJour(iso, true, autre),
        }, icone(autre === 'video' ? 'video' : 'crayon'), autre === 'video' ? 'Refaire en vidéo simulée' : 'Refaire à l’écrit'));
      }
    }
    rendreCalendrier();
    if (focaliser) conteneur.querySelector('h2')?.focus();
  }

  function changerMois(delta, bouton) {
    const cible = decalerMois(etat.mois, delta);
    if (cible < moisMinimum || cible > moisCourant) return;
    etat.mois = cible;
    rendreCalendrier();
    if (bouton.disabled) (bouton === btnPrecedent ? btnSuivant : btnPrecedent).focus();
  }

  corpsGrille.addEventListener('click', (evenement) => {
    const bouton = evenement.target.closest('button.jour');
    if (!bouton) return;
    const iso = bouton.dataset.date;
    etat.focus = iso;
    if (iso > aujourdhui) {
      messageCalendrier.textContent = `Cette question sera débloquée le ${formatDateLongue(iso)}, à minuit (heure du Québec).`;
      return;
    }
    ouvrirJour(iso, true);
  });

  corpsGrille.addEventListener('keydown', (evenement) => {
    const bouton = evenement.target.closest('button.jour');
    if (!bouton) return;
    const iso = bouton.dataset.date;
    const date = dateUtc(iso);
    let cible = null;
    switch (evenement.key) {
      case 'ArrowLeft': date.setUTCDate(date.getUTCDate() - 1); break;
      case 'ArrowRight': date.setUTCDate(date.getUTCDate() + 1); break;
      case 'ArrowUp': date.setUTCDate(date.getUTCDate() - 7); break;
      case 'ArrowDown': date.setUTCDate(date.getUTCDate() + 7); break;
      case 'Home': date.setUTCDate(date.getUTCDate() - date.getUTCDay()); break;
      case 'End': date.setUTCDate(date.getUTCDate() + (6 - date.getUTCDay())); break;
      case 'PageUp': cible = memeJourAutreMois(iso, -1); break;
      case 'PageDown': cible = memeJourAutreMois(iso, 1); break;
      default: return;
    }
    evenement.preventDefault();
    cible = cible || isoDepuisUtc(date);
    if (cible.slice(0, 7) < moisMinimum || cible.slice(0, 7) > moisCourant) return;
    etat.focus = cible;
    etat.mois = cible.slice(0, 7);
    rendreCalendrier();
    corpsGrille.querySelector(`[data-date="${cible}"]`)?.focus();
  });

  btnPrecedent.addEventListener('click', () => changerMois(-1, btnPrecedent));
  btnSuivant.addEventListener('click', () => changerMois(1, btnSuivant));

  window.addEventListener('storage', (evenement) => {
    if (evenement.key === `${PREFIXE_STOCKAGE}historique`) rendreCalendrier();
  });
  document.addEventListener('casper:historique', () => rendreCalendrier());

  // Nouveau format choisi (ici ou dans Réglages) : s'applique tout de suite si la question n'est pas commencée.
  lierChoixFormat('format-jour');
  document.addEventListener('casper:preferences', (evenement) => {
    if (!evenement.detail?.formatJour) return;
    rendreCalendrier();
    const ex = etat.exercice;
    if (!ex || ex.detruit) return;
    if (ex.etat === 'pret' || ex.etat === 'fini') {
      ouvrirJour(etat.selection, false);
      const ouvert = etat.exercice;
      if (ouvert && !ouvert.tentativeCourante && ouvert.format !== formatPour(ouvert.scenario)) {
        messageCalendrier.textContent = 'Cette question garde le format de ton brouillon commencé. Le nouveau format s’applique aux autres questions.';
      }
    } else {
      messageCalendrier.textContent = 'Le nouveau format s’appliquera à la prochaine question que tu ouvriras.';
    }
  });

  // Minuit est passé (heure du Québec) pendant que la page était ouverte : la nouvelle question se débloque.
  document.addEventListener('casper:nouveau-jour', () => {
    const nouvelle = dateDuJour();
    if (nouvelle === aujourdhui) return;
    aujourdhui = nouvelle;
    moisCourant = aujourdhui.slice(0, 7);
    moisMinimum = decalerMois(moisCourant, -MOIS_ARCHIVES);
    rendreCalendrier();
  });

  VUES.jour = {
    // param : une date AAAA-MM-JJ (archive) ou rien (aujourd'hui).
    entrer(param) {
      const iso = dateValide(param) ? param : aujourdhui;
      if (etat.exercice && !etat.exercice.detruit && etat.selection === iso) {
        history.replaceState(null, '', `#jour/${iso}`);
        rendreCalendrier();
        return;
      }
      ouvrirJour(iso, false);
    },
    quitter() {
      etat.exercice?.detruire();
      etat.exercice = null;
    },
  };
})();
