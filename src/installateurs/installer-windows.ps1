# Installateur et outil de mise à jour Windows d'Advent of CASPer
# Copie le site dans %LOCALAPPDATA%\AdventOfCasper et crée (ou met à jour) le raccourci « Advent of CASPer »
# sur le Bureau et dans le menu Démarrer. Aucun droit d'administrateur n'est nécessaire.
# Tes réponses ne sont jamais touchées : elles sont gardées par le navigateur, pas dans ce dossier.
# La mise à jour garde le navigateur du raccourci existant, puisque c'est lui qui contient les réponses.
# Note : les textes avec une apostrophe typographique sont entre guillemets doubles,
# car PowerShell traite cette apostrophe comme un délimiteur de chaîne entre guillemets simples.
param([switch]$MiseAJour)

$ErrorActionPreference = 'Stop'
$version = '{{VERSION}}'

function Terminer {
  Write-Host ''
  Read-Host "Appuie sur Entrée pour fermer cette fenêtre" | Out-Null
  exit 0
}

try {
  $Host.UI.RawUI.WindowTitle = if ($MiseAJour) { "Mise à jour d’Advent of CASPer" } else { "Installation d’Advent of CASPer" }

  $source = Join-Path $PSScriptRoot 'advent-of-casper.html'
  $iconeSource = Join-Path $PSScriptRoot 'icone.ico'
  if (-not (Test-Path -LiteralPath $source)) {
    throw "le fichier advent-of-casper.html est introuvable. Extrais d’abord tout le contenu du zip (clic droit, puis « Extraire tout »), puis relance le fichier."
  }

  $dossier = Join-Path $env:LOCALAPPDATA 'AdventOfCasper'
  $page = Join-Path $dossier 'advent-of-casper.html'
  $icone = Join-Path $dossier 'icone.ico'
  $fichierVersion = Join-Path $dossier 'version.txt'

  # Version déjà installée : version.txt depuis la 1.4, sinon lue dans la page installée.
  $dejaInstalle = Test-Path -LiteralPath $page
  $ancienneVersion = $null
  if ($dejaInstalle) {
    if (Test-Path -LiteralPath $fichierVersion) {
      $ancienneVersion = "$(Get-Content -LiteralPath $fichierVersion -Raw)".Trim()
    } else {
      $trouve = Select-String -LiteralPath $page -Pattern '"version":"([0-9.]+)"' | Select-Object -First 1
      if ($trouve) { $ancienneVersion = $trouve.Matches[0].Groups[1].Value }
    }
  }

  # Un fichier plus ancien (par exemple un vieux dossier resté dans Téléchargements) ne remplace pas une version plus récente.
  $plusRecente = $false
  if ($ancienneVersion) {
    try { $plusRecente = [version]$ancienneVersion -gt [version]$version } catch { $plusRecente = $false }
  }
  if ($plusRecente) {
    Write-Host "La version installée ($ancienneVersion) est plus récente que celle de ce dossier ($version) : rien n’a été changé." -ForegroundColor Yellow
    Write-Host "Utilise le fichier « Mettre à jour sur Windows » du dossier de la version la plus récente."
    Terminer
  }

  if ($MiseAJour -and -not $dejaInstalle) {
    Write-Host "Aucune installation d’Advent of CASPer n’a été trouvée sur cet ordinateur : installation complète de la version $version…"
  } elseif ($MiseAJour -and $ancienneVersion -eq $version) {
    Write-Host "La version $version est déjà installée : ses fichiers sont remplacés par une copie neuve…"
  } elseif ($MiseAJour) {
    $depart = if ($ancienneVersion) { "la version $ancienneVersion" } else { 'la version installée' }
    Write-Host "Mise à jour d’Advent of CASPer : de $depart à la version $version…"
  } else {
    Write-Host "Installation d’Advent of CASPer (version $version)…"
  }

  $shell = New-Object -ComObject WScript.Shell
  $emplacements = @([Environment]::GetFolderPath('DesktopDirectory'), [Environment]::GetFolderPath('Programs')) |
    Where-Object { $_ -and (Test-Path -LiteralPath $_) }
  $raccourcisExistants = @($emplacements | ForEach-Object { Join-Path $_ 'Advent of CASPer.lnk' } | Where-Object { Test-Path -LiteralPath $_ })

  # Garde le navigateur du raccourci existant : c'est lui qui contient tes réponses et ta série.
  $navigateur = $null
  $navigateurParDefaut = $false
  foreach ($lien in $raccourcisExistants) {
    if ($navigateur -or $navigateurParDefaut) { break }
    $cible = $shell.CreateShortcut($lien).TargetPath
    if (-not $cible) { continue }
    if (($cible -like '*\chrome.exe' -or $cible -like '*\msedge.exe') -and (Test-Path -LiteralPath $cible)) {
      $navigateur = $cible
    } elseif ($cible -like '*.html') {
      $navigateurParDefaut = $true
    }
  }
  # Première installation : Chrome en priorité (navigateur du vrai test), puis Edge, présent sur Windows 10 et 11.
  if (-not $navigateur -and -not $navigateurParDefaut) {
    $racines = @($env:ProgramFiles, ${env:ProgramFiles(x86)}, $env:LOCALAPPDATA) | Where-Object { $_ }
    foreach ($relatif in @('Google\Chrome\Application\chrome.exe', 'Microsoft\Edge\Application\msedge.exe')) {
      foreach ($racine in $racines) {
        $chemin = Join-Path $racine $relatif
        if (-not $navigateur -and (Test-Path -LiteralPath $chemin)) { $navigateur = $chemin }
      }
    }
  }

  New-Item -ItemType Directory -Force -Path $dossier | Out-Null
  Copy-Item -LiteralPath $source -Destination $page -Force
  if (Test-Path -LiteralPath $iconeSource) { Copy-Item -LiteralPath $iconeSource -Destination $icone -Force }
  Set-Content -LiteralPath $fichierVersion -Value $version -Encoding ASCII
  # Bouton « Mettre à jour maintenant » de l'application : outil de mise à jour et lien advent-of-casper://.
  # Dans son propre script : s'il échoue, l'installation continue (le zip reste possible pour mettre à jour).
  $boutonPret = $true
  try {
    & (Join-Path $PSScriptRoot 'mettre-a-jour-windows.ps1') -Preparer
  } catch {
    $boutonPret = $false
    Write-Host "Le bouton « Mettre à jour maintenant » ne pourra pas servir sur cet ordinateur ($($_.Exception.Message))." -ForegroundColor Yellow
  }
  # Retire la marque « fichier téléchargé » pour éviter un avertissement à chaque ouverture.
  Get-ChildItem -LiteralPath $dossier -File | Unblock-File

  $adresse = ([System.Uri]$page).AbsoluteUri

  # Mise à jour : seuls les raccourcis existants sont refaits (un raccourci que tu as supprimé ne revient pas).
  $cibles = if ($MiseAJour -and $raccourcisExistants.Count -gt 0) { $raccourcisExistants } else { @($emplacements | ForEach-Object { Join-Path $_ 'Advent of CASPer.lnk' }) }
  foreach ($chemin in $cibles) {
    $raccourci = $shell.CreateShortcut($chemin)
    if ($navigateur) {
      $raccourci.TargetPath = $navigateur
      $raccourci.Arguments = "--app=`"$adresse`""
    } else {
      $raccourci.TargetPath = $page
      $raccourci.Arguments = ''
    }
    $raccourci.WorkingDirectory = $dossier
    if (Test-Path -LiteralPath $icone) { $raccourci.IconLocation = "$icone,0" }
    $raccourci.Description = "Advent of CASPer : entraînement au jugement situationnel"
    $raccourci.Save()
  }

  Write-Host ''
  if ($MiseAJour -and $dejaInstalle) {
    Write-Host "Mise à jour terminée : Advent of CASPer est maintenant à la version $version." -ForegroundColor Green
    Write-Host "Tes réponses, ta série de jours, tes brouillons et tes réglages sont conservés : ils sont gardés par ton navigateur, pas dans le dossier de l’application."
  } else {
    Write-Host "Installation terminée (version $version)." -ForegroundColor Green
    Write-Host "Le raccourci « Advent of CASPer » est sur ton Bureau et dans le menu Démarrer."
  }
  if ($navigateur) {
    $nom = if ($navigateur -like '*chrome.exe') { 'Google Chrome' } else { 'Microsoft Edge' }
    Write-Host "Le raccourci ouvre le site dans une fenêtre de $nom."
  } elseif ($navigateurParDefaut) {
    Write-Host "Le raccourci ouvre le site dans ton navigateur par défaut, comme avant."
  } else {
    Write-Host "Chrome et Edge sont introuvables : le raccourci ouvre le site dans ton navigateur par défaut."
  }
  Write-Host "Si une ancienne fenêtre du site est encore ouverte, ferme-la : la nouvelle version s’ouvre maintenant."
  Write-Host "Le site est installé dans $dossier. Tu peux supprimer le dossier téléchargé."
  if ($boutonPret) {
    Write-Host "Pour les prochaines versions, clique sur « Mettre à jour maintenant » quand l’application l’annonce : rien à désinstaller."
  } else {
    Write-Host "Pour les prochaines versions, utilise « Mettre à jour sur Windows » : rien à désinstaller."
  }

  if ($navigateur) { Start-Process -FilePath $navigateur -ArgumentList "--app=`"$adresse`"" }
  else { Start-Process -FilePath $page }
  Terminer
} catch {
  Write-Host ''
  Write-Host "L’opération a échoué : $($_.Exception.Message)" -ForegroundColor Red
  Write-Host "Tes réponses ne sont pas touchées : elles restent dans ton navigateur."
  Write-Host "Solution de rechange : ouvre le dossier « fichiers » et double-clique sur advent-of-casper.html."
  Write-Host "Pour garder un raccourci : clic droit sur ce fichier, puis « Envoyer vers », puis « Bureau »."
  Terminer
}
