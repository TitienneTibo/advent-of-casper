@echo off
rem Advent of CASPer : met a jour l'application installee. Tes reponses restent dans ton navigateur.
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0fichiers\installer-windows.ps1" -MiseAJour
if "%errorlevel%"=="0" goto :eof
echo.
echo La mise a jour automatique n'a pas pu se faire sur cet ordinateur.
echo Tes reponses ne sont pas touchees : elles restent dans ton navigateur.
echo Solution de rechange : ouvre le dossier "fichiers" et double-clique sur advent-of-casper.html.
echo.
pause
