#!/bin/bash
# Installateur et outil de mise à jour Mac d'Advent of CASPer.
# Lancé par « Installer sur Mac » (mode installer) ou « Mettre à jour sur Mac » (mode mettre-a-jour),
# ou, sans terminal, par l'outil du bouton « Mettre à jour maintenant » (mettre-a-jour-mac.sh, mode mettre-a-jour).
# Copie le site dans ~/Library/AdventOfCasper et crée (ou met à jour) l'app « Advent of CASPer »
# dans le dossier Applications de ton dossier personnel, ainsi que l'app cachée « Mettre à jour Advent of CASPer »
# qui reçoit le lien advent-of-casper:// du bouton. Aucun mot de passe administrateur n'est nécessaire.
# Tes réponses ne sont jamais touchées : elles sont gardées par le navigateur, pas dans ces dossiers.

MODE="${1:-installer}"
VERSION="{{VERSION}}"
ICI="$(cd "$(dirname "$0")" && pwd)"
SOURCE="$ICI/advent-of-casper.html"
ICONE_SOURCE="$ICI/icone.icns"
DOSSIER="$HOME/Library/AdventOfCasper"
PAGE="$DOSSIER/advent-of-casper.html"
FICHIER_VERSION="$DOSSIER/version.txt"
APPLICATIONS="$HOME/Applications"
APP="$APPLICATIONS/Advent of CASPer.app"
RACCOURCI="$HOME/Desktop/Advent of CASPer"

attendre() { echo; read -r -n 1 -s -p "Appuie sur une touche pour fermer cette fenêtre."; echo; }
echec() {
  echo
  echo "L'opération a échoué : $1"
  echo "Tes réponses ne sont pas touchées : elles restent dans ton navigateur."
  echo "Solution de rechange : ouvre le dossier « fichiers » et double-clique sur advent-of-casper.html."
  attendre
  exit 1
}
chrome_installe() { [ -d "/Applications/Google Chrome.app" ] || [ -d "$HOME/Applications/Google Chrome.app" ]; }
# 1.4 -> 10400 : permet de comparer deux numéros de version.
numero_version() { local IFS=.; set -- $1; echo $(( ${1:-0} * 10000 + ${2:-0} * 100 + ${3:-0} )); }

# Version déjà installée : version.txt depuis la 1.4, sinon lue dans la page installée.
DEJA_INSTALLE=0
ANCIENNE=""
if [ -f "$PAGE" ]; then
  DEJA_INSTALLE=1
  if [ -f "$FICHIER_VERSION" ]; then
    ANCIENNE="$(tr -d '[:space:]' < "$FICHIER_VERSION")"
  else
    ANCIENNE="$(grep -o '"version":"[0-9.]*"' "$PAGE" | head -n 1 | sed 's/.*:"\([0-9.]*\)"/\1/')"
  fi
fi
MISE_A_JOUR=0
[ "$MODE" = "mettre-a-jour" ] && [ "$DEJA_INSTALLE" = 1 ] && MISE_A_JOUR=1

# Un fichier plus ancien (par exemple un vieux dossier resté dans Téléchargements) ne remplace pas une version plus récente.
if [[ "$ANCIENNE" =~ ^[0-9]+(\.[0-9]+){0,2}$ ]] && [ "$(numero_version "$ANCIENNE")" -gt "$(numero_version "$VERSION")" ]; then
  echo "La version installée ($ANCIENNE) est plus récente que celle de ce dossier ($VERSION) : rien n'a été changé."
  echo "Utilise le fichier « Mettre à jour sur Mac » du dossier de la version la plus récente."
  attendre
  exit 0
fi

if [ "$MODE" = "mettre-a-jour" ] && [ "$DEJA_INSTALLE" = 0 ]; then
  echo "Aucune installation d'Advent of CASPer n'a été trouvée sur ce Mac : installation complète de la version $VERSION…"
elif [ "$MISE_A_JOUR" = 1 ] && [ "$ANCIENNE" = "$VERSION" ]; then
  echo "La version $VERSION est déjà installée : ses fichiers sont remplacés par une copie neuve…"
elif [ "$MISE_A_JOUR" = 1 ]; then
  echo "Mise à jour d'Advent of CASPer : de la version ${ANCIENNE:-installée} à la version $VERSION…"
else
  echo "Installation d'Advent of CASPer (version $VERSION)…"
fi

[ -f "$SOURCE" ] || echec "le fichier advent-of-casper.html est introuvable. Décompresse tout le zip, puis relance le fichier."
mkdir -p "$DOSSIER" "$APPLICATIONS" || echec "impossible de créer les dossiers d'installation."
cp "$SOURCE" "$PAGE" || echec "impossible de copier le site."
printf '%s\n' "$VERSION" > "$FICHIER_VERSION"

# Petite application qui ouvre le site : dans une fenêtre de Chrome si Chrome est installé,
# sinon dans le navigateur par défaut (même règle qu'avant, donc le même navigateur et les mêmes données).
# Les fichiers de l'app sont remplacés sur place : une app gardée dans le Dock reste valide.
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources" || echec "impossible de créer l'application."
cat > "$APP/Contents/MacOS/advent-of-casper" <<'LANCEUR'
#!/bin/bash
PAGE="$HOME/Library/AdventOfCasper/advent-of-casper.html"
ADRESSE="file://$(printf '%s' "$PAGE" | sed 's/ /%20/g')"
if [ -d "/Applications/Google Chrome.app" ] || [ -d "$HOME/Applications/Google Chrome.app" ]; then
  open -na "Google Chrome" --args --app="$ADRESSE"
else
  open "$PAGE"
fi
LANCEUR
chmod +x "$APP/Contents/MacOS/advent-of-casper" || echec "impossible de préparer l'application."
cat > "$APP/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleName</key><string>Advent of CASPer</string>
  <key>CFBundleDisplayName</key><string>Advent of CASPer</string>
  <key>CFBundleIdentifier</key><string>local.adventofcasper.lanceur</string>
  <key>CFBundleShortVersionString</key><string>$VERSION</string>
  <key>CFBundleVersion</key><string>$VERSION</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleExecutable</key><string>advent-of-casper</string>
  <key>CFBundleIconFile</key><string>icone</string>
  <key>LSUIElement</key><true/>
</dict>
</plist>
PLIST
[ -f "$ICONE_SOURCE" ] && cp "$ICONE_SOURCE" "$APP/Contents/Resources/icone.icns"

# Bouton « Mettre à jour maintenant » de l'application : petite app cachée qui reçoit le lien
# advent-of-casper:// et lance l'outil de mise à jour (mettre-a-jour-mac.sh). Un échec ici n'empêche pas
# l'installation : seul le bouton ne fonctionnerait pas (le zip reste possible pour mettre à jour).
OUTIL_MAJ="$DOSSIER/Mettre à jour Advent of CASPer.app"
LSREGISTER="/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister"
preparer_bouton_maj() {
  [ -f "$ICI/mettre-a-jour-mac.sh" ] || return 1
  mkdir -p "$OUTIL_MAJ/Contents/MacOS" "$OUTIL_MAJ/Contents/Resources" || return 1
  cp "$ICI/mettre-a-jour-mac.sh" "$OUTIL_MAJ/Contents/Resources/mettre-a-jour.sh" || return 1
  cat > "$OUTIL_MAJ/Contents/MacOS/mettre-a-jour" <<'OUTIL' || return 1
#!/bin/bash
# Lancée par macOS quand l'application ouvre le lien advent-of-casper://mettre-a-jour.
# La mise à jour remplace les fichiers de cette app : l'outil tourne donc depuis une copie temporaire.
COPIE="$(mktemp "${TMPDIR:-/tmp}/advent-of-casper-maj.XXXXXX")" || exit 1
cp "$(dirname "$0")/../Resources/mettre-a-jour.sh" "$COPIE" || exit 1
exec /bin/bash "$COPIE" --copie-temporaire > "$HOME/Library/AdventOfCasper/mise-a-jour.log" 2>&1
OUTIL
  chmod +x "$OUTIL_MAJ/Contents/MacOS/mettre-a-jour" || return 1
  cat > "$OUTIL_MAJ/Contents/Info.plist" <<PLIST || return 1
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleName</key><string>Mettre à jour Advent of CASPer</string>
  <key>CFBundleDisplayName</key><string>Mettre à jour Advent of CASPer</string>
  <key>CFBundleIdentifier</key><string>local.adventofcasper.miseajour</string>
  <key>CFBundleShortVersionString</key><string>$VERSION</string>
  <key>CFBundleVersion</key><string>$VERSION</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleExecutable</key><string>mettre-a-jour</string>
  <key>CFBundleIconFile</key><string>icone</string>
  <key>LSUIElement</key><true/>
  <key>CFBundleURLTypes</key>
  <array>
    <dict>
      <key>CFBundleURLName</key><string>local.adventofcasper.miseajour</string>
      <key>CFBundleURLSchemes</key><array><string>advent-of-casper</string></array>
    </dict>
  </array>
</dict>
</plist>
PLIST
  if [ -f "$ICONE_SOURCE" ]; then cp "$ICONE_SOURCE" "$OUTIL_MAJ/Contents/Resources/icone.icns"; fi
  return 0
}
BOUTON_PRET=0
preparer_bouton_maj && BOUTON_PRET=1

# Retire la quarantaine héritée du téléchargement, puis rafraîchit l'icône.
xattr -cr "$APP" "$DOSSIER" 2>/dev/null
touch "$APP"
# Fait connaître le lien advent-of-casper:// à macOS (sans mot de passe administrateur).
if [ "$BOUTON_PRET" = 1 ]; then
  { [ -x "$LSREGISTER" ] && "$LSREGISTER" -f "$OUTIL_MAJ" >/dev/null 2>&1; } || BOUTON_PRET=0
fi

# Raccourci sur le Bureau : créé à l'installation, pas recréé par une mise à jour si tu l'as supprimé.
if [ "$MISE_A_JOUR" = 0 ] && { [ -L "$RACCOURCI" ] || [ ! -e "$RACCOURCI" ]; }; then
  rm -f "$RACCOURCI"
  if ! ln -s "$APP" "$RACCOURCI" 2>/dev/null; then
    echo "(Le raccourci sur le Bureau n'a pas pu être créé : ouvre l'app depuis le dossier Applications de ton dossier personnel.)"
  fi
fi

echo
if [ "$MISE_A_JOUR" = 1 ]; then
  echo "Mise à jour terminée : Advent of CASPer est maintenant à la version $VERSION."
  echo "Tes réponses, ta série de jours, tes brouillons et tes réglages sont conservés : ils sont gardés par ton navigateur, pas dans le dossier de l'app."
else
  echo "Installation terminée (version $VERSION)."
  echo "L'app « Advent of CASPer » est dans $APPLICATIONS, avec un raccourci sur ton Bureau."
fi
if chrome_installe; then
  echo "Elle ouvre le site dans une fenêtre de Google Chrome."
else
  echo "Chrome n'est pas installé : le site s'ouvre dans ton navigateur par défaut."
  echo "Pour la caméra et la dictée, Chrome est recommandé (c'est aussi le navigateur du vrai test)."
fi
echo "Si une ancienne fenêtre du site est encore ouverte, ferme-la : la nouvelle version s'ouvre maintenant."
echo "Tu peux supprimer le dossier téléchargé."
if [ "$BOUTON_PRET" = 1 ]; then
  echo "Pour les prochaines versions, clique sur « Mettre à jour maintenant » quand l'application l'annonce : rien à désinstaller."
else
  echo "(Le bouton « Mettre à jour maintenant » ne pourra pas servir sur ce Mac.)"
  echo "Pour les prochaines versions, utilise « Mettre à jour sur Mac » : rien à désinstaller."
fi
open "$APP"
attendre
