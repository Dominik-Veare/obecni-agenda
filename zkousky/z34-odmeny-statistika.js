// Odmeny zastupitelstva: statistika a predpocet zbytku roku i pristiho roku, zmena odmeny od data ucinnosti
// s pomerovym dopoctem za mesic (1. az posledni den v mesici) a automaticke doplneni z 1. zasedani.
const { spustServer, novaData, vychozi, data, ok, rovno, stranka, zalozka, ulozeno, hlavni } = require('./spolecne');

hlavni(async () => {
  console.log('Z34 odmeny: statistika, pomerovy vypocet od ucinnosti, vyhled a 1. zasedani');
  const obec = vychozi();
  obec.zasedani = [{
    id: 'z1', cislo: 1, datum: '2026-11-09', ustavujici: true, probehlo: true,
    body: [
      { id: 'b1', nazev: 'Volba předsedy a členů výborů', usneseni: [
        { id: 'u1', navrh: 'Zastupitelstvo obce volí předsedou finančního výboru Ing. Justýna Kamenová a členy finančního výboru Irena Polednová a Vladislav Čáp.' },
      ] },
      { id: 'b2', nazev: 'Rozhodnutí o odměnách za výkon funkcí neuvolněných členů zastupitelstva', usneseni: [
        { id: 'u2', navrh: '1) Zastupitelstvo obce Ukázková stanoví odměny za výkon jednotlivých funkcí neuvolněných členů zastupitelstva obce takto: starosta 17 500 Kč, místostarosta 6 000 Kč, předseda výboru 1 440 Kč, člen výboru 960 Kč. 2) Při souběhu funkcí nejvýše 2 odměny. 3) Měsíční odměny se budou poskytovat ode dne přijetí tohoto usnesení.' },
      ] },
    ],
  }];
  await spustServer(novaData('z34', obec));
  const p = await stranka();

  await zalozka(p, 'odmeny');

  // 1) automaticke doplneni z 1. zasedani (vcetne data ucinnosti 2026-11-09 a roli ve vyborech)
  const poDoplneni = await p.evaluate(() => ({
    usneseni: db.odmeny.usneseni,
    doubicek: db.odmeny.clenove.doubicek,
    bulc: db.odmeny.clenove.bulc,
    kamenova: db.odmeny.clenove.kamenova,
    polednova: db.odmeny.clenove.polednova,
  }));
  ok(poDoplneni.usneseni.includes('9. 11. 2026'), 'usneseni se doplni z 1. zasedani', poDoplneni.usneseni);
  rovno([poDoplneni.doubicek.mesicne, poDoplneni.doubicek.od], [17500, '2026-11-09'], 'starosta ma 17 500 Kc od 9. 11. 2026');
  rovno([poDoplneni.bulc.mesicne, poDoplneni.bulc.od], [6000, '2026-11-09'], 'mistostarosta ma 6 000 Kc od 9. 11. 2026');
  rovno([poDoplneni.kamenova.mesicne, poDoplneni.kamenova.od], [1440, '2026-11-09'], 'predseda vyboru ma 1 440 Kc od 9. 11. 2026');
  rovno([poDoplneni.polednova.mesicne, poDoplneni.polednova.od], [960, '2026-11-09'], 'clen vyboru ma 960 Kc od 9. 11. 2026');

  // 2) pomerovy vypocet za listopad 2026 (9.-30. 11. = 22/30 dnu) a plny prosinec 2026
  const vyp = await p.evaluate(() => ({
    rijen: vypocetHrubeMesice(nastaveniClena('bulc'), '2026-10'),
    listopad: vypocetHrubeMesice(nastaveniClena('bulc'), '2026-11'),
    prosinec: vypocetHrubeMesice(nastaveniClena('bulc'), '2026-12'),
  }));
  rovno(vyp.rijen.hruba, 0, 'pred datem ucinnosti je odmena 0 Kc');
  rovno([vyp.listopad.hruba, vyp.listopad.pomerny], [Math.round((22 / 30) * 6000), true], 'listopad 2026 se dopocita pomerove za 22 ze 30 dnu (4 400 Kc)');
  rovno([vyp.prosinec.hruba, vyp.prosinec.pomerny], [6000, false], 'prosinec 2026 je plna mesicni odmena 6 000 Kc');

  // 3) zmena odmeny od konkretniho dne v mesici (15. 3. 2027 z 6 000 Kc na 9 000 Kc)
  await p.click('button[data-act=odm-zmena-otevrit][data-c=bulc]');
  await p.fill('#odm-zm-od', '2027-03-15');
  await p.fill('#odm-zm-castka', '9000');
  await p.fill('#odm-zm-pozn', 'navýšení od 15. 3.');
  await p.click('button[data-act=odm-zmena-ulozit][data-c=bulc]');
  await ulozeno(p);

  const brezen = await p.evaluate(() => ({
    unor: vypocetHrubeMesice(nastaveniClena('bulc'), '2027-02'),
    brezen: vypocetHrubeMesice(nastaveniClena('bulc'), '2027-03'),
    duben: vypocetHrubeMesice(nastaveniClena('bulc'), '2027-04'),
  }));
  rovno(brezen.unor.hruba, 6000, 'unor 2027 ma puvodni sazbu 6 000 Kc');
  rovno([brezen.brezen.hruba, brezen.brezen.pomerny], [Math.round((14 * 6000 + 17 * 9000) / 31), true], 'brezen 2027 se dopocita pomerove (14 dnu 6 000 Kc + 17 dnu 9 000 Kc)');
  rovno([brezen.duben.hruba, brezen.duben.pomerny], [9000, false], 'duben 2027 ma novou sazbu 9 000 Kc');

  // 4) statistika a predpocet zbytku roku 2026 i pristiho roku 2027
  const statText26 = await p.innerText('#odm-statistika');
  ok(statText26.includes('listopad 2026') && statText26.includes('poměrně') && statText26.includes('prosinec 2026') && statText26.includes('předpočet'), 'statistika roku 2026 zobrazuje pomerovy listopad a predpocet prosince');
  await p.click('button[data-act=odm-stat-tab][data-t=pristi]');
  const statText27 = await p.innerText('#odm-statistika');
  ok(statText27.includes('březen 2027') && statText27.includes('poměrně') && statText27.includes('Celkem za rok 2027'), 'vyhled na pristi rok 2027 predpocitava vsech 12 mesicu vcetne pomeroveho brezna');
  await p.click('button[data-act=odm-stat-tab][data-t=clenove]');
  const statClenove = await p.innerText('#odm-statistika');
  ok(statClenove.includes('Jakub Doubíček') && statClenove.includes('Mgr. Filip Bulč') && /hrubá 2027/i.test(statClenove), 'souhrn podle clenu srovnava rok 2026 a vyhled 2027', statClenove.slice(0, 300));

  // 5) zapis vyplaty za pomerovy mesic zapise pomerovou castku
  await p.fill('#odm-mesic', '2026-11');
  await p.click('button[data-act=odm-zapsat]');
  await ulozeno(p);
  const d = await data();
  const vBulc = d.odmeny.vyplaty.find((v) => v.clen === 'bulc' && v.mesic === '2026-11');
  ok(vBulc && vBulc.hruba === 4400 && vBulc.poznamka.includes('Poměrná odměna'), 'zapis vyplaty pouzije pomerove dopocitanou odmenu a poznamku', vBulc);
});
