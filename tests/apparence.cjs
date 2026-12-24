// Apparence : thème clair ou sombre, taille selon l'écran et le réglage, aucun débordement de 320 à 3840 pixels,
// contraste du texte posé sur les paysages (mesuré dans l'image), disposition côte à côte, mode sérieux.
// Usage : node tests/apparence.cjs [fichier HTML]
const fs = require('fs');
const path = require('path');
const { FICHIER, PAGE, CAPTURES, Z, executer, lancerNavigateur, nouveauContexte, lireStockage, textesSuspects } = require('./outils.cjs');

const VUES = ['jour', 'pratique', 'competences', 'reglages', 'nouveautes'];
const ouvrirVue = async (p, vue) => {
  await p.goto(`${PAGE}#${vue}`);
  await p.waitForSelector(`#vue-${vue}:not([hidden]) h1`);
};
const racine = (p) => p.evaluate(() => {
  const html = document.documentElement;
  return { theme: html.dataset.theme, taille: html.dataset.taille, px: parseFloat(getComputedStyle(html).fontSize), fond: getComputedStyle(document.body).backgroundColor, natif: getComputedStyle(html).colorScheme };
});
const lumiere = (rgb) => rgb.match(/\d+/g).slice(0, 3).reduce((s, n) => s + Number(n), 0) / 3;
// Éléments visibles qui dépassent la fenêtre à droite, hors des zones faites pour défiler ou être coupées.
const debordements = (p) => p.evaluate(() => {
  const large = document.documentElement.clientWidth;
  if (document.scrollingElement.scrollWidth <= large) return [];
  return [...document.querySelectorAll('body *')]
    .filter((e) => e.getBoundingClientRect().right > large + 1 && e.checkVisibility() && !e.closest('.decor, .visuellement-cache, .tableau-defilant'))
    .slice(0, 4).map((e) => `${e.tagName.toLowerCase()}${e.id ? `#${e.id}` : ''}.${String(e.className?.baseVal ?? e.className).split(' ').join('.')}`)
    .concat(`largeur ${document.scrollingElement.scrollWidth}`);
});
// Boutons et étiquettes dont le texte est coupé ou sort de leur boîte.
const textesCoupes = (p) => p.evaluate(() => [...document.querySelectorAll('button, .bouton, .option-format span, .puce, .badge, .nav-principale a, .barre-outils > *, .jour, th, .faits li')]
  .filter((e) => e.checkVisibility() && !e.closest('.visuellement-cache') && (e.scrollWidth > e.clientWidth + 2) && getComputedStyle(e).display !== 'inline')
  .slice(0, 4).map((e) => `${e.tagName.toLowerCase()}.${String(e.className).split(' ').join('.')} « ${e.textContent.trim().slice(0, 30)} » ${e.scrollWidth}>${e.clientWidth}`));

executer('Apparence', async (bilan) => {
  const { verifier } = bilan;
  const html = fs.readFileSync(FICHIER, 'utf8');
  verifier(html.indexOf('appliquerApparence();') < html.indexOf('<style>') && html.indexOf('appliquerApparence();') > html.indexOf('<head>'), 'le thème est posé dans l’en-tête, avant les styles : pas d’éclair blanc au chargement');
  verifier(!/<link[^>]+stylesheet|@import|src="https?:|url\((?!["']?data:|#|%23)/.test(html), 'polices, images et styles intégrés : rien à télécharger');

  const navigateur = await lancerNavigateur();
  const etapes = [];
  const etape = (f) => etapes.push(f());

  /* ---------- Thème ---------- */
  etape(async () => {
    const c = await nouveauContexte(navigateur, { colorScheme: 'light' });
    const p = bilan.surveiller(await c.newPage(), 'thème');
    p.setDefaultTimeout(8000);
    await ouvrirVue(p, 'jour');
    const clair = await racine(p);
    verifier(clair.theme === 'clair' && lumiere(clair.fond) > 200 && clair.natif === 'light', 'automatique, ordinateur en mode clair : page claire');
    await p.emulateMedia({ colorScheme: 'dark' });
    await p.waitForFunction(() => document.documentElement.dataset.theme === 'sombre', null, { timeout: 3000 }).catch(() => {});
    const suivi = await racine(p);
    verifier(suivi.theme === 'sombre' && lumiere(suivi.fond) < 50 && suivi.natif === 'dark', 'automatique : la page suit l’ordinateur qui passe en mode sombre, sans recharger');
    await p.emulateMedia({ colorScheme: 'light' });

    await p.click('#btn-theme');
    verifier((await racine(p)).theme === 'sombre' && await p.getAttribute('#btn-theme', 'aria-pressed') === 'true' && (await lireStockage(p, 'prefs')).theme === 'sombre', 'bouton « Mode sombre » : page sombre, choix enregistré');
    await p.reload();
    verifier((await racine(p)).theme === 'sombre', 'le mode sombre reste après un rechargement, même si l’ordinateur est en mode clair');
    const p2 = bilan.surveiller(await c.newPage(), 'thème, 2e fenêtre');
    await ouvrirVue(p2, 'reglages');
    verifier(await p2.isChecked('input[name="theme"][value="sombre"]'), 'Réglages : le même choix y est coché');
    await p2.check('input[name="theme"][value="clair"]');
    await p.waitForFunction(() => document.documentElement.dataset.theme === 'clair', null, { timeout: 3000 }).catch(() => {});
    verifier((await racine(p2)).theme === 'clair' && (await racine(p)).theme === 'clair' && await p.getAttribute('#btn-theme', 'aria-pressed') === 'false', 'changé dans Réglages : appliqué aussi dans l’autre fenêtre ouverte');
    await p2.emulateMedia({ colorScheme: 'dark' });
    verifier((await racine(p2)).theme === 'clair', '« Clair » reste clair même si l’ordinateur est en mode sombre');
    await p2.check('input[name="theme"][value="auto"]');
    verifier((await racine(p2)).theme === 'sombre', '« Automatique » suit de nouveau l’ordinateur');
    await c.close();

    // Réglages de la version 1.6 : aucun thème ni taille enregistrés, le reste est gardé.
    const ancien = await nouveauContexte(navigateur, { colorScheme: 'light' });
    await ancien.addInitScript(() => localStorage.setItem('casper:v1:prefs', JSON.stringify({ serieux: true, formatJour: 'mixte', derniereVersionVue: '1.6', theme: 'fluo', taille: 12 })));
    const pa = bilan.surveiller(await ancien.newPage(), 'réglages 1.6');
    await ouvrirVue(pa, 'jour');
    const apres = await racine(pa);
    verifier(apres.theme === 'clair' && apres.taille === 'normale' && await pa.isChecked('input[name="format-jour"][value="mixte"]') && !(await pa.isVisible('#carte-serie')) && await pa.isVisible('#bandeau-version'), 'mise à jour depuis la 1.6 : anciens réglages gardés, valeurs inconnues ignorées, avis de nouvelle version affiché');
    await ancien.close();
  });

  /* ---------- Taille selon l'écran, puis selon le réglage ---------- */
  etape(async () => {
    const c = await nouveauContexte(navigateur);
    const p = bilan.surveiller(await c.newPage(), 'taille');
    p.setDefaultTimeout(8000);
    await ouvrirVue(p, 'jour');
    const mesures = [];
    for (const [nom, width, height] of [['téléphone', 390, 844], ['portable 1366', 1366, 650], ['portable 1470', 1470, 830], ['1080p', 1920, 970], ['2K', 2560, 1300], ['4K sans agrandissement', 3840, 2000]]) {
      await p.setViewportSize({ width, height });
      mesures.push({ nom, px: Math.round((await racine(p)).px * 10) / 10 });
    }
    const px = mesures.map((m) => m.px);
    verifier(px[0] === 16 && px.every((v, i) => i === 0 || v >= px[i - 1]) && px[4] >= 22 && px[4] <= 25, `la taille suit l’écran : ${mesures.map((m) => `${m.nom} ${m.px} px`).join(', ')}`);
    await p.setViewportSize({ width: 1280, height: 720 });
    const normale = (await racine(p)).px;
    await ouvrirVue(p, 'reglages');
    const facteurs = {};
    for (const taille of ['petite', 'grande', 'tres-grande', 'normale']) {
      await p.check(`input[name="taille"][value="${taille}"]`);
      facteurs[taille] = Math.round(((await racine(p)).px / normale) * 100) / 100;
    }
    verifier(facteurs.petite === 0.9 && facteurs.grande === 1.15 && facteurs['tres-grande'] === 1.3 && facteurs.normale === 1, `Réglages > Taille : ${JSON.stringify(facteurs)}`);
    await p.check('input[name="taille"][value="grande"]');
    await p.reload();
    verifier(Math.abs((await racine(p)).px / normale - 1.15) < 0.01 && await p.isChecked('input[name="taille"][value="grande"]'), 'la taille choisie est gardée après un rechargement');
    await c.close();
  });
  etape(async () => {
    // Texte agrandi dans les réglages du navigateur (20 px au lieu de 16) : la page le respecte.
    const { chromium } = require('playwright');
    const autre = await chromium.launch({ args: ['--blink-settings=defaultFontSize=20'] });
    const c = await nouveauContexte(autre, { viewport: { width: 390, height: 844 } });
    const p = bilan.surveiller(await c.newPage(), 'police du navigateur');
    await ouvrirVue(p, 'jour');
    const { px } = await racine(p);
    verifier(px === 20 && (await debordements(p)).length === 0, `texte agrandi à 20 px dans le navigateur : respecté (${px} px), sans débordement`);
    await autre.close();
  });

  /* ---------- Aucun débordement, aucun texte coupé, à toutes les largeurs et à toutes les tailles ---------- */
  const FENETRES = [[320, 640], [360, 740], [390, 844], [640, 360], [768, 1024], [900, 700], [1024, 768], [1180, 700], [1280, 720], [1470, 830], [1920, 970], [2560, 1300], [3840, 2000]];
  for (const taille of ['petite', 'normale', 'grande', 'tres-grande']) {
    etape(async () => {
      const c = await nouveauContexte(navigateur, { colorScheme: taille === 'grande' ? 'dark' : 'light' });
      await c.addInitScript((t) => localStorage.setItem('casper:v1:prefs', JSON.stringify({ taille: t, modeStrict: false, filtres: { personnelles: true } })), taille);
      const p = bilan.surveiller(await c.newPage(), taille);
      p.setDefaultTimeout(8000);
      const problemes = [];
      let controles = 0;
      const controler = async (nom) => {
        for (const [width, height] of FENETRES) {
          await p.setViewportSize({ width, height });
          controles += 1;
          for (const probleme of [...await debordements(p), ...await textesCoupes(p)]) problemes.push(`${nom} ${width}x${height} : ${probleme}`);
        }
      };
      for (const vue of VUES) {
        await ouvrirVue(p, vue);
        await controler(vue);
      }
      await ouvrirVue(p, 'competences');
      await p.check('.puce input[value="empathie"]');
      await p.check('.puce input[value="résolution de problèmes"]');
      await p.click('#zone-situation >> text="Vérifier"');
      await p.waitForSelector('.correction');
      await controler('correction');
      await ouvrirVue(p, 'jour');
      await p.click(`${Z} >> text="Commencer"`);
      await controler('lecture');
      await p.click(`${Z} >> text=Afficher les questions`);
      await p.fill(`${Z} textarea >> nth=0`, 'Une réponse.');
      await controler('réponse');
      await p.fill(`${Z} textarea >> nth=1`, 'Une autre réponse.');
      await p.click(`${Z} >> button:has-text("Terminer")`);
      await p.waitForSelector(`${Z} .fin-exercice h3`);
      await p.click(`${Z} .details-copie summary`);
      await controler('fin');
      const suspects = await textesSuspects(p);
      verifier(suspects.length === 0, `taille ${taille} : aucun texte « null » à la fin d’une réponse ${JSON.stringify(suspects)}`);
      await ouvrirVue(p, 'pratique');
      await p.click('#btn-serie');
      await controler('série et historique');
      // Un même élément signalé dans plusieurs vues ou fenêtres n'est montré qu'une fois.
      const uniques = [...new Map(problemes.map((x) => [x.replace(/^.*?x\d+ : /, '').replace(/\d+/g, ''), x])).values()];
      verifier(problemes.length === 0, `taille ${taille} : ${controles} combinaisons de vue et de fenêtre (320 à 3840 px), aucun débordement ni texte coupé${uniques.map((x) => `\n    - ${x}`).join('')}`);
      await c.close();
    });
  }

  /* ---------- Contraste du texte posé sur les paysages : pixels lus derrière chaque ligne ---------- */
  for (const schema of ['light', 'dark']) {
    etape(async () => {
      const c = await nouveauContexte(navigateur, { colorScheme: schema });
      const p = bilan.surveiller(await c.newPage(), `contraste ${schema}`);
      const mesure = await c.newPage();
      p.setDefaultTimeout(8000);
      const resultats = [];
      for (const [width, height] of [[360, 740], [768, 1024], [1100, 700], [1280, 720], [1470, 830], [1920, 970], [2560, 1300]]) {
        await p.setViewportSize({ width, height });
        for (const vue of VUES) {
          await ouvrirVue(p, vue);
          const lignes = await p.evaluate((v) => {
            const textes = [...document.querySelectorAll(`#vue-${v} .tete-texte > *`)].filter((e) => e.textContent.trim() && e.checkVisibility());
            const rects = [];
            for (const e of textes) {
              const style = getComputedStyle(e);
              const parcours = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
              for (let noeud = parcours.nextNode(); noeud; noeud = parcours.nextNode()) {
                if (noeud.parentElement.closest('.visuellement-cache')) continue; // texte réservé aux lecteurs d'écran
                const plage = document.createRange();
                plage.selectNodeContents(noeud);
                for (const r of plage.getClientRects()) rects.push({ x: r.x, y: r.y, width: r.width, height: r.height, couleur: style.color, grand: parseFloat(style.fontSize) >= 24 });
              }
              e.style.visibility = 'hidden';
            }
            return rects;
          }, vue);
          const image = await p.screenshot({ clip: { x: 0, y: 0, width, height: Math.min(height, 420) } });
          await p.evaluate((v) => { for (const e of document.querySelectorAll(`#vue-${v} .tete-texte > *`)) e.style.visibility = ''; }, vue);
          resultats.push(...await mesure.evaluate(async ({ src, lignes: l, nom }) => {
            const img = new Image();
            img.src = src;
            await img.decode();
            const toile = document.createElement('canvas');
            toile.width = img.width;
            toile.height = img.height;
            const ctx = toile.getContext('2d', { willReadFrequently: true });
            ctx.drawImage(img, 0, 0);
            const lin = (v) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
            const lum = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
            return l.filter((r) => r.y + r.height <= img.height && r.width > 1).map((r) => {
              const { data } = ctx.getImageData(Math.floor(r.x), Math.floor(r.y), Math.ceil(r.width), Math.ceil(r.height));
              const texte = lum(r.couleur.match(/[\d.]+/g).slice(0, 3).map(Number));
              let pire = 21;
              for (let i = 0; i < data.length; i += 4) {
                const fond = lum([data[i], data[i + 1], data[i + 2]]);
                pire = Math.min(pire, (Math.max(texte, fond) + 0.05) / (Math.min(texte, fond) + 0.05));
              }
              return { nom, pire, seuil: r.grand ? 3 : 4.5 };
            });
          }, { src: `data:image/png;base64,${image.toString('base64')}`, lignes, nom: `${vue} ${width}px` }));
        }
      }
      const faibles = resultats.filter((r) => r.pire < r.seuil);
      const pire = resultats.reduce((a, b) => (b.pire < a.pire ? b : a));
      verifier(resultats.length > 60 && faibles.length === 0, `[${schema}] texte sur les paysages : ${resultats.length} lignes mesurées, pire contraste ${pire.pire.toFixed(1)}:1 (${pire.nom})${faibles.map((r) => `\n    - ${r.nom} : ${r.pire.toFixed(2)}`).join('')}`);
      await c.close();
    });
  }

  /* ---------- Disposition ---------- */
  etape(async () => {
    const c = await nouveauContexte(navigateur, { viewport: { width: 2560, height: 1300 } });
    const p = bilan.surveiller(await c.newPage(), 'disposition');
    p.setDefaultTimeout(8000);
    await ouvrirVue(p, 'jour');
    await p.click(`${Z} >> text="Commencer"`);
    await p.click(`${Z} >> text=Afficher les questions`);
    const boites = () => p.evaluate((zone) => {
      const situation = document.querySelector(`${zone} .ex-corps > *`).getBoundingClientRect();
      const champs = [...document.querySelectorAll(`${zone} textarea`)].map((t) => t.getBoundingClientRect());
      return { droiteSituation: situation.right, basSituation: situation.bottom, gaucheChamp: champs[0].left, hautChamp: champs[0].top, basDernier: champs.at(-1).bottom };
    }, Z);
    let b = await boites();
    verifier(b.gaucheChamp >= b.droiteSituation - 1, 'écran 2K : la mise en situation reste affichée à côté des réponses');
    await p.screenshot({ path: path.join(CAPTURES, 'reponse-2k.png') });
    verifier(b.basDernier <= 1300, `écran 2K : les deux réponses tiennent sans défiler (bas de la dernière à ${Math.round(b.basDernier)} px sur 1300)`);
    // Portable : le calendrier laisse sa place pendant la réponse, puis la reprend.
    await p.setViewportSize({ width: 1470, height: 830 });
    b = await boites();
    const calendrier = () => p.evaluate(() => { const r = document.querySelector('.colonne-calendrier').getBoundingClientRect(); const e = document.querySelector('#zone-exercice-jour').getBoundingClientRect(); return { aCote: r.left >= e.right - 1, dessous: r.top >= e.bottom - 1 }; });
    verifier(b.gaucheChamp >= b.droiteSituation - 1 && (await calendrier()).dessous, 'portable : la question prend toute la largeur pendant la réponse, la mise en situation reste à côté');
    const debutQ2 = await p.evaluate((zone) => document.querySelectorAll(`${zone} textarea`)[1].getBoundingClientRect().top, Z);
    verifier(debutQ2 < 830, `portable : les deux questions sont visibles en même temps (2e champ à ${Math.round(debutQ2)} px sur 830)`);
    const hauteurChamp = () => p.evaluate((zone) => document.querySelector(`${zone} textarea`).offsetHeight, Z);
    const vide = await hauteurChamp();
    await p.fill(`${Z} textarea >> nth=0`, 'Je prendrais le temps d’écouter chaque personne avant de décider. '.repeat(14));
    const plein = await hauteurChamp();
    verifier(plein > vide && await p.evaluate((zone) => { const t = document.querySelector(`${zone} textarea`); return t.scrollHeight <= t.clientHeight + 2; }, Z), `le champ grandit avec le texte (${vide} px, puis ${plein} px), rien à faire défiler dedans`);
    await p.fill(`${Z} textarea >> nth=1`, 'Je ferais un suivi.');
    await p.click(`${Z} >> button:has-text("Terminer")`);
    await p.waitForSelector(`${Z} .fin-exercice h3`);
    const fin = await p.evaluate(() => { const r = document.activeElement.getBoundingClientRect(); return [document.activeElement.textContent, Math.round(r.top), window.innerHeight]; });
    verifier((await calendrier()).aCote && fin[0].includes('Réponse enregistrée') && fin[1] >= 0 && fin[1] < fin[2], `à la fin : le calendrier revient à côté, et « ${fin[0].trim()} » est à l’écran`);
    await p.click(`${Z} >> button:has-text("Réessayer")`);
    await p.click(`${Z} >> text="Commencer"`);
    await p.click(`${Z} >> text=Afficher les questions`);
    await p.setViewportSize({ width: 390, height: 844 });
    b = await boites();
    verifier(b.hautChamp >= b.basSituation - 1, 'téléphone : la mise en situation est au-dessus des réponses');
    const onglets = await p.evaluate(() => { const r = document.querySelector('.nav-principale').getBoundingClientRect(); return [Math.round(r.bottom), window.innerHeight]; });
    verifier(onglets[0] === onglets[1], 'téléphone : menu en onglets au bas de l’écran');
    const cibles = await p.evaluate(() => [...document.querySelectorAll('.nav-principale a, .barre-outils > *')].filter((e) => e.checkVisibility()).map((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; }));
    verifier(cibles.every(([l, h]) => l >= 24 && h >= 40), `téléphone : cibles tactiles assez grandes (${cibles.map((x) => x.join('x')).join(', ')})`);
    await c.close();
  });

  /* ---------- Mode sérieux et animations réduites ---------- */
  etape(async () => {
    const c = await nouveauContexte(navigateur, { reducedMotion: 'reduce' });
    const p = bilan.surveiller(await c.newPage(), 'mode sérieux');
    p.setDefaultTimeout(8000);
    await ouvrirVue(p, 'jour');
    verifier(await p.locator('#vue-jour .decor').isVisible() && await p.isVisible('#carte-serie'), 'mode normal : paysage et flamme affichés');
    await ouvrirVue(p, 'reglages');
    await p.check('#case-serieux');
    const visibles = [];
    for (const vue of VUES) {
      await p.click(`.nav-principale [data-vue="${vue}"]`);
      visibles.push(...await p.$$eval('.ludique, .decor', (l, v) => l.filter((e) => e.checkVisibility()).map((e) => `${v} ${e.className}`), vue));
    }
    verifier(visibles.length === 0, `mode sérieux : aucun paysage ni flamme dans les cinq vues ${visibles.join(', ')}`);
    const animations = await p.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running' && a.effect.getComputedTiming().endTime > 1).length);
    verifier(animations === 0, 'animations réduites dans l’ordinateur : aucune animation en cours');
    await c.close();
  });

  const suites = await Promise.allSettled(etapes);
  for (const s of suites) if (s.status === 'rejected') verifier(false, `étape arrêtée : ${s.reason.message.split('\n').slice(0, 3).join(' ')}`);
  await navigateur.close();
});
