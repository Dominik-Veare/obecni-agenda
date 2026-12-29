// zasedani, dokumenty, razeni ukolu a terminu, poplatky, kalendar s lhutou projektu
const { spustServer, novaData, vychozi, data, ok, rovno, stranka, zalozka, ulozeno, hlavni, krokZasedani, bodZasedani } = require('./spolecne');
hlavni(async () => {
  console.log('Z2 zasedani, dokumenty, poplatky, kalendar');
  const d = vychozi();
  const vsichni = d.zastupitele.map((c) => c.id);
  const usn = (id, ukol, termin, dalsi = {}) => ({ id, nadpis: '', text: '', navrh: `Zastupitelstvo obce Ukázková ukládá ${ukol}.`, pro: 7, proti: 0, zdrzel: 0, ukol, ukolKomu: 'starosta', ukolTermin: termin, ...dalsi });
  d.zasedani = [{ id: 'zas1', cislo: 5, datum: '2026-12-15', cas: '18:00', misto: 'Obecní úřad Ukázková', probehlo: true, zapisHotov: false, zverejneno: false,
    pritomni: vsichni, omluveni: [], zapisovatel: 'Irena Polednová', overovatel1: 'cap', overovatel2: 'kolb', hoste: '', konec: '19:30', vyhotoveno: '', soubory: [],
    body: [{ id: 'b1', nazev: 'Zahájení', rozprava: '', usneseni: [] },
      { id: 'b2', nazev: 'Úkoly', rozprava: 'Probrány úkoly.', usneseni: [usn('uA', 'Úkol A', '2026-12-20'), usn('uB', 'Úkol B', '2026-12-10', { splneno: false }), usn('uC', 'Úkol C', '2026-12-05', { splneno: true }), usn('uD', 'Úkol D', '')] },
      { id: 'b3', nazev: 'Závěr', rozprava: '', usneseni: [] }] }];
  d.terminy.push({ id: 'x1', nazev: 'Bez pole hotovo', datum: '2026-01-05', popis: '' }, { id: 'x2', nazev: 'Hotový starý', datum: '2025-01-01', popis: '', hotovo: true });
  d.projekty = [{ id: 'pr1', nazev: 'Zastávka "U Lípy" & spol.', soucasti: ['zastavka'], popis: '', misto: '', stav: 'priprava', zalozeno: '2026-11-01', spisy: [], dotace: [], rozpocet: [], zapisky: [],
    kroky: [{ id: 'k1', kod: 'vlastni-x', faze: 'priprava', nazev: 'Krok s "uvozovkami" <b>', termin: '2026-12-18', hotovo: '', poznamka: '', podbod: '' }] }];
  await spustServer(novaData('z2', d));
  const p = await stranka();

  // --- ukoly: nesplnene podle terminu, splnene az na konci
  await zalozka(p, 'usneseni');
  await p.click('button[data-act=uv][data-v=ukoly]');
  const ukoly = await p.$$eval('.card table tr td:first-child', (b) => b.map((x) => x.textContent.trim()));
  rovno(ukoly, ['Úkol B', 'Úkol A', 'Úkol D', 'Úkol C'], 'ukoly: nesplnene podle terminu, bez terminu potom, splneny posledni');
  // odskrtnuti ukolu ho presune na konec
  await p.check('input[data-path="zasedani.0.body.1.usneseni.1.splneno"]');
  await p.waitForTimeout(150);
  rovno(await p.$$eval('.card table tr td:first-child', (b) => b.map((x) => x.textContent.trim())), ['Úkol A', 'Úkol D', 'Úkol C', 'Úkol B'].sort((a, b) => 0) && ['Úkol A', 'Úkol D', 'Úkol B', 'Úkol C'].slice(0, 2).concat(['Úkol C', 'Úkol B']), 'po splneni ukolu B: A, D a splnene C (5. 12.), B (10. 12.)');

  // --- terminy: hotove na konci i kdyz pole hotovo v datech chybi
  await zalozka(p, 'kalendar');
  await p.click('button[data-act=kal-rezim][data-r=seznam]');
  const terminy = await p.$$eval('input[data-path$=".nazev"]', (b) => b.map((x) => x.value));
  rovno(terminy[0], 'Bez pole hotovo', 'termin bez pole hotovo se radi podle data mezi nehotove');
  rovno(terminy[terminy.length - 1], 'Hotový starý', 'hotovy termin je posledni, i kdyz je nejstarsi');

  // --- kalendar: lhuta projektu se znaky " & < v nazvu jde vybrat
  await p.click('button[data-act=kal-rezim][data-r=mesic]');
  await p.evaluate(() => { view.mesic = '2026-12'; view.den = null; view.key = null; render(); });   // zkouska nesmi zaviset na tom, ktery mesic prave je
  await p.click('.den[data-den="2026-12-18"] button.chip');
  const otevrene = await p.$$eval('.polozka.otevrena b', (b) => b.map((x) => x.textContent));
  rovno(otevrene, ['Zastávka "U Lípy" & spol.: Krok s "uvozovkami" <b>'], 'lhuta projektu se zvlastnimi znaky se po kliknuti oznaci jako vybrana');
  ok(await p.isVisible('button[data-act=prj-ukaz]'), 'u lhuty projektu je tlacitko Otevrit projekt');

  // --- dokumenty zasedani
  await zalozka(p, 'zasedani');
  await p.click('tr[data-act=otevrit]');
  await krokZasedani(p, 1);
  await p.click('button[data-act=dokument][data-typ=pozvanka]');
  let text = await p.innerText('#doc-telo');
  ok(text.includes('V Ukázkové dne ........'), 'pozvanka: datace „V Ukázkové dne“ (6. pad)', text.slice(-200));
  ok(!text.includes('V Ukázková dne'), 'pozvanka: uz ne „V Ukázková dne“');
  await p.check('#dok-vr');
  text = await p.innerText('#doc-telo');
  const dnes = new Date(); const dnesCz = `${dnes.getDate()}. ${dnes.getMonth() + 1}. ${dnes.getFullYear()}`;
  ok(text.includes(`V Ukázkové dne ${dnesCz}`), 'verze pro uredni desku doplni datum do datace', text.slice(-220));
  ok(text.includes('Jakub Doubíček v. r.'), 'verze pro uredni desku ma dolozku v. r.');
  await p.click('button[data-act=dok-zpet]');

  await krokZasedani(p, 4);
  await p.click('button[data-act=dokument][data-typ=usneseni]');
  const podpisy = await p.$$eval('#doc-telo .podpisy > div', (b) => b.map((x) => x.innerText.replace(/\s+/g, ' ').trim()));
  rovno(podpisy, ['Vladislav Čáp ověřovatel', 'Jakub Doubíček starosta obce'], 'vypis usneseni: podpisy bez zdvojeneho slova');
  ok((await p.innerText('#doc-telo')).includes('Usnesení č. 1'), 'vypis usneseni obsahuje usneseni č. 1');
  await p.click('button[data-act=dok-zpet]');

  await krokZasedani(p, 4);
  await p.click('button[data-act=dokument][data-typ=zapis]');
  text = await p.innerText('#doc-telo');
  ok(/Přítomni:\s*Jakub Doubíček, Mgr\. Filip Bulč/.test(text) && text.includes('Usnesení č. 1 bylo schváleno.') && text.includes('bylo zasedání ukončeno v 19.30 hod.'), 'zapis: ucast, usneseni a automaticky zaver');
  ok(text.includes('Ze 7 členů zastupitelstva obce je přítomno 7 členů') && text.includes('Ověřovateli zápisu byli určeni Vladislav Čáp a Jan Kolb'), 'zapis: automaticke zahajeni s overovateli');
  // tvary podle poctu pritomnych a poctu clenu zastupitelstva
  const vety = await p.evaluate(() => {
    const z = JSON.parse(JSON.stringify(db.zasedani.find((x) => x.body.length && (x.body[0].nazev || '').toLowerCase().startsWith('zahájení'))));
    z.body[0].rozprava = ''; z.body[0].usneseni = [];
    delete z.clenove;   // bez ulozeneho slozeni plati soucasne zastupitelstvo
    const veta = (n) => { z.pritomni = db.zastupitele.slice(0, n).map((c) => c.id); return automatickyText(z, z.body[0], 0).replace(/<[^>]+>/g, '').split(',')[0]; };
    const puvodni = db.zastupitele;
    const v = [veta(1), veta(3), veta(4), veta(5)];
    db.zastupitele = puvodni.slice(0, 5); v.push(veta(3));
    // devet clenu s ruznymi id: pritomni se pocitaji podle slozeni zastupitelstva, dvojite id by se pocitalo dvakrat
    db.zastupitele = [...puvodni, { id: 'osmy', jmeno: 'Osmý Člen', funkce: '' }, { id: 'devaty', jmeno: 'Devátý Člen', funkce: '' }]; v.push(veta(5));
    // zasedani s ulozenym slozenim se zmenou zastupitelstva nemeni
    z.clenove = puvodni.slice(0, 5).map((c) => ({ id: c.id, jmeno: c.jmeno, funkce: c.funkce })); db.zastupitele = puvodni; v.push(veta(3)); delete z.clenove;
    z.datum = dnes();
    const slovo = (n) => { z.pritomni = puvodni.slice(0, n).map((c) => c.id); return vychoziSlovo(z, z.body[0], 0).split('\n')[2].split(' zastupitelstva')[0]; };
    v.push(slovo(4), slovo(6), slovo(0));
    return v;
  });
  rovno(vety, ['Ze 7 členů zastupitelstva obce je přítomen 1 člen', 'Ze 7 členů zastupitelstva obce jsou přítomni 3 členové', 'Ze 7 členů zastupitelstva obce jsou přítomni 4 členové', 'Ze 7 členů zastupitelstva obce je přítomno 5 členů',
    'Z 5 členů zastupitelstva obce jsou přítomni 3 členové', 'Z 9 členů zastupitelstva obce je přítomno 5 členů', 'Z 5 členů zastupitelstva obce jsou přítomni 3 členové',
    'Podle prezenční listiny jsou přítomni 4 členové', 'Podle prezenční listiny je přítomno 6 členů', 'Podle prezenční listiny je přítomno …… členů'], 'zapis a slovo predsedajiciho: spravne tvary podle poctu (je pritomen 1 clen, jsou pritomni 4 clenove, je pritomno 5 clenu; ze 7, z 5)');
  rovno(await p.evaluate(() => [kolik(1, 'zprávu', 'zprávy', 'zpráv'), kolik(2, 'zprávu', 'zprávy', 'zpráv'), kolik(4, 'zprávu', 'zprávy', 'zpráv'), kolik(5, 'zprávu', 'zprávy', 'zpráv'), kolik(0, 'zprávu', 'zprávy', 'zpráv'), kolik(21, 'zprávu', 'zprávy', 'zpráv'), [3, 4, 5, 7, 9, 11, 13, 15].map(zCisla).join('|')]),
    ['1 zprávu', '2 zprávy', '4 zprávy', '5 zpráv', '0 zpráv', '21 zpráv', 'ze 3|ze 4|z 5|ze 7|z 9|z 11|ze 13|z 15'], 'pomucka pro tvary podle poctu');
  await p.click('button[data-act=dok-zpet]');

  // jina obec bez vyplneneho 6. padu: pouzije se nazev, jak je
  await zalozka(p, 'obec');
  await p.fill('input[data-path="obec.nazevLokal"]', '');
  await zalozka(p, 'zasedani');
  await p.click('tr[data-act=otevrit]');
  await krokZasedani(p, 1);
  await p.click('button[data-act=dokument][data-typ=pozvanka]');
  ok((await p.innerText('#doc-telo')).includes('V Ukázková dne'), 'bez vyplneneho 6. padu se pouzije nazev obce');
  await p.click('button[data-act=dok-zpet]');
  await zalozka(p, 'obec');
  await p.fill('input[data-path="obec.nazevLokal"]', 'Ukázkové');

  // --- poplatky
  await zalozka(p, 'poplatky');
  await p.click('button[data-act=pop-pridat]');
  await p.fill('input[data-path="poplatky.poplatnici.0.jmeno"]', 'Zkušební Poplatník');
  const rok = new Date().getFullYear();
  const mesice = `input[data-path="poplatky.poplatnici.0.mesice.${rok}"]`;
  await p.fill(mesice, '15');
  rovno(await p.inputValue(mesice), '12', 'mesice: 15 se pri psani zmeni na 12');
  await p.dispatchEvent(mesice, 'change');
  ok((await p.innerText('aside.panel')).includes('Předpis 600 Kč'), 'predpis za 12 mesicu je 600 Kč');
  await p.fill(mesice, '6'); await p.dispatchEvent(mesice, 'change');
  ok((await p.innerText('aside.panel')).includes('Předpis 300 Kč'), 'predpis za 6 mesicu je 300 Kč');
  // starsi data s hodnotou nad 12 (pred opravou sla ulozit)
  await p.evaluate((r) => { db.poplatky.poplatnici[0].mesice[r] = 15; render(); }, rok);
  ok((await p.innerText('aside.panel')).includes('Předpis 600 Kč'), 'starsi ulozena hodnota 15 mesicu se pocita jako 12 (600 Kč, ne 750 Kč)');
  await p.evaluate((r) => { db.poplatky.poplatnici[0].mesice[r] = 12; render(); }, rok);

  const zapis = async (castka) => { await p.fill('#pl-castka', String(castka)); await p.click('button[data-act=pop-platba]'); await p.waitForTimeout(80); };
  const doklady = () => p.$$eval('aside.panel ul.list li .muted', (b) => b.map((x) => /doklad (\S+)/.exec(x.textContent)[1]));
  await zapis(100); await zapis(100);
  rovno(await doklady(), [`${rok}/001`, `${rok}/002`], 'dve platby maji doklady 001 a 002');
  await p.click('aside.panel ul.list li:first-child button[data-act=pop-platba-smazat]');
  await p.waitForTimeout(80);
  await zapis(100);
  rovno(await doklady(), [`${rok}/002`, `${rok}/003`], 'po smazani platby 001 dostane dalsi platba cislo 003 (zadne cislo dvakrat)');
  await p.fill('#pl-castka', '0'); p.dialogy.length = 0;
  await p.click('button[data-act=pop-platba]');
  ok(p.dialogy.some((x) => /Zadejte částku/.test(x.text)), 'nulova castka se nezapise');
  await p.click('aside.panel ul.list li:first-child button[data-act=pop-potvrzeni]');
  text = await p.innerText('#doc-telo');
  ok(text.includes(`č. ${rok}/002`) && text.includes('Zkušební Poplatník') && text.includes('100 Kč'), 'potvrzeni o uhrade ma cislo, jmeno a castku');
  await p.click('button[data-act=dok-zpet]');
  await p.click('button[data-act=pop-panel][data-p=dokumenty]');
  await p.click('button[data-act=pop-dok][data-typ=oznameni]');
  ok((await p.innerText('#doc-telo')).includes('V Ukázkové dne'), 'oznameni o poplatcich: datace v 6. padu');
  await p.click('button[data-act=dok-zpet]');
  await ulozeno(p);
  const ul = await data();
  rovno(ul.poplatky.platby.map((x) => x.cislo), [`${rok}/002`, `${rok}/003`], 'platby jsou ulozene na disku');
  rovno(p.chyby, [], 'zadne chyby v konzoli');
});
