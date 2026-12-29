// Novinky: chyba ISDS 0005 s dostahovanim .zfo na pozadi, odesilani zprav bez c. j.,
// razeni/skryvani modulu v levem panelu, Nastaveni, PIN a personalizace Prehledu.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { spustServer, zastavServer, novaData, vychozi, ok, rovno, stranka, zalozka, data, pozadavek, hlavni } = require('./spolecne');

const soapOdp = (operace, telo) => `<?xml version="1.0" encoding="utf-8"?><soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Body><${operace}Response xmlns="http://isds.czechpoint.cz/v20">${telo}</${operace}Response></soap:Body></soap:Envelope>`;
const statusXml = (kod, msg) => `<dmStatus><dmStatusCode>${kod}</dmStatusCode><dmStatusMessage>${msg}</dmStatusMessage></dmStatus>`;

hlavni(async () => {
  console.log('Z31 datovka 0005, odeslani bez cj, moduly, PIN a prehled');

  // --- napodobeny ISDS server: nejdriv vraci chybu 0005 na SignedMessageDownload, pak uspeje
  let chyba0005 = true;
  let poslanoDatovek = 0;
  const isds = http.createServer((req, res) => {
    const casti = [];
    req.on('data', (c) => casti.push(c));
    req.on('end', () => {
      const body = Buffer.concat(casti).toString('utf8');
      res.writeHead(200, { 'Content-Type': 'text/xml; charset=utf-8' });
      if (body.includes('GetListOfReceivedMessages')) {
        return res.end(soapOdp('GetListOfReceivedMessages', `<dmRecords><dmRecord><dmID>777001</dmID><dbIDSender>abc1234</dbIDSender><dmSender>Krajský úřad</dmSender><dmSenderAddress>Praha</dmSenderAddress><dmAnnotation>Výzva s výpadkem razítka</dmAnnotation><dmDeliveryTime>2026-12-10T10:00:00Z</dmDeliveryTime></dmRecord></dmRecords>${statusXml('0000', 'Provedeno')}`));
      }
      if (body.includes('SignedMessageDownload')) {
        if (chyba0005) return res.end(soapOdp('SignedMessageDownload', statusXml('0005', 'Nepodařilo se získat časové razítko, opakujte akci později.')));
        return res.end(soapOdp('SignedMessageDownload', `<dmSignature>${Buffer.from('ZFO-OBSAH-777001').toString('base64')}</dmSignature>${statusXml('0000', 'Provedeno')}`));
      }
      if (body.includes('MessageDownload')) {
        return res.end(soapOdp('MessageDownload', `<dmReturnedMessage><dmDm><dmSender>Krajský úřad</dmSender><dmAnnotation>Výzva s výpadkem razítka</dmAnnotation><dmFiles><dmFile dmFileDescr="priloha.pdf"><dmEncodedContent>${Buffer.from('%PDF-1.4 obsah').toString('base64')}</dmEncodedContent></dmFile></dmFiles></dmDm></dmReturnedMessage>${statusXml('0000', 'Provedeno')}`));
      }
      if (body.includes('CreateMessage')) {
        poslanoDatovek++;
        return res.end(soapOdp('CreateMessage', `<dmID>88800${poslanoDatovek}</dmID>${statusXml('0000', 'Provedeno')}`));
      }
      res.end(soapOdp('Unknown', statusXml('0000', 'OK')));
    });
  });
  await new Promise((r) => isds.listen(0, '127.0.0.1', r));
  const isdsUrl = `http://127.0.0.1:${isds.address().port}`;

  try {
    const slozka = novaData('z31', vychozi());
    await spustServer(slozka, { AGENDA_ISDS_ZAKLAD: isdsUrl, AGENDA_ISDS_PAUZA: '10' });
    const p = await stranka();

    // 1) Datovka 0005 -> zalozi spis s prilohou, upozorni, dostahne .zfo po oprave ISDS
    const rNast = await p.evaluate(() => fetch('/api/datovka/nastaveni', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ user: 'test', heslo: 'tajne', demo: false, test: false }) }).then((r) => r.ok));
    ok(rNast, 'datovka pripojena proti napodobenemu ISDS');
    await p.evaluate(() => { dsNast = null; });

    await zalozka(p, 'posta');
    await p.click('button[data-act=posta-pohled][data-p=zpravy]');
    await p.waitForSelector('button[data-act=ds-stahnout]');
    await p.click('button[data-act=ds-stahnout]');
    await p.waitForSelector('.zp');
    await p.click('.zp');
    await p.waitForSelector('button[data-act=ds-evidovat]');
    await p.click('button[data-act=ds-evidovat]');
    await p.waitForFunction(() => (db?.posta?.zaznamy || []).length === 1 && document.querySelector('#stav-ulozeni').textContent === 'Uloženo' && !ulozeniCeka, null, { timeout: 8000 });

    let st = await data();
    const spis0 = st.posta.zaznamy[0];
    const dok0 = spis0.dokumenty[0];
    ok(!!dok0.cekaZfo && dok0.cekaZfo.id === '777001', 'pri chybe 0005 se spis zalozil a dokument ceka na .zfo');
    ok(dok0.soubory.includes('priloha.pdf') && !dok0.soubory.some((s) => s.endsWith('.zfo')), 'stahla se priloha i bez .zfo');

    // v Prehledu je upozorneni na cekajici .zfo
    await zalozka(p, 'prehled');
    ok((await p.textContent('#app')).includes('čeká na dostáhnutí podepsané datové zprávy (.zfo)'), 'Prehled upozornuje na cekajici .zfo');

    // otevreme spis a zkusime dostahnout .zfo po obnove ISDS
    chyba0005 = false;
    await p.click('a[data-act=posta-otevrit]');
    await p.waitForSelector('button[data-act=ds-zfo-zkusit]');
    await p.click('button[data-act=ds-zfo-zkusit]');
    await p.waitForFunction(() => !db.posta.zaznamy[0].dokumenty[0].cekaZfo && document.querySelector('#stav-ulozeni').textContent === 'Uloženo' && !ulozeniCeka, null, { timeout: 8000 });
    st = await data();
    ok(st.posta.zaznamy[0].dokumenty[0].soubory.includes('DZ_777001.zfo'), 'po obnoveni ISDS se .zfo dostahlo a pridalo k dokumentu');

    // 2) Odeslani zpravy bez c. j. v modulu Posta + pozdejsi zarazeni do spisu
    await zalozka(p, 'posta');
    ok(await p.isVisible('button[data-act=posta-poslat]'), 'tlacitko + Odeslat zpravu je v modulu Posta');
    await p.click('button[data-act=posta-poslat]');
    // formatovani textu e-mailu: tucne a odrazky
    await p.waitForSelector('#od-editor');
    await p.click('#od-editor');
    await p.keyboard.type('Dobrý den');
    await p.keyboard.press('Control+A');
    await p.click('button[data-od-fmt=bold]');
    ok(/<(b|strong)>Dobrý den<\/(b|strong)>/i.test(await p.evaluate(() => odeslatKoncept.html)), 'editor e-mailu podporuje tucne formatovani');
    await p.click('button[data-act=od-kanal][data-k=datovka]');
    await p.fill('#od-schranka', 'xyz9876');
    await p.fill('#od-predmet', 'Dotaz bez cisla jednaciho');
    const tmpPdf = path.join(slozka, 'test-priloha.pdf');
    fs.writeFileSync(tmpPdf, '%PDF-1.4 test');
    await p.setInputFiles('#od-soubory', tmpPdf);
    await p.waitForFunction(() => (odeslatKoncept?.soubory || []).length === 1);
    await p.click('button[data-act=od-odeslat]');
    await p.waitForFunction(() => (db?.posta?.odeslaneBezCj || []).length === 1, null, { timeout: 8000 });
    rovno(poslanoDatovek, 1, 'datova zprava bez c. j. odeslana');
    ok((await p.textContent('#app')).includes('Odeslané zprávy bez č. j.'), 'odeslana zprava bez c. j. je v seznamu');

    // dodatecne zarazeni odeslane zpravy do noveho spisu
    await p.selectOption('select[data-act-change=od-do-spisu]', 'novy');
    await p.waitForFunction(() => (db?.posta?.odeslaneBezCj || []).length === 0 && db.posta.zaznamy.length === 2 && document.querySelector('#stav-ulozeni').textContent === 'Uloženo' && !ulozeniCeka, null, { timeout: 8000 });
    st = await data();
    ok(st.posta.zaznamy[1].vec === 'Dotaz bez cisla jednaciho', 'zprava bez c. j. byla dodatecne zarazena do noveho spisu');

    // 3) Nastaveni misto Obec, skryvani a razeni modulu (tlacitkem i dlouhym pridrzenim)
    rovno((await p.textContent('nav button[data-tab=obec]')).trim(), 'Nastavení', 'zalozka Obec se jmenuje Nastavení');
    await zalozka(p, 'obec');
    ok((await p.textContent('#app h1')).trim() === 'Nastavení', 'nadpis zalozky je Nastavení');

    // skryti modulu odmeny
    await p.click('input[data-act=modul-videt][data-k=odmeny]');
    await p.waitForFunction(() => document.querySelector('#stav-ulozeni').textContent === 'Uloženo' && !ulozeniCeka, null, { timeout: 8000 });
    ok(!(await p.isVisible('nav button[data-tab=odmeny]')), 'skryty modul zmizel z leveho panelu');
    await p.reload();
    await p.waitForSelector('nav button');
    ok(!(await p.isVisible('nav button[data-tab=odmeny]')), 'skryty modul zustal skryty i po znovunacteni');
    await zalozka(p, 'obec');
    await p.click('input[data-act=modul-videt][data-k=odmeny]');
    await p.waitForFunction(() => document.querySelector('#stav-ulozeni').textContent === 'Uloženo' && !ulozeniCeka, null, { timeout: 8000 });
    ok(await p.isVisible('nav button[data-tab=odmeny]'), 'skryty modul jde v Nastaveni znovu zobrazit');

    // presun modulu tlacitkem nahoru (vychozi poradi skupiny: Prehled, Posta, Kalendar)
    const predPoradi = await p.$$eval('nav button[data-tab]', (b) => b.map((x) => x.dataset.tab));
    await p.click('button[data-act=modul-posun][data-k=kalendar][data-s="-1"]');
    await p.click('button[data-act=modul-posun][data-k=kalendar][data-s="-1"]');
    const poPoradi = await p.$$eval('nav button[data-tab]', (b) => b.map((x) => x.dataset.tab));
    rovno(poPoradi[0], 'kalendar', 'modul Kalendar se posunul na prvni misto');
    ok(predPoradi[0] !== poPoradi[0], 'poradi v levem panelu se zmenilo');

    // dlouhe pridrzeni (long-press) v levem panelu
    const b0 = await p.locator('nav button[data-tab=kalendar]').boundingBox();
    const b1 = await p.locator('nav button[data-tab=prehled]').boundingBox();
    await p.mouse.move(b0.x + b0.width / 2, b0.y + b0.height / 2);
    await p.mouse.down();
    await p.waitForTimeout(420);
    await p.mouse.move(b1.x + b1.width / 2, b1.y + b1.height - 2, { steps: 5 });
    await p.mouse.up();
    const poTahu = await p.$$eval('nav button[data-tab]', (b) => b.map((x) => x.dataset.tab));
    rovno(poTahu[0], 'prehled', 'dlouhym pridrzenim a pretazenim se zmenilo poradi v levem panelu');

    // 4) Personalizace Prehledu
    await zalozka(p, 'prehled');
    ok((await p.textContent('#app')).includes('Rychlé akce'), 'Prehled ma nove rychle akce');
    await p.click('button[data-act=prehled-upravit]');
    await p.click('input[data-act=prehled-sekce-videt][data-k=rychle]');
    await p.fill('textarea[data-path="nastaveni.prehled.poznamka"]', 'Zavolat na kraj');
    await p.waitForFunction(() => document.querySelector('#stav-ulozeni').textContent === 'Uloženo' && !ulozeniCeka, null, { timeout: 8000 });
    await p.reload();
    await p.waitForSelector('#app h1');
    const txtPr = await p.textContent('#app');
    ok(!txtPr.includes('Rychlé akce'), 'skryta sekce Rychle akce zustala skryta po znovunacteni');
    rovno(await p.inputValue('textarea[data-path="nastaveni.prehled.poznamka"]'), 'Zavolat na kraj', 'vlastni poznamka na Prehledu se ulozila');

    // 5) Zabezpeceni PINem
    await zalozka(p, 'obec');
    await p.fill('#pin-novy', '2580');
    await p.fill('#pin-potvrzeni', '2580');
    await p.click('button[data-act=pin-ulozit]');
    await p.waitForFunction(() => pinStav.zapnuty === true, null, { timeout: 5000 });
    ok(await p.isVisible('#zamknout'), 'po zapnuti PINu je v levem panelu tlacitko Zamknout');

    // zamkneme aplikaci a overime ze /api/data vraci 401 a zobrazi se zamek
    await p.click('#zamknout');
    await p.waitForSelector('#pin-vstup');
    const r401 = await pozadavek('/api/data');
    rovno(r401.stav, 401, 'zamcena aplikace odmita /api/data (HTTP 401)');

    // spatny PIN
    await p.fill('#pin-vstup', '1111');
    await p.click('#pin-form button[type=submit]');
    await p.waitForSelector('#pin-chyba:not([hidden])');
    ok((await p.textContent('#pin-chyba')).includes('Nesprávný PIN'), 'spatny PIN je odmitnut');

    // spravny PIN
    await p.fill('#pin-vstup', '2580');
    await p.click('#pin-form button[type=submit]');
    await p.waitForFunction(() => document.querySelector('#pin-zamek').hidden === true, null, { timeout: 5000 });
    const r200 = await pozadavek('/api/data');
    rovno(r200.stav, 200, 'po zadani spravneho PINu aplikace normalne bezi');

    // vypnuti PINu
    await p.fill('#pin-stary', '2580');
    await p.click('button[data-act=pin-vypnout]');
    await p.waitForFunction(() => pinStav.zapnuty === false, null, { timeout: 5000 });
    ok(await p.isHidden('#zamknout'), 'po vypnuti PINu zmizi tlacitko Zamknout');

    rovno(p.chyby.filter((c) => !c.includes('403 (Forbidden)')), [], 'za celou dobu zadna neocekavana chyba v konzoli');
  } finally {
    await zastavServer();
    isds.close();
  }
});
