// Zapis a usneseni pro web: navrh osobnich udaju ke skryti, vyjimky pro zastupitele a urad, nutne potvrzeni uzivatelem.
const { spustServer, novaData, vychozi, ok, rovno, stranka, zalozka, krokZasedani, vypln, hlavni } = require('./spolecne');

hlavni(async () => {
  console.log('Z56 zapis a usneseni pro web bez osobnich udaju');
  const d = vychozi(), rok = new Date().getFullYear();
  d.poplatky = { odpady: { sazba: 600, splatky: ['03-31', '06-30'] }, psi: { sazba1: 70, sazba2: 100, splatnost: '03-31' }, platby: [],
    poplatnici: [{ id: 'p1', jmeno: 'Zmeškal Václav', adresa: 'Ukázková 12', typ: 'osoba', osob: 1, mesice: {}, psi: 0, poznamka: '' }] };
  const bod = (id, nazev, text, navrh) => ({ id, nazev, rozprava: '', usneseni: [{ id: id + 'u', nadpis: '', text, navrh, pro: 7, proti: 0, zdrzel: 0 }] });
  d.posta = { zkratka: '', zaznamy: [{ id: 's1', rok, poradi: 1, smer: 'doruceny', datum: `${rok}-01-05`, zpusob: 'pošta', odesilatel: 'Obyvatelé ulice Ke mlýnu', vec: 'Žádost', dokumenty: [], protokol: [] }] };
  d.zasedani = [{ id: 'z1', cislo: 1, datum: `${rok}-01-10`, cas: '18:00', misto: d.obec.mistoZasedani, probehlo: true, zapisHotov: true,
    zapisovatel: 'Irena Polednová', overovatel1: 'cap', overovatel2: 'kolb', pritomni: d.zastupitele.map((c) => c.id), body: [
      bod('b1', 'Prodej pozemku', 'Se žádostí přišel pan Dvořák, tel. 602 123 456, e-mail dvorak@example.cz. Václavu Zmeškalovi se to nelíbí. Pan Doubíček navrhl cenu 702 123 456 Kč. Paní Ema Růžková souhlasí.',
        'Zastupitelstvo obce Ukázková schvaluje v ulici Ke mlýnu prodej pozemku Janě Horákové, nar. 1. 2. 1980, bytem Dlouhá 5, Praha, za 10 000 Kč.'),
      bod('b2', 'Úřad', 'Obecní úřad Ukázková, č.p. 15 má e-mail urad@obec-ukazkova.example.', '')] }];
  await spustServer(novaData('z56', d));
  const p = await stranka();
  await zalozka(p, 'zasedani');
  await p.click('[data-act=otevrit][data-id=z1]');
  await krokZasedani(p, 5);
  await p.click('button[data-act=dokument][data-typ=zapis-web]');
  const navrhy = await p.evaluate(() => navrhySkryti(db.zasedani[0]).map((n) => n.text));
  rovno(navrhy, ['pan Dvořák', '602 123 456', 'dvorak@example.cz', 'Václavu Zmeškalovi', 'Janě Horákové', 'nar. 1. 2. 1980', 'bytem Dlouhá 5, Praha'], 'navrhne jmena, telefon, e-mail, datum narozeni a adresu, zastupitele a urad ne');
  let t = await p.textContent('#doc-telo');
  ok(!/Dvořák|Zmeškal|Horákov|1980|dvorak@/.test(t) && t.includes('[osobní údaj]') && t.includes('Pan Doubíček') && t.includes('Ema Růžková'), 've verzi pro web udaje nejsou, zastupitele zustali');
  ok(t.includes('702 123 456 Kč'), 'castka stejneho tvaru jako telefon zustava');
  ok(t.includes('upravená verze') && t.includes('v. r.'), 'dokument uvadi, ze jde o upravenou verzi, a ma dolozku v. r.');
  ok(!(await p.$('button[data-act=wd-dok-otevrit]')) && !(await p.$('button[data-act=dok-pdf]')), 'pred potvrzenim nejde vyvesit ani ulozit');

  // ponechat a pridat
  await p.uncheck('input[data-web-navrh="0"]');
  ok((await p.textContent('#doc-telo')).includes('pan Dvořák'), 'odskrtnuty udaj v textu zustane');
  await p.fill('#web-dalsi', 'neco co tam neni');
  await p.click('button[data-act=web-pridat]');
  ok((await p.textContent('#web-kontrola')).includes('v zápisu není'), 'na text, ktery v zapisu neni, aplikace upozorni');
  await p.fill('#web-dalsi', 'Prodej pozemku');
  await p.click('button[data-act=web-pridat]');
  ok(!(await p.textContent('#doc-telo')).includes('Prodej pozemku'), 'rucne pridany text se skryje');

  await p.check('#web-overeno');
  ok(await p.$('button[data-act=wd-dok-otevrit]') && await p.$('button[data-act=dok-pdf]'), 'po potvrzeni jde dokument vyvesit a ulozit');
  rovno(await p.$$eval('mark.web-skryto', (l) => l.length), 0, 'zvyrazneni se do vysledku nedostane');

  // usneseni ma stejny vyber a potvrzuje se zvlast
  await p.click('button[data-act=dok-zpet]');
  await krokZasedani(p, 4);
  await p.click('button[data-act=dokument][data-typ=usneseni]');
  ok((await p.textContent('#doc-telo')).includes('Horákové') && !(await p.$('button[data-act=wd-dok-otevrit]')), 'bezne usneseni ma uplne zneni a na web z nej vede jen verze pro web');
  await p.click('button[data-act=dokument][data-typ=usneseni-web]');
  t = await p.textContent('#doc-telo');
  ok(!t.includes('Horákov') && !t.includes('1980') && !(await p.$('button[data-act=wd-dok-otevrit]')), 'usneseni pro web skryva tytez udaje a potvrzuje se zvlast');

  // zmena textu zrusi potvrzeni
  await p.click('button[data-act=dok-zpet]');
  await p.evaluate(() => { db.zasedani[0].body[1].usneseni[0].text += ' Doplněno.'; ulozit(); });
  await krokZasedani(p, 5);
  await p.click('button[data-act=dokument][data-typ=zapis-web]');
  ok(!(await p.isChecked('#web-overeno')), 'po zmene zapisu se text potvrzuje znovu');
  ok((await p.evaluate(() => dokument(db.zasedani[0], 'zapis'))).includes('Horákové'), 'puvodni zapis se nemeni');
});
