// Spisy a papirovy sanon: zalozeni spisu kratkym formularem, hledani ve vsech letech a v dokumentech, seznam po castech,
// stav papiru u spisu, dotisk jen chybejicich listu (podaci denik a obsah jen kdyz se zmenily), kam listy zalozit,
// zmena dokumentu po tisku a listinne originaly.
const fs = require('fs');
const path = require('path');
const { PDFDocument } = require('pdf-lib');
const { spustServer, novaData, vychozi, data, ok, rovno, stranka, zalozka, ulozeno, hlavni } = require('./spolecne');

hlavni(async () => {
  console.log('Z51 spisy: evidence a dotisk do papírového šanonu');
  const rok = new Date().getFullYear();
  const den = (r, i) => `${r}-01-${String((i % 27) + 1).padStart(2, '0')}`;
  const dok = (id, c, pole = {}) => ({ id, c, smer: 'prijaty', datum: den(rok, c), zpusob: 'e-mail', kdo: 'Firma', cj: '', popis: '', soubory: [], ...pole });
  const spis = (id, poradi, r, vec, dokumenty) => ({ id, poradi, rok: r, datum: den(r, poradi), smer: 'doruceny', zpusob: 'e-mail', odesilatel: 'Firma', cjOdesilatele: '', vec, vyrizuje: '', lhuta: '', zpusobVyrizeni: '', vyrizeno: '', adresat: '', spisZnak: '', skart: '', poznamka: '', dokumenty, protokol: [] });
  const d = vychozi();
  d.posta = { zkratka: '', zaznamy: [
    spis('stary', 7, rok - 1, 'Starý spis', [dok('ds', 1, { popis: 'Příloha o studni', soubory: ['Průzkum vrtu.pdf'], vytisteno: `${rok - 1}-02-01` })]),
    ...Array.from({ length: 55 }, (_, i) => spis(`s${i + 1}`, i + 1, rok, `Věc číslo ${i + 1}`, [dok(`d${i + 1}`, 1, { vytisteno: den(rok, 5), vytistenoStran: 2 })])),
  ] };
  d.posta.zaznamy.find((z) => z.id === 's10').dokumenty.push(dok('d10b', 2, { popis: 'Doplnění' }));
  const slozka = novaData('z51', d);
  await spustServer(slozka, { AGENDA_SKRYTE: '1' });
  const p = await stranka();
  const dialogy = [];
  p.on('dialog', (x) => dialogy.push(x.message()));
  const stat = () => p.$$eval('#app .stats b', (els) => els.map((e) => e.textContent));
  const pocetPrehledu = () => p.evaluate(() => [...document.querySelectorAll('[data-sanon-prehled]')].map((x) => x.checked));

  // --- evidence: po castech, stav papiru, filtr
  await zalozka(p, 'spisy');
  rovno(await stat(), ['55', '55', '0', '1'], 'evidence pocita i dokumenty, ktere chybi v sanonu');
  rovno(await p.locator('#posta-tab tr.click').count(), 50, 'seznam ukazuje nejdriv 50 spisu');
  await p.click('button[data-act=posta-dalsi]');
  rovno(await p.locator('#posta-tab tr.click').count(), 55, 'Zobrazit další doplni zbytek');
  await p.click('button[data-act=posta-filtr][data-f=sanon]');
  rovno(await p.$$eval('#posta-tab tr.click', (els) => els.map((e) => [e.dataset.id, e.lastElementChild.innerText.trim()])), [['s10', '1 k dotištění']], 'filtr Chybí v šanonu ukaze jen spis s nevytistenym dokumentem');
  await p.click('button[data-act=posta-filtr][data-f=vse]');

  // --- hledani: vsechny roky, dokumenty a soubory, bez diakritiky; kurzor zustava v poli
  await p.fill('#posta-hledat', 'vrtu pruzkum');
  rovno(await p.$$eval('#posta-tab tr.click', (els) => els.map((e) => e.dataset.id)), ['stary'], 'hledani najde spis z jineho roku podle nazvu souboru');
  rovno(await p.evaluate(() => document.activeElement.id), 'posta-hledat', 'pri psani zustava kurzor v hledani');
  await p.click('#posta-tab tr[data-id=stary]');
  await p.click('button[data-act=posta-zpet]');
  rovno([await p.inputValue('#posta-hledat'), await p.locator('#posta-tab tr.click').count()], ['vrtu pruzkum', 1], 'Zpět ze spisu se vrati do rozhledaneho seznamu');
  await p.fill('#posta-hledat', '');

  // --- zalozeni spisu
  const pred = (await data()).posta.zaznamy.length;
  await p.click('button[data-act=posta-novy]');
  rovno(await p.innerText('#ns-cislo'), `č. j. 56/${rok}`, 'formular rovnou ukaze pridelovane cislo');
  await p.fill('#ns-datum', `${rok + 1}-01-02`);
  rovno(await p.innerText('#ns-cislo'), `č. j. 1/${rok + 1}`, 'cislo se ridi rokem data doruceni');
  await p.fill('#ns-datum', den(rok, 9));
  await p.click('button[data-act=spis-zalozit][data-dalsi]');
  ok(dialogy.length === 1 && /čeho se spis týká/.test(dialogy[0]), 'bez veci se spis nezalozi', dialogy.join('|'));
  await p.click('button[data-act=spis-novy-zrusit]');
  rovno(await p.evaluate(() => db.posta.zaznamy.length), pred, 'zruseny formular nenecha v rade prazdny spis');
  await p.click('button[data-act=posta-novy]');
  await p.fill('#ns-vec', 'Žádost o kácení'); await p.fill('#ns-kdo', 'Petr Svoboda'); await p.fill('#ns-datum', den(rok, 9));
  await p.selectOption('#ns-zpusob', 'osobně');
  await p.click('button[data-act=spis-zalozit][data-dalsi]');
  rovno([await p.inputValue('#ns-vec'), await p.inputValue('#ns-datum'), await p.innerText('#ns-cislo')], ['', den(rok, 9), `č. j. 57/${rok}`], 'Založit a zapsat další necha datum a nabidne dalsi cislo');
  await p.click('button[data-act=spis-novy-smer][data-s=vlastni]');
  await p.fill('#ns-vec', 'Oprava cesty'); await p.press('#ns-vec', 'Enter');
  await p.waitForSelector('.spis-cesta');
  ok(await p.isVisible('#op-text'), 'vlastni podnet se otevre rovnou s psanim prvniho dokumentu');
  await ulozeno(p);
  let z = (await data()).posta.zaznamy;
  const zadost = z.find((x) => x.vec === 'Žádost o kácení'), cesta = z.find((x) => x.vec === 'Oprava cesty');
  rovno([zadost.poradi, zadost.odesilatel, zadost.zpusob, zadost.dokumenty.map((x) => [x.kdo, x.popis, x.zpusob])], [56, 'Petr Svoboda', 'osobně', [['Petr Svoboda', 'Žádost o kácení', 'osobně']]], 'doruceny spis ma hned prvni dokument');
  rovno([cesta.poradi, cesta.smer, cesta.dokumenty.length], [57, 'vlastni', 0], 'vlastni podnet zacina bez prazdneho dokumentu');

  // --- tisk: jen to, co chybi
  await p.click('button[data-act=posta-zpet]');
  await p.click('button[data-act=posta-pohled][data-p=tisk]');
  rovno(await stat(), ['1', '1', '55'], 'k dotisteni 1, original 1, v sanonu 55');
  rovno(await p.$$eval('[data-sanon-vyber]', (els) => els.map((e) => [e.dataset.sanonVyber, e.checked])), [['d10b', true], [zadost.dokumenty[0].id, false]], 'tisk nabizi jen chybejici dokumenty, original se netiskne');
  rovno(await pocetPrehledu(), [true, true], 'podaci denik a obsah jeste nebyly potvrzene, nabidnou se');
  await p.click('button[data-act=sanon-tisk]');
  await p.waitForSelector('#sanon-lista');
  const kam = await p.$$eval('.sanon-kam li', (els) => els.map((e) => e.innerText.trim()));
  rovno(kam, ['Podací deník a obsah šanonu patří dopředu. Starší výtisk vyjměte.', `10/${rok}-2 zařaďte za 10/${rok}-1.`], 'pokyn rika, kam listy patri');
  rovno(await p.evaluate(() => [...document.querySelectorAll('#doc-telo table colgroup')].length > 1 && [...document.querySelectorAll('.a4-list')].slice(0, 3).every((l) => l.querySelector('colgroup'))), true, 'sirky sloupcu podaciho deniku plati na kazdem listu nahledu');
  // jedno PDF k tisku vznikne mezi docasnymi nahledy (ve zkusebnim rezimu se neotevira)
  await p.click('button[data-act=sanon-otevrit-pdf]');
  await p.waitForFunction(() => !document.querySelector('button[data-act=sanon-otevrit-pdf]').disabled, null, { timeout: 60000 });
  const tisk = fs.readdirSync(path.join(slozka, 'nahledy')).filter((n) => n.startsWith('sanon-'));
  const pdf = tisk.length === 1 && fs.readdirSync(path.join(slozka, 'nahledy', tisk[0]));
  ok(pdf && pdf.length === 1 && /^Sanon-.*\.pdf$/.test(pdf[0]) && (await PDFDocument.load(fs.readFileSync(path.join(slozka, 'nahledy', tisk[0], pdf[0])))).getPageCount() >= 4, 'PDF k tisku obsahuje denik, obsah i dokument', JSON.stringify(pdf));
  await p.click('button[data-act=sanon-oznacit-vytistene]');
  await ulozeno(p);
  const t = (await data()).posta.sanonTisk[rok];
  ok(t.denik.den && t.obsah.den && Object.keys(t.denik.radky).length === 57, 'zapamatuje se, z jakeho dne je podaci denik a obsah');

  // --- po potvrzeni: nic k tisku, prehledy aktualni; original se jen zalozi
  await p.click('button[data-act=dok-zpet]');
  rovno([await stat(), await pocetPrehledu()], [['0', '1', '56'], [false, false]], 'po potvrzeni zbyva jen zalozit original');
  ok(await p.isDisabled('button[data-act=sanon-tisk]'), 'bez zmen neni co tisknout');
  await p.click('button[data-act=sanon-originaly]');
  rovno((await stat())[2], '57', 'originaly jdou oznacit najednou');
  ok((await p.innerText('#app')).includes('šanon je kompletní'), 'sanon je kompletni');

  // --- zmena po tisku: nabidne se vymena listu a deniku/obsahu jen podle toho, co se zmenilo
  await p.evaluate(() => { const s = db.posta.zaznamy.find((x) => x.id === 's10'); s.dokumenty[1].popis = 'Doplnění žádosti'; s.vyrizuje = 'Nový'; ulozit(); render(); });
  rovno(await p.$$eval('[data-sanon-vyber]', (els) => els.map((e) => [e.dataset.sanonVyber, e.checked, e.closest('tr').innerText.includes('změněno po tisku')])), [['d10b', true, true]], 'upraveny dokument se nabidne k vymene');
  rovno(await p.$$eval('.sanon-prehled small', (els) => els.map((e) => /se změnil 1 řádek/.test(e.textContent))), [true, true], 'u deniku i obsahu je videt, kolik radku se zmenilo');
  await p.click('button[data-act=sanon-stav][data-v="1"]');
  rovno((await stat())[0], '0', 'Ponechat starý list zmenu prijme bez tisku');
  await p.evaluate(() => { const s = db.posta.zaznamy.find((x) => x.id === 's10'); s.vyrizeno = '2026-02-02'; s.spisZnak = '6.1'; ulozit(); render(); });
  rovno((await stat())[0], '0', 'vyrizeni spisu samo nenuti listy dokumentu tisknout znovu');

  // --- novy dokument po navsteve tisku se nabidne sam; tisk primo ze spisu nebere denik ani obsah
  await p.evaluate(() => { const s = db.posta.zaznamy.find((x) => x.id === 's20'); pridejDokument(s, { smer: 'prijaty', zpusob: 'pošta', popis: 'Papír' }); pridejDokument(s, { smer: 'vlastni', druhDok: 'zaznam', text: 'Záznam', popis: 'Záznam' }); ulozit(); render(); });
  rovno(await p.$$eval('[data-sanon-vyber]:checked', (els) => els.length), 1, 'pozdeji pridany dokument je vybrany bez zasahu');
  await p.evaluate(() => { akce['posta-otevrit']({ id: 's20' }); render(); });
  await p.click('.spis-cesta button[data-act=sanon-tisk-spis]');
  await p.waitForSelector('#sanon-lista');
  rovno(await p.evaluate(() => [!!view.dokument.sanonDenik, !!view.dokument.sanonObsah, view.dokument.sanonDokIds.length]), [false, false, 1], 'ze spisu se tiskne jen jeho chybejici dokument');
  rovno(await p.$$eval('.sanon-kam li', (els) => els.map((e) => e.innerText.trim())), [`Papírový originál 20/${rok}-2 zařaďte za 20/${rok}-1.`, `20/${rok}-3 zařaďte za 20/${rok}-2.`], 'pokyn pocita i s papirovym originalem');
  await p.click('button[data-act=sanon-oznacit-vytistene][data-originaly]');
  await p.click('button[data-act=dok-zpet]');
  ok(await p.isVisible('.spis-cesta') && (await p.innerText('.spis-cesta')).includes('všechny dokumenty jsou založené'), 'po potvrzeni je spis v sanonu cely');

  // --- prepnuti mezi evidenci a tiskem drzi zvoleny rok
  await p.click('button[data-act=posta-zpet]');
  await p.evaluate(() => { view = { tab: 'spisy', prok: view.prok - 1 }; render(); });
  await p.click('button[data-act=posta-pohled][data-p=tisk]');
  rovno(await p.evaluate(() => view.prok), rok - 1, 'zvoleny rok zustava i v tisku');
  rovno(p.chyby, [], 'zadne chyby v konzoli');
});
