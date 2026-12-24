// Démarrage et stockage local. Dans Chrome, une page file:// qui touche à son stockage avant que le navigateur ait fini
// d'enregistrer son ouverture le voit vide jusqu'à sa fermeture : l'historique semble disparu et les réponses sont perdues.
// L'app attend donc la réponse d'une question au navigateur (stockagePret, dans src/apparence.js) avant toute lecture.
// Usage : node tests/stockage.cjs [fichier HTML]
const { PAGE, executer, lancerNavigateur, nouveauContexte } = require('./outils.cjs');

// Note l'ordre des événements, sans toucher au stockage. « reponse » règle ce que fait le navigateur : normale, absente ou muette.
const espionner = (reponse) => {
  window.__ordre = [];
  const noter = (nom) => { if (!window.__ordre.some((e) => e.nom === nom)) window.__ordre.push({ nom, cachee: document.documentElement?.hasAttribute('data-attente') ?? null, temps: performance.now() }); };
  const { get } = Object.getOwnPropertyDescriptor(window, 'localStorage');
  Object.defineProperty(window, 'localStorage', { configurable: true, get() { noter('stockage'); return get.call(window); } });
  const demander = Permissions.prototype.query;
  if (reponse === 'absente') Object.defineProperty(Navigator.prototype, 'permissions', { configurable: true, value: undefined });
  else {
    Permissions.prototype.query = function query(sujet) {
      noter('question');
      if (reponse === 'muette') return new Promise(() => {});
      return demander.call(this, sujet).then((etat) => { noter('réponse'); return etat; });
    };
  }
};

executer('Démarrage et stockage', async (bilan) => {
  const { verifier } = bilan;
  const navigateur = await lancerNavigateur();
  const etapes = [];
  const etape = (f) => etapes.push(f());
  const ouvrir = async (reponse, options) => {
    const c = await nouveauContexte(navigateur, options);
    await c.addInitScript(espionner, reponse);
    const p = bilan.surveiller(await c.newPage(), reponse);
    return { c, p };
  };
  const demarree = (p) => p.evaluate(() => getComputedStyle(document.body).visibility === 'visible' && Boolean(document.querySelector('#zone-jour .exercice, .exercice')));

  /* ---------- Ordre du démarrage ---------- */
  etape(async () => {
    const { c, p } = await ouvrir('normale');
    for (const nom of ['première ouverture', 'rechargement']) {
      await (nom === 'rechargement' ? p.reload() : p.goto(PAGE));
      const ordre = await p.evaluate(() => window.__ordre);
      verifier(ordre.map((e) => e.nom).join() === 'question,réponse,stockage', `${nom} : le stockage n’est touché qu’après la réponse du navigateur (${ordre.map((e) => `${e.nom} ${Math.round(e.temps)} ms`).join(', ')})`);
      verifier(ordre.at(-1).cachee === true && await demarree(p), `${nom} : contenu caché jusque-là, puis app affichée`);
    }
    await c.close();
  });

  etape(async () => {
    const { c, p } = await ouvrir('absente');
    await p.goto(PAGE);
    verifier((await p.evaluate(() => window.__ordre.map((e) => e.nom).join())) === 'stockage' && await demarree(p), 'navigateur sans cette question : l’app démarre quand même');
    await c.close();
  });

  etape(async () => {
    const { c, p } = await ouvrir('muette', { colorScheme: 'dark' });
    const ouverture = p.goto(PAGE);
    await p.waitForFunction(() => document.body && window.__ordre?.length, null, { polling: 50 });
    const attente = await p.evaluate(() => {
      const [r, v, b] = getComputedStyle(document.documentElement).backgroundColor.match(/\d+/g).map(Number);
      return { visible: getComputedStyle(document.body).visibility, theme: document.documentElement.dataset.theme, fond: (r + v + b) / 3 };
    });
    verifier(attente.visible === 'hidden' && attente.theme === 'sombre' && attente.fond < 60, 'pendant l’attente : contenu caché, fond déjà aux couleurs de l’ordinateur (sombre)');
    await ouverture;
    const ordre = await p.evaluate(() => window.__ordre);
    verifier(ordre.at(-1).nom === 'stockage' && ordre.at(-1).temps > 2500 && ordre.at(-1).temps < 6000 && await demarree(p), `navigateur qui ne répond jamais : l’app démarre après trois secondes (${Math.round(ordre.at(-1).temps)} ms)`);
    await c.close();
  });

  /* ---------- En vrai : écrire, recharger aussitôt, relire ---------- */
  const DUREE = 9000;
  let rechargements = 0;
  const pertes = [];
  for (let n = 0; n < 4; n += 1) {
    etape(async () => {
      const c = await nouveauContexte(navigateur);
      const p = bilan.surveiller(await c.newPage(), `rechargements ${n + 1}`);
      await p.goto(PAGE);
      for (const fin = Date.now() + DUREE; Date.now() < fin;) {
        const valeur = `${n}-${rechargements}`;
        await p.evaluate((v) => localStorage.setItem('casper:v1:essai', v), valeur);
        await p.reload();
        rechargements += 1;
        const lue = await p.evaluate(() => localStorage.getItem('casper:v1:essai'));
        if (lue !== valeur) pertes.push(`${valeur} → ${lue}`);
      }
      await c.close();
    });
  }
  await Promise.all(etapes);
  verifier(rechargements >= 40 && pertes.length === 0, `${rechargements} rechargements : le stockage est toujours retrouvé ${pertes.length ? JSON.stringify(pertes.slice(0, 5)) : ''}`);
  await navigateur.close();
});
