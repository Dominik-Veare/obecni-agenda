// AI asistent pro zapisy: volani Google Gemini API (generateContent) primo pres REST.
// Klic se uklada sifrovane pres Windows (Electron safeStorage) a nikdy se nevraci do rozhrani.
const fs = require('fs');
const path = require('path');

let safeStorage = null;
try { if (process.versions.electron) safeStorage = require('electron').safeStorage; } catch (e) { /* bezi mimo Electron */ }

let CFG, TAJNE;
let klicVPameti = null;
// Modely v poradi, v jakem se zkouseji. „auto“ = cela rada: nejdriv nejschopnejsi Flash (uredni cestina, pravni uvaha),
// pri pretizeni nebo nedostupnosti dalsi v poradi. Vsechny jsou stabilni a dostupne i v bezplatnem tarifu (stav 11/2026).
const MODELY = ['gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'];
const VYCHOZI_MODEL = 'auto';
const STARY_VYCHOZI = 'gemini-3.5-flash-lite';

function init(dataDir) {
  CFG = path.join(dataDir, 'ai.json');
  TAJNE = path.join(dataDir, 'ai-klic.bin');
}

const sifrovani = () => !!(safeStorage && safeStorage.isEncryptionAvailable());
function nastaveni() {
  let n = {};
  try { n = JSON.parse(fs.readFileSync(CFG, 'utf8')); } catch (e) { /* zatim nenastaveno */ }
  // drive ulozeny puvodni vychozi model (bez vedome volby uzivatele) se bere jako automaticky vyber
  if (n.model === STARY_VYCHOZI && !n.zvoleno) n.model = VYCHOZI_MODEL;
  return { model: VYCHOZI_MODEL, ...n };
}
function klic() {
  if (klicVPameti) return klicVPameti;
  if (sifrovani() && fs.existsSync(TAJNE)) {
    try { klicVPameti = safeStorage.decryptString(fs.readFileSync(TAJNE)); } catch (e) { /* jiny uzivatel Windows */ }
  }
  return klicVPameti;
}
const verejneNastaveni = () => ({ model: nastaveni().model, modely: MODELY, maKlic: !!klic(), sifrovani: sifrovani() });

function ulozNastaveni({ model, klic: novyKlic, smazatKlic }) {
  const m = String(model || '').trim() || VYCHOZI_MODEL;
  if (!/^[a-z0-9][a-z0-9.\-]{2,80}$/i.test(m)) throw new Error('Neplatný název modelu.');
  fs.writeFileSync(CFG, JSON.stringify({ model: m, zvoleno: true }, null, 2), 'utf8');
  if (smazatKlic) { klicVPameti = null; fs.rmSync(TAJNE, { force: true }); }
  if (novyKlic) {
    klicVPameti = String(novyKlic).trim();
    if (sifrovani()) fs.writeFileSync(TAJNE, safeStorage.encryptString(klicVPameti));
  }
  return verejneNastaveni();
}

// z odpovedi vytahne JSON (model ho obcas obali do ```json … ```)
function prectiJson(text) {
  const t = String(text || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  // odpoved musi byt objekt: null, cislo, text nebo pole jsou platny JSON, ale ne vysledek, se kterym jde pracovat
  const objekt = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : null);
  let v = null;
  try { v = objekt(JSON.parse(t)); } catch (e) { /* zkusi najit prvni objekt */ }
  if (v) return v;
  const a = t.indexOf('{'), b = t.lastIndexOf('}');
  if (a >= 0 && b > a) { try { v = objekt(JSON.parse(t.slice(a, b + 1))); } catch (e) { /* nic */ } }
  if (v) return v;
  throw new Error('AI nevrátila čitelnou odpověď. Zkuste to znovu.');
}

// chyby, ktere za chvili nebo u jineho modelu odezni: pretizeni, limit, vypadek, vyprseny cas
const PRECHODNE = new Set([408, 429, 500, 502, 503, 504]);
const PRERUSENO = 'Práce AI byla přerušena.';
const chybaPreruseni = () => Object.assign(new Error(PRERUSENO), { preruseno: true });

// Model, ktery byl pred chvili pretizeny nebo nedostupny, jde pri automatickem vyberu na konec rady, aby se na nem necekalo znovu.
const ODKLAD = 5 * 60000;
const odlozene = new Map(); // model -> cas, do kdy je odlozeny

// casy v milisekundach; promennymi prostredi je zkracuji zkousky
const cas = (nazev, vychozi) => +process.env[nazev] || vychozi;

// Precte prubezne posilanou odpoved (SSE: radky „data: {…}“) a po kazde casti zavola naCast. Sluzba, ktera posle odpoved vcelku, ma JSON.
async function ctiOdpoved(r, naCast) {
  if (!/event-stream/i.test(r.headers.get('content-type') || '')) { const v = await r.json(); naCast(v); return; }
  const dekoder = new TextDecoder('utf-8');
  let buffer = '';
  const radek = (t) => { if (t.startsWith('data:')) { const d = t.slice(5).trim(); if (d && d !== '[DONE]') naCast(JSON.parse(d)); } };
  for await (const kus of r.body) {
    buffer += dekoder.decode(kus, { stream: true });
    const radky = buffer.split(/\r?\n/);
    buffer = radky.pop();
    radky.forEach(radek);
  }
  radek(buffer);
}

function chybaSluzby(stav, zprava, model) {
  if (stav === 429) return { stav, chyba: `Překročen limit dotazů na Google Gemini. Zkuste to za chvíli. (${zprava})` };
  if (stav === 503) return { stav, chyba: 'Google Gemini je právě přetížený. Zkuste to za chvíli.' };
  if (stav === 404) return { stav, chyba: `Model „${model}“ není dostupný. Zkontrolujte výběr modelu v záložce Nastavení. (${zprava})` };
  if (stav === 400 || stav === 401 || stav === 403) return { stav, chyba: `Google Gemini odmítl požadavek, nejspíš kvůli klíči nebo nastavení. (${zprava})` };
  return { stav, chyba: `Google Gemini vrátil chybu: ${zprava}` };
}

// Jeden pokus u jednoho modelu; vrati { data } nebo { chyba, stav }. Odpoved chodi po castech: naPsani(znaku) se vola, jakmile model
// zacne psat. Dokud mlci, plati limit jednoho pokusu; kdyz uz pise, smi dokoncit (nejdele do konce celeho dotazu), nesmi se ale odmlcet.
async function pokus({ zaklad, model, klic: k, telo, zbyva, preruseni, naPsani }) {
  const vyprselo = { stav: 408, vyprselo: true, chyba: 'Google Gemini neodpověděl včas. Zkuste to znovu, případně zpracujte zápis po částech.' };
  const casy = new AbortController();
  const signal = AbortSignal.any([casy.signal, preruseni]);
  const konec = () => casy.abort();
  const celek = setTimeout(konec, zbyva);
  let ticho = setTimeout(konec, Math.min(cas('AGENDA_AI_POKUS', 120000), zbyva));
  let text = '', duvod = '', blok = '', chyba = null;
  try {
    // klic se posila v hlavicce, ne v adrese: adresy se cestou casteji zapisuji do protokolu
    const r = await fetch(`${zaklad}/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': k }, signal, body: telo,
    });
    if (!r.ok) {
      const odp = await r.json().catch(() => ({}));
      if (signal.aborted) return vyprselo;
      return chybaSluzby(r.status, (Array.isArray(odp) ? odp[0] : odp)?.error?.message || `HTTP ${r.status}`, model);
    }
    await ctiOdpoved(r, (odp) => {
      if (odp?.error) { chyba = chyba || chybaSluzby(+odp.error.code || 500, odp.error.message || 'neznámá chyba', model); return; }
      if (odp?.promptFeedback?.blockReason) blok = odp.promptFeedback.blockReason;
      const kandidat = odp?.candidates?.[0];
      if (kandidat?.finishReason) duvod = kandidat.finishReason;
      const kus = (kandidat?.content?.parts || []).filter((p) => !p.thought).map((p) => p.text || '').join('');
      if (!kus) return;
      text += kus;
      clearTimeout(ticho);
      ticho = setTimeout(konec, cas('AGENDA_AI_TICHO', 30000));
      naPsani(text.length);
    });
  } catch (e) {
    if (signal.aborted) return vyprselo;
    // spojeni se nenavazalo, nebo se odpoved cestou prerusila ci poskodila
    if (text || e instanceof SyntaxError) return { stav: 502, chyba: 'Odpověď Google Gemini se cestou přerušila. Zkuste to znovu.' };
    return { stav: 0, chyba: 'Se službou Google Gemini se nepodařilo spojit. Zkontrolujte připojení k internetu.' };
  } finally { clearTimeout(celek); clearTimeout(ticho); }
  if (chyba) return chyba;
  if (blok) return { stav: 200, chyba: `Google Gemini požadavek zablokoval (${blok}).` };
  if (!text) return { stav: 200, chyba: `Google Gemini nevrátil žádný text${duvod ? ` (${duvod})` : ''}.` };
  if (duvod === 'MAX_TOKENS') return { stav: 200, chyba: 'Odpověď AI byla příliš dlouhá a zkrátila se. Zkuste zápis zpracovat po částech.' };
  try { return { data: prectiJson(text) }; } catch (e) { return { stav: 200, chyba: e.message, necitelne: true }; }
}

// Zavola model s pokyny (system) a zadanim (text nebo pole casti); vrati rozparsovany JSON s polem _model.
// Pretizeny nebo nedostupny model se neopakuje, hned se jde na dalsi v rade; druhe kolo prijde, az kdyz selzou vsechny.
// Kdyz model jen dlouho mlci (premysli, nebo ho Google drzi ve fronte, to se zvenku nepozna), nezahodi se: vedle nej se zepta
// dalsi model a pouzije se odpoved, ktera je hotova driv.
// Nepovinne onStav({ procent, text, cekani }) hlasi prubeh do rozhrani, preruseni (AbortSignal) praci hned ukonci.
async function dotaz(system, zadani, onStav, preruseni = new AbortController().signal) {
  const n = nastaveni();
  const k = klic();
  if (!k) throw new Error('Není zadaný klíč k Google Gemini. Doplňte ho v záložce Nastavení.');
  if (preruseni.aborted) throw chybaPreruseni();
  let procenta = 0;
  const hlas = (procent, text, cekani = false) => {
    procenta = Math.max(procenta, Math.round(procent));
    if (typeof onStav === 'function') { try { onStav({ procent: procenta, text, cekani }); } catch (e) { /* nic */ } }
  };
  const zaklad = process.env.AGENDA_AI_ZAKLAD || 'https://generativelanguage.googleapis.com';
  const zakladniRada = n.model === 'auto' ? MODELY : [n.model, ...MODELY.filter((m) => m !== n.model)];
  const jeOdlozeny = (m) => (odlozene.get(m) || 0) > Date.now();
  // vedome vybrany model se zkousi vzdy prvni
  const pevne = n.model === 'auto' ? [] : [n.model], volne = zakladniRada.filter((m) => !pevne.includes(m));
  const rada = [...pevne, ...volne.filter((m) => !jeOdlozeny(m)), ...volne.filter(jeOdlozeny)];
  const telo = JSON.stringify({
    systemInstruction: { parts: [{ text: system }] },
    contents: [{ role: 'user', parts: Array.isArray(zadani) ? zadani : [{ text: String(zadani || '') }] }],
    generationConfig: { temperature: 0.2, responseMimeType: 'application/json' },
  });
  // jak dlouho se ceka na mlcici model, nez se vedle nej zepta dalsi; u velkych priloh navic cas na odeslani (asi 2 Mbit/s)
  const trpelivost = cas('AGENDA_AI_ZALOHA', 25000) + telo.length / 250;
  // cely dotaz ma strop, aby uzivatel necekal u „AI pracuje…“ bez konce
  const konec = Date.now() + cas('AGENDA_AI_LIMIT', 300000);
  const bezi = new Map(); // model -> { slib, pise }
  const uklid = new AbortController();
  const stop = AbortSignal.any([preruseni, uklid.signal]);
  const dotazane = new Set();
  let fronta = [...rada], znovu = [], kolo = 1, posledni = null, dalsiV = 0, casovac = null, hlaseno = 0;
  let zrusCekani;
  const zruseno = new Promise((r) => { zrusCekani = () => r({ preruseno: true }); });
  preruseni.addEventListener('abort', zrusCekani, { once: true });
  const pockej = (ms) => new Promise((r) => { casovac = setTimeout(() => r({ cas: true }), ms); });
  const spust = (model) => {
    const beh = { pise: false };
    dotazane.add(model);
    beh.slib = pokus({ zaklad, model, klic: k, telo, zbyva: Math.max(3000, konec - Date.now()), preruseni: stop,
      naPsani: (znaku) => {
        beh.pise = true;
        if (Date.now() - hlaseno < 500) return;
        hlaseno = Date.now();
        hlas(50 + Math.min(45, znaku / 250), `Model ${model} píše odpověď (${znaku.toLocaleString('cs-CZ')} znaků)…`);
      } }).then((vysledek) => ({ model, vysledek }));
    bezi.set(model, beh);
    dalsiV = Date.now() + trpelivost;
  };
  const selhalo = () => new Error(`${posledni.chyba} Vyzkoušené modely: ${[...dotazane].join(', ')}.`);
  try {
    while (true) {
      const pise = [...bezi.values()].some((b) => b.pise);
      const jeCas = konec - Date.now() >= 3000 || !posledni;
      if (fronta.length && jeCas && !pise && (!bezi.size || Date.now() >= dalsiV)) {
        const model = fronta.shift(), mlci = [...bezi.keys()];
        hlas(15 + dotazane.size * 8, mlci.length ? `Model ${mlci.join(', ')} zatím neodpověděl, současně se ptám modelu ${model}…`
          : kolo > 1 ? `Znovu zkouším model ${model}…` : posledni ? `Přecházím na záložní model ${model}…` : `Podklady odeslány, čekám na model ${model}…`, mlci.length > 0);
        spust(model);
      }
      if (!bezi.size) {
        if (kolo > 1 || !znovu.length || !jeCas) throw selhalo();
        const prodleva = cas('AGENDA_AI_PAUZA', 1500) + Math.random() * 500;
        hlas(procenta, `Všechny modely jsou právě zaneprázdněné, za ${Math.ceil(prodleva / 1000)} s to zkusím znovu…`, true);
        if ((await Promise.race([pockej(prodleva), zruseno])).preruseno) throw chybaPreruseni();
        kolo = 2; fronta = znovu; znovu = [];
        continue;
      }
      const cekaSe = [zruseno, ...[...bezi.values()].map((b) => b.slib)];
      if (fronta.length && !pise) cekaSe.push(pockej(Math.max(0, dalsiV - Date.now())));
      const u = await Promise.race(cekaSe);
      clearTimeout(casovac);
      if (u.preruseno || preruseni.aborted) throw chybaPreruseni();
      if (u.cas) continue;
      const { model, vysledek: v } = u;
      bezi.delete(model);
      if (v.data) {
        odlozene.delete(model);
        hlas(100, `Hotovo (model ${model}).`);
        v.data._model = model;
        // schopnejsi modely, ktere odpoved nedodaly (selhaly, byly pomalejsi, nebo jsou po nedavnem pretizeni odlozene)
        const preskocene = zakladniRada.slice(0, Math.max(0, zakladniRada.indexOf(model)));
        if (preskocene.length) v.data._preskoceno = preskocene;
        return v.data;
      }
      posledni = v;
      // klic, nastaveni nebo zablokovany obsah: jiny model nepomuze
      if ([400, 401, 403].includes(v.stav) || (v.stav === 200 && !v.necitelne)) throw new Error(v.chyba);
      if (v.stav === 404 || PRECHODNE.has(v.stav)) odlozene.set(model, Date.now() + ODKLAD);
      // model, ktery neodpovedel ani v celem limitu, se uz znovu nezkousi
      if (!v.vyprselo && (PRECHODNE.has(v.stav) || v.stav === 0 || v.necitelne)) znovu.push(model);
      dalsiV = 0;
    }
  } finally {
    clearTimeout(casovac);
    preruseni.removeEventListener('abort', zrusCekani);
    uklid.abort(); // ukonci dotazy, ktere jeste bezi u pomalejsich modelu
  }
}

// Prepis PDF (i skenu) na prosty text pres Google Gemini (pouziva se pri nahrani stareho zapisu v PDF, kdyz neni pdftotext).
async function extrahujPdf(buf, nazev, preruseni) {
  const pokyny = 'Přepiš přesně a doslovně veškerý čitelný text z přiloženého PDF dokumentu (zápisu ze zasedání zastupitelstva obce). Zachovej členění na odstavce a body programu. Nic si nevymýšlej, nic nekomentuj, nic neshrnuj. Odpověz POUZE jedním JSON objektem: {"text":"<přepsaný text>"}';
  const casti = [
    { inlineData: { mimeType: 'application/pdf', data: buf.toString('base64') } },
    { text: `Přepiš doslovně text ze souboru „${nazev || 'zapis.pdf'}“.` },
  ];
  const v = await dotaz(pokyny, casti, null, preruseni);
  const text = typeof v.text === 'string' ? v.text.trim() : '';
  if (!text) throw new Error('Z PDF se nepodařilo vyčíst žádný text.');
  return { text, _model: v._model };
}

module.exports = { init, verejneNastaveni, ulozNastaveni, dotaz, extrahujPdf };
