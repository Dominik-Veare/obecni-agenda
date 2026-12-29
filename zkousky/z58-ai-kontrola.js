// AI kontrola hotoveho zapisu proti napodobene sluzbe: jen upozorneni, text zapisu se nemeni
const http = require('http');
const { PORT_CIZI, ADRESA_CIZI, spustServer, novaData, vychozi, data, ok, rovno, stranka, zalozka, krokZasedani, bodZasedani, ulozeno, vypln, hlavni } = require('./spolecne');
hlavni(async () => {
  console.log('Z58 AI kontrola hotoveho zapisu');
  const prijato = [];
  let odpoved = { nalezy: [
    { zavaznost: 'drobnost', oblast: 'srozumitelnost', bod: 'neexistuje', misto: 'Zahájení', citace: 'tohle v zápisu není', popis: 'Drobná nejasnost.' },
    { zavaznost: 'chyba', oblast: 'rozpory', bod: 'b2', misto: '2. Oprava <b>cesty</b>', citace: 'cena je 95 000 Kč', popis: 'Částka nesouhlasí s poznámkami (85 000 Kč). <script>alert(1)</script>' }, null] };
  const sluzba = http.createServer((req, res) => {
    const casti = [];
    req.on('data', (c) => casti.push(c));
    req.on('end', () => {
      const telo = JSON.parse(Buffer.concat(casti).toString('utf8'));
      prijato.push({ pokyny: telo.systemInstruction.parts[0].text, zadani: JSON.parse(telo.contents[0].parts[0].text) });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(odpoved) }] }, finishReason: 'STOP' }] }));
    });
  });
  await new Promise((r) => sluzba.listen(PORT_CIZI, '127.0.0.1', r));

  const d = vychozi(), clenove = d.zastupitele.map((c) => c.id);
  const zas = (id, cislo, datum, body, dalsi = {}) => ({ id, cislo, datum, cas: '18:00', misto: 'Obecní úřad', probehlo: true, zapisHotov: false, zverejneno: false, pritomni: clenove, omluveni: [],
    zapisovatel: 'Irena Polednová', overovatel1: clenove[1], overovatel2: clenove[2], hoste: '', konec: '19:00', vyhotoveno: '', soubory: [], body, ...dalsi });
  d.zasedani = [
    zas('zas1', 6, '2026-12-15', [{ id: 'b1', nazev: 'Zahájení', rozprava: '', usneseni: [] },
      { id: 'b2', nazev: 'Oprava cesty', rozprava: 'Starosta uvedl, že cena je 95 000 Kč.', rozpravaPoznamky: 'cesta, 85 000 Kč', usneseni: [{ id: 'u1', nadpis: '', text: '', navrh: 'Zastupitelstvo schvaluje opravu cesty.', pro: 2, proti: 0, zdrzel: 0 }] }]),
    zas('zas0', 5, '2026-11-20', [{ id: 'c1', nazev: 'Cesta', rozprava: 'x', usneseni: [{ id: 'v1', nadpis: '', text: '', navrh: 'Zastupitelstvo odkládá opravu cesty.', pro: 7, proti: 0, zdrzel: 0 }] }]),
    zas('zas9', 7, '2099-01-10', [{ id: 'e1', nazev: 'Zahájení', rozprava: 'x', usneseni: [] }], { probehlo: false }),
  ];
  await spustServer(novaData('z58', d), { AGENDA_AI_ZAKLAD: ADRESA_CIZI, AGENDA_AI_PAUZA: '30' });
  const p = await stranka();
  const otevri = async (id) => { await zalozka(p, 'zasedani'); await p.click(`[data-act=otevrit][data-id="${id}"]`); await krokZasedani(p, 4); };
  const panel = () => p.textContent('.ai-kontrola');
  const hotovo = () => p.waitForFunction(() => !aiPracuje, null, { timeout: 15000 });

  await otevri('zas1');
  await p.click('button[data-act=ai-kontrola]');
  ok(/Nejdřív zadejte klíč/.test(p.dialogy.at(-1)?.text || '') && !prijato.length, 'bez klice se nic neodesle');
  await zalozka(p, 'obec');
  await p.fill('#ai-klic', 'ZKUSEBNI-KLIC');
  await p.click('button[data-act=ai-ulozit]');
  await p.waitForFunction(() => aiNast?.maKlic);
  await otevri('zas9');
  ok(!(await p.$('button[data-act=ai-kontrola]')), 'u zasedani, ktere teprve bude, se kontrola nenabizi');

  await otevri('zas1');
  p.prijmout = false;
  await p.click('button[data-act=ai-kontrola]');
  ok(/celý text zápisu včetně jmen/.test(p.dialogy.at(-1).text) && /dřívějších usnesení/.test(p.dialogy.at(-1).text) && !prijato.length, 'potvrzeni vyjmenuje, co odejde; po odmitnuti neodejde nic');
  p.prijmout = true;
  const telo = () => p.evaluate(() => JSON.stringify(db.zasedani.find((x) => x.id === 'zas1').body)), pred = await telo();
  await p.click('button[data-act=ai-kontrola]');
  await p.waitForSelector('.ai-kontrola');
  await ulozeno(p);
  const z0 = prijato[0].zadani;
  ok(/NENAVRHUJ ŽÁDNÉ TEXTY/.test(prijato[0].pokyny), 'pokyny zakazuji navrhovat texty');
  ok(/cena je 95 000 Kč/.test(z0.textZapisu) && /Usnesení č\. .* nebylo přijato/.test(z0.textZapisu) && !/<\w/.test(z0.textZapisu), 'odesel text zapisu tak, jak se vytiskne, bez znacek');
  rovno([z0.body[1].puvodniPoznamky, z0.body[1].podbody[0].hlasovani.souhlasiSPoctemPritomnych, z0.body[1].podbody[0].hlasovani.prijato], ['cesta, 85 000 Kč', false, false], 'odesly puvodni poznamky a spocitane hlasovani');
  rovno(z0.drivejsiUsneseni.map((u) => u.zneni), ['Zastupitelstvo odkládá opravu cesty.'], 'drivejsi usneseni bez usneseni z tohoto zasedani');
  rovno(await p.$$eval('.ai-kontrola li .tag', (t) => t.map((x) => x.textContent)), ['chyba', 'drobnost'], 'nalezy jsou serazene podle zavaznosti');
  const t = await panel();
  ok(t.includes('„cena je 95 000 Kč“') && !t.includes('tohle v zápisu není'), 'citace, ktera v zapisu neni, se neukaze');
  ok(t.includes('<script>alert(1)</script>') && !(await p.$('.ai-kontrola script')), 'text od AI se vypisuje jako text');
  ok(!(await p.$('.ai-kontrola textarea, .ai-kontrola [data-act=ai-pouzit]')), 'kontrola nenabizi zadny text k prevzeti');
  rovno(await telo(), pred, 'text zapisu se nezmenil');
  ok(!t.includes('zápis se od kontroly změnil'), 'hned po kontrole neni oznaceni zmeny');

  await bodZasedani(p, 0);
  rovno(await p.locator('button[data-act=ai-kontrola-bod]').count(), 1, 'odkaz na bod ma jen nalez s platnym bodem');
  await p.click('button[data-act=ai-kontrola-bod]');
  ok(await p.$('[data-path="zasedani.0.body.1.rozprava"]'), 'odkaz otevre bod, kde problem je');
  await p.locator('.ai-kontrola li input[type=checkbox]').first().check();
  await ulozeno(p);
  ok(/Kontrola zápisu \(1\)/.test(await panel()) && /Vyřízená upozornění \(1\)/.test(await panel()), 'vyrizene upozorneni se presune stranou');
  await vypln(p, '[data-path="zasedani.0.body.1.rozprava"]', 'Starosta uvedl, že cena je 85 000 Kč.');
  await ulozeno(p);
  await p.reload(); await p.waitForSelector('nav button');
  await otevri('zas1');
  ok(/zápis se od kontroly změnil/.test(await panel()), 'vysledek vydrzi nove nacteni a po uprave textu je oznaceny');

  odpoved = { nalezy: [] };
  await p.click('button[data-act=ai-kontrola]'); await hotovo(); await ulozeno(p);
  ok(prijato[1].zadani.posouzeneNalezy?.length === 1 && /85 000/.test(prijato[1].zadani.posouzeneNalezy[0].popis), 'opakovana kontrola posle vyrizena upozorneni, aby se neopakovala');
  ok(/Všechna upozornění jsou vyřízená/.test(await panel()) && !/od kontroly změnil/.test(await panel()), 'po nove kontrole zustala jen vyrizena upozorneni');

  odpoved = { vysledek: 'ok' };
  await p.click('button[data-act=ai-kontrola]'); await hotovo();
  ok(/nevrátila čitelný výsledek kontroly/.test(await p.textContent('#app')) && (await data()).zasedani[0].aiKontrola.nalezy.length === 1, 'odpoved bez seznamu nalezu je chyba, ne zapis bez problemu; minuly vysledek zustal');
  await p.click('button[data-act=ai-kontrola-smazat]'); await ulozeno(p);
  ok(!(await p.$('.ai-kontrola')) && !(await data()).zasedani[0].aiKontrola, 'vysledek jde smazat');
  await new Promise((r) => sluzba.close(r));
  rovno(p.chyby, [], 'zadne chyby v konzoli');
});
