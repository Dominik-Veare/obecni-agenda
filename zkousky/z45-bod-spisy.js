// Zkouska pripojeni souvisejicich cisel jednacich (spisu) k bodum zasedani:
// vyber, nezdvojeni, zpetna vazba ve spisu, navrat zpet, predani POUZE obsahu (ne metadat) do AI a scenare, odebrani vazby.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { PORT_CIZI, ADRESA_CIZI, spustServer, novaData, vychozi, data, ok, rovno, stranka, zalozka, krokZasedani, bodZasedani, ulozeno, hlavni } = require('./spolecne');

hlavni(async () => {
  console.log('Z45 Propojení bodů zasedání s čísly jednacími (spisy) – do AI jen obsah');
  const prijatoAi = [];
  const sluzba = http.createServer((req, res) => {
    const casti = [];
    req.on('data', (c) => casti.push(c));
    req.on('end', () => {
      const telo = JSON.parse(Buffer.concat(casti).toString('utf8'));
      prijatoAi.push(telo?.contents?.[0]?.parts || []);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        candidates: [{ content: { parts: [{ text: JSON.stringify({ body: [], kontrola: [], usneseni: [], dotazy: [] }) }] }, finishReason: 'STOP' }],
      }));
    });
  });
  await new Promise((r) => sluzba.listen(PORT_CIZI, '127.0.0.1', r));

  const d = vychozi();
  const rok = new Date().getFullYear();
  d.zasedani = [{
    id: 'zas1', cislo: 3, datum: `${rok}-12-10`, cas: '18:00', misto: 'OÚ',
    probehlo: false, zapisHotov: false, zverejneno: false,
    pritomni: d.zastupitele.map((c) => c.id), omluveni: [], zapisovatel: '', overovatel1: '', overovatel2: '',
    hoste: '', konec: '', vyhotoveno: '', soubory: [],
    body: [
      { id: 'b1', nazev: 'Zahájení', rozprava: '', usneseni: [] }, // schvalne bez prilohy i spisy kvuli zpetne kompatibilite
      { id: 'b2', nazev: 'Oprava místní komunikace', rozprava: '', usneseni: [], prilohy: [], spisy: [] },
    ],
  }];
  d.posta = {
    zkratka: 'MAL',
    zaznamy: [
      {
        id: 'sp1', poradi: 10, rok, datum: `${rok}-12-01`, smer: 'doruceny', odesilatel: 'Silnice s.r.o.',
        vec: 'Cenová nabídka na opravu cesty', spisZnak: '123', skart: 'S/5', vyrizuje: 'Starosta', vyrizeno: '',
        dokumenty: [
          { id: 'dok1', c: 1, smer: 'prijaty', datum: `${rok}-12-01`, popis: 'Nabídka', soubory: ['nabidka.txt', 'zprava.eml', 'zprava.txt'] },
        ],
      },
      {
        id: 'sp2', poradi: 11, rok, datum: `${rok}-12-05`, smer: 'vlastni', adresat: 'Krajský úřad',
        vec: 'Žádost o stanovisko k opravě', spisZnak: '123', skart: 'S/5', vyrizuje: 'Místostarosta', vyrizeno: `${rok}-12-06`,
        dokumenty: [
          { id: 'dok2', c: 1, smer: 'odeslany', datum: `${rok}-12-05`, popis: 'Žádost', text: 'Žádáme o stanovisko k plánované opravě úseku A.', soubory: [] },
        ],
      },
    ],
  };

  const dataDir = novaData('z45', d);
  fs.mkdirSync(path.join(dataDir, 'prilohy', 'dok1'), { recursive: true });
  fs.writeFileSync(path.join(dataDir, 'prilohy', 'dok1', 'nabidka.txt'), 'Celkova cena opravy je 185 000 Kc vcetne DPH.', 'utf8');
  fs.writeFileSync(path.join(dataDir, 'prilohy', 'dok1', 'zprava.eml'), 'From: test@example.cz\r\nSubject: Tajny predmet\r\nContent-Type: text/plain; charset=utf-8\r\n\r\nV priloze zasilame termin realizace do 30. 6.\r\n', 'utf8');
  fs.writeFileSync(path.join(dataDir, 'prilohy', 'dok1', 'zprava.txt'), 'DUPLICITA-TEXT', 'utf8');

  try {
    await spustServer(dataDir, { AGENDA_AI_ZAKLAD: ADRESA_CIZI, AGENDA_AI_PAUZA: '20' });
    const p = await stranka();

    // Ulozeni klice pro mock AI
    await zalozka(p, 'obec');
    await p.fill('#ai-klic', 'KLIC-45');
    await p.click('button[data-act=ai-ulozit]');
    await p.waitForFunction(() => document.querySelector('#app').innerText.includes('klíč je zadaný'), null, { timeout: 4000 });

    await zalozka(p, 'zasedani');
    await p.click('tr[data-act=otevrit]');
    await bodZasedani(p, 1);
    await p.waitForSelector('select.bod-spis-select[data-i="1"]', { timeout: 4000 });

    // Zpetna kompatibilita doplneni spisy: [] na starsim bodu
    const compat = await p.evaluate(() => ({
      b0: Array.isArray(db.zasedani[0].body[0].spisy) && db.zasedani[0].body[0].spisy.length === 0,
      b1: Array.isArray(db.zasedani[0].body[1].spisy),
    }));
    ok(compat.b0 && compat.b1, 'doplnitData doplní prázdné pole spisy i na starším bodu');

    // Pripojeni prvniho spisu
    await p.selectOption('select.bod-spis-select[data-i="1"]', 'sp1');
    await p.waitForSelector('.bod-spisy-seznam a[data-id="sp1"]', { timeout: 4000 });
    await ulozeno(p);
    rovno((await data()).zasedani[0].body[1].spisy, ['sp1'], 'vybrané č. j. se uloží do bod.spisy');
    ok((await p.locator('.bod-prilohy-blok').innerText()).includes('· 1'), 'počet podkladů zahrnuje připojený spis');

    // Opakovany vyber stejneho spisu nesmi vytvorit duplicitu
    await p.selectOption('select.bod-spis-select[data-i="1"]', 'sp1');
    await p.waitForTimeout(150);
    rovno((await data()).zasedani[0].body[1].spisy, ['sp1'], 'opětovný výběr téhož č. j. nevytvoří duplicitu');

    // Pripojeni druheho spisu + kontrola AI a scenare (jen obsah, bez metadat!)
    await p.selectOption('select.bod-spis-select[data-i="1"]', 'sp2');
    await p.waitForSelector('.bod-spisy-seznam a[data-id="sp2"]', { timeout: 4000 });
    await ulozeno(p);
    const aiCheck = await p.evaluate(() => {
      const z = db.zasedani[0];
      const pa = podkladyProAi(z);
      const sc = podkladyScenare(z);
      const pr = aiPrilohyZasedani(z);
      const s = JSON.stringify(pa.body[1]);
      return {
        obsahPa: pa.body[1].obsahSpisu,
        obsahSc: sc.body[1].obsahSpisu,
        maMetadata: /souvisejiciSpisy|MAL-10|Silnice s\.r\.o\.|Cenová nabídka na opravu cesty|spisZnak|vyrizeno|odesilatelNeboAdresat/.test(s),
        paB0Bez: !('obsahSpisu' in pa.body[0]),
        prilohy: pr.map((x) => `${x.slozkaId || x.bodId}:${x.nazev}`),
      };
    });
    rovno(aiCheck.obsahPa, ['Žádáme o stanovisko k plánované opravě úseku A.'], 'podkladyProAi předávají jen textový obsah písemnosti');
    rovno(aiCheck.obsahSc, ['Žádáme o stanovisko k plánované opravě úseku A.'], 'podkladyScenare předávají jen textový obsah písemnosti');
    ok(!aiCheck.maMetadata, 'v zadání pro AI nejsou metadata spisu (č. j., věc, datum, odesílatel, spis. znak, seznam dokumentů)');
    ok(aiCheck.paB0Bez, 'bod bez připojených spisů nemá prázdnou vlastnost obsahSpisu');
    rovno(aiCheck.prilohy, ['dok1:nabidka.txt', 'dok1:zprava.eml'], 'aiPrilohyZasedani vezme soubory z připojeného spisu a přeskočí duplicitní zprava.txt');

    // Odeslani pres /api/ai/zapis na mock Gemini a overeni skutečně odeslaného obsahu
    await krokZasedani(p, 4);
    await p.click('button[data-act=ai-zapis]');
    await p.waitForSelector('.ai-panel', { timeout: 10000 });
    const vseText = (prijatoAi[0] || []).map((x) => x.text || '').join('\n');
    ok(vseText.includes('Celkova cena opravy je 185 000 Kc vcetne DPH.'), 'do Gemini odešel obsah souboru nabidka.txt ze spisu');
    ok(vseText.includes('termin realizace do 30. 6.'), 'do Gemini odešel text zprávy ze zprava.eml ze spisu');
    ok(vseText.includes('Žádáme o stanovisko k plánované opravě úseku A.'), 'do Gemini odešel text písemnosti ze spisu');
    ok(!vseText.includes('DUPLICITA-TEXT'), 'duplicitní zprava.txt se neposlala dvakrát');
    ok(!/MAL-10|Silnice s\.r\.o\.|Cenová nabídka na opravu cesty|spisZnak/.test(vseText), 'v celém požadavku pro Gemini nejsou metadata spisu');

    // Proklik na spis + zpetny odkaz do zasedani + navrat
    await p.click('.bod-spisy-seznam a[data-id="sp1"]');
    await p.waitForFunction(() => /Zasedání zastupitelstva/i.test(document.querySelector('#app').innerText), null, { timeout: 4000 });
    const textSpisu = await p.textContent('#app');
    ok(textSpisu.includes(`Zasedání č. 3/${rok}`) && textSpisu.includes('bod 2: Oprava místní komunikace'), 'spis zobrazuje zpětný odkaz na zasedání a bod');

    // Zpetny odkaz ze spisu do zasedani
    await p.click('a[data-act="otevrit"][data-id="zas1"]');
    await p.waitForSelector('.bod-spisy-seznam a[data-id="sp1"]', { timeout: 4000 });
    ok(true, 'zpětný odkaz ze spisu otevře detail zasedání');

    // Proklik zpet pres posta-zpet
    await p.click('.bod-spisy-seznam a[data-id="sp2"]');
    await p.waitForFunction(() => document.querySelector('#app').innerText.includes('MAL-11/'), null, { timeout: 4000 });
    await p.click('button[data-act="posta-zpet"]');
    await p.waitForSelector('.bod-spisy-seznam a[data-id="sp2"]', { timeout: 4000 });
    ok(true, 'tlačítko Zpět ze spisu vrátí do zasedání');

    // Neexistujici ID v bod.spisy nesmi navysovat pocet zobrazenych podkladu
    await p.evaluate(() => { db.zasedani[0].body[1].spisy.push('neexistuje'); render(); });
    await p.waitForTimeout(100);
    ok((await p.locator('.bod-prilohy-blok').innerText()).includes('· 2'), 'počet podkladů započítává jen existující spisy');
    await p.evaluate(() => { db.zasedani[0].body[1].spisy = db.zasedani[0].body[1].spisy.filter((x) => x !== 'neexistuje'); render(); });

    // Odebrani vazby pres tlacitko krizek
    await p.click('button[data-act="bod-spis-odebrat"][data-i="1"][data-sp="sp1"]');
    await ulozeno(p);
    rovno((await data()).zasedani[0].body[1].spisy, ['sp2'], 'odebrání čipu odstraní vazbu na spis z uložených dat');
    ok((await p.locator('.bod-spisy-seznam a[data-id="sp1"]').count()) === 0, 'odebraný spis zmizí z rozhraní');
  } finally {
    sluzba.close();
  }
});
