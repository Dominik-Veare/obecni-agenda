// ukladani jen zmenene casti dat: nezmenene zpravy se neposilaji ani neprepisuji, zadna se pritom neztrati,
// otisk stavu nezavisi na rozdeleni souboru a pri kazde nejistote jde na disk zase cely stav
const fs = require('fs');
const path = require('path');
const uloziste = require('../uloziste');
const { pozadavek, spustServer, novaData, vychozi, ok, rovno, stranka, ulozeno, stavNaDisku, hlavni } = require('./spolecne');

const zprava = (id, stav = 'nova') => ({ mid: id, id, od: 'Úřad', predmet: `Zpráva ${id}`, datum: '2026-12-01T08:00:00.000Z', stav, zaznam: null });
const seZpravami = () => ({ ...vychozi(), email: { zpravy: [zprava('e1'), zprava('e2')], smazane: [] }, email2: { zpravy: [], smazane: [] }, datovka: { zpravy: [zprava('100')], smazane: [] } });
const idZprav = (d) => ['email', 'email2', 'datovka'].flatMap((k) => (d[k]?.zpravy || []).map((m) => m.id));
const vynech = (d) => { const x = JSON.parse(JSON.stringify(d)); for (const k of ['email', 'email2', 'datovka']) if (x[k]) x[k].zpravy = null; return x; };

function castUloziste() {
  console.log('Z50 uloziste: otisk stavu a zapis bez zprav');
  const dir = novaData('z50u', seZpravami()), soubor = (n) => path.join(dir, n);
  const cele = seZpravami();
  const puvodni = uloziste.revize(dir);
  uloziste.zapisCele(dir, cele, JSON.stringify(cele, null, 2));
  ok(fs.existsSync(soubor('zpravy.json')) && uloziste.revize(dir) === puvodni, 'rozdeleni stejneho stavu do dvou souboru otisk nemeni');

  cele.obec.nazev = 'Změněná';
  const casZprav = fs.statSync(soubor('zpravy.json')).mtimeMs;
  uloziste.zapisBezZprav(dir, vynech(cele));
  const po = stavNaDisku(dir);
  rovno([po.obec.nazev, idZprav(po), fs.statSync(soubor('zpravy.json')).mtimeMs], ['Změněná', ['e1', 'e2', '100'], casZprav], 'zapis bez zprav zmeni evidenci, zpravy zustanou a jejich soubor se neprepise');
  ok(uloziste.revize(dir) !== puvodni, 'zmena evidence otisk zmeni');

  // starsi verze aplikace pridala zpravu primo do obec.json
  const hlavniSoubor = JSON.parse(fs.readFileSync(soubor('obec.json'), 'utf8'));
  hlavniSoubor.email.zpravy = [zprava('e3')];
  const pred = uloziste.revize(dir);
  fs.writeFileSync(soubor('obec.json'), JSON.stringify(hlavniSoubor));
  ok(uloziste.revize(dir) !== pred, 'zprava pridana starsi verzi otisk zmeni');
  uloziste.zapisBezZprav(dir, vynech(cele));
  rovno(idZprav(stavNaDisku(dir)), ['e1', 'e2', 'e3', '100'], 'zapis bez zprav pripoji i zpravy, ktere do obec.json pridala starsi verze');

  // zpravy.json nejde precist: zpravy se vezmou z denni kopie
  fs.mkdirSync(soubor('zalohy'), { recursive: true });
  fs.writeFileSync(soubor('zalohy/obec-2026-12-01.json'), JSON.stringify(seZpravami()));
  fs.writeFileSync(soubor('zpravy.json'), '{poskozeno');
  uloziste.zapisBezZprav(dir, vynech(cele));
  rovno(idZprav(stavNaDisku(dir)), ['e1', 'e2', '100'], 'poskozeny zpravy.json: zapis bez zprav je obnovi z denni kopie');
  ok(fs.readdirSync(soubor('zalohy')).some((n) => n.startsWith('poskozeny-zpravy-')), 'poskozeny soubor se odlozi mezi kopie');

  // data ze starsi verze (cely stav v jednom souboru, bez kanalu)
  const stara = vychozi(); delete stara.email; delete stara.email2; delete stara.datovka;
  const dirS = novaData('z50s', stara);
  stara.obec.nazev = 'Stará';
  uloziste.zapisBezZprav(dirS, vynech(stara));
  rovno([stavNaDisku(dirS).obec.nazev, idZprav(stavNaDisku(dirS))], ['Stará', []], 'stara data bez posty se ulozi normalne');
}

async function castRozhrani() {
  console.log('Z50 rozhrani: co se posila');
  const dir = novaData('z50', seZpravami());
  await spustServer(dir);
  const p = await stranka();
  const zapisy = [];
  p.on('request', (r) => { if (r.method() === 'PUT' && r.url().endsWith('/api/data')) zapisy.push({ bez: r.headers()['x-agenda-zpravy'] === 'beze-zmeny', telo: JSON.parse(r.postData()) }); });
  const zmen = async (nazev) => { await p.evaluate((n) => { db.obec.nazev = n; ulozit(); }, nazev); await ulozeno(p); };
  await zmen('Jedna'); await zmen('Dvě');
  const posledni = zapisy[zapisy.length - 1];
  rovno([posledni.bez, posledni.telo.email.zpravy, stavNaDisku(dir).obec.nazev, idZprav(stavNaDisku(dir))], [true, null, 'Dvě', ['e1', 'e2', '100']], 'zmena evidence se ulozi bez posilani zprav');

  await p.evaluate(() => { db.email.zpravy[0].precteno = true; ulozit(); });
  await ulozeno(p);
  ok(!zapisy[zapisy.length - 1].bez && stavNaDisku(dir).email.zpravy[0].precteno === true, 'zmenena zprava se posle a ulozi');
  await zmen('Tři');
  ok(zapisy[zapisy.length - 1].bez && stavNaDisku(dir).email.zpravy[0].precteno === true, 'dalsi zmena evidence jde zase bez zprav a zmena zpravy zustava');

  // zapis probehl, ale odpoved se ztratila: dalsi zapis musi poslat zpravy cele
  let ztratit = true;
  await p.route('**/api/data', async (r) => { if (ztratit && r.request().method() === 'PUT') { ztratit = false; await r.fetch(); return r.abort(); } return r.continue(); });
  await p.evaluate(() => { db.email.zpravy[1].precteno = true; ulozit(); return ulozitHned(); });
  await p.evaluate(() => { delete db.email.zpravy[1].precteno; ulozit(); return ulozitHned(); });
  await ulozeno(p);
  ok(!ztratit && !zapisy[zapisy.length - 1].bez && stavNaDisku(dir).email.zpravy[1].precteno === undefined, 'po ztracene odpovedi se posle cely stav, i kdyz se zprava vratila do puvodni podoby');
  await p.unroute('**/api/data');

  // sluzba odmitne zapis bez zprav, kdyz nevi, ke ktere revizi patri; rozhrani je pak posle samo
  const stav = stavNaDisku(dir), bez = JSON.stringify(vynech(stav));
  const kod = async (hl) => (await pozadavek('/api/data', { method: 'PUT', body: bez, headers: { 'X-Agenda-Zpravy': 'beze-zmeny', ...hl } })).stav;
  rovno([await kod({}), await kod({ 'X-Agenda-Revize': 'cizi' })], [428, 409], 'bez revize nebo s cizi revizi se zapis bez zprav neprovede');
  rovno(idZprav(stavNaDisku(dir)), ['e1', 'e2', '100'], 'odmitnuty zapis data nezmenil');
  await p.route('**/api/data', async (r) => (r.request().headers()['x-agenda-zpravy'] ? r.fulfill({ status: 428, body: '' }) : r.continue()));
  await zmen('Čtyři');
  rovno([zapisy.slice(-2).map((z) => z.bez), stavNaDisku(dir).obec.nazev], [[true, false], 'Čtyři'], 'odmitnuty zapis bez zprav se hned zopakuje cely');
  await p.unroute('**/api/data');

  // starsi sluzba (po aktualizaci souboru jeste bezi) by vynechane zpravy smazala: dostane vzdy cely stav
  ok((await pozadavek('/api/data', { method: 'PUT', body: bez })).stav === 400 && idZprav(stavNaDisku(dir)).length === 3, 'stav s vynechanymi zpravami bez ohlaseni sluzba odmitne');
  const starsi = await stranka({ cekat: false });
  await starsi.route('**/api/data', async (r) => { const o = await r.fetch(), hl = { ...o.headers() }; delete hl['x-agenda-umi']; await r.fulfill({ response: o, headers: hl }); });
  await starsi.reload(); await starsi.waitForSelector('nav button');
  const uStarsi = [];
  starsi.on('request', (r) => { if (r.method() === 'PUT') uStarsi.push(!!r.headers()['x-agenda-zpravy']); });
  for (const n of ['Pět', 'Čtyři']) { await starsi.evaluate((x) => { db.obec.nazev = x; ulozit(); return ulozitHned(); }, n); }
  ok(uStarsi.length >= 2 && !uStarsi.includes(true), 'sluzbe, ktera to neohlasi, se zpravy posilaji vzdy', uStarsi);
  await starsi.close();

  // druhe okno: zmena zpravy jinde se neprepise
  const druhe = await stranka();
  await druhe.evaluate(() => { db.datovka.zpravy[0].precteno = true; ulozit(); });
  await ulozeno(druhe);
  await p.evaluate(() => { db.obec.nazev = 'Z prvního okna'; ulozit(); return ulozitHned(); });
  ok(await p.isVisible('#neulozeno button[data-act=data-nacist-znovu]') && stavNaDisku(dir).obec.nazev === 'Čtyři', 'zmenu z jineho okna zapis bez zprav neprepise, rozhodne uzivatel');
  await p.click('button[data-act=data-ponechat]');
  await ulozeno(p);
  rovno([stavNaDisku(dir).obec.nazev, idZprav(stavNaDisku(dir))], ['Z prvního okna', ['e1', 'e2', '100']], 'ulozeni stavu z tohoto okna posle cela data');
}

hlavni(async () => { castUloziste(); await castRozhrani(); });
