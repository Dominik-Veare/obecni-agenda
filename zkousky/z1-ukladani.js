// ukladani: bezne ulozeni, chyba ukladani (pruh, opakovani), odpoved 400, poradi zapisu, ulozitHned
const { PORT, spustServer, novaData, data, ok, rovno, stranka, zalozka, ulozeno, hlavni, pozadavek, cekej } = require('./spolecne');
hlavni(async () => {
  console.log('Z1 ukladani');
  await spustServer(novaData('z1'));
  const p = await stranka();
  await zalozka(p, 'obec');
  rovno(await p.textContent('#stav-ulozeni'), '', 'po startu neni zadny stav ulozeni');
  ok(await p.isHidden('#neulozeno'), 'pruh neulozenych zmen je skryty');

  await p.fill('input[data-path="obec.telefon"]', '111 222 333');
  rovno(await p.textContent('#stav-ulozeni'), 'Ukládám…', 'hned po zmene se ukazuje Ukládám…');
  await ulozeno(p);
  rovno((await data()).obec.telefon, '111 222 333', 'zmena je na disku');
  rovno((await data()).obec.nazevLokal, 'Ukázkové', 'doplnitData doplnila 6. pad nazvu obce a ulozil se');

  // --- vypadek spojeni se serverem
  await p.route('**/api/data', (r) => (r.request().method() === 'PUT' ? r.abort() : r.continue()));
  await p.fill('input[data-path="obec.telefon"]', '999 000 111');
  await p.waitForFunction(() => document.querySelector('#stav-ulozeni').textContent === 'Neuloženo!', null, { timeout: 4000 });
  ok(await p.evaluate(() => document.querySelector('#stav-ulozeni').classList.contains('chyba')), 'stav ulozeni je cerveny (trida chyba)');
  ok(await p.isVisible('#neulozeno'), 'pruh neulozenych zmen je videt');
  const pruh = await p.textContent('#neulozeno');
  ok(/nedaří uložit/.test(pruh) && /nemůže spojit/.test(pruh) && /nezavírejte/.test(pruh), 'pruh rika, co se deje a ze se nema zavirat', pruh);
  rovno((await data()).obec.telefon, '111 222 333', 'na disku je porad stary stav');
  rovno(await p.evaluate(() => ulozitHned()), false, 'ulozitHned() pri vypadku vraci false (okno se nezavre potichu)');
  // dalsi zmena behem vypadku stav chyby neprepise na "Ukladam"
  await p.fill('input[data-path="obec.web"]', 'www.zkouska.cz');
  rovno(await p.textContent('#stav-ulozeni'), 'Neuloženo!', 'dalsi zmena behem vypadku nechava varovani');
  // spojeni se vrati: do 5 s se to zkusi znovu samo
  await p.unroute('**/api/data');
  const t0 = Date.now();
  await ulozeno(p);
  ok(Date.now() - t0 < 7000, `po obnoveni spojeni se ulozilo samo (za ${Date.now() - t0} ms)`);
  ok(await p.isHidden('#neulozeno'), 'pruh po ulozeni zmizel');
  ok(!(await p.evaluate(() => document.querySelector('#stav-ulozeni').classList.contains('chyba'))), 'cervena po ulozeni zmizela');
  const d = await data();
  rovno([d.obec.telefon, d.obec.web], ['999 000 111', 'www.zkouska.cz'], 'obe zmeny z doby vypadku jsou na disku');

  // --- server ulozeni odmitne (400)
  await p.route('**/api/data', (r) => (r.request().method() === 'PUT' ? r.fulfill({ status: 400, body: 'Data se nepodarilo ulozit: zkouska' }) : r.continue()));
  await p.fill('input[data-path="obec.web"]', 'www.druha.cz');
  await p.waitForFunction(() => document.querySelector('#stav-ulozeni').textContent === 'Neuloženo!', null, { timeout: 4000 });
  ok(/zkouska/.test(await p.textContent('#neulozeno')), 'pruh ukazuje duvod od serveru');
  await p.unroute('**/api/data');
  rovno(await p.evaluate(() => ulozitHned()), true, 'ulozitHned() po obnoveni vraci true');
  rovno((await data()).obec.web, 'www.druha.cz', 'zmena je ulozena');

  // --- zapisy jdou po sobe: pomaly starsi zapis nesmi prepsat novejsi
  let poradi = 0;
  await p.route('**/api/data', async (r) => {
    if (r.request().method() !== 'PUT') return r.continue();
    const n = ++poradi;
    if (n === 1) await cekej(900);   // prvni zapis se zdrzi
    await r.continue();
  });
  await p.fill('input[data-path="obec.web"]', 'www.prvni.cz');
  await p.waitForTimeout(450);           // prvni zapis odesel a visi
  await p.fill('input[data-path="obec.web"]', 'www.posledni.cz');
  await ulozeno(p);
  await p.unroute('**/api/data');
  rovno((await data()).obec.web, 'www.posledni.cz', 'po dvou rychlych zmenach je na disku ta posledni');
  rovno(poradi, 2, 'probehly prave dva zapisy');

  // --- server: neplatna data odmitne a soubor zustane
  const pred = (await pozadavek('/api/data')).text;
  rovno((await pozadavek('/api/data', { method: 'PUT', body: '{"a":1}' })).stav, 400, 'PUT neuplnych dat -> 400');
  rovno((await pozadavek('/api/data', { method: 'PUT', body: '{nesmysl' })).stav, 400, 'PUT neplatneho JSON -> 400');
  rovno((await pozadavek('/api/data', { method: 'PUT', body: 'null' })).stav, 400, 'PUT null -> 400');
  rovno((await pozadavek('/api/data')).text, pred, 'data po odmitnutych zapisech beze zmeny');
  rovno((await pozadavek('/api/data', { method: 'PUT', body: pred, headers: { Origin: 'http://zla-stranka.cz' } })).stav, 403, 'PUT z cizi stranky -> 403');
  rovno((await pozadavek('/api/data', { headers: { Host: `zla-stranka.cz:${PORT}` } })).stav, 403, 'cteni dat pres cizi Host -> 403');
  rovno((await pozadavek('/%E0%A4%A')).stav, 400, 'poskozena adresa -> 400');
  rovno((await pozadavek('/api/verze')).stav, 200, 'server po poskozene adrese bezi dal');
  const jine = p.chyby.filter((c) => !/Failed to load resource|ERR_FAILED/.test(c));
  rovno(jine, [], 'zadne neocekavane chyby v konzoli');
});
