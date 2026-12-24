# Advent of CASPer

Entraînement au jugement situationnel, en français : une mise en situation par jour, une pratique illimitée, un exercice pour nommer les compétences du Casper, un décompte avant le test, la dictée au micro, l'enregistrement de tes réponses et un bouton pour copier tes réponses vers Claude afin de les faire corriger.

Outil de pratique non affilié à Altus ni à Acuity Insights. Les notes sont des estimations. Toutes les mises en situation sont originales : aucune question officielle n'est reproduite.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/apercu-sombre.webp">
  <img src="docs/apercu.webp" alt="Question du jour : menu, mise en situation, calendrier et décompte avant le Casper" width="1280">
</picture>

## Télécharger

Va sur la page de la [dernière version](https://github.com/TitienneTibo/advent-of-casper/releases/latest) et télécharge le fichier `advent-of-casper-vX.Y.zip` dans la liste « Assets ». Ne prends pas « Source code » : ce sont les fichiers pour développer, sans les installateurs.

## Installer

- **Windows** : clic droit sur le zip, « Extraire tout », puis double-clic sur « Installer sur Windows ». Le raccourci « Advent of CASPer » est créé sur le Bureau et dans le menu Démarrer.
- **Mac** : double-clic sur le zip, puis double-clic sur « Installer sur Mac ». L'app « Advent of CASPer » est ajoutée au dossier Applications de ton dossier personnel, avec un raccourci sur le Bureau.

Le site s'ouvre dans une fenêtre de Chrome (ou d'Edge sur Windows). Il n'y a rien d'autre à installer : ni serveur, ni Node.js. Le guide complet est dans `LISEZ-MOI.txt`, à l'intérieur du zip. Il explique les avertissements de sécurité de Windows et de macOS, la dictée, la caméra et la désinstallation.

## Mettre à jour

Quand une nouvelle version est publiée, un bandeau « Nouvelle version disponible » s'affiche en haut du site.

- **Site installé avec « Installer sur Windows » ou « Installer sur Mac »** : clique sur « Mettre à jour maintenant », puis accepte la demande de ton navigateur. Elle nomme l'outil de mise à jour : « Windows PowerShell » sur Windows, « Mettre à jour Advent of CASPer » sur Mac. La nouvelle version se télécharge, s'installe et s'ouvre dans une nouvelle fenêtre.
- **Sinon, ou si le bouton ne fait rien** : télécharge le zip, décompresse-le, puis double-clique sur « Mettre à jour sur Windows » ou « Mettre à jour sur Mac ».

Rien à désinstaller avant : tes réponses, ta série de jours, tes brouillons et tes réglages restent dans ton navigateur.

Le bouton existe depuis la version 1.6, et le bandeau depuis la 1.5. Si ta version installée est plus ancienne, installe une première fois la dernière version avec « Mettre à jour sur Windows » ou « Mettre à jour sur Mac »; les suivantes s'installeront avec le bouton.

## Ce que fait l'application

- **Question du jour** : une mise en situation par jour, la même pour tout le monde, à l'écrit, en vidéo simulée ou un mélange des deux. Les jours passés restent accessibles.
- **Pratique illimitée** : tirage au hasard ou série de 5, avec des filtres par compétence, format et longueur. L'historique et un graphique montrent tes réponses par compétence.
- **Questions personnelles** : un interrupteur de la pratique ajoute des questions sur toi (ta motivation, tes limites, tes échecs, tes valeurs…). Les consignes copiées pour la correction s'y adaptent.
- **Compétences** : une section à part pour reconnaître les compétences du Casper dans 50 courtes situations, avec la liste ou de mémoire. La correction surligne les indices dans le texte et explique chaque compétence ([capture](docs/competences.webp)).
- **Décompte** : les jours qui restent avant chaque séance officielle du Casper en français. Tu peux choisir la tienne ou ajouter une autre date.
- **Affichage** : mode clair ou sombre, et une taille qui s'ajuste à l'écran et à la fenêtre, du téléphone à l'écran 4K (réglable dans Réglages > Affichage).
- **Conditions du test** : réflexion facultative de 30 secondes, puis 3 min 30 pour les deux réponses écrites, ou 1 minute par question en vidéo simulée. En mode strict, la saisie se verrouille quand le temps est écoulé.
- **Réponse à voix haute** : dictée au micro (Chrome ou Edge, avec Internet) et enregistrement facultatif avec la caméra et le micro pour te revoir.
- **Correction** : « Copier pour la correction » copie la mise en situation, tes réponses et les consignes de correction, à coller dans une conversation avec Claude.
- **Série de jours** : une flamme s'allume chaque jour de pratique. Le mode sérieux retire tout ce qui ressemble à un jeu.
- **Tes scénarios** : importe tes propres mises en situation depuis un fichier JSON. Une sauvegarde de tes données permet de changer d'ordinateur.

## Tes données

Tout reste dans le navigateur de ton ordinateur (stockage local) : réponses, brouillons, série de jours, réglages. Rien n'est envoyé à un serveur, sauf dans deux cas :

- **la dictée**, quand tu l'actives : le son est transcrit par le service de reconnaissance vocale du navigateur (Google pour Chrome, Microsoft pour Edge);
- **l'avis de nouvelle version** : une fois par jour, l'application demande à l'API publique de GitHub le numéro de la dernière version publiée. Aucune de tes données n'accompagne cette demande. Tu peux désactiver l'avis dans Réglages > Mises à jour.

La politique de sécurité du fichier (CSP) bloque toute autre connexion : les polices et les dessins sont dans le fichier. Le bouton « Mettre à jour maintenant » ne fait aucune connexion lui-même : il lance l'outil de mise à jour installé sur ton ordinateur, qui télécharge la nouvelle version sur GitHub sans rien envoyer.

## Versions

Chaque version porte un numéro X.Y. Ses nouveautés sont affichées dans la page « Nouveautés » de l'application et sur sa page de [version](https://github.com/TitienneTibo/advent-of-casper/releases).

## Pour développer

```
advent-of-casper/
├── construire.py            Assemble la page unique, calcule la CSP, crée les icônes, les installateurs, le zip et les notes
├── .github/workflows/
│   └── publier.yml          Publication automatique de chaque nouvelle version poussée sur main
├── outils/
│   ├── rendre-icone.cjs     Rend src/icone.svg en src/icone-1024.png (Playwright)
│   └── captures-readme.cjs  Refait les captures d'écran de docs/ à partir de la version construite
├── src/
│   ├── gabarit.html         Squelette de la page (question du jour, pratique, compétences, réglages, nouveautés)
│   ├── commun.css           Couleurs des deux thèmes, taille du texte, composants, exercice
│   ├── app.css, decors.css  Menu, en-têtes et paysages; jour.css, pratique.css, competences.css : une vue chacun
│   ├── decors/              Paysages d'hiver des en-têtes (SVG)
│   ├── polices/             Gabarito et Figtree (WOFF2) et leur licence, intégrées à la page
│   ├── apparence.js         Démarrage : attend que le stockage local soit prêt, puis applique thème, taille et mode sérieux
│   ├── commun.js            Utilitaires, icônes, historique, série de jours, dictée, enregistrement, copie, exercice
│   ├── jour.js              Calendrier, format du jour et choix déterministe de la question
│   ├── pratique.js          Tirage, filtres, questions personnelles, série de 5, historique, import
│   ├── competences.js       Exercice pour nommer les compétences d'une situation
│   ├── decompte.js          Jours restants avant chaque séance du Casper
│   ├── reglages.js          Affichage, mode sérieux, format du jour, sauvegarde et restauration
│   ├── maj.js               Avis de nouvelle version (GitHub Releases) et bouton « Mettre à jour maintenant »
│   ├── app.js               Navigation, bouton du thème, flamme de la série, caméra, nouveautés
│   ├── icone.svg            Icône (logo, favicon); icone-1024.png en est le rendu
│   ├── scenarios.json       Scénarios originaux (champ « depuis » : mois d'entrée dans le calendrier)
│   ├── questions-personnelles.json   Questions personnelles de la pratique
│   ├── situations-competences.json   Situations de la section Compétences, avec leurs indices et leur correction
│   ├── dates-casper.json    Séances officielles du Casper en français, sources et date de vérification
│   ├── versions.json        Journal des versions (la première entrée est la version courante)
│   ├── publication.json     Dépôt GitHub où sont publiées les versions
│   ├── LISEZ-MOI.txt        Guide livré dans le zip
│   └── installateurs/       Installation et mise à jour : .bat et .ps1 (Windows), .command et .sh (Mac),
│                            dont les outils du bouton (mettre-a-jour-windows.ps1, mettre-a-jour-mac.sh)
├── tests/                   Tests de bout en bout (Playwright) et audit d'accessibilité (axe-core)
└── docs/                    Captures d'écran de ce README
```

### Construire

```bash
python3 construire.py
```

Il faut Python 3 avec Pillow, et Node.js pour vérifier la syntaxe du JavaScript. Le résultat va dans `dist/` : le dossier de l'archive, `advent-of-casper-vX.Y.zip` et `notes-vX.Y.md` (texte de la page de la version). Après un changement de `src/icone.svg`, lance d'abord `node outils/rendre-icone.cjs`.

### Tester

Les tests ont besoin de Playwright et de Chromium, déjà installés dans les sessions Claude Code sur le web. Ailleurs, installe-les avec `npm install --prefix tests playwright` puis `npx --prefix tests playwright install chromium`. Installe ensuite axe-core :

```bash
npm install --prefix tests
```

Puis lance les tests sur la version construite dans `dist/` (environ une minute; plusieurs suites roulent en même temps) :

```bash
npm test --prefix tests
```

Une suite se lance aussi toute seule, par exemple `node tests/competences.cjs`.

| Fichier | Contenu |
| --- | --- |
| `tests/tous.cjs` | Lance toutes les suites et affiche un bilan (`--complet` pour voir chaque vérification) |
| `tests/maj.cjs` | Avis de nouvelle version : nouvelle version, à jour, erreurs, hors ligne, avis désactivé, « Plus tard », délais, bouton « Mettre à jour maintenant » |
| `tests/scripts.cjs` | Installateur et outil de mise à jour Mac exécutés avec GitHub et macOS simulés; contrôles des scripts Windows |
| `tests/calendrier.cjs` | Les questions des mois déjà publiés ne changent pas (référence : `tests/calendrier.json`) |
| `tests/fonctions.cjs` | Question du jour, formats, dictée, enregistrement, série de jours, mode sérieux, sauvegarde |
| `tests/parcours.cjs` | Série de 5, import de scénarios, nouveautés, caméra, bandeau après une mise à jour |
| `tests/competences.cjs` | Section Compétences : situations et indices, correction, mode « De mémoire », résultats gardés |
| `tests/personnelles.cjs` | Questions personnelles : interrupteur, tirage, série de 5, texte copié, un an de questions du jour inchangées |
| `tests/decompte.cjs` | Décompte : jours restants, choix de la séance, date ajoutée, changement de jour, fin du cycle |
| `tests/stockage.cjs` | Démarrage : le stockage local n'est jamais lu trop tôt, et il est retrouvé après chaque rechargement |
| `tests/apparence.cjs` | Thème, taille, disposition, débordements de 320 à 3840 px, contraste du texte sur les paysages, mode sérieux |
| `tests/accessibilite.cjs` | Audit axe-core (WCAG 2.2 AA) en mode clair et sombre |

Les tests utilisent une horloge fixe (4 décembre 2026, midi à Montréal). La caméra, le micro, la reconnaissance vocale, l'API de GitHub et les commandes propres à macOS sont simulés : aucune requête ne sort vers Internet. Les scripts PowerShell ne sont pas exécutés : `construire.py` et `tests/scripts.cjs` vérifient leur encodage, leurs guillemets, leurs accolades et leurs variables. Essaie toute modification de ces scripts sur un vrai Windows avant de publier.

### Publier une nouvelle version

1. Ajoute une entrée en tête de `src/versions.json` : numéro, date et changements, écrits pour l'utilisateur.
2. Lance `python3 construire.py`, puis les tests.
3. Pousse sur `main`. GitHub Actions (`.github/workflows/publier.yml`) voit que la version en tête de `src/versions.json` n'est pas encore publiée : il construit le zip à partir des sources et crée la version `vX.Y` (tag compris) avec ses notes. Une version déjà publiée n'est jamais remplacée. Pousser soi-même un tag `vX.Y` fonctionne aussi.
4. Les applications installées affichent l'avis de nouvelle version dans les 20 heures qui suivent, avec le bouton « Mettre à jour maintenant ».

### Bouton « Mettre à jour maintenant »

Une page ouverte depuis un fichier ne peut pas remplacer son propre fichier. L'installateur ajoute donc un petit outil de mise à jour et lui associe le lien `advent-of-casper://`, pour l'utilisateur seulement, sans droits d'administrateur :

- **Windows** : `mettre-a-jour.ps1` dans `%LOCALAPPDATA%\AdventOfCasper`, et la clé `HKEY_CURRENT_USER\Software\Classes\advent-of-casper`;
- **Mac** : l'app cachée « Mettre à jour Advent of CASPer » dans `~/Library/AdventOfCasper`, enregistrée auprès de macOS avec `lsregister`.

Le bouton n'apparaît que dans la copie installée, reconnue à son emplacement. Il ouvre `advent-of-casper://mettre-a-jour`; le navigateur demande la permission, puis lance l'outil. L'outil ignore le contenu du lien. Il télécharge le zip de la dernière version publiée sur GitHub, vérifie son empreinte SHA-256 (Windows), puis lance l'installateur de cette version en mode mise à jour, qui ouvre la nouvelle version. Les outils déjà installés lancent les installateurs des versions futures : garde le nom du zip `advent-of-casper-vX.Y.zip`, son dossier `advent-of-casper-vX.Y/fichiers` et les arguments `-MiseAJour` (`installer-windows.ps1`) et `mettre-a-jour` (`installer-mac.sh`).

### Règles du projet

- Interface en français québécois, directe et sobre, sans émojis.
- Aucune question officielle d'Altus ou d'Acuity Insights n'est reproduite : les mises en situation sont originales.
- Le pied de page garde la mention « Outil de pratique non affilié à Altus ni à Acuity Insights. Les notes sont des estimations. »
- La question d'un jour déjà publié ne change jamais. Un nouveau scénario reçoit un champ « depuis » (AAAA-MM) qui commence au plus tôt le mois suivant. Fige chaque mois publié avec `node tests/calendrier.cjs --ajouter=AAAA-MM`.
- Une question personnelle porte sur le vécu et reste dans `src/questions-personnelles.json` : elle n'entre pas dans le calendrier.
- Dans `src/situations-competences.json`, chaque indice est un extrait exact et unique du texte de la situation (`construire.py` le vérifie).
- Les séances de `src/dates-casper.json` viennent des pages des universités et des cégeps, notées dans le fichier avec la date de la vérification. Mets-les à jour à chaque cycle d'admission, avec au moins deux sources qui concordent.
- Les couleurs donnent une information : écrit (turquoise), vidéo (violet), question personnelle (rose), fait (vert), en cours (ambre), temps dépassé (rouge), flamme (orange). Le mode sérieux retire la flamme, les félicitations et les paysages, pas ces couleurs.
- Les dimensions sont en `rem` et les seuils de mise en page sont des requêtes de conteneur : tout suit la taille de l'écran et la taille choisie.
- Rien ne touche au `localStorage` avant la promesse `stockagePret` (`src/apparence.js`). Dans Chrome et Edge, une page `file://` qui le lit trop tôt, dès l'en-tête, le voit parfois vide jusqu'à sa fermeture : l'historique semble disparu et les réponses sont perdues. Les modules démarrent donc après cette promesse (`construire.py`), et `commun.js` ne fait que définir. Dans les tests, remplis le stockage avec `remplirStockage`, jamais avec `addInitScript`.
- Les données restent dans le `localStorage` du navigateur, sous le préfixe `casper:v1:`. Les fichiers « Mettre à jour » et le bouton « Mettre à jour maintenant » remplacent l'application sans changer de navigateur.
- Le zip, son dossier et les arguments des installateurs ne changent pas de nom : les outils déjà installés en dépendent (voir la section sur le bouton « Mettre à jour maintenant »).
