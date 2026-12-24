// Décompte avant le Casper : séances officielles, jours restants (veille, jour même, lendemain, passage de minuit, fuseau,
// changement d'heure), choix de son test, date ajoutée, badge du menu.
// Usage : node tests/decompte.cjs [fichier HTML]
const path = require('path');
const { DATES, PAGE, CAPTURES, sansInsecables, executer, lancerNavigateur, nouveauContexte, lireStockage, textesSuspects } = require('./outils.cjs');

const simple = (texte) => sansInsecables(texte).replace(/\s+/g, ' ').trim();
const C = '#carte-decompte';
const LIEN = '#lien-decompte';
// Instant (UTC) d'une heure du Québec, heure normale de l'Est (UTC-5).
const quebec = (jour, heure = '12:00') => new Date(`${jour}T${heure}:00-05:00`);

executer('Décompte avant le Casper', async (bilan) => {
  const { verifier } = bilan;

  /* ---------- Données ---------- */
  const dates = DATES.seances.map((s) => s.date);
  verifier(dates.join() === [...new Set(dates)].sort().join() && DATES.seances.every((s) => /^\d{4}-\d{2}-\d{2}$/.test(s.date) && /^\d{2}:\d{2}$/.test(s.heure)), `séances officielles en ordre, avec leur heure : ${DATES.seances.map((s) => `${s.date} ${s.heure}`).join(', ')}`);
  verifier(DATES.sources.length >= 3 && DATES.page_officielle.startsWith('https://my.acuityinsights.app/') && DATES.verifie <= new Date().toISOString().slice(0, 10), `dates recoupées dans ${DATES.sources.length} sources, vérifiées le ${DATES.verifie}`);

  const navigateur = await lancerNavigateur();
  const ouvrir = async (heure, options = {}) => {
    const contexte = await nouveauContexte(navigateur, { heure, ...options });
    const p = bilan.surveiller(await contexte.newPage(), 'décompte');
    p.setDefaultTimeout(8000);
    await p.goto(`${PAGE}#jour`);
    await p.waitForSelector(`${C} h2`);
    return { contexte, p };
  };
  const tuiles = (p) => p.$$eval(`${C} .seance`, (l) => l.map((x) => [x.querySelector('.reste').textContent, x.querySelector('.quand').textContent, x.querySelector('.heure').textContent].map((t) => t.replace(/\s+/g, ' ').trim()).join(' | ')));
  const badge = async (p) => ({ nombre: await p.textContent(`${LIEN} strong`), texte: simple(await p.textContent(`${LIEN} .visuellement-cache`)) });

  /* ---------- Jours restants ---------- */
  {
    const { contexte, p } = await ouvrir(quebec('2026-12-23'));
    const attendues = ['22 jours | Jeudi 14 janvier 2027 | à 20 h', '57 jours | Jeudi 18 février 2027 | à 20 h', '69 jours | Mardi 2 mars 2027 | à 20 h'];
    verifier(JSON.stringify(await tuiles(p)) === JSON.stringify(attendues), `23 décembre 2026 : ${(await tuiles(p)).join('; ')}`);
    let b = await badge(p);
    verifier(b.nombre === '22' && b.texte === 'Prochain test Casper : dans 22 jours, le jeudi 14 janvier 2027. Voir le décompte.', `menu : ${b.texte}`);
    const lien = p.locator(`${C} a[target="_blank"]`);
    verifier(await lien.getAttribute('href') === DATES.page_officielle && await lien.getAttribute('rel') === 'noopener noreferrer', 'lien vers la page officielle des dates');
    await p.screenshot({ path: path.join(CAPTURES, 'decompte.png'), fullPage: true });

    // Choisir sa séance : la carte et le menu suivent, et le choix reste.
    await p.focus(`${C} [data-seance="2027-02-18"]`);
    await p.keyboard.press('Enter');
    verifier(await p.getAttribute(`${C} [data-seance="2027-02-18"]`, 'aria-pressed') === 'true' && await p.evaluate(() => document.activeElement?.dataset.seance) === '2027-02-18', '« C’est mon test » au clavier : séance choisie, focus gardé sur le bouton');
    b = await badge(p);
    verifier(b.nombre === '57' && b.texte.startsWith('Ton test Casper : dans 57 jours'), `menu : ${b.texte}`);
    await p.reload();
    await p.waitForSelector(`${C} h2`);
    verifier((await badge(p)).nombre === '57' && await p.locator(`${C} .seance.choisie`).count() === 1, 'le choix est gardé après un rechargement');
    await p.click(`${C} [data-seance="2027-02-18"]`);
    verifier((await badge(p)).nombre === '22' && (await lireStockage(p, 'prefs')).testCasper === null, 'un deuxième clic retire le choix : retour à la prochaine séance');

    // Le badge du menu mène à la carte, depuis n'importe quelle vue.
    await p.click('.nav-principale >> text=Réglages');
    await p.click(LIEN);
    await p.waitForTimeout(250);
    const visible = await p.evaluate((c) => { const r = document.querySelector(c).getBoundingClientRect(); return r.top >= -2 && r.top < window.innerHeight; }, C);
    verifier(await p.isVisible(C) && visible && await p.evaluate(() => document.activeElement?.id) === 'titre-decompte', 'badge du menu : ouvre la question du jour et amène au décompte');

    // Ajouter une autre date (par exemple une séance dans une autre langue ou annoncée plus tard).
    await p.click(`${C} summary`);
    await p.fill('#date-ajoutee', '2026-12-01');
    await p.evaluate(() => document.querySelector('#carte-decompte form').noValidate = true);
    await p.click(`${C} form button`);
    verifier((await tuiles(p)).length === 3, 'une date passée est refusée');
    await p.fill('#date-ajoutee', '2027-04-22');
    await p.click(`${C} form button`);
    // Le 22 avril suit le passage à l'heure avancée (14 mars 2027) : le compte de jours n'en est pas décalé.
    verifier((await tuiles(p)).at(-1) === '120 jours | Jeudi 22 avril 2027 | Date que tu as ajoutée', `autre date ajoutée : ${(await tuiles(p)).at(-1)}`);
    verifier((await badge(p)).texte.startsWith('Ton test Casper : dans 120 jours'), 'la date ajoutée devient ton test');
    await p.click(`${C} >> text="Retirer"`);
    const prefs = await lireStockage(p, 'prefs');
    verifier((await tuiles(p)).length === 3 && prefs.testAjoute === null && prefs.testCasper === null && (await badge(p)).nombre === '22', '« Retirer » enlève la date et le choix');
    await p.click(`${C} summary`);
    await p.fill('#date-ajoutee', '2027-01-14');
    await p.click(`${C} form button`);
    verifier((await tuiles(p)).length === 3 && await p.getAttribute(`${C} [data-seance="2027-01-14"]`, 'aria-pressed') === 'true', 'ajouter une date déjà officielle la choisit, sans doublon');
    verifier((await textesSuspects(p)).length === 0, 'aucun texte « null »');

    // Mode sérieux : le décompte est une information, il reste.
    await p.evaluate(() => modifierApparence({ serieux: true }));
    verifier(await p.isVisible(LIEN) && await p.isVisible(C) && !(await p.isVisible('#carte-serie')), 'mode sérieux : la flamme disparaît, le décompte reste');
    await contexte.close();
  }

  /* ---------- Veille, jour même, lendemain ---------- */
  for (const [heure, premiere, menu] of [
    [quebec('2027-01-13'), 'Demain | Jeudi 14 janvier 2027 | à 20 h', 'Prochain test Casper : demain, le jeudi 14 janvier 2027. Voir le décompte.'],
    [quebec('2027-01-14', '23:59'), 'Aujourd’hui | Jeudi 14 janvier 2027 | à 20 h', 'Prochain test Casper : aujourd’hui, le jeudi 14 janvier 2027. Voir le décompte.'],
    [quebec('2027-01-15', '00:01'), '34 jours | Jeudi 18 février 2027 | à 20 h', 'Prochain test Casper : dans 34 jours, le jeudi 18 février 2027. Voir le décompte.'],
  ]) {
    const { contexte, p } = await ouvrir(heure);
    const [tuile] = await tuiles(p);
    const { texte } = await badge(p);
    verifier(tuile === premiere && texte === menu, `${heure.toISOString()} : ${tuile}`);
    await contexte.close();
  }

  /* ---------- Page restée ouverte à minuit, et test choisi qui passe ---------- */
  {
    const { contexte, p } = await ouvrir(quebec('2027-01-14', '23:58'));
    await p.click(`${C} [data-seance="2027-01-14"]`);
    await contexte.clock.setFixedTime(quebec('2027-01-15', '00:02'));
    await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    verifier((await tuiles(p))[0].startsWith('34 jours') && (await badge(p)).texte.startsWith('Prochain test Casper : dans 34 jours'), 'passage de minuit, page ouverte : le compte avance et la séance passée disparaît');
    await contexte.close();
  }

  /* ---------- Ordinateur réglé dans un autre fuseau : c'est la date du Québec qui compte ---------- */
  {
    const { contexte, p } = await ouvrir(quebec('2026-12-24', '00:30'), { timezoneId: 'America/Vancouver' });
    verifier((await tuiles(p))[0].startsWith('21 jours'), `Vancouver, 23 décembre à 21 h 30 (déjà le 24 au Québec) : ${(await tuiles(p))[0]}`);
    await contexte.close();
  }

  /* ---------- Après la dernière séance, et réglages illisibles ---------- */
  {
    const { contexte, p } = await ouvrir(quebec('2027-03-03'));
    verifier((await tuiles(p)).length === 0 && simple(await p.textContent(C)).includes(`Aucune séance à venir n’est connue pour le cycle ${DATES.cycle}.`) && !(await p.isVisible(LIEN)), 'après la dernière séance : un message, et plus de badge dans le menu');
    await p.click(`${C} summary`);
    await p.fill('#date-ajoutee', '2027-11-05');
    await p.click(`${C} form button`);
    verifier((await tuiles(p)).length === 1 && await p.isVisible(LIEN), 'on peut encore y ajouter sa propre date');
    await contexte.close();

    const autre = await nouveauContexte(navigateur, { heure: quebec('2026-12-23') });
    await autre.addInitScript(() => localStorage.setItem('casper:v1:prefs', JSON.stringify({ testCasper: 'bientôt', testAjoute: '2027-02-31' })));
    const p2 = bilan.surveiller(await autre.newPage(), 'réglages illisibles');
    await p2.goto(`${PAGE}#jour`);
    await p2.waitForSelector(`${C} .seance`);
    verifier((await tuiles(p2)).length === 3 && (await badge(p2)).nombre === '22', 'réglages illisibles (date impossible) : ignorés sans erreur');
    await autre.close();
  }
  await navigateur.close();
});
