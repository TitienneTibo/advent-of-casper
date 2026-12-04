@echo off
rem Advent of CASPer : installe le site et cree un raccourci sur le Bureau.
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0fichiers\installer-windows.ps1"
if "%errorlevel%"=="0" goto :eof
echo.
echo L'installation automatique n'a pas pu se faire sur cet ordinateur.
echo Solution de rechange : ouvre le dossier "fichiers" et double-clique sur advent-of-casper.html.
echo Pour garder un raccourci : clic droit sur ce fichier, puis "Envoyer vers", puis "Bureau".
echo.
pause
