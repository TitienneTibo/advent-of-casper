# Advent of CASPer : consignes pour Claude

Lire la section « Pour développer » du README avant de modifier le projet.

- Tout le texte visible est en français québécois, direct et sobre, sans émojis. Ponctuation québécoise : pas d'espace avant ; ? !
- Ne reproduis aucune question officielle d'Altus ou d'Acuity Insights : les mises en situation sont originales.
- Le pied de page contient exactement « Outil de pratique non affilié à Altus ni à Acuity Insights. Les notes sont des estimations. » (construire.py le vérifie).
- La question d'un jour déjà publié ne change jamais : un nouveau scénario reçoit un champ « depuis » (AAAA-MM) au plus tôt le mois suivant, et `node tests/calendrier.cjs` doit passer.
- Les questions personnelles (`src/questions-personnelles.json`, interrupteur de la pratique) n'entrent jamais dans le calendrier.
- Section Compétences (`src/situations-competences.json`) : chaque indice est un extrait exact et unique du texte, deux ou trois compétences principales par situation, et le texte ne nomme pas la compétence cherchée.
- Dates du Casper (`src/dates-casper.json`) : seulement des dates trouvées dans au moins deux sources qui concordent (universités, cégeps, Acuity Insights), avec les sources et la date de vérification dans le fichier. À refaire à chaque cycle d'admission.
- Interface : dimensions en `rem`, seuils en requêtes de conteneur, couleurs définies pour les deux thèmes dans `src/commun.css`. Les couleurs ont un sens (écrit, vidéo, question personnelle, fait, en cours, dépassement, flamme) : n'en fais pas de simples décorations. Le mode sérieux masque tout ce qui porte la classe `ludique`.
- Stockage local : rien n'y touche avant la promesse `stockagePret` (`src/apparence.js`), sinon Chrome peut donner un stockage vide à la page `file://` et perdre les réponses. `commun.js` ne fait que définir; les autres modules démarrent après la promesse. `node tests/stockage.cjs` doit passer.
- Icônes : tracés dans `TRACES_ICONES` (`src/commun.js`), utilisés dans le gabarit avec `{{ICONE:nom}}`. La page a deux scripts (`apparence.js` dans l'en-tête, puis le reste) : `construire.py` calcule l'empreinte de chacun pour la CSP.
- Nouvelle version : entrée en tête de `src/versions.json`, `python3 construire.py`, tous les tests (`npm test --prefix tests`), puis commit et push sur `main`. Le workflow `.github/workflows/publier.yml` crée alors le tag `vX.Y` et la version avec son zip (inutile de pousser un tag : la session Claude Code ne peut pas le faire).
- Le dépôt est public : n'y mets jamais de fichier personnel de l'utilisateur (par exemple des simulations fournies par son école).
- Les outils du bouton « Mettre à jour maintenant » déjà installés chez les utilisateurs téléchargent `advent-of-casper-vX.Y.zip` et lancent `advent-of-casper-vX.Y/fichiers/installer-windows.ps1 -MiseAJour` ou `installer-mac.sh mettre-a-jour` de la nouvelle version : ne change jamais ces noms ni ces arguments (README, section sur le bouton).
- PowerShell n'est pas disponible dans la session : garde les scripts Windows simples, avec les tournures déjà présentes, et signale à l'utilisateur ce qui doit être essayé sur un vrai Windows.
- Le contenu dynamique est inséré avec textContent, jamais innerHTML. Toute nouvelle connexion réseau doit être ajoutée à la CSP dans `construire.py` et expliquée dans le README et LISEZ-MOI.txt.
