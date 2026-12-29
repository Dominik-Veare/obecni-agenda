// Test novych uprav:
// 1) Posta: tlacitko Oznacit vse prectene (zmizi odznak i cisla u kanalu)
// 2) Tisk sanonu: chytre vychozi pravidlo (osobne/posta -> netisknout; e-mail/datovka -> tisknout),
//    1 jednotny uvodni spisovy list (§ 10 vyhl. 259/2012 Sb.), bez duplicitniho listu na konci,
//    hromadne oznaceni vybranych jako vytistene / nevytistene, vylepseny podaci denik
// 3) Mini-pruvodce Skeny -> PDF (server /api/obrazky-do-pdf + UI prehazoni listu, rotace, nazev)
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spustServer, novaData, vychozi, data, ok, rovno, stranka, zalozka, ulozeno, hlavni } = require('./spolecne');

hlavni(async () => {
  console.log('Z43 Označit vše přečtené, jednotný spisový list, pravidla tisku a Skeny → PDF');
  const rok = new Date().getFullYear();
  const d = vychozi();
  d.email = { zpravy: [
    { mid: 'a1', uid: 1, datum: `${rok}-12-10T10:00:00.000Z`, od: 'a@example.cz', predmet: 'Zpráva 1', stav: 'nova', priloh: 0 },
    { mid: 'a2', uid: 2, datum: `${rok}-12-10T11:00:00.000Z`, od: 'b@example.cz', predmet: 'Zpráva 2', stav: 'nova', priloh: 0 },
  ] };
  d.email2 = { zpravy: [] };
  d.datovka = { zpravy: [
    { id: 'd1', datum: `${rok}-12-10T12:00:00.000Z`, od: 'Úřad', predmet: 'DS 1', stav: 'nova', priloh: 0 },
  ] };
  d.posta = {
    zkratka: '',
    zaznamy: [
      {
        id: 'sp1', poradi: 1, rok, datum: `${rok}-12-01`, smer: 'doruceny', odesilatel: 'Občan A', vec: 'Osobně podaná žádost', zpusob: 'osobně',
        spisZnak: '1.1', skart: 'S/5', vyrizuje: 'Starosta',
        dokumenty: [{ id: 'dok-os', c: 1, smer: 'prijaty', datum: `${rok}-12-01`, zpusob: 'osobně', popis: 'Listinná žádost', soubory: [] }],
      },
      {
        id: 'sp2', poradi: 2, rok, datum: `${rok}-12-02`, smer: 'doruceny', odesilatel: 'Firma B', vec: 'E-mailová nabídka', zpusob: 'e-mail',
        spisZnak: '2.1', skart: 'S/5', vyrizuje: 'Starosta',
        dokumenty: [{ id: 'dok-em', c: 1, smer: 'prijaty', datum: `${rok}-12-02`, zpusob: 'e-mail', kanal: 'email', popis: 'Nabídka mailem', soubory: [] }],
      },
    ],
  };
  await spustServer(novaData('z43', d));
  const p = await stranka();

  // 1) Posta: Oznacit vse prectene
  await zalozka(p, 'posta');
  ok(await p.isVisible('button[data-act=zp-prectene-vse]'), 'tlacitko Oznacit vse prectene je viditelne');
  rovno((await p.innerText('#nav button[data-tab=posta] .nav-odznak')).trim(), '3', 'odznak ukazuje 3 neprectene');
  await p.click('button[data-act=zp-prectene-vse]');
  await ulozeno(p);
  rovno(await p.locator('#nav button[data-tab=posta] .nav-odznak').count(), 0, 'po oznaceni vseho jako prectene zmizi odznak z menu');
  rovno(await p.locator('button[data-act=zp-prectene-vse]').count(), 0, 'tlacitko zmizi, kdyz nejsou neprectene zpravy');

  // 2) Tisk sanonu: pravidlo osobne -> netisknout, e-mail -> tisknout; hromadne oznaceni stavu
  await zalozka(p, 'spisy');
  await p.click('button[data-act=posta-pohled][data-p=tisk]');
  await p.waitForSelector('input[data-sanon-vyber="dok-os"]');
  ok(!(await p.isChecked('input[data-sanon-vyber="dok-os"]')), 'listinny dokument doruceny osobne je vychoze NEVYBRANY k tisku');
  ok(await p.isChecked('input[data-sanon-vyber="dok-em"]'), 'dokument doruceny e-mailem je vychoze VYBRANY k tisku');
  ok((await p.innerText('#app')).includes('založit originál'), 'u listinneho dokumentu je viditelne oznaceni');

  // hromadne oznacit vybrane jako vytistene a zpet nevytistene
  await p.click('button[data-act=sanon-stav-vybrane][data-v="1"]');
  await ulozeno(p);
  let dbData = await data();
  ok(!!dbData.posta.zaznamy[1].dokumenty[0].vytisteno, 'hromadne oznaceni nastavilo vytisteno');
  await p.click('button[data-act=sanon-vyber][data-co=vse]');
  await p.click('button[data-act=sanon-stav-vybrane][data-v="0"]');
  await ulozeno(p);
  dbData = await data();
  ok(!dbData.posta.zaznamy[1].dokumenty[0].vytisteno, 'hromadne zruseni oznaceni vymazalo vytisteno');

  // 3) Skeny -> PDF: nahrani 2 PNG, prehozeni poradi, vlastni nazev a vytvoreni PDF
  await p.click('button[data-act=posta-pohled][data-p=evidence]');
  await p.click('tr[data-act=posta-otevrit][data-id=sp1]');
  await p.waitForSelector('input.dok-sken-input[data-d="dok-os"]', { state: 'attached' });
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ukazkova-z43-'));
  const pngBytes = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  const f1 = path.join(tmpDir, 'list1.png');
  const f2 = path.join(tmpDir, 'list2.png');
  fs.writeFileSync(f1, pngBytes);
  fs.writeFileSync(f2, pngBytes);
  await p.setInputFiles('input.dok-sken-input[data-d="dok-os"]', [f1, f2]);
  await p.waitForSelector('.sken-pruvodce');
  rovno(await p.locator('.sken-karta').count(), 2, 'mini-pruvodce zobrazuje oba nahrane listy');
  await p.click('button[data-act=sken-posun][data-i="1"][data-s="-1"]');
  const prvniPopis = await p.locator('.sken-karta').first().innerText();
  ok(prvniPopis.includes('list2.png'), 'listy jdou v mini-pruvodci prehodit');
  await p.fill('#sken-nazev', 'zadost-sloucena.pdf');
  await p.click('button[data-act=sken-vytvorit]');
  await p.waitForFunction(() => document.querySelector('#app').innerText.includes('zadost-sloucena.pdf'), null, { timeout: 10000 });
  await ulozeno(p);
  fs.rmSync(tmpDir, { recursive: true, force: true });
  dbData = await data();
  const dokOs = dbData.posta.zaznamy[0].dokumenty[0];
  ok(dokOs.soubory.includes('zadost-sloucena.pdf') && dokOs.listu === 2, 'vytvorene PDF ze skenu se ulozilo do dokumentu a predvyplnilo pocet listu = 2');

  // 4) Zobrazit sanon: 1 jednotny uvodni list na dokument (bez duplicitniho druheho listu) + podaci denik table-layout:fixed
  await zalozka(p, 'spisy');
  await p.click('button[data-act=posta-pohled][data-p=tisk]');
  await p.click('button[data-act=sanon-vyber][data-co=vse]');
  await p.click('button[data-act=sanon-tisk]');
  await p.waitForSelector('.a4-list');
  const htmlDoc = await p.innerHTML('#doc-telo');
  const textDoc = await p.innerText('#doc-telo');
  ok(htmlDoc.includes('table-layout:fixed'), 'podaci denik i obsah pouzivaji pevnou mrizku sloupcu (table-layout:fixed)');
  ok(textDoc.includes('§ 10 vyhlášky č. 259/2012 Sb.') && textDoc.includes('Veřejnoprávní původce'), 'uvodni list obsahuje nalezitosti dle § 10 vyhl. 259/2012 Sb.');
  ok(!textDoc.includes('Spisový list dokumentu 1/'), 'zruseny duplicitni zaverecny spisovy list se uz netiskne');

  rovno(p.chyby.filter((c) => !/Failed to load resource/.test(c)), [], 'zadne neocekavane chyby v konzoli');
});
