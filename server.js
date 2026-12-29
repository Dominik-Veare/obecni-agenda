// Obecni agenda - maly lokalni server bez zavislosti.
// Spousti se pres Spustit.bat, data jsou v data/obec.json.
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFile, spawn } = require('child_process');
const email = require('./email');
const datovka = require('./datovka');
const zaloha = require('./zaloha');
const ai = require('./ai');
const sdileni = require('./sdileni');
const gkalendar = require('./gkalendar');
const webdeska = require('./webdeska');
const uloziste = require('./uloziste');
const texty = require('./texty');
const skeny = require('./skeny');
const nazvy = require('./nazvy');
const profil = require('./profil');

// AGENDA_PORT a AGENDA_DATA slouzi jen pro zkouseni: druha kopie aplikace nad zkusebnimi daty
const PORT = +process.env.AGENDA_PORT || 4780;
const ROOT = __dirname;
const PUBLIC = path.join(ROOT, 'public');
const DATA_DIR = process.env.AGENDA_DATA || path.join(ROOT, 'data');
const DATA_FILE = path.join(DATA_DIR, 'obec.json');
const PIN_FILE = path.join(DATA_DIR, 'pin.json');
const BACKUP_DIR = path.join(DATA_DIR, 'zalohy');
const SEED_FILE = path.join(ROOT, 'vychozi-data.json');
const crypto = require('crypto');
// Otisk slozky dat. Okno aplikace podle nej pozna, jestli sluzba, ktera uz na portu bezi, pracuje nad stejnymi daty.
const OTISK_DAT = crypto.createHash('sha256').update(process.platform === 'win32' ? path.resolve(DATA_DIR).toLowerCase() : path.resolve(DATA_DIR)).digest('hex').slice(0, 16);

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
};

function ensureData() {
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  if (fs.existsSync(DATA_FILE)) return;
  // Vychozi data se zakladaji jen ve slozce, kde aplikace jeste nepracovala. Kdyz hlavni soubor zmizel ze slozky,
  // ktera uz data mela (kopie, prilohy, nastaveni), nesmi ho potichu nahradit prazdny: sdileni by prazdny stav
  // odeslalo na Disk a zaloha zazalohovala. Rozhrani v tom pripade nabidne navrat k denni kopii.
  if (slozkaUzPouzita()) return;
  // cteni a zapis misto kopirovani: vychozi data jsou v nainstalovane aplikaci uvnitr archivu programu
  fs.writeFileSync(DATA_FILE, fs.readFileSync(SEED_FILE));
}
function slozkaUzPouzita() {
  try {
    if (fs.readdirSync(BACKUP_DIR).some((n) => /^(obec-\d{4}-\d{2}-\d{2}\.json|pred-|poskozeny-)/.test(n))) return true;
    const prilohy = path.join(DATA_DIR, 'prilohy');
    if (fs.existsSync(prilohy) && fs.readdirSync(prilohy).length) return true;
    return ['zpravy.json', 'sdileni.json', 'zalohovani.json', 'email.json', 'email2.json', 'datovka.json'].some((s) => fs.existsSync(path.join(DATA_DIR, s)));
  } catch (e) { return false; }
}

const { zapisBezpecne } = uloziste;

// bezZprav: rozhrani zpravy neposlalo, protoze se od revize na disku nezmenily (viz uloziste.zapisBezZprav)
function saveData(text, bezZprav) {
  const d = JSON.parse(text); // odmitne poskozena data
  // pojistka proti prepsani dat necim, co neni stav aplikace (napr. prazdny objekt po chybe v rozhrani)
  if (!uloziste.jeStav(d)) throw new Error('neuplna data');
  if (!bezZprav && ['email', 'email2', 'datovka'].some((k) => d[k] && d[k].zpravy === null)) throw new Error('chybi zpravy');
  // jedna zaloha denne: stav pred prvni zmenou toho dne (podle mistniho data, ne UTC)
  const ted = new Date(), dve = (n) => String(n).padStart(2, '0');
  const day = `${ted.getFullYear()}-${dve(ted.getMonth() + 1)}-${dve(ted.getDate())}`;
  const backup = path.join(BACKUP_DIR, `obec-${day}.json`);
  // kopie obsahuje cely stav vcetne zprav, aby se z ni dala data vratit i sama o sobe
  if (!fs.existsSync(backup) && fs.existsSync(DATA_FILE)) zapisBezpecne(backup, uloziste.ctiCele(DATA_DIR));
  if (bezZprav) return uloziste.zapisBezZprav(DATA_DIR, d);
  uloziste.zapisCele(DATA_DIR, d, JSON.stringify(d, null, 2));   // rozhrani posila data bez odsazeni, na disku zustavaji citelna
}

// Dve okna nad stejnymi daty: kazde uklada cely stav, takze by starsi okno prepsalo praci novejsiho. Rozhrani proto
// posila, ze ktere revize vychazi; kdyz na disku mezitim vznikla jina, zapis se odmitne a rozhodne uzivatel.
// Vlastni zapis tehoz okna, na ktery se odpoved ztratila, se za cizi nepovazuje.
let posledniZapis = { okno: '', revize: '' };
function jeCiziZmena(req) {
  const zaklad = req.headers['x-agenda-revize'], okno = String(req.headers['x-agenda-okno'] || '');
  if (!zaklad) return false;   // zkousky a nastroje bez udaje o revizi
  let ted;
  try { ted = uloziste.revize(DATA_DIR); } catch (e) { return false; }   // soubor s daty chybi: neni co prepsat
  return zaklad !== ted && !(okno && okno === posledniZapis.okno && posledniZapis.revize === ted);
}

// Hlavni soubor dat nejde precist (vypadek disku, zasah jineho programu). Rozhrani pak nabidne navrat k denni kopii
// (stav pred prvni zmenou daneho dne), pripadne zalozeni prazdnych dat, do kterych jde obnovit uplna zaloha.
function citelnaData(soubor) {
  try { const d = JSON.parse(fs.readFileSync(soubor, 'utf8')); return !!(d && typeof d === 'object' && d.obec && Array.isArray(d.zasedani)); } catch (e) { return false; }
}
const DENNI_KOPIE = /^obec-(\d{4}-\d{2}-\d{2})\.json$/;
function stavDat() {
  if (citelnaData(DATA_FILE)) return { poskozeno: false, kopie: [] };
  let jmena = [];
  try { jmena = fs.readdirSync(BACKUP_DIR).filter((n) => DENNI_KOPIE.test(n)).sort().reverse(); } catch (e) { /* zadne kopie */ }
  const kopie = [];
  for (const n of jmena) {
    if (kopie.length >= 10) break;
    if (citelnaData(path.join(BACKUP_DIR, n))) kopie.push({ nazev: n, den: DENNI_KOPIE.exec(n)[1] });
  }
  return { poskozeno: true, kopie };
}
function nahradPoskozenaData({ nazev, prazdna }) {
  if (citelnaData(DATA_FILE)) throw new Error('Soubor s daty je v pořádku, náhrada není potřeba.');
  const zdroj = prazdna ? SEED_FILE : path.join(BACKUP_DIR, String(nazev || ''));
  if (!prazdna && !DENNI_KOPIE.test(String(nazev || ''))) throw new Error('Neplatný název kopie.');
  if (!citelnaData(zdroj)) throw new Error('Kopie dat není čitelná.');
  // poskozeny soubor se nemaze: odlozi se mezi kopie, kdyby z nej slo jeste neco zachranit
  const ted = new Date(), dve = (n) => String(n).padStart(2, '0');
  const razitko = `${ted.getFullYear()}-${dve(ted.getMonth() + 1)}-${dve(ted.getDate())}_${dve(ted.getHours())}${dve(ted.getMinutes())}${dve(ted.getSeconds())}`;
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  // cteni a zapis misto kopirovani: vychozi data jsou v nainstalovane aplikaci uvnitr archivu programu
  const obsah = fs.readFileSync(zdroj);
  if (fs.existsSync(DATA_FILE)) fs.copyFileSync(DATA_FILE, path.join(BACKUP_DIR, `poskozeny-${razitko}.json`));
  zapisBezpecne(DATA_FILE, obsah);
}

// Uklid dennich kopii dat (data/zalohy/obec-RRRR-MM-DD.json): poslednich 30 kopii zustava vsechny, ze starsich prvni
// kopie v mesici po dobu dvou let a z jeste starsich prvni v roce. Stavy odlozene pred nactenim z Disku: poslednich 10.
const KOPII_VSECH = 30;
function uklidKopii(dnes = new Date()) {
  let smazano = 0;
  try {
    // dokud jsou v datech znaky poskozene starsi verzi, kopie se nemazou: oprava z nich bere puvodni zneni
    if (uloziste.ctiCele(DATA_DIR).toString('utf8').includes('\ufffd')) return 0;
    const jmena = fs.readdirSync(BACKUP_DIR).filter((n) => DENNI_KOPIE.test(n)).sort().reverse();
    const hranice = `${dnes.getFullYear() - 2}-${String(dnes.getMonth() + 1).padStart(2, '0')}`;
    const prvni = new Map();   // obdobi (mesic nebo rok) -> nejstarsi kopie v nem
    for (const n of jmena.slice(KOPII_VSECH)) {
      const den = DENNI_KOPIE.exec(n)[1], mesic = den.slice(0, 7);
      prvni.set(mesic >= hranice ? mesic : den.slice(0, 4), n);   // jmena jdou od nejnovejsiho, zustane nejstarsi
    }
    const ponechat = new Set([...jmena.slice(0, KOPII_VSECH), ...prvni.values()]);
    for (const n of jmena) if (!ponechat.has(n)) { fs.rmSync(path.join(BACKUP_DIR, n), { force: true }); smazano += 1; }
    const odlozene = fs.readdirSync(BACKUP_DIR).filter((n) => n.startsWith('pred-nactenim-')).sort().reverse();
    for (const n of odlozene.slice(10)) fs.rmSync(path.join(BACKUP_DIR, n), { recursive: true, force: true });
  } catch (e) { /* uklid se zkusi priste */ }
  return smazano;
}
function prehledKopii() {
  try {
    const dny = fs.readdirSync(BACKUP_DIR).filter((n) => DENNI_KOPIE.test(n)).map((n) => DENNI_KOPIE.exec(n)[1]).sort();
    return { pocet: dny.length, od: dny[0] || '', do: dny[dny.length - 1] || '' };
  } catch (e) { return { pocet: 0, od: '', do: '' }; }
}

// Oprava znaku poskozenych verzemi do 1.6.1 (v textu po nich zustal znak U+FFFD): puvodni zneni se hleda
// v dennich kopiich dat a v kopiich odlozenych pred obnovou. Vraci { poskozeny text: puvodni text } jen tam,
// kde kopie obsahuji prave jedno zneni, ktere se s poskozenym shoduje ve vsech neposkozenych znacich.
function opravyZnaku(texty) {
  const hledane = [...new Set((Array.isArray(texty) ? texty : []).filter((t) => typeof t === 'string' && t.includes('\ufffd')))].slice(0, 5000).map((t) => {
    const casti = t.split(/\ufffd+/);
    const pevne = casti.reduce((n, c) => n + c.length, 0), mezer = casti.length - 1;
    return { t, vzor: new RegExp('^' + casti.map((c) => c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('[^\\ufffd]') + '$', 'su'), min: pevne + mezer, max: pevne + 2 * mezer, nalezy: new Set() };
  });
  if (!hledane.length) return {};
  const kopie = [];
  try {
    for (const n of fs.readdirSync(BACKUP_DIR)) {
      if (/^obec-\d{4}-\d{2}-\d{2}\.json$/.test(n)) kopie.push(path.join(BACKUP_DIR, n));
      else if (n.startsWith('pred-obnovou-')) kopie.push(path.join(BACKUP_DIR, n, 'obec.json'));
    }
  } catch (e) { /* zadne kopie */ }
  const videne = new Set();
  const projdi = (o) => {
    if (typeof o === 'string') {
      if (o.includes('\ufffd') || videne.has(o)) return;
      videne.add(o);
      for (const h of hledane) if (o.length >= h.min && o.length <= h.max && h.vzor.test(o)) h.nalezy.add(o);
    } else if (o && typeof o === 'object') for (const v of Object.values(o)) projdi(v);
  };
  for (const soubor of kopie) {
    try { projdi(JSON.parse(fs.readFileSync(soubor, 'utf8'))); } catch (e) { /* necitelna kopie se preskoci */ }
  }
  const opravy = {};
  for (const h of hledane) if (h.nalezy.size === 1) opravy[h.t] = [...h.nalezy][0];
  return opravy;
}

// Prevod dokumentu na skutecny .docx pres LibreOffice (pokud je nainstalovany).
const SOFFICE = ['C:\\Program Files\\LibreOffice\\program\\soffice.exe', 'C:\\Program Files (x86)\\LibreOffice\\program\\soffice.exe', '/usr/bin/soffice'].find((p) => fs.existsSync(p));

function exportDocx(html, done, format = 'docx') {
  if (!SOFFICE) return done(new Error('LibreOffice neni nainstalovany'));
  const znak = fs.readFileSync(nazvy.znakObce(DATA_DIR)).toString('base64');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'obecni-agenda-'));
  const vstup = path.join(tmp, 'dokument.html');
  fs.writeFileSync(vstup, html.split('src="znak.png"').join(`src="data:image/png;base64,${znak}"`), 'utf8');
  // vlastni profil, aby prevod nekolidoval s otevrenym LibreOffice uzivatele
  const profil = 'file:///' + path.join(os.tmpdir(), 'obecni-agenda-lo-profil').replace(/\\/g, '/');
  const args = [`-env:UserInstallation=${profil}`, '--headless', '--infilter=HTML (StarWriter)', '--convert-to', format, '--outdir', tmp, vstup];
  execFile(SOFFICE, args, { timeout: 90000, windowsHide: true }, (err) => {
    let buf = null;
    try { buf = fs.readFileSync(path.join(tmp, `dokument.${format}`)); } catch (e) { err = err || e; }
    fs.rm(tmp, { recursive: true, force: true }, () => {});
    done(buf ? null : err, buf);
  });
}

// PDF primo z vykreslovaciho jadra aplikace (jen kdyz server bezi uvnitr Electronu).
// Zapati se tiskne jako skutecne zapati stranky: je dole na kazdem listu, ne za textem.
let electron = null;
try { if (process.versions.electron) electron = require('electron'); } catch (e) { /* bezi mimo Electron */ }

async function pdfChromium(html, zapatiText, naSirku, slavnostni) {
  const znak = fs.readFileSync(nazvy.znakObce(DATA_DIR)).toString('base64');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'obecni-agenda-'));
  const vstup = path.join(tmp, 'dokument.html');
  fs.writeFileSync(vstup, html.replace(/@page\s*\{[^}]*\}/gi, '').split('src="znak.png"').join(`src="data:image/png;base64,${znak}"`), 'utf8');
  const okno = new electron.BrowserWindow({ show: false, webPreferences: { javascript: false, sandbox: true } });
  try {
    await okno.loadFile(vstup);
    const esc = (t) => String(t || '').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
    // slavnostni list (podekovani, diplom) je cela strana s vlastnim rameckem: bez okraju, zahlavi a zapati
    if (slavnostni) return await okno.webContents.printToPDF({ pageSize: 'A4', printBackground: true, displayHeaderFooter: false, margins: { top: 0, bottom: 0, left: 0, right: 0 }, preferCSSPageSize: true });
    return await okno.webContents.printToPDF({
      pageSize: 'A4', landscape: !!naSirku, printBackground: true, displayHeaderFooter: true,
      margins: { top: 0.75, bottom: 0.95, left: 0.79, right: 0.79 },
      headerTemplate: '<span></span>',
      footerTemplate: `<div style="width:100%;margin:0 0.79in;padding-top:5px;border-top:0.75pt solid #b9b3ab;font-family:'Segoe UI',Arial,sans-serif;font-size:11px;color:#6b655f;-webkit-print-color-adjust:exact">${esc(zapatiText)}</div>`,
    });
  } finally {
    okno.destroy();
    fs.rm(tmp, { recursive: true, force: true }, () => {});
  }
}

// PDF dokumentu: v aplikaci pres jeji jadro, jinak nahradne pres LibreOffice (zapati vlozi do textu jako zapati stranky).
function exportPdf(html, zapatiText, done, naSirku, slavnostni) {
  if (electron) return pdfChromium(html, zapatiText, naSirku, slavnostni).then((buf) => done(null, buf), (e) => done(e)).catch((e) => { try { done(e); } catch (x) { /* odpoved uz odesla */ } });
  const zapati = `<div title="footer"><p style="margin:0;font-size:8.5pt;color:#6b655f">${String(zapatiText || '').replace(/[&<>]/g, '')}</p></div>`;
  exportDocx(slavnostni ? html : html.replace('</body>', zapati + '</body>'), done, 'pdf');
}

const exportPdfAsync = (html, zapatiText, naSirku) => new Promise((resolve, reject) => {
  exportPdf(html, zapatiText, (err, pdf) => (err ? reject(err) : resolve(pdf)), naSirku, false);
});

function prevedOfficeNaPdf(soubor) {
  return new Promise((resolve, reject) => {
    if (!SOFFICE) return reject(new Error('LibreOffice není nainstalovaný'));
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'obecni-agenda-sanon-'));
    const prip = path.extname(soubor);
    const vstup = path.join(tmp, 'priloha' + prip);
    fs.copyFileSync(soubor, vstup);
    const profil = 'file:///' + path.join(os.tmpdir(), 'obecni-agenda-lo-profil').replace(/\\/g, '/');
    execFile(SOFFICE, [`-env:UserInstallation=${profil}`, '--headless', '--convert-to', 'pdf', '--outdir', tmp, vstup], { timeout: 90000, windowsHide: true }, (err) => {
      let buf = null;
      try { buf = fs.readFileSync(path.join(tmp, 'priloha.pdf')); } catch (e) { err = err || e; }
      fs.rm(tmp, { recursive: true, force: true }, () => {});
      if (buf) resolve(buf); else reject(err || new Error('Převod se nepovedl'));
    });
  });
}

// Zpracuje jednu cast sanonu na PDF buffer a vrati pocet stran (pouziva se pro presne strankovani obsahu i slouceni PDF).
async function prevedCastSanonu(c, vychoziZapati, jenPocetStran = false) {
  const { PDFDocument } = require('pdf-lib');
  const escH = (s) => String(s || '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const nahradniPdf = async (nadpis, zprava) => {
    if (jenPocetStran) return { pdfBuf: null, stran: 1 };
    const html = `<!doctype html><html lang="cs"><head><meta charset="utf-8"><style>@page{margin:2cm}body{font-family:"Segoe UI",Arial,sans-serif;font-size:11pt;line-height:1.5}</style></head><body><h2 style="margin-top:0">${escH(nadpis)}</h2><p>${escH(zprava)}</p></body></html>`;
    const pdfBuf = await exportPdfAsync(html, vychoziZapati, false);
    const src = await PDFDocument.load(pdfBuf, { ignoreEncryption: true });
    return { pdfBuf, stran: src.getPageCount() };
  };

  if (c.typ === 'html') {
    const pdfBuf = await exportPdfAsync(String(c.html || ''), c.zapati ?? vychoziZapati, !!c.sirka);
    const src = await PDFDocument.load(pdfBuf, { ignoreEncryption: true });
    return { pdfBuf, stran: src.getPageCount() };
  }
  if (c.typ !== 'soubor') return { pdfBuf: null, stran: 0 };

  const dok = String(c.dok || '');
  const nazev = path.basename(String(c.nazev || '')).replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').trim();
  if (!/^[a-z0-9]+(-[a-z0-9]+)?$/i.test(dok) || !nazev) return { pdfBuf: null, stran: 0 };
  const slozka = path.resolve(PRILOHY_DIR, dok);
  const soubor = path.resolve(slozka, nazev);
  if (!soubor.startsWith(slozka + path.sep) || !fs.existsSync(soubor)) {
    return nahradniPdf(`Příloha ${c.cj ? 'k ' + c.cj + ': ' : ''}${nazev}`, 'Soubor přílohy nebyl nalezen na disku.');
  }
  const ext = path.extname(soubor).toLowerCase();
  try {
    if (ext === '.pdf') {
      const pdfBuf = fs.readFileSync(soubor);
      const src = await PDFDocument.load(pdfBuf, { ignoreEncryption: true });
      return { pdfBuf, stran: src.getPageCount() };
    }
    if (['.png', '.jpg', '.jpeg', '.gif', '.webp', '.bmp'].includes(ext)) {
      if (jenPocetStran) return { pdfBuf: null, stran: 1 };
      const mime = NAHLED_TYPY[ext] || 'image/png';
      const b64 = fs.readFileSync(soubor).toString('base64');
      const html = `<!doctype html><html lang="cs"><head><meta charset="utf-8"><style>@page{margin:1.5cm}body{font-family:"Segoe UI",Arial,sans-serif;margin:0}p{font-size:9pt;color:#555;margin:0 0 8pt}img{max-width:100%;max-height:232mm;display:block;margin:0 auto;page-break-inside:avoid}</style></head><body><p>Příloha${c.cj ? ' k č. j. ' + escH(c.cj) : ''}: ${escH(nazev)}</p><img src="data:${mime};base64,${b64}"></body></html>`;
      const pdfBuf = await exportPdfAsync(html, vychoziZapati, false);
      const src = await PDFDocument.load(pdfBuf, { ignoreEncryption: true });
      return { pdfBuf, stran: src.getPageCount() };
    }
    if (['.txt', '.csv'].includes(ext)) {
      const obsah = fs.readFileSync(soubor, 'utf8');
      const html = `<!doctype html><html lang="cs"><head><meta charset="utf-8"><style>@page{margin:2cm}body{font-family:"Segoe UI",Arial,sans-serif;font-size:10pt}pre{white-space:pre-wrap;word-break:break-word;font-family:Consolas,monospace;font-size:9pt}</style></head><body><p style="font-size:9pt;color:#555">Příloha${c.cj ? ' k č. j. ' + escH(c.cj) : ''}: ${escH(nazev)}</p><pre>${escH(obsah)}</pre></body></html>`;
      const pdfBuf = await exportPdfAsync(html, vychoziZapati, false);
      const src = await PDFDocument.load(pdfBuf, { ignoreEncryption: true });
      return { pdfBuf, stran: src.getPageCount() };
    }
    if (['.docx', '.doc', '.odt', '.rtf', '.xlsx', '.xls', '.ods'].includes(ext)) {
      const pdfBuf = await prevedOfficeNaPdf(soubor);
      const src = await PDFDocument.load(pdfBuf, { ignoreEncryption: true });
      return { pdfBuf, stran: src.getPageCount() };
    }
    return nahradniPdf(`Příloha${c.cj ? ' k č. j. ' + c.cj : ''}: ${nazev}`, 'Tento typ souboru nejde vložit automaticky do PDF šanonu. Vytiskněte ho prosím samostatně z detailu spisu.');
  } catch (e) {
    return nahradniPdf(`Příloha${c.cj ? ' k č. j. ' + c.cj : ''}: ${nazev}`, `Přílohu se nepodařilo automaticky sloučit do PDF (${e.message}). Vytiskněte ji prosím samostatně.`);
  }
}

// Spocita presny pocet stran jednotlivych dokumentu (list dokumentu + jeho vybrane prilohy) pro jednostranny tisk sanonu.
async function spocitejStranySanonu(skupiny, vychoziZapati) {
  const vysledky = {};
  for (const s of skupiny || []) {
    let celkem = 0;
    for (const c of s.casti || []) {
      const r = await prevedCastSanonu(c, vychoziZapati, true);
      celkem += r.stran || 0;
    }
    vysledky[s.id] = Math.max(1, celkem);
  }
  return vysledky;
}

// Sestavi jedno vysledne PDF sanonu: HTML casti (podaci denik, obsah, dopisy, spisove listy) + vybrane prilohy (PDF, obrazky, text, Office) v presnem poradi.
async function sestavSanonPdf(casti, vychoziZapati) {
  const { PDFDocument } = require('pdf-lib');
  const vysledek = await PDFDocument.create();
  for (const c of casti || []) {
    const { pdfBuf } = await prevedCastSanonu(c, vychoziZapati, false);
    if (!pdfBuf) continue;
    const src = await PDFDocument.load(pdfBuf, { ignoreEncryption: true });
    const stranky = await vysledek.copyPages(src, src.getPageIndices());
    for (const s of stranky) vysledek.addPage(s);
  }
  return Buffer.from(await vysledek.save());
}

function vlastniStranka(req) {
  const origin = req.headers.origin;
  return !origin || origin === `http://127.0.0.1:${PORT}` || origin === `http://localhost:${PORT}`;
}

// Server je jen pro okno aplikace na tomto pocitaci. Pozadavek s jinou hlavickou Host prisel pres cizi domenu
// nasmerovanou na 127.0.0.1 (DNS rebinding) a k datum se dostat nesmi.
const mistniHost = (req) => [`127.0.0.1:${PORT}`, `localhost:${PORT}`].includes(String(req.headers.host || '').toLowerCase());

// odpoved k rozpracovanemu pozadavku, aby slo ohlasit chybu vzniklou az pri zpracovani tela
const odpovedi = new WeakMap();
function chybaPozadavku(req, e) {
  const res = odpovedi.get(req);
  try { if (res && !res.headersSent) send(res, 500, 'Chyba serveru: ' + e.message); else if (res) res.destroy(); } catch (e2) { /* spojeni uz je zavrene */ }
}

// Telo pozadavku se sklada z bajtu a na text se prevadi az cele: znak s diakritikou muze byt rozdeleny mezi dve casti prenosu.
// Prilis velke telo se docte a zahodi, aby rozhrani dostalo srozumitelnou odpoved misto preruseneho spojeni.
function telo(req, done, limit = 20e6) {
  const casti = [];
  let delka = 0, prilis = false;
  req.on('data', (c) => { delka += c.length; if (delka > limit) { prilis = true; casti.length = 0; } else casti.push(c); });
  req.on('end', () => {
    if (prilis) {
      const res = odpovedi.get(req);
      if (res && !res.headersSent) send(res, 413, `Požadavek je příliš velký (${Math.ceil(delka / 1e6)} MB, nejvýše ${Math.round(limit / 1e6)} MB).`);
      return;
    }
    // chyba pri zpracovani (plny disk, neplatny nazev souboru) nesmi shodit celou aplikaci
    try { const v = done(Buffer.concat(casti)); if (v && typeof v.catch === 'function') v.catch((e) => chybaPozadavku(req, e)); } catch (e) { chybaPozadavku(req, e); }
  });
}

// ---------- prilohy k dokumentum (data/prilohy/<id zaznamu>/<soubor>) ----------
const PRILOHY_DIR = path.join(DATA_DIR, 'prilohy');
// docasne ulozene prilohy zprav, ktere si uzivatel jen prohlizi (jeste nejsou v evidenci)
const NAHLEDY_DIR = path.join(DATA_DIR, 'nahledy');
// typy, ktere se smi zobrazit primo v okne aplikace; vse ostatni se jen nabidne k ulozeni
const NAHLED_TYPY = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.bmp': 'image/bmp', '.pdf': 'application/pdf', '.txt': 'text/plain; charset=utf-8' };

function uklidNahledu() {
  try {
    for (const n of fs.readdirSync(NAHLEDY_DIR)) {
      const p = path.join(NAHLEDY_DIR, n);
      if (Date.now() - fs.statSync(p).mtimeMs > 7 * 86400000) fs.rmSync(p, { recursive: true, force: true });
    }
  } catch (e) { /* slozka jeste neexistuje */ }
}
// pripony, ktere se smi rovnou otevrit ve vychozim programu; ostatni se jen ukazou ve slozce
const BEZPECNE_PRIPONY = ['.pdf', '.doc', '.docx', '.odt', '.rtf', '.txt', '.xls', '.xlsx', '.ods', '.csv', '.jpg', '.jpeg', '.png', '.gif', '.tif', '.tiff', '.zfo', '.eml', '.msg', '.zip'];

// Adobe Acrobat (i Reader) pro podepisovani; hleda se pri kazdem dotazu, aby se poznala i pozdejsi instalace
const najdiAcrobat = () => ['C:\\Program Files\\Adobe\\Acrobat DC\\Acrobat\\Acrobat.exe', 'C:\\Program Files (x86)\\Adobe\\Acrobat DC\\Acrobat\\Acrobat.exe',
  'C:\\Program Files\\Adobe\\Acrobat Reader DC\\Reader\\AcroRd32.exe', 'C:\\Program Files (x86)\\Adobe\\Acrobat Reader DC\\Reader\\AcroRd32.exe'].find((p) => fs.existsSync(p));

function cestaPrilohy(url, zaklad = PRILOHY_DIR) {
  const z = url.searchParams.get('z') || '';
  if (!/^[a-z0-9]+(-[a-z0-9]+)?$/i.test(z)) return null;
  const slozka = path.join(zaklad, z);
  const n = url.searchParams.get('n');
  if (n === null) return { slozka, soubor: null };
  const nazev = path.basename(n).replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').trim();
  if (!nazev || nazev.startsWith('.')) return null;
  const soubor = path.resolve(slozka, nazev);
  if (!soubor.startsWith(slozka + path.sep)) return null;
  return { slozka, soubor, nazev };
}

function obsluhaPriloh(req, res, url) {
  const zNahledu = url.searchParams.get('k') === 'n';
  if (zNahledu && url.pathname !== '/api/priloha-otevrit') return send(res, 400, 'Neplatny pozadavek');
  const c = cestaPrilohy(url, zNahledu ? NAHLEDY_DIR : PRILOHY_DIR);
  if (!c) return send(res, 400, 'Neplatny nazev');
  if (url.pathname === '/api/priloha-otevrit' && req.method === 'POST') {
    if (!c.soubor || !fs.existsSync(c.soubor)) return send(res, 404, 'Nenalezeno');
    const acrobat = url.searchParams.get('program') === 'acrobat' && path.extname(c.soubor).toLowerCase() === '.pdf' && najdiAcrobat();
    if (acrobat) {
      spawn(acrobat, [c.soubor], { detached: true, stdio: 'ignore' }).unref();
      return send(res, 200, '{"ok":true}', TYPES['.json']);
    }
    const bezpecna = BEZPECNE_PRIPONY.includes(path.extname(c.soubor).toLowerCase()) && !url.searchParams.get('slozka');
    execFile('explorer.exe', bezpecna ? [c.soubor] : [`/select,${c.soubor}`], () => {});
    return send(res, 200, '{"ok":true}', TYPES['.json']);
  }
  if (req.method === 'POST' && c.soubor) {
    return telo(req, (buf) => {
      fs.mkdirSync(c.slozka, { recursive: true });
      // stejny nazev neprepisovat, pridat poradove cislo
      let cil = c.soubor, i = 2;
      const { name, ext } = path.parse(c.soubor);
      while (fs.existsSync(cil)) cil = path.join(c.slozka, `${name} (${i++})${ext}`);
      fs.writeFileSync(cil, buf);
      send(res, 200, JSON.stringify({ nazev: path.basename(cil) }), TYPES['.json']);
    }, 60e6);
  }
  if (req.method === 'DELETE') {
    fs.rmSync(c.soubor || c.slozka, { recursive: true, force: true });
    return send(res, 200, '{"ok":true}', TYPES['.json']);
  }
  return send(res, 405, 'Nepodporovano');
}

function send(res, code, body, type = 'text/plain; charset=utf-8') {
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(body);
}

// Zabezpeceni aplikace PINem: uklada se pouze sul a scrypt hash v data/pin.json (nikdy v obec.json).
let pinOdemceno = false;
let pinChyby = 0;
let pinBlokDo = 0;
function nactiPin() {
  try {
    const d = JSON.parse(fs.readFileSync(PIN_FILE, 'utf8'));
    return d && typeof d.salt === 'string' && typeof d.hash === 'string' ? d : null;
  } catch (e) { return null; }
}
const pinZapnuty = () => !!nactiPin();
// Zamcena aplikace nepusti k zadne sluzbe (data, prilohy, nastaveni, zalohy, odesilani) krome odemceni a udaju, bez
// kterych by se nevykreslila zamykaci obrazovka. Nova sluzba je tak zamcena sama od sebe.
const BEZ_PINU = ['/api/pin', '/api/pin/overit', '/api/pin/nastavit', '/api/pin/zamknout', '/api/verze', '/api/tema'];
const zamceno = (cesta) => cesta.startsWith('/api/') && !BEZ_PINU.includes(cesta) && !pinOdemceno && pinZapnuty();
function overPinHash(pin, zaznam) {
  if (!zaznam) return false;
  const a = crypto.scryptSync(String(pin || ''), zaznam.salt, 32);
  const b = Buffer.from(zaznam.hash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// Omezeni pokusu plati pro odemknuti i pro zmenu PINu dohromady: po peti chybach se pul minuty neoveruje nic.
function pinBlokovan(res) {
  if (Date.now() >= pinBlokDo) return false;
  send(res, 429, `Příliš mnoho chybných pokusů. Zkuste to za ${Math.ceil((pinBlokDo - Date.now()) / 1000)} s.`);
  return true;
}
function pinSouhlasi(pin, zaznam) {
  if (overPinHash(pin, zaznam)) { pinChyby = 0; pinBlokDo = 0; return true; }
  pinChyby += 1;
  if (pinChyby >= 5) { pinBlokDo = Date.now() + 30000; pinChyby = 0; }
  return false;
}

function obsluha(req, res) {
  if (!mistniHost(req)) return send(res, 403, 'Zakazano');
  odpovedi.set(req, res);
  const url = new URL(req.url, 'http://localhost');
  if (zamceno(url.pathname)) return send(res, 401, 'Aplikace je zamčená PINem.');

  if (url.pathname === '/api/pin' && req.method === 'GET') {
    const zapnuty = pinZapnuty();
    return send(res, 200, JSON.stringify({ zapnuty, odemceno: !zapnuty || pinOdemceno }), TYPES['.json']);
  }
  if (url.pathname === '/api/pin/overit' && req.method === 'POST') {
    if (!vlastniStranka(req)) return send(res, 403, 'Zakazano');
    return telo(req, (buf) => {
      const z = nactiPin();
      if (!z) { pinOdemceno = true; return send(res, 200, '{"ok":true}', TYPES['.json']); }
      if (pinBlokovan(res)) return;
      let d;
      try { d = JSON.parse(buf.toString('utf8')); } catch (e) { return send(res, 400, 'Neplatna data'); }
      if (!pinSouhlasi(d.pin, z)) return send(res, 403, 'Nesprávný PIN.');
      pinOdemceno = true;
      return send(res, 200, '{"ok":true}', TYPES['.json']);
    });
  }
  if (url.pathname === '/api/pin/nastavit' && req.method === 'POST') {
    if (!vlastniStranka(req)) return send(res, 403, 'Zakazano');
    return telo(req, (buf) => {
      let d;
      try { d = JSON.parse(buf.toString('utf8')); } catch (e) { return send(res, 400, 'Neplatna data'); }
      const z = nactiPin();
      if (z && pinBlokovan(res)) return;
      if (z && !pinSouhlasi(d.staryPin, z)) return send(res, 403, 'Současný PIN nesouhlasí.');
      const novy = String(d.novyPin || '').trim();
      if (!novy) {
        fs.rmSync(PIN_FILE, { force: true });
        pinOdemceno = true; pinChyby = 0; pinBlokDo = 0;
        return send(res, 200, JSON.stringify({ ok: true, zapnuty: false }), TYPES['.json']);
      }
      if (!/^\d{4,8}$/.test(novy)) return send(res, 400, 'PIN musí mít 4 až 8 číslic.');
      const salt = crypto.randomBytes(16).toString('hex');
      const hash = crypto.scryptSync(novy, salt, 32).toString('hex');
      zapisBezpecne(PIN_FILE, JSON.stringify({ salt, hash }, null, 2));
      pinOdemceno = true; pinChyby = 0; pinBlokDo = 0;
      return send(res, 200, JSON.stringify({ ok: true, zapnuty: true }), TYPES['.json']);
    });
  }
  if (url.pathname === '/api/pin/zamknout' && req.method === 'POST') {
    if (!vlastniStranka(req)) return send(res, 403, 'Zakazano');
    if (pinZapnuty()) pinOdemceno = false;
    return send(res, 200, '{"ok":true}', TYPES['.json']);
  }

  if (url.pathname === '/api/data') {
    res.setHeader('X-Agenda-Umi', 'bez-zprav');   // rozhrani smi nezmenene zpravy vynechat jen u sluzby, ktera to ohlasi
    if (req.method === 'GET') {
      res.setHeader('X-Agenda-Revize', uloziste.revize(DATA_DIR));
      return send(res, 200, uloziste.ctiCele(DATA_DIR), TYPES['.json']);
    }
    if (req.method === 'PUT') {
      // jen pozadavky z vlastni stranky
      if (!vlastniStranka(req)) return send(res, 403, 'Zakazano');
      return telo(req, (buf) => {
        try {
          if (jeCiziZmena(req)) return send(res, 409, 'Data mezitím změnilo jiné okno aplikace.');
          const bezZprav = req.headers['x-agenda-zpravy'] === 'beze-zmeny';
          // bez zprav jde ulozit jen nad presne tou revizi, ze ktere okno vychazi; jinak je rozhrani posle cele
          if (bezZprav && (!req.headers['x-agenda-revize'] || req.headers['x-agenda-revize'] !== uloziste.revize(DATA_DIR))) return send(res, 428, 'Posli i zpravy.');
          saveData(buf.toString('utf8'), bezZprav);
          posledniZapis = { okno: String(req.headers['x-agenda-okno'] || ''), revize: uloziste.revize(DATA_DIR) };
          res.setHeader('X-Agenda-Revize', posledniZapis.revize);
          send(res, 200, '{"ok":true}', TYPES['.json']);
        } catch (e) {
          send(res, 400, 'Data se nepodarilo ulozit: ' + e.message);
        }
      }, 200e6);
    }
    return send(res, 405, 'Nepodporovano');
  }

  if (url.pathname === '/api/data/stav' && req.method === 'GET') return send(res, 200, JSON.stringify(stavDat()), TYPES['.json']);
  if (url.pathname === '/api/data/nahrada' && req.method === 'POST') {
    if (!vlastniStranka(req)) return send(res, 403, 'Zakazano');
    return telo(req, (buf) => {
      try {
        nahradPoskozenaData(JSON.parse(buf.toString('utf8')) || {});
        send(res, 200, '{"ok":true}', TYPES['.json']);
      } catch (e) {
        send(res, 400, e.message);
      }
    });
  }

  if (url.pathname === '/api/oprava-znaku' && req.method === 'POST') {
    if (!vlastniStranka(req)) return send(res, 403, 'Zakazano');
    return telo(req, (buf) => {
      let d;
      try { d = JSON.parse(buf.toString('utf8')); } catch (e) { return send(res, 400, 'Neplatna data'); }
      send(res, 200, JSON.stringify(opravyZnaku(d.texty)), TYPES['.json']);
    });
  }

  if (url.pathname === '/api/export-docx' && req.method === 'POST') {
    if (!vlastniStranka(req)) return send(res, 403, 'Zakazano');
    return telo(req, (html) => exportDocx(html.toString('utf8'), (err, buf) => {
      if (err) return send(res, 501, 'Prevod se nezdaril: ' + err.message);
      send(res, 200, buf, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    }));
  }

  // e-mail a datova schranka maji stejne tri sluzby: nastaveni, stahnout (seznam), ulozit (zprava k zaznamu)
  const kanal = /^\/api\/(email|datovka)\/(nastaveni|stahnout|ulozit|odeslat|nahled|zfo|odeslane|dorucenka|hledat)$/.exec(url.pathname);
  if (kanal) {
    if (!vlastniStranka(req)) return send(res, 403, 'Zakazano');
    const sluzba = kanal[1] === 'email' ? email : datovka;
    const odpovez = (slib) => slib.then((v) => send(res, 200, JSON.stringify(v), TYPES['.json'])).catch((e) => send(res, 502, e.message));
    // e-mail ma dva ucty (parametr ucet: '' nebo '2'); datovka parametr ignoruje
    if (kanal[2] === 'nastaveni' && req.method === 'GET') return send(res, 200, JSON.stringify(sluzba.verejneNastaveni(url.searchParams.get('ucet') || '')), TYPES['.json']);
    if (req.method !== 'POST') return send(res, 405, 'Nepodporovano');
    return telo(req, (buf) => {
      let d;
      try { d = JSON.parse(buf.toString('utf8')); } catch (e) { return send(res, 400, 'Neplatna data'); }
      const ucet = kanal[1] === 'email' ? email.ucetOk(d.ucet) : '';
      d.ucet = ucet;
      if (kanal[2] === 'nastaveni') return odpovez(Promise.resolve().then(() => sluzba.ulozNastaveni(d, ucet)));
      if (kanal[2] === 'stahnout') return odpovez(sluzba.stahnout(d.dni, ucet));
      if (kanal[2] === 'nahled') {
        const idZpravy = kanal[1] === 'email' ? d.uid : d.id;
        if (kanal[1] === 'email' ? !Number.isInteger(idZpravy) : !/^\d{1,20}$/.test(String(idZpravy || ''))) return send(res, 400, 'Neplatna data');
        return odpovez(sluzba.nahled(d, path.join(NAHLEDY_DIR, `${kanal[1]}${ucet}-${idZpravy}`)));
      }
      if (kanal[2] === 'odeslat') {
        // prilohy se berou jen ze slozky daneho dokumentu
        if (!/^[a-z0-9]+(-[a-z0-9]+)?$/i.test(d.dok || '')) return send(res, 400, 'Neplatna data');
        const prilohy = (Array.isArray(d.soubory) ? d.soubory : []).map((n) => {
          const nazev = path.basename(String(n));
          const cesta = path.join(PRILOHY_DIR, d.dok, nazev);
          return fs.existsSync(cesta) ? { nazev, cesta } : null;
        });
        if (prilohy.includes(null)) return send(res, 400, 'Některá příloha nebyla nalezena.');
        return odpovez(sluzba.odeslat({ ...d, prilohy }));
      }
      if (kanal[2] === 'zfo') {
        if (kanal[1] !== 'datovka' || !/^[a-z0-9]+(-[a-z0-9]+)?$/i.test(d.zaznam || '') || !/^\d{1,20}$/.test(String(d.id || ''))) return send(res, 400, 'Neplatna data');
        return odpovez(datovka.stahnoutZfo(d.id, path.join(PRILOHY_DIR, d.zaznam)));
      }
      if (kanal[2] === 'odeslane') {
        if (kanal[1] !== 'datovka') return send(res, 404, 'Nenalezeno');
        return odpovez(datovka.stahnoutOdeslane(d.dni));
      }
      if (kanal[2] === 'dorucenka') {
        if (kanal[1] !== 'datovka' || !/^\d{1,20}$/.test(String(d.id || ''))) return send(res, 400, 'Neplatna data');
        const slozka = d.zaznam && /^[a-z0-9]+(-[a-z0-9]+)?$/i.test(d.zaznam) ? path.join(PRILOHY_DIR, d.zaznam) : null;
        return odpovez(datovka.dorucenka(d.id, slozka));
      }
      if (kanal[2] === 'hledat') {
        if (kanal[1] !== 'datovka') return send(res, 404, 'Nenalezeno');
        return odpovez(datovka.vyhledatSchranku(d.dotaz));
      }
      const id = kanal[1] === 'email' ? d.uid : d.id;
      const platne = kanal[1] === 'email' ? Number.isInteger(id) : /^\d{1,20}$/.test(String(id || ''));
      if (!/^[a-z0-9]+(-[a-z0-9]+)?$/i.test(d.zaznam || '') || !platne) return send(res, 400, 'Neplatna data');
      return odpovez(sluzba.ulozit(id, path.join(PRILOHY_DIR, d.zaznam), ucet, d.mid));
    });
  }

  // slouceni naskenovanych obrazku (JPG/PNG) do jednoho vicestrankoveho PDF primo do slozky dokumentu
  if (url.pathname === '/api/obrazky-do-pdf' && req.method === 'POST') {
    if (!vlastniStranka(req)) return send(res, 403, 'Zakazano');
    return telo(req, async (buf) => {
      let d = {};
      try { d = JSON.parse(buf.toString('utf8') || '{}'); } catch (e) { return send(res, 400, 'Neplatná data.'); }
      const dokId = String(d.dokId || '');
      if (!/^[a-z0-9]+(-[a-z0-9]+)?$/i.test(dokId)) return send(res, 400, 'Neplatné ID dokumentu.');
      const obrazky = Array.isArray(d.obrazky) ? d.obrazky : [];
      if (!obrazky.length) return send(res, 400, 'Žádné obrázky k převodu.');
      try {
        const { PDFDocument } = require('pdf-lib');
        const pdfDoc = await PDFDocument.create();
        const A4_W = 595.28, A4_H = 841.89, OKRAJ = 20;
        for (const o of obrazky) {
          const dataB64 = String(o && o.dataBase64 || '');
          const mime = String(o && o.mime || '').toLowerCase();
          const bytes = Buffer.from(dataB64, 'base64');
          const img = mime.includes('png') ? await pdfDoc.embedPng(bytes) : await pdfDoc.embedJpg(bytes);
          const naSirku = img.width > img.height * 1.05;
          const pw = naSirku ? A4_H : A4_W;
          const ph = naSirku ? A4_W : A4_H;
          const maxW = pw - 2 * OKRAJ;
          const maxH = ph - 2 * OKRAJ;
          const pomer = Math.min(maxW / img.width, maxH / img.height);
          const dw = img.width * pomer;
          const dh = img.height * pomer;
          const page = pdfDoc.addPage([pw, ph]);
          page.drawImage(img, { x: (pw - dw) / 2, y: (ph - dh) / 2, width: dw, height: dh });
        }
        const pdfBytes = await pdfDoc.save();
        const slozka = path.join(PRILOHY_DIR, dokId);
        fs.mkdirSync(slozka, { recursive: true });
        let nazev = path.basename(String(d.nazev || 'sken.pdf')).replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').trim();
        if (!nazev) nazev = 'sken.pdf';
        if (!/\.pdf$/i.test(nazev)) nazev += '.pdf';
        let cil = path.join(slozka, nazev);
        let idx = 2;
        const { name, ext } = path.parse(nazev);
        while (fs.existsSync(cil)) { nazev = `${name} (${idx++})${ext}`; cil = path.join(slozka, nazev); }
        fs.writeFileSync(cil, Buffer.from(pdfBytes));
        send(res, 200, JSON.stringify({ nazev, stran: obrazky.length }), TYPES['.json']);
      } catch (e) {
        send(res, 500, 'PDF se nepodařilo vytvořit: ' + e.message);
      }
    }, 60e6);
  }

  // obsah zaevidovaneho dokumentu z jeho slozky
  if (url.pathname === '/api/nahled-dok' && req.method === 'POST') {
    if (!vlastniStranka(req)) return send(res, 403, 'Zakazano');
    return telo(req, (buf) => {
      let d;
      try { d = JSON.parse(buf.toString('utf8')); } catch (e) { return send(res, 400, 'Neplatna data'); }
      if (!/^[a-z0-9]+(-[a-z0-9]+)?$/i.test(d.dok || '')) return send(res, 400, 'Neplatna data');
      email.nahledZeSlozky(path.join(PRILOHY_DIR, d.dok)).then((v) => send(res, 200, JSON.stringify(v), TYPES['.json'])).catch((e) => send(res, 502, e.message));
    });
  }

  // tabulka Excel / LibreOffice -> text oddeleny stredniky (pro vlozeni seznamu poplatniku); nic se neuklada
  if (url.pathname === '/api/tabulka-na-csv' && req.method === 'POST') {
    if (!vlastniStranka(req)) return send(res, 403, 'Zakazano');
    const pripona = path.extname(url.searchParams.get('n') || '').toLowerCase();
    if (!['.xlsx', '.xls', '.ods'].includes(pripona)) return send(res, 400, 'Nepodporovaný typ souboru.');
    if (!SOFFICE) return send(res, 501, 'Pro načtení tabulky je potřeba LibreOffice. Uložte ji jako CSV nebo řádky zkopírujte.');
    return telo(req, (buf) => {
      const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'obecni-agenda-'));
      const vstup = path.join(tmp, 'tabulka' + pripona);
      fs.writeFileSync(vstup, buf);
      const profil = 'file:///' + path.join(os.tmpdir(), 'obecni-agenda-lo-profil').replace(/\\/g, '/');
      // 59 = strednik, 34 = uvozovky, 76 = UTF-8
      execFile(SOFFICE, [`-env:UserInstallation=${profil}`, '--headless', '--convert-to', 'csv:Text - txt - csv (StarCalc):59,34,76,1', '--outdir', tmp, vstup], { timeout: 90000, windowsHide: true }, (err) => {
        let text = null;
        try { text = fs.readFileSync(path.join(tmp, 'tabulka.csv'), 'utf8'); } catch (e) { err = err || e; }
        fs.rm(tmp, { recursive: true, force: true }, () => {});
        if (text === null) return send(res, 502, 'Tabulku se nepodařilo převést.');
        send(res, 200, text.replace(/^\ufeff/, ''));
      });
    }, 30e6);
  }

  // horni pruh okna (tlacitka Windows) v barve zvoleneho rezimu
  if (url.pathname === '/api/tema' && req.method === 'POST') {
    if (!vlastniStranka(req)) return send(res, 403, 'Zakazano');
    return telo(req, (buf) => {
      let tmavy = false;
      try { tmavy = !!JSON.parse(buf.toString('utf8')).tmavy; } catch (e) { /* vychozi svetly */ }
      if (electron) {
        for (const okno of electron.BrowserWindow.getAllWindows()) {
          try { okno.setTitleBarOverlay({ color: tmavy ? '#0f1613' : '#f2f7f4', symbolColor: tmavy ? '#e8f0eb' : '#15211b' }); okno.setBackgroundColor(tmavy ? '#0f1613' : '#f2f7f4'); } catch (e) { /* okno bez prekryti */ }
        }
      }
      send(res, 200, '{"ok":true}', TYPES['.json']);
    });
  }

  // pomocne funkce pro cteni textu z PDF a Office souboru (sdilene pro vzorove zapisy i prilohy bodu)
  const extrahujPdfTextLokalne = (buf) => new Promise((resolve) => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'obecni-agenda-pdf-'));
    const vstup = path.join(tmp, 'zapis.pdf');
    const vystup = path.join(tmp, 'zapis.txt');
    fs.writeFileSync(vstup, buf);
    execFile('pdftotext', ['-enc', 'UTF-8', vstup, vystup], { timeout: 30000, windowsHide: true }, (err) => {
      let text = '';
      if (!err) { try { text = fs.readFileSync(vystup, 'utf8').replace(/^\ufeff/, '').trim(); } catch (e) { /* nic */ } }
      fs.rm(tmp, { recursive: true, force: true }, () => {});
      resolve(text);
    });
  });
  const extrahujOfficeText = (buf, pripona) => new Promise((resolve, reject) => {
    if (!SOFFICE) return reject(new Error('Pro načtení dokumentu .docx/.doc/.odt je potřeba LibreOffice.'));
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'obecni-agenda-vzor-'));
    const vstup = path.join(tmp, 'zapis' + pripona);
    fs.writeFileSync(vstup, buf);
    const profil = 'file:///' + path.join(os.tmpdir(), 'obecni-agenda-lo-profil').replace(/\\/g, '/');
    execFile(SOFFICE, [`-env:UserInstallation=${profil}`, '--headless', '--convert-to', 'txt:Text', '--outdir', tmp, vstup], { timeout: 90000, windowsHide: true }, (err) => {
      let out = null;
      try { out = fs.readFileSync(path.join(tmp, 'zapis.txt'), 'utf8').replace(/^\ufeff/, '').trim(); } catch (e) { err = err || e; }
      fs.rm(tmp, { recursive: true, force: true }, () => {});
      if (out !== null) resolve(out); else reject(err || new Error('Dokument se nepodařilo převést na text.'));
    });
  });
  const MIME_PRILOH_AI = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp' };
  async function sestavCastiAi(zadaniText, prilohy, hlas, preruseni) {
    const parts = [{ text: String(zadaniText || '') }];
    if (!Array.isArray(prilohy) || !prilohy.length) return parts;
    let n = 0;
    for (const p of prilohy.slice(0, 40)) {
      if (preruseni.aborted) break; // uzivatel praci prerusil, dotaz uz se neposle
      const bodId = String(p && p.bodId || '');
      const slozkaId = String(p && p.slozkaId || bodId);
      const nazev = path.basename(String(p && p.nazev || ''));
      const bodNazev = String(p && p.bodNazev || '');
      if (!/^[a-z0-9]+(-[a-z0-9]+)?$/i.test(bodId) || !/^[a-z0-9]+(-[a-z0-9]+)?$/i.test(slozkaId) || !nazev) continue;
      const bezp = nazev.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_');
      const cesta = path.join(PRILOHY_DIR, slozkaId, bezp);
      if (!fs.existsSync(cesta)) continue;
      const pripona = path.extname(bezp).toLowerCase();
      const buf = fs.readFileSync(cesta);
      n += 1;
      hlas(Math.min(18, 4 + Math.round((n / Math.max(1, prilohy.length)) * 14)), `Připravuji podklad bodu: ${bezp}…`, false);
      const stitek = `\n\n--- Přiložený podklad k bodu id="${bodId}"${bodNazev ? ` (${bodNazev})` : ''}, soubor: "${bezp}" ---`;
      if (MIME_PRILOH_AI[pripona] && buf.length <= 10e6) {
        parts.push({ text: stitek + ' (obrázek / sken / fotka):' });
        parts.push({ inlineData: { mimeType: MIME_PRILOH_AI[pripona], data: buf.toString('base64') } });
      } else if (pripona === '.pdf' && buf.length <= 15e6) {
        const lokalni = await extrahujPdfTextLokalne(buf);
        if (lokalni.length >= 40) {
          parts.push({ text: `${stitek}\n${lokalni.slice(0, 30000)}` });
        } else {
          parts.push({ text: stitek + ' (PDF / sken):' });
          parts.push({ inlineData: { mimeType: 'application/pdf', data: buf.toString('base64') } });
        }
      } else if (pripona === '.txt' || pripona === '.md') {
        parts.push({ text: `${stitek}\n${buf.toString('utf8').replace(/^\ufeff/, '').trim().slice(0, 30000)}` });
      } else if (pripona === '.eml') {
        try {
          const { simpleParser } = require('mailparser');
          const parsed = await simpleParser(buf);
          const textEml = String(parsed?.text || '').trim();
          if (textEml) parts.push({ text: `${stitek}\n${textEml.slice(0, 30000)}` });
        } catch (e) { /* nepodarilo se precist e-mail */ }
      } else if (['.docx', '.doc', '.odt', '.rtf'].includes(pripona)) {
        try {
          const text = await extrahujOfficeText(buf, pripona);
          if (text) parts.push({ text: `${stitek}\n${text.slice(0, 30000)}` });
        } catch (e) {
          parts.push({ text: `${stitek}\n(Nepodařilo se převést text: ${e.message})` });
        }
      }
    }
    return parts;
  }

  // AI asistent pro zapisy (Google Gemini)
  if (url.pathname.startsWith('/api/ai/')) {
    if (!vlastniStranka(req)) return send(res, 403, 'Zakazano');
    const json = (v) => send(res, 200, JSON.stringify(v), TYPES['.json']);
    if (url.pathname === '/api/ai/nastaveni' && req.method === 'GET') return json(ai.verejneNastaveni());
    if (req.method !== 'POST') return send(res, 405, 'Nepodporovano');
    // rozhrani praci prerusi zavrenim spojeni (tlacitko Prerusit, zavrene okno): ukonci se i dotaz u Googlu
    const prace = new AbortController();
    res.on('close', () => { if (!res.writableFinished) prace.abort(); });
    // extrakce textu ze stareho zapisu (.txt, .md, .docx, .doc, .odt, .rtf, .pdf) pro kontext AI
    if (url.pathname === '/api/ai/extrahovat') {
      const nazev = path.basename(url.searchParams.get('n') || 'zapis.txt');
      const pripona = path.extname(nazev).toLowerCase();
      if (!['.txt', '.md', '.docx', '.doc', '.odt', '.rtf', '.pdf'].includes(pripona)) {
        return send(res, 400, 'Nepodporovaný typ souboru. Použijte .docx, .doc, .odt, .rtf, .pdf nebo .txt.');
      }
      return telo(req, async (buf) => {
        try {
          if (pripona === '.txt' || pripona === '.md') {
            return json({ text: buf.toString('utf8').replace(/^\ufeff/, '').trim(), zdroj: 'text' });
          }
          if (pripona === '.pdf') {
            // nejdriv zkusi lokalni pdftotext (zdarma a bez odesilani), pokud neni nebo jde o sken, pouzije Gemini
            const lokalni = await extrahujPdfTextLokalne(buf);
            if (lokalni.length >= 20) return json({ text: lokalni, zdroj: 'pdftotext' });
            if (!ai.verejneNastaveni().maKlic) {
              return send(res, 501, 'Pro načtení PDF (nebo skenu) zadejte v Nastavení klíč k Google Gemini, případně nahrajte soubor .docx / .txt nebo text vložte ručně.');
            }
            const v = await ai.extrahujPdf(buf, nazev, prace.signal);
            return json({ text: v.text, zdroj: 'gemini', model: v._model });
          }
          if (!SOFFICE) return send(res, 501, 'Pro načtení dokumentu .docx/.doc/.odt je potřeba LibreOffice. Uložte ho jako .txt nebo text zkopírujte.');
          const text = await extrahujOfficeText(buf, pripona);
          return json({ text, zdroj: 'libreoffice' });
        } catch (e) { send(res, 502, e.message); }
      }, 25e6);
    }
    return telo(req, async (buf) => {
      let d = {};
      try { d = JSON.parse(buf.toString('utf8') || '{}'); } catch (e) { return send(res, 400, 'Neplatna data'); }
      try {
        if (url.pathname === '/api/ai/nastaveni') return json(ai.ulozNastaveni(d));
        if (url.pathname === '/api/ai/zapis') {
          const jeStream = url.searchParams.get('stream') === '1';
          if (jeStream) {
            res.writeHead(200, { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store' });
            const posli = (obj) => { try { res.write(JSON.stringify(obj) + '\n'); } catch (e) { /* spojeni zavreno */ } };
            const hlas = (procent, text, cekani) => posli({ stav: { procent, text, cekani: !!cekani } });
            try {
              hlas(5, 'Připravuji podklady a přílohy bodů…', false);
              const casti = await sestavCastiAi(d.zadani || '', d.prilohy, hlas, prace.signal);
              const vysledek = await ai.dotaz(String(d.pokyny || ''), casti, (s) => posli({ stav: s }), prace.signal);
              posli({ vysledek });
            } catch (e) {
              posli({ chyba: e.message });
            }
            return res.end();
          }
          const casti = await sestavCastiAi(d.zadani || '', d.prilohy, () => {}, prace.signal);
          return json(await ai.dotaz(String(d.pokyny || ''), casti, null, prace.signal));
        }
        send(res, 404, 'Nenalezeno');
      } catch (e) { send(res, 502, e.message); }
    }, 4e6);
  }

  // Google Kalendar: pripojeni uctu a prenos polozek kalendare
  if (url.pathname.startsWith('/api/gkalendar/')) {
    // navrat z prohlizece po udeleni souhlasu u Googlu; chrani ho jednorazovy kod vydany pri zahajeni pripojeni
    if (url.pathname === '/api/gkalendar/navrat' && req.method === 'GET') {
      return gkalendar.navrat(url.searchParams).then((v) => send(res, 200, `<!doctype html><html lang="cs"><meta charset="utf-8"><title>Google Kalendář</title>
        <body style="font-family:Segoe UI,Arial,sans-serif;max-width:560px;margin:80px auto;padding:0 20px;line-height:1.5"><h1 style="font-size:22px">${v.ok ? 'Hotovo' : 'Nepovedlo se'}</h1><p>${String(v.text).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]))}</p></body></html>`, TYPES['.html']));
    }
    if (!vlastniStranka(req)) return send(res, 403, 'Zakazano');
    const json = (v) => send(res, 200, JSON.stringify(v), TYPES['.json']);
    if (url.pathname === '/api/gkalendar/stav' && req.method === 'GET') return json(gkalendar.stav());
    if (req.method !== 'POST') return send(res, 405, 'Nepodporovano');
    return telo(req, async (buf) => {
      let d = {};
      try { d = JSON.parse(buf.toString('utf8') || '{}'); } catch (e) { return send(res, 400, 'Neplatna data'); }
      try {
        if (url.pathname === '/api/gkalendar/pripojit') return json(gkalendar.zacatek(d));
        if (url.pathname === '/api/gkalendar/odpojit') return json(await gkalendar.odpojit(d));
        if (url.pathname === '/api/gkalendar/prenos') return json(await gkalendar.prenos(d));
        send(res, 404, 'Nenalezeno');
      } catch (e) { send(res, 502, e.message); }
    }, 4e6);
  }

  // Web obce (Galileo CMS): prihlaseni a vyvesovani na elektronickou uredni desku
  if (url.pathname.startsWith('/api/webdeska/')) {
    if (!vlastniStranka(req)) return send(res, 403, 'Zakazano');
    const json = (v) => send(res, 200, JSON.stringify(v), TYPES['.json']);
    if (url.pathname === '/api/webdeska/stav' && req.method === 'GET') return json(webdeska.stav());
    if (req.method !== 'POST') return send(res, 405, 'Nepodporovano');
    return telo(req, async (buf) => {
      let d = {};
      try { d = JSON.parse(buf.toString('utf8') || '{}'); } catch (e) { return send(res, 400, 'Neplatna data'); }
      try {
        if (url.pathname === '/api/webdeska/nastav') return json(webdeska.nastav(d));
        if (url.pathname === '/api/webdeska/prihlasit') return json(await webdeska.prihlasitOkno());
        if (url.pathname === '/api/webdeska/prihlasit-zkouska') return json(await webdeska.prihlasitZkouska(d.cookies || []));
        if (url.pathname === '/api/webdeska/overit') return json(await webdeska.overit());
        if (url.pathname === '/api/webdeska/odhlasit') return json(await webdeska.odhlasit());
        if (url.pathname === '/api/webdeska/vyvesit') return json(await webdeska.vyvesit(d));
        send(res, 404, 'Nenalezeno');
      } catch (e) { send(res, e.vyprselo ? 401 : 502, e.message); }
    }, 35e6);
  }

  // zalohy: stav, nastaveni, rucni zaloha, obnova, vyber slozky systemovym oknem
  if (url.pathname.startsWith('/api/zaloha/')) {
    if (!vlastniStranka(req)) return send(res, 403, 'Zakazano');
    const json = (v) => send(res, 200, JSON.stringify(v), TYPES['.json']);
    if (url.pathname === '/api/zaloha/stav' && req.method === 'GET') return json({ ...zaloha.stav(), denniKopie: prehledKopii() });
    if (req.method !== 'POST') return send(res, 405, 'Nepodporovano');
    return telo(req, async (buf) => {
      let d = {};
      try { d = JSON.parse(buf.toString('utf8') || '{}'); } catch (e) { return send(res, 400, 'Neplatna data'); }
      try {
        if (url.pathname === '/api/zaloha/nastav') return json(zaloha.nastav(d));
        if (url.pathname === '/api/zaloha/proved') return json(await zaloha.proved());
        if (url.pathname === '/api/zaloha/obnov') return json(await zaloha.obnov(d.nazev, d.heslo));
        if (url.pathname === '/api/zaloha/vybrat') {
          if (!electron) return send(res, 501, 'Výběr složky oknem je dostupný jen v aplikaci. Cestu napište do pole.');
          const okno = electron.BrowserWindow.getAllWindows()[0];
          const v = await electron.dialog.showOpenDialog(okno, { title: 'Složka pro zálohy', properties: ['openDirectory', 'createDirectory'] });
          return json({ slozka: v.canceled ? '' : v.filePaths[0] });
        }
        send(res, 404, 'Nenalezeno');
      } catch (e) { send(res, 502, e.message); }
    });
  }

  // prace na vice pocitacich: spolecna slozka na Disku, novejsi verze aplikace
  if (url.pathname.startsWith('/api/sdileni/')) {
    if (!vlastniStranka(req)) return send(res, 403, 'Zakazano');
    const json = (v) => send(res, 200, JSON.stringify(v), TYPES['.json']);
    const navrhy = () => zaloha.cloudy(`${nazvy.APLIKACE} data`, nazvy.drivejsi(' data'));
    // stav se cte kazdych par vterin: navrhy slozek (prochazeni pismen disku) jen tam, kde je rozhrani potrebuje
    if (url.pathname === '/api/sdileni/stav' && req.method === 'GET') return json({ ...sdileni.stav(), cloudy: sdileni.stav().slozka ? [] : navrhy() });
    if (req.method !== 'POST') return send(res, 405, 'Nepodporovano');
    return telo(req, async (buf) => {
      let d = {};
      try { d = JSON.parse(buf.toString('utf8') || '{}'); } catch (e) { return send(res, 400, 'Neplatna data'); }
      try {
        if (url.pathname === '/api/sdileni/priprava') return json(await sdileni.priprav());
        if (url.pathname === '/api/sdileni/zkontrolovat') return json({ ...(await sdileni.zkontroluj()), cloudy: navrhy() });
        if (url.pathname === '/api/sdileni/rozhodnout') return json(await sdileni.rozhodni(d.co));
        if (url.pathname === '/api/sdileni/prerusit') { sdileni.prerus(); return json({ ok: true }); }
        if (url.pathname === '/api/sdileni/nastav') {
          if (d.heslo) zaloha.ulozHeslo(d.heslo);
          return json({ ...(await sdileni.nastav(d)), cloudy: navrhy() });
        }
        if (url.pathname === '/api/sdileni/heslo') { zaloha.ulozHeslo(d.heslo); return json(await sdileni.zkontroluj()); }
        if (url.pathname === '/api/sdileni/vybrat') {
          if (!electron) return send(res, 501, 'Výběr složky oknem je dostupný jen v aplikaci. Cestu napište do pole.');
          const okno = electron.BrowserWindow.getAllWindows()[0];
          const v = await electron.dialog.showOpenDialog(okno, { title: d.instalace ? 'Složka s instalacemi' : 'Společná složka na Disku', properties: ['openDirectory', 'createDirectory'] });
          return json({ slozka: v.canceled ? '' : v.filePaths[0] });
        }
        // spusteni instalatoru novejsi verze: stav se nejdriv odesle na Disk, aplikace se pak sama zavre
        if (url.pathname === '/api/sdileni/aktualizovat') {
          const a = sdileni.aktualizace();
          if (!a) return send(res, 404, 'Novější instalátor ve složce s instalacemi není.');
          if (!process.env.AGENDA_INSTALOVANA) return send(res, 400, 'Tato kopie aplikace se instalátorem neaktualizuje.');
          if (!electron) return send(res, 501, 'Aktualizaci jde spustit jen z okna aplikace.');
          const kopie = path.join(os.tmpdir(), a.soubor);
          await fs.promises.copyFile(a.cesta, kopie);
          await sdileni.dokoncit();
          if (process.env.AGENDA_SKRYTE) console.log('AKTUALIZACE ' + kopie);
          else { const chyba = await electron.shell.openPath(kopie); if (chyba) return send(res, 502, 'Instalátor se nepodařilo spustit: ' + chyba); }
          json({ ok: true, verze: a.verze });
          return setTimeout(() => electron.app.quit(), 1200);
        }
        send(res, 404, 'Nenalezeno');
      } catch (e) { send(res, 502, e.message); }
    });
  }

  // hledani v textu priloh (texty.js)
  if (url.pathname === '/api/texty/stav' && req.method === 'GET') return send(res, 200, JSON.stringify(texty.stav()), TYPES['.json']);
  if (url.pathname === '/api/texty/hledat' && req.method === 'POST') {
    if (!vlastniStranka(req)) return send(res, 403, 'Zakazano');
    return telo(req, (buf) => {
      let d;
      try { d = JSON.parse(buf.toString('utf8')); } catch (e) { return send(res, 400, 'Neplatna data'); }
      send(res, 200, JSON.stringify(texty.hledat(d.slova)), TYPES['.json']);
    });
  }

  // slozka skeneru (skeny.js): seznam novych skenu, nahled, prilozeni k dokumentu
  if (url.pathname.startsWith('/api/skeny/')) {
    if (!vlastniStranka(req)) return send(res, 403, 'Zakazano');
    const json = (v) => send(res, 200, JSON.stringify(v), TYPES['.json']);
    if (url.pathname === '/api/skeny/stav' && req.method === 'GET') return json(skeny.stav());
    if (url.pathname === '/api/skeny/soubor' && req.method === 'GET') {
      let s;
      try { s = skeny.najdi(url.searchParams.get('n')); } catch (e) { return send(res, 404, e.message); }
      res.writeHead(200, { 'Content-Type': NAHLED_TYPY[path.extname(s.nazev).toLowerCase()], 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store', 'Content-Disposition': `inline; filename*=UTF-8''${encodeURIComponent(s.nazev)}` });
      return fs.createReadStream(s.cesta).on('error', () => res.destroy()).pipe(res);
    }
    if (req.method !== 'POST') return send(res, 405, 'Nepodporovano');
    return telo(req, async (buf) => {
      let d;
      try { d = JSON.parse(buf.toString('utf8') || '{}'); } catch (e) { return send(res, 400, 'Neplatna data'); }
      try {
        if (url.pathname === '/api/skeny/nastav') return json(skeny.nastav(d.slozka));
        if (url.pathname === '/api/skeny/skryt') return json(skeny.skryt(d.nazvy));
        if (url.pathname === '/api/skeny/prilozit') {
          if (!/^[a-z0-9]+(-[a-z0-9]+)?$/i.test(d.dok || '')) return send(res, 400, 'Neplatna data');
          return json(await skeny.priloz(d, PRILOHY_DIR));
        }
        if (url.pathname === '/api/skeny/vybrat') {
          if (!electron) return send(res, 501, 'Výběr složky oknem je dostupný jen v aplikaci. Cestu napište do pole.');
          const v = await electron.dialog.showOpenDialog(electron.BrowserWindow.getAllWindows()[0], { title: 'Složka, kam ukládá skener', properties: ['openDirectory'] });
          return json({ slozka: v.canceled ? '' : v.filePaths[0] });
        }
        send(res, 404, 'Nenalezeno');
      } catch (e) { send(res, 502, e.message); }
    });
  }

  if (url.pathname === '/api/verze' && req.method === 'GET') return send(res, 200, JSON.stringify({ verze: require('./package.json').version, vyvoj: !!process.env.AGENDA_VYVOJ, data: OTISK_DAT }), TYPES['.json']);

  if (url.pathname === '/api/pdf-program' && req.method === 'GET') return send(res, 200, JSON.stringify({ acrobat: !!najdiAcrobat() }), TYPES['.json']);

  // zjisti, zda PDF obsahuje elektronicky podpis (jen pritomnost podpisu, platnost se neoveruje)
  if (url.pathname === '/api/pdf-podpis' && req.method === 'GET') {
    const c = cestaPrilohy(url);
    if (!c || !c.soubor || !fs.existsSync(c.soubor)) return send(res, 404, 'Nenalezeno');
    const pdf = fs.readFileSync(c.soubor).toString('latin1');
    const podpis = /\/ByteRange\s*\[/.test(pdf) && /\/SubFilter\s*\/(adbe\.pkcs7\.detached|adbe\.pkcs7\.sha1|adbe\.x509\.rsa_sha1|ETSI\.CAdES\.detached)/.test(pdf);
    const razitko = /\/SubFilter\s*\/ETSI\.RFC3161/.test(pdf);
    return send(res, 200, JSON.stringify({ podpis, razitko }), TYPES['.json']);
  }

  // soubor pro nahled v okne aplikace (obrazek, PDF, text); k=n bere z docasnych nahledu
  if (url.pathname === '/api/soubor' && req.method === 'GET') {
    const c = cestaPrilohy(url, url.searchParams.get('k') === 'n' ? NAHLEDY_DIR : PRILOHY_DIR);
    if (!c || !c.soubor || !fs.existsSync(c.soubor)) return send(res, 404, 'Nenalezeno');
    const typ = NAHLED_TYPY[path.extname(c.soubor).toLowerCase()];
    res.writeHead(200, { 'Content-Type': typ || 'application/octet-stream', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store',
      'Content-Disposition': `${typ ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(c.nazev)}` });
    return fs.createReadStream(c.soubor).on('error', () => res.destroy()).pipe(res);
  }

  // kopie priloh z nahledu nebo jineho dokumentu do noveho konceptu/zaznamu (preposlani zpravy, vyveseni na desku)
  if (url.pathname === '/api/priloha-kopirovat' && req.method === 'POST') {
    if (!vlastniStranka(req)) return send(res, 403, 'Zakazano');
    return telo(req, (buf) => {
      let d;
      try { d = JSON.parse(buf.toString('utf8')); } catch (e) { return send(res, 400, 'Neplatna data'); }
      const zSlozka = String(d.zdroj || ''), cil = String(d.cil || '');
      const zaklad = d.k === 'n' ? NAHLEDY_DIR : PRILOHY_DIR;
      if (!/^[a-z0-9_-]+$/i.test(zSlozka) || !/^[a-z0-9_-]+$/i.test(cil)) return send(res, 400, 'Neplatna slozka');
      const srcDir = path.resolve(zaklad, zSlozka);
      const dstDir = path.resolve(PRILOHY_DIR, cil);
      if (!srcDir.startsWith(zaklad + path.sep) || !dstDir.startsWith(PRILOHY_DIR + path.sep)) return send(res, 400, 'Neplatna cesta');
      const soubory = Array.isArray(d.soubory) ? d.soubory : [];
      const zkopirovano = [];
      fs.mkdirSync(dstDir, { recursive: true });
      for (const n of soubory) {
        const nazev = path.basename(String(n || '')).replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').trim();
        if (!nazev) continue;
        const src = path.resolve(srcDir, nazev);
        if (!src.startsWith(srcDir + path.sep) || !fs.existsSync(src)) continue;
        let dst = path.resolve(dstDir, nazev), i = 2;
        const { name, ext } = path.parse(nazev);
        while (fs.existsSync(dst)) dst = path.resolve(dstDir, `${name} (${i++})${ext}`);
        fs.copyFileSync(src, dst);
        zkopirovano.push(path.basename(dst));
      }
      send(res, 200, JSON.stringify({ soubory: zkopirovano }), TYPES['.json']);
    });
  }

  // presny pocet stran jednotlivych dokumentu a jejich priloh pro obsah sanonu (jednostranny tisk)
  if (url.pathname === '/api/sanon-strany' && req.method === 'POST') {
    if (!vlastniStranka(req)) return send(res, 403, 'Zakazano');
    return telo(req, async (buf) => {
      let d;
      try { d = JSON.parse(buf.toString('utf8')); } catch (e) { return send(res, 400, 'Neplatna data'); }
      try {
        const strany = await spocitejStranySanonu(Array.isArray(d.skupiny) ? d.skupiny : [], d.zapati || '');
        send(res, 200, JSON.stringify({ strany }), 'application/json; charset=utf-8');
      } catch (e) {
        send(res, 501, 'Počet stran šanonu se nepodařilo spočítat: ' + e.message);
      }
    }, 20e6);
  }

  // kompletni PDF sanonu (podaci denik + obsah na samostatne strane + dokumenty + vybrane prilohy sloucene do jednoho PDF)
  if (url.pathname === '/api/sanon-pdf' && req.method === 'POST') {
    if (!vlastniStranka(req)) return send(res, 403, 'Zakazano');
    return telo(req, async (buf) => {
      let d;
      try { d = JSON.parse(buf.toString('utf8')); } catch (e) { return send(res, 400, 'Neplatna data'); }
      try {
        const pdf = await sestavSanonPdf(Array.isArray(d.casti) ? d.casti : [], d.zapati || '');
        res.writeHead(200, { 'Content-Type': 'application/pdf', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
        res.end(pdf);
      } catch (e) {
        send(res, 501, 'PDF šanonu se nepodařilo vytvořit: ' + e.message);
      }
    }, 20e6);
  }

  // PDF do sanonu ulozi mezi docasne nahledy a otevre ve vychozim programu: odtud se tiskne i s prilohami
  if (url.pathname === '/api/sanon-otevrit' && req.method === 'POST') {
    if (!vlastniStranka(req)) return send(res, 403, 'Zakazano');
    return telo(req, async (buf) => {
      let d;
      try { d = JSON.parse(buf.toString('utf8')); } catch (e) { return send(res, 400, 'Neplatna data'); }
      try {
        const pdf = await sestavSanonPdf(Array.isArray(d.casti) ? d.casti : [], d.zapati || '');
        const nazev = path.basename(String(d.nazev || '')).replace(/[^\w.-]/g, '') || 'Sanon.pdf';
        // vlastni slozka pro kazdy tisk: predchozi PDF muze byt jeste otevrene a prepsat by neslo
        const slozka = path.join(NAHLEDY_DIR, `sanon-${Date.now()}`);
        fs.mkdirSync(slozka, { recursive: true });
        const soubor = path.join(slozka, nazev.endsWith('.pdf') ? nazev : nazev + '.pdf');
        fs.writeFileSync(soubor, pdf);
        if (!process.env.AGENDA_SKRYTE) execFile('explorer.exe', [soubor], () => {});
        send(res, 200, JSON.stringify({ ok: true }), TYPES['.json']);
      } catch (e) {
        send(res, 501, 'PDF se nepodařilo vytvořit: ' + e.message);
      }
    }, 20e6);
  }

  // libovolny dokument v PDF ke stazeni (pozvanka, usneseni, verze pro uredni desku)
  if (url.pathname === '/api/dokument-pdf' && req.method === 'POST') {
    if (!vlastniStranka(req)) return send(res, 403, 'Zakazano');
    return telo(req, (buf) => {
      let d;
      try { d = JSON.parse(buf.toString('utf8')); } catch (e) { return send(res, 400, 'Neplatna data'); }
      exportPdf(String(d.html || ''), d.zapati, (err, pdf) => {
        if (err) return send(res, 501, 'PDF se nepodařilo vytvořit: ' + err.message);
        res.writeHead(200, { 'Content-Type': 'application/pdf', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
        res.end(pdf);
      }, !!d.sirka, !!d.slavnostni);
    });
  }

  // dopis v PDF: prevod pres LibreOffice a ulozeni mezi prilohy dokumentu
  if (url.pathname === '/api/dopis-pdf' && req.method === 'POST') {
    if (!vlastniStranka(req)) return send(res, 403, 'Zakazano');
    return telo(req, (buf) => {
      let d;
      try { d = JSON.parse(buf.toString('utf8')); } catch (e) { return send(res, 400, 'Neplatna data'); }
      const nazev = path.basename(String(d.nazev || '')).replace(/[<>:"/\\|?*\x00-\x1f]/g, '_');
      if (!/^[a-z0-9]+(-[a-z0-9]+)?$/i.test(d.dok || '') || !/\.pdf$/i.test(nazev)) return send(res, 400, 'Neplatna data');
      exportPdf(String(d.html || ''), d.zapati, (err, pdf) => {
        if (err) return send(res, 501, 'PDF se nepodařilo vytvořit: ' + err.message);
        // zapis muze selhat (soubor je otevreny v Acrobatu, plny disk): bez odpovedi by rozhrani cekalo donekonecna
        try {
          const slozka = path.join(PRILOHY_DIR, d.dok);
          fs.mkdirSync(slozka, { recursive: true });
          fs.writeFileSync(path.join(slozka, nazev), pdf);
        } catch (e) {
          return send(res, 500, ['EBUSY', 'EPERM', 'EACCES'].includes(e.code) ? `Soubor ${nazev} nejde přepsat. Je nejspíš otevřený v jiném programu (Acrobat); zavřete ho a zkuste to znovu.` : 'PDF se nepodařilo uložit: ' + e.message);
        }
        send(res, 200, JSON.stringify({ nazev }), TYPES['.json']);
      });
    });
  }

  if (url.pathname === '/api/priloha' || url.pathname === '/api/priloha-otevrit') {
    if (!vlastniStranka(req)) return send(res, 403, 'Zakazano');
    return obsluhaPriloh(req, res, url);
  }

  // znak obce: obrazek PNG v tele pozadavku ho nastavi, prazdne telo vrati vychozi
  if (url.pathname === '/api/znak' && req.method === 'POST') {
    if (!vlastniStranka(req)) return send(res, 403, 'Zakazano');
    return telo(req, (buf) => {
      try { if (buf.length) nazvy.ulozZnak(DATA_DIR, buf); else nazvy.smazZnak(DATA_DIR); } catch (e) { return send(res, 400, e.message); }
      send(res, 200, JSON.stringify({ ok: true }), TYPES['.json']);
    }, 3e6);
  }
  if (url.pathname === '/profil.js' && req.method === 'GET') {
    return send(res, 200, `const PROFIL = ${JSON.stringify(profil.proRozhrani()).replace(/</g, '\\u003c')};`, TYPES['.js']);
  }
  if (url.pathname === '/znak.png' && req.method === 'GET') {
    return fs.readFile(nazvy.znakObce(DATA_DIR), (err, buf) => {
      if (err) return send(res, 404, 'Nenalezeno');
      res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
      res.end(buf);
    });
  }

  if (req.method !== 'GET') return send(res, 405, 'Nepodporovano');
  const rel = url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname).replace(/^\/+/, '');
  const file = path.resolve(PUBLIC, rel);
  if (!file.startsWith(PUBLIC + path.sep)) return send(res, 403, 'Zakazano');
  fs.readFile(file, (err, buf) => {
    if (err) return send(res, 404, 'Nenalezeno');
    send(res, 200, buf, TYPES[path.extname(file)] || 'application/octet-stream');
  });
}

// Chybny pozadavek (napr. poskozena adresa) dostane chybovou odpoved; server a s nim cela aplikace bezi dal.
const server = http.createServer((req, res) => {
  // po kazdem zapisu (data, prilohy, nastaveni) se za chvili zkontroluje, co je potreba odeslat do spolecne slozky
  if (req.method !== 'GET' && !/^\/api\/(sdileni\/|tema$|ai\/zapis$)/.test(String(req.url).split('?')[0])) res.on('finish', () => { sdileni.naplanuj(); if (!/^\/api\/(data|texty\/)/.test(String(req.url))) texty.naplanuj(); });
  try { obsluha(req, res); } catch (e) {
    try {
      if (res.headersSent) res.destroy();
      else if (e instanceof URIError || e.code === 'ERR_INVALID_URL') send(res, 400, 'Neplatna adresa');
      else send(res, 500, 'Chyba serveru: ' + e.message);
    } catch (e2) { /* spojeni uz je zavrene */ }
  }
});

// start(onReady): spusti server; kdyz uz na portu bezi jina instance, jen to oznami.
function start(onReady) {
  ensureData();
  email.init(DATA_DIR);
  datovka.init(DATA_DIR);
  uklidNahledu();
  zaloha.init(DATA_DIR, OTISK_DAT);
  ai.init(DATA_DIR);
  gkalendar.init(DATA_DIR, PORT, OTISK_DAT);
  webdeska.init(DATA_DIR, OTISK_DAT);
  sdileni.init({ data: DATA_DIR, verze: require('./package.json').version, otiskDat: OTISK_DAT, seed: SEED_FILE, heslo: zaloha.heslo, cloud: zaloha.jeCloud });
  sdileni.start();
  texty.init(DATA_DIR, SOFFICE);
  skeny.init(DATA_DIR);
  uklidKopii();
  setInterval(uklidKopii, 6 * 3600000).unref();
  // automaticka zaloha: minutu po spusteni a pak kazdou hodinu (provede se jen kdyz je potreba)
  setTimeout(zaloha.automaticky, 60000).unref();
  setInterval(zaloha.automaticky, 3600000).unref();
  server.on('error', (e) => {
    if (e.code === 'EADDRINUSE') return onReady && onReady(true);
    throw e;
  });
  server.listen(PORT, '127.0.0.1', () => onReady && onReady(false));
}

module.exports = { start, PORT, DATA_DIR, pdfChromium, OTISK_DAT, sdileni };

if (require.main === module) {
  start((uzBezi) => {
    console.log((uzBezi ? 'Pomocnik uz bezi na' : 'Pomocnik obce bezi na') + ' http://127.0.0.1:' + PORT);
    if (uzBezi) process.exit(0);
  });
}
