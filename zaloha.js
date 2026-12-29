// Automaticke zalohy: data aplikace a prilohy se ukladaji do slozky, kterou zvoli uzivatel (druhy disk, USB, cloudova slozka).
// Bez sifrovani je zaloha obycejna slozka se soubory. Se sifrovanim je to jeden soubor .mzal zasifrovany heslem
// (AES-256-GCM, klic odvozeny z hesla funkci scrypt), takze ho poskytovatel cloudu neprecte.
// Hesla ke schrankam se nezalohuji.
const fs = require('fs');
const fsp = fs.promises;
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');
const { Readable, Writable } = require('stream');
const { pipeline } = require('stream/promises');
const uloziste = require('./uloziste');
const nazvy = require('./nazvy');

let safeStorage = null;
try { if (process.versions.electron) safeStorage = require('electron').safeStorage; } catch (e) { /* bezi mimo Electron */ }

let DATA, CFG, TAJNE, OTISK = '';
let hesloVPameti = null;
const SOUBORY = ['obec.json', 'email.json', 'email2.json', 'datovka.json', 'ai.json', 'gkalendar.json'];
// Vyvojova verze pracuje se zkusebnimi daty, ale slozku pro zalohy muze mit stejnou jako ostra aplikace
// (nastaveni se do ni kopiruje s daty). Jeji zalohy se proto jmenuji jinak: ostra aplikace je nevidi, nenabizi
// je k obnove a nepocita je do poctu ponechanych zaloh, takze ji zkusebni data nevytlaci skutecne zalohy.
// Vyvojova verze vidi oboje (obnovou ostre zalohy si lze osvezit zkusebni data) a sama od sebe nezalohuje.
const VYVOJ = !!process.env.AGENDA_VYVOJ;
// Zalohy z doby drivejsiho jmena aplikace (profil.js) patri ke stejne rade, jde z nich obnovit a pocitaji se do ponechanych.
const PREDPONY = [nazvy.SOUBOR, nazvy.SOUBOR_DRIVE].filter(Boolean).map((n) => (VYVOJ ? `${n}-vyvoj-zaloha-` : `${n}-zaloha-`));
const PREDPONA = PREDPONY[0];
const JMENO_OSTRE = new RegExp(`^(${nazvy.SOUBORY_RE})-zaloha-\\d{4}-\\d{2}-\\d{2}_\\d{6}(\\.mzal)?$`);
const JMENO_VYVOJ = new RegExp(`^(${nazvy.SOUBORY_RE})-vyvoj-zaloha-\\d{4}-\\d{2}-\\d{2}_\\d{6}(\\.mzal)?$`);
const JMENO = VYVOJ ? JMENO_VYVOJ : JMENO_OSTRE;   // vlastni zalohy teto kopie aplikace
const lzeObnovit = (n) => JMENO_OSTRE.test(n) || (VYVOJ && JMENO_VYVOJ.test(n));
const casZNazvu = (n) => (/\d{4}-\d{2}-\d{2}_\d{6}/.exec(n) || [''])[0];
const ZNACKA = Buffer.from('MZAL1');

function init(dataDir, otiskDat) {
  DATA = dataDir;
  OTISK = otiskDat || '';
  CFG = path.join(dataDir, 'zalohovani.json');
  TAJNE = path.join(dataDir, 'zaloha-heslo.bin');
  // nastaveni ze starsi verze jeste nevi, ke ktere slozce dat patri: prihlasi se k te, ve ktere prave je
  try { const n = nastaveni(); if (n.slozka && !n.otiskDat && OTISK) { n.otiskDat = OTISK; uloz(n); } } catch (e) { /* nastaveni se zapise pri pristi zmene */ }
}

function nastaveni() {
  let n = {};
  try { n = JSON.parse(fs.readFileSync(CFG, 'utf8')); } catch (e) { /* zatim nenastaveno */ }
  // Sifrovani je vychozi. Kdo ma zalohovani nastavene z drivejska, tomu zustava, jak si ho nastavil (a aplikace ho upozorni).
  return { slozka: '', ponechat: 14, posledni: '', chyba: '', sifrovat: !n.slozka, ...n };
}
const uloz = (n) => { const tmp = CFG + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(n, null, 2), 'utf8'); prejmenuj(tmp, CFG); };
// Prejmenovani, ktere Windows odmitne, dokud ma soubor (nebo neco ve slozce) otevreny jiny program (antivirus,
// synchronizace cloudu), se par okamziku opakuje.
const pockej = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
function prejmenuj(z, na) {
  for (let pokus = 0; ; pokus++) {
    try { return fs.renameSync(z, na); } catch (e) {
      if (pokus >= 5 || !['EPERM', 'EBUSY', 'EACCES'].includes(e.code)) throw e;
      pockej(60 * (pokus + 1));
    }
  }
}
// Nastaveni zaloh patri ke slozce dat, ve ktere vzniklo. Kopie slozky dat (zkusebni kopie, data prenesena jinam)
// by jinak sama zalohovala do stejne slozky a vytlacila z ni skutecne zalohy; zalohuje az po novem ulozeni nastaveni.
const jinaSlozkaDat = (n) => !!(n.slozka && n.otiskDat && OTISK && n.otiskDat !== OTISK);

const sifrovaniHesla = () => !!(safeStorage && safeStorage.isEncryptionAvailable());
function heslo() {
  if (hesloVPameti) return hesloVPameti;
  if (sifrovaniHesla() && fs.existsSync(TAJNE)) {
    try { hesloVPameti = safeStorage.decryptString(fs.readFileSync(TAJNE)); } catch (e) { /* jiny uzivatel Windows */ }
  }
  return hesloVPameti;
}

// vlastni zalohy od nejnovejsi (pro pocet a mazani starych) a vsechny, ze kterych lze obnovit
const vypisZaloh = (slozka, jen) => (slozka && fs.existsSync(slozka) ? fs.readdirSync(slozka).filter(jen).sort((a, b) => casZNazvu(b).localeCompare(casZNazvu(a))) : []);
const seznam = (slozka) => vypisZaloh(slozka, (n) => JMENO.test(n));
const seznamKObnove = (slozka) => vypisZaloh(slozka, lzeObnovit);

// vsechny soubory k zalohovani jako [relativni cesta, absolutni cesta]; hlavni data jako [cesta, null, obsah], protoze
// na disku jsou rozdelena do dvou souboru a do zalohy patri vcelku (obnovi je tak kterakoli verze aplikace)
function souboryKZaloze() {
  const out = [];
  if (fs.existsSync(path.join(DATA, 'obec.json'))) out.push(['obec.json', null, uloziste.ctiCele(DATA)]);
  for (const s of SOUBORY) if (s !== 'obec.json' && fs.existsSync(path.join(DATA, s))) out.push([s, path.join(DATA, s)]);
  const projdi = (dir, rel) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name), r = `${rel}/${e.name}`;
      if (e.isDirectory()) projdi(p, r); else out.push([r, p]);
    }
  };
  if (fs.existsSync(path.join(DATA, 'prilohy'))) projdi(path.join(DATA, 'prilohy'), 'prilohy');
  return out;
}

// cas posledni zmeny dat nebo priloh
function posledniZmena() {
  let nej = uloziste.zmeneno(DATA);
  const projdi = (p) => {
    let st; try { st = fs.statSync(p); } catch (e) { return; }
    nej = Math.max(nej, st.mtimeMs);
    if (st.isDirectory()) for (const n of fs.readdirSync(p)) projdi(path.join(p, n));
  };
  projdi(path.join(DATA, 'prilohy'));
  return nej;
}

// slozky cloudovych sluzeb nalezene v pocitaci (Google Disk pro pocitac, OneDrive), jako navrh cile zaloh a spolecne slozky
// Prochazi pismena disku (odpojena sitova jednotka nebo uspany disk odpovida pomalu), proto se vysledek par minut pamatuje.
let cloudyNalezene = null, cloudyKdy = 0;
const cloudyNavrhy = new Map();
function cloudy(podslozka = 'Zálohy Obecní agenda', drivejsi = nazvy.SOUBOR_DRIVE && `Zálohy ${nazvy.drivejsi('')}`) {
  if (!cloudyNalezene || Date.now() - cloudyKdy > 5 * 60000) {
    const out = [];
    for (const pismeno of 'DEFGHIJKLMNOPQRSTUVWXYZ') {
      for (const nazev of ['Můj disk', 'My Drive']) {
        const p = `${pismeno}:\\${nazev}`;
        try { if (fs.existsSync(p)) out.push({ sluzba: 'Google Disk', koren: p }); } catch (e) { /* disk neni pripraven */ }
      }
    }
    const od = process.env.OneDriveCommercial || process.env.OneDrive;
    if (od && fs.existsSync(od)) out.push({ sluzba: 'OneDrive', koren: od });
    cloudyNalezene = out; cloudyKdy = Date.now(); cloudyNavrhy.clear();
  }
  // slozka zalozena starsi verzi ma prednost pred zalozenim nove vedle ni
  if (!cloudyNavrhy.has(podslozka)) cloudyNavrhy.set(podslozka, cloudyNalezene.map((c) => ({ sluzba: c.sluzba, slozka: nazvy.slozkaNeboDrive(path.join(c.koren, podslozka), drivejsi && path.join(c.koren, drivejsi)) })));
  return cloudyNavrhy.get(podslozka);
}
// slozka, jejiz obsah odchazi z pocitace ke cloudove sluzbe
function jeCloud(slozka) {
  const s = String(slozka || '');
  if (!s) return false;
  const pod = (koren) => { const a = path.resolve(s).toLowerCase(), b = path.resolve(koren).toLowerCase(); return a === b || a.startsWith(b.endsWith(path.sep) ? b : b + path.sep); };
  cloudy();
  return cloudyNalezene.some((c) => pod(c.koren)) || /(^|[\\/])(Můj disk|My Drive|Google Drive|Disk Google|GoogleDrive[^\\/]*|OneDrive[^\\/]*|Dropbox[^\\/]*|iCloud ?Drive)([\\/]|$)/i.test(s);
}
// heslo k zaloham slouzi i k sifrovani spolecne slozky; da se zadat samostatne (druhy pocitac, ktery sam nezalohuje)
function ulozHeslo(noveHeslo) {
  if (String(noveHeslo || '').length < 10) throw new Error('Heslo musí mít aspoň 10 znaků.');
  hesloVPameti = String(noveHeslo);
  if (sifrovaniHesla()) fs.writeFileSync(TAJNE, safeStorage.encryptString(hesloVPameti));
}

function stav() {
  const n = nastaveni();
  const dostupna = !!n.slozka && fs.existsSync(n.slozka);
  const zalohy = dostupna ? seznamKObnove(n.slozka) : [];
  return { ...n, dostupna, jinaSlozkaDat: jinaSlozkaDat(n), cloud: jeCloud(n.slozka), zalohy: zalohy.slice(0, 30), pocet: zalohy.length, vyvoj: VYVOJ, maHeslo: !!heslo(), hesloUlozeno: sifrovaniHesla(),
    zmenenoOdZalohy: !n.posledni || posledniZmena() > new Date(n.posledni).getTime(), cloudy: cloudy() };
}

function nastav({ slozka, ponechat, sifrovat, heslo: noveHeslo }) {
  const n = nastaveni();
  const cil = String(slozka || '').trim();
  if (cil) {
    if (!path.isAbsolute(cil)) throw new Error('Zadejte celou cestu ke složce, například E:\\Zalohy.');
    // zaloha ve slozce aplikace by pri ztrate disku zmizela spolu s daty
    const a = path.resolve(cil).toLowerCase(), koren = path.resolve(DATA, '..').toLowerCase();
    if (a === koren || a.startsWith(koren + path.sep)) throw new Error('Záloha nesmí být ve složce aplikace. Zvolte jiný disk nebo jinou složku.');
    fs.mkdirSync(cil, { recursive: true });
  }
  if (noveHeslo) {
    if (String(noveHeslo).length < 10) throw new Error('Heslo k zálohám musí mít aspoň 10 znaků.');
    hesloVPameti = String(noveHeslo);
    if (sifrovaniHesla()) fs.writeFileSync(TAJNE, safeStorage.encryptString(hesloVPameti));
  }
  if (sifrovat !== undefined) n.sifrovat = !!sifrovat;
  if (n.sifrovat && !heslo()) throw new Error('Pro šifrování záloh zadejte heslo.');
  n.slozka = cil;
  n.otiskDat = OTISK;
  n.ponechat = Math.min(200, Math.max(1, parseInt(ponechat, 10) || n.ponechat || 14));
  n.chyba = '';
  uloz(n);
  return stav();
}

const razitko = (d = new Date()) => { const p = (x) => String(x).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`; };

// ---------- sifrovany archiv ----------
// Soubor .mzal: znacka (5), sul (16), iv (12), overovaci znacka GCM (16) a zasifrovany gzip. V nem pro kazdy soubor
// [delka cesty u16][cesta utf8][delka obsahu u32][obsah]. Cte i pise se po castech: zaloha s velkymi prilohami tak
// nezabere pamet a aplikace mezitim bezi dal.
const HLAVICKA = 49, POSUN_TAGU = 33;
const klic = (h, sul) => new Promise((ok, chyba) => crypto.scrypt(h, sul, 32, { N: 32768, r: 8, p: 1, maxmem: 128 * 1024 * 1024 }, (e, k) => (e ? chyba(e) : ok(k))));

async function* castiArchivu(soubory, pocty) {
  for (const [rel, abs, obsah] of soubory) {
    let fh = null;
    try {
      // priloha smazana behem zalohovani se vynecha
      if (!obsah) { try { fh = await fsp.open(abs, 'r'); } catch (e) { if (e.code === 'ENOENT') continue; throw e; } }
      const delka = obsah ? obsah.length : (await fh.stat()).size;
      if (delka > 0xffffffff) throw new Error(`Soubor ${rel} je pro zálohu příliš velký.`);
      const cesta = Buffer.from(rel, 'utf8'), h = Buffer.alloc(2 + cesta.length + 4);
      h.writeUInt16BE(cesta.length, 0); cesta.copy(h, 2); h.writeUInt32BE(delka, 2 + cesta.length);
      yield h;
      let precteno = 0;
      if (obsah) { yield obsah; precteno = obsah.length; }
      else for (;;) {
        const { bytesRead, buffer } = await fh.read(Buffer.allocUnsafe(1 << 20), 0, 1 << 20, null);
        if (!bytesRead) break;
        precteno += bytesRead; yield buffer.subarray(0, bytesRead);
      }
      if (precteno !== delka) throw new Error(`Soubor ${rel} se během zálohování změnil. Zkuste to znovu.`);
      pocty.souboru += 1; pocty.bajtu += delka;
    } finally { if (fh) await fh.close(); }
  }
}
async function zapisKus(fh, kus, kde) {
  let i = 0;
  while (i < kus.length) i += (await fh.write(kus, i, kus.length - i, kde === undefined ? null : kde + i)).bytesWritten;
  return i;
}
async function zapisArchiv(soubory, cil, h) {
  const sul = crypto.randomBytes(16), iv = crypto.randomBytes(12), pocty = { souboru: 0, bajtu: 0 };
  const sifra = crypto.createCipheriv('aes-256-gcm', await klic(h, sul), iv);
  const fh = await fsp.open(cil, 'w');
  try {
    await fh.write(Buffer.concat([ZNACKA, sul, iv, Buffer.alloc(16)]), 0, HLAVICKA, 0);
    await pipeline(Readable.from(castiArchivu(soubory, pocty)), zlib.createGzip(), sifra, async (zdroj) => {
      let kde = HLAVICKA;
      for await (const c of zdroj) kde += await zapisKus(fh, c, kde);
    });
    await fh.write(sifra.getAuthTag(), 0, 16, POSUN_TAGU);   // znama je az po zasifrovani celeho obsahu
    await fh.sync();
  } finally { await fh.close(); }
  return pocty;
}

// Rozebira archiv, jak prichazi. Bez cilove slozky soubory jen pocita (kontrola hotove zalohy).
class Rozbalovani extends Writable {
  constructor(cil) { super(); Object.assign(this, { cil, zbytek: Buffer.alloc(0), souboru: 0, fh: null, chybi: 0 }); }
  _write(cast, _, hotovo) { this.zpracuj(cast).then(() => hotovo(), hotovo); }
  _final(hotovo) { hotovo(this.zbytek.length || this.chybi ? new Error('Záloha je neúplná.') : null); }
  _destroy(e, hotovo) { const f = this.fh; this.fh = null; (f ? f.close() : Promise.resolve()).then(() => hotovo(e), () => hotovo(e)); }
  async zpracuj(cast) {
    let b = this.zbytek.length ? Buffer.concat([this.zbytek, cast]) : cast;
    for (;;) {
      if (this.chybi) {
        if (!b.length) break;
        const kus = b.subarray(0, this.chybi);
        if (this.fh) await zapisKus(this.fh, kus);
        this.chybi -= kus.length; b = b.subarray(kus.length);
        if (!this.chybi) await this.konecSouboru();
        continue;
      }
      if (b.length < 2) break;
      const dc = b.readUInt16BE(0);
      if (b.length < 6 + dc) break;
      const rel = b.subarray(2, 2 + dc).toString('utf8');
      this.chybi = b.readUInt32BE(2 + dc); b = b.subarray(6 + dc);
      const koren = path.resolve(this.cil || os.tmpdir()), kam = path.resolve(koren, rel);
      if (!kam.startsWith(koren + path.sep)) throw new Error('Záloha obsahuje neplatnou cestu.');
      if (this.cil) { await fsp.mkdir(path.dirname(kam), { recursive: true }); this.fh = await fsp.open(kam, 'w'); }
      if (!this.chybi) await this.konecSouboru();
    }
    this.zbytek = b.length ? Buffer.from(b) : Buffer.alloc(0);
  }
  async konecSouboru() { const f = this.fh; this.fh = null; this.souboru += 1; if (f) await f.close(); }
}
// Vraci pocet souboru. Pravost obsahu je overena az po precteni konce, proto se rozbaluje jen do docasne slozky.
async function ctiArchiv(soubor, h, cil) {
  const hlava = Buffer.alloc(HLAVICKA), fh = await fsp.open(soubor, 'r');
  try { await fh.read(hlava, 0, HLAVICKA, 0); } finally { await fh.close(); }
  if (!hlava.subarray(0, 5).equals(ZNACKA)) throw new Error('Soubor není šifrovaná záloha aplikace.');
  const d = crypto.createDecipheriv('aes-256-gcm', await klic(h, hlava.subarray(5, 21)), hlava.subarray(21, 33));
  d.setAuthTag(hlava.subarray(POSUN_TAGU, HLAVICKA));
  const rozbalovani = new Rozbalovani(cil);
  try {
    await pipeline(fs.createReadStream(soubor, { start: HLAVICKA, highWaterMark: 1 << 20 }), d, zlib.createGunzip(), rozbalovani);
  } catch (e) {
    // plny disk nebo odpojene medium neni chyba hesla
    if (e.code && /^E[A-Z]+$/.test(e.code) || /neplatnou cestu/.test(e.message)) throw e;
    throw new Error('Heslo k záloze nesouhlasí, nebo je soubor poškozený.');
  }
  return rozbalovani.souboru;
}

// Zaloha i obnova bezi na pozadi aplikace; dve najednou by si prekazely.
let probiha = null;
function jedna(co, prace) {
  if (probiha) return Promise.reject(new Error(probiha === 'obnova' ? 'Právě probíhá obnova ze zálohy.' : 'Záloha už právě probíhá.'));
  probiha = co;
  return Promise.resolve().then(prace).finally(() => { probiha = null; });
}

// vytvori zalohu; stare zalohy nad limit smaze
const proved = () => jedna('zaloha', provedZalohu);
async function provedZalohu() {
  const n = nastaveni();
  if (!n.slozka) throw new Error('Není zvolená složka pro zálohy.');
  if (jinaSlozkaDat(n)) throw new Error('Zálohování je pozastavené: tato data byla zkopírována z jiného místa. Uložte nastavení záloh znovu.');
  const zacatek = new Date().toISOString();   // co se zmeni behem zalohovani, patri az do pristi zalohy
  try {
    if (!fs.existsSync(n.slozka)) throw new Error(`Složka ${n.slozka} není dostupná. Je připojený disk nebo spuštěná synchronizace?`);
    // zbytky po zaloze, ktera se driv nedokoncila (vlastni, starsi nez hodina), aby se ve slozce nehromadily
    try {
      for (const s of fs.readdirSync(n.slozka)) {
        if (!PREDPONY.some((p) => s.startsWith(p)) || !s.endsWith('.nedokonceno')) continue;
        const stara = path.join(n.slozka, s);
        if (Date.now() - fs.statSync(stara).mtimeMs > 3600000) fs.rmSync(stara, { recursive: true, force: true });
      }
    } catch (e) { /* uklid se zkusi priste */ }
    const soubory = souboryKZaloze();
    const hlavni = soubory.find(([r]) => r === 'obec.json');
    if (!hlavni) throw new Error('Nenašel jsem data aplikace k zálohování.');
    JSON.parse(hlavni[2].toString('utf8'));   // poskozena data se nezalohuji
    const zaklad = path.join(n.slozka, PREDPONA + razitko());
    let nazev, pocty = { souboru: 0, bajtu: 0 };
    if (n.sifrovat) {
      const h = heslo();
      if (!h) throw new Error('Chybí heslo k zálohám. Zadejte ho v nastavení záloh.');
      const cil = zaklad + '.mzal', docasny = cil + '.nedokonceno';
      pocty = await zapisArchiv(soubory, docasny, h);
      // kontrola: zalohu musi jit stejnym heslem rozsifrovat a precist az do konce
      if (await ctiArchiv(docasny, h, null) !== pocty.souboru) throw new Error('Kontrola zálohy selhala.');
      prejmenuj(docasny, cil);
      nazev = path.basename(cil);
      fs.writeFileSync(path.join(n.slozka, 'Jak-obnovit.txt'), 'Zálohy aplikace Obecní agenda (soubory .mzal) jsou zašifrované heslem.\r\nObnova: v aplikaci Nastavení > Sdílení a zálohy > obnovit. Na jiném počítači nastavte stejnou složku a zadejte heslo k zálohám.\r\nBez hesla zálohy obnovit nelze.\r\n', 'utf8');
    } else {
      const docasna = zaklad + '.nedokonceno';
      await fsp.rm(docasna, { recursive: true, force: true });
      for (const [rel, abs, obsah] of soubory) {
        const kam = path.join(docasna, rel);
        await fsp.mkdir(path.dirname(kam), { recursive: true });
        try { if (obsah) await fsp.writeFile(kam, obsah); else await fsp.copyFile(abs, kam); } catch (e) {
          if (e.code === 'ENOENT' && abs && !fs.existsSync(abs)) continue;   // priloha smazana behem zalohovani
          throw e;
        }
        pocty.souboru += 1; pocty.bajtu += (await fsp.stat(kam)).size;
      }
      fs.writeFileSync(path.join(docasna, 'O-zaloze.txt'), `Záloha aplikace Obecní agenda\r\nVytvořeno: ${new Date().toLocaleString('cs-CZ')}\r\nSouborů: ${pocty.souboru}\r\n\r\nObsahuje data aplikace (obec.json), nastavení připojení bez hesel a přílohy dokumentů.\r\nObnova: v aplikaci Nastavení > Sdílení a zálohy > obnovit, nebo ručně zkopírováním obsahu do složky data.\r\n`, 'utf8');
      prejmenuj(docasna, zaklad);
      nazev = path.basename(zaklad);
    }
    // zaloha je hotova; kdyz nejde smazat stara (otevreny soubor), neni to chyba zalohy a zkusi se to priste
    const ted = nastaveni();   // nastaveni se mohlo behem zalohovani zmenit
    if (ted.slozka === n.slozka) { ted.posledni = zacatek; ted.chyba = ''; uloz(ted); }
    for (const stara of seznam(n.slozka).slice(n.ponechat)) { try { fs.rmSync(path.join(n.slozka, stara), { recursive: true, force: true }); } catch (e) { /* priste */ } }
    return { nazev, souboru: pocty.souboru, bajtu: pocty.bajtu, sifrovano: !!n.sifrovat };
  } catch (e) {
    const ted = nastaveni();
    if (ted.slozka === n.slozka) { ted.chyba = e.message; uloz(ted); }
    throw e;
  }
}

// automaticky: jen kdyz je slozka dostupna, data se od posledni zalohy zmenila a posledni zaloha je starsi nez 20 hodin
async function automaticky() {
  if (VYVOJ || probiha) return;   // zkusebni data se sama nezalohuji
  try {
    const n = nastaveni();
    if (!n.slozka || jinaSlozkaDat(n) || !fs.existsSync(n.slozka)) return;
    const stari = n.posledni ? Date.now() - new Date(n.posledni).getTime() : Infinity;
    if (stari > 20 * 3600000 && (!n.posledni || posledniZmena() > new Date(n.posledni).getTime())) await proved();
  } catch (e) { /* chyba je ulozena ve stavu a ukaze se v aplikaci */ }
}

// obnova: soucasny stav se nejdriv odlozi do data/zalohy/pred-obnovou-..., pak se data nahradi obsahem zalohy
const obnov = (nazev, zadaneHeslo) => jedna('obnova', () => provedObnovu(nazev, zadaneHeslo));
async function provedObnovu(nazev, zadaneHeslo) {
  const n = nastaveni();
  if (!lzeObnovit(String(nazev || ''))) throw new Error('Neplatný název zálohy.');
  let zdroj = path.join(n.slozka, nazev), docasny = null;
  if (!fs.existsSync(zdroj)) throw new Error('Záloha nebyla nalezena.');
  try {
    if (nazev.endsWith('.mzal')) {
      const h = zadaneHeslo || heslo();
      if (!h) throw new Error('Záloha je šifrovaná. Zadejte heslo k zálohám.');
      docasny = fs.mkdtempSync(path.join(os.tmpdir(), 'obecni-agenda-obnova-'));
      await ctiArchiv(zdroj, h, docasny);
      zdroj = docasny;
    }
    if (!fs.existsSync(path.join(zdroj, 'obec.json'))) throw new Error('Záloha je neúplná.');
    JSON.parse(fs.readFileSync(path.join(zdroj, 'obec.json'), 'utf8'));
    const odlozeno = path.join(DATA, 'zalohy', 'pred-obnovou-' + razitko());
    fs.mkdirSync(odlozeno, { recursive: true });
    // hlavni data se odkladaji (a pri nezdaru vraci) vcelku; soubor se zpravami, ktery k nim nepatri, se nepouzije
    for (const s of SOUBORY) if (fs.existsSync(path.join(DATA, s))) fs.writeFileSync(path.join(odlozeno, s), s === 'obec.json' ? uloziste.ctiCele(DATA) : fs.readFileSync(path.join(DATA, s)));
    if (fs.existsSync(path.join(DATA, 'prilohy'))) await fsp.cp(path.join(DATA, 'prilohy'), path.join(odlozeno, 'prilohy'), { recursive: true });
    // Obnova je vratna: prilohy ze zalohy se pripravi vedle a se stavajicimi se prohodi prejmenovanim, soubory s daty
    // se zapisuji az nakonec. Kdyz neco selze (priloha otevrena v jinem programu, odpojene medium), vse se vrati.
    const prilohy = path.join(DATA, 'prilohy'), nove = path.join(DATA, 'prilohy.obnova'), stare = path.join(DATA, 'prilohy.pred-obnovou');
    fs.rmSync(nove, { recursive: true, force: true });
    fs.rmSync(stare, { recursive: true, force: true });
    let prohozeno = false;
    try {
      if (fs.existsSync(path.join(zdroj, 'prilohy'))) await fsp.cp(path.join(zdroj, 'prilohy'), nove, { recursive: true });
      else fs.mkdirSync(nove, { recursive: true });
      if (fs.existsSync(prilohy)) prejmenuj(prilohy, stare);
      prohozeno = true;
      prejmenuj(nove, prilohy);
      for (const s of SOUBORY) {
        if (!fs.existsSync(path.join(zdroj, s))) continue;
        fs.copyFileSync(path.join(zdroj, s), path.join(DATA, s + '.tmp'));
        prejmenuj(path.join(DATA, s + '.tmp'), path.join(DATA, s));
      }
    } catch (e) {
      try {
        if (prohozeno) { fs.rmSync(prilohy, { recursive: true, force: true }); if (fs.existsSync(stare)) fs.renameSync(stare, prilohy); }
        for (const s of SOUBORY) if (fs.existsSync(path.join(odlozeno, s))) fs.copyFileSync(path.join(odlozeno, s), path.join(DATA, s));
        fs.rmSync(nove, { recursive: true, force: true });
      } catch (x) { throw new Error(`Obnova se nepovedla (${e.message}) a nepodařilo se ani vrátit původní stav (${x.message}). Původní data jsou ve složce data\\zalohy\\${path.basename(odlozeno)}.`); }
      throw new Error(`Obnova se nepovedla, data zůstala v původním stavu. ${['EPERM', 'EBUSY', 'EACCES'].includes(e.code) ? 'Některou přílohu má nejspíš otevřenou jiný program; zavřete ji a zkuste to znovu.' : e.message}`);
    }
    try { fs.rmSync(stare, { recursive: true, force: true }); } catch (e) { /* zbytek se smaze pri pristi obnove */ }
    return { obnoveno: nazev, odlozeno: path.basename(odlozeno) };
  } finally {
    if (docasny) fs.rmSync(docasny, { recursive: true, force: true });
  }
}

module.exports = { init, stav, nastav, proved, automaticky, obnov, jeCloud, heslo, ulozHeslo, cloudy };
