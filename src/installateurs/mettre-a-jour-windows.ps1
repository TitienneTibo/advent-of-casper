# Outil de mise à jour Windows d'Advent of CASPer.
# Le bouton « Mettre à jour maintenant » de l'application ouvre le lien advent-of-casper://mettre-a-jour.
# Windows lance alors ce script (copié dans %LOCALAPPDATA%\AdventOfCasper\mettre-a-jour.ps1). Il télécharge
# la dernière version publiée sur GitHub, vérifie son empreinte SHA-256, puis lance son installateur en mode
# mise à jour, dans cette même fenêtre. Le contenu du lien est ignoré : il ne choisit ni la version,
# ni l'adresse de téléchargement.
# Avec -Preparer (appelé par installer-windows.ps1) : copie ce script dans le dossier d'installation et associe
# le lien advent-of-casper:// à ce script, pour cet utilisateur seulement (aucun droit d'administrateur).
# Compatibilité : les versions futures doivent garder le zip advent-of-casper-vX.Y.zip, son dossier
# advent-of-casper-vX.Y\fichiers et le paramètre -MiseAJour de installer-windows.ps1.
# Note : les textes avec une apostrophe typographique sont entre guillemets doubles (voir installer-windows.ps1).
param([switch]$Preparer)

$ErrorActionPreference = 'Stop'
$depot = '{{DEPOT_GITHUB}}'
$dossier = Join-Path $env:LOCALAPPDATA 'AdventOfCasper'
$outil = Join-Path $dossier 'mettre-a-jour.ps1'
$fichierVersion = Join-Path $dossier 'version.txt'
$powershell = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'

if ($Preparer) {
  # Les erreurs remontent à installer-windows.ps1, qui les signale sans arrêter l'installation.
  New-Item -ItemType Directory -Force -Path $dossier | Out-Null
  Copy-Item -LiteralPath $PSCommandPath -Destination $outil -Force
  Unblock-File -LiteralPath $outil
  $cle = [Microsoft.Win32.Registry]::CurrentUser.CreateSubKey('Software\Classes\advent-of-casper')
  try {
    $cle.SetValue('', 'URL:Advent of CASPer')
    $cle.SetValue('URL Protocol', '')
    $commande = $cle.CreateSubKey('shell\open\command')
    try {
      $commande.SetValue('', "`"$powershell`" -NoProfile -ExecutionPolicy Bypass -File `"$outil`"")
    } finally {
      $commande.Close()
    }
  } finally {
    $cle.Close()
  }
  return
}

$Host.UI.RawUI.WindowTitle = "Mise à jour d’Advent of CASPer"
# Sans barre de progression : elle ralentit beaucoup les téléchargements dans Windows PowerShell 5.1.
$ProgressPreference = 'SilentlyContinue'
$travail = Join-Path ([System.IO.Path]::GetTempPath()) ('AdventOfCasper-maj-' + [guid]::NewGuid().ToString('N'))

function Nettoyer {
  Remove-Item -LiteralPath $travail -Recurse -Force -ErrorAction SilentlyContinue
}

function Attendre {
  Write-Host ''
  Read-Host "Appuie sur Entrée pour fermer cette fenêtre" | Out-Null
}

function Lire-VersionInstallee {
  if (Test-Path -LiteralPath $fichierVersion) { return "$(Get-Content -LiteralPath $fichierVersion -Raw)".Trim() }
  return ''
}

try {
  Write-Host "Mise à jour d’Advent of CASPer" -ForegroundColor Cyan
  Write-Host 'Recherche de la dernière version sur GitHub…'
  [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
  $publication = Invoke-RestMethod -Uri "https://api.github.com/repos/$depot/releases/latest" -Headers @{ Accept = 'application/vnd.github+json' } -TimeoutSec 30
  $tag = [string]$publication.tag_name
  if (-not ($tag -match '^v(\d+(?:\.\d+){1,3})$')) { throw "GitHub n’a pas donné de numéro de version valide ($tag)." }
  $nouvelle = $Matches[1]

  $installee = Lire-VersionInstallee
  $aJour = $false
  try { $aJour = [version]$installee -ge [version]$nouvelle } catch { $aJour = $false }
  if ($aJour) {
    Write-Host ''
    Write-Host "Advent of CASPer est déjà à jour (version $installee) : rien n’a été changé." -ForegroundColor Green
    Attendre
    exit 0
  }

  $nomZip = "advent-of-casper-$tag.zip"
  $fichier = @($publication.assets) | Where-Object { $_.name -eq $nomZip } | Select-Object -First 1
  if (-not $fichier) { throw "le fichier $nomZip est introuvable dans la version $nouvelle sur GitHub." }
  $adresse = [string]$fichier.browser_download_url
  if (-not $adresse.StartsWith("https://github.com/$depot/releases/download/", [System.StringComparison]::OrdinalIgnoreCase)) {
    throw "adresse de téléchargement inattendue ($adresse)."
  }

  New-Item -ItemType Directory -Force -Path $travail | Out-Null
  $zip = Join-Path $travail $nomZip
  Write-Host "Téléchargement de la version $nouvelle…"
  Invoke-WebRequest -Uri $adresse -OutFile $zip -UseBasicParsing -TimeoutSec 300

  # Empreinte SHA-256 publiée par GitHub : le fichier reçu doit être exactement celui de la version.
  $empreinte = [string]$fichier.digest
  if ($empreinte -match '^sha256:([0-9a-fA-F]{64})$') {
    $attendue = $Matches[1]
    if ((Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash -ne $attendue) {
      throw 'le fichier téléchargé est incomplet ou abîmé. Réessaie dans quelques minutes.'
    }
  }

  $extrait = Join-Path $travail 'extrait'
  Expand-Archive -LiteralPath $zip -DestinationPath $extrait -Force
  $installeur = Join-Path $extrait "advent-of-casper-$tag\fichiers\installer-windows.ps1"
  if (-not (Test-Path -LiteralPath $installeur)) { throw "l’installateur de la version $nouvelle est introuvable dans le zip." }

  # L'installateur de la nouvelle version remplace le site, refait le raccourci et l'outil de mise à jour,
  # puis ouvre la nouvelle version. Il affiche ses messages dans cette fenêtre.
  Write-Host ''
  & $powershell -NoProfile -ExecutionPolicy Bypass -File $installeur -MiseAJour
  if ((Lire-VersionInstallee) -ne $nouvelle) { throw "l’installation de la version $nouvelle ne s’est pas terminée." }
  Nettoyer
  exit 0
} catch {
  Write-Host ''
  Write-Host "La mise à jour n’a pas pu se faire : $($_.Exception.Message)" -ForegroundColor Red
  Write-Host 'Tes réponses ne sont pas touchées : elles restent dans ton navigateur.'
  Write-Host "Pour mettre à jour à la main : télécharge le zip de la dernière version sur https://github.com/$depot/releases/latest,"
  Write-Host 'décompresse-le, puis double-clique sur « Mettre à jour sur Windows ».'
  Nettoyer
  Attendre
  exit 1
}
