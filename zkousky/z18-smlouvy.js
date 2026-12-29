// smlouvy a majetek: zamer podle § 39, rozhodnuti, dolozka, konec smlouvy, vypoved, platby, verejnopravni smlouva o dotaci
const { spustServer, novaData, vychozi, data, ok, rovno, stranka, zalozka, ulozeno, prekresleno, vypln, hlavni } = require('./spolecne');

hlavni(async () => {
  console.log('Z18 smlouvy a majetek');
  const pad = (n) => String(n).padStart(2, '0');
  const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const posun = (n) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return iso(d); };
  const cz = (s) => { const [y, m, d] = s.split('-'); return `${+d}. ${+m}. ${y}`; };
  const rok = new Date().getFullYear();
  const obec = vychozi();
  obec.zasedani = [{ id: 'zas1', cislo: 3, datum: posun(-3), cas: '18:00', misto: 'Obecní úřad', probehlo: true, zapisHotov: true, zverejneno: true, pritomni: obec.zastupitele.map((c) => c.id), omluveni: [],
    zapisovatel: '', overovatel1: 'cap', overovatel2: 'kolb', hoste: '', konec: '', vyhotoveno: '', soubory: [],
    body: [{ id: 'b1', nazev: 'Pronájem louky', rozprava: '', usneseni: [{ id: 'u1', nadpis: '', text: '', navrh: 'Zastupitelstvo obce Ukázková schvaluje pronájem louky.', pro: 7, proti: 0, zdrzel: 0 }] }] }];
  await spustServer(novaData('z18', obec));
  const p = await stranka();
  const smlouvy = async () => (await data()).smlouvy.zaznamy;
  const hlidky = () => p.evaluate(() => [...document.querySelectorAll('.dok.otevreny ul.hlidky li')].map((li) => li.innerText.replace(/ /g, ' ')));
  const zavazne = () => p.evaluate(() => [...document.querySelectorAll('.dok.otevreny ul.hlidky li.zle')].map((li) => li.innerText.replace(/ /g, ' ')));
  const pole = (konec) => `.dok.otevreny [data-path$=".${konec}"]`;
  const naPrehledu = async (vzor) => { await zalozka(p, 'prehled'); return p.evaluate((v) => new RegExp(v).test(document.querySelector('#app').innerText.replace(/ /g, ' ')), vzor); };

  // --- majetek a nova smlouva k nemovitosti
  await zalozka(p, 'smlouvy');
  ok((await p.textContent('#app')).includes('Zatím žádná smlouva'), 'prazdna evidence smluv se vykresli');
  await p.click('button[data-act=sml-pohled][data-p=majetek]');
  await p.click('button[data-act=maj-novy]');
  await vypln(p, pole('nazev'), 'Louka za hřištěm');
  await vypln(p, pole('druh'), 'trvalý travní porost');
  await vypln(p, pole('parcela'), '123/4');
  await vypln(p, pole('ku'), 'Ukázková');
  await vypln(p, pole('vymera'), '1500');
  await vypln(p, pole('lv'), '10001');
  await ulozeno(p);
  rovno((await data()).majetek.zaznamy.map((m) => [m.nazev, m.parcela, m.ku, m.vymera, m.lv]), [['Louka za hřištěm', '123/4', 'Ukázková', 1500, '10001']], 'nemovitost je v evidenci majetku');
  await p.click('.dok.otevreny button[data-act=sml-nova]');
  await p.waitForSelector(pole('strana'));
  let s = (await smlouvy())[0] || await p.evaluate(() => db.smlouvy.zaznamy[0]);
  rovno([s.druh, s.zamerTreba, s.cislo, !!s.majetek], ['najem', true, `1/${rok}`, true], 'nova smlouva: najem, zamer potreba, evidencni cislo v rade roku, nemovitost predvyplnena');
  ok((await hlidky()).some((h) => h.startsWith('Před rozhodnutím zveřejněte záměr na úřední desce nejméně na 15 dnů')), 'bez zameru aplikace pripomina zverejneni pred rozhodnutim', await hlidky());
  await vypln(p, pole('strana'), 'Jan Novák');
  await vypln(p, pole('predmet'), 'louka k sečení');

  // --- zamer na uredni desce a rozhodnuti
  await p.click('.dok.otevreny button[data-act=sml-zamer-vyvesit]');
  await ulozeno(p);
  let deska = (await data()).deska.zaznamy;
  rovno([deska.length, deska[0].druh, deska[0].dni, deska[0].vyveseno, deska[0].zdroj.startsWith('smlouva:')], [1, 'zamer', 15, posun(0), true], 'zamer je zapsan na uredni desce s dobou 15 dnu');
  ok(deska[0].nazev.includes('pronajmout') && deska[0].nazev.includes('parc. č. 123/4'), 'nazev zameru rika, co a jak obec zamysli', deska[0].nazev);
  ok((await hlidky()).includes(`Záměr visí od ${cz(posun(0))}. Rozhodnout lze nejdříve ${cz(posun(16))}.`), 'aplikace rekne, kdy nejdriv lze rozhodnout', await hlidky());
  // vyber usneseni doplni den rozhodnuti; ten je driv, nez zamer visel 15 dnu
  await p.selectOption(pole('usneseni'), 'u1');
  await prekresleno(p);
  await ulozeno(p);
  rovno((await smlouvy())[0].schvaleno, posun(-3), 'vyber usneseni doplni den rozhodnuti podle zasedani');
  ok((await zavazne()).some((h) => h.includes('dřív než záměr visel 15 dnů') && h.includes('§ 39 odst. 1')), 'rozhodnuti pred uplynutim 15 dnu je oznaceno jako zavazna chyba', await hlidky());
  // zamer ve skutecnosti visel dost dlouho i elektronicky
  await p.evaluate(() => { db.deska.zaznamy[0].vyveseno = plusDny(dnes(), -30); db.deska.zaznamy[0].elektronicky = true; ulozit(); render(); });
  rovno(await zavazne(), [], 'kdyz zamer visel 15 dnu pred rozhodnutim, zadna zavazna chyba');
  // dokument zameru a dolozka
  await p.click('.dok.otevreny button[data-act=sml-zamer-dok]');
  let text = await p.evaluate(() => document.querySelector('#doc').innerText.replace(/\s+/g, ' '));
  ok(text.includes('Záměr obce') && text.includes('§ 39 odst. 1 zákona č. 128/2000 Sb.') && text.includes('pronajmout') && text.includes('trvalý travní porost parc. č. 123/4 v katastrálním území Ukázková o výměře 1 500 m² zapsanou na listu vlastnictví č. 10001'),
    'text zameru oznacuje nemovitost udaji z katastru', text);
  ok(text.includes(`Vyvěšeno na úřední desce a zveřejněno způsobem umožňujícím dálkový přístup dne: ${cz(posun(-30))}`), 'zamer nese den vyveseni z uredni desky');
  await p.click('button[data-act=dok-zpet]');
  await vypln(p, pole('uzavreno'), posun(0));
  ok((await hlidky()).some((h) => h.includes('doložkou') && h.includes('§ 41')), 'po uzavreni se pripomina dolozka podle § 41', await hlidky());
  await p.click('.dok.otevreny button[data-act=sml-dolozka-dok]');
  text = await p.evaluate(() => document.querySelector('#doc').innerText.replace(/\s+/g, ' '));
  ok(text.includes('Doložka') && text.includes('§ 41 zákona č. 128/2000 Sb.') && text.includes(`usnesením zastupitelstva obce č. 1 ze dne ${cz(posun(-3))}`) && text.includes(`od ${cz(posun(-30))}`), 'dolozka uvadi zverejneni zameru a usneseni', text);
  await p.click('button[data-act=dok-zpet]');
  await p.check(pole('dolozka'));
  await prekresleno(p);
  rovno(await hlidky(), [], 'smlouva se zamerem, rozhodnutim a dolozkou nema zadne upozorneni');

  // --- platby
  await vypln(p, pole('castka'), '1200');
  await p.selectOption(pole('perioda'), 'rocne');
  await prekresleno(p);
  await vypln(p, pole('platba'), posun(5));
  ok((await hlidky()).includes(`Obec má dostat 1 200 Kč do ${cz(posun(5))}.`), 'blizici se platba je v upozornenich', await hlidky());
  await ulozeno(p);
  ok(await naPrehledu('Smlouva „Nájem – Jan Novák“: přijmout 1 200 Kč'), 'platba je na Prehledu');
  await p.evaluate((d) => { view = { tab: 'kalendar', kal: 'mesic', mesic: d.slice(0, 7), den: d }; render(); }, posun(5));
  ok(await p.evaluate(() => document.querySelector('.panel').innerText.replace(/ /g, ' ').includes('Přijmout 1 200 Kč: „Nájem – Jan Novák“')), 'a v kalendari');
  await p.click('.panel button[data-act=sml-otevrit]');
  await p.waitForSelector('.dok.otevreny button[data-act=sml-zaplaceno]');
  ok(true, 'z kalendare se otevre spravna smlouva');
  const dalsi = await p.evaluate((d) => plusMesice(d, 12), posun(5));
  await p.click('.dok.otevreny button[data-act=sml-zaplaceno]');
  await ulozeno(p);
  rovno((await smlouvy())[0].platba, dalsi, 'po prijeti platby se splatnost posune o rok');
  ok(await p.evaluate(() => /Opakované platby ročně\s*1 200 Kč/i.test(document.querySelector('.stats').innerText.replace(/ /g, ' '))), 'souhrn pocita rocni prijem ze smluv');

  // --- konec smlouvy a vypoved
  await vypln(p, pole('do'), posun(60));
  ok(await p.evaluate(() => /končí za 60 d/.test(document.querySelector('.dok.otevreny .dok-hd').innerText)), 'stav ukazuje, za kolik dni smlouva konci');
  ok((await hlidky()).some((h) => h.startsWith(`Smlouva končí ${cz(posun(60))}.`) && h.includes('nová smlouva potřebuje nový záměr')), 'konec smlouvy je v upozornenich vcetne noveho zameru', await hlidky());
  await vypln(p, pole('vypoved'), '1');
  await p.check(pole('obnova'));
  await prekresleno(p);
  const vypoved = await p.evaluate((d) => plusMesice(d, -1), posun(60));
  ok((await hlidky()).includes(`Smlouva se sama prodlužuje. Nemá-li pokračovat, je třeba ji vypovědět nejpozději ${cz(vypoved)}.`), 'u smlouvy s automatickym prodlouzenim se hlida posledni den pro vypoved', await hlidky());
  await ulozeno(p);
  ok(await naPrehledu(`Smlouva „Nájem – Jan Novák“ končí ${cz(posun(60)).replace(/\./g, '\\.')}`), 'konec smlouvy je na Prehledu');
  await p.evaluate((d) => { view = { tab: 'kalendar', kal: 'mesic', mesic: d.slice(0, 7), den: d }; render(); }, vypoved);
  ok(await p.evaluate(() => document.querySelector('.panel').innerText.includes('Poslední den pro výpověď smlouvy „Nájem – Jan Novák“')), 'posledni den pro vypoved je v kalendari');

  // --- jiny druh: zamer se nepredvyplni; dotace nad 50 000 Kc se zverejnuje
  await zalozka(p, 'smlouvy');
  await p.click('button[data-act=sml-nova]');
  await p.waitForSelector(pole('strana'));
  await p.selectOption('.dok.otevreny select[data-sml-druh]', 'dotace');
  await prekresleno(p);
  await vypln(p, pole('strana'), 'SDH Ukázková');
  await vypln(p, pole('castka'), '60000');
  await vypln(p, pole('uzavreno'), posun(-40));
  await ulozeno(p);
  s = (await smlouvy())[1];
  rovno([s.druh, s.zamerTreba, s.cislo], ['dotace', false, `2/${rok}`], 'u dotace se zamer nepredvyplni, cislo pokracuje v rade');
  ok((await zavazne()).some((h) => h.includes(`zveřejněte na úřední desce do ${cz(posun(-10))}`) && h.includes('§ 10d')), 'verejnopravni smlouva nad 50 000 Kc: zverejneni do 30 dnu, po lhute zavazne', await hlidky());
  ok(await naPrehledu('Smlouvu „Veřejnoprávní smlouva o dotaci \\(obec poskytuje\\) – SDH Ukázková“ zveřejnit na úřední desce'), 'zverejneni smlouvy je na Prehledu');
  await p.locator('a[data-act=sml-otevrit]', { hasText: 'zveřejnit na úřední desce' }).click();
  await p.waitForSelector('.dok.otevreny button[data-act=sml-vp-vyvesit]');
  await p.click('.dok.otevreny button[data-act=sml-vp-vyvesit]');
  await ulozeno(p);
  deska = (await data()).deska.zaznamy;
  rovno([deska.length, deska[1].druh, deska[1].dni], [2, 'vp-smlouva', 1095], 'zverejneni smlouvy je na uredni desce nejmene na 3 roky');
  rovno(await hlidky(), [], 'po zverejneni upozorneni zmizi');

  // --- rozhodnuto bez zameru
  await p.click('button[data-act=sml-nova]');
  await p.waitForSelector(pole('strana'));
  await vypln(p, pole('nazev'), 'Pacht pole');
  await vypln(p, pole('uzavreno'), posun(-2));
  ok((await zavazne()).some((h) => h.startsWith('V evidenci úřední desky chybí záměr.')), 'uzavrena smlouva bez zameru je zavazna chyba', await hlidky());
  await ulozeno(p);
  ok(await naPrehledu('Smlouva „Pacht pole“: chybí záměr na úřední desce'), 'chybejici zamer je na Prehledu');
  // zamer neni potreba (napr. hrobove misto): po vypnuti upozorneni zmizi
  await p.locator('a[data-act=sml-otevrit]', { hasText: 'chybí záměr' }).click();
  await p.waitForSelector(pole('zamerTreba'));
  await p.uncheck(pole('zamerTreba'));
  await prekresleno(p);
  rovno(await hlidky(), [], 'kdyz zamer potreba neni, aplikace ho nevyzaduje');

  // --- ukonceni, prehled k tisku, smazani nemovitosti
  await vypln(p, pole('ukonceno'), posun(0));
  await ulozeno(p);
  ok(await p.evaluate(() => /ukončena/.test(document.querySelector('.dok.otevreny .dok-hd').innerText)), 'prave upravovana smlouva zustane po ukonceni otevrena');
  rovno(await p.evaluate(() => [...document.querySelectorAll('.prepinac button')].map((b) => b.innerText)), ['Platné (2)', 'Ukončené (1)', 'Majetek (1)'], 'ukoncena smlouva se presune mezi ukoncene');
  await p.click('button[data-act=sml-prehled-dok]');
  text = await p.evaluate(() => document.querySelector('#doc').innerText.replace(/\s+/g, ' '));
  ok(text.includes('Přehled platných smluv') && text.includes('Jan Novák') && text.includes('SDH Ukázková') && !text.includes('Pacht pole'), 'prehled k tisku obsahuje jen platne smlouvy', text);
  await p.click('button[data-act=dok-zpet]');
  await p.click('button[data-act=sml-pohled][data-p=majetek]');
  ok(await p.evaluate(() => /1 smlouva/.test(document.querySelector('.dok .dok-hd').innerText)), 'u nemovitosti je videt pocet platnych smluv');
  await p.click('.dok button[data-act=maj-upravit]');
  p.dialogy.length = 0;
  await p.click('.dok.otevreny button[data-act=maj-smazat]');
  await ulozeno(p);
  ok(p.dialogy[0].text.includes('Je uvedena u 1 smlouvy'), 'smazani nemovitosti upozorni na smlouvy, ktere se ji tykaji', p.dialogy[0]?.text);
  const po = await data();
  rovno([po.majetek.zaznamy.length, po.smlouvy.zaznamy.length, po.smlouvy.zaznamy[0].majetek, po.smlouvy.zaznamy[0].predmet], [0, 3, '', 'louka k sečení'], 'smlouvy zustanou, jen bez odkazu na nemovitost');
  rovno(p.chyby, [], 'bez chyb v konzoli');
});
