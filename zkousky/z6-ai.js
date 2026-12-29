// AI asistent proti napodobene sluzbe: klic v hlavicce, prechod na dalsi model, panel navrhu a zachovani rozepsanych uprav
const http = require('http');
const { PORT_CIZI, ADRESA_CIZI, spustServer, novaData, vychozi, data, ok, rovno, stranka, zalozka, krokZasedani, bodZasedani, ulozeno, hlavni, pozadavek } = require('./spolecne');
hlavni(async () => {
  console.log('Z6 AI asistent (napodobena sluzba)');
  const prijato = [];
  const odpovedAi = { body: [{ id: 'b1', rozprava: 'Zasedání zahájil starosta obce pan Jakub Doubíček v 18:00.', podbody: [] },
    { id: 'b2', rozprava: 'Zastupitelé projednali opravu cesty ke hřbitovu za 85 000 Kč.', podbody: [{ id: 'u1', text: 'Podbod: text od AI.' }] }],
  kontrola: [{ zavaznost: 'upozorneni', misto: 'Závěr', popis: 'Chybí čas ukončení zasedání.' }, { zavaznost: 'chyba', misto: '<b>Bod 2</b>', popis: 'Zkouška <script>alert(1)</script>' }],
  usneseni: [{ bod: 'b2', podbod: '', zneni: 'Zastupitelstvo obce Ukázková schvaluje opravu cesty ke hřbitovu za cenu [doplnit: částka].', opora: 'zákon č. 128/2000 Sb., § 84 odst. 1 (k ověření)', rozpory: [{ cislo: '1', datum: '2026-11-09', popis: 'Zkušební rozpor.' }], poznamka: 'Doplnit částku.' }] };
  const sluzba = http.createServer((req, res) => {
    const casti = [];
    req.on('data', (c) => casti.push(c));
    req.on('end', () => {
      const model = decodeURIComponent((/models\/([^:]+):(?:streamG|g)enerateContent/.exec(req.url) || [])[1] || '');
      prijato.push({ url: req.url, klic: req.headers['x-goog-api-key'], model, telo: JSON.parse(Buffer.concat(casti).toString('utf8')) });
      if (model === 'gemini-3.8-flash') { res.writeHead(503, { 'Content-Type': 'application/json' }); return res.end('{"error":{"message":"overloaded"}}'); }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ candidates: [{ content: { parts: [{ text: '```json\n' + JSON.stringify(odpovedAi) + '\n```' }] }, finishReason: 'STOP' }] }));
    });
  });
  await new Promise((r) => sluzba.listen(PORT_CIZI, '127.0.0.1', r));

  const d = vychozi();
  d.zasedani = [{ id: 'zas1', cislo: 6, datum: '2026-12-15', cas: '18:00', misto: 'Obecní úřad Ukázková', probehlo: true, zapisHotov: false, zverejneno: false,
    pritomni: d.zastupitele.map((c) => c.id), omluveni: [], zapisovatel: 'Irena Polednová', overovatel1: 'cap', overovatel2: 'kolb', hoste: '', konec: '', vyhotoveno: '', soubory: [],
    body: [{ id: 'b1', nazev: 'Zahájení', rozprava: 'zahájil starosta 18:00', usneseni: [] },
      { id: 'b2', nazev: 'Oprava cesty', rozprava: 'cesta ke hřbitovu, 85 000 Kč', usneseni: [{ id: 'u1', nadpis: 'Podbod', text: 'poznámka podbodu', navrh: '' }] }] }];
  await spustServer(novaData('z6', d), { AGENDA_AI_ZAKLAD: ADRESA_CIZI, AGENDA_AI_PAUZA: '30' });
  const p = await stranka();

  // bez klice: tlacitko vysvetli, co chybi
  await zalozka(p, 'zasedani');
  await p.click('tr[data-act=otevrit]');
  await p.waitForSelector('button[data-act=ai-zapis]');
  p.dialogy.length = 0;
  await p.click('button[data-act=ai-zapis]');
  ok(/Nejdřív zadejte klíč/.test(p.dialogy[0]?.text || ''), 'bez klice: vyzva k zadani klice');
  rovno(prijato.length, 0, 'bez klice se nic neodeslalo');

  await zalozka(p, 'obec');
  await p.fill('#ai-klic', 'ZKUSEBNI-KLIC-123');
  await p.click('button[data-act=ai-ulozit]');
  await p.waitForFunction(() => document.querySelector('#app').innerText.includes('klíč je zadaný'), null, { timeout: 4000 });
  const nast = JSON.parse((await pozadavek('/api/ai/nastaveni')).text);
  ok(nast.maKlic === true && !JSON.stringify(nast).includes('ZKUSEBNI'), 'klic je ulozen a do rozhrani se nevraci');

  await zalozka(p, 'zasedani');
  await p.click('tr[data-act=otevrit]');
  await bodZasedani(p, 1);
  await p.check('input[data-path="zasedani.0.body.1.aiUsneseni"]');
  p.dialogy.length = 0;
  await p.click('button[data-act=ai-zapis]');
  await p.waitForSelector('.ai-panel', { timeout: 15000 });
  ok(/Odeslat podklady k zasedání č. 6 do Google Gemini\?/.test(p.dialogy[0].text) && /dosavadních usnesení/.test(p.dialogy[0].text), 'pred odeslanim se aplikace zepta a rekne, co odejde');
  rovno(prijato.map((x) => x.model), ['gemini-3.8-flash', 'gemini-3.6-flash'], 'pretizeny model: hned dalsi model v rade');
  ok(prijato.every((x) => x.klic === 'ZKUSEBNI-KLIC-123' && !/key=/.test(x.url) && !x.url.includes('ZKUSEBNI')), 'klic jde v hlavicce, v adrese neni');
  ok(prijato[0].telo.contents[0].parts[0].text.includes('"nazev": "Oprava cesty"') && prijato[0].telo.systemInstruction.parts[0].text.includes('zapisovatel zastupitelstva'), 'odesly podklady zasedani a pokyny');
  const panel = await p.innerText('.ai-panel');
  ok(/Zpracoval model gemini-3\.6-flash \(gemini-3\.8-flash přetížený, nedostupný nebo pomalejší\)/.test(panel), 'panel rika, ktery model odpovedel a ktery byl preskocen');
  ok(/KONTROLA \(2\)/i.test(panel) && /TEXT ZÁPISU \(3\)/i.test(panel) && /NÁVRHY USNESENÍ \(1\)/i.test(panel), 'panel ma kontrolu (2), texty (3) a navrh usneseni (1)', panel.slice(0, 300));
  ok(!(await p.$('.ai-panel script')) && panel.includes('<script>alert(1)</script>') && panel.includes('<b>Bod 2</b>'), 'text od AI se vypisuje jako text, ne jako HTML');
  ok(/Možný rozpor s dřívějšími usneseními/.test(panel) && /usnesení č\. 1 \(9\. 11\. 2026\)/.test(panel), 'rozpor s drivejsim usnesenim je videt i s datem');
  const chybi = await p.$$eval('.ai-navrh', (r) => r.map((x) => [x.querySelector('.ai-navrh-hd b').textContent, (x.querySelector('p.hlaska b') || {}).textContent || '']));
  rovno(chybi, [['1. Zahájení', 'Polednová, Čáp, Kolb'], ['2. Oprava cesty', ''], ['2. Oprava cesty – Podbod', ''], ['2. Oprava cesty', '']], 'kontrola udaju: u zahajeni chybi jmena overovatelu a zapisovatele, cisla 18:00 a 85 000 nechybi');

  // rozepsane upravy navrhu preziji prekresleni po prevzeti jineho navrhu
  await p.fill('textarea[data-ai-text="b2"]', 'UPRAVENO UŽIVATELEM: oprava cesty za 85 000 Kč.');
  await p.fill('textarea[data-ai-text="us0"]', 'Zastupitelstvo obce Ukázková schvaluje opravu cesty ke hřbitovu za 85 000 Kč.');
  await p.click('button[data-act=ai-pouzit][data-k="b1"]');
  await p.waitForTimeout(100);
  rovno(await p.inputValue('textarea[data-ai-text="b2"]'), 'UPRAVENO UŽIVATELEM: oprava cesty za 85 000 Kč.', 'po prevzeti jineho navrhu zustala uprava textu bodu 2');
  rovno(await p.inputValue('textarea[data-ai-text="us0"]'), 'Zastupitelstvo obce Ukázková schvaluje opravu cesty ke hřbitovu za 85 000 Kč.', 'zustala i uprava navrhu usneseni');
  await bodZasedani(p, 0);
  rovno(await p.inputValue('textarea[data-path="zasedani.0.body.0.rozprava"]'), 'Zasedání zahájil starosta obce pan Jakub Doubíček v 18:00.', 'prevzaty navrh je v textu bodu 1');
  await p.click('button[data-act=ai-pouzit][data-k="b2"]');
  await p.click('button[data-act=ai-pouzit][data-k="us0"]');
  await p.click('button[data-act=ai-zahodit][data-k="u1"]');
  await ulozeno(p);
  let z = (await data()).zasedani[0];
  rovno([z.body[1].rozprava, z.body[1].rozpravaPoznamky], ['UPRAVENO UŽIVATELEM: oprava cesty za 85 000 Kč.', 'cesta ke hřbitovu, 85 000 Kč'], 'bod 2: ulozen upraveny text a puvodni poznamky jsou odlozene');
  rovno(z.body[1].usneseni.map((b) => b.navrh), ['', 'Zastupitelstvo obce Ukázková schvaluje opravu cesty ke hřbitovu za 85 000 Kč.'], 'navrh usneseni vznikl jako nove usneseni s upravenym znenim');
  rovno(z.body[1].usneseni[0].text, 'poznámka podbodu', 'zahozeny navrh podbod nezmenil');
  ok(/TEXT ZÁPISU \(0\)/i.test(await p.innerText('.ai-panel')), 'po zpracovani vsech navrhu je seznam prazdny');
  // navrat k puvodnim poznamkam
  p.dialogy.length = 0;
  await bodZasedani(p, 1);
  await p.click('button[data-act=ai-vratit][data-cesta="zasedani.0.body.1"]');
  await ulozeno(p);
  z = (await data()).zasedani[0];
  rovno([z.body[1].rozprava, 'rozpravaPoznamky' in z.body[1]], ['cesta ke hřbitovu, 85 000 Kč', false], 'vratit moje poznamky obnovi puvodni text');
  await p.click('button[data-act=ai-zavrit]');
  ok(!(await p.$('.ai-panel')), 'panel jde zavrit');

  // sluzba odmitne klic -> srozumitelna chyba, zadny pad
  sluzba.removeAllListeners('request');
  sluzba.on('request', (req, res) => { req.resume(); res.writeHead(403, { 'Content-Type': 'application/json' }); res.end('{"error":{"message":"API key not valid"}}'); });
  await p.click('button[data-act=ai-zapis]');
  await p.waitForFunction(() => /odmítl požadavek/.test(document.querySelector('#app').innerText), null, { timeout: 8000 });
  ok(true, 'odmitnuty klic: hlaska „Google Gemini odmítl požadavek“');
  // sluzba nedostupna
  await new Promise((r) => sluzba.close(r));
  await p.click('button[data-act=ai-zapis]');
  await p.waitForFunction(() => /nepodařilo spojit/.test(document.querySelector('#app').innerText), null, { timeout: 20000 });
  ok(true, 'nedostupna sluzba: hlaska o spojeni');
  rovno(p.chyby.filter((c) => !/Failed to load resource/.test(c)), [], 'zadne neocekavane chyby v konzoli');
});
