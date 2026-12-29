// Vlna 1 Posty: odpoved a preposlani ze ctecky vcetne priloh, hledani a filtry (neprectene, hvezdicka, prilohy),
// adresar kontaktu s naseptavacem, podpis e-mailu, sablony, trvale koncepty, pohled Odeslane a hlidani zapomenute prilohy.
const { spustServer, novaData, vychozi, data, ok, rovno, stranka, zalozka, ulozeno, vypln, hlavni } = require('./spolecne');

hlavni(async () => {
  console.log('Z36 Posta – Vlna 1 (odpoved, preposlani, filtry, adresar, podpis, koncepty, odeslane)');
  const obec = vychozi();
  obec.email = {
    zpravy: [
      { mid: '<m1@test>', uid: 1, datum: '2026-12-15T10:00:00.000Z', od: 'Jan Novák <novak@firma.cz>', predmet: 'Faktura za elektřinu', stav: 'nova', priloh: 1, dokument: 'dok1' },
      { mid: '<m2@test>', uid: 2, datum: '2026-12-14T09:00:00.000Z', od: 'Zpravodaj <info@news.cz>', predmet: 'Týdenní přehled zpráv', stav: 'nova', priloh: 0 },
    ],
    smazane: [],
  };
  obec.datovka = {
    zpravy: [
      { id: '998877', schranka: 'abc1234', datum: '2026-12-16T08:00:00.000Z', od: 'Krajský úřad', predmet: 'Veřejná vyhláška – dotace', cj: 'KUSK/123/2026', stav: 'nova' },
    ],
    smazane: [],
    odeslane: [],
  };
  obec.posta = {
    zkratka: '', zaznamy: [], pisemnosti: [],
    odeslaneBezCj: [{ id: 'od1', datum: '2026-12-10', cas: '2026-12-10T11:00:00.000Z', kanal: 'email', komu: 'ucetni@obec.cz', predmet: 'Podklady listopad', soubory: ['prehled.pdf'] }],
  };
  const dir = novaData('z36', obec, {
    'email.json': { host: 'imap.test', user: 'urad@obec.cz', smtpHost: 'smtp.test' },
    'datovka.json': { user: 'dsuser' },
    'prilohy/dok1/faktura.pdf': '%PDF-1.4\n%%EOF\n',
  });
  await spustServer(dir);
  const p = await stranka();

  await zalozka(p, 'posta');
  await p.waitForSelector('#zp-hledat');

  // 1) Hledani a filtry (hvezdicka, neprectene, s prilohou)
  rovno(await p.$$eval('.zp', (els) => els.length), 3, 'v seznamu jsou vsechny 3 zpravy');
  await p.fill('#zp-hledat', 'elektřinu');
  rovno(await p.$$eval('.zp', (els) => els.length), 1, 'hledani v poste vyfiltruje jen odpovidajici zpravu');
  await p.fill('#zp-hledat', '');
  rovno(await p.$$eval('.zp', (els) => els.length), 3, 'po vymazani hledani jsou zpet vsechny 3 zpravy');

  // hvezdicka primo v radku
  await p.click('button.zp-hvezda[data-hvezda="em:<m1@test>"]');
  await ulozeno(p);
  await p.check('input[data-act-change=zp-jen-hvezda]');
  rovno(await p.$$eval('.zp', (els) => els.length), 1, 'filtr hvezdicky ukaze jen oznacenou zpravu');
  await p.uncheck('input[data-act-change=zp-jen-hvezda]');

  // otevreni zpravy ji oznaci jako prectenou; filtr neprectene ji skryje
  await p.click('.zp[data-klic="<m1@test>"]');
  await ulozeno(p);
  await p.check('input[data-act-change=zp-jen-neprectene]');
  rovno(await p.$$eval('.zp', (els) => els.length), 2, 'otevrena zprava se oznaci jako prectena a zmizi z filtru neprectenych');
  await p.uncheck('input[data-act-change=zp-jen-neprectene]');

  // filtr s prilohou
  await p.check('input[data-act-change=zp-jen-prilohy]');
  rovno(await p.$$eval('.zp', (els) => els.length), 2, 'filtr s prilohou ukaze e-mail s prilohou a datovku');
  await p.uncheck('input[data-act-change=zp-jen-prilohy]');

  // 2) Adresar kontaktu, podpis a sablony
  await p.click('button[data-act=posta-pohled][data-p=adresar]');
  await p.waitForSelector('#adr-kontakty');
  await p.click('button[data-act=adr-pridat]');
  await vypln(p, 'input[data-path="posta.kontakty.0.jmeno"]', 'Účetní kancelář');
  await vypln(p, 'input[data-path="posta.kontakty.0.email"]', 'ucetni@kancelar.cz');
  await vypln(p, 'input[data-path="posta.kontakty.0.schranka"]', 'xyz9876');
  await vypln(p, 'textarea[data-path="posta.podpisy.email"]', 'S pozdravem\nObec Ukázková');
  await ulozeno(p);

  // 3) Odpoved a preposlani primo ze ctecky (vcetne kopie prilohy!)
  await p.click('button[data-act=posta-pohled][data-p=zpravy]');
  await p.click('.zp[data-klic="<m1@test>"]');
  await p.waitForSelector('button[data-act=zp-odpovedet]');
  await p.click('button[data-act=zp-odpovedet]');
  await p.waitForSelector('#od-komu');
  rovno(await p.inputValue('#od-komu'), 'novak@firma.cz', 'Odpovedet ze ctecky predvyplni e-mail odesilatele');
  rovno(await p.inputValue('#od-predmet'), 'Re: Faktura za elektřinu', 'Odpovedet ze ctecky predvyplni Re: predmet');
  ok((await p.innerText('#od-editor')).includes('Obec Ukázková'), 'do odpovedi se automaticky vlozi podpis uctu');
  ok(await p.evaluate(() => document.querySelector('#posta-kontakty-email').innerHTML.includes('ucetni@kancelar.cz')), 'naseptavac kontaktu obsahuje ulozeny kontakt z adresare');

  // preposlani zpravy s prilohou
  await p.click('button[data-act=posta-pohled][data-p=zpravy]');
  await p.click('.zp[data-klic="<m1@test>"]');
  await p.waitForSelector('button[data-act=zp-preposlat]');
  await p.click('button[data-act=zp-preposlat]');
  await p.waitForSelector('#od-predmet');
  rovno(await p.inputValue('#od-predmet'), 'Fwd: Faktura za elektřinu', 'Preposlat ze ctecky predvyplni Fwd: predmet');
  ok((await p.innerText('#app')).includes('faktura.pdf'), 'Preposlat ze ctecky zkopiruje prilohu faktura.pdf do konceptu');

  // 4) Koncepty a kontrola zapomenute prilohy
  await p.fill('#od-komu', 'ucetni@kancelar.cz');
  await p.click('button[data-act=od-koncept-ulozit]');
  await ulozeno(p);
  ok(/uložené koncepty \(1\)/i.test(await p.innerText('#app')), 'koncept se trvale ulozi do dat');
  await p.click('button[data-act=od-koncept-otevrit][data-i="0"]');
  rovno(await p.inputValue('#od-komu'), 'ucetni@kancelar.cz', 'ulozeny koncept jde znovu otevrit');

  // kontrola zapomenute prilohy (odebereme prilohu, nechame text s "v priloze")
  await p.click('button[data-act=od-soubor-smazat][data-i="0"]');
  await p.selectOption('select[data-act-change=od-sablona]', 'sab-ucetni');
  ok((await p.innerText('#od-editor')).includes('v příloze zasíláme fakturu'), 'vyber sablony vlozi text sablony');
  // aktivujeme demo pro moznost kliknout na Odeslat
  await p.evaluate(() => { emailNast.email.demo = true; render(); });
  p.prijmout = false;
  p.dialogy.length = 0;
  await p.click('button[data-act=od-odeslat]');
  ok(p.dialogy.some((d) => d.text.includes('zmiňujete přílohu, ale žádný soubor není připojen')), 'hlidani zapomenute prilohy upozorni pred odeslanim', p.dialogy);
  p.prijmout = true;

  // 5) Pohled Odeslane
  await p.click('button[data-act=posta-pohled][data-p=odeslane]');
  await p.waitForSelector('#odeslane-tab');
  ok((await p.innerText('#odeslane-tab')).includes('Podklady listopad'), 'pohled Odeslane zobrazuje odeslane zpravy');

  // 6) Odpoved na datovku predvyplni ID schranky a jejich c. j.
  await p.click('button[data-act=posta-pohled][data-p=zpravy]');
  await p.click('.zp[data-klic="998877"]');
  await p.waitForSelector('button[data-act=zp-odpovedet]');
  await p.click('button[data-act=zp-odpovedet]');
  await p.waitForSelector('#od-schranka');
  rovno([await p.inputValue('#od-schranka'), await p.inputValue('#od-kcj')], ['abc1234', 'KUSK/123/2026'], 'Odpovedet na datovku predvyplni ID schranky a jejich c. j.');
});
