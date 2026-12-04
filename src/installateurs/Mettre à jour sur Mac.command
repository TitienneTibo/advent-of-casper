#!/bin/bash
# Advent of CASPer : lance fichiers/installer-mac.sh en mode « mettre-a-jour ».
# Tes réponses ne sont jamais touchées : elles sont gardées par ton navigateur.
ICI="$(cd "$(dirname "$0")" && pwd)"
if [ -f "$ICI/fichiers/installer-mac.sh" ]; then
  /bin/bash "$ICI/fichiers/installer-mac.sh" mettre-a-jour
else
  echo "Le dossier « fichiers » est introuvable à côté de ce fichier. Décompresse tout le zip, puis relance « Mettre à jour sur Mac »."
  echo; read -r -n 1 -s -p "Appuie sur une touche pour fermer cette fenêtre."; echo
fi
