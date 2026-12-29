// Hledani v textu priloh (PDF, Word, naskenovany list) a skeny ze slozky skeneru nabidnute ke spisu.
const fs = require('fs');
const path = require('path');
const { PDFDocument, StandardFonts } = require('pdf-lib');
const { spustServer, novaData, vychozi, data, ok, rovno, stranka, zalozka, ulozeno, pozadavek, cekej, ADRESA, hlavni } = require('./spolecne');

// nejmensi platny ZIP bez komprese (na .docx staci)
function zip(nazev, text) {
  const jmeno = Buffer.from(nazev), t = Buffer.from(text), m = Buffer.alloc(30), c = Buffer.alloc(46), k = Buffer.alloc(22);
  m.writeUInt32LE(0x04034b50, 0); m.writeUInt32LE(t.length, 18); m.writeUInt32LE(t.length, 22); m.writeUInt16LE(jmeno.length, 26);
  c.writeUInt32LE(0x02014b50, 0); c.writeUInt32LE(t.length, 20); c.writeUInt32LE(t.length, 24); c.writeUInt16LE(jmeno.length, 28);
  k.writeUInt32LE(0x06054b50, 0); k.writeUInt16LE(1, 8); k.writeUInt16LE(1, 10); k.writeUInt32LE(46 + jmeno.length, 12); k.writeUInt32LE(30 + jmeno.length + t.length, 16);
  return Buffer.concat([m, jmeno, t, c, jmeno, k]);
}
const cekejNa = async (fn, ms = 90000) => { for (const konec = Date.now() + ms; Date.now() < konec; await cekej(250)) if (await fn()) return true; return false; };

hlavni(async () => {
  console.log('Z53 spisy: text příloh a složka skeneru');
  const rok = new Date().getFullYear();
  const dok = (id, c, pole = {}) => ({ id, c, smer: 'prijaty', datum: `${rok}-01-05`, zpusob: 'e-mail', kdo: 'Firma', cj: '', popis: '', soubory: [], ...pole });
  const spis = (id, poradi, vec, dokumenty) => ({ id, poradi, rok, datum: `${rok}-01-05`, smer: 'doruceny', zpusob: 'pošta', odesilatel: 'Firma', cjOdesilatele: '', vec, vyrizuje: '', lhuta: '', zpusobVyrizeni: '', vyrizeno: '', adresat: '', spisZnak: '', skart: '', poznamka: '', dokumenty, protokol: [] });
  const d = vychozi();
  d.posta = { zkratka: '', zaznamy: [spis('t1', 1, 'Smlouva', [dok('dpdf', 1, { soubory: ['smlouva.pdf', 'zprava.docx'] })]), spis('t2', 2, 'Dopis', [dok('dsken', 1, { soubory: ['sken.pdf'] })]), spis('t3', 3, 'Papírová žádost', [dok('dpapir', 1, { zpusob: 'pošta' })])] };

  // prilohy: PDF s textem, Word, naskenovany list (obrazek v PDF)
  const slozka = novaData('z53', d), skener = path.join(path.dirname(slozka), 'z53-skener');
  fs.rmSync(skener, { recursive: true, force: true }); fs.mkdirSync(skener);
  const uloz = (id, n, b) => { fs.mkdirSync(path.join(slozka, 'prilohy', id), { recursive: true }); fs.writeFileSync(path.join(slozka, 'prilohy', id, n), b); };
  const pdf = await PDFDocument.create(), font = await pdf.embedFont(StandardFonts.Helvetica);
  pdf.addPage().drawText('Predmetem smlouvy je pronajem hasicske zbrojnice v obci.', { x: 40, y: 700, size: 12, font });
  const sText = Buffer.from(await pdf.save());
  uloz('dpdf', 'smlouva.pdf', sText);
  uloz('dpdf', 'zprava.docx', zip('word/document.xml', '<w:document><w:p><w:r><w:t>Revize komí</w:t></w:r><w:r><w:t>nu &amp; kotle</w:t></w:r></w:p></w:document>'));
  await spustServer(slozka, { AGENDA_SKRYTE: '1', AGENDA_TEXTY_ODKLAD: '200' });
  const p = await stranka();
  const papir = await p.context().newPage();
  await papir.setContent('<body style="margin:60px;font:30px Arial;background:#fff"><p>Vážený pane starosto,</p><p>žádám o povolení kácení vzrostlé lípy u rybníka.</p>');
  const png = await papir.screenshot(); await papir.close();
  const s = await PDFDocument.create(), obr = await s.embedPng(png); s.addPage([720, 450]).drawImage(obr, { x: 0, y: 0, width: 720, height: 450 });
  const sken = Buffer.from(await s.save());
  uloz('dsken', 'sken.pdf', sken);
  await pozadavek('/api/skeny/skryt', { method: 'POST', body: { nazvy: [] }, headers: { Origin: ADRESA } });   // zmena, po ktere se prilohy projdou znovu

  const stav = async () => JSON.parse((await pozadavek('/api/texty/stav')).text);
  ok(await cekejNa(async () => { const x = await stav(); return x.precteno === 3 && !x.bezi; }), 'vsechny tri prilohy se na pozadi prectou', JSON.stringify(await stav()));
  rovno((await stav()).zeSkenu, 1, 'naskenovany list se rozpozna strojove');

  await zalozka(p, 'spisy');
  const hledej = async (dotaz, id) => {
    await p.fill('#posta-hledat', dotaz);
    await p.waitForFunction((x) => { const r = [...document.querySelectorAll('#posta-tab tr.click')].map((e) => e.dataset.id); return r.length === 1 && r[0] === x; }, id, { timeout: 5000 }).catch(() => {});
    return p.$$eval('#posta-tab tr.click', (els) => els.map((e) => e.dataset.id));
  };
  rovno(await hledej('zbrojnice', 't1'), ['t1'], 'hledani najde slovo uvnitr PDF');
  ok(/v příloze smlouva\.pdf.*hasicske zbrojnice/.test(await p.textContent('.ukazka-prilohy')), 'a ukaze soubor i misto v textu');
  rovno(await hledej('komin smlouva', 't1'), ['t1'], 'slovo z Wordu jde spojit se slovem z evidence');
  rovno(await hledej('kaceni lipy', 't2'), ['t2'], 'hledani najde i slova z naskenovaneho listu, bez diakritiky');
  rovno(await hledej('nesmyslneslovo', ''), [], 'co nikde neni, se nenajde');
  await p.fill('#posta-hledat', '');
  rovno((await pozadavek('/api/texty/hledat', { method: 'POST', body: { slova: ['zbrojnice'] }, headers: { Origin: 'http://cizi.cz' } })).stav, 403, 'cizi stranka se na text priloh nezepta');

  // --- slozka skeneru
  const post = (cesta, body) => pozadavek(cesta, { method: 'POST', body, headers: { Origin: ADRESA } });
  rovno((await post('/api/skeny/nastav', { slozka })).stav, 502, 'slozka s daty nemuze byt slozkou skeneru');
  const zapisSken = (n, b, pred = 10) => { fs.writeFileSync(path.join(skener, n), b); const c = Date.now() / 1000 - pred; fs.utimesSync(path.join(skener, n), c, c); };
  zapisSken('SKM_001.pdf', sken); zapisSken('stary.pdf', sken, 30 * 86400); zapisSken('poznamky.txt', 'x');
  await p.evaluate((x) => skenyNastav(x), skener);
  await p.waitForSelector('#nove-skeny');
  rovno(await p.$$eval('.skeny-seznam li b', (e) => e.map((x) => x.textContent)), ['SKM_001.pdf'], 'nabidne se jen novy sken, ne stare a jine soubory');
  rovno(await p.$eval('[data-sken-cil]', (e) => e.value), 'd:dpapir', 'jediny papirovy dokument bez skenu se predvybere');
  await p.click('button[data-act=sken-slozka-prilozit]');
  await p.waitForFunction(() => spisPodleId('t3').dokumenty[0].soubory.length === 1); await ulozeno(p);
  const t3 = (await data()).posta.zaznamy.find((z) => z.id === 't3').dokumenty[0];
  rovno([t3.soubory, t3.listu], [[`3-${rok}-1-papirova-zadost.pdf`], 1], 'sken se prilozi pod cislem dokumentu a doplni pocet listu');
  ok(fs.existsSync(path.join(slozka, 'prilohy', 'dpapir', t3.soubory[0])) && fs.existsSync(path.join(skener, 'SKM_001.pdf')), 'kopie je u spisu, puvodni sken zustal');
  rovno(await p.locator('.skeny-seznam li').count(), 0, 'vyrizeny sken uz se nenabizi');

  // Disk Google: slozka je chvili prazdna a soubor se vrati s jinym casem zmeny
  fs.renameSync(path.join(skener, 'SKM_001.pdf'), path.join(skener, 'SKM_001.docasne')); await pozadavek('/api/skeny/stav', { headers: { Origin: ADRESA } });
  fs.unlinkSync(path.join(skener, 'SKM_001.docasne')); zapisSken('SKM_001.pdf', sken, 5);
  rovno(JSON.parse((await pozadavek('/api/skeny/stav', { headers: { Origin: ADRESA } })).text).soubory, [], 'vyrizeny sken se po synchronizaci Disku nenabidne znovu');

  zapisSken(`2-${rok}.pdf`, sken); zapisSken('dalsi.pdf', sText);
  await p.evaluate(() => nactiSkeny()); await p.waitForSelector('.skeny-seznam li');
  rovno(await p.evaluate((n) => navrhCileSkenu({ nazev: n }), `2-${rok}.pdf`), 'z:t2', 'cislo jednaci v nazvu souboru urci spis');
  const radek = p.locator('.skeny-seznam li', { hasText: 'dalsi.pdf' });
  await radek.locator('select').selectOption('novy'); await radek.locator('button[data-act=sken-slozka-prilozit]').click();
  await p.fill('#ns-vec', 'Nabídka z papíru'); await p.fill('#ns-kdo', 'Petr Svoboda');
  await p.click('button[data-act=spis-zalozit]:not([data-dalsi])');
  await p.waitForFunction(() => db.posta.zaznamy.at(-1).dokumenty[0]?.soubory.length === 1); await ulozeno(p);
  rovno((await data()).posta.zaznamy.at(-1).vec, 'Nabídka z papíru', 'ze skenu jde zalozit novy spis a sken je v nem');
  rovno((await pozadavek(`/api/skeny/soubor?n=${encodeURIComponent('../z53/obec.json')}`, { headers: { Origin: ADRESA } })).stav, 404, 'nahled nepusti mimo slozku skeneru');
  await zalozka(p, 'spisy');
  await p.click('.skeny-seznam button[data-act=sken-slozka-skryt]');
  await p.waitForFunction(() => !document.querySelector('.skeny-seznam li'));
  ok(fs.existsSync(path.join(skener, `2-${rok}.pdf`)), 'skryty sken ve slozce zustava');
  rovno(p.chyby, [], 'bez chyb v prohlizeci');
});
