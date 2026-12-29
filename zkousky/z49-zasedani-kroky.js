// detail zasedani (kroky jako navigace, body vlevo, vybrany bod vpravo) a usneseni po castech
const { spustServer, novaData, vychozi, data, ok, rovno, stranka, zalozka, krokZasedani, bodZasedani, ulozeno, prekresleno, vypln, hlavni } = require('./spolecne');
const den = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString('sv'); };
hlavni(async () => {
  console.log('Z49 zasedani: kroky, body, usneseni po castech');
  const d = vychozi();
  d.zastupitele = Array.from({ length: 5 }, (_, i) => ({ id: 'c' + i, jmeno: 'Člen ' + i, funkce: 'člen zastupitelstva' }));
  const usn = (id, pro = 5) => ({ id, nadpis: '', text: '', navrh: `Zastupitelstvo schvaluje ${id}.`, pro, proti: 0, zdrzel: 0 });
  const zas = (o) => ({ cas: '18:00', misto: 'Obecní úřad', pritomni: d.zastupitele.map((c) => c.id), omluveni: [], body: [], ...o });
  d.zasedani = [
    zas({ id: 'z1', cislo: 1, datum: den(-40), probehlo: true, zapisHotov: true, zverejneno: true, body: [{ id: 'bx', nazev: 'Mnoho usnesení', rozprava: '', usneseni: Array.from({ length: 60 }, (_, i) => usn('m' + i)) }] }),
    zas({ id: 'z2', cislo: 2, datum: den(-3), probehlo: true, body: [{ id: 'b1', nazev: 'Zahájení', rozprava: 'Začátek.', usneseni: [usn('u1')] }, { id: 'b2', nazev: 'Rozpočet', rozprava: '', usneseni: [usn('u2', 0)] }, { id: 'b3', nazev: 'Závěr', rozprava: '', usneseni: [] }] }),
    zas({ id: 'z3', cislo: 3, datum: den(30), body: [{ id: 'b9', nazev: 'Zahájení', rozprava: '', usneseni: [] }] })];
  await spustServer(novaData('z49', d));
  const p = await stranka();
  const otevri = async (id) => { await zalozka(p, 'zasedani'); await p.click(`tr[data-act=otevrit][data-id=${id}]`); await p.waitForSelector('.zas-kroky'); };
  const krok = () => p.$eval('.zas-kroky button[aria-current=step] b', (b) => b.lastChild.textContent);
  const typy = () => p.$$eval('.zas-krok [data-act=dokument]', (b) => b.map((x) => x.dataset.typ));

  // --- otevre se krok, ktery je na rade
  await otevri('z3');
  rovno(await krok(), 'Pozvánka', 'pripravovane zasedani se otevre na pozvance');
  await otevri('z2');
  rovno(await krok(), 'Zápis', 'probehle zasedani bez podpisu se otevre na zapisu');
  // --- kazdy krok ma jen svoje dokumenty
  const podle = [];
  for (let i = 0; i < 6; i++) { await krokZasedani(p, i); podle.push(await typy()); }
  rovno(podle, [[], ['pozvanka'], [], ['listina'], ['usneseni', 'zapis'], ['usneseni-web', 'zapis-web']], 'kazdy krok nabizi jen svoje dokumenty');
  // --- zapis se porizuje do 15 dnu (§ 95 odst. 2 zakona o obcich), vsude stejne
  const cz = (s) => { const [y, m, dd] = s.split('-'); return `${+dd}. ${+m}. ${y}`; };
  await krokZasedani(p, 4);
  ok((await p.textContent('.zas-krok')).includes(`Pořídit do ${cz(den(12))}.`), 'krok Zapis ukazuje lhutu 15 dnu od zasedani');
  rovno(await p.evaluate(() => [polozkyPrehledu({ terminyDni: 30, skryte: [] }).some((x) => JSON.stringify(x).includes(`pořídit a podepsat do ${fmt(plusDny(db.zasedani[1].datum, 15))}`)),
    kalendarPolozky(db.zasedani[1].datum, plusDny(db.zasedani[1].datum, 30)).some((x) => JSON.stringify(x).includes('Zápis je třeba pořídit do 15 dnů'))]), [true, true], 'stejnou lhutu ma Prehled i kalendar');
  await p.check('input[data-path="zasedani.1.zapisHotov"]');
  await prekresleno(p); await ulozeno(p);
  rovno([await krok(), await p.$$eval('.zas-kroky button.ok', (b) => b.length)], ['Zápis', 3], 'zaskrtnuti hotoveho kroku ho oznaci a krok zustane otevreny');

  // --- body vlevo, vybrany vpravo
  rovno(await p.$$eval('.zas-body li', (l) => l.map((x) => (x.querySelector('.tag') || {}).textContent || '')), ['schváleno', 'chybí hlasy', ''], 'seznam bodu ukazuje vysledek hlasovani');
  rovno(await p.$$eval('.bod', (b) => b.length), 1, 'vpravo je jen vybrany bod');
  await bodZasedani(p, 1);
  await vypln(p, 'textarea[data-path="zasedani.1.body.1.rozprava"]', 'Projednáno.');
  await p.click('button[data-act=vsichni-pro]');
  await ulozeno(p);
  const z = (await data()).zasedani[1];
  rovno([z.body[1].rozprava, z.body[1].usneseni[0].pro, z.body[0].rozprava], ['Projednáno.', 5, 'Začátek.'], 'prubeh a hlasovani se zapisou k vybranemu bodu, ostatni zustanou');
  await p.click('button[data-act=bod-nahoru]');
  rovno(await p.$eval('.zas-body button.on', (b) => b.textContent.includes('Rozpočet') && b.textContent.startsWith('1')), true, 'pri posunu zustava vybrany stejny bod');
  await p.click('.zas-body button[data-act=bod-pridat]');
  rovno(await p.inputValue('.bod-head input'), '', 'novy bod se rovnou otevre');
  await p.click('button[data-act=bod-smazat]');
  rovno([await p.locator('.zas-body li').count(), await p.inputValue('.bod-head input')], [3, 'Závěr'], 'po smazani se vybere sousedni bod');

  // --- udaje zasedani a nove zasedani
  ok(!(await p.$('#zas-udaje')), 'cislo, datum a misto jsou sbalene');
  await p.click('button[data-act=zas-udaje]');
  ok(await p.isVisible('#zas-udaje input[data-path="zasedani.1.misto"]'), 'Upravit udaje je rozbali');

  // --- usneseni po castech a skok na bod
  await zalozka(p, 'usneseni');
  rovno([await p.locator('#app tr.click').count(), (await p.textContent('button[data-act=uv-dalsi]')).trim()], [50, 'Zobrazit další (12)'], 'usneseni se ukazuji po padesati');
  await p.click('button[data-act=uv-dalsi]');
  rovno([await p.locator('#app tr.click').count(), await p.locator('button[data-act=uv-dalsi]').count()], [62, 0], 'Zobrazit dalsi ukaze zbytek');
  await p.click('#app tr.click[data-cil=u2]');
  await p.waitForSelector('#u-u2');
  ok((await p.$eval('.zas-body button.on', (b) => b.textContent)).includes('Rozpočet'), 'usneseni z prehledu otevre svuj bod');

  // --- male okno se nerozjede do sirky
  await p.setViewportSize({ width: 980, height: 640 });
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.querySelector('#app').scrollWidth <= document.querySelector('#app').clientWidth + 1), 'v malem okne nic nepretece');
  rovno(p.chyby, [], 'zadna chyba v konzoli');
});
