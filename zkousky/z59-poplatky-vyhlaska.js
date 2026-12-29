// Poplatky podle vyhlasky kazde obce: ktere poplatky obec vybira, splatky, ulevy, sazby psu, poplatek podle mnozstvi odpadu,
// dalsi mistni poplatky a texty dokumentu, ktere z nastaveni vychazeji. Ukazkova musi zustat, jak byla.
const { spustServer, novaData, vychozi, data, ok, rovno, stranka, zalozka, vypln, ulozeno, hlavni } = require('./spolecne');

hlavni(async () => {
  console.log('Z59 poplatky podle vyhlasky obce');
  const rok = new Date().getFullYear();
  await spustServer(novaData('z59', false));
  let p = await stranka();
  const text = (sel) => p.evaluate((s) => document.querySelector(s)?.innerText.replace(/\u00a0/g, ' ') || '', sel);
  const oznameni = (r = rok) => p.evaluate((x) => { const e = document.createElement('div'); e.innerHTML = dokumentPoplatky('oznameni', x); return e.textContent.replace(/\u00a0/g, ' '); }, r);
  const pr = (id, r = rok) => p.evaluate(([i, x]) => { const v = predpis(db.poplatky.poplatnici.find((q) => q.id === i), x); return [v.odpady, v.psi]; }, [id, r]);
  await zalozka(p, 'poplatky');

  // --- nova obec: aplikace rekne, co chybi, a nic z Ukazkove nepredvyplni
  ok((await text('#pop-sazby-chybi')).includes('číslo vyhlášky'), 'nova obec dostane upozorneni, ze ma sazby nastavit podle sve vyhlasky');
  rovno(await p.evaluate(() => /čl\. 7|čl\. 4/.test(dokumentProhlaseniOsvobozeni(null, view.rok))), false, 'formular osvobozeni nenese clanky cizi vyhlasky');

  // --- sazba, jedina splatka, ulevy
  await p.click('#pop-sazby-chybi button');
  await vypln(p, '#pop-sazby input[data-path$="odpady.sazba"]', '900');
  await vypln(p, '#pop-sazby input[data-path$="odpady.ozv"]', '4/2025');
  await vypln(p, '#pop-sazby input[data-path$="odpady.clOsvobozeni"]', 'čl. 6');
  await vypln(p, '#pop-sazby input[data-path$="odpady.ohlaseniDnu"]', '30');
  await p.click('button[data-act=pop-splatka-ubrat]');
  await vypln(p, 'input[data-pop-splatnost="odpady.0"]', `${rok}-05-31`);
  rovno(await p.locator('input[data-pop-splatnost^="odpady"]').count(), 1, 'poplatek jde mit splatny najednou');
  for (const [nazev, typ, hodnota] of [['děti do 6 let', 'osvobozeni'], ['osoby nad 70 let', 'kc', '300'], ['studenti', 'procenta', '50']]) {
    await p.click('button[data-act=pop-uleva-pridat]');
    const i = await p.locator('#pop-ulevy .row').count() - 1;
    await vypln(p, `input[data-path$="ulevy.${i}.nazev"]`, nazev);
    await p.selectOption(`select[data-path$="ulevy.${i}.typ"]`, typ);
    if (hodnota) await vypln(p, `input[data-path$="ulevy.${i}.hodnota"]`, hodnota);
  }
  await p.evaluate((r) => { const c = (id, jmeno, v) => db.poplatky.poplatnici.push({ id, jmeno, adresa: '7', typ: 'osoba', osob: 1, mesice: {}, osvobozen: false, duvod: '', psi: 0, psiOsvobozen: false, poznamka: '', historie: [], ...v }); db.poplatky.odRoku = r - 1; c('a', 'Adam Pět', { osob: 5 }); c('b', 'Bára Psová', { psi: 2 }); ulozit(); render(); }, rok);
  await p.click('tr[data-act=pop-vybrat][data-id=a]');
  for (const i of [0, 1, 2]) await vypln(p, `#pop-ulevy-osob label:nth-of-type(${i + 1}) input`, '1');
  rovno((await pr('a'))[0], 900 * 2 + 0 + 600 + 450, 'ulevy se odectou podle poctu osob');
  rovno((await pr('a', rok - 1))[0], 4500, 'ulevy zapsane letos nezmeni minuly rok');
  rovno(await p.evaluate((r) => [`${r}-05-31`, `${r}-06-01`].map((d) => splatnoKeDni(db.poplatky.poplatnici[0], r, 'odpady', d)), rok), [0, 2850], 'cely poplatek je splatny po jedinem terminu');
  let t = await oznameni();
  ok(t.includes(`splatný nejpozději do 31. 5. ${rok}.`) && !t.includes('splátkách') && t.includes('děti do 6 let (osvobození), osoby nad 70 let (úleva 300 Kč), studenti (úleva 50 %)') && t.includes('č. 4/2025') && t.includes('do 30 dnů u odpadů a 15 dnů u psů'), 'oznameni prevezme splatnost, ulevy, vyhlasku i lhutu', t);
  ok((await p.evaluate(() => dokumentProhlaseniOsvobozeni(null, view.rok))).includes('čl. 6 OZV č. 4/2025'), 'formular osvobozeni cituje clanek zadany obci');

  // --- vic splatek
  await p.click('button[data-act=pop-splatka-pridat]'); await p.click('button[data-act=pop-splatka-pridat]');
  rovno(await p.evaluate((r) => [terminyPoplatku(r, 'odpady').length, splatnoKeDni(db.poplatky.poplatnici[0], r, 'odpady', `${r}-06-15`)], rok), [3, 950], 'tri splatky delí poplatek na tretiny');
  ok((await oznameni()).includes('ve třech stejných splátkách'), 'pocet splatek je v oznameni slovy');

  // --- psi: sazba pro skupinu drzitelu, mesice, vypnuti od pristiho roku
  await vypln(p, '#pop-sazby input[data-path$="psi.sazba1"]', '200');
  await vypln(p, '#pop-sazby input[data-path$="psi.sazba2"]', '300');
  await p.click('button[data-act=pop-psi-skupina-pridat]');
  await vypln(p, 'input[data-path$="skupiny.0.nazev"]', 'držitel nad 65 let');
  await vypln(p, 'input[data-path$="skupiny.0.sazba1"]', '60');
  await vypln(p, 'input[data-path$="skupiny.0.sazba2"]', '90');
  rovno((await pr('b'))[1], 500, 'zakladni sazba za dva psy');
  await p.click('tr[data-act=pop-vybrat][data-id=b]');
  await p.selectOption('aside select[data-path$=".psiSazba"]', { index: 1 });
  rovno((await pr('b'))[1], 150, 'drzitel ma sazbu sve skupiny');
  await vypln(p, `aside input[data-path$=".psiMesice.${rok}"]`, '6');
  rovno((await pr('b'))[1], 75, 'za cast roku se plati pomerna cast');
  await p.click('button[data-act=pop-rok][data-o="1"]');
  await p.click('#pop-sazby input[data-path$="psi.vybira"]');
  await p.waitForSelector('button[data-act=pop-modul][data-m=psi]', { state: 'detached', timeout: 5000 }).catch(() => {});
  rovno([(await pr('b', rok))[1], (await pr('b', rok + 1))[1], await p.locator('button[data-act=pop-modul][data-m=psi]').count()], [75, 0, 0], 'zruseny poplatek ze psu zmizi jen od roku, kdy skoncil');
  ok(!(await oznameni(rok + 1)).includes('psů') && (await oznameni(rok)).includes('držitel nad 65 let'), 'oznameni uvadi jen poplatky, ktere obec vybira');

  // --- poplatek podle mnozstvi odpadu, splatny v nasledujicim roce
  await p.selectOption('#pop-sazby select[data-path$="odpady.druh"]', 'odkladani');
  await vypln(p, '#pop-sazby input[data-path$="odpady.sazba"]', '0.55');
  await p.click('#pop-sazby input[data-path$="odpady.pristiRok"]');
  await p.click('tr[data-act=pop-vybrat][data-id=a]');
  await vypln(p, 'aside input[data-path$=".zaklad"]', '1441');
  rovno([(await pr('a', rok + 1))[0], (await pr('a', rok))[0]], [793, 2850], 'poplatek podle litru se zaokrouhli nahoru, letosek zustane za osoby');
  rovno(await p.evaluate((r) => terminyPoplatku(r + 1, 'odpady')[0].slice(0, 4), rok), String(rok + 2), 'splatnost je az v dalsim roce');
  t = await oznameni(rok + 1);
  ok(t.includes('Poplatek za odkládání komunálního odpadu z nemovité věci') && t.includes('za litr odpadu') && !t.includes('přihlášená v obci'), 'oznameni odpovida druhu poplatku', t);
  await p.click('button[data-act=pop-rok][data-o="-1"]');

  // --- dalsi mistni poplatky: predpis, platba, doklad, nedoplatek
  rovno(await p.locator('button[data-act=pop-modul][data-m=dalsi]').count(), 0, 'zalozka Ostatni se bez dalsich poplatku neukazuje');
  await p.click('input[data-pop-dalsi=prostranstvi]');
  await vypln(p, 'input[data-path="poplatky.dalsi.prostranstvi.ozv"]', '5/2025');
  await p.click('button[data-act=pop-modul][data-m=dalsi]');
  const predepis = async (jmeno, castka, den) => { await p.click('button[data-act=pred-novy]'); await p.selectOption('#pred-kdo', ''); await p.fill('#pred-jmeno', jmeno); await p.fill('#pred-castka', castka); await p.fill('#pred-splatnost', den); await p.fill('#pred-popis', 'stánek na pouti'); await p.click('button[data-act=pred-zapsat]'); };
  await predepis('Stánkař s. r. o.', '400', `${rok}-01-01`);
  rovno(await p.evaluate((r) => { const q = db.poplatky.poplatnici.at(-1), x = predpis(q, r); return [q.typ, x.odpady, x.prostranstvi, x.celkem, dluhyPoplatnika(q).map((d) => d.celkem)]; }, rok), ['zadny', 0, 400, 400, [400]], 'predepsany poplatek je dluh, odpady se stankari nepocitaji');
  await p.click('button[data-act=pop-radek]'); await p.fill('#pr-castka', '150'); await p.click('button[data-act=pop-radek-zapsat]:not([data-paragon])');
  ok(/150 Kč[\s\S]*250 Kč/.test(await text('#pred-tab')), 'platba se zapise k predpisu', await text('#pred-tab'));
  rovno(await p.evaluate(() => { const x = db.poplatky.platby.at(-1); return [x.druh, dokumentPotvrzeni(x).includes('užívání veřejného prostranství'), dokumentPotvrzeni(x).includes('OZV č. 5/2025')]; }), ['prostranstvi', true, true], 'doklad nese spravny poplatek a vyhlasku');
  t = await p.evaluate((r) => dokumentUpominky([db.poplatky.poplatnici.at(-1)], r), rok);
  ok(t.includes('Poplatek za užívání veřejného prostranství') && t.includes(`1. 1. ${rok}`), 'upominka zna i dalsi poplatek');
  await p.click('button[data-act=pop-modul][data-m=nedoplatky]');
  await p.click('tr[data-act=pop-vybrat]:has-text("Stánkař")');
  await p.click('button[data-act=vym-novy][data-druh=prostranstvi]');
  ok(await p.evaluate(() => /místního poplatku za užívání veřejného prostranství/.test(dokumentVymer(db.poplatky.vymery[0])) && dokumentVymer(db.poplatky.vymery[0]).includes(`do 1. 1. ${view.rok}`)), 'platebni vymer jde vydat i na dalsi poplatek');
  await ulozeno(p);
  rovno((await data()).poplatky.predpisy.length, 1, 'predpis je v datech');
  for (const m of ['odpady', 'psi', 'dalsi', 'nedoplatky']) await p.evaluate((x) => { view = { tab: 'poplatky', popModul: x, rok: letosPop(), popPanel: 'sazby' }; render(); }, m);
  await zalozka(p, 'kalendar');
  rovno(p.chyby, [], 'bez chyb na strance');

  // --- variabilni symbol: vlastni cislo poplatnika misto cisla popisneho
  await p.evaluate(() => { view = { tab: 'poplatky', popModul: 'odpady', rok: letosPop(), popPanel: 'sazby' }; db.obec.ucet = '19-2000145399/0800'; db.poplatky.poplatnici[1].vs = '10002'; render(); });
  await p.selectOption('#pop-vs select', 'rucne');
  await vypln(p, 'input[data-path="obec.ucet"]', '19-2000145399/0800');
  rovno(await p.evaluate(() => db.poplatky.poplatnici.map(vsPoplatnika)), ['', '10002', ''], 'bez vychoziho symbolu plati jen zapsany');
  await p.evaluate(() => { db.poplatky.vsPredcisli = '1'; });
  await p.selectOption('#pop-vs select', 'cislo');
  rovno(await p.evaluate(() => db.poplatky.poplatnici.map((q) => [vsPoplatnika(q), q.vsCislo])), [['10001', '10001'], ['10002', '10003'], ['10004', '10004']], 'kazdy dostane vlastni cislo, zapsany symbol ma prednost a cisla se neopakuji');
  rovno(await p.evaluate((r) => window.poplatkyOnline.sparuj([{ datum: `${r}-05-01`, castka: 100, vs: '0000010001', text: '' }], r)[0].rozdeleni.map((x) => x.p.id), rok), ['a'], 'platba se sparuje podle prideleneho cisla');
  t = await oznameni();
  ok(t.includes('symbol, který vám sdělil obecní úřad') && !t.includes('číslo popisné'), 'oznameni nerika, ze symbolem je cislo popisne', t);
  await p.evaluate(() => { const n = db.poplatky; n.poplatnici.pop(); n.poplatnici.push({ ...structuredClone(n.poplatnici[0]), id: 'novy', vsCislo: '' }); ulozit(); });
  rovno(await p.evaluate(() => db.poplatky.poplatnici.at(-1).vsCislo), '10005', 'cislo smazaneho poplatnika se nepouzije znovu');

  // --- co je jen pro Ukázkovou, se jine obci nenabizi
  const jenProfil = () => p.evaluate(() => [programyDotaci().some(([k]) => k === 'fov'), maWebDesku(), JSON.stringify(dosadObec(NAVODY)).includes('Fond obnovy venkova nad')]);
  rovno(await p.evaluate(() => { db.obec.kraj = 'Středočeský kraj'; return db.obec.kraj; }).then(jenProfil), [false, false, false], 'krajsky dotacni program ani web v Galileu se jine obci nenabizi');
  await zalozka(p, 'deska');
  rovno(await p.locator('[data-act=wd-panel]').count(), 0, 'uredni deska jine obce nema tlacitko Web obce');
  rovno(p.chyby, [], 'bez chyb na strance ani po zmene symbolu');

  // --- Ukazkova: nic se nezmenilo a nic se po uzivateli nechce
  await spustServer(novaData('z59-ukazkova', vychozi()));
  p = await stranka();
  await zalozka(p, 'poplatky');
  rovno(await p.evaluate(() => [db.poplatky.odpady.sazba, db.poplatky.odpady.splatky, db.poplatky.odpady.ozv, db.poplatky.psi.ozv, db.poplatky.odpady.vybira, !!document.querySelector('#pop-sazby-chybi'), document.querySelectorAll('[data-act=pop-modul]').length]),
    [600, ['03-31', '06-30'], '2/2021', '3/2019', undefined, false, 3], 'Ukazkova ma dal sve sazby, splatky a vyhlasky');
  rovno([...(await jenProfil()), await p.evaluate(() => vsPoplatnika({ adresa: 'Ukázková 19/2' }))], [true, true, true, '19'], 'Ukazkove zustava dotacni program, web i cislo popisne jako symbol');
  ok(await p.evaluate(() => { const d = dokumentProhlaseniOsvobozeni(null, view.rok); return d.includes('(čl. 7 OZV č. 2/2021 a § 10g zákona č. 565/1990 Sb.)') && d.includes('podle čl. 4 a čl. 7 odst. 2 OZV č. 2/2021'); }), 'formular osvobozeni Ukazkove cituje jeji clanky');
  t = await oznameni();
  ok(t.includes(`Poplatek je splatný ve dvou stejných splátkách, a to nejpozději do 31. 3. ${rok} a do 30. 6. ${rok}.`) && !/Úlevy a osvobození podle|Obec vybírá také|Jiné sazby/.test(t), 'oznameni Ukazkove ma puvodni zneni', t);
});
