// rozpocet: schvaleny rozpocet roku, rozpoctova opatreni (cislovani, vyrovnanost, rozsah svereny starostovi, zverejneni do 30 dnu), rozpocet po zmenach
const { spustServer, novaData, vychozi, data, ok, rovno, stranka, zalozka, ulozeno, prekresleno, vypln, hlavni } = require('./spolecne');

hlavni(async () => {
  console.log('Z19 rozpocet a rozpoctova opatreni');
  const pad = (n) => String(n).padStart(2, '0');
  const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const posun = (n) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return iso(d); };
  const cz = (s) => { const [y, m, d] = s.split('-'); return `${+d}. ${+m}. ${y}`; };
  const rok = new Date().getFullYear();
  const obec = vychozi();
  obec.zasedani = [{ id: 'zas1', cislo: 3, datum: posun(-12), cas: '18:00', misto: 'Obecní úřad', probehlo: true, zapisHotov: true, zverejneno: true, pritomni: obec.zastupitele.map((c) => c.id), omluveni: [],
    zapisovatel: '', overovatel1: 'cap', overovatel2: 'kolb', hoste: '', konec: '', vyhotoveno: '', soubory: [],
    body: [{ id: 'b1', nazev: 'Rozpočet', rozprava: '', usneseni: [{ id: 'u1', nadpis: '', text: '', navrh: 'Zastupitelstvo obce Ukázková schvaluje rozpočet.', pro: 7, proti: 0, zdrzel: 0 }] }] }];
  await spustServer(novaData('z19', obec));
  const p = await stranka();
  const cisty = (t) => t.replace(/ /g, ' ');
  const text = async (sel) => cisty(await p.evaluate((s) => document.querySelector(s)?.innerText || '', sel));
  const hlidky = async (sel) => (await p.evaluate((s) => [...document.querySelectorAll(s + ' ul.hlidky li')].map((li) => [li.innerText, li.classList.contains('zle')]), sel)).map(([t, z]) => [cisty(t), z]);
  const castka = (konec, kde = '#app') => `${kde} input[data-castka$=".${konec}"]`;
  const roz = async () => (await data()).rozpocet;

  // --- schvaleny rozpocet
  await zalozka(p, 'rozpocet');
  ok((await text('#karta-rozpocet')).includes(`Rozpočet na rok ${rok} zatím není zapsán`), 'rok bez rozpoctu nabidne zalozeni');
  await p.click('button[data-act=roz-zalozit]');
  await vypln(p, castka('prijmy'), '2 500 000');
  await vypln(p, castka('vydaje'), '2 700 000');
  ok((await hlidky('#karta-rozpocet')).some(([t]) => t.startsWith('Příjmy a financování se nerovnají výdajům (rozdíl -200 000 Kč)')), 'nevyrovnany rozpocet se pozna', await hlidky('#karta-rozpocet'));
  await vypln(p, castka('financovani', '#karta-rozpocet .row'), '200000');
  rovno(await hlidky('#karta-rozpocet'), [], 'schodek kryty financovanim je v poradku');
  await p.selectOption('select[data-roz-rok-usneseni]', 'u1');
  await prekresleno(p);
  await ulozeno(p);
  let r = await roz();
  rovno([r.roky[rok].prijmy, r.roky[rok].vydaje, r.roky[rok].financovani, r.roky[rok].schvaleno], [2500000, 2700000, 200000, posun(-12)], 'castky s mezerami se ulozi jako cisla, usneseni doplni den schvaleni');
  ok((await hlidky('#karta-rozpocet')).some(([t, z]) => t.includes(`zveřejněte na webu do ${cz(posun(18))}`) && t.includes('§ 11 odst. 4') && !z), 'schvaleny rozpocet: zverejnit do 30 dnu', await hlidky('#karta-rozpocet'));
  await zalozka(p, 'prehled');
  ok((await text('#app')).includes(`Schválený rozpočet ${rok}: zveřejnit na webu`), 'zverejneni rozpoctu je na Prehledu');
  await p.locator('a[data-act=roz-rok]').click();
  await p.waitForSelector('#karta-rozpocet');
  await vypln(p, '#karta-rozpocet input[data-path$=".zverejneno"]', posun(-2));
  rovno(await hlidky('#karta-rozpocet'), [], 'po zverejneni upozorneni zmizi');
  // oznameni na uredni desce
  await p.click('button[data-act=roz-oznameni]');
  await ulozeno(p);
  let deska = (await data()).deska.zaznamy;
  rovno([deska.length, deska[0].druh, deska[0].zdroj, deska[0].dni], [1, 'rozpocet', 'rozpocet:' + rok, null], 'oznameni o zverejneni rozpoctu je na uredni desce bez nejkratsi doby');
  await zalozka(p, 'rozpocet');
  ok((await text('#karta-rozpocet')).includes(`Oznámení na úřední desce od ${cz(posun(0))}`), 'rozpocet ukazuje, ze oznameni visi');

  // --- prvni opatreni: prijata dotace, schvaluje zastupitelstvo
  await p.click('button[data-act=roz-nove]');
  await p.waitForSelector('.dok.otevreny input[data-path$=".popis"]');
  ok((await hlidky('.dok.otevreny')).some(([t]) => t.startsWith('Opatření zatím není schváleno.')), 'neschvalene opatreni: vydaj nelze provest predem', await hlidky('.dok.otevreny'));
  await vypln(p, '.dok.otevreny input[data-path$=".popis"]', 'Dotace na opravu hřbitovní zdi');
  await p.fill('.dok.otevreny input[data-path$=".polozky.0.pol"]', '4116');
  await p.fill('.dok.otevreny input[data-path$=".polozky.0.text"]', 'Přijatá dotace');
  await vypln(p, castka('polozky.0.prijem', '.dok.otevreny'), '50 000');
  ok((await hlidky('.dok.otevreny')).some(([t]) => t.includes('není vyrovnané') && t.includes('+50 000 Kč') && t.includes('0 Kč')), 'opatreni jen s prijmem neni vyrovnane', await hlidky('.dok.otevreny'));
  await p.click('.dok.otevreny button[data-act=roz-polozka]');
  await p.fill('.dok.otevreny input[data-path$=".polozky.1.par"]', '3632');
  await p.fill('.dok.otevreny input[data-path$=".polozky.1.text"]', 'Oprava zdi');
  await vypln(p, castka('polozky.1.vydaj', '.dok.otevreny'), '60000');
  await vypln(p, castka('financovani', '.dok.otevreny'), '10 000,00');
  ok(!(await hlidky('.dok.otevreny')).some(([t]) => t.includes('není vyrovnané')), 'prijmy + financovani = vydaje: vyrovnane', await hlidky('.dok.otevreny'));
  await vypln(p, '.dok.otevreny input[data-path$=".datum"]', posun(-31));
  ok((await hlidky('.dok.otevreny')).some(([t, z]) => t.includes(`Zveřejněte na webu do ${cz(posun(-1))}`) && t.includes('§ 16 odst. 5') && z), 'schvalene opatreni po lhute pro zverejneni je zavazne', await hlidky('.dok.otevreny'));
  await ulozeno(p);
  r = await roz();
  rovno([r.opatreni.length, r.opatreni[0].cislo, r.opatreni[0].rok, r.opatreni[0].polozky.map((x) => [x.prijem, x.vydaj]), r.opatreni[0].financovani], [1, 1, rok, [[50000, null], [null, 60000]], 10000], 'opatreni je ulozeno s cislem 1 a castkami');
  rovno((await text('.stats')).replace(/\s+/g, ' ').match(/PO ZMĚNÁCH [\d ]+ Kč/gi), ['po změnách 2 550 000 Kč', 'po změnách 2 760 000 Kč'], 'rozpocet po zmenach zapocita schvalene opatreni');
  ok((await text('#karta-rozpocet table')).replace(/\s+/g, ' ').includes('Financování 200 000 Kč +10 000 Kč 210 000 Kč'), 'tabulka: schvaleny rozpocet, zmeny, po zmenach', await text('#karta-rozpocet table'));
  await zalozka(p, 'prehled');
  ok(/Rozpočtové opatření č\. 1\/\d+: zveřejnit na webu\s*po termínu 1 d/.test(await text('#app')), 'nezverejnene opatreni je na Prehledu jako po terminu');
  await p.evaluate((d) => { view = { tab: 'kalendar', kal: 'mesic', mesic: d.slice(0, 7), den: d }; render(); }, posun(-1));
  ok((await text('.panel')).includes(`Zveřejnit rozpočtové opatření č. 1/${rok}`), 'lhuta pro zverejneni je v kalendari');
  await p.click('.panel button[data-act=roz-otevrit]');
  await p.waitForSelector('.dok.otevreny input[data-path$=".zverejneno"]');
  await vypln(p, '.dok.otevreny input[data-path$=".zverejneno"]', posun(0));
  ok((await hlidky('.dok.otevreny')).some(([t, z]) => t.startsWith(`Zveřejněno ${cz(posun(0))}, po lhůtě 30 dnů`) && z), 'pozdni zverejneni zustane v zaznamu videt', await hlidky('.dok.otevreny'));

  // --- dokument opatreni
  await p.click('.dok.otevreny button[data-act=roz-dok]');
  let dok = (await text('#doc')).replace(/\s+/g, ' ');
  ok(dok.includes(`Rozpočtové opatření č. 1/${rok}`) && dok.includes('§ 16 zákona č. 250/2000 Sb.') && dok.includes('Dotace na opravu hřbitovní zdi') && dok.includes('+50 000') && dok.includes('+60 000') && dok.includes('Financování +10 000'), 'dokument opatreni: polozky, financovani, predpis', dok);
  ok(dok.includes(`Schválilo zastupitelstvo obce dne ${cz(posun(-31))}`) && dok.includes(`Zveřejněno způsobem umožňujícím dálkový přístup dne: ${cz(posun(0))}`), 'dokument uvadi, kdo a kdy schvalil a kdy bylo zverejneno', dok);
  await p.click('button[data-act=dok-zpet]');

  // --- druhe opatreni: presun mezi polozkami, schvaluje starosta
  await p.click('button[data-act=roz-nove]');
  await p.waitForFunction(() => db.rozpocet.opatreni.length === 2 && view.oid === db.rozpocet.opatreni[1].id);
  await vypln(p, castka('polozky.0.vydaj', '.dok.otevreny'), '-40 000');
  await p.click('.dok.otevreny button[data-act=roz-polozka]');
  await vypln(p, castka('polozky.1.vydaj', '.dok.otevreny'), '40000');
  await p.selectOption('.dok.otevreny select[data-path$=".schvalil"]', 'starosta');
  await prekresleno(p);
  ok((await hlidky('.dok.otevreny')).some(([t]) => t.startsWith('U roku není zapsáno, v jakém rozsahu smí opatření provádět starosta.')), 'bez zapsaneho rozsahu aplikace upozorni, ze schvaluje zastupitelstvo', await hlidky('.dok.otevreny'));
  ok(!(await hlidky('.dok.otevreny')).some(([t]) => t.includes('není vyrovnané')), 'presun mezi polozkami (-40 000 a +40 000) je vyrovnany');
  await vypln(p, castka('starostaLimit'), '30000');
  ok((await hlidky('.dok.otevreny')).some(([t, z]) => t.includes('přesahuje rozsah svěřený starostovi (30 000 Kč)') && z), 'opatreni nad sverenym rozsahem je zavazna chyba', await hlidky('.dok.otevreny'));
  await vypln(p, castka('starostaLimit'), '100000');
  ok(!(await hlidky('.dok.otevreny')).some(([t]) => t.includes('rozsah')), 'v ramci svereneho rozsahu bez upozorneni', await hlidky('.dok.otevreny'));
  await ulozeno(p);
  r = await roz();
  rovno([r.opatreni[1].cislo, r.opatreni[1].polozky.map((x) => x.vydaj), r.opatreni[1].schvalil, r.roky[rok].starostaLimit], [2, [-40000, 40000], 'starosta', 100000], 'druhe opatreni ma cislo 2 a zaporna castka se ulozi');
  ok((await text('.stats')).replace(/\s+/g, ' ').includes('2 760 000 Kč'), 'neschvalene opatreni se do rozpoctu po zmenach nepocita');
  await vypln(p, '.dok.otevreny input[data-path$=".datum"]', posun(-1));
  await vypln(p, '.dok.otevreny input[data-path$=".naVedomi"]', posun(0));
  await p.click('.dok.otevreny button[data-act=roz-dok]');
  dok = (await text('#doc')).replace(/\s+/g, ' ');
  ok(dok.includes(`Schválil starosta obce v rozsahu svěřeném zastupitelstvem dne ${cz(posun(-1))}; zastupitelstvo vzalo opatření na vědomí dne ${cz(posun(0))}`) && dok.includes('-40 000'), 'dokument opatreni starosty', dok);
  await p.click('button[data-act=dok-zpet]');
  await p.click('button[data-act=roz-prehled-dok]');
  dok = (await text('#doc')).replace(/\s+/g, ' ');
  ok(dok.includes(`Rozpočet obce a rozpočtová opatření ${rok}`) && dok.includes('Výdaje 2 700 000 Kč +60 000 Kč 2 760 000 Kč') && dok.includes(`1/${rok}`) && dok.includes(`2/${rok}`) && dok.includes(`usnesením č. 1 ze dne ${cz(posun(-12))}`), 'prehled roku: rozpocet po zmenach a seznam opatreni', dok);
  await p.click('button[data-act=dok-zpet]');

  // --- dalsi rok prevezme rozsah svereny starostovi; smazani opatreni cisla nemeni
  await p.click(`button[data-act=roz-rok][data-r="${rok + 1}"]`);
  ok((await text('h1')).includes(String(rok + 1)) && (await text('#karta-rozpocet')).includes('zatím není zapsán'), 'dalsi rok je prazdny');
  await p.click('button[data-act=roz-zalozit]');
  await ulozeno(p);
  rovno((await roz()).roky[rok + 1].starostaLimit, 100000, 'novy rok prevezme rozsah svereny starostovi');
  await p.click(`button[data-act=roz-rok][data-r="${rok}"]`);
  await p.click('.dok button[data-act=roz-upravit]');
  p.dialogy.length = 0;
  await p.click('.dok.otevreny button[data-act=roz-smazat]');
  await ulozeno(p);
  r = await roz();
  ok(p.dialogy[0].text.startsWith(`Smazat rozpočtové opatření č. 1/${rok}?`), 'smazani opatreni se pta', p.dialogy[0]?.text);
  rovno(r.opatreni.map((o) => o.cislo), [2], 'cislo zbyleho opatreni se nemeni');
  await p.click('button[data-act=roz-nove]');
  await ulozeno(p);
  rovno((await roz()).opatreni.map((o) => o.cislo), [2, 3], 'nove opatreni pokracuje za nejvyssim cislem');
  rovno(p.chyby, [], 'bez chyb v konzoli');
});
