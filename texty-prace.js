// Precteni textu z jedne prilohy. Bezi ve vlastnim vlakne (spousti ho texty.js), aby dlouhy soubor nezdrzoval aplikaci.
// Zprava dovnitr: { cesta, ocr, soffice }; ven: { text, ocr } | { potrebujeOcr } | { chyba }.
// Nic neodchazi z pocitace: PDF cte knihovna unpdf, naskenovane listy rozpoznava Tesseract s pribalenym ceskym slovnikem.
const { parentPort } = require('worker_threads');
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const { execFileSync } = require('child_process');

const OCR_STRAN = 30;           // u delsich skenu se rozpozna jen zacatek
const ZNAKU_STRANY = 25;        // PDF s mene znaky na stranu se bere jako sken
const NEJVETSI_ROZBALENI = 40e6;
const OBRAZKY = ['.jpg', '.jpeg', '.png', '.bmp', '.webp'];

// Soubor uvnitr archivu ZIP (docx, odt, xlsx jsou ZIP s XML); null, kdyz v nem neni.
function zeZipu(buf, chci) {
  let konec = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) if (buf.readUInt32LE(i) === 0x06054b50) { konec = i; break; }
  if (konec < 0) throw new Error('poškozený soubor');
  const pocet = buf.readUInt16LE(konec + 10);
  const out = [];
  for (let n = 0, p = buf.readUInt32LE(konec + 16); n < pocet && buf.readUInt32LE(p) === 0x02014b50; n++) {
    const metoda = buf.readUInt16LE(p + 10), delka = buf.readUInt32LE(p + 20), jmeno = buf.readUInt16LE(p + 28);
    const nazev = buf.toString('utf8', p + 46, p + 46 + jmeno), m = buf.readUInt32LE(p + 42);
    if (chci.test(nazev)) {
      const od = m + 30 + buf.readUInt16LE(m + 26) + buf.readUInt16LE(m + 28), data = buf.subarray(od, od + delka);
      out.push((metoda === 8 ? zlib.inflateRawSync(data, { maxOutputLength: NEJVETSI_ROZBALENI }) : data).toString('utf8'));
    }
    p += 46 + jmeno + buf.readUInt16LE(p + 30) + buf.readUInt16LE(p + 32);
  }
  return out.join('\n');
}
const ENTITY = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const zXml = (xml) => xml.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ')
  .replace(/<\/(w:p|text:p|text:h|si|p|div|tr|td|li|h\d)>|<(w:tab|w:br|br|text:tab|text:line-break|text:s)\b[^>]*>/gi, ' ').replace(/<[^>]+>/g, '')
  .replace(/&(#x?[0-9a-f]+|\w+);/gi, (cele, e) => { if (e[0] !== '#') return ENTITY[e.toLowerCase()] || cele; const k = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : +e.slice(1); return k > 0 && k < 0x110000 ? String.fromCodePoint(k) : ' '; });

function pres(soffice, buf, pripona) {
  if (!soffice) throw new Error('chybí LibreOffice');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'obecni-agenda-text-'));
  try {
    const vstup = path.join(tmp, 'soubor' + pripona);
    fs.writeFileSync(vstup, buf);
    execFileSync(soffice, [`-env:UserInstallation=file:///${path.join(os.tmpdir(), 'obecni-agenda-lo-texty').replace(/\\/g, '/').replace(/^\//, '')}`, '--headless', '--convert-to', 'txt:Text', '--outdir', tmp, vstup], { timeout: 90000, windowsHide: true, stdio: 'ignore' });
    return fs.readFileSync(path.join(tmp, 'soubor.txt'), 'utf8');
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}

let cteckaObrazku = null;
async function rozpoznej(obrazek) {
  cteckaObrazku ||= require('tesseract.js').createWorker('ces', 1, {
    langPath: path.join(path.dirname(require.resolve('@tesseract.js-data/ces/package.json')), '4.0.0_best_int'), cacheMethod: 'none', gzip: true, errorHandler: () => {},
  });
  return (await (await cteckaObrazku).recognize(obrazek)).data.text;
}
// body obrazku z PDF do jednoducheho formatu PPM, ktery Tesseract precte bez dalsiho prevodu
function naPpm({ width, height, data }) {
  const n = width * height, k = Math.round(data.length / n), out = Buffer.alloc(n * 3);
  if (![1, 3, 4].includes(k)) return null;
  for (let i = 0; i < n; i++) { out[i * 3] = data[i * k]; out[i * 3 + 1] = data[i * k + (k > 1 ? 1 : 0)]; out[i * 3 + 2] = data[i * k + (k > 1 ? 2 : 0)]; }
  return Buffer.concat([Buffer.from(`P6\n${width} ${height}\n255\n`), out]);
}

async function zPdf(buf, ocr) {
  const u = await import('unpdf');
  const pdf = await u.getDocumentProxy(new Uint8Array(buf));
  try {
    const { text } = await u.extractText(pdf, { mergePages: true });
    if (text.trim().length >= ZNAKU_STRANY * pdf.numPages) return { text };
    if (!ocr) return { potrebujeOcr: true };
    const casti = [text];
    for (let s = 1; s <= Math.min(pdf.numPages, OCR_STRAN); s++) {
      // mensi obrazky jsou loga a podpisy
      for (const o of await u.extractImages(pdf, s)) if (o.width * o.height > 250000) { const p = naPpm(o); if (p) casti.push(await rozpoznej(p)); }
    }
    return { text: casti.join('\n'), ocr: true };
  } finally { await pdf.destroy?.(); }
}

async function precti({ cesta, ocr, soffice }) {
  const pripona = path.extname(cesta).toLowerCase(), buf = fs.readFileSync(cesta);
  if (pripona === '.pdf') return zPdf(buf, ocr);
  if (OBRAZKY.includes(pripona)) return ocr ? { text: await rozpoznej(buf), ocr: true } : { potrebujeOcr: true };
  if (pripona === '.docx') return { text: zXml(zeZipu(buf, /^word\/(document|footnotes|header\d*|footer\d*)\.xml$/)) };
  if (pripona === '.xlsx') return { text: zXml(zeZipu(buf, /^xl\/sharedStrings\.xml$/)) };
  if (['.odt', '.ods'].includes(pripona)) return { text: zXml(zeZipu(buf, /^content\.xml$/)) };
  if (['.doc', '.rtf'].includes(pripona)) return { text: pres(soffice, buf, pripona) };
  if (pripona === '.eml') { const m = await require('mailparser').simpleParser(buf); return { text: `${m.subject || ''}\n${m.text || ''}` }; }
  if (['.html', '.htm'].includes(pripona)) return { text: zXml(buf.toString('utf8')) };
  return { text: buf.toString('utf8') };
}

parentPort.on('message', (ukol) => {
  precti(ukol).then((v) => parentPort.postMessage(v), (e) => parentPort.postMessage({ chyba: String((e && e.message) || e) }));
});
