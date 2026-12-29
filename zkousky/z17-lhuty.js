// lhuty ve spisech podle druhu podani, zadosti o informace a vyrocni zprava; klik po uprave pole se neztrati
const { spustServer, novaData, vychozi, data, ok, rovno, stranka, zalozka, ulozeno, hlavni } = require('./spolecne');

hlavni(async () => {
  console.log('Z17 lhuty ve spisech a zadosti o informace');
  const pad = (n) => String(n).padStart(2, '0');
  const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const posun = (n) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return iso(d); };
  const cz = (s) => { const [y, m, d] = s.split('-'); return `${+d}. ${+m}. ${y}`; };
  const spis = (id, poradi, den, pole = {}) => ({ id, poradi, rok: 2026, smer: 'doruceny', datum: den, vec: 'Podání ' + poradi, odesilatel: 'Jan Novák', lhuta: '', vyrizeno: '', zpusobVyrizeni: '',
    dokumenty: [{ id: id + 'd', c: 1, smer: 'prijaty', datum: den, zpusob: 'e-mail', kdo: 'Jan Novák', popis: 'Podání', soubory: [] }], protokol: [], ...pole });
  const obec = vychozi();
  obec.posta = { zkratka: '', zaznamy: [
    spis('s1', 1, '2026-11-20'),                                            // patek; +15 = sobota 5. 12. -> pondeli 7. 12.
    spis('s2', 2, '2026-12-09', { spisZnak: '6.1', skart: 'S/3' }),          // +15 = 24. 12., svatky a vikend -> pondeli 28. 12.
    spis('s3', 3, '2026-03-02', { druh: 'info106', vyrizeno: '2026-03-10', vysledek106: 'odmitnuto', odvolani106: true }),
    spis('s4', 4, '2026-04-01', { druh: 'info106', vyrizeno: '2026-04-08', vysledek106: 'castecne', stiznost106: true, zverejneno106: '2026-04-09' }),
    spis('s5', 5, '2025-06-01', { druh: 'info106', rok: 2025 }),
    spis('s6', 6, posun(-12), { druh: 'info106', vyrizeno: posun(-12), vysledek106: 'poskytnuto', lhuta: posun(3) }),
  ] };
  await spustServer(novaData('z17', obec));
  const p = await stranka();
  const zaznam = async (id) => (await data()).posta.zaznamy.find((z) => z.id === id);
  const otevri = async (id) => { await p.evaluate((x) => { view = { tab: 'spisy', prok: 2026, zid: x }; render(); }, id); await p.waitForSelector('select[data-podani]'); };

  // --- zadost o informace: 15 dnu, konec na sobotu se posouva na pondeli
  await otevri('s1');
  await p.selectOption('select[data-podani]', 'info106');
  await ulozeno(p);
  let z = await zaznam('s1');
  rovno([z.druh, z.lhuta], ['info106', '2026-12-07'], 'zadost o informace: lhuta 15 dnu, konec v sobotu se posune na pondeli');
  ok(z.protokol.some((x) => /Lhůta k vyřízení 7\. 12\. 2026 .*§ 14 odst\. 5/.test(x.text)), 'nastaveni lhuty je v jednacim protokolu s odkazem na predpis');
  ok(await p.evaluate(() => /konec připadl na den pracovního klidu/.test(document.querySelector('.podani').innerText)), 'aplikace vysvetli posun na pracovni den');
  await p.waitForFunction(() => !cekaPrekresleni);
  ok(await p.evaluate(() => !document.querySelector('button[data-act=podani-lhuta]')), 'kdyz lhuta souhlasi, tlacitko pro zapis se nenabizi');
  // prodlouzeni o 10 dni se jen navrhne, zapise ho uzivatel
  await p.check('.podani input[data-path$=".prodlouzeno"]');
  await p.waitForSelector('button[data-act=podani-lhuta]');
  rovno((await zaznam('s1')).lhuta, '2026-12-07', 'prodlouzeni lhutu samo neprepise');
  await p.click('button[data-act=podani-lhuta]');
  await ulozeno(p);
  rovno((await zaznam('s1')).lhuta, '2026-12-17', 'po zapsani je lhuta delsi o 10 dni od posunute zakladni lhuty');
  // doplneni zadosti: lhuta bezi od noveho dne
  await p.fill('.podani input[data-path$=".lhutaOd"]', '2026-12-01');
  await p.dispatchEvent('.podani input[data-path$=".lhutaOd"]', 'change');
  await p.waitForFunction(() => document.querySelector('.podani').innerText.includes('28. 12. 2026'));
  ok(true, 'po doplneni zadosti se lhuta pocita od noveho dne (1. 12. + 25 dni = 26. 12., sobota a svatek -> 28. 12.)');
  ok(await p.evaluate(() => /Lhůta ve spisu|vychází/.test(document.querySelector('.podani').innerText)), 'panel ukazuje navrzenou lhutu');

  // --- konec lhuty na Stedry den
  await otevri('s2');
  await p.selectOption('select[data-podani]', 'info106');
  await ulozeno(p);
  rovno((await zaznam('s2')).lhuta, '2026-12-28', 'konec lhuty na Stedry den se posune za svatky a vikend');
  // jine druhy: stiznost 60 dnu, petice 30 dnu; existujici lhuta se sama neprepisuje
  await p.selectOption('select[data-podani]', 'stiznost');
  await ulozeno(p);
  rovno((await zaznam('s2')).lhuta, '2026-12-28', 'zmena druhu podani uz zapsanou lhutu sama nemeni');
  ok(await p.evaluate(() => document.querySelector('.podani').innerText.includes('8. 2. 2027') && document.querySelector('.podani').innerText.includes('§ 175')), 'stiznost: navrh 60 dnu a odkaz na spravni rad');
  await p.click('button[data-act=podani-lhuta]');
  await ulozeno(p);
  rovno((await zaznam('s2')).lhuta, '2027-02-08', 'lhutu stiznosti zapise uzivatel tlacitkem');
  await p.selectOption('select[data-podani]', 'petice');
  await p.waitForFunction(() => document.querySelector('.podani').innerText.includes('8. 1. 2027'));
  ok(true, 'petice: 30 dnu');
  await p.selectOption('select[data-podani]', '');
  await ulozeno(p);
  ok(await p.evaluate(() => !document.querySelector('.podani')), 'bezne podani nema zadny navrh lhuty');
  rovno((await zaznam('s2')).lhuta, '2027-02-08', 'a lhuta ve spisu zustava');

  // --- klik po uprave pole se neztrati (drive se po zmene pole prvni klik na tlacitko i do dalsiho pole ztratil)
  await otevri('s2');
  await p.click('input[data-path$=".vec"]');
  await p.keyboard.type(' doplněno');
  let b = await p.locator('input[data-path$=".vyrizuje"]').boundingBox();
  await p.mouse.click(b.x + 20, b.y + b.height / 2);
  await p.keyboard.type('Starosta');
  rovno(await p.evaluate(() => document.activeElement.dataset.path || ''), 'posta.zaznamy.1.vyrizuje', 'po uprave pole zustane kurzor v poli, do ktereho uzivatel klikl');
  await p.waitForFunction(() => !cekaPrekresleni);
  b = await p.locator('button[data-act=posta-vyridit]').boundingBox();
  await p.mouse.click(b.x + 10, b.y + b.height / 2);
  await ulozeno(p);
  z = await zaznam('s2');
  rovno([z.vec, z.vyrizuje, !!z.vyrizeno], ['Podání 2 doplněno', 'Starosta', true], 'text z obou poli je ulozen a klik na tlacitko hned po psani se provedl');

  // --- poskytnuta informace: zverejnit do 15 dnu (posunuto na pracovni den) Den je blizko, aby se i po posunu pres svatky vesel do 7 dni, ktere ukazuje Prehled.
  await otevri('s6');
  const zverDen = await p.evaluate(() => posunNaPracovni(plusDny(dnes(), 3)));
  ok(await p.evaluate((d) => document.querySelector('.podani ul.hlidky').innerText.includes(`zveřejněte na webu do ${d}`), cz(zverDen)), 'u poskytnute informace se hlida zverejneni do 15 dnu (posun na pracovni den)');
  await zalozka(p, 'prehled');
  ok(await p.evaluate(() => /Zveřejnit na webu informaci poskytnutou pod č\. j\. 6\/2026/.test(document.querySelector('#app').innerText)), 'zverejneni je na Prehledu');
  await p.evaluate((d) => { view = { tab: 'kalendar', kal: 'mesic', mesic: d.slice(0, 7), den: d }; render(); }, zverDen);
  ok(await p.evaluate(() => document.querySelector('.panel').innerText.includes('Zveřejnit informaci poskytnutou pod č. j. 6/2026')), 'a v kalendari');
  await p.click('.panel button[data-act=posta-otevrit][data-id=s6]');
  await p.waitForSelector('.podani input[data-path$=".zverejneno106"]');
  await p.fill('.podani input[data-path$=".zverejneno106"]', posun(0));
  await p.dispatchEvent('.podani input[data-path$=".zverejneno106"]', 'change');
  await ulozeno(p);
  await zalozka(p, 'prehled');
  ok(await p.evaluate(() => !/Zveřejnit na webu informaci/.test(document.querySelector('#app').innerText)), 'po vyplneni data zverejneni upozorneni zmizi');

  // --- vyrocni zprava
  await p.evaluate(() => { view = { tab: 'spisy', prok: 2026 }; render(); });
  await p.waitForSelector('#karta-106');
  let text = await p.evaluate(() => document.querySelector('#karta-106').innerText);
  ok(/Podáno 4, odmítnuto zcela nebo zčásti 2,\s+odvolání 1, stížností podle § 16a 1, nevyřízeno 1/.test(text), 'karta scita zadosti roku 2026', text);
  await p.click('button[data-act=zprava106-texty]');
  await p.fill('textarea[data-z106=stiznosti]', 'Stížnost na výši úhrady, vyřízena snížením úhrady.');
  await ulozeno(p);
  rovno((await data()).posta.zprava106['2026'].stiznosti, 'Stížnost na výši úhrady, vyřízena snížením úhrady.', 'doplnujici text se uklada k roku');
  await p.click('button[data-act=zprava106]');
  text = await p.evaluate(() => document.querySelector('#doc').innerText.replace(/\s+/g, ' '));
  ok(text.includes('Výroční zpráva o činnosti v oblasti poskytování informací za rok 2026') && text.includes('§ 18 odst. 1 zákona č. 106/1999 Sb.'), 'vyrocni zprava ma nadpis a odkaz na zakon');
  ok(/Počet podaných žádostí o informace 4/.test(text) && /rozhodnutí o odmítnutí žádosti 2/.test(text) && /odvolání proti rozhodnutí 1/.test(text), 'pocty zadosti, odmitnuti a odvolani', text);
  ok(text.includes('Stížnost na výši úhrady') && text.includes('Žádný rozsudek nebyl vydán.') && text.includes('Žádná výhradní licence nebyla poskytnuta.'), 'doplnujici texty a vychozi zneni prazdnych casti');
  await p.click('button[data-act=dok-zpet]');
  // rok bez zadosti: zprava s nulami
  await p.click('button[data-act=posta-rok][data-o="-1"]');
  text = await p.evaluate(() => document.querySelector('#karta-106').innerText);
  ok(/Podáno 1,/.test(text), 'rok 2025 pocita jen sve zadosti');
  rovno(p.chyby, [], 'bez chyb v konzoli');
});
