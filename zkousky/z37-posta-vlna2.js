// Vlna 2 Posty: ze ctecky na Uredni desku a do Kalendare, automaticke vytezeni udaju faktury v K uhrade a QR platba.
const { spustServer, novaData, vychozi, data, ok, rovno, stranka, zalozka, ulozeno, hlavni } = require('./spolecne');

hlavni(async () => {
  console.log('Z37 Posta – Vlna 2 (Uredni deska, Kalendar ze ctecky, chytre K uhrade s QR)');
  const obec = vychozi();
  obec.email = {
    zpravy: [
      { mid: '<f1@test>', uid: 1, datum: '2026-12-16T10:00:00.000Z', od: 'Dodavatel s.r.o. <fakturace@dodavatel.cz>', predmet: 'Faktura č. 20260045', stav: 'nova', priloh: 1, dokument: 'dokF1' },
    ],
    smazane: [],
  };
  obec.datovka = {
    zpravy: [
      { id: '776655', schranka: 'kusk123', datum: '2026-12-16T09:00:00.000Z', od: 'Krajský úřad Středočeského kraje', predmet: 'Veřejná vyhláška – územní řízení do 30. 12. 2026', cj: 'KUSK/999/2026', stav: 'nova' },
    ],
    smazane: [],
    odeslane: [],
  };
  const emlFaktura = [
    'From: Dodavatel s.r.o. <fakturace@dodavatel.cz>',
    'To: urad@obec-ukazkova.example',
    'Subject: Faktura c. 20260045',
    'Date: Wed, 16 Dec 2026 10:00:00 +0100',
    'Content-Type: text/plain; charset=utf-8',
    '',
    'Dobry den,',
    'zasilame fakturu. Celkem k uhrade: 12 450,50 Kc.',
    'Splatnost: 28. 12. 2026',
    'Variabilni symbol: 20260045',
    'Cislo uctu: 19-2000145399/0800',
  ].join('\r\n');
  const dir = novaData('z37', obec, {
    'email.json': { host: 'imap.test', user: 'urad@obec.cz' },
    'datovka.json': { user: 'dsuser' },
    'prilohy/dokF1/zprava.eml': emlFaktura,
  });
  await spustServer(dir);
  const p = await stranka();

  await zalozka(p, 'posta');

  // 1) Ze ctecky datovky rovnou na Uredni desku
  await p.click('.zp[data-klic="776655"]');
  await p.waitForSelector('button[data-act=zp-dalsi-menu]');
  await p.click('button[data-act=zp-dalsi-menu]');
  await p.click('button[data-act=zp-na-desku]');
  await ulozeno(p);
  let d = await data();
  rovno(d.deska.zaznamy.length, 1, 'ze ctecky se vytvoril zaznam na uredni desce');
  rovno([d.deska.zaznamy[0].druh, d.deska.zaznamy[0].cj, d.deska.zaznamy[0].puvodce], ['vyhlaska', 'KUSK/999/2026', 'Krajský úřad Středočeského kraje'], 'zaznam na desce ma spravny druh vyhlaska, c. j. a puvodce');

  // 2) Ze ctecky datovky pridat termin do Kalendare (vytahne datum 30. 12. 2026 z predmetu)
  await zalozka(p, 'posta');
  await p.click('.zp[data-klic="776655"]');
  await p.click('button[data-act=zp-dalsi-menu]');
  await p.click('button[data-act=zp-do-kalendare]');
  await ulozeno(p);
  d = await data();
  const term = d.terminy.find((t) => t.nazev.includes('územní řízení'));
  ok(term && term.datum === '2026-12-30', 'ze ctecky se vytvoril termin v kalendari s predvyplnenym datem ze zpravy', term);

  // 3) Chytre K uhrade: vytahne castku, splatnost, VS a ucet + zobrazi QR kod platby
  await zalozka(p, 'posta');
  await p.click('.zp[data-klic="<f1@test>"]');
  await p.waitForSelector('.ctecka pre.ct-text');
  await p.click('button[data-act=zp-dalsi-menu]');
  await p.click('button[data-act=uhrada-oznacit]');
  await ulozeno(p);
  d = await data();
  const uh = d.email.zpravy[0].uhrada;
  rovno([uh.castka, uh.splatnost, uh.vs, uh.ucet], ['12 450,50', '2026-12-28', '20260045', '19-2000145399/0800'], 'K uhrade automaticky vycte castku, splatnost, VS a cislo uctu ze zpravy');

  await p.click('button[data-act=uhrady-otevrit]');
  await p.waitForSelector('button[data-act=uhrada-qr]');
  await p.click('button[data-act=uhrada-qr]');
  ok(await p.evaluate(() => { const img = document.querySelector('#uhrady-tab img.qr'); return !!img && img.src.startsWith('data:image/png'); }), 'v prehledu K uhrade se zobrazi QR kod platby (SPAYD)');
});
