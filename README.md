# Advent of CASPer

Entraînement au jugement situationnel, en français : une mise en situation par jour, une pratique illimitée, la dictée au micro, l'enregistrement de tes réponses et un bouton pour copier tes réponses vers Claude afin de les faire corriger.

Outil de pratique non affilié à Altus ni à Acuity Insights. Les notes sont des estimations. Toutes les mises en situation sont originales : aucune question officielle n'est reproduite.

![Question du jour : calendrier, série de jours et mise en situation](docs/apercu.png)

## Télécharger

Va sur la page de la [dernière version](https://github.com/TitienneTibo/advent-of-casper/releases/latest) et télécharge le fichier `advent-of-casper-vX.Y.zip` dans la liste « Assets ». Ne prends pas « Source code » : ce sont les fichiers pour développer, sans les installateurs.

## Installer

- **Windows** : clic droit sur le zip, « Extraire tout », puis double-clic sur « Installer sur Windows ». Le raccourci « Advent of CASPer » est créé sur le Bureau et dans le menu Démarrer.
- **Mac** : double-clic sur le zip, puis double-clic sur « Installer sur Mac ». L'app « Advent of CASPer » est ajoutée au dossier Applications de ton dossier personnel, avec un raccourci sur le Bureau.

Le site s'ouvre dans une fenêtre de Chrome (ou d'Edge sur Windows). Il n'y a rien d'autre à installer : ni serveur, ni Node.js. Le guide complet est dans `LISEZ-MOI.txt`, à l'intérieur du zip. Il explique les avertissements de sécurité de Windows et de macOS, la dictée, la caméra et la désinstallation.

## Mettre à jour

Quand une nouvelle version est publiée, un bandeau « Nouvelle version disponible » s'affiche en haut du site, avec un bouton pour la télécharger. Décompresse le zip, puis double-clique sur « Mettre à jour sur Windows » ou « Mettre à jour sur Mac ».

Rien à désinstaller avant : tes réponses, ta série de jours, tes brouillons et tes réglages restent dans ton navigateur.

Les versions 1.4 et plus anciennes n'ont pas ce bandeau. Installe une première fois la version 1.5 (ou une plus récente) avec « Mettre à jour »; les versions suivantes seront annoncées dans le site.

## Ce que fait l'application

- **Question du jour** : une mise en situation par jour, la même pour tout le monde, à l'écrit, en vidéo simulée ou un mélange des deux. Les jours passés restent accessibles.
- **Pratique illimitée** : tirage au hasard ou série de 5, avec des filtres par compétence, format et longueur. L'historique et un graphique montrent tes réponses par compétence.
- **Conditions du test** : réflexion facultative de 30 secondes, puis 3 min 30 pour les deux réponses écrites, ou 1 minute par question en vidéo simulée. En mode strict, la saisie se verrouille quand le temps est écoulé.
- **Réponse à voix haute** : dictée au micro (Chrome ou Edge, avec Internet) et enregistrement facultatif avec la caméra et le micro pour te revoir.
- **Correction** : « Copier pour la correction » copie la mise en situation, tes réponses et les consignes de correction, à coller dans une conversation avec Claude.
- **Série de jours** : une flamme s'allume chaque jour de pratique. Le mode sérieux retire tout ce qui ressemble à un jeu.
- **Tes scénarios** : importe tes propres mises en situation depuis un fichier JSON. Une sauvegarde de tes données permet de changer d'ordinateur.

## Tes données

Tout reste dans le navigateur de ton ordinateur (stockage local) : réponses, brouillons, série de jours, réglages. Rien n'est envoyé à un serveur, sauf dans deux cas :

- **la dictée**, quand tu l'actives : le son est transcrit par le service de reconnaissance vocale du navigateur (Google pour Chrome, Microsoft pour Edge);
- **l'avis de nouvelle version** : une fois par jour, l'application demande à l'API publique de GitHub le numéro de la dernière version publiée. Aucune de tes données n'accompagne cette demande. Tu peux désactiver l'avis dans Réglages > Mises à jour.

La politique de sécurité du fichier (CSP) bloque toute autre connexion.

## Versions

Chaque version porte un numéro X.Y. Ses nouveautés sont affichées dans la page « Nouveautés » de l'application et sur sa page de [version](https://github.com/TitienneTibo/advent-of-casper/releases).

## Pour développer

```
advent-of-casper/
├── construire.py            Assemble la page unique, calcule la CSP, crée les icônes, les installateurs, le zip et les notes
├── .github/workflows/
│   └── publier.yml          Publication automatique quand un tag vX.Y est poussé
├── outils/
│   └── rendre-icone.cjs     Rend src/icone.svg en src/icone-1024.png (Playwright)
├── src/
│   ├── gabarit.html         Squelette de la page (question du jour, pratique, réglages, nouveautés)
│   ├── commun.css, jour.css, pratique.css, app.css
│   ├── commun.js            Utilitaires, historique, série de jours, dictée, enregistrement, copie, exercice
│   ├── jour.js              Calendrier, format du jour et choix déterministe de la question
│   ├── pratique.js          Tirage, filtres, série de 5, historique, import
│   ├── reglages.js          Mode sérieux, format du jour, sauvegarde et restauration
│   ├── maj.js               Avis de nouvelle version (GitHub Releases)
│   ├── app.js               Navigation, flamme de la série, caméra, nouveautés
│   ├── icone.svg            Icône (logo, favicon); icone-1024.png en est le rendu
│   ├── scenarios.json       Scénarios originaux (champ « depuis » : mois d'entrée dans le calendrier)
│   ├── versions.json        Journal des versions (la première entrée est la version courante)
│   ├── publication.json     Dépôt GitHub où sont publiées les versions
│   ├── LISEZ-MOI.txt        Guide livré dans le zip
│   └── installateurs/       Installation et mise à jour : .bat et .ps1 (Windows), .command et .sh (Mac)
├── tests/                   Tests de bout en bout (Playwright) et audit d'accessibilité (axe-core)
└── docs/apercu.png          Capture d'écran de ce README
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

Puis lance les tests sur la version construite dans `dist/` :

```bash
npm test --prefix tests
```

| Fichier | Contenu |
| --- | --- |
| `tests/maj.cjs` | Avis de nouvelle version : nouvelle version, à jour, erreurs, hors ligne, avis désactivé, « Plus tard », délais |
| `tests/calendrier.cjs` | Les questions des mois déjà publiés ne changent pas (référence : `tests/calendrier.json`) |
| `tests/fonctions.cjs` | Question du jour, formats, dictée, enregistrement, série de jours, mode sérieux, sauvegarde |
| `tests/parcours.cjs` | Série de 5, import de scénarios, nouveautés, caméra, bandeau après une mise à jour |
| `tests/accessibilite.cjs` | Audit axe-core (WCAG 2.2 AA) en mode clair et sombre |

Les tests utilisent une horloge fixe (4 décembre 2026, midi à Montréal). La caméra, le micro, la reconnaissance vocale et l'API de GitHub sont simulés : aucune requête ne sort vers Internet.

### Publier une nouvelle version

1. Ajoute une entrée en tête de `src/versions.json` : numéro, date et changements, écrits pour l'utilisateur.
2. Lance `python3 construire.py`, puis les tests.
3. Pousse sur `main`. GitHub Actions (`.github/workflows/publier.yml`) voit que la version en tête de `src/versions.json` n'est pas encore publiée : il construit le zip à partir des sources et crée la version `vX.Y` (tag compris) avec ses notes. Une version déjà publiée n'est jamais remplacée. Pousser soi-même un tag `vX.Y` fonctionne aussi.
4. Les applications installées affichent l'avis de nouvelle version dans les 20 heures qui suivent.

### Règles du projet

- Interface en français québécois, directe et sobre, sans émojis.
- Aucune question officielle d'Altus ou d'Acuity Insights n'est reproduite : les mises en situation sont originales.
- Le pied de page garde la mention « Outil de pratique non affilié à Altus ni à Acuity Insights. Les notes sont des estimations. »
- La question d'un jour déjà publié ne change jamais. Un nouveau scénario reçoit un champ « depuis » (AAAA-MM) qui commence au plus tôt le mois suivant. Fige chaque mois publié avec `node tests/calendrier.cjs --ajouter=AAAA-MM`.
- Les données restent dans le `localStorage` du navigateur, sous le préfixe `casper:v1:`. Les fichiers « Mettre à jour » remplacent l'application sans changer de navigateur.
