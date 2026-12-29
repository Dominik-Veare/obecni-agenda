// Pomocnik obce - rozhrani. Data drzi server v data/obec.json.
let db = null;
let view = { tab: 'prehled' };
let saveTimer = null;

const $ = (s) => document.querySelector(s);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const pad = (n) => String(n).padStart(2, '0');
// Castka napsana cesky i anglicky: „1 250,50“, „1.250,50“, „1,250.50“, „1250.5“, „-300“, „1 250 Kč“, „300,00-“.
// Vraci cislo, nebo NaN, kdyz v textu zadna cislice neni. Posledni carka nebo tecka je desetinna; oddelovacem tisicu je,
// kdyz se opakuje, nebo kdyz je jedina a za ni jsou presne tri cislice a pred ni jedna az tri (1.250, 12,500).
function castkaZTextu(t) {
  let s = String(t ?? '').replace(/[−–]/g, '-').replace(/[^\d,.+-]/g, '');
  if (!/\d/.test(s)) return NaN;
  const zaporna = /^-/.test(s) || /-$/.test(s);
  s = s.replace(/[+-]/g, '');
  const carka = s.lastIndexOf(','), tecka = s.lastIndexOf('.'), posledni = Math.max(carka, tecka);
  if (posledni >= 0) {
    const znak = s[posledni], za = s.length - posledni - 1, pred = s.slice(0, posledni);
    const tisice = !(carka >= 0 && tecka >= 0) && (s.split(znak).length > 2 || (za === 3 && /^[1-9]\d{0,2}$/.test(pred)));
    s = tisice ? s.replace(/[.,]/g, '') : `${pred.replace(/[.,]/g, '')}.${s.slice(posledni + 1)}`;
  }
  const n = Number(s);
  return Number.isFinite(n) ? (zaporna ? -n : n) : NaN;
}
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const dnes = () => iso(new Date());
const datum = (s) => new Date(s + 'T12:00:00');
const fmt = (s) => { if (!s) return '—'; const [y, m, d] = s.split('-'); return `${+d}. ${+m}. ${y}`; };
const plusDny = (s, n) => { const d = datum(s); d.setDate(d.getDate() + n); return iso(d); };
// stejny den o n mesicu pozdeji nebo drive; kdyz cilovy mesic takovy den nema, plati jeho posledni den
// (31. 1. + 1 mesic = 28. 2., 31. 12. - 1 mesic = 30. 11.; stejne pravidlo ma § 605 odst. 2 obcanskeho zakoniku)
const plusMesice = (s, n) => {
  const d = datum(s), den = d.getDate();
  d.setDate(1); d.setMonth(d.getMonth() + n);
  d.setDate(Math.min(den, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
  return iso(d);
};
// stejny den o rok pozdeji (29. unora se posune na 28.)
const plusRok = (s) => { const d = datum(s), m = d.getMonth(); d.setFullYear(d.getFullYear() + 1); if (d.getMonth() !== m) d.setDate(0); return iso(d); };
const dniDo = (s) => Math.round((datum(s) - datum(dnes())) / 86400000);
const rok = (s) => (s ? s.slice(0, 4) : new Date().getFullYear());
// tvar slova podle poctu: tvar(2, 'zpráva', 'zprávy', 'zpráv') -> 'zprávy'; kolik(2, …) -> '2 zprávy'
const tvar = (n, jeden, dva, pet) => (n === 1 ? jeden : n >= 2 && n <= 4 ? dva : pet);
const kolik = (n, jeden, dva, pet) => `${n} ${tvar(n, jeden, dva, pet)}`;
// predlozka pred cislem podle toho, jak se cte: ze 4, ze 7, z 5, z 9
const zCisla = (n) => `${[2, 3, 4, 6, 7, 12, 13, 14, 16, 17, 100].includes(n) || (n >= 20 && n < 50) || (n >= 60 && n < 80) ? 'ze' : 'z'} ${n}`;

// ---------- data ----------
function getPath(path) { return path.split('.').reduce((o, k) => o[k], db); }
function setPath(path, value) {
  const keys = path.split('.');
  const last = keys.pop();
  keys.reduce((o, k) => o[k], db)[last] = value;
}
// Zmeny se ukladaji s malym zpozdenim, aby se pri psani neposilal kazdy znak zvlast.
// ulozitHned() ulozi okamzite (pred zavrenim okna, pred obnovou ze zalohy) a vraci, zda je vse ulozeno.
let ulozeniCeka = false;                // v pameti je zmena, ktera jeste neni na disku
let ulozeniStop = false;                // po obnove ze zalohy je stav v pameti stary a uz se nesmi zapsat
let ulozeniZameskano = false;           // behem zastaveni prisla zmena, ktera se ulozi, az kdyz zastaveni skonci bez vymeny dat
let dataRevize = '';                    // ze ktere revize dat na disku toto okno vychazi
// Zpravy (e-maily, datovky) tvori vetsinu objemu dat a meni se zridka. Kdyz jsou stejne jako v ulozene revizi, neposilaji
// se a sluzba si je necha z disku. Porovnava se cely text, takze o tom nerozhoduje, kdo a kde zpravu zmenil.
const KANALY_ZPRAV = ['email', 'email2', 'datovka'];
let sluzbaBezZprav = false;             // sluzba umi zapis bez zprav (po aktualizaci souboru muze jeste bezet starsi sluzba, ta by je smazala)
let ulozeneZpravy = null;               // text zprav v revizi dataRevize; null = neznamy, posle se vsechno
const textZprav = (d) => (KANALY_ZPRAV.every((k) => Array.isArray(d[k]?.zpravy)) ? JSON.stringify(KANALY_ZPRAV.map((k) => d[k].zpravy)) : null);
function teloUlozeni(zpravy) {
  if (!sluzbaBezZprav || !dataRevize || zpravy === null || zpravy !== ulozeneZpravy) return { body: JSON.stringify(db), headers: {} };
  return { body: JSON.stringify({ ...db, ...Object.fromEntries(KANALY_ZPRAV.map((k) => [k, { ...db[k], zpravy: null }])) }), headers: { 'X-Agenda-Zpravy': 'beze-zmeny' } };
}
const OKNO_ID = Math.random().toString(36).slice(2) + Date.now().toString(36);
let ulozeniFronta = Promise.resolve();  // zapisy jdou po sobe, aby starsi stav neprepsal novejsi
function stavUlozeni(text, chyba) {
  const el = $('#stav-ulozeni');
  el.textContent = text; el.title = chyba || ''; el.classList.toggle('chyba', !!chyba);
  const pruh = $('#neulozeno');
  pruh.hidden = !chyba;
  if (chyba) pruh.textContent = `Změny se nedaří uložit (${chyba}). Zkouším to znovu; aplikaci zatím nezavírejte.`;
}
// Stejna data ma otevrena jeste jedno okno (nebo prohlizec) a mezitim je zmenilo. Uklada se vzdy cely stav, takze by
// se cizi zmeny prepsaly: ukladani se zastavi a rozhodne uzivatel.
function dataZmenenaJinde() {
  ulozeniStop = true;
  stavUlozeni('Neuloženo!', 'data mezitím změnilo jiné okno aplikace');
  $('#neulozeno').innerHTML = `Data mezitím změnilo jiné okno aplikace, poslední změna z tohoto okna proto není uložená.
    <button class="btn" data-act="data-nacist-znovu">Načíst aktuální data</button> <button class="btn" data-act="data-ponechat">Uložit stav z tohoto okna</button>`;
}
// Konec zastaveni, pri kterem se data nevymenila (nacteni z Disku ani obnova neprobehly). Uklada se jen to, co uzivatel
// mezitim opravdu zmenil: zapis nezmenenych dat by zmenil otisk souboru a sdileni by ho ohlasilo jako dvoji stav.
function pokracujVUkladani() {
  ulozeniStop = false;
  if (ulozeniZameskano) { ulozeniZameskano = false; ulozit(); }
}
function ulozit() {
  if (ulozeniStop) { ulozeniZameskano = true; return; }
  for (const f of PO_ZMENE) f();
  ulozSlozeniZasedani();
  ulozeniCeka = true;
  if (!$('#stav-ulozeni').classList.contains('chyba')) stavUlozeni('Ukládám…');
  clearTimeout(saveTimer);
  saveTimer = setTimeout(ulozitHned, 400);
}
function ulozitHned() {
  clearTimeout(saveTimer);
  ulozeniFronta = ulozeniFronta.then(async () => {
    if (!ulozeniCeka || ulozeniStop || !db) return;
    ulozeniCeka = false;
    try {
      const zpravy = textZprav(db);
      const posli = ({ body, headers }) => fetch('/api/data', { method: 'PUT', headers: { 'Content-Type': 'application/json', 'X-Agenda-Okno': OKNO_ID, ...(dataRevize ? { 'X-Agenda-Revize': dataRevize } : {}), ...headers }, body });
      const pozadavek = teloUlozeni(zpravy);
      ulozeneZpravy = null;   // nez prijde potvrzeni, neni jiste, co je na disku
      let r = await posli(pozadavek);
      if (r.status === 428) r = await posli(teloUlozeni(zpravy));
      if (r.status === 409) { ulozeniCeka = true; return dataZmenenaJinde(); }
      if (r.status === 401) zamknoutOkno();   // aplikaci mezitim zamklo jine okno
      if (r.ok) { dataRevize = r.headers.get('X-Agenda-Revize') || ''; sluzbaBezZprav = r.headers.get('X-Agenda-Umi') === 'bez-zprav'; ulozeneZpravy = zpravy; }
      if (!r.ok) throw new Error(await r.text());
      if (!ulozeniCeka) stavUlozeni('Uloženo');
    } catch (e) {
      // neulozena zmena se nesmi ztratit potichu: zustava k ulozeni a za chvili se zkusi znovu
      ulozeniCeka = true;
      stavUlozeni('Neuloženo!', e instanceof TypeError ? 'aplikace se nemůže spojit se svým úložištěm' : e.message);
      clearTimeout(saveTimer);
      if (!ulozeniStop && pinStav.odemceno) saveTimer = setTimeout(ulozitHned, 5000);   // po odemknuti se ulozi samo
    }
  });
  return ulozeniFronta.then(() => !ulozeniCeka);
}

// ---------- pomocne vypocty ----------
// Slozeni zastupitelstva: soucasne je v db.zastupitele. Zasedani, ktere probehlo, si nese vlastni kopii (z.clenove),
// aby pozdejsi zmena zastupitelstva (volby, rezignace) nezmenila stare zapisy, pocty hlasu a vetsinu.
// Kopie plati jen u zasedani oznaceneho jako probehle: omylem zaskrtnute a zase odskrtnute zasedani se ridi soucasnym slozenim.
const slozeni = (z) => (z && z.probehlo && z.clenove) || db.zastupitele;
const clen = (id, z) => slozeni(z).find((c) => c.id === id) || db.zastupitele.find((c) => c.id === id);
const jmeno = (id, z) => clen(id, z)?.jmeno || '';
// funkce se pise rucne: plati „starosta“, „Starosta obce“ i „starostka“ (mistostarosta ne)
const starosta = (z) => slozeni(z).find((c) => (c.funkce || '').trim().toLowerCase().startsWith('starost'))?.jmeno || '';
// pritomni clenove podle slozeni zasedani: v z.pritomni muze zustat id clena, ktery mezitim ze zastupitelstva odesel,
// a do poctu pritomnych, souctu hlasu ani usnasenischopnosti se pocitat nesmi
// lhuty podle zakona o obcich ve dnech: zapis § 95 odst. 2, nahradni zasedani § 92 odst. 3 (od 1. 1. 2024, novela c. 418/2023 Sb.)
const LHUTA_ZAPISU = 15, LHUTA_NAHRADNIHO = 21;
const pritomniClenove = (z) => slozeni(z).filter((c) => (z.pritomni || []).includes(c.id));
const pocetClenu = (z) => slozeni(z).length;
const vetsina = (z) => Math.floor(pocetClenu(z) / 2) + 1;
const kopieSlozeni = () => db.zastupitele.map((c) => ({ id: c.id, jmeno: c.jmeno, funkce: c.funkce }));
// zasedani, ktere probehlo a jeste nema ulozene slozeni, ho dostane (vola se pred kazdym ulozenim a po nacteni dat)
// Naopak zasedani, ktere se teprve bude konat a neni oznacene jako probehle, zadnou kopii nedrzi (zustala by po
// zaskrtnuti omylem a pozdeji by se pouzilo zastarale slozeni). U minulych zasedani se kopie nemaze nikdy.
function ulozSlozeniZasedani() {
  for (const z of db?.zasedani || []) {
    if (z.probehlo && !z.clenove) z.clenove = kopieSlozeni();
    else if (!z.probehlo && z.clenove && (!z.datum || z.datum >= dnes())) delete z.clenove;
  }
}
const zasedaniUsneseni = (b) => db.zasedani.find((z) => z.body.some((bod) => (bod.usneseni || []).includes(b)));

function hlasovalo(b) { return (b.pro || 0) + (b.proti || 0) + (b.zdrzel || 0) > 0; }
function schvaleno(b, z = zasedaniUsneseni(b)) { return (b.pro || 0) >= vetsina(z); }
// Bod zasedani: { id, nazev, rozprava, usneseni: [podbod] }.
// Podbod: { id, nadpis, text, navrh, pro, proti, zdrzel, ukol, ukolKomu, ukolTermin, splneno }; bez navrhu je to jen text bez hlasovani.
const novyPodbod = (pole = {}) => ({ id: uid(), nadpis: '', text: '', navrh: '', ...pole });
const podbodyZasedani = (z) => z.body.flatMap((bod, bi) => (bod.usneseni || []).map((b, pi) => ({ z, bod, bi, b, pi })));

// Cisla usneseni: prubezne za cele volebni obdobi (1, 2, 3 …) od posledniho ustavujiciho zasedani.
// Cislo dostava kazdy navrh usneseni v poradi zasedani podle data; zasedani bez data jsou na konci.
const poradiZasedani = (a, b) => (a.datum || '9999').localeCompare(b.datum || '9999') || ((+a.cislo || 0) - (+b.cislo || 0));
// Vypocet, ktery se behem jednoho vykresleni stranky opakuje (cisla usneseni u kazdeho radku), se v jeho prubehu
// provede jen jednou. Mimo vykresleni (akce, dokumenty) se pocita vzdy znovu, takze nikdy nevrati starsi stav dat.
let pametVykresleni = null;
function jednou(klic, vypocet) {
  if (!pametVykresleni) return vypocet();
  if (!pametVykresleni.has(klic)) pametVykresleni.set(klic, vypocet());
  return pametVykresleni.get(klic);
}
// totez pro delsi vypocet mimo vykresleni (polozky kalendare za 18 mesicu): po dobu jeho behu se data nemeni
function sPameti(vypocet) {
  if (pametVykresleni) return vypocet();
  pametVykresleni = new Map();
  try { return vypocet(); } finally { pametVykresleni = null; }
}
// Polozky kalendare podle dne: dvojice [den, polozka] se sestavi jednou a rozdeli podle data, takze se zdroj
// neprochazi cely znovu pro kazdy den mesice. Vraci polozky daneho dne v poradi, v jakem je vypocet vydal.
function podleDne(klic, d, vypocet) {
  return jednou(klic, () => {
    const mapa = new Map();
    for (const [den, polozka] of vypocet()) {
      if (!den) continue;
      const seznam = mapa.get(den);
      if (seznam) seznam.push(polozka); else mapa.set(den, [polozka]);
    }
    return mapa;
  }).get(d) || [];
}
const cislovaniUsneseni = () => jednou('cisla-usneseni', () => {
  const mapa = new Map();
  let n = 0;
  for (const z of [...db.zasedani].sort(poradiZasedani)) {
    if (z.ustavujici) n = 0;
    for (const { b } of podbodyZasedani(z)) if (b.navrh?.trim()) mapa.set(b, ++n);
  }
  return mapa;
});
// volitelne s rokem zasedani: 13/2026
const formatCislaUsneseni = (n, z) => (db.obec.usneseniSRokem ? `${n}/${rok(z.datum)}` : String(n));
// usneseni zasedani: { z, bod, bi, b (podbod s usnesenim), pi, cislo }
function usneseniZasedani(z) {
  const mapa = cislovaniUsneseni();
  return podbodyZasedani(z).filter((x) => x.b.navrh?.trim()).map((x) => ({ ...x, cislo: formatCislaUsneseni(mapa.get(x.b), z) }));
}
// Starsi data: bod mel jedno usneseni primo v sobe. Prevede se na bod s jednim podbodem (stejne id, aby sedely odkazy a ukoly).
function migrujBody() {
  for (const z of db.zasedani) for (const bod of z.body) {
    if (bod.usneseni) continue;
    const { navrh, pro, proti, zdrzel, ukol, ukolKomu, ukolTermin, splneno } = bod;
    bod.usneseni = navrh?.trim() ? [{ id: bod.id, nadpis: '', text: '', navrh, pro, proti, zdrzel, ukol, ukolKomu, ukolTermin, splneno }] : [];
    for (const k of ['navrh', 'pro', 'proti', 'zdrzel', 'ukol', 'ukolKomu', 'ukolTermin', 'splneno']) delete bod[k];
    bod.id = uid();
  }
}
const cisloUsneseni = (z, b) => { const n = cislovaniUsneseni().get(b); return n ? formatCislaUsneseni(n, z) : ''; };
const vsechnaUsneseni = () => db.zasedani.flatMap(usneseniZasedani);
const serazenaZasedani = () => [...db.zasedani].sort((a, b) => (b.datum || '9999').localeCompare(a.datum || '9999'));

function noveZasedani() {
  const cislo = Math.max(0, ...db.zasedani.map((z) => +z.cislo || 0)) + 1;
  const z = {
    id: uid(), cislo, datum: '', cas: '18:00', misto: db.obec.mistoZasedani || '',
    probehlo: false, zapisHotov: false, zverejneno: false,
    pritomni: db.zastupitele.map((c) => c.id), omluveni: [], zapisovatel: '', overovatel1: '', overovatel2: '', hoste: '', konec: '', vyhotoveno: '', soubory: [],
    body: [
      { id: uid(), nazev: 'Zahájení', rozprava: '', usneseni: [], prilohy: [], spisy: [] },
      { id: uid(), nazev: 'Schválení programu', rozprava: '', usneseni: [novyPodbod({ navrh: `Zastupitelstvo obce ${db.obec.nazev} schvaluje program dnešního zasedání.` })], prilohy: [], spisy: [] },
      { id: uid(), nazev: 'Kontrola plnění usnesení', rozprava: textOtevrenychUkolu(), usneseni: [], prilohy: [], spisy: [] },
      { id: uid(), nazev: 'Diskuse', rozprava: '', usneseni: [], prilohy: [], spisy: [] },
      { id: uid(), nazev: 'Závěr', rozprava: '', usneseni: [], prilohy: [], spisy: [] },
    ],
  };
  db.zasedani.push(z);
  return z;
}

// ---------- pripojeni dalsich modulu ----------
// Moduly ve vlastnich souborech (uredni deska, smlouvy, rozpocet...) se sem jen prihlasi: jadro o nich nemusi vedet.
const POHLEDY = {};           // zalozka -> funkce vracejici obsah
const DOPLNKY_DAT = [];       // funkce, ktere po nacteni doplni datum chybejici casti (starsi data, nova instalace)
const ZDROJE_PREHLEDU = [];   // funkce vracejici polozky seznamu na Prehledu: [text, znacka, { act, id }, den]; bez dne patri do „Bez termínu“
const ZDROJE_KALENDARE = [];  // funkce (den) vracejici polozky kalendare: { typ, key, text, popis, hotovo, odkaz: { act, id, text } }
const PO_SPUSTENI = [];       // nacteni ze sluzby pri startu aplikace (nastaveni modulu); spusti se az po odemknuti PINem
const PRED_ZAPISEM = [];       // funkce volane s cestou pole tesne pred jeho zapisem (napr. oddeleni minulych let u poplatku)
const PO_ZMENE = [];          // funkce volane pri kazde zmene dat (z ulozit); napr. naplanovani prenosu kalendare

// ---------- obrazovky ----------
const TABS = [
  ['prehled', 'Přehled', '<path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z"/>'],
  ['kalendar', 'Kalendář', '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M8 3v4M16 3v4M8 14h2M14 14h2M8 17h2"/>'],
  ['zasedani', 'Zasedání', '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M16 5.2a3.2 3.2 0 010 5.6M17.5 14.3c2 .8 3.5 2.9 3.5 5.7"/>'],
  ['usneseni', 'Usnesení a úkoly', '<path d="M4 6l1.5 1.5L8 5M4 12l1.5 1.5L8 11M4 18l1.5 1.5L8 17M11 6h9M11 12h9M11 18h9"/>'],
  ['poplatky', 'Poplatky', '<path d="M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13M10 11v5M14 11v5"/>'],
  ['posta', 'Pošta', '<rect x="3.5" y="5.5" width="17" height="13" rx="2"/><path d="M4 7l8 6 8-6"/>'],
  ['spisy', 'Spisy', '<path d="M3.5 6.5a1.5 1.5 0 011.5-1.5h4.5l2 2H19a1.5 1.5 0 011.5 1.5v9A1.5 1.5 0 0119 19H5a1.5 1.5 0 01-1.5-1.5z"/>'],
  ['deska', 'Úřední deska', '<rect x="4" y="4" width="16" height="12" rx="1.5"/><path d="M8 8h8M8 11.5h5M9 20l3-4 3 4"/>'],
  ['smlouvy', 'Smlouvy a majetek', '<path d="M7 3h8l4 4v14H7zM15 3v4h4M10 12h6M10 15.5h6M10 8.5h2"/>'],
  ['rozpocet', 'Rozpočet', '<path d="M4 20h16M7 20v-7M12 20V5M17 20v-10"/>'],
  ['odmeny', 'Odměny', '<circle cx="9" cy="10" r="5.5"/><path d="M15 5.3a5.5 5.5 0 010 10.4M9 7.5v5M7.3 9h3.2"/>'],
  ['projekty', 'Projekty', '<path d="M4 20V9l6-4v15M10 20h10V9H10M14 13h2M14 16.5h2M3 20h18"/>'],
  ['navody', 'Právní opora', '<path d="M5 4h11a3 3 0 013 3v13H8a3 3 0 01-3-3zM5 17a3 3 0 013-3h11M9 8h6"/>'],
  ['ukony', 'Další úkony', '<path d="M9 5h6M9 3h6a1 1 0 011 1v2a1 1 0 01-1 1H9a1 1 0 01-1-1V4a1 1 0 011-1z"/><path d="M8 5H6a2 2 0 00-2 2v12a2 2 0 002 2h12a2 2 0 002-2V7a2 2 0 00-2-2h-2"/><path d="M9 13l2 2 4-4"/>'],
  ['obec', 'Nastavení', '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 01-2.83 2.83l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 012.83-2.83l.06.06a1.65 1.65 0 001.82.33H9a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 2.83l-.06.06a1.65 1.65 0 00-.33 1.82V9a1.65 1.65 0 001.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z"/>'],
];

// Skupiny zalozek v levem panelu. Vlastni poradi plati uvnitr skupiny; zalozka bez skupiny patri do Uradu.
const SKUPINY_ZALOZEK = [
  ['Každý den', ['prehled', 'posta', 'kalendar']],
  ['Zastupitelstvo', ['zasedani', 'usneseni', 'odmeny']],
  ['Úřad', ['spisy', 'deska', 'poplatky', 'smlouvy', 'rozpocet', 'projekty']],
  ['Pomoc', ['navody', 'ukony']],
  ['', ['obec']],
];
const skupinaZalozky = (k) => { const i = SKUPINY_ZALOZEK.findIndex(([, z]) => z.includes(k)); return i < 0 ? 2 : i; };
// vychozi poradi je dane seznamem ve skupine; vlastni poradi (poradi klicu) ho uvnitr skupiny nahradi
function zalozkyPoSkupinach(zalozky, vlastniPoradi) {
  const misto = ([k]) => { const s = SKUPINY_ZALOZEK[skupinaZalozky(k)][1], i = s.indexOf(k); return i < 0 ? s.length : i; };
  return zalozky.map((t, i) => [t, i]).sort(([a, i], [b, j]) => skupinaZalozky(a[0]) - skupinaZalozky(b[0]) || (vlastniPoradi ? 0 : misto(a) - misto(b)) || i - j).map(([t]) => t);
}

function tagTermin(s, hotovo) {
  if (hotovo) return '<span class="tag ok">hotovo</span>';
  if (!s) return '<span class="tag plain">bez termínu</span>';
  const d = dniDo(s);
  if (d < 0) return `<span class="tag bad">po termínu ${-d} d</span>`;
  if (d === 0) return '<span class="tag bad">dnes</span>';
  if (d <= 14) return `<span class="tag warn">za ${d} d</span>`;
  return `<span class="tag plain">za ${d} d</span>`;
}

function vZasedaniSeznam() {
  const rows = serazenaZasedani().map((z) => `
    <tr class="click" data-act="otevrit" data-id="${z.id}">
      <td>${esc(z.cislo)}/${rok(z.datum)}</td><td>${fmt(z.datum)}</td><td>${kolik(z.body.length, 'bod', 'body', 'bodů')}, ${usneseniZasedani(z).length} usnesení</td>
      <td>${!z.probehlo ? '<span class="tag plain">připravuje se</span>' : !z.zapisHotov ? '<span class="tag warn">chybí zápis</span>' : !z.zverejneno ? '<span class="tag warn">nezveřejněno</span>' : '<span class="tag ok">uzavřeno</span>'}</td>
    </tr>`).join('');
  const pocetVzoru = aiVzoryAktivni().length;
  return `
    <div class="between"><h1>Zasedání zastupitelstva</h1>
      <span>
        <button class="btn" data-act="ai-vzory-otevrit" title="Nahrát staré zápisy z předchozích let jako vzor a kontext pro AI asistenta">Staré zápisy pro AI${pocetVzoru ? ` (${pocetVzoru})` : ''}</button>
        <button class="btn primary" data-act="nove-zasedani">+ Nové zasedání</button>
      </span></div>
    ${view.aiVzory ? vAiVzory(true) : ''}
    <div class="card">${rows ? `<table><tr><th>Číslo</th><th>Datum</th><th>Obsah</th><th>Stav</th></tr>${rows}</table>` : '<p class="muted">Zatím žádné zasedání.</p>'}</div>`;
}

const USNESENI_NAJEDNOU = 50;
function vUsneseni() {
  view.uv ??= 'usneseni';
  const vse = vsechnaUsneseni();
  const usneseni = vse.filter((u) => hlasovalo(u.b)).sort((a, b) => poradiZasedani(b.z, a.z) || (b.bi - a.bi) || (b.pi - a.pi));
  const ukoly = vse.filter((u) => u.b.ukol?.trim() && hlasovalo(u.b) && schvaleno(u.b, u.z))
    .sort((a, b) => (!!a.b.splneno - !!b.b.splneno) || (a.b.ukolTermin || '9999').localeCompare(b.b.ukolTermin || '9999'));
  const odkaz = (u, text) => `<a href="#" data-act="otevrit" data-id="${u.z.id}" data-cil="${u.b.id}">${text}</a>`;
  const prepinac = `<span class="prepinac"><button class="${view.uv === 'usneseni' ? 'on' : ''}" data-act="uv" data-v="usneseni">Usnesení (${usneseni.length})</button><button class="${view.uv === 'ukoly' ? 'on' : ''}" data-act="uv" data-v="ukoly">Úkoly (${kolik(ukoly.filter((u) => !u.b.splneno).length, 'otevřený', 'otevřené', 'otevřených')})</button></span>`;

  const cast = (seznam) => seznam.slice(0, view.uvLimit || USNESENI_NAJEDNOU);
  const dalsi = (seznam) => { const zbyva = seznam.length - cast(seznam).length; return zbyva > 0 ? `<p><button class="btn" data-act="uv-dalsi">Zobrazit další (${zbyva})</button></p>` : ''; };
  const obsah = view.uv === 'ukoly'
    ? (ukoly.length ? `<table><tr><th>Úkol</th><th>Kdo</th><th>Termín</th><th>Z usnesení</th><th>Stav</th></tr>${cast(ukoly).map((u) => {
        const zi = db.zasedani.indexOf(u.z);
        return `<tr class="${u.b.splneno ? 'done' : ''}"><td>${esc(u.b.ukol)}</td><td>${esc(u.b.ukolKomu) || '<span class="muted">—</span>'}</td>
          <td style="white-space:nowrap">${u.b.ukolTermin ? fmt(u.b.ukolTermin) : '<span class="muted">—</span>'}</td>
          <td style="white-space:nowrap">${odkaz(u, `č. ${u.cislo}`)}<br><span class="muted">${fmt(u.z.datum)}</span></td>
          <td style="white-space:nowrap"><label class="inline" style="margin:0 0 4px"><input type="checkbox" data-path="zasedani.${zi}.body.${u.bi}.usneseni.${u.pi}.splneno" data-rr ${u.b.splneno ? 'checked' : ''}> splněno</label><br>${tagTermin(u.b.ukolTermin, u.b.splneno)}</td></tr>`;
      }).join('')}</table>${dalsi(ukoly)}` : '<p class="muted">Žádné úkoly. Úkol se zadává u usnesení v detailu zasedání.</p>')
    : (usneseni.length ? `<table><tr><th>Číslo</th><th>Usnesení</th><th>Výsledek</th></tr>${cast(usneseni).map((u) => `
        <tr class="click" data-act="otevrit" data-id="${u.z.id}" data-cil="${u.b.id}">
          <td style="white-space:nowrap"><b>č. ${u.cislo}</b><br><span class="muted">${fmt(u.z.datum)}</span></td>
          <td>${u.b.nadpis ? `<span class="muted">${esc(u.bod.nazev)} – ${esc(u.b.nadpis)}</span><br>` : `<span class="muted">${esc(u.bod.nazev)}</span><br>`}${esc(u.b.navrh)}
            <br><span class="muted">pro ${u.b.pro || 0}, proti ${u.b.proti || 0}, zdržel se ${u.b.zdrzel || 0}${u.b.ukol?.trim() ? ' · má úkol' : ''}</span></td>
          <td>${schvaleno(u.b, u.z) ? '<span class="tag ok">schváleno</span>' : '<span class="tag bad">nepřijato</span>'}</td></tr>`).join('')}</table>${dalsi(usneseni)}`
      : '<p class="muted">Zatím žádná hlasovaná usnesení. Vznikají v detailu zasedání.</p>');

  return `<div class="between"><h1>Usnesení a úkoly</h1>${prepinac}</div>
    <p class="muted" style="margin:6px 0 18px">${view.uv === 'ukoly' ? 'Úkoly uložené zastupitelstvem v usneseních. Kliknutím na číslo usnesení otevřete místo v zasedání.' : 'Všechna hlasovaná usnesení. Kliknutím otevřete přesné místo v zasedání.'}</p>
    <div class="card ${objeveni('usneseni-pohled', view.uv)}">${obsah}</div>`;
}

const volbaNavodu = (path, val) => `<select data-path="${path}" data-rr style="flex:1;margin:0"><option value="">Bez právní opory</option>${Object.entries(NAVODY).map(([k, n]) => `<option value="${k}" ${k === val ? 'selected' : ''}>${n.nazev}</option>`).join('')}</select>`;

// Rocni povinnosti: u splneneho terminu nabidka zalozit stejny na dalsi rok (jednou; novy termin si pamatuje, z ktereho vznikl).
function terminDalsiRok(t) {
  if (!t.hotovo || !t.datum || db.terminy.some((x) => x.id === t.dalsi || x.z === t.id)) return '';
  return `<br><button class="btn" data-act="termin-dalsi" data-id="${t.id}" title="Založí stejný termín na ${fmt(plusRok(t.datum))}">Znovu za rok (${plusRok(t.datum).slice(0, 4)})</button>`;
}

// Kazdy radek seznamu terminu je formular; u dlouheho seznamu se proto vykresli jen zacatek (nesplnene jsou prvni)
// a zbytek se doplni tlacitkem pod tabulkou.
const TERMINU_NAJEDNOU = 60;
function vTerminy() {
  const vsechny = db.terminy.map((t, i) => ({ t, i })).sort((a, b) => (!!a.t.hotovo - !!b.t.hotovo) || (a.t.datum || '9999').localeCompare(b.t.datum || '9999'));
  const limit = view.termLimit || TERMINU_NAJEDNOU;
  const serazene = vsechny.length > limit ? vsechny.slice(0, limit) : vsechny;
  const rows = serazene.map(({ t, i }) => `
    <tr>
      <td><input type="checkbox" data-path="terminy.${i}.hotovo" data-rr ${t.hotovo ? 'checked' : ''} title="Hotovo"></td>
      <td style="width:150px"><input type="date" data-path="terminy.${i}.datum" data-rr value="${esc(t.datum)}"></td>
      <td><input type="text" data-path="terminy.${i}.nazev" value="${esc(t.nazev)}" placeholder="Co je potřeba udělat">
        <textarea data-path="terminy.${i}.popis" placeholder="Poznámka" style="min-height:44px;margin-top:6px">${esc(t.popis)}</textarea>
        <div class="row" style="margin-top:6px;align-items:center">${volbaNavodu(`terminy.${i}.navod`, t.navod)}${navodOdkaz(t.navod, 'Otevřít právní oporu')}</div></td>
      <td>${tagTermin(t.datum, t.hotovo)}<br>${t.datum ? `<button class="link" data-act="kal-ukaz" data-den="${t.datum}" data-key="t:${t.id}">v kalendáři</button> ` : ''}<button class="link" data-act="termin-smazat" data-i="${i}">smazat</button>${terminDalsiRok(t)}</td>
    </tr>`).join('');
  return `<p class="muted" style="margin-top:18px">Předvyplněné termíny vycházejí ze zákonných lhůt. Data jsou orientační, upravte je podle skutečného plánu obce.</p>
    <div class="card"><table><tr><th></th><th>Datum</th><th>Povinnost</th><th>Stav</th></tr>${rows}</table>
      ${vsechny.length > serazene.length ? `<p id="terminy-dalsi"><button class="btn" data-act="terminy-dalsi" data-n="${serazene.length}">Zobrazit další termíny</button> <span class="muted">zobrazeno ${serazene.length} z ${vsechny.length}, zbývající jsou pozdější nebo splněné</span></p>` : ''}</div>`;
}

function vObec() {
  const sekce = ['vse', 'obec', 'rozhrani', 'ai', 'dokumenty', 'sdileni'].includes(view.nastSekce) ? view.nastSekce : 'vse';
  const ukaz = (k) => sekce === 'vse' || sekce === k;
  const nsBtn = (k, t) => `<button type="button" class="${sekce === k ? 'on' : ''}" data-act="nast-sekce" data-s="${k}">${t}</button>`;
  const pole = (k, popis) => `<label>${popis}<input type="text" data-path="obec.${k}" value="${esc(db.obec[k])}"></label>`;
  return `<div class="between" style="margin-bottom:18px">
      <div style="display:flex;align-items:center;gap:16px;flex-wrap:wrap">
        <h1>Nastavení</h1>
        <span class="prepinac">${nsBtn('vse', 'Vše')}${nsBtn('obec', 'Obec a zastupitelstvo')}${nsBtn('rozhrani', 'Rozhraní a PIN')}${nsBtn('ai', 'AI asistent')}${nsBtn('dokumenty', 'Texty dokumentů')}${nsBtn('sdileni', 'Sdílení a zálohy')}</span>
      </div>
    </div>
    ${ukaz('obec') ? `<div class="card"><h2>Údaje obce</h2>
      <div class="row"><label style="max-width:130px">Druh<select data-path="obec.druh" data-rr>${DRUHY_OBCE.map((x) => `<option ${x === db.obec.druh ? 'selected' : ''}>${x}</option>`).join('')}</select></label>${pole('nazev', 'Název')}<label>Název v 6. pádu<input type="text" data-path="obec.nazevLokal" value="${esc(db.obec.nazevLokal)}" placeholder="např. Malé Lhotě nebo ve Lhotě"></label>${pole('ic', 'IČ')}${pole('ds', 'Datová schránka')}</div>
      <div class="row">${pole('adresa', 'Adresa úřadu')}${pole('mistoZasedani', 'Obvyklé místo zasedání')}</div>
      <div class="row">${pole('email', 'E-mail')}${pole('telefon', 'Telefon')}${pole('web', 'Web')}</div>
      <div class="row"><label>Kraj<select data-path="obec.kraj" data-rr><option value="">nevybráno</option>${Object.keys(KRAJE).map((x) => `<option ${x === db.obec.kraj ? 'selected' : ''}>${x}</option>`).join('')}</select></label>${pole('okres', 'Okres (státní okresní archiv)')}${pole('orp', 'Obec s rozšířenou působností')}</div>
      <div class="row" style="align-items:flex-end"><label>Bankovní účet obce<input type="text" data-path="obec.ucet" data-rr value="${esc(db.obec.ucet)}" placeholder="např. 123456789/0100"></label>
        <label class="inline" style="flex:2;margin-bottom:10px"><input type="checkbox" data-path="obec.ucetVZapati" data-rr ${db.obec.ucetVZapati ? 'checked' : ''}> Uvádět účet v zápatí dokumentů</label></div>
      ${upozorneniUctu('ucet-chyba-obec')}
      <p class="muted">Účet se používá v platebních údajích s QR kódem, v oznámení o poplatcích a volitelně v zápatí dokumentů.</p>
      <label class="inline"><input type="checkbox" data-path="obec.usneseniSRokem" data-rr ${db.obec.usneseniSRokem ? 'checked' : ''}> Připojovat k číslu usnesení rok (13/2026 místo 13)</label>
      <p class="muted">Usnesení se číslují průběžně za celé volební období od ustavujícího zasedání. Ustavující zasedání označíte v jeho detailu.</p>
    </div>
    ${vZnakABarvy()}
    <div class="card"><div class="between"><h2>Zastupitelstvo (${kolik(pocetClenu(), 'člen', 'členové', 'členů')})</h2><button class="btn" data-act="clen-pridat">+ Přidat člena</button></div>
      <table><tr><th>Jméno</th><th>Funkce</th><th>E-mail</th><th>Telefon</th><th></th></tr>
      ${db.zastupitele.map((c, i) => `<tr><td><input type="text" data-path="zastupitele.${i}.jmeno" value="${esc(c.jmeno)}" aria-label="Jméno člena ${i + 1}"></td>
        <td><input type="text" data-path="zastupitele.${i}.funkce" value="${esc(c.funkce)}" aria-label="Funkce člena ${esc(c.jmeno || String(i + 1))}"></td>
        <td><input type="text" data-path="zastupitele.${i}.email" value="${esc(c.email)}" placeholder="pro rozeslání pozvánky a podkladů" aria-label="E-mail člena ${esc(c.jmeno || String(i + 1))}"></td>
        <td><input type="tel" data-path="zastupitele.${i}.telefon" value="${esc(c.telefon)}" placeholder="pro pozvánku přes SMS" style="width:150px" aria-label="Telefon člena ${esc(c.jmeno || String(i + 1))}"></td>
        <td><button class="link" data-act="clen-smazat" data-i="${i}">odebrat</button></td></tr>`).join('')}</table>
      <p class="muted">Počet členů určuje, kolik hlasů je potřeba k přijetí usnesení (nadpoloviční většina všech členů). Zasedání, která už proběhla, mají složení zastupitelstva uložené u sebe: změna tady je nezmění.</p>
    </div>` : ''}
    ${ukaz('rozhrani') ? vNastaveniModulu() + vPinNastaveni() : ''}
    ${ukaz('ai') ? vAiNastaveni() : ''}
    ${sekce === 'dokumenty' ? vSablonyDokumentu() : ''}
    ${ukaz('sdileni') ? vSdileni() + vZalohy() : ''}`;
}

// ---------- dokumenty ----------
// datace dokumentu: „V Lhotě dne …“ (nazev v 6. padu z udaju obce, jinak nazev tak, jak je)
// u nazvu, ktere potrebuji jinou predlozku, ji uzivatel napise s nazvem („ve Lhotě“, „na Vysoké“)
const vObciDne = (dne = '........................') => {
  const misto = (db.obec.nazevLokal || '').trim() || db.obec.nazev, m = /^(ve?|na)\s+(.+)$/i.exec(misto);
  return `${m ? m[1][0].toUpperCase() + m[1].slice(1).toLowerCase() : 'V'} ${esc(m ? m[2] : misto)} dne ${dne}`;
};
const odstavce = (t) => String(t || '').split(/\n+/).filter((x) => x.trim()).map((x) => `<p>${esc(x)}</p>`).join('');
// Text zapisu s jednoduchym formatovanim: **tucne** a radky zacinajici „- “ jako odrazky.
// V datech zustava obycejny text, takze starsi zapisy funguji beze zmeny.
const tucne = (x) => esc(x).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
const RADEK_ODRAZKY = /^\s*[-•]\s+(.*)$/;
function formatText(t) {
  const out = [];
  let seznam = [];
  const konecSeznamu = () => { if (seznam.length) { out.push(`<ul class="odrazky">${seznam.map((x) => `<li>${tucne(x)}</li>`).join('')}</ul>`); seznam = []; } };
  for (const r of String(t || '').split('\n')) {
    const m = r.match(RADEK_ODRAZKY);
    if (m) seznam.push(m[1]);
    else { konecSeznamu(); if (r.trim()) out.push(`<p>${tucne(r)}</p>`); }
  }
  konecSeznamu();
  return out.join('');
}
// tlacitka nad polem textu zapisu
const fmtLista = (path) => `<span class="fmt-lista noprint"><button type="button" class="fmt" data-act="fmt-tucne" data-pro="${path}" title="Tučné písmo (Ctrl+B)"><b>B</b></button><button type="button" class="fmt" data-act="fmt-odrazka" data-pro="${path}" title="Odrážky (Ctrl+Shift+8)">• odrážky</button></span>`;
function zmenText(el, od, kam, text, vyberOd, vyberDo) {
  el.focus();
  el.setRangeText(text, od, kam, 'end');
  if (vyberOd !== undefined) el.setSelectionRange(vyberOd, vyberDo);
  el.dispatchEvent(new Event('input', { bubbles: true }));
}
function fmtTucne(el) {
  const a = el.selectionStart, b = el.selectionEnd, v = el.value;
  const vyber = v.slice(a, b);
  if (vyber.startsWith('**') && vyber.endsWith('**') && vyber.length >= 4) return zmenText(el, a, b, vyber.slice(2, -2), a, b - 4);
  if (a >= 2 && v.slice(a - 2, a) === '**' && v.slice(b, b + 2) === '**') return zmenText(el, a - 2, b + 2, vyber, a - 2, b - 2);
  zmenText(el, a, b, `**${vyber}**`, a + 2, b + 2);
}
function fmtOdrazka(el) {
  const v = el.value;
  const od = v.lastIndexOf('\n', el.selectionStart - 1) + 1;
  // vyber koncici na zacatku dalsiho radku ten radek nezahrnuje
  const konecVyberu = el.selectionEnd > el.selectionStart && v[el.selectionEnd - 1] === '\n' ? el.selectionEnd - 1 : el.selectionEnd;
  let kam = v.indexOf('\n', Math.max(konecVyberu, od));
  if (kam < 0) kam = v.length;
  const radky = v.slice(od, kam).split('\n');
  const vsechny = radky.filter((r) => r.trim()).every((r) => RADEK_ODRAZKY.test(r));
  const nove = radky.map((r) => {
    if (vsechny) return r.replace(/^\s*[-•]\s+/, '');
    if (RADEK_ODRAZKY.test(r) || (!r.trim() && radky.length > 1)) return r;
    return `- ${r}`;
  }).join('\n');
  zmenText(el, od, kam, nove, od + nove.length, od + nove.length);
}

// Slozeni zasedani podle vzoru obce
const nepritomni = (z) => slozeni(z).filter((c) => !z.pritomni.includes(c.id));
const nazevZasedani = (z) => (z.ustavujici ? 'ustavujícího zasedání' : `${esc(z.cislo)}. zasedání`);
const casHod = (t) => (t ? `${esc(t).replace(':', '.')} hod.` : '');
// Body s vlastnim cislovanim v nazvu (I. …, II) …, 3. …) se v dokumentech znovu necisluji. Vlastni cislo plati,
// kdyz ho maji vsechny body zasedani, nebo kdyz odpovida poradi bodu. Jediny bod, ktery cislem jen zacina
// („5. kvetna – oslavy“), tak mezi cislovanymi body nezustane bez poradi.
const VZOR_CISLA_BODU = /^\s*([IVXLC]+|\d+)[.)]\s/;
const RIMSKE = { I: 1, V: 5, X: 10, L: 50, C: 100 };
function cisloVNazvu(n) {
  const m = VZOR_CISLA_BODU.exec(n || '');
  if (!m) return null;
  if (/^\d/.test(m[1])) return +m[1];
  let s = 0;
  for (let k = 0; k < m[1].length; k++) { const a = RIMSKE[m[1][k]], b = RIMSKE[m[1][k + 1]] || 0; s += a < b ? -a : a; }
  return s;
}
const zasedaniBodu = (bod) => jednou('zasedani-bodu', () => { const m = new Map(); for (const z of db.zasedani) for (const b of z.body) m.set(b, z); return m; }).get(bod);
function vlastniCislo(bod, i) {
  const c = cisloVNazvu(bod.nazev);
  if (c === null) return false;
  if (c === i + 1) return true;
  const z = zasedaniBodu(bod);
  return !z || jednou(`vlastni-cisla-${z.id}`, () => z.body.every((b) => !(b.nazev || '').trim() || VZOR_CISLA_BODU.test(b.nazev)));
}
const nazevBodu = (bod, i) => `${vlastniCislo(bod, i) ? '' : `${i + 1}. `}${esc(bod.nazev)}`;
const programHtml = (z) => `<ul class="program">${z.body.map((b, i) => `<li>${nazevBodu(b, i)}</li>`).join('')}</ul>`;
const hlasovaniText = (b) => `Hlasování: Pro: ${b.pro || 0} &nbsp; Proti: ${b.proti || 0} &nbsp; Zdrželi se: ${b.zdrzel || 0}`;

// Text zahajeni a zaveru, kdyz ho zapisovatel nevyplnil: jen fakta z udaju zasedani
function automatickyText(z, b, i) {
  if (b.rozprava?.trim()) return formatText(b.rozprava);
  if (b.usneseni?.length) return '';
  const nazev = (b.nazev || '').toLowerCase();
  if (i === 0 && nazev.startsWith('zahájení')) {
    const over = [z.overovatel1, z.overovatel2].map((id) => jmeno(id, z)).filter(Boolean);
    const n = pritomniClenove(z).length, uvod = zCisla(pocetClenu(z));
    return `<p>${uvod[0].toUpperCase()}${uvod.slice(1)} členů zastupitelstva obce ${tvar(n, 'je přítomen', 'jsou přítomni', 'je přítomno')} ${kolik(n, 'člen', 'členové', 'členů')}, ${n >= vetsina(z) ? 'zastupitelstvo je usnášeníschopné' : 'zastupitelstvo není usnášeníschopné'}.${over.length ? ` Ověřovateli zápisu byli určeni ${over.map(esc).join(' a ')}.` : ''}${z.zapisovatel ? ` Zápis pořídí ${esc(z.zapisovatel)}.` : ''}</p>`;
  }
  if (i === z.body.length - 1 && nazev.startsWith('závěr') && z.konec) {
    return `<p>Vzhledem k tomu, že program zasedání byl vyčerpán a nikdo již neměl žádné připomínky, dotazy ani návrhy, bylo zasedání ukončeno v ${casHod(z.konec)}</p>`;
  }
  return '';
}

// web = zapis s dolozkou „v. r.“ misto podpisu; verze pro web bez osobnich udaju sklada zasedani-web.js
function dokument(z, typ, web = false) {
  if (jeProWeb(typ)) return dokumentWeb(z, typ);
  const o = db.obec;
  const usn = usneseniZasedani(z);

  if (typ === 'pozvanka') {
    const pozv = typeof deskaPodleZdroje === 'function' ? deskaPodleZdroje('zasedani:' + z.id)[0] : null;
    const vyv = pozv && pozv.vyveseno ? fmt(pozv.vyveseno) : '........................';
    const sej = pozv && pozv.sejmuto ? fmt(pozv.sejmuto) : '........................';
    const elText = !pozv || pozv.elektronicky ? ' i elektronicky' : '';
    return zeSablony('pozvanka', { 'pořadí': z.ustavujici ? 'ustavujícího' : `${z.cislo}.`, místo: z.misto, doba: `${fmt(z.datum)}${z.cas ? ` od ${z.cas} hodin` : ''}`, program: { html: programHtml(z) },
      starosta: starosta(z), 'i elektronicky': elText, 'vyvěšeno': vyv, sejmuto: sej });
  }

  if (typ === 'listina') {
    const radek = (bunky) => `<tr>${bunky.map((x) => `<td style="height:30px;vertical-align:middle">${x}</td>`).join('')}</tr>`;
    const tabulka = (radky) => ({ html: `<table class="doc-table" border="1" cellspacing="0" cellpadding="4" width="100%">
        <tr><th align="left" width="8%">č.</th><th align="left" width="52%">Jméno a příjmení</th><th align="left">Podpis</th></tr>${radky.join('')}</table>` });
    return zeSablony('listina', { 'zasedání': z.ustavujici ? 'ustavujícího zasedání' : `${z.cislo}. zasedání`, 'kdy a kde': `${fmt(z.datum)}${z.cas ? ` od ${z.cas.replace(':', '.')} hod.` : ''}${z.misto ? `, ${z.misto}` : ''}`,
      'tabulka členů': tabulka(slozeni(z).map((c, i) => radek([`${i + 1}.`, esc(c.jmeno), '']))), 'tabulka hostů': tabulka(Array.from({ length: 11 }, (_, i) => radek([`${i + 1}.`, '', '']))) });
  }

  if (typ === 'usneseni') {
    const prijata = usn.filter((u) => hlasovalo(u.b) && schvaleno(u.b, z));
    return `
      <h1>Usnesení</h1>
      <p class="center">z ${nazevZasedani(z)} Zastupitelstva obce ${esc(o.nazev)} konaného dne ${fmt(z.datum)}${z.cas ? ` od ${casHod(z.cas)}` : ''}</p>
      ${prijata.length ? prijata.map((u) => `<h2>Usnesení č. ${u.cislo}</h2>${odstavce(u.b.navrh)}<p>${hlasovaniText(u.b)}</p>`).join('') : '<p>Na zasedání nebylo přijato žádné usnesení.</p>'}
      <div class="podpisy"><div>${esc(jmeno(z.overovatel1, z))}<br>ověřovatel</div><div>${esc(starosta(z))}<br>starosta obce</div></div>`;
  }

  // zapis: obsah podle vzoru obce (Pritomni, Omluveni, Neomluveni, Obcane, Program, Jednani, podpisy)
  const pritomni = slozeni(z).filter((c) => z.pritomni.includes(c.id));
  const omluveni = nepritomni(z).filter((c) => z.omluveni.includes(c.id));
  const neomluveni = nepritomni(z).filter((c) => !z.omluveni.includes(c.id));
  const jmena = (lide) => lide.map((c) => esc(c.jmeno)).join(', ') || '—';
  const jednani = z.body.map((bod, i) => {
    let h = `<h2>${nazevBodu(bod, i)}</h2>${automatickyText(z, bod, i)}`;
    for (const b of bod.usneseni) {
      const c = cisloUsneseni(z, b);
      if (b.nadpis) h += `<p style="margin-top:9pt"><b>${esc(b.nadpis)}</b></p>`;
      h += formatText(b.text);
      if (c) {
        h += `<p style="margin-top:6pt"><b>Návrh usnesení č. ${c}</b></p>${odstavce(b.navrh)}`;
        h += hlasovalo(b)
          ? `<p>${hlasovaniText(b)}<br><b>Usnesení č. ${c} ${schvaleno(b, z) ? 'bylo schváleno' : 'nebylo přijato'}.</b></p>`
          : '<p><i>O návrhu zatím nebylo hlasováno.</i></p>';
      }
    }
    return h;
  }).join('');
  const podpis = (jm, role) => `<div>${esc(jm)}${web && jm ? ' v. r.' : ''}<br>${role}</div>`;
  const pozvZapis = typeof deskaPodleZdroje === 'function' ? deskaPodleZdroje('zasedani:' + z.id)[0] : null;
  const dolozkaZapis = pozvZapis && pozvZapis.vyveseno
    ? `<p style="margin-top:14pt">Informace o konání zasedání byla vyvěšena na úřední desce${pozvZapis.elektronicky ? ' i elektronicky' : ''} dne ${fmt(pozvZapis.vyveseno)}${pozvZapis.sejmuto ? ` a sejmuta dne ${fmt(pozvZapis.sejmuto)}` : ' (dosud nesejmuto)'}.</p>`
    : '<p style="margin-top:14pt">Informace o konání zasedání byla vyvěšena na úřední desce i elektronicky dne: ........................, sejmuta dne: ........................</p>';

  return `
    <h1>Zápis</h1>
    <p class="center">z ${nazevZasedani(z)} Zastupitelstva obce ${esc(o.nazev)}<br>konaného dne ${fmt(z.datum)}${z.cas ? ` od ${casHod(z.cas)}` : ''}${z.misto ? `<br>Místo konání: ${esc(z.misto)}` : ''}</p>
    <table width="100%" cellspacing="0" cellpadding="0" class="zapis-ucast" style="margin-top:14pt">
      <tr><td width="22%" style="vertical-align:top;padding:2pt 0"><b>Přítomni:</b></td><td style="padding:2pt 0">${jmena(pritomni)}</td></tr>
      <tr><td style="vertical-align:top;padding:2pt 0"><b>Omluveni:</b></td><td style="padding:2pt 0">${jmena(omluveni)}</td></tr>
      <tr><td style="vertical-align:top;padding:2pt 0"><b>Neomluveni:</b></td><td style="padding:2pt 0">${jmena(neomluveni)}</td></tr>
      <tr><td style="vertical-align:top;padding:2pt 0"><b>Občané:</b></td><td style="padding:2pt 0">dle prezenční listiny</td></tr>
    </table>
    <h2>Program zasedání:</h2>
    ${programHtml(z)}
    <h2 style="margin-top:20pt;font-size:13pt">Jednání:</h2>
    ${jednani}
    ${dolozkaZapis}
    <p style="margin-top:18pt">Zápis byl vyhotoven dne: ${z.vyhotoveno ? fmt(z.vyhotoveno) : '........................'}<br>Zapisovatel: ${esc(z.zapisovatel) || '........................'}</p>
    <div class="podpisy">${podpis(z.zapisovatel, 'zapisovatel')}${[z.overovatel1, z.overovatel2].map((id) => podpis(jmeno(id, z), 'ověřovatel')).join('')}${podpis(starosta(z), 'starosta obce')}</div>`;
}

const NAZVY = { pozvanka: 'Pozvanka', zapis: 'Zapis', 'zapis-web': 'Zapis-web', usneseni: 'Usneseni', 'usneseni-web': 'Usneseni-web', listina: 'Prezencni-listina' };

// Nahled libovolneho dokumentu: d = { nazev, html, pozn }. Dokument s upravitelnym textem (sablony-dokumentu.js) ma misto html
// d.sablona = klic sablony a d.vytvor = funkci, ktera ho sestavi znovu po uprave textu.
function otevritDokument(d) { d.html ??= d.vytvor(); view = { ...view, dokument: d }; }

// Jednotny vzhled vsech dokumentu: hlavicka se znakem a nazvem obce, paticka s kontakty.
// Tabulky a inline styly jsou zamerne, stejny kod se pouziva pro nahled, tisk i Word.
// Zapis stylu (procenta u sloupcu, linka jako odstavec, margin-top/bottom misto zkratky)
// je zvoleny tak, aby ho stejne prevedl prohlizec, LibreOffice i Word.
const linkaDokumentu = (tloustka, barva, nad, pod) => `<p class="linka" style="border-bottom:${tloustka} solid ${barva};margin-top:${nad};margin-bottom:${pod};margin-left:0;font-size:2pt;line-height:2pt">&nbsp;</p>`;

function hlavickaDokumentu() {
  const o = db.obec;
  return `<table class="hlavicka" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse"><tr>
    <td width="10%" style="padding:0;vertical-align:middle"><img src="znak.png" width="50" height="63" alt="Znak obce ${esc(o.nazev)}"></td>
    <td width="90%" style="padding:0;vertical-align:middle"><p style="margin:0;font-size:20pt;font-weight:bold;line-height:1.15">${esc(nazevObceCely())}</p><p style="margin:0;font-size:9.5pt;color:#6b655f">${esc(o.adresa)}</p></td>
  </tr></table>${linkaDokumentu('2.25pt', barvaDokumentu(), '4pt', '18pt')}`;
}
const patickaCasti = () => {
  const o = db.obec;
  return [nazevObceCely(), o.ic && `IČ ${o.ic}`, o.ds && `datová schránka ${o.ds}`, o.email, o.telefon && `tel. ${o.telefon}`, o.web, o.ucetVZapati && o.ucet && `č. ú. ${o.ucet}`].filter(Boolean);
};
// zapati stranky jako prosty text (pro PDF) a jako blok s linkou (pro nahled a tisk)
const patickaText = () => patickaCasti().join('  ·  ');
function patickaDokumentu(nad = '6pt') {
  return `${linkaDokumentu('0.75pt', '#b9b3ab', nad, '6pt')}<p class="paticka" style="margin:0;font-size:8.5pt;color:#6b655f">${patickaCasti().map(esc).join(' &nbsp;·&nbsp; ')}</p>`;
}

// Verze pro uredni desku: misto mista pro vlastnorucni podpis jmeno s dolozkou „v. r.“ a vyplnene datum dokumentu.
// Podepsany original musi existovat a zustava zalozeny na urade.
function verzeVr(html, datumDok) {
  const tmp = document.createElement('div');
  tmp.innerHTML = html;
  tmp.querySelectorAll('.podpisy > div').forEach((el) => {
    const [jm, ...zbytek] = el.innerHTML.split(/<br\s*\/?>/i);
    if (jm.trim() && zbytek.length && !/v\.\s*r\.\s*$/.test(jm)) el.innerHTML = [`${jm.trim()} v. r.`, ...zbytek].join('<br>');
    el.classList.add('vr');
  });
  if (datumDok) for (const p of tmp.querySelectorAll('p')) {
    if (/^\s*(Ve?|Na)\s.*\sdne\s\.{6,}\s*$/.test(p.textContent)) { p.textContent = p.textContent.replace(/\.{6,}\s*$/, fmt(datumDok)); break; }
  }
  return tmp.innerHTML;
}
const htmlDokumentu = (d) => (d.vr ? verzeVr(d.html, d.vrDatum) : d.html);

async function ulozitPdf(d, btn) {
  const popis = btn.textContent;
  btn.textContent = 'Připravuji…'; btn.disabled = true;
  try {
    const r = await fetch('/api/dokument-pdf', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(d.slavnostni ? { html: `<html><head><meta charset="utf-8"><style>@page{size:A4;margin:0}html,body{margin:0;padding:0}</style></head><body>${d.html}</body></html>`, slavnostni: true }
        : { html: htmlProExport(htmlDokumentu(d)), zapati: patickaText(), sirka: !!d.sirka }) });
    if (!r.ok) throw new Error(await r.text());
    ulozitSoubor(await r.blob(), `${d.nazev}${d.vr ? '-uredni-deska' : ''}.pdf`);
  } catch (e) { alert('PDF se nepodařilo vytvořit. ' + e.message); }
  btn.textContent = popis; btn.disabled = false;
}

// slavnostni list (slavnostni.js): cely list A4 bez uredni hlavicky a zapati
function vDokumentSlavnostni(d) {
  return `<div class="between noprint" style="margin-bottom:16px"><button class="btn" data-act="dok-zpet">← Zpět</button>
    <span><button class="btn" data-act="tisk">Tisk</button> <button class="btn primary" data-act="dok-pdf">Uložit PDF</button></span></div>
    <p class="muted noprint">Tiskněte bez okrajů a bez záhlaví a zápatí prohlížeče; nejjistější je uložit PDF a tisknout z něj ve skutečné velikosti.</p>
    <div class="doc-preview slavnostni" id="doc"><div id="doc-telo">${d.html}</div></div>`;
}

function vDokument(d) {
  if (d.uprava) return vUpravaTextu(d);
  if (d.slavnostni) return vDokumentSlavnostni(d);
  const jdeNaWeb = !!(d.zasedaniId && ['pozvanka', 'usneseni-web', 'zapis-web'].includes(d.typ) && maWebDesku());
  // zapis a usneseni jdou na web jen pres verzi, ve ktere uzivatel zkontroloval osobni udaje
  const web = d.zasedaniId && jeProWeb(d.typ), sWebem = d.zasedaniId && ['zapis', 'usneseni'].includes(d.typ);
  return `<div class="between noprint" style="margin-bottom:16px"><button class="btn" data-act="dok-zpet">← Zpět</button>
    <span>${d.sablona ? '<button class="btn" data-act="sabd-upravit">Upravit text</button> ' : ''}${d.sanonRok || (web && !webOvereno(d)) ? '' : `${jdeNaWeb ? `<button class="btn" data-act="wd-dok-otevrit">${d.typ === 'pozvanka' ? 'Vyvěsit na úřední desku' : 'Vyvěsit na web'}</button> ` : ''}${sWebem ? `<button class="btn" data-act="dokument" data-typ="${d.typ}-web">Verze pro web</button>` : `<button class="btn" data-act="dok-kopirovat" title="Zkopíruje text bez hlavičky do schránky pro vložení do redakčního systému webu">Kopírovat text pro web</button>`}
      <button class="btn" data-act="word">Stáhnout pro Word</button> <button class="btn" data-act="tisk">Tisk</button> <button class="btn primary" data-act="dok-pdf">Uložit PDF</button>`}</span></div>
    ${web ? vWebKontrola(d) : ''}
    ${jdeNaWeb && !(web && !webOvereno(d)) ? vDeskaWebDokFormular(d) : ''}
    ${typeof vSanonLista === 'function' ? vSanonLista(d) : ''}
    ${d.deska ? `<div class="noprint dok-vr"><label class="inline" style="margin:0"><input type="checkbox" id="dok-vr" ${d.vr ? 'checked' : ''}> Verze pro úřední desku (jméno s „v. r.“ místo podpisu)</label>
      ${d.vr ? `<label class="inline" style="margin:0">Datum dokumentu <input type="date" id="dok-vr-datum" value="${esc(d.vrDatum || '')}" style="width:auto;margin:0"></label>` : ''}</div>
      ${d.vr ? '<p class="muted noprint">Doložka „v. r.“ znamená, že originál je vlastnoručně podepsaný. Nejdřív proto vytiskněte a nechte podepsat běžnou verzi a založte ji; datum uveďte stejné jako na originálu.</p>' : ''}` : ''}
    ${d.pozn ? `<p class="muted noprint">${esc(d.pozn)}</p>` : ''}
    <div class="doc-a4-obal ${d.sirka ? 'sirka' : ''}" id="doc">
      <div class="noprint doc-a4-info" id="doc-a4-info"></div>
      <div id="doc-telo">${web && !webOvereno(d) ? webNahled(d.html) : htmlDokumentu(d)}</div>
    </div>`;
}

// Rozdeli nahled dokumentu v #doc-telo na jednotlive listy formatu A4 (210x297 mm, resp. 297x210 mm na sirku).
// Respektuje explicitni zlomy stranek (nove c. j. v sanonu, jednotlive kapitoly) a dlouhe tabulky deli po radcich s opakovanim hlavicky.
function strankovatNahledA4(d) {
  const obal = document.getElementById('doc');
  const telo = document.getElementById('doc-telo');
  if (!obal || !telo || d.slavnostni) return;

  const sirka = !!d.sirka;
  const maxObsahVyska = sirka ? 615 : 925;
  const jeZlom = (el) => {
    if (!el || el.nodeType !== 1) return false;
    const st = (el.getAttribute('style') || '').replace(/\s+/g, '').toLowerCase();
    return st.includes('page-break-before:always') || st.includes('break-before:page') || el.classList.contains('nova-strana') || el.classList.contains('kapitola');
  };

  // Ziskame seznam prirozenych bloku (obalove divy se zlomem rozbalime jen pokud jsou vyssi nez 1 strana)
  const puvodni = [...telo.childNodes].filter((n) => n.nodeType === 1 || (n.nodeType === 3 && n.textContent.trim()));
  telo.innerHTML = '';

  const listy = [];
  const novyList = (sHlavickou) => {
    const list = document.createElement('div');
    list.className = `doc-preview a4-list${sirka ? ' sirka' : ''}`;
    list.innerHTML = `<div class="a4-telo">${sHlavickou ? `<div class="a4-hlavicka">${hlavickaDokumentu()}</div>` : ''}<div class="a4-obsah"></div></div>
      <div class="doc-paticka a4-paticka"><span>${patickaDokumentu()}</span><span class="a4-cislo"></span></div>`;
    telo.appendChild(list);
    listy.push(list);
    return list;
  };

  let aktList = novyList(true);
  const obsahOf = (l) => l.querySelector('.a4-obsah');
  const vyskaListu = (l) => (l.querySelector('.a4-hlavicka')?.offsetHeight || 0) + (l.querySelector('.a4-obsah')?.scrollHeight || 0);
  const maObsah = (l) => obsahOf(l).childNodes.length > 0;

  const pridejTabulkuPoRadcich = (tab, zlom, sHlav) => {
    const radky = [...tab.querySelectorAll(':scope > tbody > tr, :scope > thead > tr, :scope > tr')];
    if (radky.length <= 2) {
      if ((zlom || vyskaListu(aktList) > maxObsahVyska) && maObsah(aktList)) aktList = novyList(sHlav);
      obsahOf(aktList).appendChild(tab);
      return;
    }
    const prvniJeHlav = !!radky[0].querySelector('th');
    const hlavRadek = prvniJeHlav ? radky[0] : null;
    const datove = prvniJeHlav ? radky.slice(1) : radky;

    const klonTab = () => {
      const t = tab.cloneNode(false);
      const sloupce = tab.querySelector(':scope > colgroup');
      if (sloupce) t.appendChild(sloupce.cloneNode(true)); // sirky sloupcu plati na kazdem listu
      const tb = document.createElement('tbody');
      if (hlavRadek) tb.appendChild(hlavRadek.cloneNode(true));
      t.appendChild(tb);
      return t;
    };

    if (zlom && maObsah(aktList)) aktList = novyList(sHlav);
    let aktTab = klonTab();
    obsahOf(aktList).appendChild(aktTab);

    for (const r of datove) {
      aktTab.querySelector('tbody').appendChild(r);
      if (vyskaListu(aktList) > maxObsahVyska) {
        const pocetRadku = aktTab.querySelector('tbody').children.length;
        // pokud je na strance uz neco jineho pred tabulkou nebo vic radku v tabulce, presuneme radek na novy list
        if (pocetRadku > (hlavRadek ? 2 : 1) || obsahOf(aktList).children.length > 1) {
          aktTab.querySelector('tbody').removeChild(r);
          if (aktTab.querySelector('tbody').children.length <= (hlavRadek ? 1 : 0)) aktTab.remove();
          aktList = novyList(false);
          aktTab = klonTab();
          obsahOf(aktList).appendChild(aktTab);
          aktTab.querySelector('tbody').appendChild(r);
        }
      }
    }
  };

  const pridejUzel = (uzel, vynutZlom, sHlav) => {
    const zlom = vynutZlom || jeZlom(uzel);
    const chceHlav = sHlav || (uzel.nodeType === 1 && uzel.dataset && uzel.dataset.hlavicka === '1');
    if (zlom && maObsah(aktList)) aktList = novyList(chceHlav);
    // Odstranime zlom z vlozeneho obalu: jinak @media print zalomi stranku HNED za .a4-hlavicka a vznikne prazdna stranka
    if (uzel.nodeType === 1) {
      if (uzel.style && (uzel.style.pageBreakBefore || uzel.style.breakBefore)) {
        uzel.style.pageBreakBefore = '';
        uzel.style.breakBefore = '';
      }
      if (uzel.classList) {
        uzel.classList.remove('kapitola', 'nova-strana');
      }
    }

    const cil = obsahOf(aktList);
    cil.appendChild(uzel);
    if (vyskaListu(aktList) <= maxObsahVyska) return;

    // Uzel pretekl list A4
    cil.removeChild(uzel);

    // Pokud je to obalovy div (napr. kapitola nebo sekce v sanonu) s vice detmi, rozlozime ho po detech
    if (uzel.nodeType === 1 && uzel.tagName === 'DIV' && uzel.children.length > 1 && !uzel.classList.contains('podpisy')) {
      const deti = [...uzel.childNodes].filter((n) => n.nodeType === 1 || (n.nodeType === 3 && n.textContent.trim()));
      deti.forEach((dite, idx) => pridejUzel(dite, idx === 0 ? false : false, false));
      return;
    }

    // Pokud je to dlouha tabulka, rozdelime ji po radcich s opakovanim hlavicky
    if (uzel.nodeType === 1 && uzel.tagName === 'TABLE') {
      pridejTabulkuPoRadcich(uzel, false, false);
      return;
    }

    // Pokud na aktualnim listu neco je, presuneme uzel na novy list (vcetne pripadneho osireleho nadpisu h2/h3)
    if (maObsah(aktList)) {
      const posl = cil.lastElementChild;
      const osirely = posl && /^H[1-3]$/.test(posl.tagName) && cil.children.length > 1 ? posl : null;
      if (osirely) cil.removeChild(osirely);
      aktList = novyList(chceHlav);
      if (osirely) obsahOf(aktList).appendChild(osirely);
      obsahOf(aktList).appendChild(uzel);
    } else {
      cil.appendChild(uzel);
    }
  };

  for (const n of puvodni) pridejUzel(n, false, false);

  const celkem = listy.length;
  listy.forEach((l, i) => {
    l.dataset.strana = String(i + 1);
    const c = l.querySelector('.a4-cislo');
    if (c) c.textContent = `Strana ${i + 1} / ${celkem}`;
  });
  const info = document.getElementById('doc-a4-info');
  if (info) info.textContent = `Náhled listů A4 (${sirka ? 'na šířku' : 'na výšku'}) · celkem ${kolik(celkem, 'strana', 'strany', 'stran')}`;
}

const DOC_CSS = '@page{margin:2cm}body,p,td,th,li,h1,h2{font-family:"Segoe UI",Calibri,Arial,sans-serif}body{font-size:11pt;line-height:1.5;color:#000}h1{font-size:19pt;font-weight:bold;margin-top:0;margin-bottom:4pt;margin-left:0}h2{font-size:12pt;font-weight:bold;margin-top:16pt;margin-bottom:4pt;margin-left:0;page-break-after:avoid;break-after:avoid}p{margin-top:5pt;margin-bottom:5pt;margin-left:0}p.center{color:#444}table.doc-table{border-collapse:collapse;font-size:10pt}thead{display:table-header-group}.kapitola,.nova-strana{page-break-before:always;break-before:page}ul.odrazky{margin-top:3pt;margin-bottom:5pt}ul.odrazky li{margin-top:1pt;margin-bottom:1pt}';
const base64Radky = (bin) => btoa(bin).replace(/(.{76})/g, '$1\r\n');
// Word otevre "webovou stranku v jednom souboru" (MHT) i s vlozenym obrazkem znaku.
function sestavMht(html, pngBin) {
  const B = '----=_Obecni_agenda_dokument';
  return ['MIME-Version: 1.0', `Content-Type: multipart/related; boundary="${B}"; type="text/html"`, '',
    `--${B}`, 'Content-Type: text/html; charset="utf-8"', 'Content-Transfer-Encoding: base64', 'Content-Location: file:///C:/dokument/dokument.htm', '',
    base64Radky(unescape(encodeURIComponent(html))), '',
    `--${B}`, 'Content-Type: image/png', 'Content-Transfer-Encoding: base64', 'Content-Location: file:///C:/dokument/znak.png', '',
    base64Radky(pngBin), '', `--${B}--`, ''].join('\r\n');
}

function ulozitSoubor(blob, nazev) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = nazev;
  a.click();
  URL.revokeObjectURL(a.href);
}

// Nejdriv skutecny .docx (prevod pres LibreOffice na serveru), jinak .doc pro Word.
// Uplny dokument (hlavicka, telo, paticka) jako samostatne HTML pro prevod do .docx nebo PDF.
function htmlProExport(teloHtml, zapatiVTextu) {
  const tmp = document.createElement('div');
  // pro Word se zapati vklada jako zapati stranky (LibreOffice pozna blok s title="footer"); pro PDF ho doplni server
  tmp.innerHTML = hlavickaDokumentu() + teloHtml + (zapatiVTextu ? `<div title="footer">${patickaDokumentu('0pt')}</div>` : '');
  // textove editory neumi flexbox, podpisy prevedeme na tabulku
  // jediny podpis vpravo (prazdne misto vlevo) stoji u praveho okraje: uzky sloupec misto poloviny sirky
  tmp.querySelectorAll('.podpisy').forEach((p) => {
    const vpravo = p.children.length === 2 && p.children[0].tagName === 'SPAN';
    const cells = [...p.children].map((x, i) => `<td${vpravo ? ` width="${i ? 38 : 62}%"` : ''} style="text-align:center;padding:${x.classList.contains('vr') ? 16 : 50}px ${vpravo && i ? 0 : 10}px 0 10px">${x.tagName === 'DIV' ? (x.classList.contains('vr') ? '' : '.............................<br>') + x.innerHTML : ''}</td>`).join('');
    p.outerHTML = `<table width="100%"><tr>${cells}</tr></table>`;
  });
  return `<html><head><meta charset="utf-8"><style>${DOC_CSS}</style></head><body>${tmp.innerHTML}</body></html>`;
}

async function stahnoutWord(d, btn) {
  const html = htmlProExport(htmlDokumentu(d), true);
  const popis = btn.textContent;
  btn.textContent = 'Připravuji…'; btn.disabled = true;
  try {
    const r = await fetch('/api/export-docx', { method: 'POST', headers: { 'Content-Type': 'text/html' }, body: html });
    if (!r.ok) throw new Error(await r.text());
    ulozitSoubor(await r.blob(), `${d.nazev}.docx`);
  } catch (e) {
    const buf = new Uint8Array(await (await fetch('znak.png')).arrayBuffer());
    let png = '';
    for (const bajt of buf) png += String.fromCharCode(bajt);
    ulozitSoubor(new Blob([sestavMht(html, png)], { type: 'application/msword' }), `${d.nazev}.doc`);
  }
  btn.textContent = popis; btn.disabled = false;
}

// Do schranky jde formatovany i prosty text; redakcni system si vezme, co umi.
async function kopirovatProWeb(btn) {
  const el = document.createElement('div');
  el.innerHTML = view.dokument ? htmlDokumentu(view.dokument) : ($('#doc-telo')?.innerHTML || '');
  try {
    await navigator.clipboard.write([new ClipboardItem({
      'text/html': new Blob([el.innerHTML], { type: 'text/html' }),
      'text/plain': new Blob([el.textContent || ''], { type: 'text/plain' }),
    })]);
    btn.textContent = 'Zkopírováno ✓';
  } catch (e) {
    try { await navigator.clipboard.writeText(el.innerText); btn.textContent = 'Zkopírováno ✓'; }
    catch (e2) { btn.textContent = 'Kopírování selhalo'; }
  }
  setTimeout(() => { btn.textContent = 'Kopírovat text pro web'; }, 2000);
}

// Starsi data doplni o nove casti (kalendar, poplatky).
function doplnitData() {
  // udaje obce a vychozi hodnoty, ktere na nich zavisi (obec.js)
  doplnitObec();
  for (const p of db.poplatky.poplatnici) p.mesice ??= {};
  for (const z of db.zasedani) {
    z.omluveni ??= []; z.soubory ??= []; z.konec ??= ''; z.vyhotoveno ??= '';
    for (const b of (z.body || [])) { b.prilohy ??= []; b.spisy ??= []; }
  }
  migrujBody();
  db.posta ??= { zkratka: '', zaznamy: [] };
  db.email ??= { zpravy: [] };
  db.email2 ??= { zpravy: [] }; // druha e-mailova schranka obce
  db.datovka ??= { zpravy: [] };
  migrujPostu();
  doplnitProjekty();
  for (const dopln of DOPLNKY_DAT) dopln();
  if (!(db.verze >= 3) && db.verze >= 2) {
    // oprava: neuvolneny mistostarosta male obce oznameni o stretu zajmu nepodava
    const oprava = {
      t9: ['Zapsat starostu do Centrálního registru oznámení', 'Obec jako podpůrný orgán zapisuje starostu do 15 dnů od zahájení výkonu funkce (zvolen 9. 11. 2026). Neuvolněného místostarosty se to netýká.'],
      t10: ['Vstupní oznámení o střetu zájmů (starosta)', 'Do 30 dnů ode dne zápisu do registru. Datum upravte podle skutečného dne zápisu. Neuvolněný místostarosta oznámení nepodává.'],
      t11: ['Průběžné oznámení o střetu zájmů za rok 2026 (starosta)', 'Podává se každý rok do 30. 6. za předchozí kalendářní rok.'],
    };
    for (const t of db.terminy) if (oprava[t.id]) [t.nazev, t.popis] = oprava[t.id];
    db.verze = 3;
  }
  if (!(db.verze >= 2)) {
    const mapa = { t1: 'rozpocet', t2: 'inventarizace', t3: 'vyhlasky-poplatky', t4: 'rozpocet', t5: 'inventarizace', t6: 'vyrocni-zprava-106', t7: 'prezkum', t8: 'zaverecny-ucet' };
    for (const t of db.terminy) if (!t.navod && mapa[t.id]) t.navod = mapa[t.id];
    const nove = [
      { id: 't9', nazev: 'Zapsat starostu do Centrálního registru oznámení', datum: '2026-11-24', popis: 'Obec jako podpůrný orgán zapisuje starostu do 15 dnů od zahájení výkonu funkce (zvolen 9. 11. 2026). Neuvolněného místostarosty se to netýká.', navod: 'stret-zajmu', hotovo: false },
      { id: 't10', nazev: 'Vstupní oznámení o střetu zájmů (starosta)', datum: '2026-12-24', popis: 'Do 30 dnů ode dne zápisu do registru. Datum upravte podle skutečného dne zápisu.', navod: 'stret-zajmu', hotovo: false },
      { id: 't11', nazev: 'Průběžné oznámení o střetu zájmů za rok 2026 (starosta)', datum: '2027-06-30', popis: 'Podává se každý rok do 30. 6. za předchozí kalendářní rok.', navod: 'stret-zajmu', hotovo: false },
      { id: 't12', nazev: 'Ověřit vyhlášky obce ve Sbírce právních předpisů', datum: '2026-12-01', popis: 'Zkontrolovat na sbirkapp.gov.cz, že jsou zveřejněny OZV č. 3/2019, 1/2021 a 2/2021.', navod: 'vyhlasky-poplatky', hotovo: false },
    ];
    for (const t of nove) if (!db.terminy.some((x) => x.id === t.id)) db.terminy.push(t);
    db.verze = 3;
  }
}

// ---------- kontrola poskozenych znaku ----------
// Verze do 1.6.1 mohly pri ukladani vetsiho souboru dat poskodit znak s diakritikou; v textu po nem zustal znak � (U+FFFD).
// Kontrola takove texty najde, puvodni zneni zkusi vratit z dennich kopii dat a zbytek vypise k rucni oprave.
const VADNY_ZNAK = '\ufffd';
const OBLASTI_DAT = { obec: 'Obec', zastupitele: 'Zastupitelstvo', zasedani: 'Zasedání', terminy: 'Termíny', udalosti: 'Kalendář', poplatky: 'Poplatky', posta: 'Pošta a spisy',
  email: 'Zprávy, e-mail', email2: 'Zprávy, druhý e-mail', datovka: 'Zprávy, datovka', projekty: 'Projekty', deska: 'Úřední deska', smlouvy: 'Smlouvy', majetek: 'Majetek', rozpocet: 'Rozpočet', odmeny: 'Odměny', slavnostni: 'Slavnostní listy' };
function poskozeneZnaky() {
  // prochazi se cela data pri kazdem zobrazeni prehledu: cesta se proto sklada jen u nalezeneho textu
  const out = [], cesta = [];
  const projdi = (o) => {
    if (typeof o === 'string') { if (o.includes(VADNY_ZNAK)) out.push({ cesta: [...cesta], text: o }); return; }
    if (!o || typeof o !== 'object') return;
    for (const k of Object.keys(o)) { cesta.push(k); projdi(o[k]); cesta.pop(); }
  };
  projdi(db);
  return out;
}
let znakyHlaska = '';
function vZnaky() {
  const vadne = poskozeneZnaky();
  const misto = (c) => {
    const z = c[0] === 'zasedani' && db.zasedani[c[1]];
    if (z) return `<a href="#" data-act="otevrit" data-id="${z.id}">Zasedání č. ${esc(z.cislo)}/${rok(z.datum)}</a>`;
    return esc(OBLASTI_DAT[c[0]] || c[0]);
  };
  const uryvek = (t) => {
    const m = /\ufffd+/.exec(t), i = m.index, k = i + m[0].length;
    return `${i > 40 ? '…' : ''}${esc(t.slice(Math.max(0, i - 40), i))}<b style="color:var(--red)">${m[0]}</b>${esc(t.slice(k, k + 40))}${t.length > k + 40 ? '…' : ''}`;
  };
  return `<div class="between"><button class="btn" data-act="znaky-zpet">← Přehled</button></div>
    <h1 style="margin-top:14px">Poškozené znaky v datech</h1>
    <p style="max-width:720px">Starší verze aplikace (do 1.6.1) mohla při ukládání většího souboru dat poškodit písmeno s diakritikou. V textu po něm zůstal znak <b>�</b>. Chyba je opravená a nové poškození už nevzniká; tady je přehled textů, kde znak zůstal.</p>
    ${znakyHlaska ? `<p class="hlaska">${esc(znakyHlaska)}</p>` : ''}
    ${vadne.length ? `<p><button class="btn primary" data-act="znaky-opravit">Opravit z denních kopií dat</button> <span class="muted" style="margin-left:8px">Vrátí původní znění tam, kde ho najde v dřívějších kopiích. Ostatní texty zůstanou beze změny.</span></p>
    <div class="card"><h2>Texty k opravě (${vadne.length})</h2><table><tr><th>Kde</th><th>Text</th></tr>
      ${vadne.slice(0, 200).map((v) => `<tr><td style="white-space:nowrap">${misto(v.cesta)}</td><td>${uryvek(v.text)}</td></tr>`).join('')}</table>
      ${vadne.length > 200 ? `<p class="muted">a dalších ${vadne.length - 200}</p>` : ''}
      <p class="muted">Co nejde opravit z kopií, opravte ručně přímo na místě: text najdete podle úryvku. Seznamy zpráv se opraví samy při příštím načtení zpráv ze schránky.</p></div>`
      : '<p><span class="tag ok">v datech není žádný poškozený znak</span></p>'}`;
}
async function opravitZnaky() {
  const vadne = poskozeneZnaky();
  const opravy = await api('/api/oprava-znaku', { texty: [...new Set(vadne.map((v) => v.text))] });
  let opraveno = 0;
  const projdi = (o) => {
    if (!o || typeof o !== 'object') return;
    for (const [k, v] of Object.entries(o)) {
      if (typeof v === 'string') { if (Object.hasOwn(opravy, v) && typeof opravy[v] === 'string') { o[k] = opravy[v]; opraveno += 1; } } else projdi(v);
    }
  };
  projdi(db);
  if (opraveno) ulozit();
  const zbyva = poskozeneZnaky().length;
  return `Opraveno ${opraveno} ${zCisla(vadne.length)} ${tvar(vadne.length, 'textu', 'textů', 'textů')}.${zbyva ? ` Zbývá ${zbyva}: původní znění v kopiích není, opravte je ručně.` : ' Data jsou v pořádku.'}`;
}

// ---------- pohyb ----------
// Obsah se jemne objevi jen pri prechodu na jinou „stranku“ (zalozka, detail, nahled dokumentu, hledani).
// Prekresleni teze stranky (psani, zaskrtnuti, filtr) zustava bez pohybu. Klic stranky se sklada z techto casti pohledu:
const CASTI_STRANKY = ['tab', 'id', 'scenar', 'pv', 'kal', 'zid', 'prid', 'navod', 'ukon', 'znaky'];
const klicStranky = () => (view.dokument ? 'dokument' : view.hledat ? 'hledani' : CASTI_STRANKY.map((k) => view[k] || '').join('|'));
let strankaMinule = null, strankaSeMeni = false;
// Prvek, ktery se na strance nove objevi (otevrena polozka, panel, nabidka, jina zprava ve ctecce), dostane tridu a objevi
// se plynule. Pozna se podle klice ve sve skupine: stejny klic jako pri minulem vykresleni = prvek uz na strance byl
// a nehybe se. Pri prechodu na jinou stranku se objevuje cely obsah najednou, jednotlive prvky uz ne.
let objeveneMinule = new Map(), objeveneTed = new Map();
function objeveni(skupina, klic = 1, trida = 'objevit') {
  objeveneTed.set(skupina, klic);
  return !strankaSeMeni && objeveneMinule.get(skupina) !== klic ? trida : '';
}

// ---------- vykresleni a udalosti ----------
// Navigace se sestavi jednou. Pri prekresleni se jen prepne aktivni zalozka a cervena znacka k ni plynule prejede.
let navZalozka = null;
let navPosledniKlic = '';
function aktualizujOdznakyMenu() {
  if (!db) return;
  const nastav = (tab, pocet, titul, barva = '') => {
    const btn = document.querySelector(`#nav button[data-tab="${tab}"]`);
    if (!btn) return;
    let od = btn.querySelector('.nav-odznak');
    if (!pocet) { if (od) od.remove(); return; }
    if (!od) { od = document.createElement('span'); od.className = 'nav-odznak'; btn.appendChild(od); }
    od.textContent = pocet > 99 ? '99+' : String(pocet);
    od.title = titul;
    od.style.background = barva; od.style.color = barva ? 'var(--on-ink)' : '';
  };
  const kSejmuti = (db.deska?.zaznamy || []).filter((z) => !z.sejmuto && z.vyveseno && typeof deskaNejdrive === 'function' && deskaNejdrive(z) && dnes() >= deskaNejdrive(z)).length;
  nastav('deska', kSejmuti, `${kolik(kSejmuti, 'dokument lze', 'dokumenty lze', 'dokumentů lze')} sejmout`, 'var(--amber)');
  const ukolyPo = jednou('nav-ukoly-po', () => vsechnaUsneseni().filter((u) => u.b.ukol?.trim() && !u.b.splneno && hlasovalo(u.b) && schvaleno(u.b, u.z) && u.b.ukolTermin && dniDo(u.b.ukolTermin) < 0).length);
  nastav('usneseni', ukolyPo, `${kolik(ukolyPo, 'úkol po termínu', 'úkoly po termínu', 'úkolů po termínu')}`);
}
// podklad aktivni zalozky presne pod jejim tlacitkem; vyska radku zavisi na vysce okna, proto i pri zmene velikosti
function umistiZnacku() {
  const aktivni = $('#nav button.on'), znacka = $('#nav-znacka');
  if (!aktivni || !znacka) return;
  znacka.style.transform = `translateY(${aktivni.offsetTop}px)`;
  znacka.style.height = `${aktivni.offsetHeight}px`;
}
new ResizeObserver(umistiZnacku).observe($('#nav'));

function vykresliNavigaci() {
  const nav = $('#nav');
  const polozky = typeof viditelneZalozky === 'function' ? viditelneZalozky() : TABS;
  const klic = polozky.map(([k]) => k).join(',');
  if (!nav.firstChild || klic !== navPosledniKlic) {
    const nadpis = (i) => {
      const s = skupinaZalozky(polozky[i][0]);
      return i && skupinaZalozky(polozky[i - 1][0]) === s ? '' : `<span class="nav-skupina">${SKUPINY_ZALOZEK[s][0]}</span>`;
    };
    nav.innerHTML = `${polozky.map(([k, n, ico], i) => `${nadpis(i)}<button data-tab="${k}"><svg viewBox="0 0 24 24" aria-hidden="true">${ico}</svg>${n}</button>`).join('')}<i id="nav-znacka" aria-hidden="true"></i>`;
    navPosledniKlic = klic;
    navZalozka = null;
  }
  if (typeof pripojPresunNavigace === 'function') pripojPresunNavigace();
  if (typeof aktualizujOdznakyMenu === 'function') aktualizujOdznakyMenu();
  if (navZalozka === view.tab) return;
  let aktivni = null;
  for (const b of nav.querySelectorAll('button')) {
    const on = b.dataset.tab === view.tab;
    b.classList.toggle('on', on);
    if (on) { b.setAttribute('aria-current', 'page'); aktivni = b; } else b.removeAttribute('aria-current');
  }
  const znacka = $('#nav-znacka');
  if (aktivni) {
    umistiZnacku();
    aktivni.scrollIntoView({ block: 'nearest' });
    // prvni umisteni je bez pohybu, dalsi uz znacka prejizdi
    if (!znacka.classList.contains('ziva')) { void znacka.offsetWidth; znacka.classList.add('ziva'); }
  }
  znacka.classList.toggle('videt', !!aktivni);
  navZalozka = view.tab;
}

// Pole formulare, ktera nejsou navazana na data (maji jen id), drzi rozepsany text jen v okne. Prekresleni, ktere
// nevyvolal klik na tlacitko (dobehla prace na pozadi, zmenilo se jine pole), jim proto vraci, co do nich uzivatel
// napsal; drive o text prisel. Vraci se jen tam, kde nove vykresleny formular nabizi stejnou vychozi hodnotu jako
// predtim: kde ji aplikace sama zmenila, plati nova. Po kliku na tlacitko se formular vykresli cisty jako dosud.
let vAkci = false;
const vychoziPole = (el) => (el.tagName === 'SELECT' ? ([...el.options].find((o) => o.defaultSelected) || el.options[0] || {}).value ?? '' : el.defaultValue);
function sejmiRozepsane() {
  const pole = new Map();
  for (const el of document.querySelectorAll('#app input[id], #app textarea[id], #app select[id]')) {
    if (el.dataset.path || el.type === 'file' || el.type === 'password') continue;
    if (el.type === 'checkbox' || el.type === 'radio') { if (el.checked !== el.defaultChecked) pole.set(el.id, { z: el.checked, vz: el.defaultChecked }); }
    else if (el.value !== vychoziPole(el)) pole.set(el.id, { h: el.value, vh: vychoziPole(el) });
  }
  return pole;
}
function vratRozepsane(pole) {
  for (const [id, v] of pole) {
    const el = document.getElementById(id);
    if (!el || el.dataset.path) continue;
    if ('z' in v) { if (el.defaultChecked === v.vz) el.checked = v.z; } else if (vychoziPole(el) === v.vh) el.value = v.h;
  }
}

function render() {
  cekaPrekresleni = false;
  // pole, ve kterem je kurzor, zustane po prekresleni aktivni (pozna se podle cesty v datech nebo podle id)
  const akt = document.activeElement;
  const fokus = akt && akt !== document.body && $('#app').contains(akt) && (akt.dataset.path || akt.id) ? { path: akt.dataset.path, id: akt.id, od: null, kam: null } : null;
  if (fokus) { try { fokus.od = akt.selectionStart; fokus.kam = akt.selectionEnd; } catch (e) { /* pole bez textoveho kurzoru */ } }
  const jmeno = db.obec.nazev || 'Vaše obec';
  if ($('#obec-nazev').textContent !== jmeno) $('#obec-nazev').textContent = jmeno;
  pouzijBarvy();
  const titulek = (db.obec.nazev ? `${db.obec.nazev} – obecní agenda` : 'Obecní agenda') + (document.documentElement.dataset.vyvoj ? ' – VÝVOJ' : '');
  if (document.title !== titulek) document.title = titulek;
  vykresliNavigaci();
  const z = view.id ? db.zasedani.find((x) => x.id === view.id) : null;
  let html;
  // pole hledani je mimo prekreslovanou cast; text se do nej vraci jen tehdy, kdyz v nem uzivatel prave nepise
  if ($('#hledat') !== document.activeElement) $('#hledat').value = view.hledat || '';
  objeveneTed = new Map();
  strankaSeMeni = klicStranky() !== strankaMinule;
  pametVykresleni = new Map();
  try {
    if (view.dokument) html = vDokument(view.dokument);
    else if (view.hledat) html = vHledani();
    else if (view.tab === 'kalendar') html = vKalendar();
    else if (view.tab === 'poplatky') html = vPoplatky();
    else if (view.tab === 'navody') html = vNavody();
    else if (view.tab === 'posta') html = vPosta();
    else if (view.tab === 'spisy') html = vSpisy();
    else if (view.tab === 'projekty') html = vProjekty();
    else if (view.tab === 'zasedani' && z) html = vZasedaniDetail(z);
    else if (view.tab === 'zasedani') html = vZasedaniSeznam();
    else if (view.tab === 'usneseni') html = vUsneseni();
    else if (view.tab === 'terminy') html = vTerminy();
    else if (view.tab === 'obec') html = vObec();
    else if (POHLEDY[view.tab]) html = POHLEDY[view.tab]();
    else html = view.znaky ? vZnaky() : vPrehled();
  } catch (e) {
    // Chyba v jednom pohledu nesmi nechat na obrazovce stary obsah, do ktereho by se dal psalo (pole by ukazovala
    // na jina data). Pri spusteni ji zpracuje nacteniSelhalo, jinak se misto stranky ukaze, co se stalo.
    if (strankaMinule === null) throw e;
    console.error(e);
    html = `<div class="card" style="max-width:720px"><h2>Tuto stránku se nepodařilo zobrazit</h2><p>Data obce jsou v pořádku, chyba je jen v zobrazení této stránky (${esc(e.message)}). Ostatní záložky fungují dál.</p></div>`;
  } finally { pametVykresleni = null; }
  const app = $('#app');
  const rozepsane = !vAkci && strankaMinule !== null && klicStranky() === strankaMinule ? sejmiRozepsane() : null;
  // ctecka zprav se posouva samostatne; u stejne zpravy se posun po prekresleni zachova
  const ct = $('.zpravy-ctecka'), ctPosun = ct ? ct.scrollTop : 0, ctZprava = ct ? ct.dataset.zpr : null;
  app.innerHTML = html;
  if (view.dokument && !view.dokument.slavnostni && !view.dokument.uprava) strankovatNahledA4(view.dokument);
  if (rozepsane) vratRozepsane(rozepsane);
  objeveneMinule = objeveneTed;
  // jina stranka nez minule: cely obsah se jemne objevi (stridani dvou stejnych animaci ji spusti znovu)
  const stranka = klicStranky();
  if (stranka !== strankaMinule) { strankaMinule = stranka; app.dataset.vstup = app.dataset.vstup === 'a' ? 'b' : 'a'; }
  const ctNova = $('.zpravy-ctecka');
  if (ctNova && ctPosun && ctNova.dataset.zpr === ctZprava) ctNova.scrollTop = ctPosun;
  if (fokus) {
    const el = fokus.path ? [...document.querySelectorAll('#app [data-path]')].find((x) => x.dataset.path === fokus.path) : document.getElementById(fokus.id);
    if (el && el !== document.activeElement) {
      el.focus({ preventScroll: true });
      try { if (fokus.od !== null && fokus.od !== undefined) el.setSelectionRange(fokus.od, fokus.kam); } catch (e) { /* datum, zaskrtavatko */ }
    }
  }
  // skok na kartu v zalozce (napr. z hlaseni o sdileni na jeho nastaveni)
  if (view.cilKarta) { const k = document.getElementById(view.cilKarta); delete view.cilKarta; if (k) setTimeout(() => k.scrollIntoView({ block: 'start' }), 0); }
  // skok na konkretni usneseni (z prehledu usneseni, ukolu nebo kalendare)
  if (view.cil) {
    const el = document.getElementById('u-' + view.cil);
    delete view.cil;
    if (el) { el.classList.add('zvyraznit'); setTimeout(() => el.scrollIntoView({ block: 'center' }), 0); }
  }
}

const aktualni = () => db.zasedani.find((x) => x.id === view.id);
const akce = {
  otevrit: (d) => { view = { tab: 'zasedani', id: d.id, cil: d.cil, bodId: d.bod }; return d.cil ? undefined : 'nahoru'; },
  uv: (d) => { view.uv = d.v; delete view.uvLimit; },
  'uv-dalsi': () => { view.uvLimit = (view.uvLimit || USNESENI_NAJEDNOU) + USNESENI_NAJEDNOU; },
  zpet: () => { view = { tab: 'zasedani' }; },
  'nove-zasedani': () => { const z = noveZasedani(); view = { tab: 'zasedani', id: z.id, zasUdaje: true }; ulozit(); },
  'zasedani-smazat': () => {
    const z = aktualni();
    if (!confirm(`Opravdu smazat zasedání č. ${z.cislo} včetně všech bodů a usnesení?`)) return;
    if (z.soubory?.length) fetch(prilohaUrl(z), { method: 'DELETE' });
    for (const b of (z.body || [])) if (b.prilohy?.length) fetch(prilohaUrl(b), { method: 'DELETE' });
    db.zasedani.splice(db.zasedani.indexOf(z), 1); view = { tab: 'zasedani' }; ulozit();
  },
  'nast-sekce': (d) => { view.nastSekce = d.s || 'vse'; },
  'fmt-tucne': (d) => { fmtTucne(document.querySelector(`textarea[data-path="${d.pro}"]`)); return false; },
  'fmt-odrazka': (d) => { fmtOdrazka(document.querySelector(`textarea[data-path="${d.pro}"]`)); return false; },
  'bod-pridat': () => { const bod = { id: uid(), nazev: '', rozprava: '', usneseni: [], prilohy: [], spisy: [] }; aktualni().body.push(bod); view.bodId = bod.id; ulozit(); },
  'bod-spis-odebrat': (d) => {
    const bod = aktualni().body[+d.i];
    if (!bod || !Array.isArray(bod.spisy)) return false;
    bod.spisy = bod.spisy.filter((id) => id !== d.sp);
    ulozit();
  },
  'bod-smazat': (d) => { const b = aktualni().body; if (confirm(`Smazat bod „${b[d.i].nazev || 'bez názvu'}“${b[d.i].usneseni.length ? ` včetně ${b[d.i].usneseni.length} usnesení a podbodů` : ''}?`)) { if (b[d.i].prilohy?.length) fetch(prilohaUrl(b[d.i]), { method: 'DELETE' }); b.splice(+d.i, 1); view.bodId = (b[+d.i] || b[+d.i - 1])?.id; ulozit(); } },
  'bod-priloha': (d) => {
    const bod = aktualni().body[+d.i];
    const nazev = bod?.prilohy?.[+d.p];
    if (!nazev) return false;
    fetch(`/api/priloha-otevrit?z=${encodeURIComponent(bod.id)}&n=${encodeURIComponent(nazev)}`, { method: 'POST' }).then((r) => { if (!r.ok) alert('Soubor se nepodařilo otevřít.'); });
    return false;
  },
  'bod-priloha-smazat': (d) => {
    const bod = aktualni().body[+d.i];
    const nazev = bod?.prilohy?.[+d.p];
    if (!nazev || !confirm(`Smazat podklad „${nazev}“?`)) return false;
    fetch(prilohaUrl(bod, nazev), { method: 'DELETE' });
    bod.prilohy.splice(+d.p, 1); ulozit();
  },
  'bod-nahoru': (d) => { const b = aktualni().body, i = +d.i; if (i > 0) { [b[i - 1], b[i]] = [b[i], b[i - 1]]; ulozit(); } },
  'bod-dolu': (d) => { const b = aktualni().body, i = +d.i; if (i < b.length - 1) { [b[i + 1], b[i]] = [b[i], b[i + 1]]; ulozit(); } },
  'vsichni-pro': (d) => { const z = aktualni(); Object.assign(z.body[+d.i].usneseni[+d.j], { pro: pritomniClenove(z).length, proti: 0, zdrzel: 0 }); ulozit(); },
  'pod-pridat': (d) => { const b = novyPodbod(); aktualni().body[+d.i].usneseni.push(b); view.cil = b.id; delete view.otevreneUsn; ulozit(); },
  'usn-pridat': (d) => { const b = novyPodbod({ navrh: `Zastupitelstvo obce ${db.obec.nazev} ` }); aktualni().body[+d.i].usneseni.push(b); view.cil = b.id; view.otevreneUsn = b.id; ulozit(); },
  'pod-na-usneseni': (d) => { const b = aktualni().body[+d.i].usneseni[+d.j]; if (!b.navrh?.trim()) b.navrh = `Zastupitelstvo obce ${db.obec.nazev} `; view.otevreneUsn = b.id; ulozit(); },
  'pod-smazat': (d) => {
    const u = aktualni().body[+d.i].usneseni, b = u[+d.j];
    if (confirm(`Smazat ${b.navrh?.trim() ? 'usnesení' : 'podbod'}${b.nadpis ? ` „${b.nadpis}“` : ''}? Čísla dalších usnesení se posunou.`)) { u.splice(+d.j, 1); ulozit(); }
  },
  'pod-nahoru': (d) => { const u = aktualni().body[+d.i].usneseni, j = +d.j; if (j > 0) { [u[j - 1], u[j]] = [u[j], u[j - 1]]; ulozit(); } },
  'pod-dolu': (d) => { const u = aktualni().body[+d.i].usneseni, j = +d.j; if (j < u.length - 1) { [u[j + 1], u[j]] = [u[j], u[j + 1]]; ulozit(); } },
  dokument: (d) => {
    const z = aktualni();
    otevritDokument({ nazev: `${NAZVY[d.typ]}-${z.cislo}-${rok(z.datum)}`, sablona: ['pozvanka', 'listina'].includes(d.typ) ? d.typ : undefined, vytvor: () => dokument(z, d.typ), zasedaniId: z.id, typ: d.typ, deska: d.typ === 'pozvanka' || d.typ === 'usneseni', pozn: jeProWeb(d.typ) ? 'Verze pro web má místo vlastnoručních podpisů zkratku v. r.' : d.typ === 'listina' ? 'Vytiskněte, nechte podepsat a sken přiložte k zasedání.' : '' });
  },
  'dok-zpet': () => { delete view.dokument; },
  'zas-soubor': (d) => {
    const z = aktualni();
    fetch(`/api/priloha-otevrit?z=${encodeURIComponent(z.id)}&n=${encodeURIComponent(z.soubory[+d.i])}`, { method: 'POST' }).then((r) => { if (!r.ok) alert('Soubor se nepodařilo otevřít.'); });
    return false;
  },
  'zas-soubor-smazat': (d) => {
    const z = aktualni(), nazev = z.soubory[+d.i];
    if (!confirm(`Smazat soubor „${nazev}“?`)) return false;
    fetch(prilohaUrl(z, nazev), { method: 'DELETE' });
    z.soubory.splice(+d.i, 1); ulozit();
  },
  'dok-kopirovat': (d, el) => { kopirovatProWeb(el); return false; },
  tisk: () => {
    const iframe = document.getElementById('sanon-pdf-iframe');
    if (view.dokument?.sanonPdfRezim && iframe && iframe.contentWindow) {
      try { iframe.contentWindow.focus(); iframe.contentWindow.print(); return false; } catch (e) { /* zalozni window.print */ }
    }
    window.print();
    return false;
  },
  'dok-pdf': (d, el) => { ulozitPdf(view.dokument, el); return false; },
  word: (d, el) => { stahnoutWord(view.dokument, el); return false; },
  'termin-pridat': () => { db.terminy.push({ id: uid(), nazev: '', datum: dnes(), popis: '', hotovo: false }); ulozit(); },
  'terminy-dalsi': (d) => { view.termLimit = (+d.n || TERMINU_NAJEDNOU) + TERMINU_NAJEDNOU * 2; },
  'termin-dalsi': (d) => {
    const t = db.terminy.find((x) => x.id === d.id);
    const novy = { id: uid(), nazev: t.nazev, datum: plusRok(t.datum), popis: t.popis, hotovo: false, z: t.id };
    if (t.navod) novy.navod = t.navod;
    db.terminy.push(novy); t.dalsi = novy.id; ulozit();
  },
  'termin-smazat': (d) => { if (confirm(`Smazat termín „${db.terminy[d.i].nazev || 'bez názvu'}“?`)) { db.terminy.splice(+d.i, 1); ulozit(); } },
  'znaky-otevrit': () => { znakyHlaska = ''; view = { tab: 'prehled', znaky: true }; return 'nahoru'; },
  'znaky-zpet': () => { view = { tab: 'prehled' }; },
  'znaky-opravit': (d, el) => {
    el.disabled = true; el.textContent = 'Hledám v kopiích…';
    opravitZnaky().then((h) => { znakyHlaska = h; }, (e) => { znakyHlaska = `Opravu se nepodařilo provést: ${e.message}`; }).then(render);
    return false;
  },
  'clen-pridat': () => { db.zastupitele.push({ id: uid(), jmeno: '', funkce: 'člen zastupitelstva' }); ulozit(); },
  'clen-smazat': (d) => { if (confirm(`Odebrat ${db.zastupitele[d.i].jmeno || 'člena'} ze zastupitelstva?`)) { db.zastupitele.splice(+d.i, 1); ulozit(); } },
};

// Rozpracovany stav zalozek: kazda zalozka si pamatuje, kde uzivatel skoncil (otevreny detail, filtry, posun stranky
// a rozepsana pole, ktera se neukladaji do dat). Navrat na zalozku stav obnovi; klik na uz otevrenou zalozku ji vrati na zacatek.
// Drzi se jen v pameti do zavreni aplikace. Hesla a vybrane soubory se nepamatuji.
const pohledyZalozek = {};
function snimekPohledu() {
  const pole = {};
  for (const el of document.querySelectorAll('#app input[id], #app textarea[id], #app select[id]')) {
    if (el.dataset.path || el.type === 'file' || el.type === 'password') continue;
    pole[el.id] = el.type === 'checkbox' || el.type === 'radio' ? { z: el.checked } : { h: el.value };
  }
  const { dokument, zpMenu, hledat, ...pohled } = view;
  return { tab: view.tab, view: pohled, posun: dokument || hledat ? 0 : $('#scroll').scrollTop, pole: dokument || hledat ? {} : pole };
}
function vratPole(pole) {
  for (const [id, v] of Object.entries(pole || {})) {
    const el = document.getElementById(id);
    if (!el || el.dataset.path) continue;
    if ('z' in v) el.checked = v.z; else if (el.value !== v.h) el.value = v.h;
  }
}
function prepniZalozku(cil) {
  const stejna = cil === view.tab && !view.dokument && !view.hledat;
  const snimek = snimekPohledu();
  pohledyZalozek[snimek.tab] = snimek;
  const ulozeny = stejna ? null : pohledyZalozek[cil];
  if (stejna) delete pohledyZalozek[cil];
  view = ulozeny ? { ...ulozeny.view } : { tab: cil };
  render();
  if (ulozeny) vratPole(ulozeny.pole);
  $('#scroll').scrollTop = ulozeny ? ulozeny.posun : 0;
}

document.addEventListener('click', (e) => {
  const tab = e.target.closest('[data-tab]');
  if (tab) { if (typeof navPotlacKlik !== 'undefined' && navPotlacKlik) { navPotlacKlik = false; return; } prepniZalozku(tab.dataset.tab); return; }
  const el = e.target.closest('[data-act]');
  if (!el || !akce[el.dataset.act]) return;
  e.preventDefault();
  const pred = snimekPohledu();
  vAkci = true;
  try {
    const vysledek = akce[el.dataset.act](el.dataset, el);
    // akce, ktera preskoci do jine zalozky (odkaz z prehledu, z kalendare), puvodni zalozku nezahodi; navrat Zpet ji ale nezapisuje
    if (view.tab !== pred.tab && vysledek !== 'zpet') pohledyZalozek[pred.tab] = pred;
    if (vysledek === false) return;
    const nahoru = vysledek === 'nahoru' || el.dataset.act === 'dokument' || el.dataset.act === 'pop-dok' || el.dataset.act === 'pop-potvrzeni';
    render();
    if (nahoru) $('#scroll').scrollTop = 0;
  } finally { vAkci = false; }
});

document.addEventListener('input', (e) => {
  const el = e.target;
  if (el.dataset.path) {
    // povinne pole (datum udalosti) se nevyprazdni: polozka bez data by zmizela z kalendare a nesla by uz najit
    if (el.dataset.povinne !== undefined && el.value === '') return;
    // cisla jsou cela a nezaporna (pocty); pole s jemnejsim krokem (castky v Kc s haleri, procenta) na dve desetinna mista
    const cele = !el.step || el.step === '1';
    let v = el.type === 'checkbox' ? el.checked : el.type === 'number' ? (el.value === '' ? null : Math.max(0, cele ? Math.floor(+el.value) : Math.round(+el.value * 100) / 100)) : el.value;
    // nejvyssi povolena hodnota pole (napr. 12 mesicu) plati i pri psani z klavesnice
    if (el.type === 'number' && v !== null && el.max !== '' && v > +el.max) { v = +el.max; el.value = v; }
    for (const f of PRED_ZAPISEM) f(el.dataset.path);
    setPath(el.dataset.path, v);
    ulozit();
  } else if (el.dataset.toggle) {
    const arr = getPath(el.dataset.toggle);
    const i = arr.indexOf(el.value);
    if (el.checked && i < 0) arr.push(el.value);
    if (!el.checked && i >= 0) arr.splice(i, 1);
    ulozit();
  }
});
// klavesy v textu zapisu: Ctrl+B tucne, Ctrl+Shift+8 odrazky, Enter na radku s odrazkou zalozi dalsi odrazku
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 's' && db) {
    e.preventDefault();
    ulozit();
    return;
  }
  if (e.key === 'Escape' && !e.defaultPrevented && db) {
    if (view.hledat) return; // resi hledani.js
    if (view.dokument) { delete view.dokument; render(); return; }
    if (view.navod) { if (akce['navod-zpet']) akce['navod-zpet'](); else delete view.navod; render(); return; }
    if (view.scenar) { delete view.scenar; render(); return; }
    if (view.program) { delete view.program; render(); return; }
  }
  const el = e.target;
  if (el.tagName !== 'TEXTAREA' || el.dataset.fmt === undefined) return;
  if (e.ctrlKey && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'b') { e.preventDefault(); fmtTucne(el); return; }
  if (e.ctrlKey && e.shiftKey && e.code === 'Digit8') { e.preventDefault(); fmtOdrazka(el); return; }
  if (e.key === 'Enter' && !e.ctrlKey && !e.shiftKey && !e.altKey && el.selectionStart === el.selectionEnd) {
    const v = el.value, k = el.selectionStart, od = v.lastIndexOf('\n', k - 1) + 1;
    const radek = v.slice(od, k);
    if (/^\s*[-•]\s*$/.test(radek)) { e.preventDefault(); zmenText(el, od, k, ''); }   // prazdna odrazka = konec seznamu
    else if (RADEK_ODRAZKY.test(radek)) { e.preventDefault(); zmenText(el, k, k, '\n- '); }
  }
});
// prepinac verze pro uredni desku v nahledu dokumentu
document.addEventListener('change', (e) => {
  if (!view.dokument) return;
  if (e.target.id === 'dok-vr') { view.dokument.vr = e.target.checked; view.dokument.vrDatum ||= dnes(); render(); }
  if (e.target.id === 'dok-vr-datum') { view.dokument.vrDatum = e.target.value; render(); }
});
// Prekresleni az po dokonceni upravy, aby pri psani neutikal kurzor. Zmenu textoveho pole prohlizec ohlasi ve chvili,
// kdy uzivatel klikne jinam: kdyby se stranka prekreslila hned, zmizel by prvek, na ktery prave klika, a klik na tlacitko
// nebo do dalsiho pole by se ztratil. Proto se pocka, az klik dobehne; pole s kurzorem pak zustane aktivni (viz render).
let mysDole = false;
let cekaPrekresleni = false;
function odlozenePrekresleni() { if (cekaPrekresleni && !mysDole && db) render(); }
document.addEventListener('mousedown', () => { mysDole = true; }, true);
document.addEventListener('mouseup', () => { mysDole = false; if (cekaPrekresleni) setTimeout(odlozenePrekresleni, 0); }, true);
// Pole data a casu hlasi zmenu uz behem psani z klavesnice (po kazde cislici, ktera da platne datum). Prekresleni
// v tu chvili vratilo kurzor na zacatek pole a zbytek cislic prepsal den a mesic: z 15. 12. 2026 se ulozilo 6. 12. 0002.
// Pri psani se proto prekresli az po opusteni pole nebo po Enteru; vyber z kalendare mysi se prekresli hned.
const poleData = (el) => el && el.tagName === 'INPUT' && ['date', 'time', 'month', 'datetime-local'].includes(el.type);
// Psani se pozna podle klavesy stisknute v temze poli pred chvili. Na to, jestli pole prave ma kurzor, se spolehnout
// neda: kdyz kurzor po dopsani dne sam preskoci na mesic, prohlizec ohlasi zmenu ve chvili, kdy pole kurzor na okamzik nema.
let datumPsano = 0, datumPole = null;
document.addEventListener('keydown', (e) => {
  if (!poleData(e.target)) return;
  datumPsano = Date.now(); datumPole = e.target;
  if (e.key === 'Enter' && cekaPrekresleni) setTimeout(odlozenePrekresleni, 0);
}, true);
document.addEventListener('focusout', (e) => { if (poleData(e.target) && cekaPrekresleni) setTimeout(odlozenePrekresleni, 0); });
document.addEventListener('change', (e) => {
  if (!e.target.dataset || (e.target.dataset.rr === undefined && !e.target.dataset.toggle)) return;
  cekaPrekresleni = true;
  if (poleData(e.target) && e.target === datumPole && Date.now() - datumPsano < 2500) return;
  // az po dobehnuti udalosti: pri prechodu tabulatorem uz je kurzor v dalsim poli a render ho tam vrati
  setTimeout(odlozenePrekresleni, 0);
  // pojistka: tlacitko mysi pustene mimo okno
  setTimeout(() => { if (cekaPrekresleni) { mysDole = false; odlozenePrekresleni(); } }, 1500);
});

// ---------- svetly / tmavy rezim ----------
const IKONA_MESIC = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 019.5 4a8 8 0 1010.5 10.5z"/></svg>';
const IKONA_SLUNCE = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4"/></svg>';
let rezimCasovac = null;
function nastavRezim(tmavy) {
  const koren = document.documentElement;
  // pri prepnuti (ne pri spusteni) se barvy plynule prelnou; tridu na chvili prida a zase sunda
  if (koren.dataset.theme && (koren.dataset.theme === 'dark') !== tmavy) {
    koren.classList.add('tema-prechod');
    clearTimeout(rezimCasovac);
    rezimCasovac = setTimeout(() => koren.classList.remove('tema-prechod'), 320);
  }
  koren.dataset.theme = tmavy ? 'dark' : 'light';
  try { localStorage.setItem('tema', tmavy ? 'tmave' : 'svetle'); } catch (e) { /* bez uloziste se rezim jen nezapamatuje */ }
  $('#tema').innerHTML = tmavy ? `${IKONA_SLUNCE}Světlý režim` : `${IKONA_MESIC}Tmavý režim`;
  // horni pruh okna s tlacitky Windows musi zmenit barvu spolu s aplikaci
  fetch('/api/tema', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tmavy }) }).catch(() => {});
}
$('#tema').addEventListener('click', () => nastavRezim(document.documentElement.dataset.theme !== 'dark'));
nastavRezim(document.documentElement.dataset.theme === 'dark');

// sken prezencni listiny nebo podepsaneho zapisu k zasedani + podklady k jednotlivym bodum programu
document.addEventListener('change', async (e) => {
  if (!e.target.classList) return;
  if (e.target.classList.contains('bod-spis-select')) {
    const z = aktualni();
    const bod = z && z.body[+e.target.dataset.i];
    const sid = e.target.value;
    e.target.value = '';
    if (!bod || !sid) return;
    bod.spisy ??= [];
    if (!bod.spisy.includes(sid)) { bod.spisy.push(sid); ulozit(); }
    render();
    return;
  }
  if (e.target.classList.contains('bod-prilohy')) {
    const z = aktualni();
    const bod = z && z.body[+e.target.dataset.i];
    if (!bod) return;
    bod.prilohy ??= [];
    for (const f of e.target.files) {
      try {
        const r = await fetch(prilohaUrl(bod, f.name), { method: 'POST', body: f });
        if (!r.ok) throw new Error(await r.text());
        bod.prilohy.push((await r.json()).nazev);
      } catch (err) { alert(`Soubor ${f.name} se nepodařilo uložit: ${err.message}`); }
    }
    e.target.value = '';
    ulozit(); render();
    return;
  }
  if (!e.target.classList.contains('zas-soubory')) return;
  const z = aktualni();
  for (const f of e.target.files) {
    try {
      const r = await fetch(prilohaUrl(z, f.name), { method: 'POST', body: f });
      if (!r.ok) throw new Error(await r.text());
      z.soubory.push((await r.json()).nazev);
    } catch (err) { alert(`Soubor ${f.name} se nepodařilo uložit: ${err.message}`); }
  }
  ulozit(); render();
});

// Data se nacitaji az po nacteni vsech casti aplikace (posta, navody...), jinak by je start nemel cim zpracovat.
window.addEventListener('DOMContentLoaded', () => {
  fetch('/api/verze').then((r) => r.json()).then((v) => {
    $('#verze').textContent = 'verze ' + v.verze;
    // vyvojova verze je trvale oznacena, aby se nepletla s ostrou aplikaci
    if (v.vyvoj) { document.documentElement.dataset.vyvoj = '1'; if (!document.title.includes('VÝVOJ')) document.title += ' – VÝVOJ'; $('#vyvoj').hidden = false; }
  }).catch(() => {});
  let faze = 'nacteni';
  // pred nactenim dat overi PIN (je-li zapnuty) a nacte novejsi stav ze spolecne slozky na Disku (je-li sdileni zapnute)
  (typeof pinZkontroluj === 'function' ? pinZkontroluj() : Promise.resolve()).then(() => { for (const f of PO_SPUSTENI) f(); return sdilPriprava(); }).then(() => fetch('/api/data')).then((r) => {
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    dataRevize = r.headers.get('X-Agenda-Revize') || ''; sluzbaBezZprav = r.headers.get('X-Agenda-Umi') === 'bez-zprav';
    return r.json();
  }).then((d) => {
    if (!d || typeof d !== 'object' || !d.obec || !Array.isArray(d.zasedani)) throw new Error('soubor neobsahuje data aplikace');
    ulozeneZpravy = textZprav(d);
    faze = 'zpracovani'; db = d; doplnitData();
    faze = 'zobrazeni'; render(); sdilZobraz();
    if (typeof spustitPoNacteniPosty === 'function') spustitPoNacteniPosty();
  }).catch((e) => nacteniSelhalo(e, faze));
});

// Start se nepovedl. Ctyri ruzne pripady: data se nactla, ale nejde zobrazit uvodni stranka (ostatni zalozky funguji dal);
// data se nactla, ale aplikace je neumi zpracovat (nic se nezapise); soubor s daty nejde precist (nabidne se navrat
// k denni kopii); aplikace nema spojeni se svou sluzbou.
async function nacteniSelhalo(e, faze) {
  const karta = (h) => { $('#app').innerHTML = `<div class="card" style="max-width:720px">${h}</div>`; };
  if (faze === 'zobrazeni') {
    return karta(`<h2>Úvodní stránku se nepodařilo zobrazit</h2><p>Data obce jsou v pořádku, chyba je v zobrazení této stránky (${esc(e.message)}). Ostatní záložky můžete používat dál.</p>`);
  }
  if (faze === 'zpracovani') {
    db = null;   // napul zpracovana data se nesmi zapsat
    return karta(`<h2>Data se nepodařilo zpracovat</h2><p>Data obce jsou na disku v pořádku a aplikace do nich nic nezapsala, jen je neumí zpracovat (${esc(e.message)}).</p><p>Zavřete aplikaci a spusťte ji znovu. Když to nepomůže, vraťte se k předchozí verzi aplikace.</p>`);
  }
  let stav = null;
  try { stav = await (await fetch('/api/data/stav')).json(); } catch (x) { /* sluzba neodpovida */ }
  if (!stav || !stav.poskozeno) return karta(`<h2>Aplikaci se nepodařilo načíst</h2><p>Zavřete ji a spusťte znovu. (${esc(e.message)})</p>`);
  karta(`<h2>Soubor s daty obce nejde přečíst</h2>
    <p>Hlavní soubor s daty je poškozený nebo chybí. Aplikace do něj nic nezapsala. Přílohy dokumentů a zálohy zůstaly, jak byly.</p>
    ${stav.kopie.length ? `<p>Každý den před první změnou si aplikace odkládá kopii dat. Můžete se vrátit ke stavu z rána některého z těchto dnů; změny zapsané později v něm nebudou. Poškozený soubor se nesmaže, odloží se mezi kopie.</p>
      <p>${stav.kopie.map((k, i) => `<button class="btn ${i ? '' : 'primary'}" style="margin:0 6px 6px 0" data-act="data-nahrada" data-n="${esc(k.nazev)}" data-den="${esc(k.den)}">Vrátit stav z ${fmt(k.den)}</button>`).join('')}</p>
      <p class="muted">Máte-li novější úplnou zálohu, obnovte ji potom v záložce Nastavení.</p>`
    : '<p>Žádná denní kopie dat není k dispozici. Data jde vrátit z úplné zálohy: založte prázdná data a zálohu potom obnovte v záložce Nastavení. Poškozený soubor se nesmaže, odloží se mezi kopie.</p>'}
    <p><button class="${stav.kopie.length ? 'link' : 'btn primary'}" data-act="data-nahrada">Založit prázdná data</button></p>`);
}
Object.assign(akce, {
  'data-nacist-znovu': () => {
    if (confirm('Načíst aktuální data?\n\nZměny z tohoto okna, které se neuložily, se ztratí.')) location.reload();
    return false;
  },
  'data-ponechat': () => {
    if (!confirm('Uložit stav z tohoto okna?\n\nZměny, které mezitím uložilo jiné okno, se přepíšou. Druhé okno potom zavřete.')) return false;
    dataRevize = ''; ulozeniStop = false; ulozeniZameskano = false; ulozeniCeka = true;
    ulozitHned();
    return false;
  },
  'data-nahrada': (d) => {
    if (db) return false;   // jen kdyz se data nepodarilo nacist
    const dotaz = d.n ? `Vrátit data ke stavu z ${fmt(d.den)}?\n\nZměny zapsané později v něm nebudou. Poškozený soubor se odloží mezi kopie.`
      : 'Založit prázdná data?\n\nPoškozený soubor se odloží mezi kopie. Potom obnovte zálohu v záložce Nastavení.';
    if (!confirm(dotaz)) return false;
    fetch('/api/data/nahrada', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d.n ? { nazev: d.n } : { prazdna: true }) })
      .then(async (r) => { if (!r.ok) throw new Error(await r.text()); location.reload(); })
      .catch((x) => alert(`Nepodařilo se to: ${x.message}`));
    return false;
  },
});
