// vsechny zalozky a pohledy se vykresli ve svetlem i tmavem rezimu bez chyb; kazda barva pouzita ve stylu je v obou rezimech urcena
const fs = require('fs');
const path = require('path');
const { REPO, spustServer, novaData, vychozi, ok, rovno, stranka, zalozka, hlavni } = require('./spolecne');
hlavni(async () => {
  console.log('Z0 zalozky a barevne rezimy');
  const d = vychozi();
  d.zasedani = [{ id: 'zas1', cislo: 5, datum: '2026-12-15', cas: '18:00', misto: 'Obecní úřad Ukázková', probehlo: true, zapisHotov: false, zverejneno: false,
    pritomni: d.zastupitele.map((c) => c.id), omluveni: [], zapisovatel: 'Irena Polednová', overovatel1: 'cap', overovatel2: 'kolb', hoste: '', konec: '19:30', vyhotoveno: '', soubory: [],
    body: [{ id: 'b1', nazev: 'Zahájení', rozprava: '', usneseni: [] },
      { id: 'b2', nazev: 'Oprava cesty', rozprava: 'Projednána oprava cesty.', usneseni: [{ id: 'u1', nadpis: '', text: '', navrh: 'Zastupitelstvo obce Ukázková schvaluje opravu cesty.', pro: 7, proti: 0, zdrzel: 0, ukol: 'Objednat opravu', ukolKomu: 'starosta', ukolTermin: '2026-12-20' }] },
      { id: 'b3', nazev: 'Závěr', rozprava: '', usneseni: [] }] }];
  d.projekty = [{ id: 'pr1', nazev: 'Zastávka U Lípy', soucasti: ['zastavka'], popis: '', misto: '', stav: 'priprava', zalozeno: '2026-11-01', spisy: [], dotace: [], rozpocet: [], zapisky: [],
    kroky: [{ id: 'k1', kod: 'vlastni-x', faze: 'priprava', nazev: 'Vlastní krok', termin: '2026-12-18', hotovo: '', poznamka: '', podbod: '' }] }];
  await spustServer(novaData('z0', d));
  const p = await stranka();

  const ZALOZKY = ['prehled', 'kalendar', 'zasedani', 'usneseni', 'poplatky', 'posta', 'spisy', 'deska', 'smlouvy', 'rozpocet', 'odmeny', 'projekty', 'navody', 'ukony', 'obec'];
  rovno((await p.$$eval('nav button[data-tab]', (b) => b.map((x) => x.dataset.tab))).sort(), [...ZALOZKY].sort(), 'levy panel nabizi vsechny zalozky');
  ok(await p.isHidden('#vyvoj'), 'oznaceni VÝVOJ je videt jen ve vyvojove verzi');
  rovno(await p.textContent('#verze'), `verze ${require(path.join(REPO, 'package.json')).version}`, 'vlevo dole je cislo verze');

  // vsechny promenne, ktere styl a rozhrani pouzivaji
  const zdroje = [fs.readFileSync(path.join(REPO, 'public', 'style.css'), 'utf8'), ...fs.readdirSync(path.join(REPO, 'public')).filter((n) => n.endsWith('.js')).map((n) => fs.readFileSync(path.join(REPO, 'public', n), 'utf8'))].join('\n');
  const pouzite = [...new Set([...zdroje.matchAll(/var\((--[a-z0-9-]+)\s*\)/gi)].map((m) => m[1]))].sort();
  ok(pouzite.length > 20, 've stylu se naslo dost promennych ke kontrole', pouzite.length);
  const neurcene = () => p.evaluate((v) => { const r = getComputedStyle(document.documentElement); return v.filter((x) => !r.getPropertyValue(x).trim()); }, pouzite);
  const obsah = () => p.evaluate(() => document.querySelector('#app').textContent.replace(/\s+/g, ' ').trim().length);
  const viditelnyOkraj = (sel) => p.evaluate((s) => {
    const el = document.querySelector(s); if (!el) return 'chybi ' + s;
    const c = getComputedStyle(el);
    return parseFloat(c.borderTopWidth) >= 1 && c.borderTopStyle !== 'none' && !/^rgba\(.*,\s*0\)$/.test(c.borderTopColor) && c.borderTopColor !== c.backgroundColor;
  }, sel);

  for (const rezim of ['light', 'dark']) {
    const cz = rezim === 'light' ? 'svetly rezim' : 'tmavy rezim';
    rovno(await p.evaluate(() => document.documentElement.dataset.theme), rezim, `${cz} je zapnuty`);
    rovno(await neurcene(), [], `${cz}: vsechny promenne pouzite ve stylu jsou urcene`);
    const prazdne = [];
    for (const t of ZALOZKY) { await zalozka(p, t); if ((await obsah()) < 40) prazdne.push(t); }
    rovno(prazdne, [], `${cz}: kazda zalozka neco zobrazi`);
    // pohledy uvnitr zalozek
    await zalozka(p, 'zasedani');
    await p.click('tr[data-act=otevrit]');
    ok((await obsah()) > 200, `${cz}: detail zasedani`);
    await zalozka(p, 'projekty');
    await p.click('tr[data-act=prj-otevrit]');
    ok((await obsah()) > 200, `${cz}: detail projektu`);
    await zalozka(p, 'posta');
    for (const pohled of ['zpravy', 'uhrady']) {
      await p.click(`button[data-act=posta-pohled][data-p=${pohled}]`);
      await p.waitForTimeout(150);
      if ((await obsah()) < 40) prazdne.push('posta/' + pohled);
    }
    await zalozka(p, 'spisy');
    for (const pohled of ['pisemnosti', 'evidence', 'plan']) {
      await p.click(`button[data-act=posta-pohled][data-p=${pohled}]`);
      await p.waitForTimeout(150);
      if ((await obsah()) < 40) prazdne.push('spisy/' + pohled);
      if (pohled === 'plan') await p.click('button[data-act=posta-pohled][data-p=evidence]');
    }
    rovno(prazdne, [], `${cz}: pohledy posty a spisu (zpravy, k uhrade, pisemnosti, evidence, spisovy plan)`);
    await zalozka(p, 'obec');
    rovno([await viditelnyOkraj('#app input[type=text]'), await viditelnyOkraj('#app button.btn:not(.primary)')], [true, true], `${cz}: pole i tlacitka maji viditelny okraj`);
    if (rezim === 'light') { await p.click('#tema'); await p.waitForTimeout(150); }
  }
  // rezim se pamatuje i po novem nacteni
  await p.reload();
  await p.waitForSelector('nav button');
  rovno(await p.evaluate(() => document.documentElement.dataset.theme), 'dark', 'tmavy rezim zustal i po novem nacteni');
  await p.click('#tema');
  rovno(await p.evaluate(() => [document.documentElement.dataset.theme, localStorage.getItem('tema')]), ['light', 'svetle'], 'navrat do svetleho rezimu');
  rovno(p.chyby, [], 'za celou dobu zadna chyba v konzoli');
});
