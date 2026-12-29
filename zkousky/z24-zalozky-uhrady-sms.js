// rozpracovany stav zalozek, rozliseni dvou schranek a zapamatovany pocet dni, faktury k uhrade,
// export kalendare do souboru .ics, pozvanka na zasedani pres SMS
const fs = require('fs');
const { spustServer, novaData, vychozi, data, ok, rovno, stranka, zalozka, ulozeno, prekresleno, vypln, hlavni, pozadavek, krokZasedani, bodZasedani } = require('./spolecne');

hlavni(async () => {
  console.log('Z24 stav zalozek, dve schranky, k uhrade, export kalendare, SMS');
  const pad = (n) => String(n).padStart(2, '0');
  const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const posun = (n) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return iso(d); };
  const cas = (n) => { const d = new Date(); d.setDate(d.getDate() + n); d.setHours(9, 30, 0, 0); return d.toISOString(); };

  const obec = vychozi();
  const tel = { doubicek: '601 111 222', bulc: '+420 602 333 444', kamenova: '603555666', polednova: '12345' };
  for (const c of obec.zastupitele) if (tel[c.id]) c.telefon = tel[c.id];
  obec.zasedani = [{ id: 'zas1', cislo: 5, datum: posun(10), cas: '18:00', misto: 'Obecní úřad', probehlo: false, zapisHotov: false, zverejneno: false, pritomni: [], omluveni: [],
    zapisovatel: '', overovatel1: '', overovatel2: '', hoste: '', konec: '', vyhotoveno: '', soubory: [],
    body: [{ id: 'b0', nazev: 'Zahájení', rozprava: '', usneseni: [] }, { id: 'b1', nazev: 'Rozpočet obce na příští rok', rozprava: '', usneseni: [] }, { id: 'b2', nazev: 'Prodej pozemku; část p. č. 12', rozprava: '', usneseni: [] }] }];
  obec.udalosti = [
    { id: 'ev1', nazev: 'Úřední hodiny', typ: 'urad', datum: posun(-60), cas: '17:00', casDo: '19:00', opakovani: 'tyden', do: posun(200), popis: '' },
    { id: 'ev2', nazev: 'Svoz, plasty', typ: 'svoz', datum: posun(3), cas: '', casDo: '', opakovani: '2tydny', do: '', popis: 'Žluté pytle' },
    { id: 'ev3', nazev: 'Rozsvícení stromu', typ: 'udalost', datum: posun(5), cas: '16:30', casDo: '', opakovani: '', do: '', popis: '' }];
  obec.email = { zpravy: [
    { uid: 11, mid: '<f1@test>', datum: cas(-1), od: 'Dodavatel s.r.o. <fakturace@dodavatel.example>', predmet: 'Faktura 2026-118 za svoz odpadu', priloh: 1, stav: 'nova' },
    { uid: 12, mid: '<f2@test>', datum: cas(-2), od: 'Jana Nováková <jana@posta.example>', predmet: 'Dotaz na úřední hodiny', priloh: 0, stav: 'nova' }] };
  obec.email2 = { zpravy: [{ uid: 21, mid: '<s1@test>', datum: cas(-3), od: 'Energie a.s. <vyuctovani@energie.example>', predmet: 'Vyúčtování elektřiny', priloh: 1, stav: 'nova' }] };
  obec.datovka = { zpravy: [{ id: 'DS1', datum: cas(-4), od: 'Finanční úřad', adresa: '', schranka: 'abc1234', predmet: 'Výzva k úhradě', stav: 'nova' }] };
  const dir = novaData('z24', obec);
  await spustServer(dir);
  await pozadavek('/api/email/nastaveni', { method: 'POST', body: { nazev: 'Podatelna', host: '127.0.0.1', port: 1, tls: false, user: 'urad@example.cz', heslo: 'ZkusebniHeslo24' } });
  await pozadavek('/api/email/nastaveni', { method: 'POST', body: { ucet: '2', nazev: 'Stará schránka', host: '127.0.0.1', port: 1, tls: false, user: 'stara@example.cz', heslo: 'ZkusebniHeslo24' } });
  const p = await stranka();
  const text = async (sel) => (await p.evaluate((s) => document.querySelector(s)?.innerText || '', sel)).replace(/[  ]/g, ' ');
  const klik = async (sel) => { await p.click(sel); await p.waitForTimeout(80); };

  // --- dve schranky jsou v prehledu zprav rozlisene
  await zalozka(p, 'posta');
  await klik('button[data-act=posta-pohled][data-p=zpravy]');
  await p.waitForSelector('.zpravy .zp');
  rovno(await p.$$eval('.zpravy .zp', (x) => x.map((e) => [e.querySelector('.zp-kanal').textContent, e.querySelector('.zp-kanal').title])),
    [['E1', 'Podatelna'], ['E1', 'Podatelna'], ['E2', 'Stará schránka'], ['DS', 'Datová zpráva']], 'zpravy maji znacku E1 / E2 / DS s nazvem schranky');
  ok((await text('.zp.e2 .zp-1')).includes('Stará schránka') && (await text('.zp.em .zp-1')).includes('Podatelna'), 'radek zpravy uvadi oznaceni schranky');
  const barvy = await p.evaluate(() => ['.zp.em', '.zp.e2'].map((s) => getComputedStyle(document.querySelector(s)).backgroundColor));
  ok(barvy[0] !== barvy[1], 'zpravy z druhe schranky maji jine podbarveni', barvy.join(' / '));
  rovno(await p.$$eval('.kanaly .kanal .zp-kanal', (x) => x.map((e) => e.textContent)), ['E1', 'E2', 'DS'], 'tlacitka kanalu nesou stejne znacky');

  // --- pocet dni k nacteni se pamatuje
  rovno(await p.$eval('#zp-dni', (e) => e.value), '7', 'vychozi pocet dni je 7');
  await p.selectOption('#zp-dni', '90');
  await ulozeno(p);
  rovno((await data()).posta.dniZprav, 90, 'zvoleny pocet dni se ulozi do dat');
  await p.reload(); await p.waitForSelector('nav button');
  await zalozka(p, 'posta');
  await klik('button[data-act=posta-pohled][data-p=zpravy]');
  await p.waitForSelector('#zp-dni');
  rovno(await p.$eval('#zp-dni', (e) => e.value), '90', 'po novem spusteni je pocet dni predvoleny');

  // --- faktury k uhrade
  await p.waitForSelector('.zpravy .zp');
  await klik('.zp[data-klic="<f1@test>"]');
  await klik('.ctecka button[data-act=zp-dalsi-menu]');
  await klik('button[data-act=uhrada-oznacit]');
  await ulozeno(p);
  ok(!!(await p.$('.ct-akce button[data-act=uhrady-otevrit]')) && (await text('.zp[data-klic="<f1@test>"]')).includes('k úhradě'), 'oznacena zprava ma stitek a odkaz do prehledu');
  await klik('.zp[data-klic="<s1@test>"]');
  await klik('.ctecka button[data-act=zp-dalsi-menu]');
  await klik('button[data-act=uhrada-oznacit]');
  await klik('.zp[data-klic="DS1"]');
  await klik('.ctecka button[data-act=zp-dalsi-menu]');
  await klik('button[data-act=uhrada-oznacit]');
  await ulozeno(p);
  ok((await text('.prepinac')).includes('K úhradě (3)'), 'prepinac posty ukazuje pocet nevyrizenych', await text('.prepinac'));
  await klik('button[data-act=posta-pohled][data-p=uhrady]');
  rovno(await p.$$eval('#uhrady-tab tr[data-uhrada]', (x) => x.length), 3, 'prehled K uhrade ma tri polozky (dva e-maily a datovou zpravu)');
  const radek = (k) => `#uhrady-tab tr[data-uhrada="${k}"]`;
  await vypln(p, `${radek('em:<f1@test>')} input[aria-label="Částka v Kč"]`, '1 250,50');
  await vypln(p, `${radek('em:<f1@test>')} input[aria-label=Splatnost]`, posun(-2));
  await vypln(p, `${radek('e2:<s1@test>')} input[aria-label="Částka v Kč"]`, '3000');
  await vypln(p, `${radek('e2:<s1@test>')} input[aria-label=Splatnost]`, posun(20));
  await ulozeno(p);
  let t = await text('.stats');
  ok(t.includes('4 250,50 Kč') && /PO SPLATNOSTI\s*1/i.test(t), 'soucet castek vcetne haleru a pocet po splatnosti', t);
  rovno(await p.$$eval('#uhrady-tab tr[data-uhrada]', (x) => x.map((e) => e.dataset.uhrada)), ['em:<f1@test>', 'e2:<s1@test>', 'ds:DS1'], 'razeno podle splatnosti, bez splatnosti nakonec');
  let d = await data();
  rovno([d.email.zpravy[0].uhrada.castka, d.email.zpravy[0].uhrada.splatnost, d.email2.zpravy[0].uhrada.castka, !!d.datovka.zpravy[0].uhrada, d.email.zpravy[1].uhrada], ['1 250,50', posun(-2), '3000', true, undefined], 'udaje k uhrade jsou ulozene u zprav');
  await klik(`${radek('em:<f1@test>')} button[data-act=uhrada-vyresit]`);
  await ulozeno(p);
  rovno(await p.$$eval('#uhrady-tab tr[data-uhrada]', (x) => x.map((e) => e.dataset.uhrada)), ['e2:<s1@test>', 'ds:DS1'], 'vyresena polozka zmizi z vyberu K uhrade');
  await klik('button[data-act=uhrady-filtr][data-f=vyresene]');
  ok((await text('#uhrady-tab')).includes('vyřešeno') && (await p.$$('#uhrady-tab tr[data-uhrada]')).length === 1, 'vyresena polozka je ve vyberu Vyresene');
  rovno((await data()).email.zpravy[0].uhrada.vyreseno, posun(0), 'u vyresene polozky je datum vyrizeni');
  await klik(`${radek('em:<f1@test>')} button[data-act=uhrada-vratit]`);
  await klik('button[data-act=uhrady-filtr][data-f=otevrene]');
  rovno((await p.$$('#uhrady-tab tr[data-uhrada]')).length, 3, 'vraceni polozky mezi nevyrizene');
  await klik(`${radek('ds:DS1')} button[data-act=uhrada-odebrat]`);
  await ulozeno(p);
  d = await data();
  rovno([d.datovka.zpravy.length, d.datovka.zpravy[0].uhrada], [1, undefined], 'odebrani z prehledu zpravu nesmaze');
  await klik(`${radek('e2:<s1@test>')} button[data-act=uhrada-zprava]`);
  rovno(await p.evaluate(() => [view.pv, view.zpr]), ['zpravy', 'e2:<s1@test>'], 'tlacitko Zprava otevre zpravu v prehledu zprav');
  await zalozka(p, 'kalendar');
  await p.evaluate((den) => { view.mesic = den.slice(0, 7); view.den = den; render(); }, posun(20));
  ok((await text('.panel')).includes('Uhradit: Vyúčtování elektřiny'), 'splatnost je videt v kalendari', await text('.panel'));
  await zalozka(p, 'prehled');
  ok((await text('#app')).includes('K úhradě: Faktura 2026-118 za svoz odpadu (1 250,50 Kč)'), 'faktura po splatnosti je na prehledu');

  // --- rozpracovany stav zalozek
  await p.click('nav button[data-tab=posta]');
  await p.click('button[data-act=posta-pohled][data-p=uhrady]');
  await p.click('button[data-act=uhrady-filtr][data-f=vse]');
  await p.click('nav button[data-tab=zasedani]');
  await p.click('[data-act=otevrit][data-id=zas1]');
  await krokZasedani(p, 2);
  await p.click('button[data-act=rozeslat-otevrit]');
  await p.waitForSelector('#sms-rozeslani');
  await p.evaluate(() => { document.querySelector('#scroll').scrollTop = 140; });
  await p.click('nav button[data-tab=kalendar]');
  await p.click('button[data-act=kal-export]');
  await p.click('nav button[data-tab=posta]');
  rovno(await p.evaluate(() => [view.pv, view.uhFiltr]), ['uhrady', 'vse'], 'navrat do Posty: stejny pohled i filtr');
  await p.click('nav button[data-tab=zasedani]');
  rovno(await p.evaluate(() => [view.id, !!document.querySelector('#sms-rozeslani'), document.querySelector('#scroll').scrollTop]), ['zas1', true, 140], 'navrat do Zasedani: otevrene zasedani, karta rozeslani i posun stranky');
  await p.click('nav button[data-tab=kalendar]');
  ok(!!(await p.$('#kal-export')), 'navrat do Kalendare: otevreny export');
  await p.click('nav button[data-tab=kalendar]');
  ok(!(await p.$('#kal-export')), 'klik na uz otevrenou zalozku ji vrati na zacatek');
  // rozepsane pole, ktere se neuklada do dat
  await p.click('nav button[data-tab=posta]');
  await p.evaluate(() => { akce['zp-nastavit']({ k: 'email2' }); render(); });
  await p.waitForSelector('#em-nazev');
  await p.fill('#em-nazev', 'Rozepsaný název');
  await p.click('nav button[data-tab=prehled]');
  await p.click('nav button[data-tab=posta]');
  await p.waitForSelector('#em-nazev');
  rovno(await p.$eval('#em-nazev', (e) => e.value), 'Rozepsaný název', 'rozepsane pole formulare po navratu na zalozku zustava');
  // odkaz z jine zalozky stav puvodni zalozky nezahodi
  await p.click('nav button[data-tab=zasedani]');
  await p.click('nav button[data-tab=prehled]');
  await p.click('#app [data-act=uhrady-otevrit]');
  await p.click('nav button[data-tab=prehled]');
  await p.click('nav button[data-tab=zasedani]');
  rovno(await p.evaluate(() => view.id), 'zas1', 'po skoku odkazem do jine zalozky zustava rozpracovane zasedani');

  // --- export kalendare
  await p.click('nav button[data-tab=kalendar]');
  await p.click('nav button[data-tab=kalendar]');
  await p.click('button[data-act=kal-export]');
  const [stazeni] = await Promise.all([p.waitForEvent('download'), p.click('button[data-act=kal-export-stahnout]')]);
  ok(/^Kalendar-.+\.ics$/.test(stazeni.suggestedFilename()), 'export nabidne soubor .ics', stazeni.suggestedFilename());
  const ics = fs.readFileSync(await stazeni.path(), 'utf8');
  const rozbaleno = ics.replace(/\r\n /g, '');
  const udalosti = rozbaleno.split('BEGIN:VEVENT').slice(1).map((u) => u.split('END:VEVENT')[0]);
  const najdi = (s) => udalosti.find((u) => u.includes(s)) || '';
  const den = (s) => s.replace(/-/g, '');
  ok(ics.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0') && ics.trimEnd().endsWith('END:VCALENDAR') && ics.includes('BEGIN:VTIMEZONE') && !/[^\r]\n/.test(ics), 'soubor ma hlavicku, casove pasmo a radky ukoncene CRLF');
  ok(ics.split('\r\n').every((r) => Buffer.byteLength(r, 'utf8') <= 75), 'zadny radek neni delsi nez 75 bajtu');
  let u = najdi('SUMMARY:Úřední hodiny');
  ok(u.includes(`DTSTART;TZID=Europe/Prague:${den(posun(-60))}T170000`) && u.includes(`DTEND;TZID=Europe/Prague:${den(posun(-60))}T190000`) && u.includes(`RRULE:FREQ=WEEKLY;UNTIL=${den(posun(200))}T225959Z`), 'tydenni udalost s casem je jedna polozka s opakovanim a koncem', u);
  rovno(udalosti.filter((x) => x.includes('SUMMARY:Úřední hodiny')).length, 1, 'opakovana udalost neni rozepsana po dnech');
  u = najdi('SUMMARY:Svoz\\, plasty');
  ok(u.includes(`DTSTART;VALUE=DATE:${den(posun(3))}`) && u.includes(`DTEND;VALUE=DATE:${den(posun(4))}`) && u.includes('RRULE:FREQ=WEEKLY;INTERVAL=2') && u.includes('DESCRIPTION:Žluté pytle'), 'celodenni udalost po 14 dnech, carka v nazvu je zapsana se zpetnym lomitkem', u);
  u = najdi('SUMMARY:Rozsvícení stromu');
  ok(u.includes(`DTSTART;TZID=Europe/Prague:${den(posun(5))}T163000`) && u.includes(`T173000`) && !u.includes('RRULE'), 'jednorazova udalost bez konce trva hodinu');
  u = najdi('SUMMARY:Zasedání zastupitelstva č. 5');
  ok(u.includes(`DTSTART;TZID=Europe/Prague:${den(posun(10))}T180000`), 'zasedani je v exportu s casem', u);
  ok(!!najdi('SUMMARY:Uhradit: Vyúčtování elektřiny') && !!najdi('Vyvěsit pozvánku na zasedání č. 5'), 'v exportu jsou i splatnosti a lhuty');
  const uidy = udalosti.map((x) => /UID:(.+)/.exec(x)[1].trim());
  ok(new Set(uidy).size === uidy.length && uidy.includes('e-ev1@ukazkova-agenda'), 'kazda polozka ma vlastni stale oznaceni', String(uidy.length));

  // --- pozvanka pres SMS
  await p.click('nav button[data-tab=obec]');
  await p.click('nav button[data-tab=obec]');
  rovno(await p.$eval('input[data-path="zastupitele.0.telefon"]', (e) => e.value), '601 111 222', 'zastupitel ma v zalozce Obec pole pro telefon');
  await vypln(p, 'input[data-path="zastupitele.4.telefon"]', '604 777 888');
  await ulozeno(p);
  rovno((await data()).zastupitele.map((c) => c.telefon), ['601 111 222', '+420 602 333 444', '603555666', '12345', '604 777 888', '', ''], 'telefony se ukladaji, chybejici se doplni prazdne');
  await p.click('nav button[data-tab=zasedani]');
  await p.waitForSelector('#sms-rozeslani');
  rovno(await p.$$eval('.sms-komu', (x) => x.map((e) => [e.value, e.checked])), [['doubicek', true], ['bulc', true], ['kamenova', true], ['cap', true]], 'prijemci jsou zastupitele s platnym cislem');
  ok((await text('#sms-bez')).includes('Irena Polednová') && (await text('#sms-bez')).includes('Jan Kolb'), 'zastupitele bez platneho cisla jsou vypsani');
  const cz = (s) => { const [y, m, dd] = s.split('-'); return `${+dd}. ${+m}. ${y}`; };
  const sms = await p.$eval('#sms-text', (e) => e.value);
  rovno(sms, `Zasedani ZO Ukazkova c. 5: ${cz(posun(10))} v 18:00, Obecni urad. Program: Rozpocet obce na pristi rok; Prodej pozemku; cast p. c. 12. Jakub Doubicek, starosta`, 'navrzeny text je bez diakritiky, s terminem, mistem a programem bez zahajeni');
  ok(new RegExp(`^${sms.length} znaků, ${sms.length <= 160 ? '1 zpráva' : '2 zprávy'} SMS`).test(await text('#sms-delka')), 'pocet znaku a zprav', await text('#sms-delka'));
  await p.uncheck('.sms-komu[value=cap]');
  await p.waitForFunction(() => !document.querySelector('.sms-komu[value=cap]').checked && document.querySelector('#sms-odkaz'));
  // tlacitko sestavi adresu az pri kliknuti (z vybranych cisel a prave napsaneho textu) a preda ji oknu k otevreni
  await p.evaluate(() => { window.otevrene = []; window.open = (u) => { window.otevrene.push(u); return null; }; });
  await klik('#sms-odkaz');
  const odkaz = await p.evaluate(() => window.otevrene[0] || '');
  ok(odkaz.startsWith('sms:+420601111222,+420602333444,+420603555666?body=Zasedani%20ZO'), 'odkaz pro aplikaci SMS ma cisla v mezinarodnim tvaru a text', odkaz.slice(0, 90));
  await vypln(p, '#sms-text', 'Zveme na zasedání ve středu.');
  await ulozeno(p);
  ok((await text('#sms-delka')).includes('obsahuje diakritiku') && (await data()).zasedani[0].smsText === 'Zveme na zasedání ve středu.', 'vlastni text se ulozi a diakritika se ohlasi');
  await klik('button[data-act=sms-vychozi]');
  await ulozeno(p);
  rovno([await p.$eval('#sms-text', (e) => e.value), (await data()).zasedani[0].smsText], [sms, undefined], 'navrat k navrzenemu textu');
  p.dialogy.length = 0;
  await klik('button[data-act=sms-zapsat]');
  await ulozeno(p);
  const roz = (await data()).zasedani[0].rozeslano;
  ok(p.dialogy.length === 1 && p.dialogy[0].text.includes('Aplikace SMS neodesílá'), 'zapis rozeslani se potvrzuje a rika, ze aplikace SMS neposila');
  rovno([roz.length, roz[0].datum, roz[0].komu, roz[0].info], [1, posun(0), ['Jakub Doubíček', 'Mgr. Filip Bulč', 'Ing. Justýna Kamenová'], 'SMS, zapsáno ručně'], 'rozeslani SMS je zapsane u zasedani');
  ok((await text('#roz-historie')).includes('Jakub Doubíček') && (await text('#roz-historie')).includes('SMS'), 'zapis je videt v historii rozeslani', await text('#roz-historie'));

  rovno(p.chyby.filter((c) => !/Failed to load resource|ERR_/.test(c)), [], 'zadne chyby stranky');
});
