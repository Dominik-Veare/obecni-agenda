// propojeni s Google Kalendarem proti mistnimu napodobenemu serveru (nic neodchazi ven):
// prihlaseni pres prohlizec (OAuth s PKCE), zalozeni kalendare, prvni prenos, automaticky prenos po zmene,
// mazani a obnova polozek, strankovani, docasna chyba, odpojeni
const http = require('http');
const crypto = require('crypto');
const { PORT_CIZI, spustServer, novaData, vychozi, data, ok, rovno, stranka, zalozka, ulozeno, hlavni, pozadavek } = require('./spolecne');

hlavni(async () => {
  console.log('Z25 Google Kalendar: pripojeni a automaticky prenos');
  const pad = (n) => String(n).padStart(2, '0');
  const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const posun = (n) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return iso(d); };
  const CID = 'zkouska-123.apps.googleusercontent.com', TAJNE = 'ZkusebniTajemstvi25';

  // ---------- napodobeny Google ----------
  const g = { souhlasy: [], tokeny: [], zruseno: [], volani: [], kalendare: {}, udalosti: {}, pretizeni: 0, obnovovaci: 'obnovovaci-1', odvolano: false };
  const google = http.createServer((req, res) => {
    const url = new URL(req.url, `http://127.0.0.1:${PORT_CIZI}`);
    const casti = [];
    req.on('data', (c) => casti.push(c));
    req.on('end', () => {
      const telo = Buffer.concat(casti).toString('utf8');
      const json = (stav, v) => { res.writeHead(stav, { 'Content-Type': 'application/json' }); res.end(v === undefined ? '' : JSON.stringify(v)); };
      const chyba = (stav, duvod) => json(stav, { error: { code: stav, message: `chyba ${duvod}`, errors: [{ reason: duvod }] } });
      if (url.pathname === '/o/oauth2/v2/auth') {
        const q = Object.fromEntries(url.searchParams); g.souhlasy.push(q);
        res.writeHead(302, { Location: `${q.redirect_uri}?code=KOD-${g.souhlasy.length}&state=${encodeURIComponent(q.state)}&scope=${encodeURIComponent(q.scope)}` }); return res.end();
      }
      if (url.pathname === '/token') {
        const q = Object.fromEntries(new URLSearchParams(telo)); g.tokeny.push(q);
        if (q.client_id !== CID || q.client_secret !== TAJNE) return json(401, { error: 'invalid_client' });
        if (q.grant_type === 'authorization_code') {
          const s = g.souhlasy[g.souhlasy.length - 1];
          if (q.code !== `KOD-${g.souhlasy.length}` || q.redirect_uri !== s.redirect_uri || crypto.createHash('sha256').update(q.code_verifier || '').digest('base64url') !== s.code_challenge) return json(400, { error: 'invalid_grant' });
          return json(200, { access_token: 'pristup-1', expires_in: 3600, refresh_token: g.obnovovaci, scope: s.scope, token_type: 'Bearer' });
        }
        if (q.grant_type === 'refresh_token' && q.refresh_token === g.obnovovaci && !g.odvolano) return json(200, { access_token: 'pristup-2', expires_in: 3600 });
        return json(400, { error: 'invalid_grant', error_description: 'Token has been expired or revoked.' });
      }
      if (url.pathname === '/revoke') { g.zruseno.push(new URLSearchParams(telo).get('token')); return json(200, {}); }
      if (!url.pathname.startsWith('/calendar/v3/')) return json(404, {});
      if (!/^Bearer pristup-/.test(req.headers.authorization || '')) return chyba(401, 'authError');
      const cesta = url.pathname.slice('/calendar/v3'.length);
      g.volani.push(`${req.method} ${cesta}`);
      if (g.pretizeni > 0 && req.method !== 'GET') { g.pretizeni--; return chyba(429, 'rateLimitExceeded'); }
      const d = telo ? JSON.parse(telo) : {};
      let m;
      if (cesta === '/calendars' && req.method === 'POST') { const id = `kal${Object.keys(g.kalendare).length + 1}@group.calendar.google.com`; g.kalendare[id] = d; g.udalosti[id] = {}; return json(200, { id, ...d }); }
      if ((m = /^\/calendars\/([^/]+)$/.exec(cesta)) && req.method === 'GET') { const id = decodeURIComponent(m[1]); return g.kalendare[id] ? json(200, { id, ...g.kalendare[id] }) : chyba(404, 'notFound'); }
      if ((m = /^\/calendars\/([^/]+)\/events(?:\/([^/]+))?$/.exec(cesta))) {
        const u = g.udalosti[decodeURIComponent(m[1])];
        if (!u) return chyba(404, 'notFound');
        if (!m[2] && req.method === 'GET') {
          // strankovani po 40 polozkach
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
    });
  });
  await new Promise((r) => google.listen(PORT_CIZI, '127.0.0.1', r));
  const KAL = 'kal1@group.calendar.google.com';
  const zive = () => Object.values(g.udalosti[KAL] || {}).filter((x) => x.status !== 'cancelled');
  const podle = (nazev) => Object.values(g.udalosti[KAL] || {}).find((x) => x.summary === nazev);
  const cekej = (ms) => new Promise((r) => setTimeout(r, ms));
  const az = async (f, limit = 15000) => { const t = Date.now(); while (Date.now() - t < limit) { if (await f()) return true; await cekej(100); } return false; };

  const obec = vychozi();
  obec.terminy = [{ id: 't1', nazev: 'Podat výkaz', datum: posun(7), popis: 'Podrobnosti k výkazu', hotovo: false }];
  obec.zasedani = [{ id: 'zas1', cislo: 5, datum: posun(10), cas: '18:00', misto: 'Obecní úřad', probehlo: false, zapisHotov: false, zverejneno: false, pritomni: [], omluveni: [],
    zapisovatel: '', overovatel1: '', overovatel2: '', hoste: '', konec: '', vyhotoveno: '', soubory: [], body: [] }];
  obec.udalosti = [
    { id: 'ev1', nazev: 'Úřední hodiny', typ: 'urad', datum: posun(-60), cas: '17:00', casDo: '19:00', opakovani: 'tyden', do: '', popis: '' },
    { id: 'ev2', nazev: 'Svoz plastů', typ: 'svoz', datum: posun(3), cas: '', casDo: '', opakovani: '2tydny', do: posun(300), popis: 'Žluté pytle' }];
  // hodne jednorazovych udalosti, aby vypis z Googlu sel pres vice stranek
  for (let i = 0; i < 60; i++) obec.udalosti.push({ id: `h${i}`, nazev: `Hromadná ${i}`, typ: 'udalost', datum: posun(20 + i), cas: '', casDo: '', opakovani: '', do: '', popis: '' });
  const dir = novaData('z25', obec);
  await spustServer(dir, { AGENDA_GOOGLE: `http://127.0.0.1:${PORT_CIZI}` });
  const p = await stranka();
  await p.evaluate(() => { window.GK_PRODLEVA_ZKOUSKA = 300; });
  const text = async (sel) => (await p.evaluate((s) => document.querySelector(s)?.innerText || '', sel)).replace(/[  ]/g, ' ');
  const stav = async () => JSON.parse((await pozadavek('/api/gkalendar/stav')).text);

  // --- pripojeni
  await zalozka(p, 'kalendar');
  await p.click('button[data-act=kal-export]');
  await p.waitForSelector('#gk-id');
  ok((await text('#kal-export')).includes('Jednorázová příprava u Googlu') && (await text('#kal-export')).includes('calendar.app.created'), 'nepripojeny stav ukazuje navod a pole pro udaje klienta');
  await p.fill('#gk-id', 'spatne-id');
  await p.fill('#gk-tajne', TAJNE);
  await p.click('button[data-act=gk-pripojit]');
  await p.waitForSelector('#gk-hlaska');
  ok((await text('#gk-hlaska')).includes('Client ID nevypadá správně') && g.souhlasy.length === 0, 'neplatne Client ID se odmitne jeste pred odchodem ke Googlu');
  rovno((await pozadavek('/api/gkalendar/navrat?code=x&state=podvrh')).text.includes('Tento odkaz už neplatí'), true, 'navrat bez zahajeneho pripojeni se odmitne');
  await p.fill('#gk-id', CID);
  await p.fill('#gk-tajne', TAJNE);
  const [okno] = await Promise.all([p.context().waitForEvent('page'), p.click('button[data-act=gk-pripojit]')]);
  await okno.waitForLoadState();
  ok((await okno.innerText('body')).includes('Google Kalendář je připojený'), 'po souhlasu prohlizec ukaze potvrzeni', await okno.innerText('body'));
  await okno.close();
  const s = g.souhlasy[0];
  rovno([s.client_id, s.redirect_uri, s.scope, s.response_type, s.access_type, s.code_challenge_method, !!s.state, !!s.code_challenge],
    [CID, 'http://127.0.0.1:4791/api/gkalendar/navrat', 'https://www.googleapis.com/auth/calendar.app.created', 'code', 'offline', 'S256', true, true], 'zadost o souhlas: jen opravneni k vlastnimu kalendari, PKCE, navrat na mistni adresu');
  rovno((await pozadavek(`/api/gkalendar/navrat?code=KOD-1&state=${encodeURIComponent(s.state)}`)).text.includes('Tento odkaz už neplatí'), true, 'kod pro navrat jde pouzit jen jednou');
  await p.waitForSelector('#gk-stav', { timeout: 10000 });
  let st = await stav();
  rovno([st.pripojeno, st.maTajne, st.clientId, JSON.stringify(st).includes(TAJNE), JSON.stringify(st).includes('obnovovaci')], [true, true, CID, false, false], 'stav: pripojeno, tajne udaje se do rozhrani nevraceji');
  ok(!require('fs').readFileSync(require('path').join(dir, 'gkalendar.json'), 'utf8').includes(TAJNE), 'Client secret neni v souboru nastaveni');

  // --- prvni prenos
  ok(await az(async () => (await stav()).posledni?.celkem > 0 && !(await stav()).pracuje), 'po pripojeni probehne prvni prenos sam');
  await ulozeno(p);
  rovno([Object.keys(g.kalendare), g.kalendare[KAL].summary, g.kalendare[KAL].timeZone, (await data()).gkalendar.kalendar], [[KAL], 'Obec Ukázková', 'Europe/Prague', KAL], 'aplikace si zalozila vlastni kalendar a jeho id ulozila do dat');
  st = await stav();
  rovno([zive().length, st.posledni.pridano, st.posledni.smazano], [st.posledni.celkem, st.posledni.celkem, 0], 'v kalendari je vse, co aplikace poslala');
  ok(zive().length > 62 && g.volani.filter((v) => v.startsWith('POST /calendars/')).length === zive().length, 'kazda polozka se vlozila jednou', String(zive().length));
  let u = podle('Úřední hodiny');
  const den8 = (x) => x.replace(/-/g, '');
  ok(u.start.dateTime === `${posun(-60)}T17:00:00` && u.end.dateTime === `${posun(-60)}T19:00:00` && u.start.timeZone === 'Europe/Prague' && u.recurrence[0] === 'RRULE:FREQ=WEEKLY' && /^[a-f0-9]{40}$/.test(u.id), 'tydenni udalost s casem je jedna opakovana polozka', JSON.stringify(u));
  u = podle('Svoz plastů');
  rovno([u.start, u.end, u.recurrence, u.description], [{ date: posun(3) }, { date: posun(4) }, [`RRULE:FREQ=WEEKLY;INTERVAL=2;UNTIL=${den8(posun(300))}`], undefined], 'celodenni opakovana udalost; popisy se bez povoleni neposilaji');
  u = podle('Zasedání zastupitelstva č. 5');
  rovno([u.start.dateTime, u.end.dateTime, u.recurrence], [`${posun(10)}T18:00:00`, `${posun(10)}T19:00:00`, undefined], 'zasedani s casem trva hodinu');
  ok(!!podle('Podat výkaz') && !!podle(`Vyvěsit pozvánku na zasedání č. 5`), 'terminy a lhuty jsou v kalendari');
  ok((await text('#gk-posledni')).includes('Poslední přenos') && (await text('#gk-stav')) === 'připojeno', 'karta ukazuje stav a posledni prenos', await text('#gk-posledni'));

  // --- beze zmeny se nic neposila
  let pred = g.volani.length;
  await p.click('button[data-act=gk-prenest]');
  await az(async () => g.volani.length > pred && !(await stav()).pracuje);
  rovno(g.volani.slice(pred).filter((v) => !v.startsWith('GET ')), [], 'opakovany prenos bez zmen nic nezapisuje');
  ok(g.volani.slice(pred).filter((v) => v.startsWith(`GET /calendars/${encodeURIComponent(KAL)}/events`)).length >= 2, 'vypis polozek z Googlu se cte po strankach');

  // --- automaticky prenos po zmene: nova polozka, zmena, smazani
  g.udalosti[KAL].rucni1 = { id: 'rucni1', summary: 'Ruční poznámka v Googlu', start: { date: posun(15) }, end: { date: posun(16) }, status: 'confirmed' };
  g.pretizeni = 2;
  pred = g.volani.length;
  await p.evaluate((d) => { db.terminy.push({ id: 't2', nazev: 'Nový termín', datum: d, popis: '', hotovo: false }); db.terminy[0].nazev = 'Podat výkaz (opraveno)'; db.udalosti = db.udalosti.filter((e) => e.id !== 'h5'); ulozit(); }, posun(12));
  ok(await az(() => !!podle('Nový termín') && !!podle('Podat výkaz (opraveno)') && podle('Hromadná 5').status === 'cancelled'), 'zmena v aplikaci se do Googlu prenese sama, i pres docasne pretizeni');
  await az(async () => !(await stav()).pracuje);
  const zapisy = g.volani.slice(pred).filter((v) => !v.startsWith('GET '));
  ok(!podle('Podat výkaz') && g.pretizeni === 0 && zapisy.filter((v) => v.startsWith('POST')).length === 1 && zapisy.length === 5, 'posilaji se jen zmenene polozky (vlozit, prepsat, smazat a 2 opakovani po pretizeni)', zapisy.join(' | '));
  ok(g.udalosti[KAL].rucni1.status === 'confirmed', 'polozka, kterou v kalendari nevytvorila aplikace, zustava');

  // --- smazana polozka se po vraceni obnovi pod stejnym id; popisy po povoleni
  pred = g.volani.length;
  await p.evaluate((d) => { db.udalosti.push({ id: 'h5', nazev: 'Hromadná 5', typ: 'udalost', datum: d, cas: '', casDo: '', opakovani: '', do: '', popis: '' }); db.gkalendar.popisy = true; ulozit(); }, posun(25));
  ok(await az(() => podle('Hromadná 5').status === 'confirmed' && podle('Svoz plastů').description === 'Žluté pytle'), 'drive smazana polozka se obnovi a po povoleni se prenaseji popisy');
  ok(g.volani.slice(pred).some((v) => v.startsWith('PUT ')) && !g.volani.slice(pred).some((v) => v.startsWith('POST ')), 'obnova a zmena jdou prepsanim, ne novym vlozenim');

  // --- kalendar smazany v Googlu se zalozi znovu
  await az(async () => !(await stav()).pracuje);
  delete g.kalendare[KAL]; delete g.udalosti[KAL];
  await p.click('button[data-act=gk-prenest]');
  ok(await az(async () => (await data()).gkalendar.kalendar === 'kal1@group.calendar.google.com' && Object.keys(g.udalosti[KAL] || {}).length > 60), 'kdyz kalendar v Googlu zmizi, aplikace zalozi novy a naplni ho');

  // --- odvolany souhlas
  await az(async () => !(await stav()).pracuje);
  await ulozeno(p);
  g.odvolano = true;
  const r = await pozadavek('/api/gkalendar/prenos', { method: 'POST', body: { kalendar: KAL, nazev: 'x', od: posun(0), polozky: [] } });
  ok(r.stav === 200, 'platny pristupovy token se pouziva dal', r.text.slice(0, 200));
  rovno((await pozadavek('/api/gkalendar/prenos', { method: 'POST', body: { polozky: [{ uid: 'x', den: 'nesmysl' }] } })).stav, 502, 'neplatna data k prenosu se odmitnou');

  // --- odpojeni
  await p.reload(); await p.waitForSelector('nav button');
  await zalozka(p, 'kalendar');
  await p.click('button[data-act=kal-export]');
  await p.waitForSelector('button[data-act=gk-odpojit]');
  p.dialogy.length = 0;
  await p.click('button[data-act=gk-odpojit]');
  await p.waitForSelector('#gk-id');
  st = await stav();
  rovno([st.pripojeno, st.clientId, g.zruseno, p.dialogy.length], [false, CID, ['obnovovaci-1'], 1], 'odpojeni po potvrzeni zrusi opravneni u Googlu a necha Client ID pro pristi pripojeni');
  pred = g.volani.length;
  await p.evaluate(() => { db.terminy.push({ id: 't3', nazev: 'Po odpojení', datum: db.terminy[0].datum, popis: '', hotovo: false }); ulozit(); });
  await cekej(4500);
  rovno(g.volani.length, pred, 'po odpojeni se nic neprenasi');
  rovno((await pozadavek('/api/gkalendar/prenos', { method: 'POST', body: { kalendar: KAL, polozky: [] } })).stav, 502, 'prenos bez pripojeni skonci chybou');

  rovno(p.chyby.filter((c) => !/Failed to load resource|ERR_/.test(c)), [], 'zadne chyby stranky');
  await new Promise((r2) => google.close(r2));
});
