// Jednoduchy modul Program v editaci zasedani/zapisu: pridani, odebrani, posouvani bodu, podbodu a usneseni.
const { spustServer, novaData, vychozi, data, ok, rovno, stranka, zalozka, ulozeno, vypln, hlavni, krokZasedani, bodZasedani } = require('./spolecne');

hlavni(async () => {
  console.log('Z35 modul Program v editaci zasedani');
  const obec = vychozi();
  obec.zasedani = [{
    id: 'z1', cislo: 3, datum: '2026-12-20', cas: '18:00', konec: '', misto: 'OÚ Ukázková',
    pritomni: ['doubicek', 'bulc', 'kamenova', 'polednova'], omluveni: [],
    zapisovatel: 'Mgr. Filip Bulč', overovatel1: 'kamenova', overovatel2: 'polednova',
    soubory: [],
    body: [
      { id: 'b1', nazev: 'Zahájení', rozprava: 'Starosta zahájil zasedání.', usneseni: [] },
      { id: 'b2', nazev: 'Rozpočet 2027', rozprava: '', usneseni: [] },
      { id: 'b3', nazev: 'Závěr', rozprava: '', usneseni: [] },
    ],
  }];
  await spustServer(novaData('z35', obec));
  const p = await stranka();

  await zalozka(p, 'zasedani');
  await p.click('tr[data-act=otevrit]');
  await krokZasedani(p, 0);
  await p.click('button[data-act=program-otevrit]');
  await p.waitForSelector('#prog-seznam');

  const nazvyBodu = () => p.$$eval('.prog-bod-hlava input', (els) => els.map((e) => e.value));
  rovno(await nazvyBodu(), ['Zahájení', 'Rozpočet 2027', 'Závěr'], 'modul Program zobrazi vsechny body v poradi');
  ok((await p.innerText('#prog-seznam')).includes('má text v zápisu'), 'u bodu s rozpravou je nenapadne upozorneni, ze ma text v zapisu');

  // pridani noveho bodu pres rychly vstup + Enter
  await p.fill('#prog-novy-nazev', 'Diskuse');
  await p.press('#prog-novy-nazev', 'Enter');
  await ulozeno(p);
  rovno(await nazvyBodu(), ['Zahájení', 'Rozpočet 2027', 'Závěr', 'Diskuse'], 'Enter prida novy bod programu');

  // posun bodu Diskuse nahoru pred Zaver
  await p.click('.prog-bod[data-prog-bod="3"] button[data-act=bod-nahoru]');
  await ulozeno(p);
  rovno(await nazvyBodu(), ['Zahájení', 'Rozpočet 2027', 'Diskuse', 'Závěr'], 'bod jde snadno posunout nahoru');

  // pridani podbodu a usneseni k bodu Rozpocet 2027 (index 1)
  await p.click('.prog-bod[data-prog-bod="1"] button[data-act=prog-pridat-podbod]');
  await vypln(p, '.prog-bod[data-prog-bod="1"] .prog-pod input', 'Rozpočtový výhled');
  await p.click('.prog-bod[data-prog-bod="1"] button[data-act=prog-pridat-usneseni]');
  await vypln(p, '.prog-bod[data-prog-bod="1"] .prog-pod textarea', 'Zastupitelstvo obce Ukázková schvaluje rozpočet na rok 2027.');
  await ulozeno(p);

  const stitky = await p.$$eval('.prog-bod[data-prog-bod="1"] .prog-pod .tag', (els) => els.map((e) => e.textContent.trim()));
  rovno(stitky, ['podbod', 'usnesení č. 1'], 'podbod a usneseni maji rozlisene stitky a cislo usneseni');

  // posun usneseni nahoru pred podbod
  await p.click('.prog-bod[data-prog-bod="1"] .prog-pod:nth-child(2) button[data-act=pod-nahoru]');
  await ulozeno(p);
  const stitkyPo = await p.$$eval('.prog-bod[data-prog-bod="1"] .prog-pod .tag', (els) => els.map((e) => e.textContent.trim()));
  rovno(stitkyPo, ['usnesení č. 1', 'podbod'], 'podbody a usneseni jdou posouvat mezi sebou');

  // prevod podbodu na usneseni
  await p.click('.prog-bod[data-prog-bod="1"] .prog-pod:nth-child(2) button[data-act=prog-na-usneseni]');
  await ulozeno(p);
  const stitkyPrevod = await p.$$eval('.prog-bod[data-prog-bod="1"] .prog-pod .tag', (els) => els.map((e) => e.textContent.trim()));
  rovno(stitkyPrevod, ['usnesení č. 1', 'usnesení č. 2'], 'podbod jde jednim kliknutim zmenit na usneseni');

  // odebrani bodu Diskuse (index 2)
  await p.click('.prog-bod[data-prog-bod="2"] button[data-act=bod-smazat]');
  await ulozeno(p);
  rovno(await nazvyBodu(), ['Zahájení', 'Rozpočet 2027', 'Závěr'], 'bod jde jednim kliknutim odebrat');

  // navrat zpet do detailu zasedani zachova vsechny zmeny i puvodni text rozpravy
  await p.click('button[data-act=program-zavrit]');
  await p.waitForSelector('button[data-act=zas-krok]');
  // v editaci zapisu jsou rozlisena tlacitka + Podbod a + Usneseni
  await bodZasedani(p, 0);
  await p.click('button[data-act=pod-pridat][data-i="0"]');
  await ulozeno(p);
  ok(await p.evaluate(() => { const el = document.querySelectorAll('.bod')[0]?.querySelector('.podbod'); return el && el.textContent.includes('podbod') && !el.querySelector('textarea[data-path$=".navrh"]'); }), 'v editaci zapisu + Podbod prida cisty podbod bez pole navrhu usneseni');
  await p.click('button[data-act=usn-pridat][data-i="0"]');
  await ulozeno(p);
  ok(await p.evaluate(() => { const els = document.querySelectorAll('.bod')[0]?.querySelectorAll('.podbod') || []; const u = els[1]; return u && u.textContent.includes('usnesení č.') && !!u.querySelector('textarea[data-path$=".navrh"]'); }), 'v editaci zapisu + Usneseni prida rovnou usneseni s polem navrhu a hlasovanim');
  const d = await data();
  rovno(d.zasedani[0].body.map((b) => b.nazev), ['Zahájení', 'Rozpočet 2027', 'Závěr'], 'zmeny v programu jsou ulozene v zasedani');
  rovno(d.zasedani[0].body[0].rozprava, 'Starosta zahájil zasedání.', 'puvodni text rozpravy zustal nedotceny');
  rovno(d.zasedani[0].body[1].usneseni.length, 2, 'pridane podbody a usneseni jsou ulozene v bodu');
});
