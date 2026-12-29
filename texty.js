// Text priloh pro hledani. Prilohy (data/prilohy/<id>/<soubor>) se na pozadi jedna po druhe prectou a text se odklada
// do data/texty.json. Je to jen odvozeny rejstrik: do zaloh ani do spolecne slozky nejde a kdyz chybi, sestavi se znovu.
// Nejdriv se ctou soubory, ktere text obsahuji, az potom se rozpoznava text v naskenovanych listech (trva dele).
const fs = require('fs');
const path = require('path');
const { Worker } = require('worker_threads');
const { zapisBezpecne } = require('./uloziste');

const PRIPONY = ['.pdf', '.docx', '.doc', '.odt', '.rtf', '.xlsx', '.ods', '.txt', '.csv', '.eml', '.html', '.htm', '.jpg', '.jpeg', '.png', '.bmp', '.webp'];
const NEJVIC_BAJTU = 60e6, NEJVIC_ZNAKU = 300000, LIMIT_SOUBORU = 5 * 60000;
const PO_STARTU = +process.env.AGENDA_TEXTY_ODKLAD || 20000, PO_ZMENE = +process.env.AGENDA_TEXTY_ODKLAD || 5000;

let prilohy = '', soubor = '', soffice = '';
let rejstrik = {};              // 'id/nazev' -> { b: velikost, m: cas zmeny, t: text, o: rozpoznano ze skenu, x: chyba }
const proHledani = new Map();   // 'id/nazev' -> text bez diakritiky
let bezi = false, znovu = false, zbyva = 0, casovac = null, vlakno = null;

const bezDiakritiky = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

function init(dataDir, cestaSoffice) {
  prilohy = path.join(dataDir, 'prilohy'); soubor = path.join(dataDir, 'texty.json'); soffice = cestaSoffice || '';
  try { rejstrik = JSON.parse(fs.readFileSync(soubor, 'utf8')) || {}; } catch (e) { rejstrik = {}; }
  naplanuj(PO_STARTU);
}
function naplanuj(za = PO_ZMENE) {
  clearTimeout(casovac);
  casovac = setTimeout(() => { projdi().catch(() => {}); }, za);
  casovac.unref();
}
function uloz() { try { zapisBezpecne(soubor, JSON.stringify(rejstrik)); } catch (e) { /* zkusi se pri dalsim souboru */ } }

async function soubory() {
  const out = [];
  let slozky = [];
  try { slozky = await fs.promises.readdir(prilohy, { withFileTypes: true }); } catch (e) { return out; }
  for (const s of slozky) if (s.isDirectory()) {
    let jmena = [];
    try { jmena = await fs.promises.readdir(path.join(prilohy, s.name)); } catch (e) { continue; }
    for (const n of jmena) if (PRIPONY.includes(path.extname(n).toLowerCase())) {
      try { const st = await fs.promises.stat(path.join(prilohy, s.name, n)); if (st.isFile()) out.push({ klic: `${s.name}/${n}`, cesta: path.join(prilohy, s.name, n), b: st.size, m: Math.round(st.mtimeMs) }); } catch (e) { /* mezitim smazany */ }
    }
  }
  return out;
}

function zastavVlakno() { const v = vlakno; vlakno = null; if (v) v.terminate().catch(() => {}); }
function noveVlakno() {
  const v = new Worker(path.join(__dirname, 'texty-prace.js'));
  v.on('error', () => {});   // chyba mezi soubory nesmi shodit aplikaci
  return v;
}
function precti(ukol) {
  return new Promise((hotovo) => {
    const v = vlakno ||= noveVlakno();
    const konec = (vysledek, zrusit) => {
      clearTimeout(limit);
      v.off('message', zprava); v.off('exit', skoncilo); v.off('error', chyba);
      if (zrusit && vlakno === v) zastavVlakno();
      hotovo(vysledek);
    };
    const zprava = (x) => konec(x), chyba = (e) => konec({ chyba: e.message }, true), skoncilo = () => konec({ chyba: 'čtení se přerušilo' }, true);
    const limit = setTimeout(() => konec({ chyba: 'čtení trvalo příliš dlouho' }, true), LIMIT_SOUBORU);
    limit.unref();
    v.on('message', zprava); v.on('error', chyba); v.on('exit', skoncilo);
    v.unref();
    v.postMessage({ ...ukol, soffice });
  });
}

async function projdi() {
  if (bezi) { znovu = true; return; }
  bezi = true;
  try {
    const vse = await soubory(), jsou = new Set(vse.map((s) => s.klic));
    let zmena = false;
    for (const k of Object.keys(rejstrik)) if (!jsou.has(k)) { delete rejstrik[k]; proHledani.delete(k); zmena = true; }
    const ceka = vse.filter((s) => { const r = rejstrik[s.klic]; return !r || r.b !== s.b || r.m !== s.m; });
    const zapis = (s, v) => {
      rejstrik[s.klic] = { b: s.b, m: s.m, t: String(v.text || '').replace(/\s+/g, ' ').trim().slice(0, NEJVIC_ZNAKU), ...(v.ocr ? { o: 1 } : {}), ...(v.chyba ? { x: String(v.chyba).slice(0, 200) } : {}) };
      proHledani.delete(s.klic); zmena = true;
    };
    let odUlozeni = Date.now();
    const skeny = [];
    zbyva = ceka.length;
    for (const [seznam, ocr] of [[ceka, false], [skeny, true]]) for (const s of seznam) {
      const v = s.b > NEJVIC_BAJTU ? { chyba: 'příliš velký soubor' } : await precti({ cesta: s.cesta, ocr });
      if (v.potrebujeOcr) { skeny.push(s); continue; }
      zapis(s, v); zbyva -= 1;
      if (Date.now() - odUlozeni > 15000) { uloz(); odUlozeni = Date.now(); }
    }
    if (zmena) uloz();
  } finally { bezi = false; zbyva = 0; zastavVlakno(); }
  if (znovu) { znovu = false; naplanuj(); }
}

function stav() {
  const v = Object.values(rejstrik);
  return { precteno: v.filter((x) => x.t).length, zeSkenu: v.filter((x) => x.t && x.o).length, bezTextu: v.filter((x) => !x.t).length, zbyva, bezi };
}
// slova uz bez diakritiky; vraci { id: [{ nazev, slova: [poradi nalezenych slov], ukazka }] }
function hledat(slova) {
  const s = (Array.isArray(slova) ? slova : []).slice(0, 12).map(bezDiakritiky), out = {};
  if (!s.some((x) => x.length >= 2)) return out;
  for (const [klic, r] of Object.entries(rejstrik)) {
    if (!r.t) continue;
    if (!proHledani.has(klic)) proHledani.set(klic, bezDiakritiky(r.t));
    const text = proHledani.get(klic), mista = s.map((x) => (x.length >= 2 ? text.indexOf(x) : -1)), nalezena = mista.flatMap((m, i) => (m >= 0 ? [i] : []));
    if (!nalezena.length) continue;
    // ukazka od nejdelsiho nalezeneho slova; pozice sedi, dokud text neobsahuje rozlozenou diakritiku
    const kde = mista[nalezena.reduce((a, b) => (s[b].length > s[a].length ? b : a))], puvodni = r.t.normalize('NFC');
    const od = puvodni.length === text.length ? Math.max(0, kde - 50) : -1;
    const [id, ...n] = klic.split('/');
    (out[id] ??= []).push({ nazev: n.join('/'), slova: nalezena, ukazka: od < 0 ? '' : `${od ? '…' : ''}${puvodni.slice(od, od + 150)}…` });
  }
  return out;
}

module.exports = { init, naplanuj, stav, hledat };
