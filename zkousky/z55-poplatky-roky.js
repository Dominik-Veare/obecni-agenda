// Poplatky po rocich: zmena sazby nebo poctu osob nezmeni minule roky, nedoplatky za vsechny roky, platebni vymer.
const { spustServer, novaData, vychozi, ok, rovno, stranka, zalozka, vypln, hlavni } = require('./spolecne');

hlavni(async () => {
  console.log('Z55 poplatky po rocich, nedoplatky a platebni vymer');
  const d = vychozi(), rok = new Date().getFullYear(), loni = rok - 1;
  d.obec.ucet = '19-2000145399/0800';
  const clovek = (id, jmeno, adresa, vice = {}) => ({ id, jmeno, adresa, typ: 'osoba', osob: 1, mesice: {}, osvobozen: false, duvod: '', psi: 0, psiOsvobozen: false, poznamka: '', ...vice });
  const platba = (poplatnik, r, castka, datum) => ({ id: poplatnik + r, poplatnik, rok: r, druh: 'odpady', castka, datum, zpusob: 'převodem', cislo: `${r}/00${poplatnik.slice(1)}` });
  d.poplatky = {
    odpady: { sazba: 600, splatky: ['01-01', '01-02'] }, psi: { sazba1: 70, sazba2: 100, splatnost: '01-01' },
    poplatnici: [clovek('p1', 'Jan Novák', 'Ukázková 12', { osob: 3 }), clovek('p2', 'Marie Dvořáková', 'Ukázková 15')],
    platby: [platba('p1', loni, 1800, `${loni}-01-01`), platba('p2', rok, 600, `${rok}-01-01`)],
  };
  await spustServer(novaData('z55', d));
  const p = await stranka();
  await zalozka(p, 'poplatky');
  const pr = (id, r) => p.evaluate(([i, x]) => predpis(db.poplatky.poplatnici.find((q) => q.id === i), x).odpady, [id, r]);
  rovno(await p.evaluate(() => db.poplatky.odRoku), loni, 'evidence zacina rokem nejstarsi platby');

  // 1) sazba a pocet osob od letoska
  await p.click('button[data-act=pop-panel][data-p=sazby]');
  await vypln(p, '#pop-sazby input[data-path$="odpady.sazba"]', '700');
  rovno(await pr('p1', loni), 1800, 'nova sazba nezmeni predpis za lonsky rok');
  rovno(await pr('p1', rok), 2100, 'nova sazba plati od letoska');
  rovno(await pr('p1', rok + 1), 2100, 'a plati i pro pristi rok');
  await p.click('tr[data-act=pop-vybrat][data-id=p1]');
  await vypln(p, 'aside input[data-path$=".osob"]', '2');
  rovno([await pr('p1', loni), await pr('p1', rok)].join(), '1800,1400', 'zmena poctu osob se minuleho roku nedotkne');

  // oprava v lonskem roce plati jen pro nej
  await p.click('button[data-act=pop-rok][data-o="-1"]');
  rovno(await p.inputValue('aside input[data-path$=".osob"]'), '3', 'lonsky rok ukazuje lonsky pocet osob');
  ok((await p.textContent('#pop-platnost')).includes('jen v roce ' + loni), 'panel rekne, pro ktere roky zmena plati');
  await vypln(p, 'aside input[data-path$=".osob"]', '4');
  rovno([await pr('p1', loni), await pr('p1', rok)].join(), '2400,1400', 'oprava lonskeho roku nezmeni letosni');
  await vypln(p, 'aside input[data-path$=".osob"]', '3');
  rovno(await p.evaluate(() => db.poplatky.poplatnici[0].historie.length), 1, 'opakovana oprava nezaklada dalsi zaznamy');

  // splatnost po rocich
  await p.click('button[data-act=pop-rok][data-o="1"]');
  await p.click('button[data-act=pop-rok][data-o="1"]');
  await vypln(p, '#pop-sazby input[data-pop-splatnost="psi"]', `${rok + 1}-05-15`);
  rovno(await p.evaluate((r) => [sazbyPoplatku(r).psi.splatnost, sazbyPoplatku(r + 1).psi.splatnost].join(), rok), '01-01,05-15', 'splatnost jde zmenit od pristiho roku');

  // 2) odstehovani: letos uz neplati, lonsky dluh zustane
  await p.click('button[data-act=pop-rok][data-o="-1"]');
  await p.click('tr[data-act=pop-vybrat][data-id=p2]');
  await vypln(p, 'aside input[data-path$=".do"]', String(loni));
  rovno([await pr('p2', loni), await pr('p2', rok)].join(), '600,0', 'po odstehovani se dal nepocita, minuly rok zustane');

  // 3) nedoplatky za vsechny roky
  await p.click('button[data-act=pop-modul][data-m=nedoplatky]');
  let t = await p.textContent('#ned-tab');
  ok(t.includes('Jan Novák') && t.includes('Marie Dvořáková'), 'nedoplatky ukazuji dluzniky ze vsech let');
  await p.click('button[data-act=ned-filtr][data-s="1"]');
  t = await p.textContent('#ned-tab');
  ok(!t.includes('Jan Novák') && t.includes('Marie Dvořáková'), 'filtr z minulych let nechá jen starsi dluhy');
  await p.click('tr[data-act=pop-vybrat][data-id=p2]');
  await p.click('button[data-act=ned-upominka]');
  t = await p.textContent('#doc-telo');
  ok(t.includes(`rok ${loni}`) && t.includes('§ 11c') && t.includes('dvojnásobek') && !t.includes('trojnásobek'), 'upominka cituje § 11c a dvojnasobek rozdilu');
  await p.click('button[data-act=dok-zpet]');
  const stare = await p.evaluate(() => pouceniNezaplaceni([2023]));
  ok(stare.includes('trojnásobek') && stare.includes('31. 12. 2023'), 'pro roky do 2023 zustava puvodni pravidlo');

  // 4) platebni vymer
  await p.click('button[data-act=vym-novy][data-druh=odpady]');
  await vypln(p, '#vymer input[data-path$=".zvyseni"]', '5000');
  rovno(await p.evaluate(() => db.poplatky.vymery[0].zvyseni), 1200, 'zvyseni nejde zadat vyssi nez dvojnasobek rozdilu');
  ok((await p.textContent('#vymer .hlidky')).includes('odůvodněné'), 'zvyseni bez oduvodneni aplikace hlida');
  await vypln(p, '#vymer textarea', 'Poplatnice byla upomenuta a nezaplatila.');
  await p.click('button[data-act=vym-zalozit-spis]');
  const cj = await p.evaluate(() => cisloJednaci(spisPodleId(db.poplatky.vymery[0].spis)));
  await p.click('button[data-act=vym-tisk]');
  t = await p.textContent('#doc-telo');
  ok(t.includes(cj) && t.includes('Marie Dvořáková') && t.includes('§ 11c') && t.includes('byla upomenuta') && /1.800 Kč/.test(t), 'vymer ma c. j., vyroky, oduvodneni a celkovou castku');
  await p.click('button[data-act=dok-zpet]');
  await vypln(p, '#vymer input[data-path$=".datum"]', `${rok}-01-05`);
  await vypln(p, '#vymer input[data-path$=".doruceno"]', `${rok}-01-10`);
  ok((await p.textContent('#vymer h2')).includes('splatný'), 'po doruceni bezi nahradni lhuta');

  // 5) odkaz z Prehledu
  await zalozka(p, 'prehled');
  await p.click('[data-act=pop-nedoplatky]');
  ok(await p.$('#ned-tab'), 'z Prehledu se jde dostat na nedoplatky z minulych let');
});
