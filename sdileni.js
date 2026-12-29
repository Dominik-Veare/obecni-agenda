// Prace na vice pocitacich: stav aplikace (data, nastaveni pripojeni bez hesel, prilohy) se prubezne odklada do
// spolecne slozky, typicky na Google Disku, a na druhem pocitaci se z ni nacte.
//
// Jak to drzi pohromade:
// - Kazde odlozeni je nova revize. Soubor Obecni-agenda-stav.json (drive jmeno z profil.js) ve spolecne slozce rika, ktera revize plati, kdo a kdy
//   ji zapsal a v jake verzi aplikace. Data revize jsou v jednom souboru stavy/stav-<revize>.bin, prilohy ve slozce
//   prilohy/ pod otiskem obsahu (kazda priloha se nahraje jen jednou a uz se nemeni).
// - Tento pocitac si pamatuje, ze ktere revize vychazi (zaklad) a otisk dat, ktery s ni souhlasil. Podle toho pozna,
//   jestli se zmenila data tady, na Disku, nebo oboji. Zmena jen tady se odesle, zmena jen na Disku se nacte,
//   zmena na obou stranach je dvoji stav a rozhodne uzivatel. Starsi stav tak nikdy potichu neprepise novejsi.
// - Kazda revize nese pocitadla zapisu jednotlivych pocitacu (citace). Podle nich se pozna stav, ktery jinde vznikl
//   ze starsiho zakladu, protoze odeslani z tohoto pocitace na Disk nedorazilo vcas: nenacte se potichu, i kdyz se
//   tady od posledniho odeslani nic nezmenilo. Revize ze starsich verzi pocitadla nemaji a plati pro ne puvodni pravidlo.
// - Disk synchronizuje soubory jednotlive a se zpozdenim. Proto se pred nactenim overi otisky vsech souboru revize;
//   kdyz neco chybi, nic se nemeni a zkusi se to pozdeji.
// - Pred kazdym nactenim se dosavadni mistni stav odlozi do data/zalohy/pred-nactenim-<cas>.
// - Se sifrovanim (heslo k zaloham) je obsah na Disku necitelny bez hesla. Hesla ke schrankam se nesdili.
// Vyvojova verze se zkusebnimi daty nesdili nikdy.
const fs = require('fs');
const fsp = fs.promises;
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');
const uloziste = require('./uloziste');
const nazvy = require('./nazvy');

const VYVOJ = !!process.env.AGENDA_VYVOJ;
const SOUBORY = ['obec.json', 'email.json', 'email2.json', 'datovka.json', 'ai.json'];
// Spolecna slozka zalozena verzi do 1.21 si drzi puvodni jmeno souboru se stavem: starsi verze na druhem pocitaci
// jiny nezna a dva soubory vedle sebe by znamenaly dva ruzne platne stavy.
const MANIFEST = `${nazvy.SOUBOR}-stav.json`;
const MANIFEST_DRIVE = `${nazvy.SOUBOR_DRIVE || nazvy.SOUBOR}-stav.json`;
const jmenoManifestu = (n) => {
  if (n.manifest === MANIFEST || n.manifest === MANIFEST_DRIVE) return n.manifest;
  // pocitac, ktery uz sdilel a jmeno poznamenane nema, sdilel ve starsi verzi
  return n.zaklad || fs.existsSync(path.join(n.slozka, MANIFEST_DRIVE)) ? MANIFEST_DRIVE : MANIFEST;
};
const FORMAT = 1;
const POCITAC = String(process.env.AGENDA_POCITAC || os.hostname() || 'počítač').slice(0, 60);
const INSTALATOR = new RegExp(`^(?:${nazvy.SOUBORY_RE})-instalace-(\\d+)\\.(\\d+)\\.(\\d+)\\.exe$`);
const SLOZKY_INSTALACE = [`${nazvy.APLIKACE} instalace`, nazvy.drivejsi(' instalace')].filter(Boolean);
const ZNACKA = Buffer.from('MSD1');
const HISTORIE = 5;          // kolik predchozich revizi zustava na Disku
const JINDE_MINUT = 20;      // jak dlouho se druhy pocitac povazuje za otevreny od posledniho ohlaseni

let DATA, CFG, KES, VERZE, OTISK_DAT, SEED, hesloZaloh = () => null, jeCloud = () => false;
let posledni = { stav: 'vypnuto' };
let fronta = Promise.resolve();
let casovac = null;
let prerusit = false;
let kes = null;
let nacteno = null;          // co se v tomto behu aplikace nacetlo z Disku (pro oznameni v rozhrani)
let ohlaseno = 0;

function init({ data, verze, otiskDat, seed, heslo, cloud }) {
  DATA = data; VERZE = verze; OTISK_DAT = otiskDat; SEED = seed;
  CFG = path.join(data, 'sdileni.json');
  KES = path.join(data, 'sdileni-kes.json');
  if (heslo) hesloZaloh = heslo;
  if (cloud) jeCloud = cloud;
}

function nastaveni() {
  let n = {};
  try { n = JSON.parse(fs.readFileSync(CFG, 'utf8')); } catch (e) { /* zatim nenastaveno */ }
  return { slozka: '', instalace: '', zapnuto: false, sifrovat: false, otiskDat: '', zaklad: '', otisk: '', synchronizovano: '', ...n };
}
const uloz = (n) => { const tmp = CFG + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(n, null, 2), 'utf8'); fs.renameSync(tmp, CFG); };

const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
const cisla = (v) => String(v || '').split('.').map((x) => parseInt(x, 10) || 0);
function porovnejVerze(a, b) {
  const x = cisla(a), y = cisla(b);
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0) ? 1 : -1;
  return 0;
}

// ---------- sifrovani ----------
const klice = new Map();
function klicPro(sul) {
  const h = hesloZaloh();
  if (!h) return Promise.resolve(null);
  const id = sha(h + ':' + sul);
  if (!klice.has(id)) {
    klice.set(id, new Promise((ok, chyba) => crypto.scrypt(h, Buffer.from(sul, 'hex'), 32, { N: 32768, r: 8, p: 1, maxmem: 128 * 1024 * 1024 }, (e, k) => (e ? chyba(e) : ok(k)))));
  }
  return klice.get(id);
}
const idKlice = (klic) => (klic ? sha(klic).slice(0, 8) : 'p');
function zasifruj(buf, klic) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', klic, iv);
  const sifra = Buffer.concat([c.update(buf), c.final()]);
  return Buffer.concat([ZNACKA, iv, c.getAuthTag(), sifra]);
}
function rozsifruj(buf, klic) {
  if (buf.length < 32 || !buf.subarray(0, 4).equals(ZNACKA)) throw new Error('soubor není zašifrovaný stav aplikace');
  const d = crypto.createDecipheriv('aes-256-gcm', klic, buf.subarray(4, 16));
  d.setAuthTag(buf.subarray(16, 32));
  return Buffer.concat([d.update(buf.subarray(32)), d.final()]);
}

// ---------- balik se stavem ----------
// pro kazdy soubor [delka nazvu u16][nazev utf8][delka obsahu u32][obsah]; cele zabaleno gzipem
function zabal(polozky) {
  const casti = [];
  for (const [nazev, obsah] of polozky) {
    const n = Buffer.from(nazev, 'utf8'), h = Buffer.alloc(6);
    h.writeUInt16BE(n.length, 0); h.writeUInt32BE(obsah.length, 2);
    casti.push(h.subarray(0, 2), n, h.subarray(2), obsah);
  }
  return zlib.gzipSync(Buffer.concat(casti));
}
function rozbal(buf) {
  const data = zlib.gunzipSync(buf), out = new Map();
  let i = 0;
  while (i < data.length) {
    const dn = data.readUInt16BE(i); i += 2;
    const nazev = data.subarray(i, i + dn).toString('utf8'); i += dn;
    const dl = data.readUInt32BE(i); i += 4;
    out.set(nazev, data.subarray(i, i + dl)); i += dl;
  }
  return out;
}

// ---------- mistni stav ----------
function nactiKes() {
  if (kes) return kes;
  kes = new Map();
  try { for (const [c, v] of Object.entries(JSON.parse(fs.readFileSync(KES, 'utf8')))) kes.set(c, v); } catch (e) { /* zadna */ }
  return kes;
}
function ulozKes(platne) {
  const k = nactiKes(), o = {};
  for (const c of platne) if (k.has(c)) o[c] = k.get(c);
  for (const c of [...k.keys()]) if (!(c in o)) k.delete(c);
  try { fs.writeFileSync(KES, JSON.stringify(o), 'utf8'); } catch (e) { /* jen zrychleni, obejde se bez nej */ }
}
function otiskSouboru(soubor) {
  return new Promise((ok, chyba) => {
    const h = crypto.createHash('sha256');
    fs.createReadStream(soubor).on('error', chyba).on('data', (c) => h.update(c)).on('end', () => ok(h.digest('hex')));
  });
}
// Hlavni data se sdileji vcelku (i se zpravami, ktere jsou na disku zvlast), takze stav prectou i starsi verze aplikace.
// data, nastaveni a seznam priloh s otisky; otisk celeho stavu slouzi k poznani zmeny
async function mistniStav() {
  const soubory = [];
  for (const s of SOUBORY) {
    // naraz: soubor otevreny pres nekolik kroku smycky udalosti by Windows nedovolil pri ukladani prepsat
    try { soubory.push([s, s === 'obec.json' ? uloziste.ctiCele(DATA) : fs.readFileSync(path.join(DATA, s))]); } catch (e) { /* soubor neni */ }
  }
  const prilohy = [], k = nactiKes();
  const projdi = async (dir, rel) => {
    let polozky;
    try { polozky = await fsp.readdir(dir, { withFileTypes: true }); } catch (e) { return; }
    polozky.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    for (const e of polozky) {
      const p = path.join(dir, e.name), r = `${rel}/${e.name}`;
      if (e.isDirectory()) { await projdi(p, r); continue; }
      if (!e.isFile()) continue;
      const st = await fsp.stat(p);
      let z = k.get(r);
      if (!z || z.v !== st.size || z.m !== st.mtimeMs) { z = { v: st.size, m: st.mtimeMs, h: await otiskSouboru(p) }; k.set(r, z); }
      prilohy.push({ c: r, h: z.h, v: st.size });
    }
  };
  await projdi(path.join(DATA, 'prilohy'), 'prilohy');
  const otisk = sha(JSON.stringify([soubory.map(([n, b]) => [n, sha(b)]), prilohy.map((p) => [p.c, p.h])]));
  return { soubory, prilohy, otisk };
}
const VYCHOZI_DRIVE = require('./profil').drive.vychozi || '';   // otisk vychozich dat z doby drivejsiho jmena
// data, se kterymi se jeste nepracovalo (cerstva instalace): nacteni stavu z Disku nic neznici
function jsouVychozi(mistni) {
  try {
    const obec = mistni.soubory.find(([n]) => n === 'obec.json');
    if (mistni.prilohy.length || !obec) return false;
    // totez plati pro drivejsi vychozi data (konce radku se v kopii z Windows mohou lisit)
    return obec[1].equals(fs.readFileSync(SEED)) || sha(obec[1].toString('utf8').replace(/\r\n/g, '\n')) === VYCHOZI_DRIVE;
  } catch (e) { return false; }
}
const platnaData = (buf) => {
  try { const d = JSON.parse(buf.toString('utf8')); return !!(d && typeof d === 'object' && d.obec && Array.isArray(d.zasedani)); } catch (e) { return false; }
};

// ---------- spolecna slozka ----------
async function zapisAtomicky(cil, buf) {
  await fsp.mkdir(path.dirname(cil), { recursive: true });
  const tmp = `${cil}.cast-${crypto.randomBytes(4).toString('hex')}`;
  await fsp.writeFile(tmp, buf);
  await fsp.rename(tmp, cil);
}
function ctiManifest(n) {
  let text;
  try { text = fs.readFileSync(path.join(n.slozka, jmenoManifestu(n)), 'utf8'); } catch (e) { if (e.code === 'ENOENT') return null; throw e; }
  const m = JSON.parse(text);
  if (!m || typeof m !== 'object' || !/^[a-z0-9-]{6,40}$/.test(String(m.revize || '')) || !/^stav-[a-z0-9-]{6,40}\.bin$/.test(String(m.soubor || ''))) throw new Error('neplatný obsah');
  return m;
}
const cestaBlobu = (slozka, nazev) => path.join(slozka, 'prilohy', nazev.slice(0, 2), nazev);
const JMENO_BLOBU = /^[0-9a-f]{64}\.(p|[0-9a-f]{8})$/;
const bezpecnaPriloha = (c) => typeof c === 'string' && c.startsWith('prilohy/') && !c.split('/').some((x) => !x || x === '.' || x === '..' || /[<>:"\\|?*\x00-\x1f]/.test(x));
const razitko = (d = new Date()) => { const p = (x) => String(x).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`; };
const existuje = (cesta) => fsp.access(cesta).then(() => true, () => false);
const jsouStavy = async (slozka) => { try { return (await fsp.readdir(path.join(slozka, 'stavy'))).some((s) => /^stav-.+\.bin$/.test(s)); } catch (e) { return false; } };

// ---------- navaznost revizi ----------
// Pisar = tato slozka dat na tomto pocitaci (nahodne oznaceni; na jinem pocitaci se zalozi nove). Revize B navazuje
// na revizi A, kdyz ma vsechna pocitadla aspon tak velka jako A.
const platneCitace = (c) => !!c && typeof c === 'object' && !Array.isArray(c) && Object.values(c).every((x) => Number.isInteger(x) && x >= 0);
function pisar(n) {
  if (!n.pisar || n.pisarPocitac !== POCITAC) {
    Object.assign(n, { pisar: crypto.randomBytes(6).toString('hex'), pisarPocitac: POCITAC, citac: 0 });
    const n2 = nastaveni();
    Object.assign(n2, { pisar: n.pisar, pisarPocitac: POCITAC, citac: 0 });
    uloz(n2);
  }
  return n.pisar;
}
// true = stav na Disku navazuje na zaklad tohoto pocitace, false = nenavazuje, null = neda se zjistit (starsi verze)
function navazuje(n, m) {
  if (!platneCitace(m.citace) || !platneCitace(n.zakladCitace)) return null;
  return Object.entries(n.zakladCitace).every(([k, v]) => (m.citace[k] || 0) >= v);
}
function dalsiCitace(n, m) {
  const c = {}, ja = pisar(n);
  for (const zdroj of [m && m.citace, n.zakladCitace]) {
    if (platneCitace(zdroj)) for (const [k, v] of Object.entries(zdroj)) c[k] = Math.max(c[k] || 0, v);
  }
  c[ja] = Math.max(c[ja] || 0, n.citac || 0) + 1;
  return c;
}

// ohlaseni, ze je aplikace na tomto pocitaci otevrena (druhy pocitac pak upozorni na praci na dvou mistech zaroven)
const souborOhlaseni = (slozka) => path.join(slozka, 'otevreno', POCITAC.replace(/[^\p{L}\p{N}_-]/gu, '_') + '.json');
function ohlasSe(n, hned) {
  if (!hned && Date.now() - ohlaseno < 5 * 60000) return;
  try {
    fs.mkdirSync(path.join(n.slozka, 'otevreno'), { recursive: true });
    fs.writeFileSync(souborOhlaseni(n.slozka), JSON.stringify({ pocitac: POCITAC, verze: VERZE, naposledy: new Date().toISOString() }), 'utf8');
    ohlaseno = Date.now();
  } catch (e) { /* ohlaseni je jen pomocne */ }
}
function odhlasSe(n) {
  try { fs.rmSync(souborOhlaseni(n.slozka), { force: true }); } catch (e) { /* slozka neni dostupna */ }
  ohlaseno = 0;
}
function otevrenoJinde(n) {
  const out = [];
  try {
    for (const s of fs.readdirSync(path.join(n.slozka, 'otevreno'))) {
      try {
        const o = JSON.parse(fs.readFileSync(path.join(n.slozka, 'otevreno', s), 'utf8'));
        if (o.pocitac && o.pocitac !== POCITAC && Date.now() - new Date(o.naposledy).getTime() < JINDE_MINUT * 60000) out.push({ pocitac: String(o.pocitac), naposledy: o.naposledy, verze: String(o.verze || '') });
      } catch (e) { /* rozepsany soubor */ }
    }
  } catch (e) { /* nikdo se neohlasil */ }
  return out;
}

// slozka s instalatory: novejsi verze aplikace, nez jaka prave bezi
function hledejInstalace(n) {
  if (n.instalace) return n.instalace;
  if (!n.slozka) return '';
  return SLOZKY_INSTALACE.map((s) => path.join(path.dirname(n.slozka), s)).find(nazvy.existuje) || '';
}
function aktualizace(n = nastaveni()) {
  const slozka = hledejInstalace(n);
  if (!slozka) return null;
  let nej = null;
  try {
    for (const s of fs.readdirSync(slozka)) {
      const m = INSTALATOR.exec(s);
      if (!m) continue;
      const v = `${+m[1]}.${+m[2]}.${+m[3]}`;
      if (porovnejVerze(v, VERZE) > 0 && (!nej || porovnejVerze(v, nej.verze) > 0)) nej = { verze: v, soubor: s, cesta: path.join(slozka, s) };
    }
  } catch (e) { /* slozka neni dostupna */ }
  return nej;
}

// ---------- vysledek pro rozhrani ----------
function vysledek(n, v, m) {
  const akt = VYVOJ ? null : aktualizace(n);
  posledni = {
    ...v, pocitac: POCITAC, verze: VERZE, vyvoj: VYVOJ, zjisteno: new Date().toISOString(),
    slozka: n.slozka, instalace: n.instalace, instalaceNalezena: hledejInstalace(n), zapnuto: !!n.zapnuto, sifrovat: !!n.sifrovat, maHeslo: !!hesloZaloh(),
    synchronizovano: n.synchronizovano || '', nacteno, cloud: jeCloud(n.slozka),
    disk: m ? { cas: m.cas, pocitac: m.pocitac, verze: m.verze, sifrovano: !!m.sifrovano, vlastni: m.revize === n.zaklad } : null,
    // data naposledy upravila novejsi verze aplikace, nez jaka bezi tady
    novejsiVerzeDat: m && porovnejVerze(m.verze, VERZE) > 0 ? String(m.verze) : '',
    // druhy pocitac pracoval ve starsi verzi
    starsiVerzeJinde: m && m.pocitac !== POCITAC && porovnejVerze(m.verze, VERZE) < 0 ? { verze: String(m.verze), pocitac: String(m.pocitac) } : null,
    aktualizace: akt ? { verze: akt.verze, soubor: akt.soubor, lzeSpustit: !!process.env.AGENDA_INSTALOVANA } : null,
    jinde: v.stav === 'vypnuto' || v.stav === 'nedostupna' || v.stav === 'jina-slozka' ? [] : otevrenoJinde(n),
  };
  return posledni;
}

// ---------- odeslani mistniho stavu na Disk ----------
async function odesli(n, mistni, m) {
  // sifrovana spolecna slozka zustava sifrovana, i kdyz do ni poprve zapisuje pocitac, ktery sifrovani zapnute nema
  // (sifrovani jde vypnout jen vyslovne v nastaveni na pocitaci, ktery ze stavu na Disku vychazi)
  if (m && m.sifrovano && !n.sifrovat && m.revize !== n.zaklad) {
    n = { ...n, sifrovat: true };
    const n0 = nastaveni(); n0.sifrovat = true; uloz(n0);
  }
  if (n.sifrovat && !hesloZaloh()) return vysledek(n, { stav: 'chybi-heslo' }, m);
  const sul = m && m.sul && /^[0-9a-f]{32}$/.test(m.sul) ? m.sul : crypto.randomBytes(16).toString('hex');
  const klic = n.sifrovat ? await klicPro(sul) : null;
  const pripona = idKlice(klic);
  const index = [];
  for (const p of mistni.prilohy) {
    const nazev = `${p.h}.${pripona}`, cil = cestaBlobu(n.slozka, nazev);
    index.push({ c: p.c, h: p.h, v: p.v, b: nazev });
    if (await existuje(cil)) continue;
    const buf = await fsp.readFile(path.join(DATA, p.c));
    // priloha se od precteni seznamu zmenila: odeslani se zopakuje pri pristi kontrole
    if (sha(buf) !== p.h) return vysledek(n, { stav: 'ceka', podrobnosti: 'Přílohy se právě mění.' }, m);
    await zapisAtomicky(cil, klic ? zasifruj(buf, klic) : buf);
  }
  const revize = `${Date.now().toString(36)}-${crypto.randomBytes(4).toString('hex')}`;
  let balik = zabal([...mistni.soubory, ['prilohy.json', Buffer.from(JSON.stringify(index), 'utf8')]]);
  if (klic) balik = zasifruj(balik, klic);
  const soubor = `stav-${revize}.bin`;
  await zapisAtomicky(path.join(n.slozka, 'stavy', soubor), balik);
  // mezitim mohl zapsat jiny pocitac: jeho stav se nesmi prepsat
  let ted = null;
  try { ted = ctiManifest(n); } catch (e) { /* necitelny soubor se prepise platnym */ }
  if ((ted ? ted.revize : '') !== (m ? m.revize : '')) {
    await fsp.rm(path.join(n.slozka, 'stavy', soubor), { force: true });
    return vysledek(n, { stav: 'konflikt', mistniZmena: casMistniZmeny() }, ted);
  }
  // nastaveni se behem odesilani zmenilo (jina slozka, vypnuto): do puvodni slozky se uz nic nezapise
  const nTed = nastaveni();
  if (nTed.slozka !== n.slozka || !nTed.zapnuto) {
    await fsp.rm(path.join(n.slozka, 'stavy', soubor), { force: true });
    return vysledek(nTed, { stav: nTed.zapnuto ? 'ceka' : 'vypnuto' });
  }
  const citace = dalsiCitace(n, m);
  const historie = m ? [{ revize: m.revize, cas: m.cas, pocitac: m.pocitac, verze: m.verze, soubor: m.soubor }, ...(Array.isArray(m.historie) ? m.historie : [])].slice(0, HISTORIE) : [];
  const novy = { format: FORMAT, revize, predchozi: m ? m.revize : '', cas: new Date().toISOString(), verze: VERZE, pocitac: POCITAC, soubor, sha: sha(balik), sifrovano: !!klic, sul, citace, historie };
  const manifest = jmenoManifestu(n);
  await zapisAtomicky(path.join(n.slozka, manifest), Buffer.from(JSON.stringify(novy, null, 2), 'utf8'));
  const n2 = nastaveni();
  Object.assign(n2, { manifest, zaklad: revize, zakladCitace: citace, citac: citace[n.pisar], otisk: mistni.otisk, synchronizovano: novy.cas });
  uloz(n2);
  ulozKes(mistni.prilohy.map((p) => p.c));
  uklidDisku(n2, novy, klic).catch(() => {});
  return vysledek(n2, { stav: 'v-poradku', odeslano: true }, novy);
}

// stare revize a prilohy, na ktere uz zadna ponechana revize neodkazuje
async function uklidDisku(n, m, klic) {
  const ponechat = new Set([m.soubor, ...m.historie.map((h) => h.soubor)]);
  const den = 86400000;
  for (const s of await fsp.readdir(path.join(n.slozka, 'stavy'))) {
    const p = path.join(n.slozka, 'stavy', s);
    if (!ponechat.has(s) && Date.now() - (await fsp.stat(p)).mtimeMs > den) await fsp.rm(p, { force: true });
  }
  if (n.uklizeno === new Date().toISOString().slice(0, 10)) return;
  // prilohy se mazou jen tehdy, kdyz jde precist seznam priloh vsech ponechanych revizi
  const potrebne = new Set();
  for (const s of ponechat) {
    let buf;
    try { buf = await fsp.readFile(path.join(n.slozka, 'stavy', s)); } catch (e) {
      if (e.code === 'ENOENT' && s !== m.soubor) continue;   // revize z historie uz na Disku neni
      return;   // platnou revizi nebo soubor, ktery jen ted nejde precist, nelze vynechat: jeji prilohy by se smazaly
    }
    if (buf.subarray(0, 4).equals(ZNACKA)) { if (!klic) return; try { buf = rozsifruj(buf, klic); } catch (e) { return; } }
    let index;
    try { index = JSON.parse(rozbal(buf).get('prilohy.json').toString('utf8')); } catch (e) { return; }
    for (const p of index) potrebne.add(p.b);
  }
  let skupiny = [];
  try { skupiny = await fsp.readdir(path.join(n.slozka, 'prilohy')); } catch (e) { /* zadne prilohy */ }
  for (const sk of skupiny) {
    const dir = path.join(n.slozka, 'prilohy', sk);
    let soubory = [];
    try { soubory = await fsp.readdir(dir); } catch (e) { continue; }
    for (const s of soubory) {
      const p = path.join(dir, s);
      if (!potrebne.has(s) && Date.now() - (await fsp.stat(p)).mtimeMs > 7 * den) await fsp.rm(p, { force: true });
    }
  }
  const n2 = nastaveni(); n2.uklizeno = new Date().toISOString().slice(0, 10); uloz(n2);
}

function casMistniZmeny() {
  const t = uloziste.zmeneno(DATA);
  return t ? new Date(t).toISOString() : '';
}

// ---------- nacteni stavu z Disku ----------
async function nacti(n, m, mistni) {
  const neuplne = (podrobnosti) => vysledek(n, { stav: 'neuplne', podrobnosti }, m);
  let balik;
  try { balik = await fsp.readFile(path.join(n.slozka, 'stavy', m.soubor)); } catch (e) { return neuplne('Soubor se stavem ještě není na tomto počítači.'); }
  if (sha(balik) !== m.sha) return neuplne('Soubor se stavem ještě není stažený celý.');
  let klic = null;
  if (m.sifrovano) {
    if (!hesloZaloh()) return vysledek(n, { stav: 'chybi-heslo' }, m);
    klic = await klicPro(m.sul);
    try { balik = rozsifruj(balik, klic); } catch (e) { return vysledek(n, { stav: 'chybi-heslo', spatne: true }, m); }
  }
  let polozky, index;
  try {
    polozky = rozbal(balik);
    index = JSON.parse(polozky.get('prilohy.json').toString('utf8'));
    if (!platnaData(polozky.get('obec.json')) || !Array.isArray(index) || !index.every((p) => bezpecnaPriloha(p.c) && JMENO_BLOBU.test(p.b) && /^[0-9a-f]{64}$/.test(p.h))) throw new Error('neplatný obsah');
  } catch (e) { return vysledek(n, { stav: 'chyba', podrobnosti: 'Stav na Disku nejde zpracovat: ' + e.message }, m); }

  // chybejici prilohy se nejdriv stahnou stranou; mistni data se zmeni az ve chvili, kdy je vsechno pohromade
  const tmp = path.join(DATA, 'sdileni-tmp');
  await fsp.rm(tmp, { recursive: true, force: true });
  await fsp.mkdir(tmp, { recursive: true });
  try {
    const mam = new Map(mistni.prilohy.map((p) => [p.c, p.h]));
    const nove = [];
    let chybi = 0;
    for (const [i, p] of index.entries()) {
      if (prerusit) return vysledek(n, { stav: 'preruseno' }, m);
      if (mam.get(p.c) === p.h) continue;
      let buf = await fsp.readFile(cestaBlobu(n.slozka, p.b)).catch(() => null);
      if (buf && !p.b.endsWith('.p')) { try { buf = klic ? rozsifruj(buf, klic) : null; } catch (e) { buf = null; } }
      if (!buf || sha(buf) !== p.h) { chybi += 1; continue; }
      const docasny = path.join(tmp, String(i));
      await fsp.writeFile(docasny, buf);
      nove.push([docasny, p.c]);
    }
    if (chybi) return neuplne(`Na tento počítač ještě nedorazilo ${chybi} z ${index.length} příloh.`);
    // data se mezitim nesmela zmenit (rozhrani ma pri nacitani ukladani zastavene)
    const ted = await mistniStav();
    if (ted.otisk !== mistni.otisk) return vysledek(n, { stav: 'ceka', podrobnosti: 'Data se právě mění.' }, m);

    // nastaveni se behem stahovani zmenilo (jina slozka, vypnuto): mistni data se nemeni
    const nTed = nastaveni();
    if (nTed.slozka !== n.slozka || !nTed.zapnuto) return vysledek(nTed, { stav: nTed.zapnuto ? 'ceka' : 'vypnuto' });

    const odlozeno = path.join(DATA, 'zalohy', 'pred-nactenim-' + razitko());
    await fsp.mkdir(odlozeno, { recursive: true });
    for (const [s, obsah] of mistni.soubory) await fsp.writeFile(path.join(odlozeno, s), obsah);
    const cilove = new Map(index.map((p) => [p.c, p.h]));
    // Vymena je vratna: kdyz neco selze (priloha otevrena v jinem programu, plny disk), vse se vrati do puvodniho stavu.
    // Drive zustala data napul vymenena a dalsi kontrola je ohlasila jako dvoji stav.
    const presunute = [], vlozene = [];
    try {
      for (const p of mistni.prilohy) {
        if (cilove.get(p.c) === p.h) continue;
        const odkud = path.join(DATA, p.c), kam = path.join(odlozeno, p.c);
        await fsp.mkdir(path.dirname(kam), { recursive: true });
        await fsp.rename(odkud, kam);
        presunute.push([odkud, kam]);
      }
      for (const [docasny, c] of nove) {
        const kam = path.join(DATA, c);
        await fsp.mkdir(path.dirname(kam), { recursive: true });
        await fsp.rename(docasny, kam);
        vlozene.push(kam);
      }
      for (const s of SOUBORY) {
        const cil = path.join(DATA, s);
        if (polozky.has(s)) { await fsp.writeFile(cil + '.tmp', polozky.get(s)); await fsp.rename(cil + '.tmp', cil); } else await fsp.rm(cil, { force: true });
      }
    } catch (e) {
      for (const kam of vlozene) await fsp.rm(kam, { force: true }).catch(() => {});
      for (const [odkud, kam] of presunute.reverse()) {
        await fsp.mkdir(path.dirname(odkud), { recursive: true }).catch(() => {});
        await fsp.rename(kam, odkud).catch(() => {});
      }
      const puvodni = new Set(mistni.soubory.map(([s]) => s));
      for (const s of SOUBORY) {
        if (puvodni.has(s)) await fsp.copyFile(path.join(odlozeno, s), path.join(DATA, s)).catch(() => {});
        else await fsp.rm(path.join(DATA, s), { force: true }).catch(() => {});
        await fsp.rm(path.join(DATA, s + '.tmp'), { force: true }).catch(() => {});
      }
      await uklidPrazdnych(path.join(DATA, 'prilohy'));
      const zamceno = ['EPERM', 'EBUSY', 'EACCES'].includes(e.code);
      return vysledek(n, { stav: 'chyba', podrobnosti: `Stav z Disku se nepodařilo načíst, data v tomto počítači zůstala beze změny. ${zamceno ? 'Některou přílohu má nejspíš otevřenou jiný program; zavřete ji, načtení se zkusí znovu.' : e.message}` }, m);
    }
    await uklidPrazdnych(path.join(DATA, 'prilohy'));
    const po = await mistniStav();
    const n2 = nastaveni();
    Object.assign(n2, { manifest: jmenoManifestu(n), zaklad: m.revize, zakladCitace: platneCitace(m.citace) ? m.citace : null, otisk: po.otisk, synchronizovano: new Date().toISOString() });
    if (m.sifrovano) n2.sifrovat = true;   // sifrovana spolecna slozka zustava sifrovana i po zapisu z tohoto pocitace
    uloz(n2);
    ulozKes(po.prilohy.map((p) => p.c));
    nacteno = { cas: m.cas, pocitac: m.pocitac, verze: m.verze, kdy: new Date().toISOString(), odlozeno: path.basename(odlozeno) };
    return vysledek(n2, { stav: 'v-poradku', prave: true }, m);
  } finally {
    await fsp.rm(tmp, { recursive: true, force: true }).catch(() => {});
  }
}
async function uklidPrazdnych(dir) {
  let polozky;
  try { polozky = await fsp.readdir(dir, { withFileTypes: true }); } catch (e) { return; }
  for (const e of polozky) {
    if (!e.isDirectory()) continue;
    const p = path.join(dir, e.name);
    await uklidPrazdnych(p);
    try { if (!(await fsp.readdir(p)).length) await fsp.rmdir(p); } catch (x) { /* slozka se mezitim zaplnila */ }
  }
}

// ---------- jeden krok synchronizace ----------
// volby.nacist: smi nahradit mistni data stavem z Disku (jen kdyz rozhrani nema rozepsane zmeny: pri startu a na jeho zadost)
// volby.vynutit: 'disk' nebo 'pocitac' = rozhodnuti uzivatele pri dvojim stavu
async function krok(volby = {}) {
  const n = nastaveni();
  if (VYVOJ) return vysledek(n, { stav: 'vypnuto' });
  if (!n.zapnuto || !n.slozka) return vysledek(n, { stav: 'vypnuto' });
  // slozka dat byla zkopirovana jinam (zkusebni kopie, obnova): kopie nesmi sama zapisovat do spolecne slozky
  if (n.otiskDat !== OTISK_DAT) return vysledek(n, { stav: 'jina-slozka' });
  if (!fs.existsSync(n.slozka)) return vysledek(n, { stav: 'nedostupna' });
  let m;
  try { m = ctiManifest(n); } catch (e) { return vysledek(n, { stav: 'neuplne', podrobnosti: 'Soubor se stavem na Disku nejde přečíst, nejspíš se ještě stahuje.' }); }
  if (m && m.format > FORMAT) return vysledek(n, { stav: 'novy-format' }, m);
  ohlasSe(n);
  const mistni = await mistniStav();
  // necitelna mistni data se na Disk nikdy neodesilaji; nacist stav z Disku pres ne jde jen na vyslovny pokyn
  const obec = mistni.soubory.find(([s]) => s === 'obec.json');
  if ((!obec || !platnaData(obec[1])) && volby.vynutit !== 'disk') return vysledek(n, { stav: 'chyba', podrobnosti: 'Data v tomto počítači nejdou přečíst, na Disk se neodesílají.' }, m);
  const zmeneno = mistni.otisk !== n.otisk;
  if (!m) {
    // Prvni setkani se slozkou, ve ktere uz soubory stavu jsou, jen chybi soubor, ktery rika, ktery plati: Disk ho
    // nejspis jeste nestahl. Odeslat sem ted vlastni stav by zalozilo druhou vetev vedle te, ktera se teprve stahuje.
    if (!n.zaklad && await jsouStavy(n.slozka)) return vysledek(n, { stav: 'neuplne', podrobnosti: 'Ve společné složce jsou soubory se stavem, ale chybí soubor ' + MANIFEST + '; nejspíš se ještě stahuje.' });
    return odesli(n, mistni, null);
  }
  // zmena jen v nastaveni sifrovani (zapnuto nebo vypnuto na tomto pocitaci) se take odesle, aby stav na Disku odpovidal
  if (m.revize === n.zaklad) return zmeneno || !!n.sifrovat !== !!m.sifrovano ? odesli(n, mistni, m) : vysledek(n, { stav: 'v-poradku' }, m);
  // na Disku je jiny stav nez ten, ze ktereho tento pocitac vychazi
  if (volby.vynutit === 'pocitac') return odesli(n, mistni, m);
  // stav na Disku nevychazi z posledniho stavu tohoto pocitace: vznikl jinde ze starsiho zakladu a nacist ho potichu
  // by zahodilo to, co se tady naposledy odeslalo
  const rozesly = n.zaklad ? navazuje(n, m) === false : false;
  if (volby.vynutit === 'disk' || (!zmeneno && !rozesly) || (!n.zaklad && jsouVychozi(mistni))) {
    if (!volby.nacist && volby.vynutit !== 'disk') return vysledek(n, { stav: 'novejsi' }, m);
    return nacti(n, m, mistni);
  }
  return vysledek(n, { stav: 'konflikt', mistniZmena: casMistniZmeny(), rozesly: rozesly && !zmeneno }, m);
}
// kroky jdou po sobe; chyba (plny disk, odpojena slozka uprostred prace) se ukaze v rozhrani a aplikaci neshodi
function zarad(volby) {
  const beh = fronta.then(() => krok(volby)).catch((e) => vysledek(nastaveni(), { stav: 'chyba', podrobnosti: e.message }));
  fronta = beh;
  return beh;
}

// zmena dat nebo priloh: za chvili odeslat (vic zmen po sobe se odesle najednou)
function naplanuj() {
  if (VYVOJ) return;
  clearTimeout(casovac);
  casovac = setTimeout(() => { casovac = null; zarad(); }, +process.env.AGENDA_SDILENI_PRODLEVA || 4000);
  if (casovac.unref) casovac.unref();
}
// pred zavrenim aplikace: odeslat hned a odhlasit se
async function dokoncit() {
  clearTimeout(casovac); casovac = null;
  const v = await zarad();
  const n = nastaveni();
  if (n.zapnuto && n.slozka && v.stav !== 'vypnuto' && v.stav !== 'jina-slozka') odhlasSe(n);
  return v;
}

function nastav({ slozka, instalace, zapnuto, sifrovat }) {
  if (VYVOJ) throw new Error('Vývojová verze se zkušebními daty se s Diskem nesdílí.');
  const n = nastaveni();
  const cil = String(slozka ?? n.slozka).trim(), inst = String(instalace ?? n.instalace).trim();
  const zap = zapnuto === undefined ? n.zapnuto : !!zapnuto;
  for (const [co, c] of [['společné složce', cil], ['složce s instalacemi', inst]]) if (c && !path.isAbsolute(c)) throw new Error(`Zadejte celou cestu ke ${co}, například G:\\Můj disk\\Obecní agenda data.`);
  if (zap && !cil) throw new Error('Zadejte nebo vyberte společnou složku.');
  if (cil) {
    const a = path.resolve(cil).toLowerCase(), koren = path.resolve(DATA, '..').toLowerCase();
    if (a === koren || a.startsWith(koren + path.sep)) throw new Error('Společná složka nesmí být ve složce aplikace. Zvolte složku na Disku.');
    if (zap) fs.mkdirSync(cil, { recursive: true });
  }
  if (sifrovat !== undefined) n.sifrovat = !!sifrovat;
  if (zap && n.sifrovat && !hesloZaloh()) throw new Error('Pro šifrování zadejte heslo.');
  // jina slozka = jiny spolecny stav: z ceho tento pocitac vychazel u te predchozi, uz neplati
  if (cil !== n.slozka || (zap && n.otiskDat !== OTISK_DAT)) { n.manifest = ''; n.zaklad = ''; n.zakladCitace = null; n.otisk = ''; n.synchronizovano = ''; }
  // data zkopirovana z jineho mista se do pocitadel revizi nesmi hlasit pod oznacenim puvodni slozky
  if (zap && n.otiskDat !== OTISK_DAT) { n.pisar = ''; n.citac = 0; }
  if (n.zapnuto && !zap && n.slozka) odhlasSe(n);
  Object.assign(n, { slozka: cil, instalace: inst, zapnuto: zap });
  if (zap) n.otiskDat = OTISK_DAT;
  uloz(n);
  return zarad();
}

const stav = () => posledni;
function start() {
  if (VYVOJ) { vysledek(nastaveni(), { stav: 'vypnuto' }); return; }
  // pravidelna kontrola: odeslani zmen, ktere se nepodarilo odeslat hned, a zjisteni novejsiho stavu na Disku
  const t = setInterval(() => { if (nastaveni().zapnuto) zarad(); }, +process.env.AGENDA_SDILENI_KONTROLA || 60000);
  if (t.unref) t.unref();
  vysledek(nastaveni(), { stav: nastaveni().zapnuto ? 'ceka' : 'vypnuto' });
}

module.exports = {
  init, start, stav, nastav, naplanuj, dokoncit, aktualizace, porovnejVerze,
  zkontroluj: () => zarad(),
  // pri startu rozhrani a na jeho zadost: nacist novejsi stav z Disku, kdyz tu nejsou zmeny
  priprav: () => { prerusit = false; return zarad({ nacist: true }); },
  rozhodni: (co) => { prerusit = false; return zarad({ nacist: true, vynutit: co === 'disk' ? 'disk' : 'pocitac' }); },
  prerus: () => { prerusit = true; },
};
