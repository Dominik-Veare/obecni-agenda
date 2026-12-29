// Opravy agendy po verzi 1.8.0: poplatky (cisla dokladu, odvozeny variabilni symbol a jeho jednorazovy prevod, vypis z banky),
// smlouvy (cislo, den splatnosti, halere, vyber spisu), uredni deska (pozvanka visi do zasedani, evidence podle roku),
// rozpocet (cteni castek, mazani radku), projekty (halere), export kalendare (konec pred pulnoci, vyjimky, stale UID),
// Google Kalendar (slozka dat, vadne polozky, ulozeni id kalendare, vypadky spojeni, opakovani po chybe, vyvojova verze)
// a AI (necitelna odpoved, casove limity, navrh pres zalozky, slozeni zasedani, nacitani nastaveni).
// Google i AI bezi jen proti mistni napodobene sluzbe, kterou zkouska sama spousti; ven nic neodchazi. Vsechna data jsou vymyslena.
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { REPO, PORT, PORT_CIZI, ADRESA_CIZI, cekej, spustServer, zastavServer, novaData, vychozi, data, ok, rovno, stranka, zalozka, ulozeno, prekresleno, vypln, hlavni, pozadavek, krokZasedani, bodZasedani } = require('./spolecne');

// sluzba aplikace i moduly serveru nactene primo do zkousky (gkalendar.js, ai.js) smeji mluvit jen s mistni napodobeninou
process.env.AGENDA_GOOGLE = ADRESA_CIZI;
process.env.AGENDA_GOOGLE_LIMIT = '1200';
process.env.AGENDA_AI_ZAKLAD = ADRESA_CIZI;
process.env.AGENDA_AI_PAUZA = '20';
delete process.env.AGENDA_AI_LIMIT;

hlavni(async () => {
  console.log('Z28 opravy agendy: poplatky, smlouvy, deska, rozpocet, projekty, export kalendare, Google Kalendar, AI');
  const pad = (n) => String(n).padStart(2, '0');
  const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const plus = (s, n) => { const d = new Date(s + 'T12:00:00'); d.setDate(d.getDate() + n); return iso(d); };
  const posun = (n) => plus(iso(new Date()), n);
  const cz = (s) => { const [y, m, d] = s.split('-'); return `${+d}. ${+m}. ${y}`; };
  const d8 = (s) => s.replace(/-/g, '');
  const mezery = (t) => String(t || '').replace(/[  ]/g, ' ');
  const R = new Date().getFullYear();
  const az = async (f, limit = 15000) => { const t = Date.now(); while (Date.now() - t < limit) { if (await f()) return true; await cekej(100); } return false; };
  const cti = (pg) => async (sel) => mezery(await pg.evaluate((s) => document.querySelector(s)?.innerText || '', sel));
  const bezSite = (chyby) => chyby.filter((c) => !/Failed to load resource|ERR_/.test(c));
  // cast zkousky, ktera spadne, nezastavi ostatni casti: ohlasi se jako chyba a pokracuje se dal
  const cast = async (nazev, f) => {
    console.log(`- ${nazev}`);
    try { await f(); } catch (e) { ok(false, `${nazev}: cast zkousky dobehla bez padu`, String((e && e.stack) || e).split('\n').slice(0, 4).join(' | ')); }
  };

  // ---------- napodobena sluzba: Google (prihlaseni, kalendar) a Gemini na jednom portu ----------
  const CID = 'zkouska-28.apps.googleusercontent.com', TAJNE = 'ZkusebniTajemstvi28';
  // g.hak = funkce, ktera muze volani kalendare vyridit jinak (chyba, vypadek spojeni, mlceni); vraci true, kdyz odpovedela sama
  const g = { souhlasy: [], volani: [], kalendare: {}, udalosti: {}, poradi: 0, hak: null };
  // aiF.odpoved(zadost) vraci { text } | { stav } | { viset: true } (zadna odpoved) | { rozdelane: true } (hlavicky a kus tela)
  const aiF = { prijato: [], odpoved: () => ({ text: '{}' }) };
  const visi = new Set();
  const sluzba = http.createServer((req, res) => {
    const url = new URL(req.url, ADRESA_CIZI);
    const casti = [];
    req.on('data', (c) => casti.push(c));
    req.on('end', async () => {
      const telo = Buffer.concat(casti).toString('utf8');
      const json = (stav, v) => { res.writeHead(stav, { 'Content-Type': 'application/json' }); res.end(v === undefined ? '' : JSON.stringify(v)); };
      const chyba = (stav, duvod, zprava) => json(stav, { error: { code: stav, message: zprava || `chyba ${duvod}`, errors: [{ reason: duvod }] } });
      const viset = () => { visi.add(res); };
      try {
        // --- Gemini
        if (url.pathname.startsWith('/v1beta/')) {
          const d = JSON.parse(telo);
          const z = { model: decodeURIComponent((/models\/([^:]+):(?:streamG|g)enerateContent/.exec(url.pathname) || [])[1] || ''), zadani: d.contents?.[0]?.parts?.[0]?.text || '', klic: req.headers['x-goog-api-key'] };
          aiF.prijato.push(z);
          const o = await aiF.odpoved(z);
          if (o.viset) return viset();
          if (o.rozdelane) { res.writeHead(200, { 'Content-Type': 'application/json' }); res.write('{"candidates":[{"content":{"parts":[{"text":"'); return viset(); }
          if (o.stav) return json(o.stav, { error: { message: `chyba ${o.stav}` } });
          return json(200, { candidates: [{ content: { parts: [{ text: o.text }] }, finishReason: 'STOP' }] });
        }
        // --- Google: souhlas a tokeny
        if (url.pathname === '/o/oauth2/v2/auth') {
          const q = Object.fromEntries(url.searchParams); g.souhlasy.push(q);
          res.writeHead(302, { Location: `${q.redirect_uri}?code=KOD-${g.souhlasy.length}&state=${encodeURIComponent(q.state)}&scope=${encodeURIComponent(q.scope)}` }); return res.end();
        }
        if (url.pathname === '/token') {
          const q = Object.fromEntries(new URLSearchParams(telo));
          if (q.client_id !== CID || q.client_secret !== TAJNE) return json(401, { error: 'invalid_client' });
          if (q.grant_type === 'authorization_code') {
            const s = g.souhlasy[g.souhlasy.length - 1];
            if (q.code !== `KOD-${g.souhlasy.length}` || q.redirect_uri !== s.redirect_uri || crypto.createHash('sha256').update(q.code_verifier || '').digest('base64url') !== s.code_challenge) return json(400, { error: 'invalid_grant' });
            return json(200, { access_token: 'pristup-1', expires_in: 3600, refresh_token: 'obnovovaci-1', scope: s.scope, token_type: 'Bearer' });
          }
          if (q.grant_type === 'refresh_token' && q.refresh_token === 'obnovovaci-1') return json(200, { access_token: 'pristup-2', expires_in: 3600 });
          return json(400, { error: 'invalid_grant' });
        }
        if (url.pathname === '/revoke') return json(200, {});
        if (!url.pathname.startsWith('/calendar/v3/')) return json(404, {});
        // --- Google: kalendar
        if (!/^Bearer pristup-/.test(req.headers.authorization || '')) return chyba(401, 'authError');
        const cesta = url.pathname.slice('/calendar/v3'.length);
        const d = telo ? JSON.parse(telo) : {};
        g.volani.push(`${req.method} ${cesta}`);
        if (g.hak && await g.hak({ metoda: req.method, cesta, d, req, chyba, viset })) return;
        let m;
        if (cesta === '/calendars' && req.method === 'POST') { const id = `kal${++g.poradi}@group.calendar.google.com`; g.kalendare[id] = d; g.udalosti[id] = {}; return json(200, { id, ...d }); }
        if ((m = /^\/calendars\/([^/]+)$/.exec(cesta)) && req.method === 'GET') { const id = decodeURIComponent(m[1]); return g.kalendare[id] ? json(200, { id, ...g.kalendare[id] }) : chyba(404, 'notFound'); }
        if ((m = /^\/calendars\/([^/]+)\/events(?:\/([^/]+))?$/.exec(cesta))) {
          const u = g.udalosti[decodeURIComponent(m[1])];
          if (!u) return chyba(404, 'notFound');
          if (!m[2] && req.method === 'GET') {
            const vse = Object.values(u).filter((x) => url.searchParams.get('showDeleted') === 'true' || x.status !== 'cancelled');
            const od = +(url.searchParams.get('pageToken') || 0);
            return json(200, { items: vse.slice(od, od + 40), ...(od + 40 < vse.length ? { nextPageToken: String(od + 40) } : {}) });
          }
          if (!m[2] && req.method === 'POST') {
            if (!/^[a-v0-9]{5,1024}$/.test(d.id || '')) return chyba(400, 'invalid');
            if (u[d.id]) return chyba(409, 'duplicate');
            u[d.id] = d; return json(200, d);
          }
          if (m[2] && req.method === 'PUT') { if (!u[m[2]]) return chyba(404, 'notFound'); u[m[2]] = { ...d, id: m[2] }; return json(200, u[m[2]]); }
          if (m[2] && req.method === 'DELETE') { if (!u[m[2]]) return chyba(404, 'notFound'); if (u[m[2]].status === 'cancelled') return chyba(410, 'deleted'); u[m[2]].status = 'cancelled'; res.writeHead(204); return res.end(); }
        }
        json(404, {});
      } catch (e) { if (!res.headersSent) json(500, { error: { message: `napodobenina: ${e.message}` } }); }
    });
  });
  await new Promise((hotovo, chyba) => { sluzba.once('error', chyba); sluzba.listen(PORT_CIZI, '127.0.0.1', hotovo); });
  const jeVypis = (metoda, cesta) => metoda === 'GET' && /^\/calendars\/[^/]+\/events$/.test(cesta);
  const jeVlozeni = (metoda, cesta) => metoda === 'POST' && /^\/calendars\/[^/]+\/events$/.test(cesta);
  const vsechny = () => Object.values(g.udalosti).flatMap((u) => Object.values(u));
  const udalost = (nazev) => vsechny().find((x) => x.summary === nazev);
  const ziva = (nazev) => vsechny().find((x) => x.summary === nazev && x.status !== 'cancelled');
  const zive = () => vsechny().filter((x) => x.status !== 'cancelled');

  // ================= A: agenda v prohlizeci =================
  // svatek aspon 70 dni zpet (tedy pred zacatkem exportovaneho obdobi), na ktery vychazi uredni den zkusebni rady
  const SVATKY = ['01-01', '05-01', '05-08', '07-05', '07-06', '09-28', '10-28', '11-17', '12-24', '12-25', '12-26'];
  let SVATEK = '';
  for (let n = 70; n < 500 && !SVATEK; n++) if (SVATKY.includes(posun(-n).slice(5))) SVATEK = posun(-n);

  const obecA = vychozi();
  obecA.verze = 3;
  const zasedani = (id, cislo, datum, probehlo, dalsi = {}) => ({ id, cislo, datum, cas: '18:00', misto: 'Obecní úřad', probehlo, zapisHotov: probehlo, zverejneno: probehlo, pritomni: [], omluveni: [],
    zapisovatel: '', overovatel1: '', overovatel2: '', hoste: '', konec: '', vyhotoveno: '', soubory: [], body: [], ...dalsi });
  obecA.zasedani = [zasedani('zasA', 21, posun(30), false), zasedani('zasB', 20, posun(-10), true)];
  obecA.terminy = [{ id: 'tx1', nazev: 'Podat výkaz', datum: posun(7), popis: '', hotovo: false },
    { id: 'dup', nazev: 'Dvojí termín', datum: posun(8), popis: '', hotovo: false }, { id: 'dup', nazev: 'Dvojí termín', datum: posun(9), popis: '', hotovo: false }];
  const ud = (id, nazev, den, cas, dalsi = {}) => ({ id, nazev, typ: 'udalost', datum: den, cas, casDo: '', opakovani: '', do: '', popis: '', ...dalsi });
  obecA.udalosti = [ud('pozde', 'Noční kontrola', posun(5), '23:30'), ud('vecer', 'Večerní schůzka', posun(5), '22:15'), ud('pozde2', 'Pozdní s koncem', posun(6), '23:10', { casDo: '23:40' }),
    ud('pozde3', 'Pozdní přes půlnoc', posun(6), '23:10', { casDo: '01:00' }),
    ud('uradX', 'Úřední hodiny', plus(SVATEK, -56), '17:00', { typ: 'urad', casDo: '19:00', opakovani: 'tyden' }),
    ud('uradStary', 'Úřední hodiny dříve', plus(SVATEK, -2100), '08:00', { typ: 'urad', casDo: '10:00', opakovani: 'tyden' })];
  const poplatnik = (id, jmeno, adresa, dalsi = {}) => ({ id, jmeno, adresa, typ: 'osoba', mesice: {}, osvobozen: false, duvod: '', psi: 0, psiOsvobozen: false, poznamka: '', ...dalsi });
  // poplatky ve stavu pred opravou: bez znacky vsPravidlo, symboly se dosud odvozovaly z prvniho cisla v adrese
  obecA.poplatky = { odpady: { sazba: 600, splatky: ['03-31', '06-30'] }, psi: { sazba1: 70, sazba2: 100, splatnost: '03-31' }, ucet: '', platby: [], poplatnici: [
    poplatnik('p1', 'Adam Zkušební', 'Ukázková 12'), poplatnik('p2', 'Bohumil Zkušební', 'č. p. 12'), poplatnik('p3', 'Cyril Chatař', 'Ukázková ev. č. 3'),
    poplatnik('p4', 'Dana Vlastnice', 'Ukázková 40', { typ: 'nemovitost' }), poplatnik('p5', 'Emil Přespolní', 'Praha, Dlouhá 7'), poplatnik('p6', 'Františka Místní', 'Ukázková 7'),
    poplatnik('p7', 'Gustav Vzorkovský', 'Vzorkov, Nádražní 55'), poplatnik('p8', 'Hana Vzorkovská', 'Vzorkov, Nádražní 55'),
    poplatnik('p9', 'Ivan Výslovný', 'Kladno 9', { vs: '777' }), poplatnik('p10', 'Jana Shodná', 'Beroun 777')] };
  // 205 spisu: nabidka spisu ukazuje jen 200 nejnovejsich, vybrany starsi v ni presto musi byt
  obecA.posta = { zkratka: '', zaznamy: Array.from({ length: 205 }, (_, i) => ({ id: `sp${i + 1}`, poradi: i + 1, rok: R, smer: 'vlastni', datum: `${R}-01-02`, zpusob: '', odesilatel: '', cjOdesilatele: '',
    vec: `Zkušební spis ${i + 1}`, vyrizuje: '', lhuta: '', zpusobVyrizeni: '', vyrizeno: `${R}-01-03`, adresat: '', spisZnak: '', skart: '', poznamka: '', dokumenty: [], protokol: [] })) };
  const sml = (id, cislo, dalsi) => ({ id, cislo, nazev: '', druh: 'najem', strana: 'Zkušební nájemce', predmet: '', majetek: '', spis: '', uzavreno: `${R - 1}-01-10`, od: '', do: '', vypoved: null, obnova: false,
    castka: 1000, perioda: 'mesicne', smer: 'prijem', platba: '', zamerTreba: false, usneseni: '', schvaleno: '', dolozka: false, poznamka: '', ukonceno: '', ...dalsi });
  obecA.smlouvy = { zaznamy: [sml('s1', `1/${R}`, { nazev: 'Nájem hospody', platba: '2027-01-31', spis: 'sp1' }),
    sml('s2', `2/${R}`, { nazev: 'Pacht louky', perioda: 'rocne', do: '2027-06-30', obnova: true, vypoved: 3, platba: '2027-03-01' }),
    sml('s3', `5/${R}`, { nazev: 'Výpůjčka klubovny', perioda: 'rocne', do: '2027-06-30', platba: '2027-03-01' }),
    sml('s4', `9/${R - 1}`, { nazev: 'Loňská smlouva', ukonceno: `${R - 1}-12-31` })] };
  obecA.majetek = { zaznamy: [] };
  const vyveseni = (id, nazev, dalsi) => ({ id, nazev, druh: 'jine', puvodce: '', cj: '', vyveseno: '', dni: null, do: '', sejmuto: '', elektronicky: true, vratit: false, vraceno: '', spis: '', zdroj: '', poznamka: '', ...dalsi });
  const EVIDENCE = ['Loni vyvěšeno, stále visí', 'Loni vyvěšeno, letos sejmuto', 'Letos vyvěšeno i sejmuto', 'Loni vyvěšeno i sejmuto'];
  obecA.deska = { zaznamy: [
    vyveseni('dA', 'Pozvánka na 21. zasedání', { druh: 'zasedani', zdroj: 'zasedani:zasA', vyveseno: posun(-2), dni: 7 }),
    vyveseni('dB', 'Pozvánka na 20. zasedání', { druh: 'zasedani', zdroj: 'zasedani:zasB', vyveseno: posun(-30), dni: 7, sejmuto: posun(-12) }),
    vyveseni('dZ', 'Záměr pronajmout louku', { druh: 'zamer', vyveseno: posun(-2), dni: 15, spis: 'sp2' }),
    vyveseni('eA', EVIDENCE[0], { vyveseno: `${R - 1}-11-20` }), vyveseni('eB', EVIDENCE[1], { vyveseno: `${R - 1}-12-20`, sejmuto: `${R}-01-05` }),
    vyveseni('eD', EVIDENCE[2], { vyveseno: `${R}-01-02`, sejmuto: `${R}-01-20` }), vyveseni('eC', EVIDENCE[3], { vyveseno: `${R - 1}-10-01`, sejmuto: `${R - 1}-10-20` })] };

  await spustServer(novaData('z28-agenda', obecA));
  const p = await stranka();
  p.setDefaultTimeout(10000);
  const text = cti(p);
  const vsPole = 'aside input[data-path$=".vs"]';
  const vyber = async (id) => { await p.click(`tr[data-act=pop-vybrat][data-id=${id}]`); await p.waitForSelector(vsPole); };

  await cast('poplatky: odvozeny variabilni symbol a jeho prevod', async () => {
    await zalozka(p, 'poplatky');
    const adresy = [['Ukázková 12', 'osoba', '12'], ['12', 'osoba', '12'], ['č.p. 012', 'osoba', '12'], ['Ukázková čp 5', 'osoba', '5'], ['číslo popisné 8', 'osoba', '8'], ['Ukázková ev. č. 3', 'osoba', ''],
      ['Ukázková e. č. 3', 'osoba', ''], ['evidenční číslo 4', 'osoba', ''], ['Vzorkov, Nádražní 55', 'osoba', ''], ['Ukázková 40', 'nemovitost', ''], ['Ukázková', 'osoba', '']];
    rovno(await p.evaluate((a) => a.map(([adresa, typ]) => vsOdvozeny({ adresa, typ })), adresy), adresy.map((x) => x[2]),
      'symbol se odvodi jen z cisla popisneho v obci: ne z evidencniho cisla, z adresy mimo obec ani u vlastnika nemovitosti');
    // [ulozeny symbol, platny symbol] po nacteni starsich dat
    rovno(await p.evaluate(() => Object.fromEntries(db.poplatky.poplatnici.map((q) => [q.id, [q.vs || '', vsPoplatnika(q)]]))),
      { p1: ['', '12'], p2: ['', '12'], p3: ['3', '3'], p4: ['40', '40'], p5: ['', ''], p6: ['', '7'], p7: ['55', '55'], p8: ['55', '55'], p9: ['777', '777'], p10: ['', ''] },
      'prevod starsich dat: dosavadni symbol se zapise tam, kde by ho nove pravidlo zmenilo; symbol sdileny s jinou adresou zustane jen te v obci nebo te, ktera ho ma zadany');
    await vyber('p1');
    rovno([await p.getAttribute(vsPole, 'placeholder'), (await text('#pop-domacnost')).includes('Bohumil Zkušební')], ['12 (číslo z adresy)', true], 'adresa v obci: symbol z cisla popisneho a spolecna domacnost zustavaji');
    await vyber('p5');
    rovno([await p.getAttribute(vsPole, 'placeholder'), await p.inputValue(vsPole), !!(await p.$('#pop-domacnost'))], ['není', '', false], 'poplatnik s adresou mimo obec uz neni v domacnosti se stejnym cislem v obci');
    await vyber('p3');
    rovno(await p.inputValue(vsPole), '3', 'u evidencniho cisla je dosavadni symbol videt jako zadany');
    // novy poplatnik: symbol se odvozuje uz jen podle noveho pravidla
    await p.click('button[data-act=pop-pridat]');
    await vypln(p, 'aside input[data-path$=".adresa"]', 'Ukázková ev. č. 8');
    const evidencni = await p.getAttribute(vsPole, 'placeholder');
    await vypln(p, 'aside input[data-path$=".adresa"]', 'Ukázková 8');
    const popisne = await p.getAttribute(vsPole, 'placeholder');
    await p.selectOption('aside select[data-path$=".typ"]', 'nemovitost');
    await prekresleno(p);
    rovno([evidencni, popisne, await p.getAttribute(vsPole, 'placeholder')], ['není', '8 (číslo z adresy)', 'není'], 'novy poplatnik: evidencni cislo a vlastnik nemovitosti symbol nedostanou, cislo popisne ano');
    await p.click('button[data-act=pop-smazat]');
    await ulozeno(p);
    let d = await data();
    rovno([d.poplatky.vsPravidlo, d.poplatky.poplatnici.map((q) => q.vs || '').join(',')], [2, ',,3,40,,,55,55,777,'], 'prevod symbolu se ulozi do dat i se znackou, ze probehl');
    // prevod je jednorazovy: symbol, ktery uzivatel potom smaze, se po dalsim spusteni nevrati
    await vyber('p3');
    await vypln(p, vsPole, '');
    await ulozeno(p);
    await p.reload();
    await p.waitForSelector('nav button');
    rovno(await p.evaluate(() => { const q = db.poplatky.poplatnici.find((x) => x.id === 'p3'); return [q.vs || '', vsPoplatnika(q)]; }), ['', ''], 'prevod probehne jen jednou: rucne smazany symbol se po novem nacteni neobnovi');
    await zalozka(p, 'poplatky');
    await vyber('p9');
    await vypln(p, 'aside input[data-path$=".psi"]', '2.7');
    rovno(await p.evaluate(() => db.poplatky.poplatnici.find((x) => x.id === 'p9').psi), 2, 'pole pro pocty (bez kroku) zustavaji celociselna');
    await vypln(p, 'aside input[data-path$=".psi"]', '0');
  });

  await cast('poplatky: cisla dokladu a vypis z banky', async () => {
    p.prijmout = true;
    await zalozka(p, 'poplatky');
    const castky = [['1 250,50', 1250.5], ['1 250,50', 1250.5], ['1.250,50', 1250.5], ['1,250.50', 1250.5], ['1250.5', 1250.5], ['-300', -300], ['−300', -300], ['300,00-', -300], ['1 250 Kč', 1250],
      ['1.250', 1250], ['12,500', 12500], ['0,500', 0.5], ['1.234.567', 1234567], ['12,5', 12.5], ['+50', 50], ['abc', 'NaN'], ['-', 'NaN'], ['', 'NaN']];
    rovno(await p.evaluate((t) => t.map(([x]) => { const n = castkaZTextu(x); return Number.isNaN(n) ? 'NaN' : n; }), castky), castky.map((x) => x[1]),
      'cteni castky: ceske i anglicke oddelovace, minus pred i za cislem, mena; bez cislice neni cislo');
    const zaplat = async (castka, den) => { await p.fill('#pl-castka', String(castka)); if (den) await p.fill('#pl-datum', den); await p.click('button[data-act=pop-platba]'); };
    const doklady = () => p.evaluate(() => db.poplatky.platby.map((x) => x.cislo));
    await vyber('p1');
    await zaplat(300);
    const prvni = await doklady();
    await p.click('aside button[data-act=pop-platba-smazat]');
    await zaplat(300);
    rovno([prvni, await doklady(), await p.evaluate((r) => db.poplatky.posledniDoklad[r], String(R))], [[`${R}/001`], [`${R}/002`], 2], 'cislo dokladu smazane platby se podruhe neprideli');
    await vyber('p2');
    await zaplat(100, `${R - 1}-12-30`);
    rovno((await doklady()).at(-1), `${R - 1}/001`, 'doklady se cisluji zvlast v kazdem roce podle data platby');

    const vypis = async (t) => { await p.click('button[data-act=vypis-otevrit]'); await p.waitForSelector('#vyp-text'); await vypln(p, '#vyp-text', t); await p.waitForSelector('#vyp-tabulka'); };
    // [zaskrtnuto (null = bez zaskrtavatka), datum, co se zapise]
    const radky = () => p.$$eval('#vyp-tabulka tr', (r) => r.slice(1).map((x) => { const z = x.querySelector('input[type=checkbox]'); return [z ? z.checked : null, x.cells[1].innerText.replace(/\s+/g, ' ').trim(), x.cells[5].innerText.replace(/\s+/g, ' ').trim()]; }));
    const tlacitko = async () => mezery(await p.innerText('button[data-act=vypis-zapsat]'));
    const zaskrtni = async (i) => { await p.locator('#vyp-tabulka input[data-act-change=vyp-vyber]').nth(i).click(); await prekresleno(p); };
    const zapis = async () => { await p.click('button[data-act=vypis-zapsat]'); await p.waitForSelector('#vyp-hotovo'); return text('#vyp-hotovo'); };
    // dva stejne pohyby (den, castka, symbol), zapise se jen prvni
    const VYPIS_A = `Datum;Částka;Variabilní symbol;Název protiúčtu;Zpráva pro příjemce;ID pohybu\n15.03.${R};200,00;7;Františka Místní;poplatky;A100\n15.03.${R};200,00;7;Františka Místní;poplatky;A101`;
    await vypis(VYPIS_A);
    const oba = await radky();
    await zaskrtni(1);
    rovno([oba, await tlacitko(), await zapis()], [[[true, `15. 3. ${R}`, 'Františka Místní: odpady 200 Kč'], [true, `15. 3. ${R}`, 'Františka Místní: odpady 200 Kč']], 'Zapsat 1 platbu (200 Kč)', `Z výpisu zapsána 1 platba za rok ${R}, celkem 200 Kč.`],
      'vypis: dve stejne platby se nabidnou obe, zapsat jde jen jedna');
    // tentyz vypis v jine podobe (jine sloupce, bez cisla pohybu, jiny text): zapsany pohyb se pozna podle dne, castky a symbolu
    await vypis(`Datum zaúčtování;Objem;VS;Poznámka\n${R}-03-15;200.00;0007;platba 1\n${R}-03-15;200.00;0007;platba 2`);
    rovno([await radky(), await tlacitko()], [[[null, `15. 3. ${R}`, 'už zapsáno'], [true, `15. 3. ${R}`, 'Františka Místní: odpady 200 Kč']], 'Zapsat 1 platbu (200 Kč)'],
      'vypis v jine podobe: uz zapsany pohyb se nenabidne podruhe, druhy stejny pohyb ano');
    await zapis();
    await vypis(VYPIS_A);
    rovno([(await radky()).map((x) => x[2]), await p.isDisabled('button[data-act=vypis-zapsat]')], [['už zapsáno', 'už zapsáno'], true], 'po zapsani obou pohybu uz puvodni vypis nenabidne nic');
    await p.click('button[data-act=vypis-zavrit]');
    // platba s datem z jineho roku, castka s teckou jako oddelovacem tisicu, vydaj a radek bez castky
    await vypis(`Datum;Částka;VS;Zpráva\n28.12.${R - 1};150,00;12;loni\n05.02.${R};1.250,50;12;letos\n06.02.${R};300,00-;12;vratka\n07.02.${R};bez castky;12;nic`);
    const karta = await text('.card.import');
    rovno([await radky(), await tlacitko(), karta.includes('1 výdaj přeskočen, 1 řádek bez data nebo částky')],
      [[[false, `28. 12. ${R - 1} rok ${R - 1}`, 'Adam Zkušební: odpady 150 Kč'], [true, `5. 2. ${R}`, 'Adam Zkušební: odpady 300 Kč Bohumil Zkušební: odpady 500 Kč přeplatek 450,5 Kč se nezapíše']], 'Zapsat 1 platbu (800 Kč)', true],
      'vypis: platba z jineho roku je oznacena rokem a neni zaskrtnuta, castka 1.250,50 se precte spravne, vydaj a necitelny radek se preskoci');
    await zaskrtni(0);
    rovno([await tlacitko(), await zapis()], ['Zapsat 2 platby (800 Kč)', `Z výpisu zapsány 3 platby za rok ${R}, celkem 800 Kč. Přeplatek 600,5 Kč uložen do poznámky platby.`], 'platbu z jineho roku jde zaskrtnout a zapsat k otevrenemu roku');
    await ulozeno(p);
    const d = await data();
    const lonska = d.poplatky.platby.find((x) => x.datum === `${R - 1}-12-28`) || {};
    rovno([d.poplatky.platby.map((x) => x.cislo).sort(), d.poplatky.posledniDoklad, [lonska.rok, lonska.cislo]],
      [[`${R - 1}/001`, `${R - 1}/002`, `${R}/002`, `${R}/003`, `${R}/004`, `${R}/005`, `${R}/006`], { [R - 1]: 2, [R]: 6 }, [R, `${R - 1}/002`]], 'cisla dokladu jsou jedinecna a nejvyssi pridelene cislo kazdeho roku je ulozene');
  });

  await cast('smlouvy', async () => {
    p.prijmout = true;
    await zalozka(p, 'smlouvy');
    await p.click('button[data-act=sml-nova]');
    rovno(await p.evaluate(() => db.smlouvy.zaznamy.at(-1).cislo), `6/${R}`, 'nova smlouva dostane cislo o jedna vyssi nez nejvyssi v roce (ne podle poctu smluv)');
    await p.click('.dok.otevreny button[data-act=sml-smazat]');
    const otevri = async (id) => { await p.click(`button[data-act=sml-upravit][data-id=${id}]`); await p.waitForSelector(`#sml-${id}.otevreny`); };
    const splatnost = (id) => p.evaluate((x) => { const s = smlouva(x); return [s.platba, s.platbaDen ?? null]; }, id);
    const zaplaceno = async (id) => { await p.click('.dok.otevreny button[data-act=sml-zaplaceno]'); return splatnost(id); };
    await otevri('s1');
    rovno(await p.$eval('.dok.otevreny select[data-path$=".spis"]', (el) => [el.value, el.options.length, el.selectedOptions[0].textContent]), ['sp1', 202, `1/${R} · Zkušební spis 1`],
      'vyber spisu u smlouvy: vybrany spis je v nabidce, i kdyz nepatri mezi 200 nejnovejsich');
    const rada = [];
    for (let i = 0; i < 4; i++) rada.push(await zaplaceno('s1'));
    rovno(rada, [['2027-02-28', 31], ['2027-03-31', 31], ['2027-04-30', 31], ['2027-05-31', 31]], 'mesicni splatnost 31. se v kratsim mesici posune na jeho konec a pak se vraci na 31.');
    await vypln(p, '.dok.otevreny input[data-path$=".platba"]', '2027-06-15');
    rovno(await zaplaceno('s1'), ['2027-07-15', 15], 'rucne zmeneny den splatnosti ma prednost pred zapamatovanym');
    await vypln(p, '.dok.otevreny input[data-path$=".castka"]', '1200.50');
    rovno([await p.getAttribute('.dok.otevreny input[data-path$=".castka"]', 'step'), await p.evaluate(() => smlouva('s1').castka)], ['0.01', 1200.5], 'castka smlouvy se uklada i s haleri');
    await otevri('s2');
    const prodluzovana = await zaplaceno('s2');
    await otevri('s3');
    const koncici = await zaplaceno('s3');
    rovno([prodluzovana, koncici, !!(await p.$('.dok.otevreny button[data-act=sml-zaplaceno]'))], [['2028-03-01', 1], ['', null], false],
      'smlouva, ktera se sama prodluzuje, ma splatnost i po datu konce; u ostatnich splatnost po konci zanikne');
  });

  await cast('uredni deska', async () => {
    await zalozka(p, 'deska');
    await p.click('button[data-act=deska-upravit][data-id=dA]');
    await p.waitForSelector('#ud-dA.otevreny');
    rovno([await p.evaluate(() => deskaNejdrive(deskaZaznam('dA'))), (await text('#ud-dA')).includes(`Nejdříve lze sejmout ${cz(posun(31))}`)], [posun(31), true],
      'pozvanku na zasedani lze sejmout nejdriv den po zasedani, i kdyz 7 dni uplyne driv');
    rovno(await p.evaluate((v) => [deskaNejdrive(deskaZaznam('dZ')), deskaNejdrive({ druh: 'zasedani', zdroj: 'zasedani:zasA', vyveseno: v, dni: 60 }), deskaNejdrive({ druh: 'zasedani', zdroj: 'zasedani:neni', vyveseno: v, dni: 7 })], posun(-2)),
      [posun(14), posun(59), posun(6)], 'jine dokumenty a delsi doba vyveseni se ridi dal poctem dni');
    await vypln(p, '#ud-dA input[data-path$=".do"]', posun(10));
    ok((await text('#ud-dA .hlidky')).includes(`Plánované sejmutí je dřív, než uplyne nejkratší doba vyvěšení (nejdříve ${cz(posun(31))}).`), 'planovane sejmuti pozvanky pred zasedanim vyvola upozorneni', await text('#ud-dA .hlidky'));
    await p.click('button[data-act=deska-pohled][data-p=sejmute]');
    await p.click(`button[data-act=deska-rok][data-r="${posun(-12).slice(0, 4)}"]`);
    ok((await text('#ud-dB .hlidky')).includes(`Pozvánka byla sejmuta před zasedáním (${cz(posun(-10))})`), 'pozvanka sejmuta pred zasedanim ma upozorneni', await text('#ud-dB'));
    rovno(await p.evaluate(([v, s]) => deskaHlidky({ druh: 'zasedani', zdroj: 'zasedani:zasB', vyveseno: v, dni: 7, sejmuto: s, elektronicky: true }).filter((h) => h.includes('sejmuta před')).length, [posun(-30), posun(-10)]), 0,
      'sejmuti v den zasedani upozorneni nevyvola');
    await p.click('button[data-act=deska-pohled][data-p=visi]');
    await p.click('button[data-act=deska-evidence]');
    await p.waitForSelector('#doc');
    const letos = await p.evaluate(() => document.querySelector('#doc').textContent);
    const loni = await p.evaluate((r) => dokumentDeskaEvidence(r), R - 1);
    rovno([letos.includes(`Evidence úřední desky ${R}`), EVIDENCE.map((n) => letos.includes(n)), EVIDENCE.map((n) => loni.includes(n))], [true, [true, true, true, false], [true, true, false, true]],
      'evidence roku obsahuje vse, co v nem viselo: i dokument vyveseny driv a dosud visici nebo sejmuty az v tom roce');
  });

  await cast('rozpocet', async () => {
    p.prijmout = true;
    await zalozka(p, 'rozpocet');
    await p.click('button[data-act=roz-zalozit]');
    const pole = (k) => `#karta-rozpocet input[data-castka$=".${k}"]`;
    const rk = () => p.evaluate((r) => db.rozpocet.roky[r], String(R));
    await vypln(p, pole('prijmy'), '1.250,50');
    await vypln(p, pole('vydaje'), '1,250.50');
    await vypln(p, pole('financovani'), '300,00-');
    await vypln(p, pole('starostaLimit'), '1 250 Kč');
    let b = await rk();
    rovno([b.prijmy, b.vydaje, b.financovani, b.starostaLimit], [1250.5, 1250.5, -300, 1250], 'castky rozpoctu: 1.250,50 i 1,250.50, minus za cislem, mena');
    await vypln(p, pole('prijmy'), '1.250');
    const tecka = (await rk()).prijmy;
    await vypln(p, pole('prijmy'), '12,500');
    rovno([tecka, (await rk()).prijmy], [1250, 12500], 'jediny oddelovac pred trojici cislic je oddelovac tisicu');
    await vypln(p, pole('prijmy'), '5000');
    await vypln(p, pole('prijmy'), 'abc');
    const poTextu = [(await rk()).prijmy, await p.inputValue(pole('prijmy'))];
    await vypln(p, pole('prijmy'), '-');
    const poMinusu = (await rk()).prijmy;
    await vypln(p, pole('prijmy'), '');
    rovno([poTextu, poMinusu, (await rk()).prijmy], [[5000, '5 000'], 5000, null], 'text bez cislice ulozenou castku nezmeni, prazdne pole ji vymaze');
    await p.click('button[data-act=roz-nove]');
    const smazat = '.dok.otevreny button[data-act=roz-polozka-smazat][data-i="0"]';
    await p.waitForSelector(smazat);
    const polozky = () => p.evaluate(() => db.rozpocet.opatreni[0].polozky.map((x) => [x.text, x.vydaj]));
    p.dialogy.length = 0;
    await p.click(smazat);
    rovno([p.dialogy.length, await polozky()], [0, []], 'prazdny radek opatreni se smaze bez ptani');
    await p.click('.dok.otevreny button[data-act=roz-polozka]');
    await p.fill('.dok.otevreny input[data-path$=".polozky.0.text"]', 'Oprava cesty');
    await vypln(p, '.dok.otevreny input[data-castka$=".polozky.0.vydaj"]', '−1 500,50');
    p.prijmout = false; p.dialogy.length = 0;
    await p.click(smazat);
    const poOdmitnuti = [p.dialogy.map((x) => x.text), await polozky()];
    p.prijmout = true;
    await p.click(smazat);
    rovno([poOdmitnuti, await polozky()], [[['Smazat položku „Oprava cesty“ z rozpočtového opatření č. 1?'], [['Oprava cesty', -1500.5]]], []], 'vyplneny radek opatreni se maze az po potvrzeni');
  });

  await cast('projekty', async () => {
    p.prijmout = true;
    await zalozka(p, 'projekty');
    await p.click('button[data-act=prj-novy]');
    await p.fill('#prj-nazev', 'Oprava hřbitovní zdi');
    await p.check('input.prj-soucast[value=chodnik]');
    await p.click('button[data-act=prj-zalozit]');
    await p.waitForSelector('.krok');
    await p.click('button[data-act=prj-pohled][data-p=penize]');
    await p.click('button[data-act=prj-polozka]');
    const cp = (k) => `input[data-path="projekty.0.${k}"]`;
    await vypln(p, cp('rozpocet.0.plan'), '1250.50');
    await vypln(p, cp('rozpocet.0.skutecnost'), '999.99');
    await p.click('button[data-act=prj-dotace-pridat]');
    await p.waitForSelector(cp('dotace.0.podil'));
    await vypln(p, cp('dotace.0.podil'), '85.5');
    await vypln(p, cp('dotace.0.schvaleno'), '100000.25');
    rovno(await p.evaluate(() => { const x = db.projekty[0]; return [x.rozpocet[0].plan, x.rozpocet[0].skutecnost, x.dotace[0].podil, x.dotace[0].schvaleno]; }), [1250.5, 999.99, 85.5, 100000.25], 'penize projektu a dotace se ukladaji i s haleri');
  });

  await cast('export kalendare', async () => {
    const kal = await p.evaluate(() => { const [od, doDne] = obdobiExportu(); return { od, doDne, polozky: kalendarPolozky(od, doDne), ics: kalendarIcs(od, doDne) }; });
    const pol = (uid) => kal.polozky.find((x) => x.uid === uid) || {};
    rovno([pol('e-pozde').konec, pol('e-vecer').konec, pol('e-pozde2').konec, pol('e-pozde3').konec, kal.ics.includes(`DTSTART;TZID=Europe/Prague:${d8(posun(5))}T233000\r\nDTEND;TZID=Europe/Prague:${d8(posun(5))}T235900`)],
      ['23:59', '23:15', '23:40', '23:59', true], 'udalost zacinajici po 23. hodine konci ve 23:59 tehoz dne, jinak trva hodinu nebo do zadaneho konce');
    const vyjimky = pol('e-uradX').vyjimky || [], stare = pol('e-uradStary').vyjimky || [];
    ok(SVATEK < kal.od && vyjimky.includes(SVATEK) && vyjimky.every((x) => x >= plus(SVATEK, -56)) && kal.ics.includes(`EXDATE;TZID=Europe/Prague:${d8(SVATEK)}T170000`),
      'vyjimky urednich hodin o svatcich pokryvaji celou radu, i svatky pred zacatkem exportovaneho obdobi', { SVATEK, od: kal.od, vyjimky });
    ok(stare.includes(SVATEK) && stare.every((x) => x >= plus(kal.od, -1100)), 'u dlouho bezici rady se vyjimky pocitaji nejvys asi tri roky zpet', stare.slice(0, 3));
    rovno([pol('t_tx1').den, pol('z_zasA').cas, kal.polozky.filter((x) => x.uid.startsWith('t_dup')).map((x) => x.uid).sort(), kal.ics.includes('UID:t_tx1@ukazkova-agenda')],
      [posun(7), '18:00', [`t_dup-${posun(8)}`, `t_dup-${posun(9)}`], true], 'jednorazova polozka ma oznaceni bez data; den v nem je jen u klice, ktery je v obdobi vickrat');
    rovno(await p.evaluate((den) => { db.terminy.find((t) => t.id === 'tx1').datum = den; const [od, doDne] = obdobiExportu(); return kalendarPolozky(od, doDne).filter((x) => x.text === 'Podat výkaz').map((x) => [x.uid, x.den]); }, posun(11)),
      [['t_tx1', posun(11)]], 'po posunuti terminu zustava oznaceni polozky stejne');
    rovno(bezSite(p.chyby), [], 'agenda: zadne chyby stranky');
  });
  await p.context().close();

  // ================= B: Google Kalendar =================
  const cely = (uid, den, nazev, dalsi = {}) => ({ uid, den, denDo: plus(den, 1), text: nazev, ...dalsi });
  const sCasem = (uid, den, cas, konec, nazev, dalsi = {}) => ({ uid, den, cas, konec, text: nazev, ...dalsi });
  const A = cely('api-a', posun(3), 'Celodenní A'), B = sCasem('api-b', posun(4), '18:00', '19:00', 'S časem B'), C = cely('api-c', posun(5), 'Opakovaná C', { pravidlo: 'FREQ=WEEKLY', vyjimky: [posun(12)] });
  const D = cely('api-d', posun(6), 'Celodenní D'), E = cely('api-e', posun(7), 'Celodenní E'), K = sCasem('api-k', posun(8), '10:00', '11:00', 'Zůstává K'), N = cely('api-n', posun(9), 'Nová platná');
  const zaklad = [A, B, C, D, E, K];
  const vadne = [cely('v1', '2027-02-31', 'Vadná 1 (den, který není)'), sCasem('v2', posun(3), '24:00', '24:30', 'Vadná 2 (čas)'), sCasem('v3', posun(3), '18:00', '17:00', 'Vadná 3 (konec před začátkem)'),
    { uid: 'v4', den: posun(3), denDo: posun(3), text: 'Vadná 4 (konec celodenní)' }, cely('v5', posun(3), 'Vadná 5 (výjimka)', { pravidlo: 'FREQ=WEEKLY', vyjimky: ['2027-13-01'] })];
  const SPOJENI = 'S Googlem se nepodařilo spojit. Zkontrolujte připojení k internetu.';
  const NEPLATNA = 'Neplatná data k přenosu.';
  const vypadek = ({ metoda, cesta, chyba }) => { if (!jeVypis(metoda, cesta)) return false; chyba(403, 'forbidden'); return true; };

  const obecG = vychozi();
  obecG.verze = 3; obecG.zasedani = [];
  obecG.terminy = [{ id: 'gt1', nazev: 'Podat výkaz', datum: posun(7), popis: '', hotovo: false }];
  obecG.udalosti = [ud('gspatny', 'Schůzka se špatným časem', posun(4), '25:00'), ud('godm', 'Odmítnutá schůzka', posun(5), '10:00'), ud('gok', 'Pozdní schůzka', posun(6), '23:30')];
  // starsi nastaveni propojeni: jen Client ID, bez otisku slozky dat
  const dirG = novaData('z28-google', obecG, { 'gkalendar.json': { clientId: CID, posledni: null } });
  const cfgG = () => JSON.parse(fs.readFileSync(path.join(dirG, 'gkalendar.json'), 'utf8'));
  const stavG = async () => JSON.parse((await pozadavek('/api/gkalendar/stav')).text);
  const klid = () => az(async () => !(await stavG()).pracuje);
  const prenes = async (telo) => { const r = await pozadavek('/api/gkalendar/prenos', { method: 'POST', body: telo }); let v = null; if (r.stav === 200) { try { v = JSON.parse(r.text); } catch (e) { /* neni JSON */ } } return { stav: r.stav, text: r.text, v }; };
  let KAL = '';
  await spustServer(dirG);

  await cast('Google Kalendar v aplikaci', async () => {
    const otisk = JSON.parse((await pozadavek('/api/verze')).text).data;
    rovno([cfgG().otiskDat, /^[0-9a-f]{16}$/.test(otisk), (await stavG()).jinaSlozkaDat], [otisk, true, false], 'starsi nastaveni propojeni dostane pri spusteni otisk slozky dat');
    const pg = await stranka();
    pg.setDefaultTimeout(10000);
    const textG = cti(pg);
    const prenosy = [];
    pg.on('request', (r) => { if (r.url().endsWith('/api/gkalendar/prenos')) prenosy.push(Date.now()); });
    await pg.evaluate(() => { window.GK_PRODLEVA_ZKOUSKA = 300; });
    // Google jednu udalost odmitne (chyba 400), ostatni prijme
    g.hak = ({ metoda, cesta, d, chyba }) => { if (!jeVlozeni(metoda, cesta) || d.summary !== 'Odmítnutá schůzka') return false; chyba(400, 'invalid', 'Invalid start time.'); return true; };
    await zalozka(pg, 'kalendar');
    await pg.click('button[data-act=kal-export]');
    await pg.waitForSelector('#gk-id');
    const predvyplneno = await pg.inputValue('#gk-id');
    await pg.fill('#gk-tajne', TAJNE);
    const [okno] = await Promise.all([pg.context().waitForEvent('page'), pg.click('button[data-act=gk-pripojit]')]);
    await okno.waitForLoadState();
    const potvrzeni = await okno.innerText('body');
    await okno.close();
    await pg.waitForSelector('#gk-stav');
    const dobehl = await az(async () => { const s = await stavG(); return !!s.posledni && !s.pracuje; });
    await ulozeno(pg);
    KAL = Object.keys(g.kalendare)[0] || '';
    rovno([predvyplneno, potvrzeni.includes('Google Kalendář je připojený'), dobehl, cfgG().otiskDat, cfgG().kalendar, (await data()).gkalendar.kalendar], [CID, true, true, otisk, KAL, KAL],
      'pripojeni: probehne prvni prenos, id zalozeneho kalendare je v nastaveni i v datech a propojeni nese otisk slozky dat');
    let po = (await stavG()).posledni || {};
    rovno([po.chyba || '', po.vynechano, po.vynechane, po.odmitnuto, po.odmitnuti, po.pridano === po.celkem - 1, !!ziva('Podat výkaz'), !!ziva('Schůzka se špatným časem'), !!ziva('Odmítnutá schůzka')],
      ['', 1, ['Schůzka se špatným časem'], 1, 'Invalid start time.', true, true, false, false], 'polozka s neplatnym casem se vynecha, polozka odmitnuta Googlem se ohlasi a ostatni se prenesou');
    rovno([ziva('Pozdní schůzka')?.start.dateTime, ziva('Pozdní schůzka')?.end.dateTime], [`${posun(6)}T23:30:00`, `${posun(6)}T23:59:00`], 'udalost ve 23:30 se do Googlu prenese s koncem ve 23:59');
    await pg.waitForSelector('#gk-vynechano');
    rovno([(await textG('#gk-vynechano')).includes('1 položka se nepřenesla, protože má neplatné datum nebo čas: Schůzka se špatným časem. Opravte ji v kalendáři aplikace.'),
      (await textG('#gk-odmitnuto')).includes('Google odmítl 1 položku: Invalid start time.'), /Poslední přenos .*: \d+ polož/.test(await textG('#gk-posledni'))], [true, true, true], 'karta propojeni rika, co se nepreneslo a proc');
    await pg.evaluate(() => { db.udalosti.find((e) => e.id === 'gspatny').cas = '18:00'; db.udalosti = db.udalosti.filter((e) => e.id !== 'godm'); ulozit(); });
    const opraveno = await az(() => !!ziva('Schůzka se špatným časem'));
    rovno([opraveno, await az(async () => !(await pg.$('#gk-vynechano')) && !(await pg.$('#gk-odmitnuto')), 5000)], [true, true], 'po oprave se polozka prenese a upozorneni zmizi');
    await klid(); await ulozeno(pg);

    // --- chyba prenosu: aplikace to zkusi znovu sama; otisk nepovedeneho prenosu si neuklada
    await pg.evaluate(() => { window.GK_ZNOVU_ZKOUSKA = [1500, 400, 400]; });
    g.hak = vypadek;
    let odkud = prenosy.length;
    await pg.evaluate((den) => { db.terminy.push({ id: 'gt2', nazev: 'Po výpadku', datum: den, popis: '', hotovo: false }); ulozit(); }, posun(9));
    const hlaseni = await az(async () => /se nepovedl: .*zkusí znovu sama/.test(await textG('#gk-posledni')), 6000);
    const predOpravou = prenosy.length - odkud;
    g.hak = null;
    const dohnano = await az(() => !!ziva('Po výpadku'), 8000);
    await klid();
    await az(async () => !/Přenáším/.test(await textG('#gk-posledni')), 3000);
    rovno([hlaseni, predOpravou, dohnano, prenosy.length - odkud, await pg.evaluate(() => gkChyb), /se nepovedl/.test(await textG('#gk-posledni'))], [true, 1, true, 2, 0, false],
      'po chybe se prenos zopakuje sam a tataz data posle znovu, bez dalsi zmeny v aplikaci');
    await pg.evaluate(() => { window.GK_ZNOVU_ZKOUSKA = [300, 300, 300]; });
    g.hak = vypadek;
    odkud = prenosy.length;
    await pg.evaluate((den) => { db.terminy.push({ id: 'gt3', nazev: 'Druhý výpadek', datum: den, popis: '', hotovo: false }); ulozit(); }, posun(10));
    const ctyri = await az(() => prenosy.length - odkud >= 4, 10000);
    await cekej(1500);
    rovno([ctyri, prenosy.length - odkud, /se nepovedl/.test(await textG('#gk-posledni')), /zkusí znovu sama/.test(await textG('#gk-posledni')), !!ziva('Druhý výpadek')], [true, 4, true, false, false],
      'pri trvale chybe aplikace zkusi prenos jeste trikrat a pak prestane');
    g.hak = null;
    await pg.click('button[data-act=gk-prenest]');
    ok(await az(() => !!ziva('Druhý výpadek'), 8000), 'po odstraneni chyby rucni prenos projde');
    await klid(); await ulozeno(pg);

    // --- zkopirovana slozka dat: v nastaveni je otisk jine slozky, nez nad kterou sluzba bezi
    const nastaveni = cfgG();
    fs.writeFileSync(path.join(dirG, 'gkalendar.json'), JSON.stringify({ ...nastaveni, otiskDat: 'cizi0000cizi0000' }, null, 2));
    const st = await stavG();
    let pred = g.volani.length;
    const zKopie = await prenes({ kalendar: KAL, nazev: 'Obec Zkušební', od: posun(0), polozky: [] });
    rovno([st.pripojeno, st.jinaSlozkaDat, zKopie.stav, zKopie.text.includes('kopie složky'), g.volani.length - pred], [true, true, 502, true, 0], 'ze zkopirovane slozky dat sluzba do kalendare nic neprenese');
    await pg.reload();
    await pg.waitForSelector('nav button');
    await pg.evaluate(() => { window.GK_PRODLEVA_ZKOUSKA = 200; });
    await zalozka(pg, 'kalendar');
    await pg.click('button[data-act=kal-export]');
    await pg.waitForSelector('#gk-stav');
    odkud = prenosy.length; pred = g.volani.length;
    await pg.evaluate((den) => { db.terminy.push({ id: 'gt4', nazev: 'V kopii', datum: den, popis: '', hotovo: false }); ulozit(); }, posun(11));
    await cekej(1200);
    rovno([await textG('#gk-stav'), (await textG('#kal-export')).includes('Tato složka dat je kopie složky'), !!(await pg.$('button[data-act=gk-prenest]')), !!(await pg.$('button[data-act=gk-odpojit]')), prenosy.length - odkud, g.volani.length - pred],
      ['pozastaveno', true, false, true, 0, 0], 'v kopii slozky dat karta rika, ze je prenos pozastaveny, a po zmene dat se nic neposila');
    await ulozeno(pg);
    fs.writeFileSync(path.join(dirG, 'gkalendar.json'), JSON.stringify(nastaveni, null, 2));
    rovno(bezSite(pg.chyby), [], 'Google Kalendar: zadne chyby stranky');
    await pg.context().close();
  });

  await cast('Google Kalendar: prenos primo pres sluzbu', async () => {
    g.hak = null;
    await klid();
    const spolecne = { nazev: 'Obec Zkušební', od: posun(-5) };
    // --- kalendar v Googlu zmizel; prenos po zalozeni noveho selze
    const X1 = sCasem('api-x1', posun(-300), '17:00', '19:00', 'Skončená řada', { pravidlo: `FREQ=WEEKLY;UNTIL=${d8(posun(-200))}T225959Z` }), X2 = cely('api-x2', posun(-300), 'Běžící řada', { pravidlo: 'FREQ=WEEKLY' });
    g.kalendare = {}; g.udalosti = {};
    let odV = g.volani.length;
    g.hak = vypadek;
    const selhal = await prenes({ ...spolecne, od: posun(-400), kalendar: KAL, polozky: [...zaklad, X1, X2] });
    const KAL2 = Object.keys(g.kalendare)[0] || '';
    rovno([selhal.stav, selhal.text, !!KAL2 && KAL2 !== KAL, cfgG().kalendar], [502, 'chyba forbidden', true, KAL2], 'id nove zalozeneho kalendare se ulozi hned, i kdyz prenos potom selze');
    g.hak = null;
    const dalsi = await prenes({ ...spolecne, od: posun(-400), kalendar: '', polozky: [...zaklad, X1, X2] });
    rovno([dalsi.stav, dalsi.v?.kalendar, dalsi.v?.zalozen, dalsi.v?.pridano, Object.keys(g.kalendare).length, g.volani.slice(odV).filter((x) => x === 'POST /calendars').length], [200, KAL2, false, 8, 1, 1],
      'dalsi prenos bez id v datech najde ulozeny kalendar a druhy nezalozi');
    // --- platne polozky se prenesou, vadne se vynechaji a vyjmenuji
    const smes = await prenes({ ...spolecne, kalendar: KAL2, polozky: [...zaklad, N, ...vadne] });
    rovno([smes.stav, smes.v?.vynechano, smes.v?.vynechane, smes.v?.celkem, smes.v?.pridano, smes.v?.zmeneno, !!ziva('Nová platná'), vsechny().some((u) => /^Vadná/.test(u.summary)), ziva('Opakovaná C')?.recurrence],
      [200, 5, vadne.map((x) => x.text), 7, 1, 0, true, false, ['RRULE:FREQ=WEEKLY', `EXDATE;VALUE=DATE:${d8(posun(12))}`]],
      'neplatne polozky (den, ktery neni, cas mimo den, konec pred zacatkem, vadna vyjimka) se vynechaji a ohlasi, platne se prenesou');
    rovno([smes.v?.smazano, udalost('Skončená řada')?.status, udalost('Běžící řada')?.status], [1, 'confirmed', 'cancelled'], 'opakovana rada skoncena pred zacatkem obdobi v kalendari zustava, bezici rada, ktera uz v aplikaci neni, se smaze');
    let pred = g.volani.length;
    const zivych = zive().length;
    const vetsina = await prenes({ ...spolecne, kalendar: KAL2, polozky: [A, vadne[0], vadne[1]] });
    const nepole = await prenes({ ...spolecne, kalendar: KAL2, polozky: 'x' });
    const nic = await pozadavek('/api/gkalendar/prenos', { method: 'POST', body: 'null' });
    rovno([vetsina.stav, vetsina.text, nepole.text, [nic.stav, nic.text], g.volani.length - pred, zive().length], [502, NEPLATNA, NEPLATNA, [502, NEPLATNA], 0, zivych], 'kdyz je vadna vetsina polozek (nebo data nejsou seznam), prenos se odmitne a v kalendari se nic nezmeni');
    const bezK = await prenes({ ...spolecne, kalendar: KAL2, polozky: [A, B, C, D, E, N, { ...K, cas: '99:99' }] });
    rovno([bezK.stav, bezK.v?.vynechano, bezK.v?.smazano, udalost('Zůstává K')?.status, udalost('Zůstává K')?.start.dateTime], [200, 1, 0, 'confirmed', `${posun(8)}T10:00:00`], 'udalost vynechane polozky, ktera v kalendari uz je, se nemaze');
    const seznam = [A, B, C, D, E, N, { ...K, cas: '11:00', konec: '12:00' }];
    const opravena = await prenes({ ...spolecne, kalendar: KAL2, polozky: seznam });
    rovno([opravena.v?.zmeneno, udalost('Zůstává K')?.start.dateTime], [1, `${posun(8)}T11:00:00`], 'po oprave se polozka v kalendari prepise');
    // --- vypadek spojeni se zkusi znovu
    let n = 0;
    g.hak = ({ metoda, cesta, req }) => { if (!jeVypis(metoda, cesta) || ++n > 2) return false; req.socket.destroy(); return true; };
    const poVypadku = await prenes({ ...spolecne, kalendar: KAL2, polozky: seznam });
    const pokusu = n;
    n = 0;
    g.hak = ({ metoda, cesta, req }) => { if (!jeVypis(metoda, cesta)) return false; n++; req.socket.destroy(); return true; };
    const bezSpojeni = await prenes({ ...spolecne, kalendar: KAL2, polozky: seznam });
    rovno([poVypadku.stav, pokusu, bezSpojeni.stav, bezSpojeni.text, n], [200, 3, 502, SPOJENI, 3], 'vypadek spojeni: volani se dvakrat zopakuje; trvaly vypadek skonci srozumitelnou chybou');
    // --- prekroceny limit pri overovani kalendare neni duvod zakladat novy
    odV = g.volani.length;
    g.hak = ({ metoda, cesta, chyba }) => { if (metoda !== 'GET' || !/^\/calendars\/[^/]+$/.test(cesta)) return false; chyba(403, 'rateLimitExceeded'); return true; };
    const limit = await prenes({ ...spolecne, kalendar: KAL2, polozky: seznam });
    rovno([limit.stav, g.volani.slice(odV).includes('POST /calendars'), Object.keys(g.kalendare).length], [502, false, 1], 'prekroceny limit pri overeni kalendare prenos ukonci a novy kalendar se nezaklada');
    // --- udalost odmitnuta Googlem (400) ostatni nezastavi
    const S2 = cely('api-s', posun(10), 'Vedle odmítnuté');
    g.hak = ({ metoda, cesta, d, chyba }) => { if (!jeVlozeni(metoda, cesta) || d.summary !== 'Odmítnutá API') return false; chyba(400, 'invalid', 'Invalid start time.'); return true; };
    const sOdmitnutou = await prenes({ ...spolecne, kalendar: KAL2, polozky: [...seznam, cely('api-r', posun(10), 'Odmítnutá API'), S2] });
    rovno([sOdmitnutou.stav, sOdmitnutou.v?.odmitnuto, sOdmitnutou.v?.odmitnuti, sOdmitnutou.v?.pridano, !!ziva('Vedle odmítnuté'), !!ziva('Odmítnutá API')], [200, 1, 'Invalid start time.', 1, true, false],
      'udalost, kterou Google odmitne chybou 400, se ohlasi a ostatni se prenesou');
    // --- jina chyba plati pro vsechny: zbytek se uz nezkousi, pristi prenos navaze
    const hromadne = Array.from({ length: 12 }, (_, i) => cely(`api-h${i}`, posun(20 + i), `Hromadná ${i}`));
    let vlozeni = 0;
    g.hak = async ({ metoda, cesta, d, chyba }) => { if (!jeVlozeni(metoda, cesta)) return false; vlozeni++; if (d.summary === 'Hromadná 0') { chyba(403, 'forbidden'); return true; } await cekej(300); return false; };
    const zastaven = await prenes({ ...spolecne, kalendar: KAL2, polozky: [...hromadne, ...seznam, S2] });
    const vytvoreno = vsechny().filter((u) => /^Hromadná/.test(u.summary)).length;
    g.hak = null;
    const navazal = await prenes({ ...spolecne, kalendar: KAL2, polozky: [...hromadne, ...seznam, S2] });
    rovno([zastaven.stav, zastaven.text, vlozeni, vytvoreno, navazal.stav, navazal.v?.pridano], [502, 'chyba forbidden', 4, 3, 200, 9], 'jina chyba nez 400 prenos zastavi (zbyle polozky se uz nezkousi) a pristi prenos navaze');
    // --- zalozeni kalendare se pri vypadku neopakuje (pozadavek mohl dojit); mlcici Google ukonci casovy limit
    g.kalendare = {}; g.udalosti = {};
    let zalozeni = 0;
    g.hak = ({ metoda, cesta, viset }) => { if (metoda !== 'POST' || cesta !== '/calendars') return false; zalozeni++; viset(); return true; };
    const t0 = Date.now();
    const mlci = await prenes({ ...spolecne, kalendar: KAL2, polozky: seznam });
    const trvalo = Date.now() - t0;
    rovno([mlci.stav, mlci.text, zalozeni, trvalo >= 1000 && trvalo < 6000], [502, SPOJENI, 1, true], `kdyz Google neodpovida, prenos skonci po casovem limitu (${trvalo} ms pri limitu 1200) a zalozeni kalendare se neopakuje`);
    zalozeni = 0;
    g.hak = ({ metoda, cesta, req }) => { if (metoda !== 'POST' || cesta !== '/calendars') return false; zalozeni++; req.socket.destroy(); return true; };
    const spadlo = await prenes({ ...spolecne, kalendar: KAL2, polozky: seznam });
    g.hak = null;
    const znovu = await prenes({ ...spolecne, kalendar: KAL2, polozky: seznam });
    rovno([spadlo.stav, spadlo.text, zalozeni, znovu.stav, znovu.v?.zalozen, Object.keys(g.kalendare).length], [502, SPOJENI, 1, 200, true, 1], 'pri vypadku spojeni se zalozeni kalendare neopakuje; dalsi prenos kalendar zalozi jednou');
  });
  await zastavServer();

  await cast('Google Kalendar: vyvojova verze a kopie slozky dat (modul nacteny primo)', async () => {
    g.hak = null;
    const gk = require(path.join(REPO, 'gkalendar.js'));
    const dirGk = novaData('z28-gkalendar-modul');
    const cfg = () => JSON.parse(fs.readFileSync(path.join(dirGk, 'gkalendar.json'), 'utf8'));
    const pokus = async (polozky) => { try { return { v: await gk.prenos({ kalendar: '', nazev: 'Obec Zkušební', od: posun(-5), polozky }) }; } catch (e) { return { chyba: e.message }; } };
    gk.init(dirGk, PORT, 'otisk-puvodni-0001');
    const souhlas = await fetch(gk.zacatek({ clientId: CID, clientSecret: TAJNE }).url, { redirect: 'manual' });
    const navrat = await gk.navrat(new URL(souhlas.headers.get('location')).searchParams);
    const prvni = await pokus([A]);
    rovno([navrat.ok, gk.stav().pripojeno, prvni.v?.pridano, cfg().otiskDat], [true, true, 1, 'otisk-puvodni-0001'], 'pripojeni si zapise otisk slozky dat a prenos z teze slozky projde');
    // vyvojova verze: i s platnym pripojenim se nic neprenasi
    const puvodni = process.env.AGENDA_VYVOJ;
    let pred = g.volani.length, vyvoj, vyvojStav;
    process.env.AGENDA_VYVOJ = '1';
    try { vyvoj = await pokus([A, B]); vyvojStav = gk.stav(); } finally { if (puvodni === undefined) delete process.env.AGENDA_VYVOJ; else process.env.AGENDA_VYVOJ = puvodni; }
    rovno([/^Vývojová verze do Google Kalendáře nic nepřenáší/.test(vyvoj.chyba || ''), vyvojStav.vyvoj, vyvojStav.pripojeno, g.volani.length - pred], [true, true, true, 0], 'vyvojova verze do kalendare nic neprenese, ani kdyz je pripojena');
    // tataz slozka zkopirovana jinam: sluzba nad ni ma jiny otisk
    gk.init(dirGk, PORT, 'otisk-kopie-0002');
    pred = g.volani.length;
    const kopie = await pokus([A, B]);
    const stKopie = gk.stav();
    rovno([stKopie.pripojeno, stKopie.jinaSlozkaDat, /kopie složky/.test(kopie.chyba || ''), g.volani.length - pred, cfg().otiskDat], [true, true, true, 0, 'otisk-puvodni-0001'], 'kopie slozky dat s platnym pripojenim nic neprenese a otisk puvodni slozky si neprepise');
    const odpojeno = await gk.odpojit();
    rovno([odpojeno.pripojeno, odpojeno.jinaSlozkaDat, cfg().otiskDat], [false, false, 'otisk-kopie-0002'], 'po odpojeni v kopii patri nastaveni teto slozce a jde pripojit znovu');
  });

  // ================= C: AI =================
  const NECITELNE = 'AI nevrátila čitelnou odpověď. Zkuste to znovu.';
  const VCAS = 'Google Gemini neodpověděl včas. Zkuste to znovu, případně zpracujte zápis po částech.';
  const modely = () => aiF.prijato.map((x) => x.model);

  await cast('AI: dotaz na model (modul nacteny primo)', async () => {
    // kazdy dotaz nad cerstve nactenym modulem, aby neplatilo odlozeni modelu z predchozi kontroly (to overuje z58)
    let ai = null;
    const dataAi = novaData('z28-ai-modul');
    const nacti = () => { delete require.cache[require.resolve(path.join(REPO, 'ai.js'))]; ai = require(path.join(REPO, 'ai.js')); ai.init(dataAi); ai.ulozNastaveni({ klic: 'ZKUSEBNI-KLIC-28' }); return ai; };
    nacti();
    const M = ai.verejneNastaveni().modely;
    const dotaz = async (zadani) => { try { return { v: await nacti().dotaz('pokyny', zadani) }; } catch (e) { return { chyba: e.message }; } };
    // --- odpoved, ktera neni objekt: kazdy model jinou
    const jine = ['null', '[1, 2, 3]', '"jen text"', '42'];
    aiF.prijato.length = 0;
    aiF.odpoved = ({ model }) => ({ text: jine[M.indexOf(model)] });
    let r = await dotaz('x');
    rovno([r.chyba, modely()], [`${NECITELNE} Vyzkoušené modely: ${M.join(', ')}.`, [...M, ...M]], 'odpoved, ktera neni objekt (null, pole, text, cislo), da srozumitelnou chybu po vyzkouseni vsech modelu');
    aiF.prijato.length = 0;
    aiF.odpoved = ({ model }) => ({ text: model === M[0] ? 'null' : 'Tady je výsledek:\n```json\n{"body": []}\n```' });
    r = await dotaz('x');
    rovno([r.v?._model, r.v?._preskoceno, Array.isArray(r.v?.body), modely()], [M[1], [M[0]], true, [M[0], M[1]]], 'po necitelne odpovedi odpovi dalsi model; objekt obaleny textem se precte');
    aiF.prijato.length = 0;
    aiF.odpoved = ({ model }) => (model === M[0] ? { stav: 404 } : { text: '{"body": []}' });
    r = await dotaz('x');
    rovno([r.v?._model, modely()], [M[1], [M[0], M[1]]], 'nedostupny model (404) se nezkousi podruhe, odpovi dalsi v rade');
    // --- model, ktery neodpovi v limitu jednoho pokusu: dalsi v rade
    aiF.prijato.length = 0;
    aiF.odpoved = ({ model }) => (model === M[0] ? { viset: true } : { text: '{"body": []}' });
    process.env.AGENDA_AI_POKUS = '300';
    try { r = await dotaz('x'); } finally { delete process.env.AGENDA_AI_POKUS; }
    rovno([r.v?._model, r.v?._preskoceno, modely()], [M[1], [M[0]], [M[0], M[1]]], 'model, ktery neodpovedel vcas, se nezkousi podruhe a odpovi dalsi v rade');
    // --- celkovy casovy strop (AGENDA_AI_LIMIT)
    process.env.AGENDA_AI_LIMIT = '1';
    try {
      aiF.prijato.length = 0;
      aiF.odpoved = () => ({ stav: 503 });
      r = await dotaz('x');
      rovno([r.chyba, modely()], [`Google Gemini je právě přetížený. Zkuste to za chvíli. Vyzkoušené modely: ${M[0]}.`, [M[0]]], 'po vycerpani celkoveho casu se dalsi pokusy nedelaji a hlasi se posledni chyba');
      // sluzba neposle nic, nebo posle hlavicky a telo nedokonci; nejkratsi limit jednoho pokusu jsou 3 s
      aiF.prijato.length = 0;
      aiF.odpoved = ({ zadani }) => (zadani === 'VISET' ? { viset: true } : { rozdelane: true });
      const t0 = Date.now();
      const [bezOdpovedi, bezTela] = await Promise.all([dotaz('VISET'), dotaz('TELO')]);
      const trvalo = Date.now() - t0;
      rovno([(bezOdpovedi.chyba || '').startsWith(VCAS), (bezTela.chyba || '').startsWith(VCAS), aiF.prijato.length, trvalo >= 2500 && trvalo < 9000], [true, true, 2, true],
        `kdyz model neodpovi nebo nedokonci telo odpovedi, dotaz skonci hlaskou „neodpověděl včas“ (${trvalo} ms)`);
      rovno(bezOdpovedi.chyba, `${VCAS} Vyzkoušené modely: ${M[0]}.`, 'hlaska o vyprsenem case vyjmenuje jen modely, ktere se opravdu zkousely');
    } finally { delete process.env.AGENDA_AI_LIMIT; }
  });

  await cast('AI v aplikaci', async () => {
    const clen = (id, jmeno, funkce = 'člen zastupitelstva') => ({ id, jmeno, funkce });
    const obecAi = vychozi();
    obecAi.verze = 3; obecAi.terminy = [];
    obecAi.zastupitele = [clen('c1', 'Alois Novotný', 'starosta'), clen('c2', 'Běla Krátká', 'místostarosta'), clen('c3', 'Ctibor Malý'), clen('c4', 'Dana Veselá'), clen('c5', 'Emil Dlouhý'), clen('c6', 'Filip Tichý'), clen('c7', 'Gita Rychlá')];
    // slozeni v dobe zasedani: pet clenu, starostou byl clen, ktery uz v zastupitelstvu neni
    const tehdy = [clen('byv', 'Karel Bývalý', 'starosta'), clen('c1', 'Alois Novotný', 'místostarosta'), clen('c2', 'Běla Krátká'), clen('c3', 'Ctibor Malý'), clen('c5', 'Emil Dlouhý')];
    const bod = (id, nazev, rozprava, dalsi = {}) => ({ id, nazev, rozprava, usneseni: [], ...dalsi });
    obecAi.zasedani = [
      // v seznamech pritomnych a omluvenych jsou i clenove, kteri do tehdejsiho slozeni nepatri (c6, c7)
      zasedani('zasA', 7, posun(-3), true, { zapisHotov: false, zverejneno: false, clenove: tehdy, pritomni: ['c1', 'c2', 'byv', 'c6'], omluveni: ['c3', 'c7'], zapisovatel: 'Zdena Zapisovatelka', overovatel1: 'c2', overovatel2: 'c3',
        body: [bod('b1', 'Zahájení', 'zahájil starosta'), bod('b2', 'Oprava cesty', 'cesta ke hřbitovu', { aiUsneseni: true })] }),
      // budouci zasedani se stejnymi id bodu: navrh pro jine zasedani se na nem nesmi ukazat ani pouzit
      zasedani('zasB', 8, posun(20), false, { pritomni: obecAi.zastupitele.map((c) => c.id), body: [bod('b1', 'Zahájení', 'poznámky B'), bod('b2', 'Různé', '')] }),
      zasedani('zasC', 6, posun(-30), true, { clenove: tehdy, pritomni: ['c1', 'c2', 'c6', 'c7'], body: [bod('d1', 'Zahájení', '')] })];
    await spustServer(novaData('z28-ai', obecAi), { AGENDA_AI_PAUZA: '30' });
    await pozadavek('/api/ai/nastaveni', { method: 'POST', body: { model: 'auto', klic: 'ZKUSEBNI-KLIC-28' } });
    const pa = await stranka();
    pa.setDefaultTimeout(10000);
    const textA = cti(pa);
    const otevri = async (id) => { await pa.click(`tr[data-act=otevrit][data-id=${id}]`); await krokZasedani(pa, 4); };
    const zas = (d, id) => d.zasedani.find((z) => z.id === id);
    const navrh = { body: [{ id: 'b1', rozprava: 'Zasedání zahájil starosta obce v 18:00 hodin.', podbody: [] }, { id: 'b2', rozprava: 'Zastupitelé projednali opravu cesty ke hřbitovu.', podbody: [] }],
      kontrola: [{ zavaznost: 'tip', misto: 'Závěr', popis: 'Chybí čas ukončení.' }], usneseni: [] };

    // --- navrh prijde, az kdyz je uzivatel v jine zalozce
    await zalozka(pa, 'zasedani');
    await otevri('zasA');
    await pa.waitForSelector('button[data-act=ai-zapis]');
    let pust = null;
    aiF.prijato.length = 0;
    aiF.odpoved = async () => { await new Promise((r) => { pust = r; }); return { text: JSON.stringify(navrh) }; };
    await pa.click('button[data-act=ai-zapis]');
    await az(() => aiF.prijato.length === 1 && !!pust);
    const podklady = JSON.parse(aiF.prijato[0]?.zadani || '{}');
    rovno([podklady.clenuZastupitelstva, podklady.potrebnaVetsina, podklady.pritomni, podklady.omluveni, podklady.neomluveni, podklady.starosta], [5, 3, ['Karel Bývalý', 'Alois Novotný', 'Běla Krátká'], ['Ctibor Malý'], ['Emil Dlouhý'], 'Karel Bývalý'],
      'podklady pro AI berou pritomne a omluvene jen ze slozeni zasedani');
    await pa.click('nav button[data-tab=kalendar]');
    pust();
    await pa.waitForFunction(() => !aiPracuje && !!aiNavrh);
    await pa.click('nav button[data-tab=zasedani]');
    await pa.waitForSelector('button[data-act=zas-krok]');
    rovno([await pa.evaluate(() => view.id), !!(await pa.$('.ai-panel')), await pa.$('textarea[data-ai-text="b1"]') ? await pa.inputValue('textarea[data-ai-text="b1"]') : ''], ['zasA', true, navrh.body[0].rozprava],
      'navrh AI, ktery dorazil behem prace v jine zalozce, po navratu na zasedani ceka');
    await pa.click('button[data-act=zpet]');
    await otevri('zasB');
    rovno([!!(await pa.$('.ai-panel')), await pa.evaluate(() => [akce['ai-pouzit']({ k: 'b1' }), akce['ai-pouzit-vse'](), db.zasedani.find((z) => z.id === 'zasB').body[0].rozprava])], [false, [false, false, 'poznámky B']],
      'na jinem zasedani se navrh neukaze a pouzit ho tam nejde');
    await pa.click('button[data-act=zpet]');
    await otevri('zasA');
    await pa.click('button[data-act=ai-pouzit][data-k="b1"]');
    await ulozeno(pa);
    let d = await data();
    rovno([zas(d, 'zasA').body[0].rozprava, zas(d, 'zasA').body[0].rozpravaPoznamky, zas(d, 'zasB').body[0].rozprava], [navrh.body[0].rozprava, 'zahájil starosta', 'poznámky B'], 'prevzaty navrh se zapise do zasedani, pro ktere vznikl');

    // --- odpoved s chybejicimi castmi a spatnymi typy
    await pa.click('button[data-act=ai-zavrit]');
    aiF.odpoved = () => ({ text: JSON.stringify({ body: [null, 7, 'x', { id: 'b2', rozprava: 42, podbody: 'x' }, { id: 'b1' }], kontrola: 'nic',
      usneseni: [null, { bod: 'b2', zneni: 'Zastupitelstvo obce Ukázková schvaluje opravu cesty.', rozpory: 'žádné', opora: 5 }] }) });
    await pa.click('button[data-act=ai-zapis]');
    await pa.waitForSelector('.ai-panel', { timeout: 15000 });
    const panel = await textA('.ai-panel');
    rovno([/Kontrola nenašla nic k opravě/.test(panel), /TEXT ZÁPISU \(1\)/i.test(panel), /NÁVRHY USNESENÍ \(1\)/i.test(panel), await pa.inputValue('textarea[data-ai-text="b2"]'), await pa.inputValue('textarea[data-ai-text="us0"]'),
      /Tuto stránku se nepodařilo zobrazit/.test(await textA('#app')), bezSite(pa.chyby)], [true, true, true, '42', 'Zastupitelstvo obce Ukázková schvaluje opravu cesty.', false, []],
    'odpoved AI s chybejicimi castmi a spatnymi typy se zobrazi bez padu stranky');
    const prazdny = { _model: '', _preskoceno: [], body: [], kontrola: [], usneseni: [] };
    rovno(await pa.evaluate(() => [null, [1, 2], 'text', undefined].map((v) => normalizujAi(v))), [prazdny, prazdny, prazdny, prazdny], 'normalizujAi: z odpovedi, ktera neni objekt, je prazdny vysledek');
    rovno(await pa.evaluate(() => normalizujAi({ _model: 5, _preskoceno: ['a', null, 3], body: [{ id: 1, rozprava: ['x'], podbody: [{ id: 'u', text: null }, 'y'] }], kontrola: [{ zavaznost: 'tip' }, { popis: 7 }],
      usneseni: [{ bod: 'b', zneni: 'Z', rozpory: [{ cislo: 3, datum: null, popis: 'p' }, 5] }] })),
    { _model: '5', _preskoceno: ['a', '3'], body: [{ id: '1', rozprava: '', podbody: [{ id: 'u', text: '' }] }], kontrola: [{ zavaznost: '', misto: '', popis: '7' }],
      usneseni: [{ bod: 'b', podbod: '', zneni: 'Z', opora: '', poznamka: '', rozpory: [{ cislo: '3', datum: '', popis: 'p' }] }] }, 'normalizujAi: cisla prevede na text, vadne casti vynecha, chybejici doplni');

    // --- odpoved, ktera neni objekt, skonci hlaskou
    await pa.click('button[data-act=ai-zavrit]');
    aiF.prijato.length = 0;
    aiF.odpoved = () => ({ text: '[1, 2]' });
    await pa.click('button[data-act=ai-zapis]');
    const hlaska = await az(async () => (await textA('#app')).includes(NECITELNE), 20000);
    rovno([hlaska, !!(await pa.$('.ai-panel')), aiF.prijato.length], [true, false, 8], 'odpoved AI, ktera neni objekt: hlaska misto navrhu, zadny pad');

    // --- scenar: usnasenischopnost podle slozeni zasedani, slovo od AI
    await krokZasedani(pa, 3);
    await pa.click('button[data-act=scenar-otevrit]');
    const slovoA = await pa.getAttribute('textarea[data-path$=".body.0.scenar"]', 'placeholder');
    const [slovoB, slovoC] = await pa.evaluate(() => ['zasB', 'zasC'].map((id) => { const z = db.zasedani.find((x) => x.id === id); return vychoziSlovo(z, z.body[0], 0); }));
    rovno([slovoA.includes('jsou přítomni 3 členové zastupitelstva z celkového počtu 5, zastupitelstvo je tedy usnášeníschopné.'), slovoA.includes('Ověřovateli zápisu určuji Běla Krátká a Ctibor Malý, zapisovatelem Zdena Zapisovatelka.'),
      slovoC.includes('jsou přítomni 2 členové zastupitelstva z celkového počtu 5, zastupitelstvo tedy není usnášeníschopné (je potřeba aspoň 3). Zasedání proto ukončuji; náhradní zasedání se bude konat do 21 dnů.'),
      slovoB.includes('je přítomno …… členů zastupitelstva z celkového počtu 7, zastupitelstvo [doplnit: je / není] usnášeníschopné.')], [true, true, true, true],
    'scenar: pritomni se pocitaji ze slozeni zasedani a usnasenischopnost se netvrdi naslepo');
    let pust2 = null;
    aiF.prijato.length = 0;
    aiF.odpoved = async () => { await new Promise((r) => { pust2 = r; }); return { text: JSON.stringify({ body: [null, { id: 'b1', slovo: 5 }, { id: 'b2', slovo: 'Vážení, jde o opravu cesty ke hřbitovu.' }] }) }; };
    await pa.click('button[data-act=scenar-ai]');
    await az(() => aiF.prijato.length === 1 && !!pust2);
    // data se behem cekani nactou znovu (prace na vice pocitacich): v pameti jsou nove objekty
    await pa.evaluate(() => { db = JSON.parse(JSON.stringify(db)); });
    pust2();
    const doplneno = await az(async () => (await textA('#app')).includes('AI doplnila slovo k 1 bodu'), 10000);
    await ulozeno(pa);
    d = await data();
    rovno([doplneno, zas(d, 'zasA').body.map((b) => b.scenar || ''), zas(d, 'zasA').body[1].scenarAi, /Vlastní slovo chybí u 1 ze 2 bodů\./.test(await textA('#app')), bezSite(pa.chyby)], [true, ['', 'Vážení, jde o opravu cesty ke hřbitovu.'], true, true, []],
      'slovo od AI se zapise do prave nactenych dat; polozky bez textu (null, cislo) se preskoci');

    // --- nastaveni AI se po chybe nenacita pri kazdem prekresleni
    let nacteni = 0;
    pa.on('request', (r) => { if (r.url().endsWith('/api/ai/nastaveni')) nacteni++; });
    await pa.route('**/api/ai/nastaveni', (r) => r.abort());
    await pa.reload();
    await pa.waitForSelector('nav button');
    await zalozka(pa, 'zasedani');
    await otevri('zasA');
    for (let i = 0; i < 10; i++) { await pa.evaluate(() => render()); await cekej(50); }
    const poChybe = [nacteni, !!(await pa.$('button[data-act=ai-zapis]'))];
    await pa.unroute('**/api/ai/nastaveni');
    // jako by od chyby ubehlo vic nez 15 vterin
    await pa.evaluate(() => { aiNacteniChyba = Date.now() - 16000; render(); });
    const obnoveno = await az(async () => !!(await pa.$('button[data-act=ai-zapis]')), 5000);
    rovno([poChybe, obnoveno, nacteni], [[1, false], true, 2], 'nastaveni AI se po chybe nezkousi nacist pri kazdem prekresleni, az po odstupu');
    rovno(bezSite(pa.chyby), [], 'AI: zadne neocekavane chyby stranky');
    await pa.context().close();
  });

  for (const r of visi) r.destroy();
  if (sluzba.closeAllConnections) sluzba.closeAllConnections();
  await new Promise((r) => sluzba.close(r));
});
