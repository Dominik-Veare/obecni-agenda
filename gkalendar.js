// Google Kalendar: jednosmerny prenos kalendare aplikace do vlastniho kalendare v uctu Google (Calendar API pres REST).
// Aplikace si zalozi svuj kalendar a jen do nej zapisuje; jine kalendare uctu necte ani nemeni (opravneni calendar.app.created).
// Prihlaseni probiha v prohlizeci uzivatele (OAuth pro aplikace v pocitaci, navrat na mistni adresu aplikace, PKCE).
// Client secret a obnovovaci token se ukladaji sifrovane pres Windows (Electron safeStorage) a nikdy se nevraci do rozhrani.
// Prenos nema vlastni pamet: porovnava pozadovany stav s tim, co v kalendari je (otisk polozky v extendedProperties),
// takze funguje i z vice pocitacu nad stejnymi daty.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

let safeStorage = null;
try { if (process.versions.electron) safeStorage = require('electron').safeStorage; } catch (e) { /* bezi mimo Electron */ }

// zkousky smeruji volani na mistni napodobeny server
const ZKOUSKA = process.env.AGENDA_GOOGLE || '';
const { ZNACKA } = require('./profil');   // podle ni se poznaji udalosti, ktere prenesla aplikace
const ADRESA_SOUHLASU = `${ZKOUSKA || 'https://accounts.google.com'}/o/oauth2/v2/auth`;
const ADRESA_TOKENU = `${ZKOUSKA || 'https://oauth2.googleapis.com'}/token`;
const ADRESA_ZRUSENI = `${ZKOUSKA || 'https://oauth2.googleapis.com'}/revoke`;
const API = `${ZKOUSKA || 'https://www.googleapis.com'}/calendar/v3`;
const OPRAVNENI = 'https://www.googleapis.com/auth/calendar.app.created';
const PASMO = 'Europe/Prague';

let CFG, TAJNE, PORT, OTISK = '';
let tajneVPameti = null;   // { clientSecret, refreshToken }
let pristup = null;        // { token, do }
let rozjednano = null;     // { state, verifier, do }
let bezi = null;           // prave probihajici prenos

function init(dataDir, port, otiskDat) {
  CFG = path.join(dataDir, 'gkalendar.json');
  TAJNE = path.join(dataDir, 'gkalendar-tajne.bin');
  PORT = port;
  OTISK = otiskDat || '';
  // starsi nastaveni dostane otisk slozky dat (viz jinaSlozkaDat)
  try { const n = JSON.parse(fs.readFileSync(CFG, 'utf8')); if (OTISK && n.clientId && !n.otiskDat) ulozCfg({ ...n, otiskDat: OTISK }); } catch (e) { /* zatim nenastaveno */ }
}
// Propojeni patri k jedne slozce dat. Zkopirovana slozka (zaloha, zkusebni kopie) by jinak do skutecneho kalendare
// prenesla sva stara nebo zkusebni data a prepsala ho; v kopii je proto potreba kalendar pripojit znovu.
const jinaSlozkaDat = (n = nastaveni()) => !!(OTISK && n.otiskDat && n.otiskDat !== OTISK);

const sifrovani = () => !!(safeStorage && safeStorage.isEncryptionAvailable());
function nastaveni() {
  let n = {};
  try { n = JSON.parse(fs.readFileSync(CFG, 'utf8')); } catch (e) { /* zatim nenastaveno */ }
  return { clientId: '', posledni: null, ...n };
}
const ulozCfg = (n) => fs.writeFileSync(CFG, JSON.stringify(n, null, 2), 'utf8');
function tajne() {
  if (tajneVPameti) return tajneVPameti;
  if (sifrovani() && fs.existsSync(TAJNE)) {
    try { tajneVPameti = JSON.parse(safeStorage.decryptString(fs.readFileSync(TAJNE))); } catch (e) { /* jiny uzivatel Windows */ }
  }
  return (tajneVPameti ||= {});
}
function ulozTajne(zmena) {
  tajneVPameti = { ...tajne(), ...zmena };
  for (const k of Object.keys(tajneVPameti)) if (!tajneVPameti[k]) delete tajneVPameti[k];
  if (!Object.keys(tajneVPameti).length) fs.rmSync(TAJNE, { force: true });
  else if (sifrovani()) fs.writeFileSync(TAJNE, safeStorage.encryptString(JSON.stringify(tajneVPameti)));
}

const navratovaAdresa = () => `http://127.0.0.1:${PORT}/api/gkalendar/navrat`;
const stav = () => {
  const n = nastaveni(), t = tajne();
  return { clientId: n.clientId, maTajne: !!t.clientSecret, pripojeno: !!t.refreshToken, posledni: n.posledni, pracuje: !!bezi, sifrovani: sifrovani(), vyvoj: !!process.env.AGENDA_VYVOJ, jinaSlozkaDat: jinaSlozkaDat(n), navrat: navratovaAdresa() };
};

// ---------- prihlaseni ----------
// Ulozi udaje klienta OAuth a vrati adresu, na ktere uzivatel v prohlizeci udeli souhlas.
function zacatek({ clientId, clientSecret }) {
  if (process.env.AGENDA_VYVOJ) throw new Error('Vývojová verze se ke Google Kalendáři nepřipojuje, aby zkušební data neskončila ve skutečném kalendáři.');
  const n = nastaveni();
  const id = String(clientId || n.clientId || '').trim();
  if (!/^[\w.-]+\.apps\.googleusercontent\.com$/.test(id)) throw new Error('Client ID nevypadá správně. Má končit „.apps.googleusercontent.com“.');
  if (clientSecret) ulozTajne({ clientSecret: String(clientSecret).trim() });
  if (!tajne().clientSecret) throw new Error('Chybí Client secret.');
  ulozCfg({ ...n, clientId: id, otiskDat: OTISK });
  const verifier = crypto.randomBytes(48).toString('base64url');
  rozjednano = { state: crypto.randomBytes(24).toString('base64url'), verifier, do: Date.now() + 15 * 60000 };
  const q = new URLSearchParams({ client_id: id, redirect_uri: navratovaAdresa(), response_type: 'code', scope: OPRAVNENI, access_type: 'offline', prompt: 'consent',
    state: rozjednano.state, code_challenge: crypto.createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256' });
  return { url: `${ADRESA_SOUHLASU}?${q}` };
}

// chyba spojeni (bez internetu, vyprseny cas): jde zkusit znovu, na rozdil od odpovedi Googlu s chybou
const LIMIT = +process.env.AGENDA_GOOGLE_LIMIT || 30000;
function chybaSpojeni() { const e = new Error('S Googlem se nepodařilo spojit. Zkontrolujte připojení k internetu.'); e.sit = true; return e; }
async function tokeny(parametry) {
  let r;
  try {
    r = await fetch(ADRESA_TOKENU, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, signal: AbortSignal.timeout(LIMIT),
      body: new URLSearchParams({ client_id: nastaveni().clientId, client_secret: tajne().clientSecret || '', ...parametry }) });
  } catch (e) { throw chybaSpojeni(); }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(d.error_description || d.error || `Google odpověděl chybou ${r.status}`); e.kod = d.error; throw e; }
  return d;
}

// Navrat z prohlizece po udeleni souhlasu. Vraci text pro stranku, kterou uzivatel uvidi v prohlizeci.
async function navrat(q) {
  const cekano = rozjednano;
  if (!cekano || cekano.do < Date.now() || !q.get('state') || q.get('state') !== cekano.state) return { ok: false, text: 'Tento odkaz už neplatí. Vraťte se do aplikace a stiskněte Připojit znovu.' };
  rozjednano = null;
  if (q.get('error')) return { ok: false, text: q.get('error') === 'access_denied' ? 'Souhlas nebyl udělen. Kalendář připojený není.' : `Google ohlásil chybu: ${q.get('error')}` };
  try {
    const d = await tokeny({ grant_type: 'authorization_code', code: q.get('code') || '', redirect_uri: navratovaAdresa(), code_verifier: cekano.verifier });
    if (!d.refresh_token) throw new Error('Google neposlal trvalé oprávnění. Zkuste připojení zopakovat.');
    if (d.scope && !String(d.scope).split(' ').includes(OPRAVNENI)) throw new Error('Nebylo uděleno oprávnění ke kalendáři. Při souhlasu ho nechte zaškrtnuté.');
    ulozTajne({ refreshToken: d.refresh_token });
    pristup = { token: d.access_token, do: Date.now() + (d.expires_in || 3000) * 1000 - 60000 };
    ulozCfg({ ...nastaveni(), posledni: null });
    return { ok: true, text: 'Google Kalendář je připojený. Tuto stránku můžete zavřít a vrátit se do aplikace.' };
  } catch (e) { return { ok: false, text: `Připojení se nepovedlo: ${e.message}` }; }
}

async function pristupovyToken() {
  if (pristup && pristup.do > Date.now()) return pristup.token;
  const t = tajne();
  if (!t.refreshToken) throw new Error('Google Kalendář není připojený.');
  try {
    const d = await tokeny({ grant_type: 'refresh_token', refresh_token: t.refreshToken });
    pristup = { token: d.access_token, do: Date.now() + (d.expires_in || 3000) * 1000 - 60000 };
    return pristup.token;
  } catch (e) {
    // souhlas byl odvolan nebo vyprsel: propojeni je treba udelat znovu
    if (e.kod === 'invalid_grant') { ulozTajne({ refreshToken: '' }); pristup = null; throw new Error('Souhlas u Googlu už neplatí (byl odvolán nebo vypršel). Připojte kalendář znovu.'); }
    throw e;
  }
}

async function odpojit({ zapomenout } = {}) {
  const t = tajne();
  if (t.refreshToken) { try { await fetch(ADRESA_ZRUSENI, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ token: t.refreshToken }) }); } catch (e) { /* bez spojeni: token se aspon smaze tady */ } }
  pristup = null;
  ulozTajne(zapomenout ? { refreshToken: '', clientSecret: '' } : { refreshToken: '' });
  ulozCfg({ clientId: zapomenout ? '' : nastaveni().clientId, posledni: null, otiskDat: OTISK });
  return stav();
}

// ---------- volani rozhrani ----------
const cekej = (ms) => new Promise((r) => setTimeout(r, ms));
// opakovat = pri vypadku spojeni zkusit znovu. Vypina se u zalozeni kalendare: pozadavek mohl dojit a opakovani by zalozilo druhy.
async function volani(metoda, cesta, telo, opakovat = true) {
  for (let pokus = 0, vypadku = 0; ; pokus++) {
    let r;
    try {
      const token = await pristupovyToken();
      r = await fetch(`${API}${cesta}`, { method: metoda, headers: { Authorization: `Bearer ${token}`, ...(telo ? { 'Content-Type': 'application/json' } : {}) }, body: telo ? JSON.stringify(telo) : undefined, signal: AbortSignal.timeout(LIMIT) });
    } catch (e) {
      // odpoved Googlu s chybou (neplatny souhlas…) se neopakuje; vypadek site nebo vyprseny cas ano
      if (!(e.sit || e instanceof TypeError || e.name === 'TimeoutError' || e.name === 'AbortError')) throw e;
      if (opakovat && vypadku++ < 2) { await cekej((ZKOUSKA ? 20 : 1500) * 2 ** vypadku); pokus--; continue; }
      throw chybaSpojeni();
    }
    if (r.ok) return r.status === 204 ? null : r.json().catch(() => null);
    const d = await r.json().catch(() => ({}));
    const duvod = d.error?.errors?.[0]?.reason || '';
    // pretizeni a docasne chyby: pockat a zkusit znovu
    if (pokus < 4 && (r.status === 429 || r.status >= 500 || (r.status === 403 && /rateLimit|quota/i.test(duvod)))) { await cekej((ZKOUSKA ? 20 : 1000) * 2 ** pokus + Math.random() * (ZKOUSKA ? 5 : 400)); continue; }
    if (pokus < 1 && r.status === 401) { pristup = null; continue; }
    const e = new Error(d.error?.message || `Google odpověděl chybou ${r.status}`); e.status = r.status; e.duvod = duvod; throw e;
  }
}

// ---------- prenos ----------
const idUdalosti = (uid) => crypto.createHash('sha1').update(String(uid)).digest('hex');   // znaky 0-9 a-f vyhovuji pravidlum Googlu pro vlastni id
const den8 = (d) => d.replace(/-/g, '');
function udalost(p) {
  const u = { summary: String(p.text || '').slice(0, 1000) };
  if (p.popis) u.description = String(p.popis).slice(0, 8000);
  if (p.cas) {
    u.start = { dateTime: `${p.den}T${p.cas}:00`, timeZone: PASMO };
    u.end = { dateTime: `${p.den}T${p.konec}:00`, timeZone: PASMO };
  } else {
    u.start = { date: p.den }; u.end = { date: p.denDo };
  }
  if (p.pravidlo) {
    u.recurrence = [`RRULE:${p.pravidlo}`];
    if (p.vyjimky?.length) u.recurrence.push(p.cas ? `EXDATE;TZID=${PASMO}:${p.vyjimky.map((v) => `${den8(v)}T${p.cas.replace(':', '')}00`).join(',')}` : `EXDATE;VALUE=DATE:${p.vyjimky.map(den8).join(',')}`);
  }
  const otisk = crypto.createHash('sha1').update(JSON.stringify(u)).digest('hex').slice(0, 20);
  return { ...u, id: idUdalosti(p.uid), status: 'confirmed', extendedProperties: { private: { [ZNACKA]: otisk } } };
}
// den, ktery v kalendari opravdu je (31. 2. ne), a cas 00:00 az 23:59
function jeDen(d) {
  if (typeof d !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return false;
  const x = new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8)));
  return !Number.isNaN(x.getTime()) && x.toISOString().slice(0, 10) === d;
}
const jeCas = (c) => typeof c === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(c);
const platnaPolozka = (p) => !!p && typeof p === 'object' && typeof p.uid === 'string' && !!p.uid && jeDen(p.den)
  && (p.cas ? jeCas(p.cas) && jeCas(p.konec) && p.konec >= p.cas : jeDen(p.denDo) && p.denDo > p.den)
  && (!p.pravidlo || /^[A-Z0-9=;,:-]+$/.test(p.pravidlo)) && (!p.vyjimky || (Array.isArray(p.vyjimky) && p.vyjimky.every(jeDen)));

// soubezne nejvys nekolik volani, aby prenos netrval dlouho a neprekrocil limity
async function postupne(ukoly, najednou = 4) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(najednou, ukoly.length) }, async () => { while (i < ukoly.length) await ukoly[i++](); }));
}

// Je kalendar v uctu? 404 a 410 = neni. 403 bez duvodu „limit“ = kalendar zalozila jina aplikace nebo k nemu neni pristup.
// Prekroceny limit a jine chyby nejsou duvod zakladat novy kalendar: prenos se jen nepovede a zkusi se pozdeji.
async function kalendarExistuje(id) {
  try { const k = await volani('GET', `/calendars/${encodeURIComponent(id)}`); return !k?.deleted; } catch (e) {
    if (e.status === 404 || e.status === 410 || (e.status === 403 && !/rateLimit|quota/i.test(e.duvod || ''))) return false;
    throw e;
  }
}

// { kalendar (id z dat, nebo ''), nazev, od (starsi polozky se v Googlu nemazou), polozky: [{ uid, den, cas, konec, denDo, text, popis, pravidlo, vyjimky }] }
async function prenosHned({ kalendar, nazev, od, polozky }) {
  if (!Array.isArray(polozky)) throw new Error('Neplatná data k přenosu.');
  // Polozka s neplatnym datem nebo casem se vynecha a ohlasi; drive kvuli jedne takove neprosel cely prenos.
  // Co uz v kalendari od drivejska je, se kvuli tomu nemaze.
  const vynechane = polozky.filter((p) => !platnaPolozka(p));
  // kdyz je vadna vetsina, neni to preklep v jedne udalosti, ale chyba v datech nebo v programu: radsi nic nemenit
  if (vynechane.length > polozky.length / 2) throw new Error('Neplatná data k přenosu.');
  od = jeDen(od) ? od : '';
  const nechat = new Set(vynechane.filter((p) => p && typeof p.uid === 'string').map((p) => idUdalosti(p.uid)));
  polozky = polozky.filter(platnaPolozka);
  const platneId = (k) => (/^[\w.@-]+$/.test(k || '') ? k : '');
  // kalendar z dat (spolecny pro vsechny pocitace), jinak ten, ktery si tento pocitac zapsal pri zalozeni
  let id = '';
  for (const k of [...new Set([platneId(kalendar), platneId(nastaveni().kalendar)].filter(Boolean))]) if (await kalendarExistuje(k)) { id = k; break; }
  let zalozen = false;
  if (!id) { id = (await volani('POST', '/calendars', { summary: String(nazev || 'Obec').slice(0, 200), timeZone: PASMO, description: 'Kalendář vytváří a přepisuje aplikace Obecní agenda. Ruční změny tady aplikace při dalším přenosu přepíše.' }, false)).id; zalozen = true; }
  // id se zapise hned: kdyz prenos dal selze a do dat se nedostane, pristi pokus kalendar najde a nezalozi druhy
  if (nastaveni().kalendar !== id) ulozCfg({ ...nastaveni(), kalendar: id });
  const zaklad = `/calendars/${encodeURIComponent(id)}/events`;

  const jsou = new Map();
  for (let stranka = ''; ;) {
    const d = await volani('GET', `${zaklad}?maxResults=2500&showDeleted=true&singleEvents=false${stranka ? `&pageToken=${encodeURIComponent(stranka)}` : ''}`);
    for (const u of d.items || []) jsou.set(u.id, u);
    if (!d.nextPageToken) break;
    stranka = d.nextPageToken;
  }

  const chci = new Map(polozky.map((p) => { const u = udalost(p); return [u.id, u]; }));
  const pocet = { pridano: 0, zmeneno: 0, smazano: 0 };
  // Polozka, kterou Google odmitne (chyba 400), nezastavi ostatni. Jina chyba (spojeni, souhlas, limit) plati pro vsechny:
  // zbytek se uz nezkousi a prenos skonci chybou; pristi pokus navaze, protoze se porovnava s obsahem kalendare.
  const odmitnute = [];
  let konec = null;
  const ukoly = [];
  const pridejUkol = (prace) => ukoly.push(async () => {
    if (konec) return;
    try { await prace(); } catch (e) { if (e.status === 400) odmitnute.push(e.message); else konec ||= e; }
  });
  for (const [uid, u] of chci) {
    const je = jsou.get(uid);
    if (!je) {
      pridejUkol(async () => {
        // id uz u Googlu existuje (soubezny prenos z jineho pocitace): prepsat
        try { await volani('POST', zaklad, u); pocet.pridano++; } catch (e) { if (e.status !== 409) throw e; await volani('PUT', `${zaklad}/${uid}`, u); pocet.zmeneno++; }
      });
    } else if (je.status === 'cancelled' || je.extendedProperties?.private?.[ZNACKA] !== u.extendedProperties.private[ZNACKA]) {
      pridejUkol(async () => { await volani('PUT', `${zaklad}/${uid}`, u); pocet[je.status === 'cancelled' ? 'pridano' : 'zmeneno']++; });
    }
  }
  for (const [uid, je] of jsou) {
    // maze se jen to, co vytvorila aplikace, a jen od zacatku prenaseneho obdobi: starsi historie v kalendari zustava
    if (chci.has(uid) || nechat.has(uid) || je.status === 'cancelled' || !je.extendedProperties?.private?.[ZNACKA]) continue;
    const zacatek = (je.start?.date || je.start?.dateTime || '').slice(0, 10);
    if (!je.recurrence && od && zacatek && zacatek < od) continue;
    // opakovana rada, ktera skoncila pred zacatkem obdobi, se z aplikace uz neposila: i ona zustava jako historie
    const doKdy = (je.recurrence || []).map((r) => /UNTIL=(\d{4})(\d{2})(\d{2})/.exec(r)).find(Boolean);
    if (je.recurrence && od && doKdy && `${doKdy[1]}-${doKdy[2]}-${doKdy[3]}` < od) continue;
    pridejUkol(async () => { try { await volani('DELETE', `${zaklad}/${uid}`); pocet.smazano++; } catch (e) { if (e.status !== 404 && e.status !== 410) throw e; } });
  }
  await postupne(ukoly);
  if (konec) throw konec;
  const nazvy = (seznam) => seznam.slice(0, 5).map((p) => String((p && p.text) || 'bez názvu').slice(0, 80));
  return { kalendar: id, zalozen, celkem: chci.size, ...pocet, vynechano: vynechane.length, vynechane: nazvy(vynechane), odmitnuto: odmitnute.length, odmitnuti: odmitnute[0] || '' };
}

async function prenos(data) {
  if (process.env.AGENDA_VYVOJ) throw new Error('Vývojová verze do Google Kalendáře nic nepřenáší, aby zkušební data neskončila ve skutečném kalendáři.');
  if (jinaSlozkaDat()) throw new Error('Tato složka dat je kopie složky, ve které byl Google Kalendář připojen. Aby kopie nepřepsala skutečný kalendář, přenos je tu zastavený. Chcete-li přenášet odsud, kalendář odpojte a připojte znovu.');
  if (bezi) throw new Error('Přenos právě probíhá.');
  bezi = prenosHned(data || {});
  try {
    const v = await bezi;
    ulozCfg({ ...nastaveni(), posledni: { cas: new Date().toISOString(), celkem: v.celkem, pridano: v.pridano, zmeneno: v.zmeneno, smazano: v.smazano,
      ...(v.vynechano ? { vynechano: v.vynechano, vynechane: v.vynechane } : {}), ...(v.odmitnuto ? { odmitnuto: v.odmitnuto, odmitnuti: v.odmitnuti } : {}) } });
    return { ...v, stav: stav() };
  } catch (e) {
    ulozCfg({ ...nastaveni(), posledni: { cas: new Date().toISOString(), chyba: e.message } });
    throw e;
  } finally { bezi = null; }
}

module.exports = { init, stav, zacatek, navrat, odpojit, prenos };
