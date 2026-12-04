#!/bin/bash
# Outil de mise à jour Mac d'Advent of CASPer.
# Le bouton « Mettre à jour maintenant » de l'application ouvre le lien advent-of-casper://mettre-a-jour.
# macOS lance alors l'app cachée « Mettre à jour Advent of CASPer » (créée par installer-mac.sh dans
# ~/Library/AdventOfCasper), qui lance une copie temporaire de ce script. Le script télécharge la dernière
# version publiée sur GitHub, puis lance son installateur en mode mise à jour, qui ouvre la nouvelle version.
# Le contenu du lien est ignoré : il ne choisit ni la version, ni l'adresse de téléchargement.
# Pas de terminal : les messages vont dans ~/Library/AdventOfCasper/mise-a-jour.log, et une fenêtre
# s'affiche seulement si la mise à jour échoue ou s'il n'y a rien à faire.
# Compatibilité : les versions futures doivent garder le zip advent-of-casper-vX.Y.zip, son dossier
# advent-of-casper-vX.Y/fichiers et le mode « mettre-a-jour » de installer-mac.sh.

DEPOT="{{DEPOT_GITHUB}}"
DOSSIER="$HOME/Library/AdventOfCasper"
FICHIER_VERSION="$DOSSIER/version.txt"
PAGE_VERSIONS="https://github.com/$DEPOT/releases/latest"
TRAVAIL=""
COPIE_TEMPORAIRE=0
[ "$1" = "--copie-temporaire" ] && COPIE_TEMPORAIRE=1

nettoyer() {
  if [ -n "$TRAVAIL" ]; then rm -rf "$TRAVAIL"; fi
  if [ "$COPIE_TEMPORAIRE" = 1 ]; then rm -f "$0"; fi
}
trap nettoyer EXIT

# Fenêtres de message : le texte passe en argument, jamais dans le code AppleScript. Elles se ferment seules
# après 10 minutes, pour que l'outil se termine même si personne ne répond (un nouveau clic peut alors le relancer).
informer() {
  osascript -e 'on run argv' \
    -e 'display dialog (item 1 of argv) with title "Advent of CASPer" buttons {"OK"} default button 1 giving up after 600' \
    -e 'end run' "$1" >/dev/null 2>&1
}
echouer() {
  echo "Échec : $1"
  local choix
  choix="$(osascript -e 'on run argv' \
    -e 'set reponse to display dialog (item 1 of argv) with title "Advent of CASPer" buttons {"Fermer", "Ouvrir la page des versions"} default button 2 with icon caution giving up after 600' \
    -e 'return button returned of reponse' \
    -e 'end run' "La mise à jour n’a pas pu se faire : $1

Tes réponses ne sont pas touchées : elles restent dans ton navigateur. Pour mettre à jour à la main, télécharge le zip de la dernière version, décompresse-le, puis double-clique sur « Mettre à jour sur Mac »." 2>/dev/null)"
  if [ "$choix" = "Ouvrir la page des versions" ]; then open "$PAGE_VERSIONS"; fi
  exit 1
}
# 1.4 -> 10400 : permet de comparer deux numéros de version (même calcul que installer-mac.sh).
numero_version() { local IFS=.; set -- $1; echo $(( ${1:-0} * 10000 + ${2:-0} * 100 + ${3:-0} )); }

echo "Mise à jour d'Advent of CASPer ($(date))"

# Dernière version publiée : github.com/<dépôt>/releases/latest redirige vers la page de son tag (vX.Y).
FINALE="$(curl -fsSL --max-time 30 -o /dev/null -w '%{url_effective}' "$PAGE_VERSIONS")" \
  || echouer "impossible de joindre GitHub. Vérifie ta connexion Internet, puis réessaie."
echo "Dernière version : $FINALE"
shopt -s nocasematch
case "$FINALE" in
  "https://github.com/$DEPOT/releases/tag/"*) ;;
  *) echouer "aucune version publiée n’a été trouvée sur GitHub." ;;
esac
shopt -u nocasematch
TAG="${FINALE##*/}"
[[ "$TAG" =~ ^v[0-9]+(\.[0-9]+){1,3}$ ]] || echouer "numéro de version inattendu sur GitHub ($TAG)."
NOUVELLE="${TAG#v}"

INSTALLEE=""
[ -f "$FICHIER_VERSION" ] && INSTALLEE="$(tr -d '[:space:]' < "$FICHIER_VERSION")"
if [[ "$INSTALLEE" =~ ^[0-9]+(\.[0-9]+){0,2}$ ]] && [ "$(numero_version "$INSTALLEE")" -ge "$(numero_version "$NOUVELLE")" ]; then
  echo "Déjà à jour : version $INSTALLEE."
  informer "Advent of CASPer est déjà à jour (version $INSTALLEE) : rien n’a été changé."
  exit 0
fi

echo "Téléchargement de la version $NOUVELLE…"
TRAVAIL="$(mktemp -d "${TMPDIR:-/tmp}/advent-of-casper-maj.XXXXXX")" || echouer "impossible de créer un dossier temporaire."
ZIP="$TRAVAIL/advent-of-casper-$TAG.zip"
curl -fsSL --max-time 300 -o "$ZIP" "https://github.com/$DEPOT/releases/download/$TAG/advent-of-casper-$TAG.zip" \
  || echouer "le téléchargement de la version $NOUVELLE a échoué. Réessaie dans quelques minutes."
ditto -x -k "$ZIP" "$TRAVAIL/extrait" || echouer "le fichier téléchargé est abîmé. Réessaie dans quelques minutes."
INSTALLEUR="$TRAVAIL/extrait/advent-of-casper-$TAG/fichiers/installer-mac.sh"
[ -f "$INSTALLEUR" ] || echouer "l’installateur de la version $NOUVELLE est introuvable dans le zip."

# L'installateur de la nouvelle version remplace le site et les apps, puis ouvre la nouvelle version.
/bin/bash "$INSTALLEUR" mettre-a-jour < /dev/null || echouer "l’installation de la version $NOUVELLE n’a pas pu se terminer."
[ "$(tr -d '[:space:]' < "$FICHIER_VERSION" 2>/dev/null)" = "$NOUVELLE" ] \
  || echouer "l’installation de la version $NOUVELLE n’a pas pu se terminer."
echo "Mise à jour terminée : version $NOUVELLE."
exit 0
