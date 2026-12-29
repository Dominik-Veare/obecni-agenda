// Stare zapisy pro AI (vzory a kontext) + vyzadani chybejicich udaju k bodovemu doplneni bez halucinaci
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { PORT_CIZI, ADRESA_CIZI, spustServer, novaData, vychozi, data, ok, rovno, stranka, zalozka, ulozeno, hlavni } = require('./spolecne');

hlavni(async () => {
  console.log('Z40 Staré zápisy pro AI a bodové doplnění');
  const prijato = [];
  const sluzba = http.createServer((req, res) => {
    const casti = [];
    req.on('data', (c) => casti.push(c));
    req.on('end', () => {
      const telo = JSON.parse(Buffer.concat(casti).toString('utf8'));
      const parts = telo?.contents?.[0]?.parts || [];
      prijato.push({ telo, parts });
      // PDF extrakce (inlineData)
      if (parts.some((p) => p.inlineData?.mimeType === 'application/pdf')) {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({
          candidates: [{ content: { parts: [{ text: JSON.stringify({ text: 'Zápis č. 3/2023 ze zasedání ZO Ukázková – přepsáno z PDF.' }) }] }, finishReason: 'STOP' }],
        }));
      }
      const zadani = JSON.parse(parts[0].text);
      const maDoplneni = Array.isArray(zadani.doplneneUdaje) && zadani.doplneneUdaje.length > 0;
      const odpoved = !maDoplneni ? {
        body: [
          { id: 'b1', rozprava: 'Zasedání zahájil starosta obce pan Jakub Doubíček v 18:00.', podbody: [] },
          { id: 'b2', rozprava: 'Starosta předložil podklady k opravě veřejného osvětlení za 120 000 Kč.', podbody: [] },
        ],
        kontrola: [{ zavaznost: 'upozorneni', misto: 'Závěr', popis: 'Chybí čas ukončení zasedání.' }],
        usneseni: [],
        dotazy: [
          { id: 'd1', bod: 'b2', misto: '2. Veřejné osvětlení', otazka: 'Kdo vystoupil v rozpravě a jaké padly připomínky?', proc: 'V poznámkách chybí průběh rozpravy.' },
          { id: 'd2', bod: '', misto: 'Závěr', otazka: 'V kolik hodin zasedání skončilo?', proc: 'Čas konce není vyplněný.' },
        ],
      } : {
        body: [
          { id: 'b1', rozprava: 'Zasedání zahájil starosta obce pan Jakub Doubíček v 18:00.', podbody: [] },
          { id: 'b2', rozprava: 'Starosta předložil podklady k opravě veřejného osvětlení za 120 000 Kč. Pan Jan Kolb navrhl výměnu lamp i u kapličky. Zasedání skončilo v 19:25.', podbody: [] },
        ],
        kontrola: [],
        usneseni: [],
        dotazy: [],
      };
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(odpoved) }] }, finishReason: 'STOP' }] }));
    });
  });
  await new Promise((r) => sluzba.listen(PORT_CIZI, '127.0.0.1', r));

  const d = vychozi();
  d.zasedani = [{
    id: 'zas1', cislo: 7, datum: '2026-12-16', cas: '18:00', misto: 'Obecní úřad Ukázková', probehlo: true, zapisHotov: false, zverejneno: false,
    pritomni: d.zastupitele.map((c) => c.id), omluveni: [], zapisovatel: 'Irena Polednová', overovatel1: 'cap', overovatel2: 'kolb', hoste: '', konec: '', vyhotoveno: '', soubory: [],
    body: [
      { id: 'b1', nazev: 'Zahájení', rozprava: 'zahájil starosta 18:00', usneseni: [] },
      { id: 'b2', nazev: 'Veřejné osvětlení', podklady: 'výměna 12 LED svítidel, nabídka Elektro s.r.o. 120 000 Kč', scenar: 'Přistoupíme k bodu veřejné osvětlení.', rozprava: '', usneseni: [] },
    ],
  }];
  await spustServer(novaData('z40', d), { AGENDA_AI_ZAKLAD: ADRESA_CIZI, AGENDA_AI_PAUZA: '30' });
  const p = await stranka();

  // ulozit zkusobni klic
  await zalozka(p, 'obec');
  await p.fill('#ai-klic', 'ZKUSEBNI-KLIC-40');
  await p.click('button[data-act=ai-ulozit]');
  await p.waitForFunction(() => document.querySelector('#app').innerText.includes('klíč je zadaný'), null, { timeout: 4000 });

  // 1) nahrani stareho zapisu (.txt) v Zasedani -> Stare zapisy pro AI
  await zalozka(p, 'zasedani');
  await p.click('button[data-act=ai-vzory-otevrit]');
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ukazkova-z40-'));
  const txtSoubor = path.join(tmpDir, 'Zapis_4_2024.txt');
  fs.writeFileSync(txtSoubor, 'Zápis č. 4/2024: Zasedání zahájil starosta v 18:00. Přítomno bylo 7 členů ZO.', 'utf8');
  await p.setInputFiles('#ai-vzor-soubor', txtSoubor);
  await p.click('button[data-act=ai-vzor-nahrat]');
  await p.waitForFunction(() => document.querySelector('#app').innerText.includes('Nahráno 1 starý zápis'), null, { timeout: 5000 });
  await ulozeno(p);

  // 2) rucni vlozeni druheho stareho zapisu a vypnuti prvniho
  await p.click('button[data-act=ai-vzor-rucne-prep]');
  await p.fill('#ai-vzor-nazev', 'Zápis č. 2/2025');
  await p.fill('#ai-vzor-rok', '2025');
  await p.fill('#ai-vzor-text', 'Zápis č. 2/2025: Starosta obce přivítal zastupitele i občany.');
  await p.click('button[data-act=ai-vzor-pridat]');
  await ulozeno(p);

  // 3) nahrani PDF (prepis pres napodobenou Gemini sluzbu)
  const pdfSoubor = path.join(tmpDir, 'Zapis_3_2023.pdf');
  fs.writeFileSync(pdfSoubor, Buffer.from('%PDF-1.4\n%%EOF'));
  await p.setInputFiles('#ai-vzor-soubor', pdfSoubor);
  await p.click('button[data-act=ai-vzor-nahrat]');
  await p.waitForFunction(() => document.querySelector('#app').innerText.includes('Zapis 3 2023'), null, { timeout: 8000 });
  await ulozeno(p);
  fs.rmSync(tmpDir, { recursive: true, force: true });

  let dbData = await data();
  rovno(dbData.aiVzory.length, 3, 'v databazi jsou 3 nahrane stare zapisy');
  ok(dbData.aiVzory.some((v) => v.rok === '2023' && /přepsáno z PDF/.test(v.text)), 'PDF zapis se prepsal pres Gemini');

  // vypnout jeden ze vzoru (nejstarsi na indexu 2)
  await p.uncheck('input[data-path="aiVzory.2.aktivni"]');
  await ulozeno(p);

  // 4) otevrit zasedani a spustit AI: overit, ze odchazeji podklady, scenar, aktivni vzory a prisny zakaz halucinaci
  await p.click('tr[data-act=otevrit]');
  p.dialogy.length = 0;
  await p.click('button[data-act=ai-zapis]');
  await p.waitForSelector('.ai-dotazy', { timeout: 10000 });
  ok(/2 staré zápisy jako vzor stylu a kontext/.test(p.dialogy[0]?.text || ''), 'potvrzovaci dialog hlasi pocet aktivnich starych zapisu');

  const prvniDotaz = prijato.find((x) => !x.parts.some((q) => q.inlineData));
  const systemText = prvniDotaz.telo.systemInstruction.parts[0].text;
  const zadani1 = JSON.parse(prvniDotaz.parts[0].text);
  ok(systemText.includes('ZÁKAZ HALUCINACÍ') && systemText.includes('vzoroveZapisy'), 'pokyny obsahuji zakaz halucinaci a praci se vzorovymi zapisy');
  rovno(zadani1.vzoroveZapisy.length, 2, 'odesly prave 2 aktivni stare zapisy (vypnuty se neposlal)');
  ok(zadani1.body[1].podklady.includes('12 LED svítidel') && zadani1.body[1].scenar.includes('veřejné osvětlení'), 'odesly podklady a scenar z pripraveneho programu');

  // 5) uzivatel odpovi bodove na vyzadane dotazy a necha AI dokoncit zapis
  const dotazyText = await p.innerText('.ai-dotazy');
  ok(/Chybějící údaje – doplňte bodově \(2\)/i.test(dotazyText) && dotazyText.includes('Kdo vystoupil v rozpravě'), 'panel zobrazuje vyzadane dotazy AI');
  await p.fill('textarea[data-ai-odp="d1"]', '- Jan Kolb: navrhl vyměnit lampy i u kapličky');
  await p.fill('textarea[data-ai-odp="d2"]', '19:25');
  await p.click('button[data-act=ai-doplnit]');
  await p.waitForFunction(() => !document.querySelector('.ai-dotazy') && (document.querySelector('textarea[data-ai-text="b2"]')?.value || '').includes('u kapličky'), null, { timeout: 10000 });

  const druhyDotaz = prijato[prijato.length - 1];
  const zadani2 = JSON.parse(druhyDotaz.parts[0].text);
  rovno(zadani2.doplneneUdaje.length, 2, 'druhy dotaz obsahuje doplnene udaje k obema otazkam');
  ok(zadani2.doplneneUdaje[0].odpoved.includes('Jan Kolb') && zadani2.doplneneUdaje[1].odpoved === '19:25', 'bodove odpovedi uzivatele se spravne predaly AI');

  // prevzit dokonceny text do bodu 2
  await p.click('button[data-act=ai-pouzit][data-k="b2"]');
  await ulozeno(p);
  dbData = await data();
  ok(dbData.zasedani[0].body[1].rozprava.includes('u kapličky') && dbData.zasedani[0].body[1].rozprava.includes('19:25'), 'dokonceny text z bodovych odpovedi se prevzal do zapisu');

  await new Promise((r) => sluzba.close(r));
  rovno(p.chyby.filter((c) => !/Failed to load resource/.test(c)), [], 'zadne neocekavane chyby v konzoli');
});
