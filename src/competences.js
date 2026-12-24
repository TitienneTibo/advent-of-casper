/* ==========================================================================
   Vue « Compétences » : lire une courte situation et nommer les compétences du Casper qu'elle met en jeu,
   dans la liste des dix ou de mémoire. Les situations viennent de src/situations-competences.json;
   chaque compétence présente a un indice (extrait exact du texte) et une explication.
   ========================================================================== */

// Ce que mesure chaque compétence, dans nos mots, et les indices qui la trahissent souvent dans une situation.
const REPERES_COMPETENCES = {
  collaboration: ['Travailler avec les autres vers un but commun : partager la charge, écouter les idées, faire avancer l’équipe.', 'une équipe, un partage des tâches, une décision à prendre à plusieurs'],
  communication: ['Transmettre un message clair, au bon moment et avec tact, et vérifier qu’on a bien compris l’autre.', 'un malentendu, une nouvelle à annoncer, une conversation délicate'],
  empathie: ['Reconnaître ce que vit l’autre et en tenir compte, sans le juger.', 'une personne qui souffre, qui a honte, qui a peur ou qui s’isole'],
  équité: ['Traiter chacun de façon juste, ce qui demande parfois de tenir compte de besoins différents.', 'une règle, un partage ou un passe-droit qui avantage ou exclut quelqu’un'],
  éthique: ['Distinguer ce qui est bien de ce qui est permis, facile ou avantageux, et agir en conséquence.', 'un mensonge, un secret, un consentement, un conflit d’intérêts'],
  motivation: ['Savoir ce qui te pousse à agir et garder le cap vers un but, même quand l’effort ne paie pas tout de suite.', 'un but à long terme, une perte d’envie, un effort sans récompense'],
  'résolution de problèmes': ['Cerner le vrai problème, peser les options et choisir une solution réaliste.', 'un imprévu, des contraintes, peu de temps, une information manquante'],
  professionnalisme: ['Respecter ton rôle, tes engagements et les attentes de ton milieu, même sans surveillance.', 'une consigne au travail, les limites d’un rôle, l’image d’une organisation'],
  résilience: ['Faire face à un échec, à la pression ou à un changement, puis t’adapter et repartir.', 'un échec, un refus, un deuil, une critique, une période difficile'],
  'conscience de soi': ['Connaître tes forces, tes limites, tes émotions et tes biais, et voir leur effet sur les autres.', 'une réaction qui te surprend, un préjugé, une limite que tu reconnais'],
};

// Mots courants acceptés de mémoire : la correction rappelle alors le nom exact dans la grille du Casper.
const SYNONYMES_COMPETENCES = new Map([
  ['travail d’equipe', 'collaboration'], ['travail en equipe', 'collaboration'], ['entraide', 'collaboration'], ['cooperation', 'collaboration'], ['esprit d’equipe', 'collaboration'],
  ['communiquer', 'communication'], ['diplomatie', 'communication'], ['tact', 'communication'],
  ['compassion', 'empathie'], ['sensibilite', 'empathie'], ['bienveillance', 'empathie'],
  ['justice', 'équité'], ['egalite', 'équité'], ['impartialite', 'équité'], ['equitable', 'équité'],
  ['honnetete', 'éthique'], ['integrite', 'éthique'], ['morale', 'éthique'], ['confidentialite', 'éthique'],
  ['determination', 'motivation'], ['ambition', 'motivation'], ['passion', 'motivation'],
  ['debrouillardise', 'résolution de problèmes'], ['resoudre des problemes', 'résolution de problèmes'], ['resolution des problemes', 'résolution de problèmes'], ['resolution probleme', 'résolution de problèmes'],
  ['professionnel', 'professionnalisme'], ['sens des responsabilites', 'professionnalisme'], ['responsabilite', 'professionnalisme'], ['rigueur', 'professionnalisme'],
  ['adaptation', 'résilience'], ['perseverance', 'résilience'], ['gestion du stress', 'résilience'],
  ['introspection', 'conscience de soi'], ['connaissance de soi', 'conscience de soi'], ['autocritique', 'conscience de soi'], ['conscience', 'conscience de soi'],
].map(([mot, nom]) => [mot.replace(/’/g, "'"), nom]));

// Résultats gardés dans le navigateur : la dernière réponse donnée à chaque situation.
const resultatsCompetences = {
  lire() {
    const brut = stockage.lire('competences', {});
    if (!brut || typeof brut !== 'object' || Array.isArray(brut)) return {};
    const connus = new Set(SITUATIONS_COMPETENCES.map((s) => s.id));
    return Object.fromEntries(Object.entries(brut).filter(([id, x]) => connus.has(id) && x && Array.isArray(x.trouvees) && Array.isArray(x.oubliees)));
  },
  noter(id, resultat) {
    stockage.ecrire('competences', { ...this.lire(), [id]: resultat });
  },
  effacer() {
    stockage.supprimer('competences');
  },
  // Restauration d'une sauvegarde : garde la réponse la plus récente de chaque situation. Rend le nombre de situations ajoutées.
  fusionner(autres) {
    if (!autres || typeof autres !== 'object' || Array.isArray(autres)) return 0;
    const actuels = this.lire();
    const fusion = { ...actuels };
    for (const [id, x] of Object.entries(autres)) {
      if (!x || !Array.isArray(x.trouvees) || !Array.isArray(x.oubliees)) continue;
      if (!fusion[id] || String(x.date) > String(fusion[id].date)) fusion[id] = x;
    }
    stockage.ecrire('competences', fusion);
    return Object.keys(this.lire()).length - Object.keys(actuels).length;
  },
};

// Nombre de lettres à changer pour passer d'un mot à l'autre (distance de Levenshtein), pour accepter les fautes de frappe.
function distanceMots(a, b) {
  let ligne = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const suivante = [i];
    for (let j = 1; j <= b.length; j += 1) {
      suivante[j] = Math.min(ligne[j] + 1, suivante[j - 1] + 1, ligne[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    ligne = suivante;
  }
  return ligne[b.length];
}

// « empathie, travail d'équipe et colaboration » : noms reconnus (avec le mot tapé) et mots absents de la grille.
function lireCompetencesTapees(texte) {
  const reconnues = new Map();
  const inconnues = [];
  for (const morceau of String(texte).split(/[,;/\n•]+|\s+(?:et|ainsi que|puis)\s+/i)) {
    const tape = morceau.trim().replace(/[.!?]+$/, '');
    const mot = sansAccents(tape).replace(/’/g, "'").replace(/^(?:la |le |les |l'|de la |du |de l')/, '');
    if (!mot) continue;
    let nom = normaliserCompetence(mot);
    let synonyme = false;
    if (!nom && SYNONYMES_COMPETENCES.has(mot)) {
      nom = SYNONYMES_COMPETENCES.get(mot);
      synonyme = true;
    }
    if (!nom && mot.length >= 6) {
      const [proche] = COMPETENCES.map((c) => ({ c, ecart: distanceMots(mot, sansAccents(c)) })).sort((a, b) => a.ecart - b.ecart);
      if (proche.ecart <= (mot.length >= 10 ? 3 : 2)) nom = proche.c;
    }
    if (nom) {
      if (!reconnues.has(nom)) reconnues.set(nom, synonyme ? tape : null);
    } else {
      inconnues.push(tape);
    }
  }
  return { reconnues, inconnues };
}

(() => {
  const zone = $('zone-situation');
  const reperes = $('reperes-competences');
  const annonce = $('annonce-competences');
  const MODES = ['liste', 'memoire'];
  const etat = { situation: null, choix: new Set(), texte: '', verifiee: false, resultat: null, reperesVisibles: false, modeAffiche: null };

  const mode = () => (MODES.includes(preferences.lire().modeCompetences) ? preferences.lire().modeCompetences : 'liste');
  const nombreEnLettres = (n) => ['zéro', 'une', 'deux', 'trois', 'quatre'][n] || String(n);
  const annoncer = (texte) => {
    annonce.textContent = '';
    window.setTimeout(() => {
      annonce.textContent = texte;
    }, 60);
  };

  /* ---------- Choix de la situation ---------- */

  // D'abord les situations jamais vues, au hasard; ensuite celles où il manquait une compétence, puis les plus anciennes.
  function prochaineSituation() {
    const resultats = resultatsCompetences.lire();
    const autres = SITUATIONS_COMPETENCES.filter((s) => s.id !== etat.situation?.id);
    const nouvelles = autres.filter((s) => !resultats[s.id]);
    if (nouvelles.length) return nouvelles[Math.floor(Math.random() * nouvelles.length)];
    const parDate = [...autres].sort((a, b) => String(resultats[a.id].date).localeCompare(String(resultats[b.id].date)));
    return parDate.find((s) => resultats[s.id].oubliees.length) || parDate[0];
  }

  // Les compétences présentes sont numérotées dans l'ordre de leurs indices dans le texte.
  function ouvrirSituation(choisie, focaliser) {
    const situation = { ...choisie, presentes: [...choisie.presentes].sort((a, b) => choisie.texte.indexOf(a.indice) - choisie.texte.indexOf(b.indice)) };
    Object.assign(etat, { situation, choix: new Set(), texte: '', verifiee: false, resultat: null, reperesVisibles: false });
    rendre();
    if (focaliser) {
      const { top } = zone.getBoundingClientRect();
      if (top < 0 || top > window.innerHeight * 0.5) zone.scrollIntoView({ block: 'start' });
      $('titre-situation')?.focus({ preventScroll: true });
    }
  }

  /* ---------- Correction ---------- */

  function corriger(choix) {
    const { presentes, defendables } = etat.situation;
    const noms = (liste) => liste.map((c) => c.competence);
    return {
      trouvees: noms(presentes).filter((c) => choix.has(c)),
      oubliees: noms(presentes).filter((c) => !choix.has(c)),
      defendues: noms(defendables).filter((c) => choix.has(c)),
      surplus: [...choix].filter((c) => !noms(presentes).includes(c) && !noms(defendables).includes(c)),
    };
  }

  function verifier() {
    if (etat.verifiee) return;
    const { reconnues, inconnues } = lireCompetencesTapees(etat.texte);
    const choix = mode() === 'memoire' ? new Set(reconnues.keys()) : etat.choix;
    if (!choix.size) {
      const aide = $('aide-verification');
      aide.hidden = false;
      aide.textContent = mode() === 'memoire'
        ? 'Écris au moins une compétence de la grille du Casper.'
        : 'Choisis au moins une compétence.';
      return;
    }
    etat.verifiee = true;
    etat.resultat = { ...corriger(choix), reconnues: mode() === 'memoire' ? reconnues : new Map(), inconnues: mode() === 'memoire' ? inconnues : [] };
    const { trouvees, oubliees, surplus } = etat.resultat;
    resultatsCompetences.noter(etat.situation.id, { date: new Date().toISOString(), trouvees, oubliees, surplus });
    rendre();
    const titre = $('titre-correction');
    titre?.focus({ preventScroll: true });
    const boite = zone.getBoundingClientRect();
    if (boite.top < 0 || titre?.getBoundingClientRect().bottom > window.innerHeight) zone.scrollIntoView({ block: 'start' });
  }

  function titreResultat({ trouvees, oubliees }) {
    const total = trouvees.length + oubliees.length;
    if (!oubliees.length) return `Tu as trouvé les ${nombreEnLettres(total)}.`;
    if (!trouvees.length) return 'Pas cette fois.';
    return `${majuscule(nombreEnLettres(trouvees.length))} sur ${nombreEnLettres(total)}.`;
  }

  // Le texte de la situation; après la vérification, chaque indice est surligné et numéroté comme dans la correction.
  function texteSituation() {
    const { texte, presentes } = etat.situation;
    if (!etat.verifiee) return el('p', {}, texte);
    const morceaux = [];
    let position = 0;
    presentes.forEach(({ indice }, i) => {
      const debut = texte.indexOf(indice);
      morceaux.push(texte.slice(position, debut),
        el('mark', { class: 'indice' }, indice, el('span', { class: 'renvoi' }, el('span', { class: 'visuellement-cache' }, ' (indice '), String(i + 1), el('span', { class: 'visuellement-cache' }, ')'))));
      position = debut + indice.length;
    });
    return el('p', {}, ...morceaux, texte.slice(position));
  }

  function blocCorrection() {
    const { presentes, defendables } = etat.situation;
    const r = etat.resultat;
    const nomTape = (competence) => {
      const mot = r.reconnues.get(competence);
      return mot ? ` Tu as écrit « ${mot} » : dans la grille du Casper, on dit « ${competence} ».` : '';
    };
    const defendues = [...defendables].sort((a, b) => Number(r.defendues.includes(b.competence)) - Number(r.defendues.includes(a.competence)));
    return el('div', { class: 'correction' },
      el('h3', { id: 'titre-correction', tabindex: '-1' }, titreResultat(r)),
      el('p', {}, `Les ${nombreEnLettres(presentes.length)} compétences principales de cette situation :`),
      el('ul', { class: 'correction-liste' }, presentes.map((c, i) => {
        const trouvee = r.trouvees.includes(c.competence);
        return el('li', { class: trouvee ? 'trouvee' : 'oubliee' },
          el('p', { class: 'ligne' },
            el('span', { class: 'renvoi', 'aria-hidden': 'true' }, String(i + 1)),
            majuscule(c.competence),
            el('span', { class: 'verdict' }, icone(trouvee ? 'coche' : 'moins', 16), trouvee ? 'trouvée' : 'oubliée')),
          el('p', {}, c.pourquoi, nomTape(c.competence)));
      })),
      r.surplus.length ? [
        el('h4', {}, 'Pas vraiment en jeu ici'),
        el('ul', { class: 'correction-liste' }, r.surplus.map((competence) => el('li', {},
          el('p', { class: 'ligne' }, majuscule(competence)),
          el('p', {}, `${REPERES_COMPETENCES[competence][0]} Rien dans cette situation ne la met directement à l’épreuve.${nomTape(competence)}`)))),
      ] : null,
      defendables.length ? [
        el('h4', {}, 'Aussi défendables, mais au second plan'),
        el('ul', { class: 'correction-liste' }, defendues.map((c) => el('li', {},
          el('p', { class: 'ligne' }, majuscule(c.competence), r.defendues.includes(c.competence) ? el('span', { class: 'verdict' }, 'tu y as pensé') : null),
          el('p', {}, c.pourquoi, nomTape(c.competence))))),
      ] : null,
      r.inconnues.length ? el('p', { class: 'aide section-espacee' }, `Hors de la grille du Casper : ${r.inconnues.map((mot) => `« ${mot} »`).join(', ')}.`) : null,
      el('div', { class: 'groupe-boutons' },
        el('button', { type: 'button', class: 'bouton bouton-principal bouton-grand', onclick: () => ouvrirSituation(prochaineSituation(), true) }, 'Situation suivante', icone('fleche', 22))));
  }

  /* ---------- Réponse : liste ou mémoire ---------- */

  function formulaireListe() {
    return el('fieldset', { class: 'puces' },
      el('legend', { class: 'consigne-situation' }, 'Quelles compétences cette situation met-elle en jeu?'),
      el('div', { class: 'puces-liste' }, COMPETENCES.map((competence, i) => {
        const caseChoix = el('input', { type: 'checkbox', id: `puce-${i}`, value: competence });
        caseChoix.checked = etat.choix.has(competence);
        caseChoix.addEventListener('change', () => {
          if (caseChoix.checked) etat.choix.add(competence);
          else etat.choix.delete(competence);
          $('aide-verification').hidden = true;
        });
        return el('label', { class: 'puce', for: `puce-${i}` }, caseChoix, el('span', {}, majuscule(competence)));
      })));
  }

  function formulaireMemoire() {
    const champ = el('input', { type: 'text', id: 'saisie-competences', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'true', 'aria-describedby': 'aide-saisie' });
    champ.value = etat.texte;
    const apercu = el('p', { class: 'reconnues', 'aria-live': 'polite' });
    const mettreAJour = () => {
      const { reconnues, inconnues } = lireCompetencesTapees(etat.texte);
      apercu.replaceChildren(
        ...[...reconnues.keys()].map((c) => el('span', { class: 'badge badge-accent' }, majuscule(c))),
        ...inconnues.map((mot) => el('span', { class: 'badge inconnue' }, `${mot} : pas dans la grille`)));
    };
    champ.addEventListener('input', () => {
      etat.texte = champ.value;
      $('aide-verification').hidden = true;
      mettreAJour();
    });
    mettreAJour();
    return el('div', { class: 'saisie-memoire' },
      el('label', { for: 'saisie-competences' }, 'Quelles compétences cette situation met-elle en jeu?'),
      champ,
      el('p', { class: 'aide', id: 'aide-saisie' }, 'Écris leur nom, séparé par des virgules. Les accents et les petites fautes ne comptent pas.'),
      apercu);
  }

  function choixMode() {
    const actuel = mode();
    return el('fieldset', { class: 'choix-format choix-mode' },
      el('legend', { class: 'visuellement-cache' }, 'Façon de répondre'),
      el('div', { class: 'options-format' }, [['liste', 'Avec la liste'], ['memoire', 'De mémoire']].map(([valeur, libelle]) => {
        const bouton = el('input', { type: 'radio', name: 'mode-competences', value: valeur });
        bouton.checked = valeur === actuel;
        bouton.addEventListener('change', () => {
          preferences.modifier({ modeCompetences: valeur });
          etat.reperesVisibles = false;
          rendre();
          document.querySelector(`input[name="mode-competences"][value="${valeur}"]`)?.focus();
        });
        return el('label', { class: 'option-format' }, bouton, el('span', {}, libelle));
      })));
  }

  function rendreSituation() {
    const formulaire = el('form', { novalidate: true },
      mode() === 'memoire' ? formulaireMemoire() : formulaireListe(),
      el('p', { class: 'aide consigne-nombre' }, 'Vise les principales : il y en a deux ou trois.'),
      el('p', { class: 'alerte alerte-avert', id: 'aide-verification', role: 'alert', hidden: true }),
      el('div', { class: 'groupe-boutons' },
        el('button', { type: 'submit', class: 'bouton bouton-principal bouton-grand' }, 'Vérifier'),
        el('button', { type: 'button', class: 'bouton bouton-grand', onclick: () => ouvrirSituation(prochaineSituation(), true) }, 'Passer')));
    formulaire.addEventListener('submit', (evenement) => {
      evenement.preventDefault();
      verifier();
    });
    remplir(zone,
      el('div', { class: 'situation-entete' },
        el('h2', { id: 'titre-situation', tabindex: '-1' }, etat.verifiee ? 'La situation, avec ses indices' : 'Que se passe-t-il ici?'),
        etat.verifiee ? null : choixMode()),
      el('div', { class: 'situation-texte' }, texteSituation()),
      etat.verifiee ? blocCorrection() : formulaire);
  }

  /* ---------- Repères : définitions et progrès ---------- */

  function statistiques() {
    const comptes = new Map(COMPETENCES.map((c) => [c, { trouvee: 0, total: 0 }]));
    for (const { trouvees, oubliees } of Object.values(resultatsCompetences.lire())) {
      for (const c of trouvees) if (comptes.has(c)) Object.assign(comptes.get(c), { trouvee: comptes.get(c).trouvee + 1, total: comptes.get(c).total + 1 });
      for (const c of oubliees) if (comptes.has(c)) comptes.get(c).total += 1;
    }
    return comptes;
  }

  function rendreReperes() {
    const faites = Object.keys(resultatsCompetences.lire()).length;
    const comptes = statistiques();
    const aRevoir = [...comptes]
      .filter(([, x]) => x.total >= 2 && x.trouvee / x.total < 0.7)
      .sort(([, a], [, b]) => a.trouvee / a.total - b.trouvee / b.total)
      .slice(0, 2)
      .map(([nom]) => nom);
    const bilan = faites ? el('div', { class: 'bilan-competences' },
      el('progress', { max: SITUATIONS_COMPETENCES.length, value: faites, 'aria-label': 'Situations faites' }),
      el('p', {}, `${pluriel(faites, 'situation faite', 'situations faites')} sur ${SITUATIONS_COMPETENCES.length}.`,
        aRevoir.length ? [' À revoir : ', el('strong', {}, aRevoir.join(' et ')), '.'] : null)) : null;
    const cacher = mode() === 'memoire' && !etat.verifiee && !etat.reperesVisibles;
    remplir(reperes,
      el('h2', { id: 'titre-reperes' }, 'Les dix compétences'),
      bilan,
      cacher
        ? [
          el('p', {}, 'La liste est cachée pendant que tu cherches de mémoire. Elle revient avec la correction.'),
          el('button', {
            type: 'button',
            class: 'bouton',
            onclick: () => {
              etat.reperesVisibles = true;
              rendreReperes();
              $('titre-reperes').setAttribute('tabindex', '-1');
              $('titre-reperes').focus();
            },
          }, 'Afficher la liste quand même'),
        ]
        : el('ul', { class: 'liste-reperes' }, COMPETENCES.map((c) => {
          const { trouvee, total } = comptes.get(c);
          const [definition, typique] = REPERES_COMPETENCES[c];
          return el('li', {},
            el('p', { class: 'nom-repere' }, majuscule(c), total ? el('span', { class: 'score' }, `trouvée ${trouvee} fois sur ${total}`) : null),
            el('p', { class: 'definition' }, definition),
            el('p', { class: 'typique' }, `Indices : ${typique}.`));
        })),
      faites ? el('button', {
        type: 'button',
        class: 'bouton-lien',
        onclick: () => {
          if (!window.confirm('Effacer tes résultats de cette section? Tes réponses aux questions du jour et à la pratique ne changent pas.')) return;
          resultatsCompetences.effacer();
          rendreReperes();
          annoncer('Résultats effacés.');
          $('titre-reperes').setAttribute('tabindex', '-1');
          $('titre-reperes').focus();
        },
      }, 'Effacer mes résultats') : null);
  }

  function rendre() {
    etat.modeAffiche = mode();
    rendreSituation();
    rendreReperes();
  }

  window.addEventListener('storage', (evenement) => {
    if (evenement.key === `${PREFIXE_STOCKAGE}competences`) rendreReperes();
  });
  // Mode changé ailleurs : autre fenêtre, ou sauvegarde restaurée.
  document.addEventListener('casper:preferences', () => {
    if (etat.situation && etat.modeAffiche !== mode()) rendre();
  });

  VUES.competences = {
    entrer() {
      if (etat.situation) rendreReperes();
      else ouvrirSituation(prochaineSituation(), false);
    },
  };
})();
