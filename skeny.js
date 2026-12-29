// Slozka, do ktere uklada skener. Aplikace z ni jen cte: novy sken nabidne ke spisu a pri prilozeni ho zkopiruje.
// Slozka muze byt i na Disku Google (skeny z mobilu): soubor, ktery je jen online, se stahne pri nahledu nebo prilozeni.
// Puvodni soubor ve slozce zustava. Nastaveni a vyrizene skeny jsou v data/skeny.json a plati jen pro tento pocitac.
const fs = require('fs');
const path = require('path');
const { zapisBezpecne } = require('./uloziste');

const TYPY = ['.pdf', '.jpg', '.jpeg', '.png'];
const NEJVIC = 50, DNI_ZPET = 7, NEJVETSI = 60e6;
let data = '', soubor = '';
let n = { slozka: '', od: 0, vyrizene: {} };

function init(dataDir) {
  data = path.resolve(dataDir); soubor = path.join(data, 'skeny.json');
  try { n = { ...n, ...JSON.parse(fs.readFileSync(soubor, 'utf8')) }; } catch (e) { /* jeste nenastaveno */ }
}
const uloz = () => zapisBezpecne(soubor, JSON.stringify(n, null, 2));
// bez casu zmeny: Disk Google ho po synchronizaci muze posunout a sken by se nabidl znovu
const klic = (s) => `${s.nazev}|${s.velikost}`;
const NEJVIC_VYRIZENYCH = 2000;

function vsechny() {
  return fs.readdirSync(n.slozka, { withFileTypes: true }).filter((e) => e.isFile() && !e.name.startsWith('.') && TYPY.includes(path.extname(e.name).toLowerCase())).flatMap((e) => {
    try { const st = fs.statSync(path.join(n.slozka, e.name)); return [{ nazev: e.name, velikost: st.size, cas: Math.round(st.mtimeMs) }]; } catch (x) { return []; }
  });
}
function stav() {
  if (!n.slozka) return { slozka: '', dostupna: true, soubory: [], dalsich: 0 };
  let vse;
  try { vse = vsechny(); } catch (e) { return { slozka: n.slozka, dostupna: false, soubory: [], dalsich: 0 }; }
  // vyrizene skeny, ktere ve slozce nejsou, se zapomenou, az kdyz jich je hodne: Disk po spusteni ukaze slozku chvili prazdnou
  if (Object.keys(n.vyrizene).length > NEJVIC_VYRIZENYCH) {
    const jsou = new Set(vse.map(klic));
    for (const k of Object.keys(n.vyrizene)) if (!jsou.has(k)) delete n.vyrizene[k];
    uloz();
  }
  // soubor, do ktereho skener jeste zapisuje, se ukaze az za chvili
  const nove = vse.filter((s) => s.cas >= n.od && !n.vyrizene[klic(s)] && s.velikost > 0 && Date.now() - s.cas > 2500).sort((a, b) => b.cas - a.cas);
  return { slozka: n.slozka, dostupna: true, soubory: nove.slice(0, NEJVIC), dalsich: Math.max(0, nove.length - NEJVIC) };
}
function nastav(slozka) {
  const s = String(slozka || '').trim().replace(/^"(.*)"$/, '$1');
  if (s) {
    if (!path.isAbsolute(s)) throw new Error('Zadejte celou cestu ke složce, třeba C:\\Skeny.');
    const cil = path.resolve(s);
    if (cil === data || cil.startsWith(data + path.sep)) throw new Error('Složka s daty aplikace nemůže být složkou skeneru.');
    let je = false; try { je = fs.statSync(cil).isDirectory(); } catch (e) { /* neni */ }
    if (!je) throw new Error('Taková složka v počítači není.');
    // starsi soubory se nenabizeji, jen posledni tyden
    if (cil !== n.slozka) n = { slozka: cil, od: Date.now() - DNI_ZPET * 86400000, vyrizene: {} };
  } else n = { slozka: '', od: 0, vyrizene: {} };
  uloz();
  return stav();
}
// cesta k nabizenemu skenu; nazev se bere jen ze seznamu slozky, takze nejde sahnout jinam
function najdi(nazev) {
  const s = n.slozka && vsechny().find((x) => x.nazev === String(nazev || ''));
  if (!s) throw new Error('Sken už ve složce není.');
  return { ...s, cesta: path.join(n.slozka, s.nazev) };
}
function skryt(nazvy) {
  for (const s of (Array.isArray(nazvy) ? nazvy : []).map(najdi)) n.vyrizene[klic(s)] = 'skryto';
  uloz();
  return stav();
}
async function priloz({ nazev, dok, jako }, prilohy) {
  const s = najdi(nazev), pripona = path.extname(s.nazev).toLowerCase();
  if (s.velikost > NEJVETSI) throw new Error('Sken je větší než 60 MB. Naskenujte ho v nižším rozlišení.');
  let obsah;
  try { obsah = await fs.promises.readFile(s.cesta); } catch (e) { throw new Error('Soubor se nepodařilo přečíst. Je-li složka na Disku Google, zkontrolujte připojení k internetu a zkuste to znovu.'); }
  let stran = 1;
  if (pripona === '.pdf') {
    try { stran = (await require('pdf-lib').PDFDocument.load(obsah, { ignoreEncryption: true })).getPageCount(); } catch (e) { throw new Error('Sken nejde přečíst jako PDF. Je možné, že se ještě ukládá; zkuste to za chvíli.'); }
  }
  const slozka = path.join(prilohy, dok), zaklad = path.parse(path.basename(String(jako || s.nazev)).replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').trim()).name || 'sken';
  await fs.promises.mkdir(slozka, { recursive: true });
  for (let i = 1; ; i++) {
    const cil = `${zaklad}${i > 1 ? ` (${i})` : ''}${pripona}`;
    try { await fs.promises.writeFile(path.join(slozka, cil), obsah, { flag: 'wx' }); } catch (e) { if (e.code === 'EEXIST') continue; throw e; }
    n.vyrizene[klic(s)] = 'přiloženo';
    uloz();
    return { nazev: cil, stran, stav: stav() };
  }
}

module.exports = { init, stav, nastav, najdi, skryt, priloz };
