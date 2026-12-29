// Souhrnny test balicku vylepseni: prilohy bodu zasedani + AI progress stream,
// sjednocene Poplatky (Psi / Odpady), barvy a prectenost Posty, nove poradi a propisovani priloh v Tisku sanonu,
// stabilni zahlavi, opravene Odmeny (SP od rozhodneho prijmu + statistika) a sekce Nastaveni.
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { PORT_CIZI, ADRESA_CIZI, spustServer, novaData, vychozi, data, ok, rovno, stranka, zalozka, krokZasedani, bodZasedani, ulozeno, hlavni } = require('./spolecne');

hlavni(async () => {
  console.log('Z41 Balíček vylepšení (Zasedání/AI, Poplatky, Pošta, Tisk šanonu, Záhlaví, Odměny, Nastavení)');
  const prijatoAi = [];
  const sluzba = http.createServer((req, res) => {
    const casti = [];
    req.on('data', (c) => casti.push(c));
    req.on('end', () => {
      const model = decodeURIComponent((/models\/([^:]+):(?:streamG|g)enerateContent/.exec(req.url) || [])[1] || '');
      const telo = JSON.parse(Buffer.concat(casti).toString('utf8'));
      prijatoAi.push({ model, parts: telo?.contents?.[0]?.parts || [] });
      if (model === 'gemini-3.8-flash') {
        res.writeHead(429, { 'Content-Type': 'application/json' });
        return res.end('{"error":{"message":"quota"}}');
      }
      setTimeout(() => {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          candidates: [{ content: { parts: [{ text: JSON.stringify({
            body: [
              { id: 'b1', rozprava: 'Zasedání zahájil starosta.', podbody: [] },
              { id: 'b2', rozprava: 'Projednána nabídka na opravu chodníku ze skenu.', podbody: [] },
            ],
            kontrola: [], usneseni: [], dotazy: [],
          }) }] }, finishReason: 'STOP' }],
        }));
      }, 120);
    });
  });
  await new Promise((r) => sluzba.listen(PORT_CIZI, '127.0.0.1', r));

  const d = vychozi();
  const rok = new Date().getFullYear();
  d.zasedani = [{
    id: 'zas1', cislo: 1, datum: `${rok}-12-01`, cas: '18:00', misto: 'OÚ', probehlo: true, zapisHotov: false, zverejneno: false,
    pritomni: d.zastupitele.map((c) => c.id), omluveni: [], zapisovatel: 'Irena Polednová', overovatel1: 'cap', overovatel2: 'kolb', hoste: '', konec: '19:00', vyhotoveno: '', soubory: [],
    body: [
      { id: 'b1', nazev: 'Zahájení', rozprava: 'zahájení', usneseni: [], prilohy: [] },
      { id: 'b2', nazev: 'Oprava chodníku', rozprava: '', usneseni: [], prilohy: [] },
    ],
  }];
  d.poplatky ??= { odpady: { sazba: 600, splatky: ['03-31', '06-30'] }, psi: { sazba1: 70, sazba2: 100, splatnost: '03-31' }, ucet: '', poplatnici: [], platby: [] };
  d.poplatky.poplatnici = [
    { id: 'p1', jmeno: 'Jan Novák', adresa: 'Ukázková 10', typ: 'osoba', osob: 1, mesice: {}, osvobozen: false, duvod: '', psi: 1, psiOsvobozen: true, psiDuvod: 'ZTP/P', poznamka: '' },
  ];
  d.email ??= { zpravy: [] };
  d.email2 ??= { zpravy: [] };
  d.datovka ??= { zpravy: [] };
  d.posta ??= { zkratka: '', zaznamy: [] };
  d.email.zpravy = [
    { mid: 'em-1', uid: 1, datum: `${rok}-12-10T10:00:00.000Z`, od: 'obcan@example.cz', predmet: 'Dotaz E1', stav: 'nova', priloh: 0 },
  ];
  d.email2.zpravy = [
    { mid: 'e2-1', uid: 1, datum: `${rok}-12-10T11:00:00.000Z`, od: 'urad@example.cz', predmet: 'Dotaz E2', stav: 'nova', priloh: 0 },
  ];
  d.datovka.zpravy = [
    { id: 'ds-1', datum: `${rok}-12-10T12:00:00.000Z`, od: 'Krajský úřad', predmet: 'Výzva DS', stav: 'nova', priloh: 0, dokument: 'dsdok1' },
  ];
  d.posta.zaznamy = [{
    id: 'sp1', poradi: 1, rok, datum: `${rok}-12-05`, smer: 'doruceny', odesilatel: 'Firma ABC', vec: 'Nabídka opravy',
    spisZnak: '123', skart: 'S5', vyrizuje: 'Starosta',
    dokumenty: [{ id: 'dok1', c: 1, smer: 'prijaty', datum: `${rok}-12-05`, popis: 'Nabídka', soubory: ['priloha1.txt', 'logo.png'] }],
  }];
  // pridani zkusobnich souboru priloh na disk az po spustServer
  const dataDir = novaData('z41', d);
  fs.mkdirSync(path.join(dataDir, 'prilohy', 'dok1'), { recursive: true });
  fs.mkdirSync(path.join(dataDir, 'prilohy', 'dsdok1'), { recursive: true });
  fs.writeFileSync(path.join(dataDir, 'prilohy', 'dsdok1', 'zprava.txt'), 'Obsah datove zpravy DS', 'utf8');
  fs.writeFileSync(path.join(dataDir, 'prilohy', 'dok1', 'priloha1.txt'), 'Obsah prilohy 1', 'utf8');
  fs.writeFileSync(path.join(dataDir, 'prilohy', 'dok1', 'logo.png'), Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'));

  await spustServer(dataDir, { AGENDA_AI_ZAKLAD: ADRESA_CIZI, AGENDA_AI_PAUZA: '40' });
  const p = await stranka();

  // 1) Nastaveni: prepinac sekci + ulozeni AI klice
  await zalozka(p, 'obec');
  ok((await p.locator('button[data-act=nast-sekce]').count()) === 6, 'Nastaveni ma prepinac 6 sekci');
  await p.fill('#ai-klic', 'KLIC-41');
  await p.click('button[data-act=ai-ulozit]');
  await p.waitForFunction(() => document.querySelector('#app').innerText.includes('klíč je zadaný'), null, { timeout: 4000 });
  await p.click('button[data-act=nast-sekce][data-s=ai]');
  ok(await p.isVisible('#ai-klic') && !(await p.isVisible('#pin-novy')), 'filtr sekce AI asistent skryje ostatni sekce');
  await p.click('button[data-act=nast-sekce][data-s=vse]');

  // 2) Zasedani: prilohy k bodu + AI stream progress bar + odeslani prilohy do Gemini
  await zalozka(p, 'zasedani');
  await p.click('tr[data-act=otevrit]');
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ukazkova-z41-'));
  const sken = path.join(tmpDir, 'nabidka_chodnik.png');
  fs.writeFileSync(sken, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'));
  await bodZasedani(p, 1);
  await p.setInputFiles('input.bod-prilohy[data-i="1"]', sken);
  await p.waitForFunction(() => document.querySelector('#app').innerText.includes('nabidka_chodnik.png'), null, { timeout: 5000 });
  await ulozeno(p);
  fs.rmSync(tmpDir, { recursive: true, force: true });

  await krokZasedani(p, 4);
  await p.click('button[data-act=ai-zapis]');
  await p.waitForSelector('.ai-progress', { timeout: 4000 });
  ok(true, 'pri praci AI se zobrazuje progress bar');
  await p.waitForSelector('.ai-panel', { timeout: 10000 });
  ok(prijatoAi.some((x) => x.parts.some((q) => q.inlineData?.mimeType === 'image/png')), 'prilozeny PNG sken bodu odesel do Gemini');
  ok(prijatoAi.some((x) => x.model === 'gemini-3.6-flash'), 'pri 429 doslo k prechodu na zalozni model');

  // 3) Poplatky: sjednocena hlavicka a osvebozeni psu
  await zalozka(p, 'poplatky');
  const hdOdp = await p.$eval('.pop-hlavicka .hd-levy .prepinac', (el) => el.getBoundingClientRect().x);
  const rokOdp = await p.$eval('.pop-hlavicka .hd-levy .prepinac:last-of-type', (el) => el.getBoundingClientRect().y);
  await p.click('button[data-act=pop-modul][data-m=psi]');
  const hdPsi = await p.$eval('.pop-hlavicka .hd-levy .prepinac', (el) => el.getBoundingClientRect().x);
  const rokPsi = await p.$eval('.pop-hlavicka .hd-levy .prepinac:last-of-type', (el) => el.getBoundingClientRect().y);
  ok(Math.abs(hdOdp - hdPsi) < 1 && Math.abs(rokOdp - rokPsi) < 1, 'hlavicka a rok v Poplatcich se pri prepnuti Odpady/Psi vubec nehybou');
  ok((await p.locator('.pop-hlavicka button[data-act=pop-panel][data-p=dokumenty]').count()) === 1, 'Psi maji tlacitko Dokumenty');
  ok((await p.locator('.pop-hlavicka button[data-act=imp-otevrit]').count()) === 1, 'Psi maji tlacitko Vlozit seznam (ROB)');
  ok((await p.innerText('#app')).includes('osvobozen · chybí doklad'), 'Psi zobrazuji stav osvobozeni bez dokladu');

  // 4) Posta: barvy kanalu + mizeni upozorneni na novou zpravu po precteni
  await zalozka(p, 'posta');
  const barvaDs = await p.$eval('.zp-kanal.ds', (el) => getComputedStyle(el).color);
  const barvaE1 = await p.$eval('.zp-kanal.em', (el) => getComputedStyle(el).color);
  const barvaE2 = await p.$eval('.zp-kanal.e2', (el) => getComputedStyle(el).color);
  ok(barvaDs !== barvaE1 && barvaE1 !== barvaE2 && barvaDs !== barvaE2, 'DS, E1 a E2 maji odlisne barvy');
  const predOdznak = await p.innerText('#nav button[data-tab=posta] .nav-odznak');
  rovno(predOdznak.trim(), '3', 'odznak Posty ukazuje 3 neprectene nove zpravy');
  await p.click('.zp.ds');
  await p.waitForFunction(() => db.datovka.zpravy.some((m) => m.precteno), null, { timeout: 8000 });   // prectena je az po nacteni obsahu
  await ulozeno(p);
  const poOdznak = await p.innerText('#nav button[data-tab=posta] .nav-odznak');
  rovno(poOdznak.trim(), '2', 'po otevreni DS zpravy klesne odznak na 2');
  ok((await p.innerText('.zp.ds')).includes('přečteno') && !(await p.innerText('.zp.ds')).includes('nová'), 'prectena zprava nema stitek nova, ale precteno');

  // 5) Spisy: stabilni pozice prepinace + Tisk sanonu poradi a propisovani priloh
  await zalozka(p, 'spisy');
  const spEvX = await p.$eval('.hd-levy .prepinac', (el) => el.getBoundingClientRect().x);
  await p.click('button[data-act=posta-pohled][data-p=pisemnosti]');
  const spPiX = await p.$eval('.hd-levy .prepinac', (el) => el.getBoundingClientRect().x);
  await p.click('button[data-act=posta-pohled][data-p=tisk]');
  const spTiX = await p.$eval('.hd-levy .prepinac', (el) => el.getBoundingClientRect().x);
  ok(Math.abs(spEvX - spPiX) < 1 && Math.abs(spPiX - spTiX) < 1, 'prepinac Spisu neposkakuje mezi Evidence/Pisemnosti/Tisk sanonu');
  await p.click('button[data-act=sanon-tisk]');
  await p.waitForSelector('#sanon-lista', { timeout: 10000 });
  const docText = await p.innerText('#doc-telo');
  const iUvod = docText.search(/úvodní spisový list/i);
  ok(iUvod >= 0 && docText.includes('Veřejnoprávní původce') && !docText.includes(`Spisový list dokumentu 1/${rok}-1`), 'v sanonu je jeden jednotny uvodni spisovy list podle vyhlasky 259/2012 Sb.');
  // odskrtnout prilohu primo v nahledu sanonu a overit trvale ulozeni do d.sanonVyloucene
  await p.uncheck('input[data-sanon-nahled-priloha="dok1"][data-nazev="priloha1.txt"]');
  await ulozeno(p);
  const dbSpisy = await data();
  ok((dbSpisy.posta.zaznamy[0].dokumenty[0].sanonVyloucene || []).includes('priloha1.txt'), 'odskrtnuti prilohy v nahledu se trvale propise do d.sanonVyloucene');
  ok((await p.locator('button[data-act=sanon-rezim][data-r=pdf]').count()) === 1, 'nahled sanonu ma prepinac Kompletni PDF nahled');

  // 6) Odmeny: SP se odvadi od rozhodneho prijmu 4 500 Kc i bez rucniho zaskrtnuti sp
  await zalozka(p, 'odmeny');
  const testSp = await p.evaluate(() => {
    const nad = vypocetOdmeny(5000, { prohlaseni: false, sp: false, zp: true }, sazbyRoku(2026));
    const pod = vypocetOdmeny(4000, { prohlaseni: false, sp: false, zp: true }, sazbyRoku(2026));
    const stary = sazbyRoku(2024).limit;
    return { nadSp: nad.spZam, podSp: pod.spZam, stary };
  });
  ok(testSp.nadSp > 0 && testSp.podSp === 0 && testSp.stary === 4000, 'Odmeny: SP se odvadi od 4 500 Kc (2025+) a limit pro 2024 je 4 000 Kc');

  await new Promise((r) => sluzba.close(r));
  rovno(p.chyby.filter((c) => !/Failed to load resource/.test(c)), [], 'zadne neocekavane chyby v konzoli');
});
