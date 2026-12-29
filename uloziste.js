// Hlavni data aplikace na disku. Rozhrani, zalohy, sdileni i denni kopie pracuji s jednim celkem (cely stav aplikace),
// na disku jsou ale dva soubory: obec.json (evidence obce) a zpravy.json (nactene e-maily a datove zpravy).
// Zpravy tvori vetsinu objemu a meni se zridka, takze se pri kazde drobne zmene evidence neprepisuji.
//
// Pravidla, na kterych to stoji:
// - Rozdeleni poznamenava sam obec.json znackou `zpravyZvlast`. Soubor bez znacky je cely stav (data ze starsi verze,
//   obnovena zaloha, stav nacteny z Disku) a zpravy.json se k nemu nepouzije. Nahrazeni dat celym souborem je tak
//   porad jedno prejmenovani a stary zpravy.json se s novymi daty nemuze smichat.
// - Nejdriv se zapisuje zpravy.json, potom obec.json.
// - Sem ani ven znacka nejde: ctiCele() vraci stejny text, jaky prisel do zapisCele().
// - Starsi verze aplikace si znacku v datech ponecha a do obec.json prida zpravy, ktere sama nacetla; pri cteni se spoji.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const HLAVNI = 'obec.json';
const ZPRAVY = 'zpravy.json';
const ZNACKA = 'zpravyZvlast';
const KANALY = ['email', 'email2', 'datovka'];
const DENNI_KOPIE = /^obec-\d{4}-\d{2}-\d{2}\.json$/;

const pockej = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
// Prejmenovani pres soubor, ktery ma prave otevreny jiny program (antivirus, zalohovani), Windows odmitne; par okamziku se opakuje.
function prejmenuj(z, na) {
  for (let pokus = 0; ; pokus++) {
    try { return fs.renameSync(z, na); } catch (e) {
      if (pokus >= 5 || !['EPERM', 'EBUSY', 'EACCES'].includes(e.code)) throw e;
      pockej(40 * (pokus + 1));
    }
  }
}
// Zapis pres docasny soubor: obsah se nejdriv vynuti na disk (pri vypadku proudu by jinak mohl zustat prazdny soubor
// pod platnym nazvem) a teprve pak se prejmenuje.
function zapisBezpecne(cil, obsah) {
  const tmp = cil + '.tmp';
  const fd = fs.openSync(tmp, 'w');
  try { fs.writeFileSync(fd, obsah); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  prejmenuj(tmp, cil);
}

const jeStav = (d) => !!(d && typeof d === 'object' && d.obec && Array.isArray(d.zasedani));
const jeKanal = (d, k) => !!(d[k] && typeof d[k] === 'object' && Array.isArray(d[k].zpravy));
const naText = (d) => JSON.stringify(d, null, 2);

function ctiZpravy(dir) {
  try {
    const z = JSON.parse(fs.readFileSync(path.join(dir, ZPRAVY), 'utf8'));
    return z && typeof z === 'object' && KANALY.every((k) => z[k] === undefined || Array.isArray(z[k])) ? z : null;
  } catch (e) { return null; }
}
// zpravy.json chybi nebo nejde precist: zpravy se vezmou z nejnovejsi citelne denni kopie (ta obsahuje cely stav)
function zpravyZKopie(dir) {
  const kopie = path.join(dir, 'zalohy');
  let jmena = [];
  try { jmena = fs.readdirSync(kopie).filter((n) => DENNI_KOPIE.test(n)).sort().reverse(); } catch (e) { /* zadne kopie */ }
  for (const n of jmena) {
    try {
      const d = JSON.parse(fs.readFileSync(path.join(kopie, n), 'utf8'));
      if (jeStav(d)) return Object.fromEntries(KANALY.filter((k) => jeKanal(d, k)).map((k) => [k, d[k].zpravy]));
    } catch (e) { /* necitelna kopie se preskoci */ }
  }
  return {};
}
// Zpravy navic v obec.json pridala starsi verze aplikace. Stejna zprava na obou stranach: plati ta, ktera uz je vyrizena.
function spoj(ulozene, navic) {
  if (!navic.length) return ulozene;
  const klic = (m) => String(m.mid ?? m.id ?? '');   // e-mail ma mid, datova zprava id
  const out = [...ulozene], kde = new Map(ulozene.map((m, i) => [klic(m), i]));
  for (const m of navic) {
    const i = klic(m) ? kde.get(klic(m)) : undefined;
    if (i === undefined) out.push(m);
    else if (out[i].stav === 'nova' && m.stav !== 'nova') out[i] = m;
  }
  return out;
}

// cely stav jako Buffer; kdyz obec.json chybi nebo nejde precist, chyba projde ven (rozhrani nabidne denni kopie)
function ctiCele(dir) {
  const buf = fs.readFileSync(path.join(dir, HLAVNI));
  if (!buf.includes(`"${ZNACKA}"`)) return buf;
  let d;
  try { d = JSON.parse(buf.toString('utf8')); } catch (e) { return buf; }
  if (!d || typeof d !== 'object' || !d[ZNACKA]) return buf;
  delete d[ZNACKA];
  const z = ctiZpravy(dir) || zpravyZKopie(dir);
  for (const k of KANALY) if (jeKanal(d, k)) d[k].zpravy = spoj(z[k] || [], d[k].zpravy);
  return Buffer.from(naText(d), 'utf8');
}

function zapisKdyzJine(cil, text) {
  const obsah = Buffer.from(text, 'utf8');
  try { if (fs.statSync(cil).size === obsah.length && fs.readFileSync(cil).equals(obsah)) return; } catch (e) { /* soubor jeste neni */ }
  zapisBezpecne(cil, obsah);
}
// d = cely stav (uz rozebrany), text = jeho podoba tak, jak prisla
function zapisCele(dir, d, text) {
  const zpravy = {};
  let pocet = 0;
  for (const k of KANALY) if (jeKanal(d, k)) { zpravy[k] = d[k].zpravy; pocet += d[k].zpravy.length; }
  const hlavni = path.join(dir, HLAVNI), vedle = path.join(dir, ZPRAVY);
  if (!pocet) {
    zapisKdyzJine(hlavni, text);
    fs.rmSync(vedle, { force: true });   // smazane zpravy nesmi zustat lezet na disku
    return;
  }
  // necitelny soubor se zpravami se neprepise, odlozi se mezi kopie, kdyby z nej slo jeste neco zachranit
  if (fs.existsSync(vedle) && !ctiZpravy(dir)) {
    fs.mkdirSync(path.join(dir, 'zalohy'), { recursive: true });
    prejmenuj(vedle, path.join(dir, 'zalohy', `poskozeny-zpravy-${Date.now()}.json`));
  }
  zapisKdyzJine(vedle, naText(zpravy));
  zapisKdyzJine(hlavni, naText({ ...bezZprav(d), [ZNACKA]: true }));
}

// Otisk stavu dat. Zmeni se, kdyz data nahradi zapis, obnova ze zalohy nebo nacteni z Disku; stejny obsah ma stejny
// otisk i tehdy, kdyz je na disku jinak rozdeleny (cely stav v obec.json, nebo evidence a zpravy zvlast). Sklada se
// proto z otisku evidence bez zprav a z otisku zprav. Kazda cast se pocita, jen kdyz se jeji soubor zmenil.
const kes = { hlavni: null, zpravy: null };
const sha = (d) => crypto.createHash('sha256').update(JSON.stringify(d)).digest('hex');
const razitko = (soubor) => { try { const s = fs.statSync(soubor); return `${soubor}|${s.mtimeMs}/${s.size}/${s.ino}`; } catch (e) { return ''; } };
const kanaly = (d) => KANALY.filter((k) => jeKanal(d, k));
const zpravyKanalu = (d, zdroj) => Object.fromEntries(kanaly(d).map((k) => [k, zdroj(k)]));
const bezZprav = (d) => ({ ...d, ...Object.fromEntries(kanaly(d).map((k) => [k, { ...d[k], zpravy: [] }])) });

function hlavniOtisk(dir) {
  const soubor = path.join(dir, HLAVNI), znak = razitko(soubor);
  if (kes.hlavni?.znak !== znak || !znak) {
    const d = JSON.parse(fs.readFileSync(soubor, 'utf8'));
    const zvlast = !!d[ZNACKA], navic = kanaly(d).some((k) => d[k].zpravy.length);
    delete d[ZNACKA];
    kes.hlavni = { znak, zvlast, navic, kanaly: kanaly(d), otisk: sha(bezZprav(d)), zpravy: zvlast ? '' : sha(zpravyKanalu(d, (k) => d[k].zpravy)) };
  }
  return kes.hlavni;
}
// Jsou zpravy jen v citelnem zpravy.json? (obvykly stav; jinak je potreba slozit cely stav pres ctiCele)
function zpravyOtisk(dir, h) {
  const soubor = path.join(dir, ZPRAVY), znak = `${razitko(soubor)}|${h.kanaly}`;
  if (kes.zpravy?.znak !== znak) {
    const z = ctiZpravy(dir);
    if (!z) return '';
    kes.zpravy = { znak, otisk: sha(Object.fromEntries(h.kanaly.map((k) => [k, z[k] || []]))) };
  }
  return kes.zpravy.otisk;
}
function revize(dir) {
  const h = hlavniOtisk(dir);
  let zpravy = h.zvlast && !h.navic ? zpravyOtisk(dir, h) : h.zpravy;
  if (!zpravy) { const d = JSON.parse(ctiCele(dir).toString('utf8')); zpravy = sha(zpravyKanalu(d, (k) => d[k].zpravy)); }
  return crypto.createHash('sha256').update(h.otisk + zpravy).digest('hex').slice(0, 24);
}

// Zapis stavu, ve kterem rozhrani vynechalo zpravy, protoze se od posledni zname revize nezmenily (v kazdem kanalu je
// misto nich null). Volajici ma overene, ze na disku je prave ta revize. Zpravy se vezmou z disku; kdyz tam lezi
// v poradku zvlast, prepise se jen obec.json.
function zapisBezZprav(dir, d) {
  const bezUdaje = KANALY.filter((k) => d[k] && typeof d[k] === 'object' && d[k].zpravy === null);
  const h = hlavniOtisk(dir);
  for (const k of bezUdaje) d[k].zpravy = [];
  if (h.zvlast && !h.navic && zpravyOtisk(dir, h) && String(kanaly(d)) === String(h.kanaly) && bezUdaje.length === h.kanaly.length) {
    zapisKdyzJine(path.join(dir, HLAVNI), naText({ ...bezZprav(d), [ZNACKA]: true }));
    return;
  }
  const cele = JSON.parse(ctiCele(dir).toString('utf8'));
  for (const k of bezUdaje) d[k].zpravy = jeKanal(cele, k) ? cele[k].zpravy : [];
  zapisCele(dir, d, naText(d));
}

// cas posledni zmeny dat (ms)
function zmeneno(dir) {
  return Math.max(0, ...[HLAVNI, ZPRAVY].map((n) => { try { return fs.statSync(path.join(dir, n)).mtimeMs; } catch (e) { return 0; } }));
}

module.exports = { ctiCele, zapisCele, zapisBezZprav, zapisBezpecne, revize, zmeneno, jeStav, ZPRAVY };
