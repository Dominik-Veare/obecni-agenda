// poskozene znaky: upozorneni na Prehledu, vypis, oprava z dennich kopii, co opravit nejde
const fs = require('fs');
const path = require('path');
const { spustServer, novaData, vychozi, data, ok, rovno, stranka, zalozka, ulozeno, hlavni, pozadavek } = require('./spolecne');
const V = '�';
hlavni(async () => {
  console.log('Z3 poskozene znaky');
  const cista = vychozi();
  cista.zasedani = [{ id: 'zas1', cislo: 3, datum: '2026-11-09', cas: '18:00', misto: 'Obecní úřad Ukázková, č.p. 15', probehlo: true, zapisHotov: true, zverejneno: true,
    pritomni: cista.zastupitele.map((c) => c.id), omluveni: [], zapisovatel: 'Irena Polednová', overovatel1: 'cap', overovatel2: 'kolb', hoste: '', konec: '', vyhotoveno: '', soubory: [],
    body: [{ id: 'b1', nazev: 'Zahájení', rozprava: 'Starosta přivítal přítomné a konstatoval usnášeníschopnost.', usneseni: [] },
      { id: 'b2', nazev: 'Různé', rozprava: 'Žádost paní Šťastné o příspěvek.', usneseni: [] }] }];
  cista.email = { zpravy: [{ uid: 5, mid: '<a@b>', datum: '2026-11-20T10:00:00.000Z', od: 'Úřad práce <up@example.cz>', predmet: 'Sdělení k žádosti', priloh: 0, stav: 'nova', zaznam: null }] };
  // poskozena kopie tehoz stavu
  const vadna = JSON.parse(JSON.stringify(cista));
  vadna.obec.adresa = `Ukázkov${V} č.p. 15, 123 45 Vzorec`;                       // jeden znak
  vadna.zasedani[0].body[0].rozprava = `Starosta p${V}${V}ivítal přítomné a konstatoval usnášeníschopnost.`;  // dva nahradni znaky za jedno pismeno
  vadna.zasedani[0].body[1].rozprava = `${V}ádost paní Š${V}astné o příspěvek.`;   // dve mista v jednom textu
  vadna.zastupitele[2].jmeno = `Ing. Just${V}na Kamenová`;
  vadna.email.zpravy[0].predmet = `Sd${V}lení k žádosti`;
  vadna.terminy[0].popis = `Text, kter${V} v kopiich neni`;                          // puvodni zneni nikde neni
  // dve ruzna cista zneni odpovidajici jednomu vzoru -> neopravovat (nejednoznacne)
  vadna.terminy[1].nazev = `Pl${V}n`;
  const jina = JSON.parse(JSON.stringify(cista)); jina.terminy[1].nazev = 'Plán'; jina.terminy[2].nazev = 'Plyn';
  const dir = novaData('z3', vadna, { 'zalohy/obec-2026-11-28.json': cista, 'zalohy/obec-2026-11-30.json': jina, 'zalohy/obec-2026-11-29.json': '{poskozeny soubor', 'zalohy/pred-obnovou-2026-11-27_101010/obec.json': cista });
  await spustServer(dir);
  const p = await stranka();

  const upoz = await p.locator('.card ul.list li', { hasText: 'poškozeným znakem' }).innerText();
  ok(/V datech je 8 textů s poškozeným znakem/.test(upoz), 'Prehled upozornuje na 8 poskozenych textu (jmeno zastupitele je i ve slozeni ulozenem u zasedani)', upoz);
  await p.click('a[data-act=znaky-otevrit]');
  rovno(await p.textContent('h1'), 'Poškozené znaky v datech', 'otevrel se vypis poskozenych textu');
  const radky = await p.$$eval('.card table tr', (r) => r.slice(1).map((x) => x.innerText.replace(/\s+/g, ' ').trim()));
  rovno(radky.length, 8, 'vypis ma 8 radku');
  ok(radky.some((r) => r.startsWith('Obec ') && r.includes('Ukázkov')), 've vypisu je adresa obce s oznacenim oblasti', radky);
  ok(radky.filter((r) => r.startsWith('Zasedání č. 3/2026')).length === 3, 'texty ze zasedani odkazuji na zasedani');
  ok(radky.some((r) => r.startsWith('Zprávy, e-mail')), 'predmet e-mailu je oznacen jako Zpravy, e-mail');

  await p.click('button[data-act=znaky-opravit]');
  await p.waitForSelector('p.hlaska');
  const hlaska = await p.textContent('p.hlaska');
  ok(/Opraveno 6 z 8 textů\. Zbývá 2/.test(hlaska), 'oprava: 6 z 8, 2 zbyvaji k rucni oprave', hlaska);
  await ulozeno(p);
  const d = await data();
  rovno(d.obec.adresa, 'Ukázková č.p. 15, 123 45 Vzorec', 'adresa obce opravena');
  rovno(d.zasedani[0].body[0].rozprava, 'Starosta přivítal přítomné a konstatoval usnášeníschopnost.', 'text se dvema nahradnimi znaky za jedno pismeno opraven');
  rovno(d.zasedani[0].body[1].rozprava, 'Žádost paní Šťastné o příspěvek.', 'text se dvema poskozenymi misty opraven');
  rovno([d.zastupitele[2].jmeno, d.zasedani[0].clenove[2].jmeno], ['Ing. Justýna Kamenová', 'Ing. Justýna Kamenová'], 'jmeno zastupitele opraveno, i ve slozeni ulozenem u zasedani');
  rovno(d.email.zpravy[0].predmet, 'Sdělení k žádosti', 'predmet e-mailu opraven');
  ok(d.terminy[0].popis.includes(V), 'text, ktery v kopiich neni, zustal beze zmeny');
  ok(d.terminy[1].nazev.includes(V), 'nejednoznacny text (Plán / Plyn) se neopravuje nahodne');
  const zbyle = await p.$$eval('.card table tr', (r) => r.length - 1);
  rovno(zbyle, 2, 've vypisu zbyvaji 2 texty');
  // rucni oprava zbytku -> upozorneni zmizi
  await p.evaluate(() => { db.terminy[0].popis = 'Text, který v kopiích není'; db.terminy[1].nazev = 'Plán'; ulozit(); render(); });
  ok((await p.innerText('#app')).includes('v datech není žádný poškozený znak'), 'po rucni oprave vypis hlasi cista data');
  await p.click('button[data-act=znaky-zpet]');
  ok(!(await p.innerText('#app')).includes('poškozeným znakem'), 'upozorneni z Prehledu zmizelo');
  await ulozeno(p);

  // server: sluzba vraci jen jednoznacne opravy a snese nesmysly
  const r1 = await pozadavek('/api/oprava-znaku', { method: 'POST', body: { texty: [`Ukázkov${V} č.p. 15, 123 45 Vzorec`, 'bez vady', 5, null, `(${V}[`] } });
  rovno(JSON.parse(r1.text), { [`Ukázkov${V} č.p. 15, 123 45 Vzorec`]: 'Ukázková č.p. 15, 123 45 Vzorec' }, 'sluzba opravy: jen jednoznacny nalez, zvlastni znaky ve vzoru nevadi');
  rovno((await pozadavek('/api/oprava-znaku', { method: 'POST', body: '{"texty":"neni pole"}' })).text, '{}', 'sluzba opravy: texty nejsou pole -> prazdny vysledek');
  rovno((await pozadavek('/api/oprava-znaku', { method: 'POST', body: 'nesmysl' })).stav, 400, 'sluzba opravy: neplatny JSON -> 400');
  rovno((await pozadavek('/api/oprava-znaku', { method: 'POST', body: '{"texty":[]}', headers: { Origin: 'http://cizi.cz' } })).stav, 403, 'sluzba opravy: cizi stranka -> 403');
  // denni kopie: dnesni kopie vznikla pred prvni zmenou a drzi puvodni (poskozeny) stav; starsi kopie zustaly
  const dnes = new Date(); const den = `${dnes.getFullYear()}-${String(dnes.getMonth() + 1).padStart(2, '0')}-${String(dnes.getDate()).padStart(2, '0')}`;
  ok(fs.existsSync(path.join(dir, 'zalohy', `obec-${den}.json`)), `denni kopie obec-${den}.json vznikla (mistni datum)`);
  ok(fs.readFileSync(path.join(dir, 'zalohy', `obec-${den}.json`), 'utf8').includes(V), 'denni kopie drzi stav pred prvni dnesni zmenou');
  rovno(p.chyby, [], 'zadne chyby v konzoli');
});
