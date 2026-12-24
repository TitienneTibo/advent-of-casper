#!/usr/bin/env python3
"""Construit Advent of CASPer : un fichier HTML autonome, les installateurs, l'archive zip et les notes de version.

Usage : python3 construire.py [--tag vX.Y]
Résultat : dist/advent-of-casper-vX.Y/, dist/advent-of-casper-vX.Y.zip et dist/notes-vX.Y.md
Avec --tag (publication automatique sur GitHub), le tag doit correspondre à la version de src/versions.json.
L'icône vient de src/icone.svg; src/icone-1024.png en est le rendu (node outils/rendre-icone.cjs).
"""
import argparse
import base64
import hashlib
import json
import re
import shutil
import subprocess
import tempfile
import urllib.parse
import zipfile
from datetime import datetime
from pathlib import Path

from PIL import Image, ImageDraw

RACINE = Path(__file__).resolve().parent
SRC = RACINE / 'src'
DIST = RACINE / 'dist'
AVERTISSEMENT = 'Outil de pratique non affilié à Altus ni à Acuity Insights. Les notes sont des estimations.'
COMPETENCES = {'collaboration', 'communication', 'empathie', 'équité', 'éthique', 'motivation',
               'résolution de problèmes', 'professionnalisme', 'résilience', 'conscience de soi'}
# Polices intégrées au fichier (licence OFL, voir src/polices/LICENCES.txt) : nom, fichier, graisses de la police variable.
POLICES = [('Gabarito', 'gabarito.woff2', '400 900'), ('Figtree', 'figtree.woff2', '300 900')]


def lire(nom):
    return (SRC / nom).read_text(encoding='utf-8')


def json_js(valeur):
    # JSON sûr à l'intérieur d'une balise <script>.
    return (json.dumps(valeur, ensure_ascii=False, separators=(',', ':'))
            .replace('<', '\\u003c').replace('\u2028', '\\u2028').replace('\u2029', '\\u2029'))


def empreinte(texte):
    return base64.b64encode(hashlib.sha256(texte.encode('utf-8')).digest()).decode('ascii')


def icone():
    rendu = SRC / 'icone-1024.png'
    if rendu.exists():
        return Image.open(rendu).convert('RGBA')
    return icone_de_secours()


def icone_de_secours():
    # Ancienne icône dessinée avec Pillow, utilisée seulement si le rendu de src/icone.svg manque.
    taille = 1024
    im = Image.new('RGBA', (taille, taille), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    bleu, clair, blanc = (31, 95, 174, 255), (205, 226, 251, 255), (255, 255, 255, 255)
    d.rounded_rectangle([40, 40, 984, 984], radius=210, fill=bleu)
    d.rounded_rectangle([222, 270, 802, 812], radius=72, fill=blanc)
    d.rounded_rectangle([222, 270, 802, 430], radius=72, fill=clair)
    d.rectangle([222, 380, 802, 430], fill=clair)
    for x in (372, 652):
        d.rounded_rectangle([x - 30, 196, x + 30, 336], radius=30, fill=blanc)
    d.line([(368, 602), (468, 702), (668, 502)], fill=bleu, width=78, joint='curve')
    for (x, y) in ((368, 602), (668, 502)):
        d.ellipse([x - 39, y - 39, x + 39, y + 39], fill=bleu)
    return im


def svg_icone():
    # src/icone.svg sans déclaration XML ni espaces entre les balises.
    svg = lire('icone.svg')
    svg = re.sub(r'<\?xml[^>]*\?>', '', svg)
    return re.sub(r'>\s+<', '><', svg).strip()


def favicon():
    return 'data:image/svg+xml,' + urllib.parse.quote(svg_icone(), safe="=:/'(),.-")


def logo():
    svg = svg_icone()
    assert svg.startswith('<svg ') and svg.count('id="degrade-icone"') == 1
    return svg.replace('<svg ', '<svg width="46" height="46" focusable="false" ', 1)


def polices():
    # La licence OFL demande que chaque copie des polices porte leur mention de droit d'auteur et la licence :
    # le fichier installé les contient en commentaire, en tête des styles.
    licences = lire('polices/LICENCES.txt').strip()
    assert '*/' not in licences and '</style' not in licences.lower()
    regles = [f'/*\n{licences}\n*/']
    for nom, fichier, graisses in POLICES:
        donnees = base64.b64encode((SRC / 'polices' / fichier).read_bytes()).decode('ascii')
        regles.append(f"@font-face {{ font-family: '{nom}'; font-style: normal; font-weight: {graisses}; font-display: block; "
                      f"src: url(data:font/woff2;base64,{donnees}) format('woff2'); }}")
    return '\n'.join(regles)


def icones():
    # Tracés des icônes, lus dans src/commun.js (TRACES_ICONES) : une seule source pour la page et le script.
    bloc = re.search(r'const TRACES_ICONES = \{\n(.*?)\n\};', lire('commun.js'), re.S).group(1)
    resultat = {}
    for nom, traces in re.findall(r"^  (\w+): \[(.*)\],$", bloc, re.M):
        chemins = ''.join(f'<path d="{d}"/>' for d in re.findall(r"'([^']+)'", traces))
        resultat[nom] = ('<svg class="icone" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" '
                         f'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">{chemins}</svg>')
    return resultat


def decor(nom):
    return re.sub(r'>\s+<', '><', lire(f'decors/{nom}.svg')).strip()


def apostrophes(valeur):
    # Typographie des textes affichés : apostrophe courbe (les fichiers JSON peuvent utiliser l'apostrophe droite)
    # et espace insécable entre un nombre et son unité.
    if isinstance(valeur, str):
        return re.sub(r'(\d) (h|min|s|ans|%|\$)(?!\w)', '\\1\u00a0\\2', valeur.replace("'", '’'))
    if isinstance(valeur, list):
        return [apostrophes(v) for v in valeur]
    if isinstance(valeur, dict):
        return {cle: apostrophes(v) for cle, v in valeur.items()}
    return valeur


def situations_competences():
    # Situations de la vue Compétences : chaque indice doit être un extrait exact et unique du texte, sans chevauchement.
    liste = json.loads(lire('situations-competences.json'))
    assert len({s['id'] for s in liste}) == len(liste), 'situations-competences.json : identifiant en double.'
    for s in liste:
        noms = [c['competence'] for c in s['presentes'] + s['defendables']]
        assert set(noms) <= COMPETENCES and len(set(noms)) == len(noms), f"{s['id']} : compétence inconnue ou répétée."
        assert 2 <= len(s['presentes']) <= 3 and all(c['pourquoi'].strip() for c in s['presentes'] + s['defendables']), f"{s['id']} : correction incomplète."
        positions = []
        for c in s['presentes']:
            assert s['texte'].count(c['indice']) == 1, f"{s['id']} : indice absent ou répété dans le texte ({c['indice']})."
            debut = s['texte'].index(c['indice'])
            positions.append((debut, debut + len(c['indice'])))
        positions.sort()
        assert all(a[1] <= b[0] for a, b in zip(positions, positions[1:])), f"{s['id']} : indices qui se chevauchent."
    return liste


def questions_personnelles():
    liste = json.loads(lire('questions-personnelles.json'))
    assert len({q['id'] for q in liste}) == len(liste) and all(re.fullmatch(r'qp-\d+', q['id']) for q in liste), 'questions-personnelles.json : identifiants qp-NN uniques attendus.'
    for q in liste:
        assert set(q['competences']) <= COMPETENCES and len(q['questions']) == 2 and q['type'] in ('écrit', 'vidéo'), f"{q['id']} : question invalide."
    return liste


def dates_casper():
    # Séances officielles du test, avec leur source et la date de la vérification.
    donnees = json.loads(lire('dates-casper.json'))
    dates = [s['date'] for s in donnees['seances']]
    assert dates == sorted(set(dates)) and donnees['sources'], 'dates-casper.json : dates uniques en ordre et sources attendues.'
    for s in donnees['seances']:
        datetime.strptime(f"{s['date']} {s['heure']}", '%Y-%m-%d %H:%M')
    datetime.strptime(donnees['verifie'], '%Y-%m-%d')
    return {cle: donnees[cle] for cle in ('cycle', 'verifie', 'page_officielle', 'seances')}


def depot_github():
    # Dépôt où sont publiées les versions : l'application y vérifie s'il existe une version plus récente.
    depot = str(json.loads(lire('publication.json')).get('depot_github', '')).strip()
    if not re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9-]{0,38}/[A-Za-z0-9._-]{1,100}', depot):
        raise SystemExit(f'src/publication.json : dépôt GitHub invalide ({depot!r}). Format attendu : propriétaire/nom.')
    return depot


def guillemets(texte):
    # Typographie : espace insécable entre les guillemets français et le texte, et avant le deux-points,
    # pour qu'un signe ne reste pas seul au bout ou au début d'une ligne. (Dans le code JavaScript, où l'on trouve
    # aussi « a ? b : c », l'espace insécable est une espace comme une autre.)
    return texte.replace('« ', '«\u00a0').replace(' »', '\u00a0»').replace(' : ', '\u00a0: ')


def notes_de_version(v):
    # Texte de la page de la version sur GitHub (release).
    lignes = [f"## Nouveautés de la version {v['version']}", '']
    lignes += [f'- {c}' for c in v['changements']]
    lignes += ['', '## Installer ou mettre à jour', '']
    # Le bouton « Mettre à jour maintenant » existe depuis la 1.6 : il installe les versions suivantes.
    avec_bouton = tuple(int(n) for n in v['version'].split('.')) > (1, 6)
    if avec_bouton:
        lignes += ['**Version 1.6 ou plus récente déjà installée?** Clique sur « Mettre à jour maintenant » dans le bandeau du site.', '']
    lignes += [
        f"{'Sinon, t' if avec_bouton else 'T'}élécharge **advent-of-casper-v{v['version']}.zip** dans la liste « Assets » ci-dessous (pas « Source code »), puis décompresse-le.", '',
        '- **Version plus ancienne déjà installée?** Double-clique sur « Mettre à jour sur Windows » ou « Mettre à jour sur Mac ». '
        'Tes réponses, ta série de jours, tes brouillons et tes réglages sont gardés.',
        '- **Première fois?** Double-clique sur « Installer sur Windows » ou « Installer sur Mac ». Le guide complet est dans LISEZ-MOI.txt.',
        '', '---', '', AVERTISSEMENT, '',
    ]
    return guillemets('\n'.join(lignes))


def verifier_powershell(texte):
    # PowerShell traite ‘ ’ comme des apostrophes et “ ” comme des guillemets : interdits dans les chaînes entre guillemets simples.
    for ligne in texte.splitlines():
        code = ligne.split('#', 1)[0] if not ligne.lstrip().startswith('#') else ''
        for chaine in re.findall(r"'[^'\n]*'", code):
            if any(c in chaine for c in '‘’'):
                raise SystemExit(f'Apostrophe typographique dans une chaîne PowerShell : {ligne.strip()}')
        if any(c in code for c in '“”'):
            raise SystemExit(f'Guillemets typographiques interdits dans le code PowerShell : {ligne.strip()}')


def main():
    arguments = argparse.ArgumentParser(description='Construit Advent of CASPer.')
    arguments.add_argument('--tag', help='tag Git de la publication (vX.Y), vérifié contre src/versions.json')
    options = arguments.parse_args()

    scenarios = json.loads(lire('scenarios.json'))
    versions = json.loads(lire('versions.json'))
    version = versions[0]['version']
    assert len(scenarios) >= 31, 'Il faut au moins 31 scénarios officiels (aucune répétition dans un mois).'
    assert all(re.fullmatch(r'\d+\.\d+(\.\d+)?', v['version']) for v in versions), 'src/versions.json : numéros X.Y attendus.'
    numeros = [tuple(int(n) for n in v['version'].split('.')) for v in versions]
    assert numeros == sorted(set(numeros), reverse=True), 'src/versions.json : versions de la plus récente à la plus ancienne, sans doublon.'
    if options.tag is not None and options.tag != f'v{version}':
        raise SystemExit(f'Le tag {options.tag} ne correspond pas à la version {version} de src/versions.json (tag attendu : v{version}).')
    depot = depot_github()
    page_versions = f'https://github.com/{depot}/releases'

    donnees = {
        'DONNEES_SCENARIOS': apostrophes(scenarios),
        'DONNEES_PERSONNELLES': apostrophes(questions_personnelles()),
        'SITUATIONS_COMPETENCES': apostrophes(situations_competences()),
        'DATES_CASPER': dates_casper(),
        'JOURNAL_VERSIONS': versions,
        'DEPOT_GITHUB': depot,
    }
    modules = '\n\n'.join(lire(n).rstrip() for n in ['jour.js', 'pratique.js', 'competences.js', 'decompte.js', 'reglages.js', 'maj.js', 'app.js'])
    script = '\n\n'.join([
        '\n'.join(f'const {nom} = {json_js(valeur)};' for nom, valeur in donnees.items()),
        lire('commun.js').rstrip(),
        # Les modules démarrent quand le stockage local est prêt (src/apparence.js). La page est cachée jusque-là, puis montrée
        # même si une erreur survient.
        f"stockagePret.then(() => {{\n{modules}\n}}).finally(() => document.documentElement.removeAttribute('data-attente'));",
    ])
    apparence = lire('apparence.js').rstrip()
    assert '</script' not in (script + apparence).lower()

    style = '\n\n'.join([polices(), *(lire(n).rstrip() for n in ['commun.css', 'decors.css', 'app.css', 'jour.css', 'pratique.css', 'competences.css'])])
    traces = icones()
    html = re.sub(r'\{\{ICONE:(\w+)\}\}', lambda m: traces[m.group(1)], lire('gabarit.html'))
    html = re.sub(r'\{\{DECOR:(\w+)\}\}', lambda m: decor(m.group(1)), html)
    html = (html
            .replace('/*APPARENCE*/', apparence)
            .replace('/*STYLE*/', style)
            .replace('/*SCRIPT*/', script)
            .replace('{{VERSION}}', version)
            .replace('{{PAGE_VERSIONS}}', page_versions)
            .replace('{{FAVICON}}', favicon())
            .replace('{{LOGO}}', logo()))
    # Tout sauf les styles : en CSS, l'espace insécable ne sépare pas les mots.
    html = ''.join(m if m.startswith('<style>') else guillemets(m) for m in re.split(r'(<style>[\s\S]*?</style>)', html))
    scripts = re.findall(r'<script>([\s\S]*?)</script>', html)
    styles = re.findall(r'<style>([\s\S]*?)</style>', html)
    assert len(scripts) == 2 and len(styles) == 1
    for source in scripts:
        with tempfile.NamedTemporaryFile('w', suffix='.js', encoding='utf-8') as f:
            f.write(source)
            f.flush()
            subprocess.run(['node', '--check', f.name], check=True)
    csp = "; ".join([
        "default-src 'none'",
        'script-src ' + ' '.join(f"'sha256-{empreinte(s)}'" for s in scripts),
        f"style-src 'sha256-{empreinte(styles[0])}'",
        "font-src data:",
        "img-src data:",
        "media-src blob:",
        "connect-src https://api.github.com",
        "base-uri 'none'",
        "form-action 'none'",
    ])
    html = html.replace('{{CSP}}', csp)
    assert '{{' not in html and '/*STYLE*/' not in html and '/*SCRIPT*/' not in html
    assert html.count('degrade-icone"') == 1, 'Identifiant du dégradé de l’icône en double.'
    assert AVERTISSEMENT in html, 'Le pied de page doit garder la mention de non-affiliation.'

    nom = f'advent-of-casper-v{version}'
    dossier = DIST / nom
    if DIST.exists():
        shutil.rmtree(DIST)
    (dossier / 'fichiers').mkdir(parents=True)
    (dossier / 'fichiers' / 'advent-of-casper.html').write_text(html, encoding='utf-8')

    im = icone()
    im.save(dossier / 'fichiers' / 'icone.ico', sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
    im.save(dossier / 'fichiers' / 'icone.icns')
    im.resize((256, 256), Image.LANCZOS).save(dossier / 'fichiers' / 'icone.png')
    shutil.copyfile(SRC / 'polices' / 'LICENCES.txt', dossier / 'fichiers' / 'licences-polices.txt')

    # Installateurs et outils de mise à jour (bouton « Mettre à jour maintenant »).
    inst = SRC / 'installateurs'
    remplir = lambda texte: texte.replace('{{VERSION}}', version).replace('{{DEPOT_GITHUB}}', depot)
    for nom_bat in ['Installer sur Windows.bat', 'Mettre à jour sur Windows.bat']:
        bat = (inst / nom_bat).read_text(encoding='utf-8')
        assert bat.isascii(), f'{nom_bat} doit rester en ASCII.'
        (dossier / nom_bat).write_bytes(bat.replace('\r\n', '\n').replace('\n', '\r\n').encode('ascii'))
    # Windows PowerShell 5.1 lit en UTF-8 seulement les scripts qui commencent par un BOM.
    for nom_ps1 in ['installer-windows.ps1', 'mettre-a-jour-windows.ps1']:
        ps1 = remplir((inst / nom_ps1).read_text(encoding='utf-8'))
        verifier_powershell(ps1)
        (dossier / 'fichiers' / nom_ps1).write_bytes(b'\xef\xbb\xbf' + ps1.replace('\r\n', '\n').replace('\n', '\r\n').encode('utf-8'))
    for source, cible in [('installer-mac.sh', Path('fichiers') / 'installer-mac.sh'),
                          ('mettre-a-jour-mac.sh', Path('fichiers') / 'mettre-a-jour-mac.sh'),
                          ('Installer sur Mac.command', Path('Installer sur Mac.command')),
                          ('Mettre à jour sur Mac.command', Path('Mettre à jour sur Mac.command'))]:
        texte = remplir((inst / source).read_text(encoding='utf-8'))
        assert '\r' not in texte
        chemin = dossier / cible
        chemin.write_text(texte, encoding='utf-8')
        chemin.chmod(0o755)
        subprocess.run(['bash', '-n', str(chemin)], check=True)

    lisez = lire('LISEZ-MOI.txt').replace('{{VERSION}}', version).replace('{{PAGE_VERSIONS}}', page_versions)
    (dossier / 'LISEZ-MOI.txt').write_bytes(lisez.replace('\r\n', '\n').replace('\n', '\r\n').encode('utf-8'))
    lignes = ['NOUVEAUTÉS — ADVENT OF CASPER', '']
    for v in versions:
        lignes.append(f"Version {v['version']} ({v['date']})")
        lignes.extend(f'  - {c}' for c in v['changements'])
        lignes.append('')
    (dossier / 'NOUVEAUTES.txt').write_bytes('\n'.join(lignes).replace('\n', '\r\n').encode('utf-8'))

    for chemin in dossier.rglob('*'):
        if chemin.is_file() and chemin.suffix in ('.txt', '.bat', '.ps1', '.sh', '.command', '.html'):
            assert '{{' not in chemin.read_text(encoding='utf-8-sig'), f'Gabarit non rempli : {chemin.name}'

    archive = DIST / f'{nom}.zip'
    with zipfile.ZipFile(archive, 'w', zipfile.ZIP_DEFLATED) as z:
        for chemin in sorted(dossier.rglob('*')):
            if chemin.is_dir():
                continue
            info = zipfile.ZipInfo.from_file(chemin, str(Path(nom) / chemin.relative_to(dossier)))
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = (0o755 if chemin.suffix in ('.command', '.sh') else 0o644) << 16
            z.writestr(info, chemin.read_bytes())
    notes = DIST / f'notes-v{version}.md'
    notes.write_text(notes_de_version(versions[0]), encoding='utf-8')
    print(f'Version {version} : {dossier / "fichiers" / "advent-of-casper.html"} ({len(html.encode()) // 1024} Ko)')
    print(f'Archive : {archive} ({archive.stat().st_size // 1024} Ko)')
    print(f'Notes de version : {notes}')
    print(f"Contenu : {len(scenarios)} scénarios, {len(donnees['DONNEES_PERSONNELLES'])} questions personnelles, "
          f"{len(donnees['SITUATIONS_COMPETENCES'])} situations de compétences, {len(donnees['DATES_CASPER']['seances'])} séances du Casper")


if __name__ == '__main__':
    main()
