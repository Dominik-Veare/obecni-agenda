// Kontrola exportu kompletniho PDF sanonu: zadny duplicitni tisk vlastniho dopisu (dopisPdf, podepsany PDF, stareDopisy),
// podpora ID dokumentu s pomlckou a presny pocet stran bez prazdnych stranek navic (overeno pres pdf-lib).
const fs = require('fs');
const path = require('path');
const { PDFDocument } = require('pdf-lib');
const { spustServer, novaData, vychozi, ok, rovno, stranka, zalozka, hlavni } = require('./spolecne');

async function vyrobPdf(pocetStran = 1) {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pocetStran; i++) doc.addPage([595, 842]);
  return Buffer.from(await doc.save());
}

hlavni(async () => {
  console.log('Z44 Export kompletního PDF šanonu (kontrola duplicit a počtu stran)');
  const rok = 2026;
  const d = vychozi();
  d.posta = {
    zkratka: 'OM',
    zaznamy: [
      {
        id: 'sp1', poradi: 1, rok, datum: '2026-12-01', smer: 'doruceny', odesilatel: 'Občan', vec: 'Žádost o opravu', zpusob: 'e-mail',
        spisZnak: '1.1', skart: 'S/5', vyrizuje: 'Starosta',
        dokumenty: [{ id: 'dok1', c: 1, smer: 'prijaty', datum: '2026-12-01', zpusob: 'e-mail', kanal: 'email', popis: 'Žádost', soubory: ['priloha-zadost.pdf', 'logo.png', 'zprava.eml'] }],
      },
      {
        id: 'sp2', poradi: 2, rok, datum: '2026-12-02', smer: 'doruceny', odesilatel: 'Firma ABC', vec: 'Smlouva a odpověď', zpusob: 'e-mail',
        spisZnak: '2.1', skart: 'S/5', vyrizuje: 'Starosta',
        dokumenty: [
          { id: 'dok2-a', c: 1, smer: 'prijaty', datum: '2026-12-02', zpusob: 'e-mail', kanal: 'email', popis: 'Podání', soubory: [] },
          {
            id: 'dok2-b', c: 2, smer: 'odeslany', datum: '2026-12-03', zpusob: 'e-mail', druhDok: 'dopis',
            popis: 'Odpověď se smlouvou', text: 'UNIKATNI_TEXT_DOPISU_2_2026_2',
            dopisPdf: 'Dopis-2-2026-2.pdf',
            podpis: { soubor: 'Dopis-2-2026-2-podepsany.pdf' },
            stareDopisy: ['Dopis-2-2026-2-stary.pdf'],
            soubory: ['Dopis-2-2026-2.pdf', 'Dopis-2-2026-2-podepsany.pdf', 'Dopis-2-2026-2-stary.pdf', 'skutecna-priloha.pdf', 'foto-stavba.png'],
          },
        ],
      },
    ],
  };

  const dataDir = novaData('z44', d);
  const pdf1 = await vyrobPdf(1);
  const png1 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  fs.mkdirSync(path.join(dataDir, 'prilohy', 'dok1'), { recursive: true });
  fs.writeFileSync(path.join(dataDir, 'prilohy', 'dok1', 'priloha-zadost.pdf'), pdf1);
  fs.writeFileSync(path.join(dataDir, 'prilohy', 'dok1', 'logo.png'), png1);
  fs.writeFileSync(path.join(dataDir, 'prilohy', 'dok1', 'zprava.eml'), 'Subject: Test\r\n\r\nText mailu');
  fs.mkdirSync(path.join(dataDir, 'prilohy', 'dok2-b'), { recursive: true });
  for (const n of ['Dopis-2-2026-2.pdf', 'Dopis-2-2026-2-podepsany.pdf', 'Dopis-2-2026-2-stary.pdf', 'skutecna-priloha.pdf']) {
    fs.writeFileSync(path.join(dataDir, 'prilohy', 'dok2-b', n), pdf1);
  }
  fs.writeFileSync(path.join(dataDir, 'prilohy', 'dok2-b', 'foto-stavba.png'), png1);

  await spustServer(dataDir);
  const p = await stranka();
  await zalozka(p, 'spisy');
  await p.click('button[data-act=posta-pohled][data-p=tisk]');
  await p.waitForSelector('input[data-sanon-vyber="dok2-b"]');

  // 1) Vsechny 3 kopie dopisu musi byt vychoze NEZASKRTNUTE, skutecna priloha a foto ANO
  ok(!(await p.isChecked('input[data-sanon-priloha="dok2-b"][data-nazev="Dopis-2-2026-2.pdf"]')), 'dopisPdf je vychoze vyskrtnuty (netiskne se podruhe)');
  ok(!(await p.isChecked('input[data-sanon-priloha="dok2-b"][data-nazev="Dopis-2-2026-2-podepsany.pdf"]')), 'podepsana verze dopisu je vychoze vyskrtnuta');
  ok(!(await p.isChecked('input[data-sanon-priloha="dok2-b"][data-nazev="Dopis-2-2026-2-stary.pdf"]')), 'starsi zneni dopisu je vychoze vyskrtnute');
  ok(await p.isChecked('input[data-sanon-priloha="dok2-b"][data-nazev="skutecna-priloha.pdf"]'), 'skutecna priloha zustava zaskrtnuta');
  ok(await p.isChecked('input[data-sanon-priloha="dok2-b"][data-nazev="foto-stavba.png"]'), 'fotka zustava zaskrtnuta');
  ok((await p.innerText('#app')).includes('kopie dopisu, už je v tisku'), 'u vyrazenych kopii dopisu je jasny popisek');

  // 2) Sestaveni sanonu a kontrola casti i realneho PDF vystupu
  await p.click('button[data-act=sanon-tisk]');
  await p.waitForSelector('#sanon-lista');
  const info = await p.evaluate(async () => {
    const casti = view.dokument.sanonPdfCasti;
    const pril = view.dokument.sanonPrilohy.map((x) => x.nazev);
    const vyskytyTextu = casti.filter((c) => c.typ === 'html' && c.html.includes('UNIKATNI_TEXT_DOPISU_2_2026_2')).length;
    const r = await fetch('/api/sanon-pdf', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ casti, zapati: patickaText() }) });
    const ab = await r.arrayBuffer();
    const arr = Array.from(new Uint8Array(ab));
    return { pril, vyskytyTextu, ok: r.ok, pocetCasti: casti.length, bytesLen: arr.length, b64: btoa(arr.reduce((s, b) => s + String.fromCharCode(b), '')) };
  });
  rovno(info.pril, ['priloha-zadost.pdf', 'skutecna-priloha.pdf', 'foto-stavba.png'], 'v PDF jsou jen skutecne prilohy, zadna duplicitni kopie dopisu');
  rovno(info.vyskytyTextu, 1, 'text vlastniho dopisu je v sanonu presne jednou');
  ok(info.ok && info.bytesLen > 2000, 'server sestavil platne PDF sanonu');
  const docPdf = await PDFDocument.load(Buffer.from(info.b64, 'base64'));
  // denik (1) + obsah (1) + dok1 uvod (1) + dok1 priloha (1) + dok2-a uvod (1) + dok2-b uvod (1) + skutecna-priloha (1) + foto-stavba (1) = 8
  rovno(docPdf.getPageCount(), 8, 'kompletni PDF ma presne 8 stran (0 duplicit, 0 prazdnych stran navic)');

  // 3) Kdyz uzivatel rucne zaskrtne podepsane PDF dopisu, HTML duplikat zmizi a PDF se pouzije presne jednou
  await p.click('button[data-act=dok-zpet]');
  await p.check('input[data-sanon-priloha="dok2-b"][data-nazev="Dopis-2-2026-2-podepsany.pdf"]');
  await p.click('button[data-act=sanon-tisk]');
  await p.waitForSelector('#sanon-lista');
  const info2 = await p.evaluate(() => {
    const casti = view.dokument.sanonPdfCasti;
    const pril = view.dokument.sanonPrilohy.map((x) => x.nazev);
    const vyskytyTextu = casti.filter((c) => c.typ === 'html' && c.html.includes('UNIKATNI_TEXT_DOPISU_2_2026_2')).length;
    const maOdkaz = casti.some((c) => c.typ === 'html' && c.html.includes('Samotný dokument (Dopis-2-2026-2-podepsany.pdf) následuje'));
    return { pril, vyskytyTextu, maOdkaz };
  });
  ok(info2.pril.includes('Dopis-2-2026-2-podepsany.pdf'), 'rucne vybrane podepsane PDF je zarazeno do tisku');
  rovno(info2.vyskytyTextu, 0, 'pri rucnim vyberu podepsaneho PDF se duplicitni HTML text dopisu netiskne');
  ok(info2.maOdkaz, 'uvodni list jasne uvadi, ze podepsane PDF nasleduje za nim');

  rovno(p.chyby.filter((c) => !/Failed to load resource/.test(c)), [], 'zadne neocekavane chyby v konzoli');
});
