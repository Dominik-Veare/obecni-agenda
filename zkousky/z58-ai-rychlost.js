// AI: rychly prechod pri pretizeni, soubezny dotaz pri mlceni, odlozeni pretizeneho modelu, prubezna odpoved a preruseni
const http = require('http');
const path = require('path');
const { REPO, PORT_CIZI, ADRESA_CIZI, cekej, spustServer, novaData, vychozi, data, ok, rovno, stranka, zalozka, krokZasedani, pozadavek, hlavni } = require('./spolecne');

hlavni(async () => {
  console.log('Z58 AI: rychlost a přerušení');
  // chovani(model) vraci { stav } | { mlci: true } | { text, po } (odpoved po castech) | { useknout: text } (odmlci se uprostred) | { chybaVProudu }
  let chovani = () => ({ text: '{"body": []}' });
  const prijato = [], zavreno = [];
  const sluzba = http.createServer((req, res) => {
    const casti = [];
    req.on('data', (c) => casti.push(c));
    req.on('end', async () => {
      const model = (/models\/([^:]+):streamGenerateContent\?alt=sse$/.exec(req.url) || [])[1] || req.url;
      prijato.push(model);
      res.on('close', () => { if (!res.writableFinished) zavreno.push(model); });
      const o = chovani(model);
      if (o.mlci) return;
      if (o.stav) { res.writeHead(o.stav, { 'Content-Type': 'application/json' }); return res.end('{"error":{"message":"overloaded"}}'); }
      res.writeHead(200, { 'Content-Type': 'text/event-stream' });
      const kus = (text, dalsi = {}) => res.write(`data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text }] }, ...dalsi }] })}\r\n\r\n`);
      if (o.chybaVProudu) { res.write(`data: ${JSON.stringify({ error: { code: 503, message: 'overloaded' } })}\r\n\r\n`); return res.end(); }
      if (o.useknout) return kus(o.useknout);
      // cesky text rozdeleny i uprostred znaku, jak ho muze rozdelit sit
      for (let i = 0; i < o.text.length; i += 7) { kus(o.text.slice(i, i + 7)); if (o.po) await cekej(o.po); if (res.destroyed) return; }
      const konec = Buffer.from(`data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text: ' ' }], poznamka: 'ěšč' }, finishReason: 'STOP' }] })}\r\n\r\n`);
      const pul = konec.indexOf(Buffer.from('ě')) + 1;
      res.write(konec.subarray(0, pul)); await cekej(5); res.end(konec.subarray(pul));
    });
  });
  await new Promise((r) => sluzba.listen(PORT_CIZI, '127.0.0.1', r));
  const az = async (f, ms = 5000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await cekej(25); } return false; };

  // ---------- modul primo ----------
  Object.assign(process.env, { AGENDA_AI_ZAKLAD: ADRESA_CIZI, AGENDA_AI_PAUZA: '30', AGENDA_AI_ZALOHA: '250' });
  const dirAi = novaData('z58-modul');
  let ai;
  const nacti = (model = 'auto') => { delete require.cache[require.resolve(path.join(REPO, 'ai.js'))]; ai = require(path.join(REPO, 'ai.js')); ai.init(dirAi); ai.ulozNastaveni({ model, klic: 'KLIC-58' }); prijato.length = 0; zavreno.length = 0; };
  nacti();
  const M = ai.verejneNastaveni().modely;
  const dotaz = async (onStav, signal) => { try { return { v: await ai.dotaz('pokyny', 'x', onStav, signal) }; } catch (e) { return { chyba: e.message, preruseno: e.preruseno }; } };

  chovani = (m) => (m === M[0] ? { stav: 503 } : { text: '{"body": [{"rozprava": "Příliš žluťoučký kůň"}]}' });
  const stavy = [];
  let r = await dotaz((s) => stavy.push(s));
  rovno([r.v?._model, r.v?.body[0].rozprava, prijato], [M[1], 'Příliš žluťoučký kůň', [M[0], M[1]]], 'pretizeny model se neopakuje, hned odpovi dalsi; odpoved po castech se slozi i s diakritikou');
  ok(stavy.every((s, i) => !i || s.procent >= stavy[i - 1].procent) && stavy.at(-1).procent === 100, 'ukazatel prubehu nikdy neskoci zpet');
  prijato.length = 0;
  r = await dotaz();
  rovno([prijato, r.v?._preskoceno], [[M[1]], [M[0]]], 'dalsi dotaz pretizeny model preskoci a rekne to');
  const ted = Date.now; prijato.length = 0;
  Date.now = () => ted() + 6 * 60000;
  try { await dotaz(); } finally { Date.now = ted; }
  rovno(prijato[0], M[0], 'po peti minutach se nejschopnejsi model zase zkousi prvni');

  nacti(M[0]);
  await dotaz(); prijato.length = 0; await dotaz();
  rovno(prijato[0], M[0], 'vedome vybrany model se zkousi prvni vzdy, i po pretizeni');

  nacti();
  chovani = (m) => (m === M[0] ? { mlci: true } : { text: '{"body": []}' });
  let t = Date.now();
  r = await dotaz();
  rovno([r.v?._model, prijato, Date.now() - t < 2000], [M[1], [M[0], M[1]], true], 'kdyz model mlci, zepta se soubezne dalsi a pouzije se jeho odpoved');
  ok(await az(() => zavreno.includes(M[0])), 'dotaz u pomalejsiho modelu se po dokonceni ukonci');

  nacti();
  let prvni = true;
  chovani = (m) => { if (m !== M[0]) return { mlci: true }; prvni = false; return { text: '{"body": []}', po: 300 }; };
  r = await dotaz();
  rovno([prvni, r.v?._model, prijato], [false, M[0], [M[0]]], 'model, ktery uz pise, se necha dokoncit a dalsi se nepta');

  nacti();
  process.env.AGENDA_AI_TICHO = '200';
  chovani = (m) => (m === M[0] ? { useknout: '{"body": [' } : m === M[1] ? { chybaVProudu: true } : { text: '{"body": []}' });
  r = await dotaz();
  delete process.env.AGENDA_AI_TICHO;
  rovno([r.v?._model, prijato], [M[2], [M[0], M[1], M[2]]], 'odmlceni uprostred odpovedi i chyba poslana v prubehu vedou na dalsi model');

  nacti();
  let kolikrat = 0;
  chovani = () => (++kolikrat <= M.length ? { stav: 503 } : { text: '{"body": []}' });
  r = await dotaz();
  rovno([r.v?._model, prijato], [M[0], [...M, M[0]]], 'kdyz jsou pretizene vsechny, po pauze zacne druhe kolo od nejlepsiho');

  nacti();
  chovani = () => ({ mlci: true });
  const rizeni = new AbortController();
  setTimeout(() => rizeni.abort(), 400);
  t = Date.now();
  r = await dotaz(null, rizeni.signal);
  ok(r.preruseno === true && Date.now() - t < 1500 && await az(() => zavreno.length === 2), 'preruseni hned skonci a ukonci vsechny rozbehnute dotazy', { r, zavreno });

  // ---------- aplikace ----------
  const d = vychozi();
  d.zasedani = [{ id: 'zas1', cislo: 6, datum: '2026-12-15', cas: '18:00', misto: 'Obecní úřad', probehlo: true, zapisHotov: false, zverejneno: false,
    pritomni: d.zastupitele.map((c) => c.id), omluveni: [], zapisovatel: '', overovatel1: '', overovatel2: '', hoste: '', konec: '', vyhotoveno: '', soubory: [],
    body: [{ id: 'b1', nazev: 'Zahájení', rozprava: 'zahájil starosta', usneseni: [] }] }];
  await spustServer(novaData('z58', d), { AGENDA_AI_ZAKLAD: ADRESA_CIZI, AGENDA_AI_PAUZA: '30', AGENDA_AI_ZALOHA: '60000' });
  await pozadavek('/api/ai/nastaveni', { method: 'POST', body: { model: 'auto', klic: 'KLIC-58' } });
  const p = await stranka();
  await zalozka(p, 'zasedani');
  await p.click('tr[data-act=otevrit]');
  await krokZasedani(p, 4);
  const pred = JSON.stringify((await data()).zasedani);
  prijato.length = 0; zavreno.length = 0;
  await p.click('button[data-act=ai-zapis]');
  await az(() => prijato.length === 1);
  await p.click('.ai-progress button[data-act=ai-prerusit]');
  await p.waitForFunction(() => !aiPracuje, null, { timeout: 2000 });
  ok(/Práce AI byla přerušena/.test(await p.innerText('#app')) && !(await p.$('.ai-progress')) && await p.isEnabled('button[data-act=ai-zapis]'), 'zapis: Prerusit praci hned ukonci a tlacitko jde znovu pouzit');
  ok(await az(() => zavreno.length === 1), 'zapis: po preruseni se ukonci i dotaz u Googlu');
  rovno([JSON.stringify((await data()).zasedani) === pred, prijato.length], [true, 1], 'zapis: preruseni nic nezmeni a dalsi model se uz nepta');

  // prubeh behem psani meni jen ukazatel: tlacitko Prerusit zustava tentyz prvek
  chovani = () => ({ text: JSON.stringify({ body: [{ id: 'b1', rozprava: 'Zasedání zahájil starosta obce. '.repeat(8), podbody: [] }] }), po: 40 });
  await p.click('button[data-act=ai-zapis]');
  await p.waitForSelector('.ai-progress button');
  await p.evaluate(() => { window.tl = document.querySelector('.ai-progress button'); });
  await p.waitForFunction(() => /píše odpověď/.test(document.querySelector('.ai-progress')?.innerText || ''), null, { timeout: 5000 });
  ok(await p.evaluate(() => window.tl.isConnected), 'prubeh prace neprekresluje tlacitko Prerusit');
  await p.waitForSelector('.ai-panel', { timeout: 10000 });
  ok(true, 'po preruseni jde praci spustit znovu a dokoncit');

  await krokZasedani(p, 3);
  await p.click('button[data-act=scenar-otevrit]');
  chovani = () => ({ mlci: true }); prijato.length = 0; zavreno.length = 0;
  await p.click('button[data-act=scenar-ai]');
  await az(() => prijato.length === 1);
  await p.click('.ai-progress button[data-act=ai-prerusit]');
  await p.waitForFunction(() => !scenarPracuje, null, { timeout: 2000 });
  ok(await az(() => zavreno.length === 1), 'scenar: praci jde prerusit');

  await zalozka(p, 'obec');
  const jdeVzory = await p.$('#ai-vzor-soubor');
  if (jdeVzory) {
    prijato.length = 0; zavreno.length = 0;
    await p.setInputFiles('#ai-vzor-soubor', [1, 2].map((i) => ({ name: `sken${i}.pdf`, mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 sken') })));
    await p.click('button[data-act=ai-vzor-nahrat]');
    await az(() => prijato.length === 1);
    await p.click('button[data-act=ai-prerusit][data-k=vzory]');
    await p.waitForFunction(() => !aiPracuje, null, { timeout: 2000 });
    ok(/Načítání bylo přerušeno/.test(await p.innerText('#app')) && await az(() => zavreno.length === 1) && prijato.length === 1, 'stare zapisy: preruseni zastavi i zbyvajici soubory');
  } else ok(false, 'nahrani starych zapisu je v Nastaveni');
  // shrnuti zpravy: preruseni ho odstrani, aby slo spustit znovu
  prijato.length = 0; zavreno.length = 0;
  rovno(await p.evaluate(async () => {
    aiShrnutiZprav.x = { stav: 'pracuje', text: 'AI připravuje shrnutí…' };
    const tl = /data-k="zprava:x"/.test(aiShrnutiHtml('x'));
    const slib = aiPozadavek('zprava:x', '/api/ai/zapis', aiJson({ pokyny: 'p', zadani: 'z' }), (r) => r.json()).catch((e) => e.preruseno);
    await new Promise((r) => setTimeout(r, 300));
    akce['ai-prerusit']({ k: 'zprava:x' });
    return [tl, await slib];
  }), [true, true], 'shrnuti zpravy ma tlacitko Prerusit a jde zrusit');
  ok(await az(() => zavreno.length === 1), 'shrnuti zpravy: ukonci se i dotaz u Googlu');
  rovno(p.chyby.filter((c) => !/Failed to load resource/.test(c)), [], 'zadne neocekavane chyby v konzoli');
  sluzba.closeAllConnections(); sluzba.close();
});
