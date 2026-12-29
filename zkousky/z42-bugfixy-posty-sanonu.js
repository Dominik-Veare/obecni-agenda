// Test bugfixu posty, spisu a tisku sanonu:
// 1) vychozi dniZprav = 7 a automaticke stazeni po startu s aktualizaci odznaku
// 2) zalozeni vice cisel jednacich (spisu) z jednoho e-mailu
// 3) otevreni zpravy v Poste po smazani dokumentu ze spisu (fallback bez prazdne ctecky)
// 4) pocet listu (d.listu) obousmerne provazany mezi detailem spisu, Tiskem sanonu a Obsahem
// 5) zadny dvojity zlom page-break-before:always uvnitr .a4-obsah (bez prazdnych stran pri tisku) + tlacitko E-spis
// 6) + Odeslany dokument ve spisu, Odeslat / Vypravit na prilozenem souboru a vlozeni pruvodniho textu
const fs = require('fs');
const path = require('path');
const { spustServer, novaData, vychozi, data, ok, rovno, stranka, zalozka, ulozeno, hlavni } = require('./spolecne');

hlavni(async () => {
  console.log('Z42 Bugfixy pošty, spisů a tisku šanonu');
  const rok = new Date().getFullYear();
  const d = vychozi();
  d.email = { zpravy: [
    { mid: 'm-multi', uid: 1, datum: `${rok}-12-10T10:00:00.000Z`, od: 'firma@example.cz', predmet: 'Dvě věci v jednom e-mailu', stav: 'nova', priloh: 0 },
  ] };
  d.email2 = { zpravy: [] };
  d.datovka = { zpravy: [] };
  d.posta = {
    zkratka: '',
    zaznamy: [{
      id: 'sp-osi', poradi: 10, rok, datum: `${rok}-12-10`, smer: 'doruceny', odesilatel: 'Dodavatel s.r.o.', vec: 'Smlouva',
      spisZnak: '1.1', skart: 'S/5', vyrizuje: 'Starosta',
      dokumenty: [
        { id: 'dok-s1', c: 1, smer: 'prijaty', datum: `${rok}-12-10`, popis: 'Návrh smlouvy', soubory: ['smlouva.txt'] },
        { id: 'dok-s2', c: 2, smer: 'vlastni', datum: `${rok}-12-11`, popis: 'Podepsaná smlouva', soubory: ['smlouva-podepsana.txt'] },
      ],
    }],
  };
  const dataDir = novaData('z42', d);
  fs.mkdirSync(path.join(dataDir, 'prilohy', 'dok-s1'), { recursive: true });
  fs.writeFileSync(path.join(dataDir, 'prilohy', 'dok-s1', 'smlouva.txt'), 'Návrh smlouvy text', 'utf8');
  fs.mkdirSync(path.join(dataDir, 'prilohy', 'dok-s2'), { recursive: true });
  fs.writeFileSync(path.join(dataDir, 'prilohy', 'dok-s2', 'smlouva-podepsana.txt'), 'Podepsaná smlouva text', 'utf8');

  await spustServer(dataDir);
  const p = await stranka();

  // 1) vychozi dniZprav = 7
  const vychoziDni = await p.evaluate(() => dniZprav());
  rovno(vychoziDni, 7, 'vychozi obdobi pro stazeni posty je 7 dni');

  // 2) vice cisel jednacich z jednoho e-mailu (overime pres zaevidovatZpravu + stavZpravy + uvolniZpravy)
  await zalozka(p, 'posta');
  const multi = await p.evaluate(async () => {
    const m = db.email.zpravy[0];
    await zaevidujZpravu({
      kanal: 'email', ucet: 'email', m, spisId: null,
      uloz: async () => ({ soubory: ['zprava.txt'] }),
      najdi: () => db.email.zpravy[0],
    });
    await zaevidujZpravu({
      kanal: 'email', ucet: 'email', m, spisId: null,
      uloz: async () => ({ soubory: ['zprava.txt'] }),
      najdi: () => db.email.zpravy[0],
    });
    const vazby = vazbyZpravy(db.email.zpravy[0]);
    const htmlStavu = stavZpravy(db.email.zpravy[0], 'em', m.mid, false);
    // overeni, ze smazani jednoho dokumentu zanecha druhou vazbu
    const prvniDok = vazby[0].dokument;
    uvolniZpravy(prvniDok);
    const zbylo = vazbyZpravy(db.email.zpravy[0]);
    // overeni, ze smazani posledniho dokumentu zpravu vrati do 'nova'
    uvolniZpravy(zbylo[0].dokument);
    return {
      pocetVazeb: vazby.length,
      maDalsiSpis: htmlStavu.includes('+ Další spis'),
      zbyloPoPrvnimSmazani: zbylo.length,
      stavPoVsemSmazani: db.email.zpravy[0].stav,
      dokPoVsemSmazani: db.email.zpravy[0].dokument,
    };
  });
  rovno(multi.pocetVazeb, 2, 'z jednoho e-mailu vzniknou 2 vazby na 2 ruzna cisla jednaci');
  ok(multi.maDalsiSpis, 'v ctecce zustava tlacitko + Dalsi spis pro zalozeni dalsiho c. j.');
  rovno(multi.zbyloPoPrvnimSmazani, 1, 'po smazani jednoho dokumentu zustava druha vazba zachovana');
  rovno([multi.stavPoVsemSmazani, multi.dokPoVsemSmazani], ['nova', null], 'po smazani vsech dokumentu se zprava ciste vrati mezi nove bez osireleho dokumentu');

  // 3) osirely m.dokument v /api/nahled-dok vraci chybiSlozka: true (a ne prazdne data bez priznaku)
  const chybi = await p.evaluate(() => api('/api/nahled-dok', { dok: 'neexistuje123' }));
  rovno(chybi.chybiSlozka, true, '/api/nahled-dok vraci chybiSlozka: true pro smazany dokument');

  // 4) pocet listu (d.listu) v detailu spisu + odeslani podepsane smlouvy + sablona pruvodniho textu
  await zalozka(p, 'spisy');
  await p.click('tr[data-act=posta-otevrit][data-id=sp-osi]');
  await p.waitForSelector('button[data-act=dok-novy][data-smer=odeslany]');
  ok(true, 'v detailu spisu je tlacitko + Odeslany dokument');
  await p.fill(`input[data-path="posta.zaznamy.0.dokumenty.0.listu"]`, '4');
  await p.dispatchEvent(`input[data-path="posta.zaznamy.0.dokumenty.0.listu"]`, 'change');
  await ulozeno(p);

  // Odeslat / Vypravit na nahranem vlastnim dokumentu (podepsana smlouva 10/2026-2)
  await p.click('button[data-act=vyp-otevrit][data-d=dok-s2]');
  await p.waitForSelector('#vy-text');
  await p.click('button[data-act=vyp-sablona][data-s=smlouva]');
  const pruvodniText = await p.inputValue('#vy-text');
  ok(pruvodniText.includes('podepsaný dokument / smlouvu') && pruvodniText.includes(`10/${rok}-2`), 'tlacitko sablony vlozi pruvodni text podepsane smlouvy vcetne c. j.');

  // 5) Tisk sanonu: pocet listu se propsal, jde ho upravit a nejsou tam vnorene zlomy stranek
  await zalozka(p, 'spisy');
  await p.click('button[data-act=posta-pohled][data-p=tisk]');
  await p.waitForSelector('input[data-sanon-listy="dok-s1"]');
  rovno(await p.inputValue('input[data-sanon-listy="dok-s1"]'), '4', 'pocet listu z detailu spisu se hned propise do Tisku sanonu');
  await p.fill('input[data-sanon-listy="dok-s1"]', '5');
  await p.dispatchEvent('input[data-sanon-listy="dok-s1"]', 'change');
  await ulozeno(p);
  const dbPo = await data();
  rovno(dbPo.posta.zaznamy.find((z) => z.id === 'sp-osi').dokumenty[0].listu, 5, 'zmena poctu listu v Tisku sanonu se ulozi do dokumentu');

  await p.click('button[data-act=sanon-tisk]');
  await p.waitForSelector('.a4-list');
  const obsahText = await p.innerText('#doc-telo');
  ok(obsahText.includes('1–5') && obsahText.includes('Listů'), 'Obsah sanonu zobrazuje sloupec Listu a rozsah stran 1–5 podle skutecneho poctu listu');

  // kontrola, ze v .a4-obsah nezustal zadny vnoreny page-break-before:always (hlavni pricina prazdnych stran pri tisku!)
  const vnoreneZlomy = await p.$$eval('.a4-obsah *', (els) => els.filter((el) => {
    const s = el.getAttribute('style') || '';
    return /page-break-before\s*:\s*always/i.test(s) || el.classList.contains('kapitola') || el.classList.contains('nova-strana');
  }).length);
  rovno(vnoreneZlomy, 0, 'uvnitr .a4-obsah nezustal zadny vnoreny zlom stranky (zadna prazdna stranka pri tisku)');

  rovno(p.chyby.filter((c) => !/Failed to load resource/.test(c)), [], 'zadne neocekavane chyby v konzoli');
});
