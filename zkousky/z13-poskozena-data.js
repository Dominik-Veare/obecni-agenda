// hlavni soubor dat nejde precist: aplikace nic neprepise, nabidne navrat k denni kopii nebo prazdna data;
// data v poradku, ktera nejdou zobrazit, a nedostupna sluzba maji vlastni hlaseni
const fs = require('fs');
const path = require('path');
const { spustServer, novaData, vychozi, data, ok, rovno, stranka, hlavni, pozadavek } = require('./spolecne');
hlavni(async () => {
  console.log('Z13 poskozeny soubor dat');
  const stav = (telefon) => { const d = vychozi(); d.obec.telefon = telefon; return d; };
  const USEKNUTY = JSON.stringify(stav('POSLEDNI STAV'), null, 2).slice(0, 900);   // zapis preruseny v puli
  const dir = novaData('z13', null, {
    'obec.json': USEKNUTY,
    'zalohy/obec-2026-12-01.json': stav('KOPIE Z 1. 12.'),
    'zalohy/obec-2026-12-02.json': stav('KOPIE Z 2. 12.'),
    'zalohy/obec-2026-12-03.json': '{"obec": {"nazev": "Ukázkov',      // i kopie muze byt poskozena
    'zalohy/obec-2026-11-30.json': '{}',                               // citelna, ale nejsou to data aplikace
    'prilohy/dok1/smlouva.txt': 'obsah prilohy',
  });
  const soubor = path.join(dir, 'obec.json');
  await spustServer(dir);
  const hlavnI = () => fs.readFileSync(soubor, 'utf8');
  const odlozene = () => fs.readdirSync(path.join(dir, 'zalohy')).filter((n) => n.startsWith('poskozeny-'));
  const nahrada = (telo, hlavicky = {}) => pozadavek('/api/data/nahrada', { method: 'POST', body: telo, headers: hlavicky });

  // --- sluzba: stav dat a odmitnuti neplatnych pozadavku
  rovno(JSON.parse((await pozadavek('/api/data/stav')).text), { poskozeno: true, kopie: [{ nazev: 'obec-2026-12-02.json', den: '2026-12-02' }, { nazev: 'obec-2026-12-01.json', den: '2026-12-01' }] },
    'sluzba hlasi poskozeny soubor a nabizi jen citelne kopie, od nejnovejsi');
  for (const [telo, popis] of [[{ nazev: '../obec.json' }, 'cesta mimo slozku kopii'], [{ nazev: 'obec-2026-12-03.json' }, 'necitelna kopie'], [{ nazev: 'obec-2026-11-30.json' }, 'kopie bez dat aplikace'], [{ nazev: 'obec-2026-10-10.json' }, 'neexistujici kopie'], [{}, 'bez urceni kopie'], ['nesmysl', 'necitelny pozadavek']]) {
    rovno((await nahrada(telo)).stav, 400, `nahrada dat se odmitne: ${popis}`);
  }
  rovno((await nahrada({ nazev: 'obec-2026-12-02.json' }, { Origin: 'http://zla-stranka.cz' })).stav, 403, 'nahradu dat nemuze vyvolat cizi stranka');
  rovno([hlavnI(), odlozene()], [USEKNUTY, []], 'po odmitnutych pozadavcich je vse, jak bylo');

  // --- rozhrani: hlaseni a nabidka kopii
  let p = await stranka({ cekat: false });
  await p.waitForSelector('#app .card h2');
  rovno(await p.textContent('#app .card h2'), 'Soubor s daty obce nejde přečíst', 'aplikace rekne, ze soubor s daty nejde precist');
  const tlacitka = () => p.$$eval('#app button', (b) => b.map((x) => x.textContent.trim()));
  rovno(await tlacitka(), ['Vrátit stav z 2. 12. 2026', 'Vrátit stav z 1. 12. 2026', 'Založit prázdná data'], 'nabidka: citelne denni kopie od nejnovejsi a prazdna data');
  ok((await p.textContent('#app')).includes('Aplikace do něj nic nezapsala') && (await p.textContent('#app')).includes('Poškozený soubor se nesmaže'), 'vysvetleni, co se stalo a co se stane se souborem');
  rovno(await p.$$eval('nav button', (b) => b.length), 0, 'zalozky se bez dat nenabizeji');
  rovno(await p.evaluate(() => [db, typeof ulozitHned === 'function' && ulozit(), ulozeniCeka]), [null, undefined, true], 'bez nactenych dat neni co ukladat');
  await p.waitForTimeout(700);
  rovno(hlavnI(), USEKNUTY, 'pokus o ulozeni bez nactenych dat soubor nezmenil');
  // odmitnuty dotaz nic neudela
  p.prijmout = false;
  await p.click('button[data-n="obec-2026-12-02.json"]');
  await p.waitForTimeout(300);
  ok(p.dialogy.length === 1 && p.dialogy[0].text.includes('Vrátit data ke stavu z 2. 12. 2026?') && p.dialogy[0].text.includes('Změny zapsané později v něm nebudou'), 'pred navratem ke kopii se aplikace zepta', p.dialogy);
  rovno([hlavnI(), odlozene()], [USEKNUTY, []], 'po odmitnuti dotazu se nic nezmenilo');
  // potvrzeny navrat ke kopii
  p.prijmout = true;
  await p.click('button[data-n="obec-2026-12-02.json"]');
  await p.waitForSelector('nav button', { timeout: 30000 });
  rovno(await p.evaluate(() => db.obec.telefon), 'KOPIE Z 2. 12.', 'po navratu ke kopii se aplikace nacte se stavem z kopie');
  rovno((await data()).obec.telefon, 'KOPIE Z 2. 12.', 'na disku je stav z kopie');
  const odl = odlozene();
  ok(odl.length === 1 && /^poskozeny-\d{4}-\d{2}-\d{2}_\d{6}\.json$/.test(odl[0]) && fs.readFileSync(path.join(dir, 'zalohy', odl[0]), 'utf8') === USEKNUTY, 'poskozeny soubor je odlozeny mezi kopiemi beze zmeny', odl);
  rovno(fs.readFileSync(path.join(dir, 'prilohy', 'dok1', 'smlouva.txt'), 'utf8'), 'obsah prilohy', 'prilohy zustaly na miste');
  rovno(JSON.parse(fs.readFileSync(path.join(dir, 'zalohy', 'obec-2026-12-02.json'), 'utf8')).obec.telefon, 'KOPIE Z 2. 12.', 'pouzita kopie zustala mezi kopiemi');
  // data jsou v poradku: nahrada uz nejde
  rovno(JSON.parse((await pozadavek('/api/data/stav')).text), { poskozeno: false, kopie: [] }, 'sluzba hlasi data v poradku');
  const r = await nahrada({ nazev: 'obec-2026-12-01.json' });
  ok(r.stav === 400 && r.text.includes('v pořádku'), 'zdrava data nahradit nejde', r);
  rovno((await nahrada({ prazdna: true })).stav, 400, 'zdrava data nejde nahradit ani prazdnymi');
  rovno((await data()).obec.telefon, 'KOPIE Z 2. 12.', 'data zustala');
  // bezna prace po navratu
  await p.click('nav button[data-tab=obec]');
  await p.fill('input[data-path="obec.telefon"]', 'PO NAVRATU');
  await p.waitForFunction(() => document.querySelector('#stav-ulozeni').textContent === 'Uloženo' && !ulozeniCeka, null, { timeout: 8000 });
  rovno((await data()).obec.telefon, 'PO NAVRATU', 'po navratu ke kopii jde normalne pracovat a ukladat');
  rovno(p.chyby.filter((c) => !/Failed to load resource/.test(c)), [], 'zadna neocekavana chyba v konzoli');
  await p.context().close();

  // --- soubor zmizel za behu, zadna citelna kopie: prazdna data
  fs.rmSync(path.join(dir, 'zalohy'), { recursive: true, force: true });
  fs.rmSync(soubor);
  rovno(JSON.parse((await pozadavek('/api/data/stav')).text), { poskozeno: true, kopie: [] }, 'chybejici soubor bez kopii: sluzba to hlasi');
  p = await stranka({ cekat: false });
  await p.waitForSelector('#app .card h2');
  rovno([await p.textContent('#app .card h2'), await p.$$eval('#app button', (b) => b.map((x) => x.textContent.trim()))], ['Soubor s daty obce nejde přečíst', ['Založit prázdná data']], 'bez kopii se nabidnou jen prazdna data');
  ok((await p.textContent('#app')).includes('Žádná denní kopie dat není k dispozici') && (await p.textContent('#app')).includes('zálohu potom obnovte v záložce Nastavení'), 'vysvetleni, jak se k datum vratit pres uplnou zalohu');
  await p.click('button[data-act=data-nahrada]');
  await p.waitForSelector('nav button', { timeout: 30000 });
  rovno([(await data()).obec.nazev, (await data()).zasedani.length], ['', 0], 'prazdna data: aplikace se nacte s vychozim stavem');
  ok(p.dialogy.some((x) => x.text.startsWith('Založit prázdná data?')), 'pred zalozenim prazdnych dat se aplikace zepta');
  await p.context().close();

  // --- citelny soubor, ktery neni stavem aplikace
  fs.writeFileSync(soubor, '{}');
  p = await stranka({ cekat: false });
  await p.waitForSelector('#app .card h2');
  rovno(await p.textContent('#app .card h2'), 'Soubor s daty obce nejde přečíst', 'soubor bez dat aplikace se nebere jako prazdna obec');
  rovno(await p.evaluate(() => db), null, 'data se z nej nenactou');
  await p.context().close();
  fs.writeFileSync(soubor, JSON.stringify(stav('ZDRAVA DATA')));

  // --- data v poradku, ale aplikace je neumi zpracovat: jine hlaseni, nic se neuklada
  p = await stranka({ cekat: false });
  let zapisu = 0;
  await p.route('**/api/data', (x) => { if (x.request().method() === 'PUT') { zapisu += 1; return x.continue(); } return x.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ obec: { nazev: 'X' }, zasedani: [null] }) }); });
  await p.reload();
  await p.waitForSelector('#app .card h2');
  rovno(await p.textContent('#app .card h2'), 'Data se nepodařilo zpracovat', 'data, ktera aplikace neumi zpracovat: vlastni hlaseni');
  ok((await p.textContent('#app')).includes('aplikace do nich nic nezapsala'), 'hlaseni rika, ze data na disku zustala');
  rovno([await p.$$eval('#app button', (b) => b.length), await p.$$eval('nav button', (b) => b.length)], [0, 0], 'nahrada dat ani zalozky se v tomto pripade nenabizeji');
  await p.evaluate(() => { ulozit(); return ulozitHned(); });
  await p.waitForTimeout(700);
  rovno([zapisu, (await data()).obec.telefon], [0, 'ZDRAVA DATA'], 'napul zpracovana data se nezapisou');
  await p.context().close();

  // --- chyba jen v zobrazeni uvodni stranky: ostatni zalozky funguji a ukladani take
  p = await stranka({ cekat: false });
  await p.addInitScript(() => { window.addEventListener('DOMContentLoaded', () => { window.vPrehled = () => { throw new Error('zkusebni chyba prehledu'); }; }, true); });
  await p.reload();
  await p.waitForSelector('#app .card h2');
  rovno(await p.textContent('#app .card h2'), 'Úvodní stránku se nepodařilo zobrazit', 'chyba v zobrazeni uvodni stranky: vlastni hlaseni');
  ok((await p.textContent('#app')).includes('zkusebni chyba prehledu') && (await p.textContent('#app')).includes('Ostatní záložky můžete používat dál'), 'hlaseni uvadi chybu a rika, ze ostatni zalozky funguji');
  rovno(await p.$$eval('nav button', (b) => b.length), 15, 'zalozky zustaly k dispozici');
  await p.click('nav button[data-tab=obec]');
  await p.fill('input[data-path="obec.telefon"]', 'ULOZENO I PO CHYBE PREHLEDU');
  await p.waitForFunction(() => document.querySelector('#stav-ulozeni').textContent === 'Uloženo' && !ulozeniCeka, null, { timeout: 8000 });
  rovno((await data()).obec.telefon, 'ULOZENO I PO CHYBE PREHLEDU', 'v ostatnich zalozkach jde dal pracovat a zmeny se ukladaji');
  await p.context().close();

  // --- sluzba neodpovida
  p = await stranka({ cekat: false });
  await p.route('**/api/data**', (x) => x.abort());
  await p.reload();
  await p.waitForSelector('#app .card h2');
  rovno(await p.textContent('#app .card h2'), 'Aplikaci se nepodařilo načíst', 'nedostupna sluzba: obecne hlaseni');
  ok((await p.textContent('#app')).includes('Zavřete ji a spusťte znovu') && !(await p.$$eval('#app button', (b) => b.length)), 'rada zavrit a spustit znovu, zadna nahrada dat');
});
