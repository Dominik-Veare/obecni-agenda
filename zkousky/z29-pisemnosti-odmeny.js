// verze 1.10: ucet obce v udajich obce, QR platba v oznameni o poplatcich, pisemnosti ve spisu a bez cisla jednaciho
// (pocet priloh, podpis vpravo, uredni zaznam), odmeny zastupitelstva a slavnostni listy s vodoznakem
const { spustServer, novaData, vychozi, data, ok, rovno, stranka, zalozka, ulozeno, prekresleno, vypln, hlavni } = require('./spolecne');

hlavni(async () => {
  console.log('Z29 pisemnosti, odmeny zastupitelstva, slavnostni listy, ucet obce');
  const obec = vychozi();
  delete obec.obec.ucet;
  obec.poplatky = { odpady: { sazba: 600, splatky: ['03-31', '06-30'] }, psi: { sazba1: 70, sazba2: 100, splatnost: '03-31' }, ucet: '19-2000145399/0800', platby: [], poplatnici: [] };
  obec.posta = { zkratka: '', zaznamy: [{ id: 's1', poradi: 4, rok: 2026, smer: 'doruceny', datum: '2026-12-01', zpusob: 'pošta', odesilatel: 'Jan Novák', cjOdesilatele: '', vec: 'Žádost o kácení',
    vyrizuje: '', lhuta: '', zpusobVyrizeni: '', vyrizeno: '', adresat: '', spisZnak: '', skart: '', poznamka: '', protokol: [],
    dokumenty: [{ id: 's1d1', c: 1, smer: 'prijaty', datum: '2026-12-01', zpusob: 'pošta', kdo: 'Jan Novák', cj: '', popis: 'Žádost', soubory: [] },
      // dopis s PDF vytvorenym starsi verzi (otisk verze 2): po aktualizaci zustava aktualni
      { id: 's1d2', c: 2, smer: 'odeslany', datum: '2026-12-02', zpusob: 'pošta', kdo: 'Jan Novák', cj: '', popis: 'Odpověď', text: 'Text.', podepisuje: 'doubicek', soubory: ['Dopis-4-2026-2.pdf', 'Situace.pdf'], dopisPdf: 'Dopis-4-2026-2.pdf', dopisPdfV: 2 }] }] };
  await spustServer(novaData('z29', obec));
  const p = await stranka();
  const cisty = (t) => String(t).replace(/[  ]/g, ' ').replace(/\s+/g, ' ').trim();
  const text = async (sel) => cisty(await p.evaluate((s) => document.querySelector(s)?.innerText || '', sel));

  // --- ucet obce: prevzaty z poplatku, nastavuje se v zalozce Obec, poplatky ho sdileji
  rovno(await p.evaluate(() => [db.obec.ucet, db.poplatky.ucet]), ['19-2000145399/0800', '19-2000145399/0800'], 'ucet obce se prevezme z drivejsiho nastaveni poplatku');
  await zalozka(p, 'obec');
  await vypln(p, 'input[data-path="obec.ucet"]', '19-2000145398/0800');
  ok((await text('#ucet-chyba-obec')).includes('není platné'), 'chybny ucet obce se ohlasi v udajich obce');
  await vypln(p, 'input[data-path="obec.ucet"]', '19-2000145399/0800');
  await p.check('input[data-path="obec.ucetVZapati"]'); await prekresleno(p);
  await ulozeno(p);
  let d = await data();
  rovno([d.obec.ucet, d.poplatky.ucet, d.obec.ucetVZapati], ['19-2000145399/0800', '19-2000145399/0800', true], 'ucet se ulozi u obce a kvuli starsim verzim i u poplatku');
  ok(await p.evaluate(() => patickaText().includes('č. ú. 19-2000145399/0800')), 'ucet je na prani v zapati dokumentu');

  // --- oznameni o poplatcich s QR platbou a pravidlem pro variabilni symbol
  await zalozka(p, 'poplatky');
  await p.click('button[data-act=pop-panel][data-p=sazby]');
  rovno(await p.inputValue('input[data-path="obec.ucet"]'), '19-2000145399/0800', 'v sazbach poplatku je tentyz ucet obce');
  await p.click('button[data-act=pop-panel][data-p=dokumenty]');
  await p.click('button[data-act=pop-dok][data-typ=oznameni]');
  let dok = await text('#doc-telo');
  ok(dok.includes('19-2000145399/0800') && !(await p.$('#doc-telo img.qr')) && !dok.includes('číslo popisné domu, za který'), 'bez zaskrtnuti je oznameni jako dosud: ucet bez QR kodu', dok);
  await p.click('button[data-act=dok-zpet]');
  await p.check('input[data-path="poplatky.oznameniQr"]'); await prekresleno(p);
  await p.click('button[data-act=pop-dok][data-typ=oznameni]');
  dok = await text('#doc-telo');
  const qr = await p.evaluate(() => { const i = document.querySelector('#doc-telo img.qr'); return i ? [i.src.startsWith('data:image/png'), i.width] : null; });
  ok(qr && qr[0] && dok.includes('Variabilním symbolem je vždy číslo popisné domu, za který se poplatek hradí') && dok.includes('Variabilní symbol: číslo popisné domu, za který poplatek platíte'),
    'se zaskrtnutim ma oznameni QR platbu a informaci, ze variabilnim symbolem je cislo popisne', dok);
  rovno(await p.evaluate(() => spayd({ iban: ibanUctu(ucetObce()), zprava: 'Poplatky 2026' })), 'SPD*1.0*ACC:CZ6508000000192000145399*CC:CZK*MSG:POPLATKY 2026', 'QR platba v oznameni: ucet a zprava, bez castky a symbolu');
  await p.click('button[data-act=dok-zpet]');

  // --- platebni portal: Ukazkove se predvyplni, je v oznameni, platebnich udajich i upomince; bez adresy se neuvadi
  const url = 'https://platby.example/obec/ukazkova';
  ok(dok.includes(`Platební portál kraje, ${url}`) && dok.includes('Zaplatíte bez registrace'), 'oznameni uvadi platebni portal s pokyny', dok);
  const kdeJePortal = () => p.evaluate((u) => { const q = { id: 'zk', jmeno: 'Jan Zkušební', adresa: 'Ukázková 7', osob: 1, mesice: {} };
    return [dokumentPoplatky('oznameni', 2026), platebniUdaje([q], 2026), upominkaPoplatniku(q, [2026])].map((t) => t.includes(u)); }, url);
  rovno(await kdeJePortal(), [true, true, true], 'portal je v oznameni, platebnich udajich i upomince');
  await p.click('button[data-act=pop-panel][data-p=sazby]');
  await vypln(p, 'input[data-path="obec.platebniPortal.adresa"]', '');
  await ulozeno(p);
  rovno([await kdeJePortal(), (await data()).obec.platebniPortal.adresa], [[false, false, false], ''], 'bez adresy se portal v dokumentech neuvadi');
  rovno(await p.evaluate(() => { const o = db.obec, puvodni = o.platebniPortal, ic = o.ic, zkus = () => { DOPLNKY_DAT.forEach((f) => f()); return o.platebniPortal.adresa; };
    const smazany = zkus(); o.ic = '00000009'; delete o.platebniPortal; const jina = zkus(); o.ic = ic; o.platebniPortal = puvodni; return [smazany, jina]; }),
  ['', ''], 'smazana adresa se sama nevrati a jine obci se portal nepredvyplni');

  // --- pisemnost ve spisu: uredni zaznam a dopis s prilohami
  await p.evaluate(() => { view = { tab: 'spisy', prok: 2026, zid: 's1' }; render(); });
  await p.click('button[data-act=spis-novy-dok][data-druh=zaznam]');
  ok(!(await p.$('#op-komu')) && (await p.inputValue('#op-druh')) === 'zaznam' && !(await p.isChecked('#op-vyrizeno')), 'uredni zaznam nema adresata a spis nevyrizuje');
  await p.fill('#op-vec', 'Osobní jednání');
  await p.fill('#op-text', 'Dne 3. 12. 2026 se dostavil žadatel a doplnil žádost.');
  await p.click('button[data-act=spis-odpoved-ulozit]');
  await ulozeno(p);
  let z = (await data()).posta.zaznamy[0];
  let zaz = z.dokumenty[2];
  rovno([zaz.c, zaz.smer, zaz.druhDok, zaz.popis, z.vyrizeno], [3, 'vlastni', 'zaznam', 'Osobní jednání', ''], 'uredni zaznam je interni dokument spisu s vlastnim cislem');
  await p.click(`button[data-act=dok-dopis][data-d=${zaz.id}]`);
  dok = await text('#doc-telo');
  ok(dok.includes('Úřední záznam') && dok.includes('Č. j.: 4/2026-3') && dok.includes('Věc: Osobní jednání') && dok.includes('Záznam pořídil: Jakub Doubíček, starosta') && dok.includes('V Ukázkové dne') && !dok.includes('Počet příloh'),
    'uredni zaznam: nadpis, cislo jednaci, vec, kdo zaznam poridil, datace a podpis', dok);
  await p.click('button[data-act=dok-zpet]');

  // novy dopis: povinne udaje, pocet priloh v zahlavi a seznam priloh na konci
  await p.click('button[data-act=spis-novy-dok][data-druh=dopis]');
  await p.fill('#op-komu', 'Jan Novák');
  await p.fill('#op-text', 'Sdělujeme Vám, že kácení je povoleno.');
  await p.fill('#op-prilohy', 'Rozhodnutí\nSituace');
  await p.uncheck('#op-vyrizeno');
  await p.click('button[data-act=spis-odpoved-ulozit]');
  await ulozeno(p);
  z = (await data()).posta.zaznamy[0];
  const dop = z.dokumenty[3];
  rovno([dop.c, dop.smer, dop.druhDok, dop.prilohy], [4, 'odeslany', 'dopis', 'Rozhodnutí\nSituace'], 'dopis je odeslany dokument spisu s prilohami');
  const html = await p.evaluate((id) => dokumentPisemnost(spisPodleId('s1'), spisPodleId('s1').dokumenty.find((x) => x.id === id)), dop.id);
  ok(/Č\. j\.:<\/b> 4\/2026-4/.test(html) && /Počet příloh:<\/b> 2/.test(html) && /<li>Rozhodnutí<\/li><li>Situace<\/li>/.test(html) && /Jakub Doubíček<br>starosta obce Ukázková/.test(html),
    'dopis: cislo jednaci, pocet priloh v zahlavi, seznam priloh a podpis', html.slice(0, 500));
  // bez rucniho seznamu se pocitaji prilozene soubory krome samotneho dopisu v PDF
  rovno(await p.evaluate(() => { const z = spisPodleId('s1'), d = z.dokumenty[1]; return [pocetPriloh(d, z), seznamPriloh(d, z)]; }), [1, ['Situace.pdf']], 'pocet priloh ze souboru nezahrnuje samotny dopis');
  ok(await p.evaluate(() => { const z = spisPodleId('s1'), d = z.dokumenty[1]; d.dopisPdfZ = otiskDopisu(z, d); return pdfAktualni(z, d); }), 'PDF dopisu ze starsi verze (otisk 2) zustava po aktualizaci aktualni');
  // jediny podpis stoji pri pravem okraji: v PDF a Wordu sloupec 38 % vpravo
  const tab = await p.evaluate((h) => { const t = document.createElement('div'); t.innerHTML = htmlProExport(h); return [...t.querySelectorAll('table:last-of-type td')].map((x) => x.getAttribute('width')); }, html.replace(/<p style="margin-top:24pt[\s\S]*$/, ''));
  rovno(tab, ['62%', '38%'], 'samostatny podpis je v exportu posunuty k pravemu okraji');

  // --- pisemnost bez cisla jednaciho
  await p.evaluate(() => { view = { tab: 'spisy' }; render(); });
  await p.click('button[data-act=posta-pohled][data-p=pisemnosti]');
  await p.click('button[data-act=pis-nova]');
  await p.selectOption('select[data-path="posta.pisemnosti.0.druhDok"]', 'oznameni'); await prekresleno(p);
  await vypln(p, 'input[data-path="posta.pisemnosti.0.popis"]', 'Uzavírka místní komunikace');
  await vypln(p, 'textarea[data-path="posta.pisemnosti.0.text"]', 'Oznamujeme občanům uzavírku cesty k rybníku.');
  await ulozeno(p);
  await p.click('button[data-act=pis-zobrazit]');
  dok = await text('#doc-telo');
  ok(dok.includes('Oznámení') && dok.includes('Věc: Uzavírka místní komunikace') && !/Č\. ?j\./.test(dok) && dok.includes('V Ukázkové dne') && !!(await p.$('#dok-vr')),
    'oznameni bez c. j.: cast s cislem jednacim se vubec nezobrazi, nabizi se verze pro uredni desku', dok);
  await p.click('button[data-act=dok-zpet]');
  // zarazeni do noveho spisu: dostane cislo jednaci a ze seznamu bez c. j. zmizi
  await p.selectOption('select[data-act-change=pis-do-spisu]', 'novy');
  await p.waitForSelector('button[data-act=spis-odpovedet]');
  await ulozeno(p);
  d = await data();
  const novy = d.posta.zaznamy.find((x) => x.id !== 's1');
  rovno([d.posta.pisemnosti.length, novy.poradi, novy.vec, novy.dokumenty.map((x) => [x.c, x.smer, x.druhDok, x.popis])], [0, 5, 'Uzavírka místní komunikace', [[1, 'vlastni', 'oznameni', 'Uzavírka místní komunikace']]],
    'pisemnost zarazena do noveho spisu dostane cislo jednaci a zmizi z pisemnosti bez c. j.');

  // --- odmeny zastupitelstva
  await zalozka(p, 'odmeny');
  await vypln(p, 'input[data-path="odmeny.clenove.doubicek.mesicne"]', '9000');
  await p.check('input[data-path="odmeny.clenove.doubicek.prohlaseni"]'); await prekresleno(p);
  await vypln(p, 'input[data-path="odmeny.clenove.bulc.mesicne"]', '3500');
  await vypln(p, 'input[data-path="odmeny.clenove.kamenova.mesicne"]', '5000');
  rovno(await p.evaluate(() => { const s = sazbyRoku(2026); return [vypocetOdmeny(9000, { prohlaseni: true, zp: true }, s), vypocetOdmeny(3500, { zp: true }, s), vypocetOdmeny(5000, { zp: true }, s), vypocetOdmeny(5000, { sp: true, zp: true, prohlaseni: true }, s)]
    .map((x) => [x.spZam, x.zpZam, x.dan, x.danDruh, x.cista, x.spObec, x.zpObec, x.naklad]); }),
  [[639, 405, 0, 'záloha', 7956, 2232, 810, 12042], [0, 158, 525, 'srážková daň', 2817, 0, 315, 3815], [355, 225, 750, 'záloha', 3670, 1240, 450, 6690], [355, 225, 0, 'záloha', 4420, 1240, 450, 6690]],
  'vypocet: zdravotni 13,5 % (clen tretinu), socialni od rozhodneho prijmu 4 500 Kc, srazkova dan pod hranici, zaloha se slevou jen s prohlasenim');
  await p.fill('#odm-mesic', '2026-11');
  await p.click('button[data-act=odm-zapsat]');
  await ulozeno(p);
  ok((await text('#odm-hlaska')).includes('zapsány 3 výplaty'), 'vyplaty za mesic se zapisi vsem s odmenou');
  await p.click('button[data-act=odm-zapsat]');
  ok((await text('#odm-hlaska')).includes('už mají výplatu'), 'druhy zapis tehoz mesice nic nezdvoji');
  d = await data();
  rovno([d.odmeny.vyplaty.length, d.odmeny.vyplaty.map((v) => [v.jmeno, v.mesic, v.hruba]).sort().map((x) => x.join('|'))], [3, ['Ing. Justýna Kamenová|2026-11|5000', 'Jakub Doubíček|2026-11|9000', 'Mgr. Filip Bulč|2026-11|3500']], 'vyplata nese jmeno, mesic a castku');
  // vyplata si drzi sazby z doby zapisu
  await vypln(p, 'input[data-path="odmeny.sazby.2026.zpZam"]', '5');
  rovno(await p.evaluate(() => soucetVyplat(db.odmeny.vyplaty).zpZam), 405 + 158 + 225, 'zmena sazeb nezmeni uz zapsane vyplaty');
  await vypln(p, 'input[data-path="odmeny.sazby.2026.zpZam"]', '4.5');
  await p.click('button[data-act=odm-dok]');
  dok = await text('#doc-telo');
  ok(dok.includes('Přehled vyplacených odměn členům zastupitelstva') && dok.includes('17 500 Kč') && dok.includes('srážková daň') && dok.includes('Interní dokument'), 'prehled za obdobi: soucty, druh dane, upozorneni na osobni udaje', dok);
  await p.click('button[data-act=dok-zpet]');

  // --- slavnostni list s vodoznakem
  await p.evaluate(() => { view = { tab: 'spisy', pv: 'pisemnosti' }; render(); });
  await p.click('button[data-act=slav-novy][data-s=vitani]');
  await vypln(p, 'textarea[data-path="slavnostni.0.komu"]', 'Eliška Nováková');
  await ulozeno(p);
  await p.click('button[data-act=slav-zobrazit]');
  const list = await p.evaluate(() => ({ hlavicka: !!document.querySelector('#doc table.hlavicka'), paticka: !!document.querySelector('#doc .doc-paticka'),
    vodoznak: getComputedStyle(document.querySelector('.slav-vodoznak')).opacity, nadpis: document.querySelector('.slav-nadpis').textContent, komu: document.querySelector('.slav-komu').textContent,
    podnadpis: document.querySelector('.slav-podnadpis').textContent, podpis: document.querySelector('.slav-podpis').innerText.replace(/\s+/g, ' ').trim(), word: !!document.querySelector('button[data-act=word]') }));
  rovno(list, { hlavicka: false, paticka: false, vodoznak: '0.065', nadpis: 'Pamětní list', komu: 'Eliška Nováková', podnadpis: 'u příležitosti slavnostního přivítání nového občánka obce Ukázková', podpis: 'Jakub Doubíček starosta obce Ukázková', word: false },
    'slavnostni list: bez uredni hlavicky, se znakem jako vodoznakem, nadpisem, jmenem a podpisem');

  // --- hledani najde pisemnost bez c. j.
  await p.evaluate(() => { db.posta.pisemnosti.push({ id: 'px', druhDok: 'vyzva', datum: '2026-12-05', kdo: '', popis: 'Výzva k úklidu sněhu', text: '', prilohy: '' }); });
  rovno(await p.evaluate(() => hledej('úklidu sněhu').map((x) => x.text)), ['Výzva bez č. j.: Výzva k úklidu sněhu'], 'hledani najde pisemnost bez cisla jednaciho');
});
