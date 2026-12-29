// poplatky prevodem: variabilni symbol a domacnost, IBAN a QR platba, platebni udaje, nacteni vypisu z banky a sparovani plateb
const { spustServer, novaData, vychozi, data, ok, rovno, stranka, zalozka, ulozeno, prekresleno, vypln, hlavni } = require('./spolecne');

hlavni(async () => {
  console.log('Z21 platby prevodem, QR platba a vypis z banky');
  const rok = new Date().getFullYear();
  const obec = vychozi();
  const osoba = (id, jmeno, adresa, dalsi = {}) => ({ id, jmeno, adresa, typ: 'osoba', mesice: {}, osvobozen: false, duvod: '', psi: 0, psiOsvobozen: false, poznamka: '', ...dalsi });
  obec.poplatky = { odpady: { sazba: 600, splatky: ['03-31', '06-30'] }, psi: { sazba1: 70, sazba2: 100, splatnost: '03-31' }, ucet: '19-2000145398/0800', platby: [],
    poplatnici: [osoba('jan', 'Jan Novák', 'Ukázková 12', { psi: 1 }), osoba('marie', 'Marie Nováková', 'Ukázková 12'), osoba('petr', 'Petr Svoboda', 'Ukázková 5'),
      osoba('eva', 'Eva Malá', 'Ukázková 7', { vs: '777' }), osoba('karel', 'Karel Chata', 'Praha, Dlouhá ulice', { typ: 'nemovitost' })] };
  await spustServer(novaData('z21', obec));
  const p = await stranka();
  const cisty = (t) => t.replace(/ /g, ' ');
  const text = async (sel) => cisty(await p.evaluate((s) => document.querySelector(s)?.innerText || '', sel));
  const platby = async () => (await data()).poplatky.platby;

  // --- cislo uctu, IBAN, retezec platby a QR kod
  await zalozka(p, 'poplatky');
  rovno(await p.evaluate(() => [ibanUctu('19-2000145399/0800'), ibanUctu('2000145399/0800'), ibanUctu('19-2000145398/0800'), ibanUctu('CZ65 0800 0000 1920 0014 5399'), ibanUctu('CZ6608000000192000145399'), ibanUctu('abc')]),
    ['CZ6508000000192000145399', 'CZ7908000000002000145399', '', 'CZ6508000000192000145399', '', ''], 'cislo uctu se prevede na IBAN, chybne cislo se odmitne');
  const SPD = 'SPD*1.0*ACC:CZ6508000000192000145399*AM:1270.00*CC:CZK*MSG:POPLATKY 2026 UKAZKOVA 12*X-VS:12';
  rovno(await p.evaluate(() => spayd({ iban: 'CZ6508000000192000145399', castka: 1270, vs: '12', zprava: 'Poplatky 2026 * Ukázková 12' })), SPD, 'retezec QR platby: bez diakritiky a bez hvezdicek v textu');
  // otisk matice overene ctecim programem; hlida, ze se kodovani nezmeni
  const qr = await p.evaluate(async (t) => {
    const m = qrMatice(t), s = m.map((r) => r.map((b) => (b ? 1 : 0)).join('')).join('\n');
    const h = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(s));
    return [m.length, [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join(''), qrMatice('x'.repeat(214)), qrMatice('x'.repeat(213)).length];
  }, SPD);
  rovno(qr, [41, '36a9222539be3b47bf8ec5b1c3b1525d34c21f0a', null, 57], 'QR kod: overena matice, nejdelsi text 213 bajtu');
  await p.click('button[data-act=pop-panel][data-p=sazby]');
  ok((await text('#ucet-chyba')).includes('Číslo účtu není platné'), 'preklep v cisle uctu se ohlasi');
  await vypln(p, 'input[data-path="obec.ucet"]', '19-2000145399/0800');
  ok(!(await p.$('#ucet-chyba')), 'platne cislo uctu je bez upozorneni');

  // --- variabilni symbol a domacnost
  await p.click('tr[data-id=jan]');
  rovno([await p.getAttribute('aside input[data-path$=".vs"]', 'placeholder'), await text('#pop-domacnost')], ['12 (číslo z adresy)', 'Stejný symbol: Marie Nováková. Platba z výpisu se mezi ně rozdělí.'], 'vychozi symbol je cislo z adresy a spojuje domacnost');
  await p.click('aside button[data-act=pop-platebni]');
  let dok = cisty(await p.evaluate(() => document.querySelector('#doc').innerText.replace(/\s+/g, ' ')));
  ok(dok.includes(`Místní poplatky na rok ${rok}`) && dok.includes('Poplatníci: Jan Novák, Marie Nováková') && dok.includes('Variabilní symbol: 12') && dok.includes('Částka: 1 270 Kč') && dok.includes('Číslo účtu: 19-2000145399/0800') && dok.includes('není platebním výměrem'),
    'platebni udaje domacnosti: oba poplatnici, symbol, castka', dok);
  rovno(await p.evaluate(() => { const i = document.querySelector('#doc img.qr'); return [i.src.startsWith('data:image/png;base64,'), i.naturalWidth, i.width]; }), [true, (41 + 8) * 8, 150], 'v dokumentu je QR kod jako obrazek');
  await p.click('button[data-act=dok-zpet]');
  await p.click('button[data-act=pop-panel][data-p=dokumenty]');
  await p.click('button[data-act=pop-platebni][data-vse]');
  rovno(await p.evaluate(() => [document.querySelectorAll('#doc h1').length, document.querySelectorAll('#doc img.qr').length]), [4, 4], 'hromadne: stranka s QR kodem pro kazdou dluzici domacnost');
  await p.click('button[data-act=dok-zpet]');

  // --- vypis z banky: soubor ve Windows-1250 s uvodnimi radky, vydajem a zaverecnym radkem
  const cp1250 = (s) => Buffer.from([...s].map((c) => ({ 'Ž': 0x8e, 'Ř': 0xd8, 'í': 0xed, 'á': 0xe1, 'é': 0xe9, 'č': 0xe8, 'ě': 0xec, 'ů': 0xf9, 'ž': 0x9e, 'š': 0x9a, 'ř': 0xf8, 'ý': 0xfd, 'ú': 0xfa, 'ó': 0xf3, 'Č': 0xc8 }[c] || c.charCodeAt(0))));
  const vypis = `Výpis z účtu;19-2000145399/0800\r\nObdobí;01.03.${rok} - 31.03.${rok}\r\n\r\nDatum zaúčtování;Datum valuty;Částka;Měna;Variabilní symbol;Název protiúčtu;Zpráva pro příjemce;ID transakce\r\n`
    + `05.03.${rok};05.03.${rok};"1 270,00";CZK;0000000012;Novák Jan;poplatky;T1\r\n06.03.${rok};06.03.${rok};300,00;CZK;5;Svoboda Petr;první splátka;T2\r\n07.03.${rok};07.03.${rok};-1500,00;CZK;;ČEZ;záloha;T3\r\n`
    + `08.03.${rok};08.03.${rok};700,00;CZK;777;Malá Eva;odpady;T4\r\n09.03.${rok};09.03.${rok};600,00;CZK;;Chata Karel;chata;T5\r\n10.03.${rok};10.03.${rok};250,00;CZK;99;Někdo;nájem;T6\r\nKonečný zůstatek;;;;;;;\r\n`;
  const nacti = async () => {
    await p.click('button[data-act=vypis-otevrit]');
    await p.setInputFiles('#vyp-soubor', { name: 'vypis.csv', mimeType: 'text/csv', buffer: cp1250(vypis) });
    await p.waitForFunction(() => document.querySelector('.import').textContent.includes('Načteno ze souboru vypis.csv.'));
  };
  const radky = async () => (await p.$$eval('#vyp-tabulka tr', (r) => r.slice(1).map((tr) => [...tr.children].slice(1).map((td) => ((td.querySelector('select') ? '[výběr] ' : '') + [...td.childNodes].filter((n) => n.nodeName !== 'SELECT').map((n) => n.textContent).join(' ')).replace(/\s+/g, ' ').trim())))).map((r) => r.map(cisty));
  const tlacitko = async () => [cisty((await p.textContent('button[data-act=vypis-zapsat]')).trim()), await p.isDisabled('button[data-act=vypis-zapsat]')];
  await nacti();
  rovno(await p.$$eval('select[data-act-change=vyp-mapa]', (r) => r.map((x) => x.value)), ['datum', 'nic', 'castka', 'nic', 'vs', 'protiucet', 'zprava', 'id'], 'sloupce vypisu podle zahlavi za uvodnimi radky');
  rovno(await radky(), [
    [`5. 3. ${rok}`, '1 270 Kč', '12', 'Novák Jan · poplatky', 'Jan Novák: odpady 600 Kč Jan Novák: psi 70 Kč Marie Nováková: odpady 600 Kč'],
    [`6. 3. ${rok}`, '300 Kč', '5', 'Svoboda Petr · první splátka', 'Petr Svoboda: odpady 300 Kč'],
    [`8. 3. ${rok}`, '700 Kč', '777', 'Malá Eva · odpady', 'Eva Malá: odpady 600 Kč přeplatek 100 Kč se nezapíše'],
    [`9. 3. ${rok}`, '600 Kč', '—', 'Chata Karel · chata', '[výběr]'],
    [`10. 3. ${rok}`, '250 Kč', '99', 'Někdo · nájem', '[výběr]'],
  ], 'platby se sparuji podle symbolu, rozdeli v domacnosti, preplatek se nezapise');
  ok((await text('.import')).includes('1 výdaj přeskočen, 1 řádek bez data nebo částky'), 'vydaje a necitelne radky se preskoci', await text('.import'));
  rovno(await tlacitko(), ['Zapsat 3 platby (2 170 Kč)', false], 'tlacitko rika, kolik se zapise');
  // platba bez symbolu se priradi rucne
  await p.selectOption(`select[data-k^="${rok}-03-09"]`, 'karel');
  await prekresleno(p);
  rovno([(await radky())[3][4], await tlacitko()], ['[výběr] Karel Chata: odpady 600 Kč', ['Zapsat 4 platby (2 770 Kč)', false]], 'rucne prirazena platba');
  await p.uncheck(`input[data-k^="${rok}-03-06"]`);
  await prekresleno(p);
  rovno(await tlacitko(), ['Zapsat 3 platby (2 470 Kč)', false], 'odskrtnuta platba se nezapise');
  await p.check(`input[data-k^="${rok}-03-06"]`);
  await prekresleno(p);
  rovno((await platby()).length, 0, 'pred potvrzenim neni nic zapsano');
  await p.click('button[data-act=vypis-zapsat]');
  await ulozeno(p);
  let pl = await platby();
  rovno(pl.map((x) => [x.poplatnik, x.druh, x.castka, x.datum, x.zpusob, x.cislo, x.rok]), [
    ['jan', 'odpady', 600, `${rok}-03-05`, 'převodem', `${rok}/001`, rok], ['jan', 'psi', 70, `${rok}-03-05`, 'převodem', `${rok}/002`, rok], ['marie', 'odpady', 600, `${rok}-03-05`, 'převodem', `${rok}/003`, rok],
    ['petr', 'odpady', 300, `${rok}-03-06`, 'převodem', `${rok}/004`, rok], ['eva', 'odpady', 600, `${rok}-03-08`, 'převodem', `${rok}/005`, rok], ['karel', 'odpady', 600, `${rok}-03-09`, 'převodem', `${rok}/006`, rok],
  ], 'platby z vypisu jsou zapsane s doklady v rade');
  ok(pl.every((x) => x.vypis) && pl[0].vypis === pl[2].vypis && pl[0].vypis !== pl[3].vypis, 'platby nesou klic pohybu z vypisu');
  ok((await text('#vyp-hotovo')).includes(`Z výpisu zapsáno 6 plateb za rok ${rok}, celkem 2 770 Kč.`), 'hlaseni o zapsani', await text('#vyp-hotovo'));
  ok((await text('tr[data-id=jan]')).includes('zaplaceno') && (await text('tr[data-id=petr]')).includes('300 Kč'), 'seznam poplatniku ukazuje zaplaceno');

  // --- stejny vypis podruhe: nic se nezapise dvakrat
  await nacti();
  rovno([(await radky()).map((r) => r[4]), await tlacitko()], [['už zapsáno', 'už zapsáno', 'už zapsáno', 'už zapsáno', '[výběr]'], ['Zapsat 0 plateb (0 Kč)', true]], 'opakovane nacteny vypis nenabidne zadnou platbu');

  // --- vlozeny text s carkami, jinym tvarem data a dvema stejnymi pohyby
  await vypln(p, '#vyp-text', `Datum,Objem,VS,Zpráva\n${rok}-06-10,300.00,5,druhá splátka\n${rok}-06-10,300.00,5,druhá splátka`);
  rovno([await p.$$eval('select[data-act-change=vyp-mapa]', (r) => r.map((x) => x.value)), (await radky()).map((r) => r[4]), await tlacitko()],
    [['datum', 'castka', 'vs', 'zprava'], ['Petr Svoboda: odpady 300 Kč', `za rok ${rok} už je zaplaceno, 300 Kč se nezapíše`], ['Zapsat 1 platbu (300 Kč)', false]], 'dva stejne pohyby: druhy uz nema co uhradit');
  await p.click('button[data-act=vypis-zapsat]');
  await ulozeno(p);
  pl = await platby();
  rovno([pl.length, pl[6].poplatnik, pl[6].castka, pl[6].cislo], [7, 'petr', 300, `${rok}/007`], 'druha splatka zapsana jednou');

  // --- vypis bez rozpoznatelneho zahlavi
  await p.click('button[data-act=vypis-otevrit]');
  await vypln(p, '#vyp-text', `1.4.${rok};500;99`);
  ok((await text('.import')).includes('Výpis se nepodařilo rozpoznat'), 'nerozpoznany vypis si rekne o sloupce');
  await p.selectOption('select[data-act-change=vyp-mapa][data-i="0"]', 'datum'); await prekresleno(p);
  await p.selectOption('select[data-act-change=vyp-mapa][data-i="1"]', 'castka'); await prekresleno(p);
  await p.selectOption('select[data-act-change=vyp-mapa][data-i="2"]', 'vs'); await prekresleno(p);
  rovno((await radky()).map((r) => r.slice(0, 3)), [[`1. 4. ${rok}`, '500 Kč', '99']], 'po rucnim urceni sloupcu se pohyb nacte');
  await p.click('button[data-act=vypis-zavrit]');

  // --- vlastni symbol rozdeli domacnost
  await p.click('tr[data-id=marie]');
  await vypln(p, 'aside input[data-path$=".vs"]', '120');
  await ulozeno(p);
  await p.click('tr[data-id=jan]');
  ok(!(await p.$('#pop-domacnost')), 'po zmene symbolu uz poplatnici netvori domacnost');
  rovno(await p.evaluate(() => db.poplatky.poplatnici.map(vsPoplatnika)), ['12', '120', '5', '777', ''], 'symboly poplatniku');
});
