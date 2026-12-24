/* ==========================================================================
   Vue « Pratique illimitée » : tirage, série de 5, historique, import
   ========================================================================== */
(() => {
  const annoncePage = $('annonce-pratique');
  const filtreCompetence = $('filtre-competence');
  const filtreType = $('filtre-type');
  const filtreLongueur = $('filtre-longueur');
  const filtrePersonnelles = $('filtre-personnelles'); // questions personnelles : sur soi, en plus des mises en situation
  const filtrePerso = $('filtre-perso'); // scénarios importés
  const compteFiltre = $('compte-filtre');
  const btnTirer = $('btn-tirer');
  const btnSerie = $('btn-serie');
  const zoneSerie = $('zone-serie');
  const zoneExercice = $('zone-exercice-pratique');
  const zoneProgres = $('zone-progres');
  const btnEffacer = $('btn-effacer-historique');
  const champFichier = $('fichier-import');
  const resultatImport = $('resultat-import');
  const comptePerso = $('compte-perso');
  const btnModele = $('btn-modele');
  const btnSupprimerPerso = $('btn-supprimer-perso');
  const modeleImport = $('modele-import');

  const TAILLE_SERIE = 5;
  const MAX_PERSO = 200;
  const MODELE_IMPORT = [
    {
      id: 'mon-scenario-1',
      type: 'écrit',
      titre: 'Titre court du scénario',
      role: 'Tu es bénévole dans un organisme communautaire.',
      description: 'Décris la situation en quelques phrases : le contexte, les personnes concernées et le dilemme.',
      questions: ['Que fais-tu?', 'Pourquoi choisis-tu cette approche?'],
      competences: ['éthique', 'communication'],
    },
  ];
  const etat = {
    officiels: scenariosOfficiels(),
    exercice: null,
    recents: [],
    serie: null,
    modeSerie: false,
    historiqueComplet: false,
    aRouvrir: null,
  };

  const annoncer = (texte) => {
    annoncePage.textContent = '';
    window.setTimeout(() => {
      annoncePage.textContent = texte;
    }, 60);
  };

  const melanger = (liste) => {
    const copie = [...liste];
    for (let i = copie.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [copie[i], copie[j]] = [copie[j], copie[i]];
    }
    return copie;
  };

  const trouverScenario = (id) => [...etat.officiels, ...questionsPersonnelles(), ...scenariosPersonnels()].find((s) => s.id === id) || null;
  const estTentative = (valeur) => typeof valeur === 'string' && valeur.startsWith('t-');

  /* ---------- Filtres et tirage ---------- */

  function lireFiltres() {
    return {
      competence: filtreCompetence.value, type: filtreType.value, longueur: filtreLongueur.value,
      personnelles: filtrePersonnelles.checked, perso: filtrePerso.checked,
    };
  }

  function restaurerFiltres() {
    const f = preferences.lire().filtres || {};
    if (COMPETENCES.includes(f.competence)) filtreCompetence.value = f.competence;
    if (['video', 'ecrit'].includes(f.type)) filtreType.value = f.type;
    if (Object.hasOwn(LONGUEURS, f.longueur || '')) filtreLongueur.value = f.longueur;
    filtrePersonnelles.checked = f.personnelles === true;
    filtrePerso.checked = f.perso !== false;
  }

  // Sans l'interrupteur « Questions personnelles », aucune question personnelle n'est tirée, d'où qu'elle vienne.
  function bassin() {
    const f = lireFiltres();
    return [...etat.officiels, ...questionsPersonnelles(), ...(f.perso ? scenariosPersonnels() : [])].filter((s) =>
      (f.personnelles || !s.personnelle) &&
      (!f.competence || s.competences.includes(f.competence)) && (!f.type || s.type === f.type) &&
      (!f.longueur || longueurScenario(s) === f.longueur));
  }

  function mettreAJourCompte() {
    const liste = bassin();
    const personnelles = liste.filter((s) => s.personnelle).length;
    const importes = liste.filter((s) => s.origine === 'personnel').length;
    const details = [
      personnelles ? pluriel(personnelles, 'question personnelle', 'questions personnelles') : null,
      importes ? pluriel(importes, 'importé', 'importés') : null,
    ].filter(Boolean).join(' et ');
    compteFiltre.textContent = liste.length === 0
      ? 'Aucun scénario ne correspond à ces filtres.'
      : `${pluriel(liste.length, 'scénario correspond', 'scénarios correspondent')} à tes filtres${details ? `, dont ${details}` : ''}.`;
    btnTirer.disabled = liste.length === 0;
    btnSerie.disabled = liste.length === 0;
    preferences.modifier({ filtres: lireFiltres() });
  }

  function ouvrirScenario(scenario, { source, tentative = null, focaliser = false, surtitre = null }) {
    etat.exercice?.detruire();
    const conteneur = el('div');
    zoneExercice.replaceChildren(conteneur);
    etat.exercice = new Exercice({
      racine: conteneur,
      scenario,
      // Une réponse rouverte depuis l'historique s'affiche dans le format où elle a été faite.
      format: tentative?.type === 'video' || tentative?.type === 'ecrit' ? tentative.type : null,
      cleBrouillon: `brouillon:pratique:${scenario.id}`,
      source,
      surtitre,
      tentativeExistante: tentative,
      surEnregistrement: (t) => {
        if (source === 'serie') surEnregistrementSerie(t);
      },
    });
    if (focaliser) conteneur.querySelector('h2')?.focus();
  }

  function tirer() {
    const liste = bassin();
    if (!liste.length) return;
    const actuel = etat.exercice?.scenario?.id;
    let candidats = liste.filter((s) => s.id !== actuel && !etat.recents.includes(s.id));
    if (!candidats.length) candidats = liste.filter((s) => s.id !== actuel);
    if (!candidats.length) candidats = liste;
    const choix = candidats[Math.floor(Math.random() * candidats.length)];
    etat.recents = [choix.id, ...etat.recents.filter((id) => id !== choix.id)].slice(0, Math.min(5, liste.length - 1));
    etat.modeSerie = false;
    ouvrirScenario(choix, { source: 'pratique', focaliser: true, surtitre: 'Tirage au hasard' });
    rendreSerie();
  }

  function afficherAccueil() {
    etat.exercice?.detruire();
    etat.exercice = null;
    const brouillons = stockage.cles('brouillon:pratique:')
      .map((cle) => trouverScenario(cle.slice('brouillon:pratique:'.length)))
      .filter(Boolean);
    zoneExercice.replaceChildren(el('div', { class: 'vide' },
      el('p', {}, 'Aucun scénario en cours. Choisis tes filtres, puis tire un scénario ou commence une série de 5.'),
      brouillons.length ? [
        el('p', {}, 'Brouillons à reprendre :'),
        el('ul', { class: 'liste-brouillons' }, brouillons.map((s) => el('li', {},
          el('button', {
            type: 'button',
            class: 'bouton',
            lang: s.langue === 'en' ? 'en' : null,
            onclick: () => {
              etat.modeSerie = false;
              ouvrirScenario(s, { source: 'pratique', focaliser: true, surtitre: 'Brouillon repris' });
              rendreSerie();
            },
          }, icone('crayon'), titreScenario(s))))),
      ] : null));
  }

  /* ---------- Série de 5 ---------- */

  const serieValide = (s) =>
    s && Array.isArray(s.ids) && s.ids.length > 0 && Number.isInteger(s.index) && s.index >= 0 &&
    s.index <= s.ids.length && s.resultats && typeof s.resultats === 'object';

  function enregistrerSerie() {
    if (etat.serie) stockage.ecrire('serie', etat.serie);
    else stockage.supprimer('serie');
  }

  // Sans filtre de format, la série mélange 2 scénarios vidéo et 3 écrits, comme le format de référence.
  // Avec les questions personnelles activées, elle en contient une ou deux : le reste est fait de mises en situation.
  function choisirSerie() {
    const { type } = lireFiltres();
    const liste = bassin();
    const choix = [];
    const ajouter = (candidats, nombre) => {
      choix.push(...melanger(candidats.filter((s) => !choix.includes(s))).slice(0, Math.max(0, nombre)));
    };
    const manque = (format, nombre) => nombre - choix.filter((s) => s.type === format).length;
    ajouter(liste.filter((s) => s.personnelle), 1 + Math.round(Math.random()));
    const situations = liste.filter((s) => !s.personnelle);
    if (!type) {
      ajouter(situations.filter((s) => s.type === 'video'), manque('video', 2));
      ajouter(situations.filter((s) => s.type === 'ecrit'), manque('ecrit', 3));
    }
    ajouter(situations, TAILLE_SERIE - choix.length);
    ajouter(liste, TAILLE_SERIE - choix.length);
    return melanger(choix);
  }

  function demarrerSerie() {
    if (etat.serie && etat.serie.index < etat.serie.ids.length &&
      !window.confirm('Une série est déjà en cours. La remplacer par une nouvelle série?')) return;
    const choix = choisirSerie();
    if (!choix.length) return;
    etat.serie = { ids: choix.map((s) => s.id), index: 0, resultats: {}, debut: new Date().toISOString() };
    enregistrerSerie();
    if (choix.length < TAILLE_SERIE) {
      annoncer(`Seulement ${pluriel(choix.length, 'scénario correspond', 'scénarios correspondent')} aux filtres : la série sera plus courte.`);
    }
    ouvrirEtapeSerie(true);
  }

  function ouvrirEtapeSerie(focaliser) {
    const s = etat.serie;
    if (!s) return;
    if (s.index >= s.ids.length) {
      afficherBilan();
      return;
    }
    const id = s.ids[s.index];
    const scenario = trouverScenario(id);
    if (!scenario) {
      s.resultats[id] = 'introuvable';
      s.index += 1;
      enregistrerSerie();
      ouvrirEtapeSerie(focaliser);
      return;
    }
    etat.modeSerie = true;
    ouvrirScenario(scenario, {
      source: 'serie',
      tentative: estTentative(s.resultats[id]) ? historique.trouver(s.resultats[id]) : null,
      focaliser,
      surtitre: `Série de ${s.ids.length} · scénario ${s.index + 1} sur ${s.ids.length}`,
    });
    rendreSerie();
    if (estTentative(s.resultats[id])) etat.exercice?.zoneSuite?.append(boutonSuivant());
  }

  function boutonSuivant() {
    const s = etat.serie;
    const dernier = s.index >= s.ids.length - 1;
    return el('button', { type: 'button', class: 'bouton bouton-principal', onclick: avancerSerie },
      dernier ? 'Voir le bilan de la série' : 'Scénario suivant', icone('fleche'));
  }

  function surEnregistrementSerie(tentative) {
    const s = etat.serie;
    if (!s || !etat.modeSerie || tentative.scenarioId !== s.ids[s.index]) return;
    s.resultats[tentative.scenarioId] = tentative.id;
    enregistrerSerie();
    rendreSerie();
    etat.exercice?.zoneSuite?.append(boutonSuivant());
  }

  function avancerSerie() {
    if (!etat.serie) return;
    etat.serie.index += 1;
    enregistrerSerie();
    ouvrirEtapeSerie(true);
  }

  function passerScenario() {
    const s = etat.serie;
    const id = s.ids[s.index];
    if (!estTentative(s.resultats[id])) s.resultats[id] = 'passe';
    avancerSerie();
  }

  function arreterSerie() {
    if (!window.confirm('Arrêter la série en cours? Les réponses déjà enregistrées restent dans ton historique.')) return;
    etat.serie = null;
    etat.modeSerie = false;
    enregistrerSerie();
    rendreSerie();
    afficherAccueil();
    annoncer('Série arrêtée.');
  }

  function rendreSerie() {
    const s = etat.serie;
    if (!s || s.index >= s.ids.length) {
      zoneSerie.hidden = true;
      zoneSerie.replaceChildren();
      return;
    }
    const faits = s.ids.filter((id) => estTentative(s.resultats[id])).length;
    const actuelFait = estTentative(s.resultats[s.ids[s.index]]);
    zoneSerie.hidden = false;
    zoneSerie.replaceChildren(
      el('h2', { id: 'titre-serie' }, `Série de ${s.ids.length} en cours`),
      el('div', { class: 'progression' },
        el('progress', { max: s.ids.length, value: faits, 'aria-labelledby': 'titre-serie', 'aria-describedby': 'texte-progression' }),
        el('span', { id: 'texte-progression' }, `${faits} sur ${s.ids.length} terminés · scénario ${s.index + 1} sur ${s.ids.length}`)),
      el('div', { class: 'groupe-boutons' },
        etat.modeSerie ? null : el('button', { type: 'button', class: 'bouton bouton-principal', onclick: () => ouvrirEtapeSerie(true) }, 'Reprendre la série'),
        etat.modeSerie && actuelFait ? boutonSuivant() : null,
        etat.modeSerie && !actuelFait ? el('button', { type: 'button', class: 'bouton', onclick: passerScenario }, 'Passer ce scénario') : null,
        el('button', { type: 'button', class: 'bouton bouton-danger', onclick: arreterSerie }, 'Arrêter la série')));
  }

  function afficherBilan() {
    const s = etat.serie;
    etat.exercice?.detruire();
    etat.exercice = null;
    etat.modeSerie = false;
    const lignes = s.ids.map((id) => ({
      scenario: trouverScenario(id),
      tentative: estTentative(s.resultats[id]) ? historique.trouver(s.resultats[id]) : null,
      statut: s.resultats[id],
    }));
    const tentatives = lignes.map((l) => l.tentative).filter(Boolean);
    const fermer = () => {
      etat.serie = null;
      enregistrerSerie();
      rendreSerie();
      afficherAccueil();
    };
    zoneExercice.replaceChildren(el('section', { class: 'carte bilan', 'aria-labelledby': 'titre-bilan' },
      el('h2', { id: 'titre-bilan', tabindex: '-1' }, 'Bilan de la série'),
      el('p', {}, tentatives.length
        ? `${pluriel(tentatives.length, 'réponse enregistrée', 'réponses enregistrées')} sur ${s.ids.length}.`
        : 'Aucune réponse de cette série n’a été enregistrée.'),
      el('div', { class: 'tableau-defilant' }, el('table', { class: 'donnees' },
        el('caption', { class: 'visuellement-cache' }, 'Résultats de la série'),
        el('thead', {}, el('tr', {}, ['Scénario', 'Format', 'Mots', 'Temps utilisé'].map((t) => el('th', { scope: 'col' }, t)))),
        el('tbody', {}, lignes.map((l) => el('tr', {},
          el('th', { scope: 'row', lang: l.scenario?.langue === 'en' ? 'en' : null }, l.scenario ? titreScenario(l.scenario) : 'Scénario introuvable'),
          el('td', {}, l.tentative ? badgeFormat(l.tentative.type) : l.scenario ? badgeFormat(l.scenario.type) : '—'),
          el('td', { class: 'nombre' }, l.tentative ? String(totalMots(l.tentative)) : l.statut === 'passe' ? 'passé' : '—'),
          el('td', { class: 'nombre' }, l.tentative ? formatTempsTentative(l.tentative) : '—')))))),
      tentatives.length ? [
        el('h3', {}, 'Faire corriger la série'),
        el('p', { class: 'aide' }, 'Copie toutes tes réponses d’un coup, puis colle-les dans une conversation avec Claude pour une correction de chaque scénario et un bilan.'),
        blocCopie(() => tentatives, { mode: 'serie', libelle: 'Copier toute la série pour la correction' }),
      ] : null,
      el('div', { class: 'groupe-boutons' },
        el('button', { type: 'button', class: 'bouton bouton-principal', onclick: () => { fermer(); demarrerSerie(); } }, 'Nouvelle série'),
        el('button', { type: 'button', class: 'bouton', onclick: fermer }, 'Fermer le bilan'))));
    zoneSerie.hidden = true;
    $('titre-bilan')?.focus();
  }

  /* ---------- Historique et pratique par compétence ---------- */

  function statistiquesPratique(tentatives) {
    const comptes = new Map(COMPETENCES.map((nom) => [nom, 0]));
    for (const t of tentatives) {
      for (const c of t.scenario?.competences || []) {
        if (comptes.has(c)) comptes.set(c, comptes.get(c) + 1);
      }
    }
    return [...comptes]
      .map(([nom, n]) => ({ nom, n }))
      .sort((a, b) => a.n - b.n || COMPETENCES.indexOf(a.nom) - COMPETENCES.indexOf(b.nom));
  }

  // Jauge SVG : longueur proportionnelle au nombre de réponses pour cette compétence.
  function barre(stat, maximum) {
    const svg = document.createElementNS(NS_SVG, 'svg');
    svg.setAttribute('class', 'barre');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    const rect = (attributs) => {
      const r = document.createElementNS(NS_SVG, 'rect');
      for (const [cle, valeur] of Object.entries(attributs)) r.setAttribute(cle, String(valeur));
      svg.append(r);
    };
    rect({ class: 'piste', x: 0, y: 1, width: '100%', height: 12, rx: 4 });
    if (stat.n > 0 && maximum > 0) {
      rect({ class: 'remplissage', x: 0, y: 1, width: `${(stat.n / maximum) * 100}%`, height: 12, rx: 4 });
      rect({ class: 'remplissage', x: 0, y: 1, width: 4, height: 12 }); // extrémité carrée côté base
    }
    return svg;
  }

  function graphiquePratique(stats) {
    const maximum = Math.max(...stats.map((s) => s.n));
    const figure = el('figure', { class: 'figure-graphe' });
    const infobulle = el('div', { class: 'infobulle', 'aria-hidden': 'true', hidden: true });
    const description = (s) => `${majuscule(s.nom)} : ${pluriel(s.n, 'réponse', 'réponses')}.`;
    const montrer = (s, x, y) => {
      infobulle.replaceChildren(el('strong', {}, pluriel(s.n, 'réponse', 'réponses')), el('span', {}, majuscule(s.nom)));
      infobulle.hidden = false;
      const boite = figure.getBoundingClientRect();
      let gauche = x - boite.left + 14;
      if (gauche + infobulle.offsetWidth > boite.width) gauche = Math.max(0, x - boite.left - infobulle.offsetWidth - 14);
      infobulle.style.left = `${gauche}px`;
      infobulle.style.top = `${y - boite.top + 12}px`;
    };
    const cacher = () => {
      infobulle.hidden = true;
    };
    const liste = el('ul', { class: 'graphe-competences' }, stats.map((s) => {
      const ligne = el('li', { class: 'ligne-graphe', tabindex: '0' },
        el('span', { class: 'visuellement-cache' }, description(s)),
        el('span', { class: 'nom', 'aria-hidden': 'true' }, majuscule(s.nom)),
        barre(s, maximum),
        el('span', { class: `valeur-graphe${s.n ? '' : ' sans-donnee'}`, 'aria-hidden': 'true' }, String(s.n)));
      ligne.addEventListener('pointermove', (e) => montrer(s, e.clientX, e.clientY));
      ligne.addEventListener('pointerleave', cacher);
      ligne.addEventListener('focus', () => {
        const r = ligne.getBoundingClientRect();
        montrer(s, r.left + r.width / 3, r.bottom - 6);
      });
      ligne.addEventListener('blur', cacher);
      ligne.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') cacher();
      });
      return ligne;
    }));
    const tableau = el('details', { class: 'vue-tableau' },
      el('summary', {}, 'Voir les données sous forme de tableau'),
      el('div', { class: 'tableau-defilant' }, el('table', { class: 'donnees' },
        el('caption', {}, 'Nombre de réponses par compétence ciblée'),
        el('thead', {}, el('tr', {}, el('th', { scope: 'col' }, 'Compétence'), el('th', { scope: 'col' }, 'Réponses'))),
        el('tbody', {}, [...stats].sort((a, b) => COMPETENCES.indexOf(a.nom) - COMPETENCES.indexOf(b.nom)).map((s) => el('tr', {},
          el('th', { scope: 'row' }, majuscule(s.nom)),
          el('td', { class: 'nombre' }, String(s.n))))))));
    figure.append(
      el('figcaption', {},
        el('span', { class: 'titre-graphe' }, 'Pratique par compétence'),
        el('span', { class: 'sous-titre-graphe' }, 'Nombre de réponses enregistrées pour chaque compétence ciblée par les scénarios, de la moins pratiquée à la plus pratiquée.')),
      liste, infobulle, tableau);
    return figure;
  }

  function ouvrirTentative(t) {
    let scenario = trouverScenario(t.scenarioId);
    if (!scenario && t.scenario) {
      const { scenario: instantane } = validerScenario(t.scenario);
      if (instantane) scenario = { ...instantane, id: t.scenarioId, origine: t.scenario.origine === 'officiel' ? 'officiel' : 'personnel' };
    }
    if (!scenario) {
      annoncer('Ce scénario est introuvable.');
      return;
    }
    etat.modeSerie = false;
    ouvrirScenario(scenario, { source: 'pratique', tentative: t, focaliser: true, surtitre: `Réponse du ${formatDateHeure(t.date)}` });
    rendreSerie();
  }

  function tableauHistorique(liste) {
    if (!liste.length) return el('p', { class: 'aide' }, 'Ton historique est vide pour le moment.');
    const recents = [...liste].reverse();
    const visibles = etat.historiqueComplet ? recents : recents.slice(0, 10);
    const contexte = (t) => (t.source === 'jour'
      ? `Question du jour${t.jour ? ` (${formatDateCourte(t.jour)})` : ''}`
      : t.source === 'serie' ? 'Série de 5' : 'Pratique');
    return el('div', { class: 'section-historique' },
      el('h3', {}, 'Historique de tes réponses'),
      el('div', { class: 'tableau-defilant' }, el('table', { class: 'donnees' },
        el('caption', { class: 'visuellement-cache' }, 'Historique des réponses, de la plus récente à la plus ancienne'),
        el('thead', {}, el('tr', {}, ['Date', 'Scénario', 'Format', 'Contexte', 'Mots', 'Temps utilisé', 'Action'].map((t) => el('th', { scope: 'col' }, t)))),
        el('tbody', {}, visibles.map((t) => el('tr', {},
          el('td', { class: 'nombre' }, formatDateHeure(t.date)),
          el('th', { scope: 'row', lang: t.langue === 'en' ? 'en' : null }, t.titre || t.scenarioId),
          el('td', {}, badgeFormat(t.type), estDictee(t) ? el('span', { class: 'mention-dictee' }, ' dictée') : null),
          el('td', {}, contexte(t)),
          el('td', { class: 'nombre' }, String(totalMots(t))),
          el('td', { class: 'nombre' }, formatTempsTentative(t)),
          el('td', {}, el('button', {
            type: 'button',
            class: 'bouton bouton-petit',
            'aria-label': `Ouvrir la réponse : ${t.titre || t.scenarioId}`,
            onclick: () => ouvrirTentative(t),
          }, 'Ouvrir'))))))),
      recents.length > 10
        ? el('div', { class: 'groupe-boutons' }, el('button', {
          type: 'button',
          class: 'bouton',
          onclick: () => {
            etat.historiqueComplet = !etat.historiqueComplet;
            rendreProgres();
          },
        }, etat.historiqueComplet ? 'Afficher seulement les 10 plus récentes' : `Afficher les ${formatNombre(recents.length)} réponses`))
        : null);
  }

  function rendreProgres() {
    const liste = historique.lister();
    const tuile = (etiquette, valeur, classe = '', visuel = null) => el('li', { class: `tuile ${classe}` },
      el('span', { class: 'etiquette' }, visuel, etiquette),
      el('span', { class: 'valeur' }, valeur));
    const serie = serieJours.calculer();
    const tuiles = el('ul', { class: 'tuiles', 'aria-label': 'Résumé' },
      tuile('Série en cours', libelleSerie(serie.actuelle), 'tuile-serie ludique', flamme(serie.etat, 18)),
      tuile('Meilleure série', libelleSerie(serie.record), 'tuile-serie ludique', flamme(serie.record ? 'allumee' : 'eteinte', 18)),
      tuile('Réponses enregistrées', formatNombre(liste.length), 'tuile-reponses', icone('crayon', 18)),
      tuile('Questions du jour faites', formatNombre(new Set(liste.filter((t) => t.source === 'jour' && t.jour).map((t) => t.jour)).size), 'tuile-jour', icone('coche', 18)),
      tuile('Jours de pratique', formatNombre(serie.total), 'tuile-pratique', icone('horloge', 18)));
    const stats = statistiquesPratique(liste);
    const moinsPratiquees = stats.slice(0, 3);
    const blocSuggestions = el('div', { class: 'faibles' },
      el('h3', {}, 'Compétences les moins pratiquées'),
      liste.length
        ? el('ul', { class: 'liste-suggestions' }, moinsPratiquees.map((s) => el('li', {},
          el('span', {}, el('strong', {}, majuscule(s.nom)), ` : ${pluriel(s.n, 'réponse', 'réponses')}`),
          el('button', {
            type: 'button',
            class: 'bouton bouton-petit',
            onclick: () => {
              filtreCompetence.value = s.nom;
              mettreAJourCompte();
              tirer();
            },
          }, icone('fleche', 16), `S’exercer en ${s.nom}`))))
        : el('p', { class: 'aide' }, 'Aucune réponse pour le moment. Commence par la question du jour ou tire un scénario.'));
    remplir(zoneProgres,
      tuiles,
      blocSuggestions,
      liste.length ? graphiquePratique(stats) : null,
      tableauHistorique(liste));
    btnEffacer.disabled = liste.length === 0;
  }

  /* ---------- Import de scénarios personnels ---------- */

  function rendreImport() {
    const perso = scenariosPersonnels();
    comptePerso.textContent = perso.length
      ? `${pluriel(perso.length, 'scénario importé', 'scénarios importés')} dans ce navigateur.`
      : 'Aucun scénario importé pour le moment.';
    btnSupprimerPerso.disabled = perso.length === 0;
    filtrePerso.closest('label').hidden = perso.length === 0; // rien à inclure tant que rien n'est importé
  }

  async function lireJson(fichier) {
    if (fichier.size > 5_000_000) throw new Error('Fichier trop volumineux (5 Mo au maximum).');
    try {
      return JSON.parse(await fichier.text());
    } catch {
      throw new Error('Ce fichier ne contient pas de JSON valide.');
    }
  }

  async function importer(fichier) {
    const donnees = await lireJson(fichier);
    const liste = Array.isArray(donnees)
      ? donnees
      : Array.isArray(donnees?.scenarios) ? donnees.scenarios : donnees && typeof donnees === 'object' ? [donnees] : null;
    if (!liste || !liste.length) throw new Error('Aucun scénario trouvé : le fichier doit contenir une liste de scénarios.');
    const parId = new Map(scenariosPersonnels().map((s) => [s.id, s]));
    const erreurs = [];
    let ajoutes = 0;
    let remplaces = 0;
    liste.slice(0, 500).forEach((brut, i) => {
      const { scenario, erreur } = validerScenario(brut);
      if (!scenario) {
        erreurs.push(`entrée ${i + 1} : ${erreur}`);
        return;
      }
      const base = scenario.id
        ? scenario.id.replace(/^perso-/, '')
        : hacher(`${scenario.role}\n${scenario.description}\n${scenario.questions.join('\n')}`).toString(36);
      const id = `perso-${base}`;
      if (parId.has(id)) remplaces += 1;
      else ajoutes += 1;
      parId.delete(id);
      parId.set(id, { ...scenario, id, source: 'personnel' });
    });
    const tous = [...parId.values()].slice(-MAX_PERSO);
    if ((ajoutes || remplaces) && !stockage.ecrire('scenarios-perso', tous)) {
      throw new Error('Le stockage du navigateur est plein ou indisponible.');
    }
    return { ajoutes, remplaces, erreurs, ignores: Math.max(0, liste.length - 500) };
  }

  champFichier.addEventListener('change', async () => {
    const fichier = champFichier.files?.[0];
    if (!fichier) return;
    resultatImport.replaceChildren();
    try {
      const bilan = await importer(fichier);
      const succes = bilan.ajoutes + bilan.remplaces > 0;
      resultatImport.className = `alerte ${succes ? 'alerte-info' : 'alerte-erreur'}`;
      resultatImport.append(el('p', {}, succes
        ? `Import terminé : ${pluriel(bilan.ajoutes, 'scénario ajouté', 'scénarios ajoutés')}, ${pluriel(bilan.remplaces, 'remplacé', 'remplacés')}.`
        : 'Aucun scénario valide dans ce fichier.'));
      if (bilan.erreurs.length) {
        resultatImport.append(
          el('p', {}, `${pluriel(bilan.erreurs.length, 'entrée ignorée', 'entrées ignorées')} :`),
          el('ul', {}, bilan.erreurs.slice(0, 5).map((texte) => el('li', {}, texte)),
            bilan.erreurs.length > 5 ? el('li', {}, `et ${formatNombre(bilan.erreurs.length - 5)} autres.`) : null));
      }
      if (bilan.ignores) resultatImport.append(el('p', {}, `Seules les 500 premières entrées ont été lues (${formatNombre(bilan.ignores)} ignorées).`));
    } catch (erreur) {
      resultatImport.className = 'alerte alerte-erreur';
      resultatImport.append(el('p', {}, erreur.message));
    } finally {
      champFichier.value = '';
      rendreImport();
      mettreAJourCompte();
    }
  });

  btnModele.addEventListener('click', () => {
    telechargerFichier('modele-scenarios.json', JSON.stringify(MODELE_IMPORT, null, 2));
  });

  btnSupprimerPerso.addEventListener('click', () => {
    if (!window.confirm('Supprimer tous tes scénarios importés de ce navigateur? Tes réponses restent dans l’historique.')) return;
    stockage.supprimer('scenarios-perso');
    resultatImport.className = 'alerte alerte-info';
    resultatImport.replaceChildren(el('p', {}, 'Scénarios importés supprimés.'));
    rendreImport();
    mettreAJourCompte();
  });

  btnEffacer.addEventListener('click', () => {
    if (!window.confirm('Effacer tout l’historique des réponses de ce navigateur? Cette action est irréversible. Ta série de jours est conservée.')) return;
    historique.effacer();
    etat.historiqueComplet = false;
    rendreProgres();
    annoncer('Historique effacé.');
  });

  [filtreCompetence, filtreType, filtreLongueur, filtrePersonnelles, filtrePerso].forEach((champ) => champ.addEventListener('change', mettreAJourCompte));
  document.addEventListener('casper:historique', () => {
    rendreProgres();
    rendreImport();
    mettreAJourCompte();
  });
  document.addEventListener('casper:preferences', (evenement) => {
    if ('serieux' in (evenement.detail || {})) rendreProgres();
  });
  btnTirer.addEventListener('click', tirer);
  btnSerie.addEventListener('click', demarrerSerie);
  window.addEventListener('storage', (evenement) => {
    if (evenement.key === `${PREFIXE_STOCKAGE}historique`) rendreProgres();
    if (evenement.key === `${PREFIXE_STOCKAGE}scenarios-perso`) {
      rendreImport();
      mettreAJourCompte();
    }
  });

  filtreCompetence.append(...COMPETENCES.map((c) => el('option', { value: c }, majuscule(c))));
  restaurerFiltres();
  modeleImport.textContent = JSON.stringify(MODELE_IMPORT, null, 2);

  VUES.pratique = {
    entrer() {
      rendreImport();
      mettreAJourCompte();
      rendreProgres();
      if (etat.exercice && !etat.exercice.detruit) return;
      const aRouvrir = etat.aRouvrir;
      etat.aRouvrir = null;
      if (aRouvrir && aRouvrir !== 'serie') {
        ouvrirScenario(aRouvrir.scenario, aRouvrir.options);
        rendreSerie();
        return;
      }
      const serie = stockage.lire('serie', null);
      if (serieValide(serie)) {
        etat.serie = serie;
        ouvrirEtapeSerie(false);
      } else {
        etat.serie = null;
        stockage.supprimer('serie');
        afficherAccueil();
      }
      rendreSerie();
    },
    // En quittant la vue, l'exercice est arrêté (brouillon sauvegardé), puis rouvert au retour.
    quitter() {
      const ex = etat.exercice;
      if (!ex) return;
      etat.aRouvrir = etat.modeSerie ? 'serie' : {
        scenario: ex.scenario,
        options: { source: ex.source, surtitre: ex.surtitre, tentative: ex.etat === 'fini' ? ex.tentativeCourante : null },
      };
      ex.detruire();
      etat.exercice = null;
    },
  };
})();
