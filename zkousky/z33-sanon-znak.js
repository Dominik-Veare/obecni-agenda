// Tisk fyzickeho sanonu po letech s pameti vytistenych dokumentu, textem dorucenych zprav, vyskrtavanim priloh
// (napr. png loga), kompletnim sloucenym PDF a navrhem/nutnosti spisoveho znaku pred stavem Vyrizeno.
const fs = require('fs');
const path = require('path');
const { PDFDocument } = require('pdf-lib');
const { spustServer, novaData, vychozi, data, ok, rovno, stranka, zalozka, ulozeno, hlavni } = require('./spolecne');

hlavni(async () => {
  console.log('Z33 tisk sanonu po letech a spisovy znak pred vyrizenim');
  const obec = vychozi();
  obec.posta = {
    zkratka: 'OM',
    zaznamy: [
      {
        id: 's1', poradi: 1, rok: 2026, smer: 'doruceny', datum: '2026-01-10',
        vec: 'Žádost o informace podle 106/1999 Sb.', odesilatel: 'Jan Novák', druh: 'info106',
        lhuta: '', vyrizeno: '', zpusobVyrizeni: '', adresat: '', spisZnak: '', skart: '', poznamka: '',
        dokumenty: [
          { id: 'd1', c: 1, smer: 'prijaty', datum: '2026-01-10', zpusob: 'datová schránka', kdo: 'Jan Novák', popis: 'Žádost o kopii smluv', soubory: ['zadost.pdf', 'logo.png', 'priloha-foto.png', 'zprava.eml'] },
          { id: 'd2', c: 2, smer: 'odeslany', datum: '2026-01-15', zpusob: 'datová schránka', kdo: 'Jan Novák', popis: 'Poskytnutí informací', druhDok: 'dopis', text: 'V příloze zasíláme požadované smlouvy.', soubory: [] },
        ],
        protokol: [],
      },
      {
        id: 's2', poradi: 2, rok: 2026, smer: 'doruceny', datum: '2026-02-05',
        vec: 'Faktura za elektřinu obecní úřad', odesilatel: 'ČEZ',
        lhuta: '', vyrizeno: '', zpusobVyrizeni: '', adresat: '', spisZnak: '', skart: '', poznamka: '',
        dokumenty: [
          { id: 'd3', c: 1, smer: 'prijaty', datum: '2026-02-05', zpusob: 'e-mail', kdo: 'ČEZ', popis: 'Faktura č. 202601', soubory: ['faktura.pdf'] },
        ],
        protokol: [],
      },
      {
        id: 's25', poradi: 1, rok: 2025, smer: 'vlastni', datum: '2025-11-12',
        vec: 'Starší spis z roku 2025', odesilatel: '',
        lhuta: '', vyrizeno: '2025-11-15', zpusobVyrizeni: 'dokumentem', adresat: '', spisZnak: '6.1', skart: 'S/3', poznamka: '',
        dokumenty: [
          { id: 'd25', c: 1, smer: 'vlastni', datum: '2025-11-12', popis: 'Záznam 2025', soubory: [] },
        ],
        protokol: [],
      },
    ],
  };

  const dir = novaData('z33', obec);
  // vytvorime skutecne PDF, EML a PNG prilohy pro test kompletniho PDF sanonu
  const pdfDoc = await PDFDocument.create();
  pdfDoc.addPage([595, 842]);
  const platnePdf = Buffer.from(await pdfDoc.save());
  const d1Dir = path.join(dir, 'prilohy', 'd1');
  const d3Dir = path.join(dir, 'prilohy', 'd3');
  fs.mkdirSync(d1Dir, { recursive: true });
  fs.mkdirSync(d3Dir, { recursive: true });
  fs.writeFileSync(path.join(d1Dir, 'zadost.pdf'), platnePdf);
  fs.writeFileSync(path.join(d1Dir, 'logo.png'), Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'));
  fs.writeFileSync(path.join(d1Dir, 'priloha-foto.png'), Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'));
  fs.writeFileSync(path.join(d1Dir, 'zprava.eml'), 'From: jan@novak.cz\r\nSubject: Zadost o smlouvy\r\nContent-Type: text/plain; charset=utf-8\r\n\r\nDobry den, zadam o kopii smluv obce.\r\n');
  fs.writeFileSync(path.join(d3Dir, 'faktura.pdf'), platnePdf);

  await spustServer(dir);
  const p = await stranka();
  const spis = async (id) => (await data()).posta.zaznamy.find((x) => x.id === id);

  // --- 1. Navrh a nutnost spisoveho znaku pred vyrizenim
  await p.evaluate(() => { view = { tab: 'spisy', prok: 2026, zid: 's1' }; render(); });
  await p.waitForSelector('button[data-act=posta-vyridit]');
  ok((await p.innerText('#app')).includes('Návrh: 4.3 Žádosti o informace'), 'u zadosti 106 se navrhne spisovy znak 4.3');

  // klik na Vyrizeno dnes bez spisoveho znaku spis nevyrizi, ale vyzve k vlozeni znaku s navrhem
  await p.click('button[data-act=posta-vyridit]');
  await p.waitForSelector('#vyr-znak-box');
  rovno((await spis('s1')).vyrizeno, '', 'bez spisoveho znaku se spis neoznaci jako vyrizeny');
  rovno(await p.inputValue('#vyr-znak'), '4.3', 'vyzva predvybere navrzeny spisovy znak 4.3');
  await p.click('button[data-act=plan-vyber-vyridit]');
  await ulozeno(p);
  const s1 = await spis('s1');
  ok(!!s1.vyrizeno && s1.spisZnak === '4.3' && s1.skart === 'S/5', 'po potvrzeni se priradi spisovy i skartacni znak a spis je vyrizeny');

  // rucni zadani data vyrizeni u faktury bez znaku navrhne 2.4
  await p.evaluate(() => { view = { tab: 'spisy', prok: 2026, zid: 's2' }; render(); });
  await p.waitForSelector('#spis-vyrizeno');
  await p.fill('#spis-vyrizeno', '2026-02-10');
  await p.dispatchEvent('#spis-vyrizeno', 'change');
  await p.waitForSelector('#vyr-znak-box');
  rovno(await p.inputValue('#vyr-znak'), '2.4', 'u faktury vyzva predvybere spisovy znak 2.4');
  await p.click('button[data-act=plan-vyber-vyridit]');
  await ulozeno(p);
  const s2 = await spis('s2');
  rovno([s2.vyrizeno, s2.spisZnak, s2.skart], ['2026-02-10', '2.4', 'S/5'], 'rucni datum vyrizeni se zapise spolu se znakem');

  // --- 2. Tisk sanonu po letech s pameti vytisteni a aktualizovanym podacim denikem
  await zalozka(p, 'spisy');
  await p.click('button[data-act=posta-pohled][data-p=tisk]');
  await p.waitForSelector('button[data-act=sanon-tisk]');

  // poradi od c. j. 1 po posledni
  const cisla = await p.$$eval('table tr td:nth-child(2) b', (els) => els.map((e) => e.textContent.trim()));
  rovno(cisla, ['OM-1/2026-1', 'OM-1/2026-2', 'OM-2/2026-1'], 'dokumenty v sanonu jsou serazeny vzestupne od c. j. 1 po posledni');
  rovno(await p.$$eval('input[data-sanon-vyber]:checked', (els) => els.length), 3, 'vychozi vyber obsahuje vsechny dosud nevytistene dokumenty');

  // automaticke vyskrtnuti loga/eml a rucni vyskrtnuti dalsiho obrazku
  ok(await p.isChecked('input[data-sanon-priloha="d1"][data-nazev="zadost.pdf"]'), 'PDF priloha je vychoze zaskrtnuta');
  ok(!(await p.isChecked('input[data-sanon-priloha="d1"][data-nazev="logo.png"]')), 'logo.png je vychoze vyskrtnute');
  ok(!(await p.isChecked('input[data-sanon-priloha="d1"][data-nazev="zprava.eml"]')), 'technicky soubor .eml je vychoze vyskrtnuty (text jde do spisoveho listu)');
  ok(await p.isChecked('input[data-sanon-priloha="d1"][data-nazev="priloha-foto.png"]'), 'bezny obrazek prilohy je vychoze zaskrtnuty');
  await p.uncheck('input[data-sanon-priloha="d1"][data-nazev="priloha-foto.png"]');
  ok(!(await p.isChecked('input[data-sanon-priloha="d1"][data-nazev="priloha-foto.png"]')), 'uzivatel muze jakoukoliv prilohu z tisku vyskrtnout');

  // tisk vybranych: prvni je aktualizovany podaci denik (bez sloupce Sanon), na samostatne strane obsah sanonu s presnymi strankami (bez sloupce Prave tisteno)
  await p.click('button[data-act=sanon-tisk]');
  await p.waitForSelector('#sanon-lista');
  const htmlTisk = await p.innerHTML('#doc-telo');
  const textTisk = await p.innerText('#doc-telo');
  const hlavickyTabulek = await p.$$eval('#doc-telo table.doc-table', (tabs) => tabs.map((t) => [...t.querySelectorAll('th')].map((th) => th.textContent.trim())));
  ok(textTisk.includes('Podací deník 2026') && textTisk.includes('Obsah šanonu 2026'), 'prvni cast tisku je podaci denik a obsah sanonu');
  const listySanon = await p.$$eval('.a4-list .a4-obsah', (els) => els.map((e) => e.innerText));
  ok(listySanon.length >= 2 && listySanon[0].includes('Podací deník 2026') && !listySanon[0].includes('Obsah šanonu') && listySanon[1].includes('Obsah šanonu 2026'), 'obsah sanonu je na samostatne strane');
  ok(!hlavickyTabulek[0].includes('Šanon'), 'podaci denik nema sloupec Sanon', hlavickyTabulek[0]);
  ok(!hlavickyTabulek[1].includes('Stav') && hlavickyTabulek[1].includes('Strana') && !textTisk.includes('právě tištěno'), 'obsah sanonu nema sloupec Prave tisteno/Stav a ma sloupec Strana', hlavickyTabulek[1]);
  const stranyObsahu = await p.$$eval('#doc-telo table.doc-table', (tabs) => [...tabs[1].querySelectorAll('tbody tr td:last-child')].map((td) => td.textContent.trim()));
  rovno(stranyObsahu, ['1–2', '3', '4–5'], 'obsah sanonu ma presna cisla stran pro jednostranny tisk (1 uvodni spisovy list + PDF prilohy)');
  ok(textTisk.includes('Dobry den, zadam o kopii smluv obce.'), 'doruceny dokument v tisku obsahuje text doruceneho e-mailu');
  ok(textTisk.includes(`OM-1/2026-1`) && textTisk.includes('V příloze zasíláme požadované smlouvy.') && textTisk.includes('OM-2/2026-1'), 'tisk obsahuje vsechny 3 dokumenty v poradi');
  const listyTexty = await p.$$eval('.a4-list .a4-obsah', (els) => els.map((e) => e.innerText));
  ok(listyTexty[2].includes('OM-1/2026-1') && listyTexty[3].includes('V příloze zasíláme') && listyTexty[4].includes('OM-2/2026-1'), 'dokumenty jsou v tisku pod sebou v poradi sanonu');
  const sanonPril = await p.evaluate(() => view.dokument.sanonPrilohy.map((x) => x.nazev));
  rovno(sanonPril, ['zadost.pdf', 'faktura.pdf'], 'kompletni PDF zahrnuje jen nevykrtnute prilohy');
  ok(await p.isChecked('input[data-sanon-nahled-priloha="d1"][data-nazev="zadost.pdf"]') && !(await p.isChecked('input[data-sanon-nahled-priloha="d1"][data-nazev="logo.png"]')) && !(await p.isChecked('input[data-sanon-nahled-priloha="d1"][data-nazev="priloha-foto.png"]')), 'v liste nahledu jsou vsechny prilohy s aktualnim stavem zaskrtnuti');

  // overeni /api/sanon-pdf: slouci podaci denik + obsah na samostatne strane + dokumenty + vybrane PDF prilohy do jednoho platneho PDF
  const pdfInfo = await p.evaluate(async () => {
    const r = await fetch('/api/sanon-pdf', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ casti: view.dokument.sanonPdfCasti, zapati: patickaText() }) });
    const buf = new Uint8Array(await r.arrayBuffer());
    return { ok: r.ok, typ: r.headers.get('content-type'), hlavicka: String.fromCharCode(...buf.slice(0, 5)), delka: buf.length };
  });
  ok(pdfInfo.ok && pdfInfo.typ === 'application/pdf' && pdfInfo.hlavicka === '%PDF-' && pdfInfo.delka > 2000, 'server sestavi jedno kompletni sloucené PDF sanonu vcetne vybranych priloh', JSON.stringify(pdfInfo));

  // oznacit jako vytistene v sanonu (ulozi i pocet stran pro dalsi dovytisteni)
  await p.click('button[data-act=sanon-oznacit-vytistene]');
  await ulozeno(p);
  const poTisku = await data();
  rovno(poTisku.posta.zaznamy.find((z) => z.id === 's1').dokumenty.map((d) => d.vytistenoStran), [2, 1], 'po oznaceni tisku se ulozi presny pocet stran vytistenych dokumentu');
  await p.click('button[data-act=dok-zpet]');
  rovno(await p.$$eval('input[data-sanon-vyber]:checked', (els) => els.length), 0, 'po oznaceni tisku nezbyva nic k dovytisteni');
  ok((await p.innerText('#app')).includes('šanon je kompletní'), 'statistika hlasi kompletni sanon');

  // pridame novy spis 3/2026: k dovytisteni se vybere jen ten novy, ale podaci denik i obsah jsou aktualizovane cele vcetne presneho pokracovani cislovani stran
  await p.evaluate(() => {
    const z = novySpis({ rok: 2026, smer: 'vlastni', vec: 'Nový podnět k dovytištění', spisZnak: '6.1', skart: 'S/3' });
    pridejDokument(z, { smer: 'vlastni', popis: 'Úřední záznam 3', druhDok: 'zaznam', text: 'Obsah nového záznamu č. 3.' });
    sanonVyber = null;
    ulozit(); render();
  });
  await ulozeno(p);
  rovno(await p.$$eval('input[data-sanon-vyber]:checked', (els) => els.length), 1, 'po pridani noveho dokumentu se k dovytisteni vybere jen ten novy');
  await p.click('button[data-act=sanon-tisk]');
  await p.waitForSelector('#sanon-lista');
  const textDalsi = await p.innerText('#doc-telo');
  ok(textDalsi.includes('Podací deník 2026') && textDalsi.includes('Obsah šanonu 2026') && textDalsi.includes('OM-1/2026') && textDalsi.includes('OM-2/2026') && textDalsi.includes('OM-3/2026'), 'pri dovytisteni je na zacatku opet cely aktualizovany podaci denik i obsah');
  const stranyDalsi = await p.$$eval('#doc-telo table.doc-table', (tabs) => [...tabs[1].querySelectorAll('tbody tr td:last-child')].map((td) => td.textContent.trim()));
  rovno(stranyDalsi, ['1–2', '3', '4–5', '6'], 'obsah pri dovytisteni plynule navazuje cislem strany 6');
  ok(textDalsi.includes('Obsah nového záznamu č. 3.') && !textDalsi.includes('Dobry den, zadam o kopii smluv obce.'), 'dovytiskava se jen novy dokument, uz vytistene se neopakují');
  await p.click('button[data-act=dok-zpet]');

  // prepnuti na rok 2025 ukaze jen rocnik 2025
  await p.click('button[data-act=posta-rok][data-o="-1"]');
  const cisla25 = await p.$$eval('table tr td:nth-child(2) b', (els) => els.map((e) => e.textContent.trim()));
  rovno(cisla25, ['OM-1/2025-1'], 'rocnik 2025 je oddeleny od roku 2026');
});
