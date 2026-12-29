// Zkusebni rezim: ukazkove prichozi e-maily a datove zpravy, aby slo evidenci vyzkouset bez pripojeni ke schrankam.
// Vsechny zpravy jsou vymyslene. Do souboru se vzdy zapisuje, ze jde o ukazku.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const DEN = 86400000;
const pred = (dni, h, m) => { const d = new Date(Date.now() - dni * DEN); d.setHours(h, m, 0, 0); return d.toISOString(); };

// [dni zpet, hodina, minuta, odesilatel, predmet, text, prilohy]
const EMAILY = [
  [0, 7, 42, 'Jana Nováková <jana.novakova@posta.example>', 'Žádost o informace podle zákona č. 106/1999 Sb.',
    'Dobrý den,\n\nžádám podle zákona č. 106/1999 Sb. o poskytnutí informace, kolik obec v roce 2026 zaplatila za svoz komunálního odpadu a kolik vybrala na místním poplatku.\n\nInformaci prosím zašlete na tento e-mail.\n\nS pozdravem\nJana Nováková, nar. 1. 1. 1980, Dolní Lhota 99', []],
  [1, 10, 15, 'Svazek obcí okresu Vzorkov <svazek@vzorkovsko.example>', 'Rozpočtové opatření č. 2/2026 – žádost o vyvěšení',
    'Vážení starostové,\n\nv příloze zasíláme schválené rozpočtové opatření č. 2/2026 svazku. Prosíme o zveřejnění oznámení na úřední desce obce po dobu 15 dnů a o zaslání potvrzení o vyvěšení a sejmutí.\n\nDěkujeme\nsekretariát svazku', [['Rozpoctove-opatreni-2-2026.pdf', ['Svazek obci okresu Vzorkov', 'Rozpoctove opatreni c. 2/2026', 'Prijmy: +120 000 Kc, vydaje: +120 000 Kc']]]],
  [2, 14, 3, 'Svozová společnost <dispecink@svoz-odpadu.example>', 'Harmonogram svozu odpadu na rok 2027',
    'Dobrý den,\n\nzasíláme harmonogram svozu směsného komunálního odpadu a tříděných složek pro vaši obec na rok 2027. Svoz směsného odpadu zůstává ve čtrnáctidenním intervalu, vždy ve čtvrtek sudého týdne. Mobilní svoz nebezpečného odpadu proběhne 17. 4. a 16. 10. 2027.\n\nS pozdravem\ndispečink', [['Harmonogram-svozu-2027.pdf', ['Harmonogram svozu 2027 - obec Ukazkova', 'Smesny odpad: ctvrtek, sudy tyden', 'Nebezpecny odpad: 17. 4. a 16. 10. 2027', 'Objemny odpad: 15. 5. 2027']], ['Barvy-kontejneru.png', 'png']]],
  [4, 9, 30, 'Vodárenská společnost <zakaznici@vodarny.example>', 'Ceny vodného a stočného pro rok 2027',
    'Vážení,\n\nv příloze zasíláme oznámení o cenách vodného a stočného platných od 1. 1. 2027. Žádáme o zveřejnění na úřední desce.\n\nS úctou\nzákaznické centrum', [['Ceny-vodne-stocne-2027.pdf', ['Ceny vodneho a stocneho od 1. 1. 2027', 'Vodne: 62,10 Kc/m3 vcetne DPH', 'Stocne: 58,40 Kc/m3 vcetne DPH']]]],
  [5, 8, 5, 'Informační servis pro obce <newsletter@servis-obcim.example>', 'Zpravodaj pro starosty č. 46/2026',
    'Přehled novinek tohoto týdne: dotační tituly pro malé obce, změny v odměňování zastupitelů od 1. 1. 2027, pozvánka na webinář o inventarizaci.\n\nOdhlásit odběr můžete odpovědí na tento e-mail.', []],
  [8, 11, 20, 'Místní akční skupina <kancelar@mas-vzorkovsko.example>', 'Výzva k podávání žádostí o dotaci – obnova veřejných prostranství',
    'Dobrý den,\n\nMAS vyhlašuje výzvu na podporu obnovy veřejných prostranství v obcích do 500 obyvatel. Žádosti lze podávat do 31. 1. 2027, míra podpory je 80 %. Podrobnosti najdete v příloze.\n\nS pozdravem\nkancelář MAS', [['Vyzva-verejna-prostranstvi.pdf', ['Vyzva c. 7 - obnova verejnych prostranstvi', 'Prijem zadosti do 31. 1. 2027', 'Mira podpory 80 %, max. 400 000 Kc']]]],
];

// [dni zpet, hodina, minuta, id, odesilatel, adresa, predmet, cislo jednaci odesilatele, spisova znacka, prilohy]
const DATOVKY = [
  [0, 6, 12, '9000000104', 'Krajský úřad Středočeského kraje', 'Zborovská 81/11, 150 00 Praha 5', 'Oznámení o zahájení dílčího přezkoumání hospodaření obce za rok 2026', '148532/2026/KUSK', 'SZ_096321/2026/KUSK',
    [['Oznameni-o-prezkoumani.pdf', ['Oznameni o zahajeni dilciho prezkoumani hospodareni', 'Obec (ukazka), ICO 00000000', 'Termin: 8. 12. 2026 od 9:00 na obecnim urade', 'Pripravte: rozpocet, usneseni, ucetni doklady, inventarizaci']]]],
  [3, 13, 47, '9000000103', 'Městský úřad Vzorkov', 'Náměstí 1, 123 01 Vzorkov', 'Veřejná vyhláška – oznámení o zahájení řízení, žádost o vyvěšení na úřední desce', 'MUVZ/61204/2026', 'Výst./1187/2026',
    [['Verejna-vyhlaska.pdf', ['VEREJNA VYHLASKA', 'Oznameni o zahajeni uzemniho rizeni', 'Zadame o vyvesenni na uredni desce po dobu 15 dnu', 'a o vraceni s vyznacenim data vyveseni a sejmuti.']], ['Situace-stavby.pdf', ['Situacni vykres - priloha c. 1']]]],
  [12, 9, 5, '9000000102', 'Státní okresní archiv Vzorkov', 'Dlouhá 2, 123 01 Vzorkov', 'Výzva k předložení skartačního návrhu', 'SOAV-3311/2026', '',
    [['Vyzva-skartacni-navrh.pdf', ['Vyzva k predlozeni skartacniho navrhu', 'Dokumenty s uplynulou skartacni lhutou do roku 2025', 'Lhuta: 31. 1. 2027']]]],
  [80, 10, 30, '9000000101', 'Ministerstvo financí', 'Letenská 525/15, 118 10 Praha 1', 'Sdělení k finančnímu vypořádání dotací ze státního rozpočtu za rok 2026', 'MF-28117/2026/1201', '',
    [['Sdeleni-financni-vyporadani.pdf', ['Sdeleni k financnimu vyporadani dotaci za rok 2026', 'Termin predlozeni podkladu kraji: 5. 2. 2027']]]],
];

// Ukazka e-mailu ve formatu HTML s vlozenym obrazkem (klic = poradi v EMAILY).
const PRUH = (text, barva) => `data:image/svg+xml;base64,${Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="560" height="90"><rect width="560" height="90" fill="${barva}"/><text x="24" y="54" font-family="Segoe UI,Arial" font-size="24" font-weight="bold" fill="#fff">${text}</text></svg>`).toString('base64')}`;
const EMAIL_HTML = {
  2: `<div style="font-family:Segoe UI,Arial,sans-serif;font-size:14px;color:#222;max-width:560px">
    <img src="${PRUH('Svoz odpadu 2027', '#2f6b3c')}" alt="Svoz odpadu 2027" width="560" height="90" style="display:block;border-radius:6px">
    <p>Dobrý den,</p><p>zasíláme <b>harmonogram svozu</b> směsného komunálního odpadu a tříděných složek pro vaši obec na rok 2027.</p>
    <table cellpadding="6" style="border-collapse:collapse;font-size:14px"><tr style="background:#eef3ee"><th align="left">Druh odpadu</th><th align="left">Termín</th></tr>
      <tr><td>Směsný odpad</td><td>čtvrtek, sudý týden</td></tr><tr><td>Nebezpečný odpad</td><td>17. 4. a 16. 10. 2027</td></tr><tr><td>Objemný odpad</td><td>15. 5. 2027</td></tr></table>
    <p>Přehled barev kontejnerů najdete v přiloženém obrázku.</p><p>S pozdravem<br>dispečink</p></div>`,
  5: `<div style="font-family:Segoe UI,Arial,sans-serif;font-size:14px;color:#222;max-width:560px">
    <img src="${PRUH('Výzva č. 7 – veřejná prostranství', '#8a1f3c')}" alt="Výzva č. 7" width="560" height="90" style="display:block;border-radius:6px">
    <p>Dobrý den,</p><p>MAS vyhlašuje výzvu na podporu <b>obnovy veřejných prostranství</b> v obcích do 500 obyvatel.</p>
    <ul><li>příjem žádostí do <b>31. 1. 2027</b></li><li>míra podpory 80 %, nejvýše 400 000 Kč</li><li>způsobilé výdaje: mobiliář, zeleň, herní prvky, osvětlení</li></ul>
    <p>Podrobnosti najdete v příloze.</p><p>S pozdravem<br>kancelář MAS</p></div>`,
};

// Maly obrazek PNG: ctyri barevne pruhy (barvy kontejneru).
function png() {
  const w = 480, h = 200, barvy = [[0x2b, 0x6c, 0xb0], [0xe8, 0xc5, 0x1c], [0x2f, 0x8f, 0x4e], [0x8a, 0x5a, 0x2b]];
  const radek = Buffer.alloc(1 + w * 3);
  for (let x = 0; x < w; x++) { const b = barvy[Math.floor((x / w) * 4)]; const okraj = x % 120 < 6 || x % 120 > 113; radek.set(okraj ? [255, 255, 255] : b, 1 + x * 3); }
  const bily = Buffer.alloc(1 + w * 3, 255); bily[0] = 0;
  const data = Buffer.concat(Array.from({ length: h }, (_, y) => (y < 14 || y > h - 15 ? bily : radek)));
  const kus = (typ, obsah) => { const t = Buffer.concat([Buffer.from(typ, 'latin1'), obsah]); const d = Buffer.alloc(4); d.writeUInt32BE(obsah.length); const c = Buffer.alloc(4); c.writeUInt32BE(zlib.crc32(t)); return Buffer.concat([d, t, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), kus('IHDR', ihdr), kus('IDAT', zlib.deflateSync(data)), kus('IEND', Buffer.alloc(0))]);
}
const obsahPrilohy = (def) => (def === 'png' ? png() : pdf(def));

// Maly platny PDF soubor s nekolika radky textu (bez diakritiky, vestavene pismo Helvetica).
function pdf(radky) {
  const cisty = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\x20-\x7e]/g, '?').replace(/([()\\])/g, '\\$1');
  const obsah = 'BT /F1 13 Tf 60 780 Td 20 TL ' + ['UKAZKA - zkusebni rezim aplikace Obecni agenda', '', ...radky].map((r) => `(${cisty(r)}) Tj T*`).join(' ') + ' ET';
  const objekty = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${obsah.length} >>\nstream\n${obsah}\nendstream`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  let out = '%PDF-1.4\n';
  const pozice = [];
  objekty.forEach((o, i) => { pozice.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = out.length;
  out += `xref\n0 ${objekty.length + 1}\n0000000000 65535 f \n${pozice.map((p) => String(p).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size ${objekty.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

function zapis(slozka, soubory, nazev, obsah) {
  fs.mkdirSync(slozka, { recursive: true });
  fs.writeFileSync(path.join(slozka, nazev), obsah);
  soubory.push(nazev);
}

const emaily = (dni) => EMAILY.filter((e) => e[0] <= (+dni || 30)).map((e, i) => ({
  uid: 900001 + EMAILY.indexOf(e), mid: `<ukazka-${EMAILY.indexOf(e) + 1}@agenda.test>`, datum: pred(e[0], e[1], e[2]), od: e[3], predmet: e[4], priloh: e[6].length, demo: true,
}));

function ulozEmail(uid, slozka) {
  const e = EMAILY[uid - 900001];
  if (!e) throw new Error('Ukázková zpráva neexistuje.');
  const soubory = [];
  zapis(slozka, soubory, 'zprava.txt', `UKÁZKA – zkušební režim, zpráva je vymyšlená.\r\n\r\nOd: ${e[3]}\r\nKomu: urad@obec.example\r\nDatum: ${new Date(pred(e[0], e[1], e[2])).toLocaleString('cs-CZ')}\r\nPředmět: ${e[4]}\r\n\r\n${e[5].replace(/\n/g, '\r\n')}\r\n`);
  for (const [nazev, def] of e[6]) zapis(slozka, soubory, nazev, obsahPrilohy(def));
  return { soubory, text: e[5] };
}

const datovky = (dni) => DATOVKY.filter((d) => d[0] <= (+dni || 30)).map((d) => ({
  id: d[3], schranka: 'uk' + d[3].slice(-5), datum: pred(d[0], d[1], d[2]), od: d[4], adresa: d[5], predmet: d[6], cj: d[7], znacka: d[8], velikost: '48', demo: true,
}));

function ulozDatovku(id, slozka) {
  const d = DATOVKY.find((x) => x[3] === String(id));
  if (!d) throw new Error('Ukázková zpráva neexistuje.');
  const soubory = [];
  zapis(slozka, soubory, `DZ_${d[3]}_UKAZKA.txt`, `UKÁZKA – zkušební režim, datová zpráva je vymyšlená.\r\nU skutečné zprávy se zde uloží podepsaný soubor .zfo.\r\n\r\nID zprávy: ${d[3]}\r\nOdesílatel: ${d[4]}, ${d[5]}\r\nVěc: ${d[6]}\r\nČíslo jednací odesílatele: ${d[7]}\r\nSpisová značka odesílatele: ${d[8] || '-'}\r\nDodáno: ${new Date(pred(d[0], d[1], d[2])).toLocaleString('cs-CZ')}\r\n`);
  for (const [nazev, radky] of d[9]) zapis(slozka, soubory, nazev, pdf(radky));
  return { soubory, upozorneni: '' };
}

// Nahled zpravy pred zaevidovanim: prilohy se zapisi do docasne slozky nahledu.
function nahledEmailu(uid, cache) {
  const i = uid - 900001, e = EMAILY[i];
  if (!e) throw new Error('Ukázková zpráva neexistuje.');
  const soubory = [];
  for (const [nazev, def] of e[6]) zapis(cache, soubory, nazev, obsahPrilohy(def));
  return { k: 'n', slozka: path.basename(cache), od: e[3], komu: 'urad@obec.example', datum: pred(e[0], e[1], e[2]), predmet: e[4], html: EMAIL_HTML[i] || '', text: e[5],
    prilohy: soubory.map((n) => ({ nazev: n, velikost: fs.statSync(path.join(cache, n)).size })) };
}

function nahledDatovky(id, cache) {
  const d = DATOVKY.find((x) => x[3] === String(id));
  if (!d) throw new Error('Ukázková zpráva neexistuje.');
  const soubory = [];
  for (const [nazev, radky] of d[9]) zapis(cache, soubory, nazev, pdf(radky));
  return { k: 'n', slozka: path.basename(cache), html: '', text: '', prilohy: soubory.map((n) => ({ nazev: n, velikost: fs.statSync(path.join(cache, n)).size })) };
}

module.exports = { emaily, ulozEmail, datovky, ulozDatovku, nahledEmailu, nahledDatovky };
