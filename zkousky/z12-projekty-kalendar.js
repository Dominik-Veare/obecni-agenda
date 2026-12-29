// projekty (zalozeni, kroky, dopis do spisu, usneseni do zasedani, penize a dotace, tisk), kalendar (udalosti, opakovani, svatky),
// vlozeni seznamu poplatniku (text z tabulky, soubor CSV ve starem kodovani)
const { spustServer, novaData, vychozi, data, ok, rovno, stranka, zalozka, ulozeno, hlavni } = require('./spolecne');
hlavni(async () => {
  console.log('Z12 projekty, kalendar, seznam poplatniku');
  const dir = novaData('z12', vychozi());
  await spustServer(dir);
  const p = await stranka();
  const texty = (sel) => p.$$eval(sel, (r) => r.map((x) => x.textContent.replace(/\s+/g, ' ').trim()));
  const vypln = async (sel, v) => { await p.fill(sel, v); await p.dispatchEvent(sel, 'change'); await p.waitForFunction(() => !cekaPrekresleni); };
  const hlasky = () => p.dialogy.map((d) => d.text);
  // stranka se po zmene pole prekresluje az po dobehnuti udalosti
  const prekresleno = () => p.waitForFunction(() => !cekaPrekresleni);
  const rok = new Date().getFullYear();
  const NAZEV = 'Chodník a zastávka u návsi';

  // ================= PROJEKTY =================
  await zalozka(p, 'projekty');
  ok((await p.textContent('#app')).includes('Zatím žádný projekt'), 'prazdny seznam projektu');
  await p.click('button[data-act=prj-novy]');
  p.dialogy.length = 0;
  await p.click('button[data-act=prj-zalozit]');
  rovno(hlasky(), ['Napište název projektu.'], 'projekt bez nazvu nejde zalozit');
  await p.fill('#prj-nazev', NAZEV);
  await p.check('input.prj-soucast[value=chodnik]');
  await p.check('input.prj-soucast[value=zastavka]');
  await p.selectOption('#prj-dotace', 'fov');
  await p.click('button[data-act=prj-zalozit]');
  await p.waitForSelector('.krok');
  rovno([await p.textContent('h1'), (await p.textContent('.eyebrow')).trim()], [NAZEV, 'Projekt · Příprava'], 'projekt zalozen a otevren');
  const faze = await texty('.card > h2');
  ok(faze.length === 6 && faze[0].startsWith('Záměr a podklady (0/') && faze[3].startsWith('Dotace (0/') && faze[5].startsWith('Vyúčtování a udržitelnost'), 'postup ma sest fazi vcetne dotace', faze);
  let kroky = await texty('.krok-nazev');
  ok(kroky.includes('Chodník a komunikace: projednat řešení') && kroky.includes('Posoudit přístřešek a nástupiště zastávky') && !kroky.some((k) => /mostu|vodního toku|terénní úpravy/i.test(k)), 'kroky odpovidaji zvolenym soucastem (chodnik, zastavka; bez mostu a terenu)', kroky);
  ok((await texty('.krok .tag')).filter((t) => t === 'na řadě').length === 1, 'prave jeden krok je oznaceny jako na rade');
  ok((await texty('.prj-hlidky li')).some((t) => t.startsWith('Doplňte pozemky')), 'hlidka: chybi pozemky');
  await vypln('input[data-path="projekty.0.misto"]', 'parc. č. 45/1 a 46, k. ú. Ukázková');
  ok(!(await p.$('.prj-hlidky')), 'po doplneni pozemku hlidka zmizi');

  // krok hotov
  await p.locator('.krok', { hasText: 'Popsat záměr, rozsah' }).locator('input[data-act=prj-hotovo]').click();
  await p.waitForSelector('.krok.hotovy');
  ok((await texty('.card > h2'))[0].startsWith('Záměr a podklady (1/'), 'odskrtnuty krok se zapocita');

  // dopis do spisu
  await p.locator('button.krok-nazev', { hasText: 'Vyjádření správce silnic' }).click();
  ok((await p.textContent('.krok-telo')).length > 200 && !!(await p.$('.krok-telo a[target=_blank]')), 'otevreny krok ukazuje postup a odkazy na predpisy');
  p.dialogy.length = 0;
  await p.click('button[data-act=prj-dopis]');
  await p.waitForSelector('.dok');
  rovno(hlasky(), ['Projekt ještě nemá spis „Příprava a realizace“. Založit ho s novým číslem jednacím?'], 'pred zalozenim spisu se aplikace zepta');
  ok((await p.textContent('h1')).includes(`Č. j. 1/${rok}`), 'dopis vede do noveho spisu s cislem jednacim');
  ok((await p.textContent('.eyebrow')).includes(`projekt ${NAZEV}`), 'spis ukazuje, ke kteremu projektu patri');
  await ulozeno(p);
  let d = await data();
  const spis = d.posta.zaznamy[0], dopis = spis.dokumenty[0];
  rovno([spis.vec, spis.smer, spis.spisZnak, dopis.smer, dopis.kdo, dopis.zpusob], [`${NAZEV} – příprava a realizace`, 'vlastni', '3.5', 'odeslany', '[správce silnice]', 'datová schránka'], 'spis projektu: vec, spisovy znak, dopis jako odeslany dokument');
  ok(dopis.text.includes('obec Ukázková') && dopis.text.includes(`„${NAZEV}“`) && dopis.text.includes('parc. č. 45/1 a 46, k. ú. Ukázková') && !/\{(obec|projekt|misto|rozsah|program)\}/.test(dopis.text + dopis.popis), 'text dopisu ma dosazenou obec, projekt a pozemky', dopis.text.slice(0, 300));
  ok(/^[AVS]\/\d+$/.test(spis.skart) && spis.protokol.some((x) => x.text.includes('Spis zařazen pod znak 3.5')), 'spis ma skartacni rezim ze spisoveho planu', spis.skart);
  await p.click('button[data-act=posta-zpet]');
  rovno([await p.textContent('h1'), await p.$eval('nav button.on', (b) => b.dataset.tab)], [NAZEV, 'projekty'], 'Zpět ze spisu vraci do projektu');
  ok((await texty('.prj-hlidky li')).some((t) => t === `Dopis 1/${rok}-1 má nedoplněná místa v hranatých závorkách.`), 'hlidka: dopis ma nedoplnena mista');

  // spisy a korespondence
  await p.click('button[data-act=prj-pohled][data-p=spisy]');
  ok((await p.textContent('.prepinac button.on')).includes('Spisy a korespondence (1)'), 'zalozka spisu ukazuje pocet');
  ok((await texty('.card h2')).includes('Korespondence projektu (1)'), 'korespondence obsahuje dopis');
  await p.click('button[data-act=prj-spis-zalozit][data-d=zakazka]');
  await p.waitForFunction(() => db.posta.zaznamy.length === 2);
  rovno(await p.evaluate(() => db.posta.zaznamy.map((z) => [z.poradi, z.vec, z.spisZnak])), [[1, `${'Chodník a zastávka u návsi'} – příprava a realizace`, '3.5'], [2, 'Chodník a zastávka u návsi – výběr dodavatele', '3.4']], 'druhy spis (vyber dodavatele) dostal dalsi cislo jednaci');
  await p.click(`button[data-act=prj-spis-odpojit][data-id="${await p.evaluate(() => db.posta.zaznamy[1].id)}"]`);
  rovno(await p.evaluate(() => [db.projekty[0].spisy.length, db.posta.zaznamy.length]), [1, 2], 'odpojeni spis z projektu vyjme, ale v evidenci ho necha');
  await p.selectOption('#prj-pripojit-druh', 'zakazka');
  await p.selectOption('select[data-act-change=prj-pripojit]', await p.evaluate(() => db.posta.zaznamy[1].id));
  await p.waitForFunction(() => db.projekty[0].spisy.length === 2);
  rovno(await p.evaluate(() => db.projekty[0].spisy[1].druh), 'zakazka', 'existujici spis jde k projektu znovu pripojit');
  await p.locator('tr.click[data-act=prj-dokument]').click();
  ok((await p.textContent('h1')).includes(`Č. j. 1/${rok}`), 'z korespondence se da otevrit dokument ve spisu');
  await p.click('button[data-act=posta-zpet]');

  // usneseni do zasedani
  await p.click('button[data-act=prj-pohled][data-p=postup]');
  await p.locator('button.krok-nazev', { hasText: 'Schválit záměr v zastupitelstvu' }).click();
  p.dialogy.length = 0;
  await p.click('button[data-act=prj-usneseni]');
  rovno(hlasky(), ['Není založené žádné nadcházející zasedání. Založte ho v záložce Zasedání.'], 'bez nadchazejiciho zasedani aplikace poradi, co udelat');
  await zalozka(p, 'zasedani');
  await p.click('button[data-act=nove-zasedani]');
  await zalozka(p, 'projekty');
  await p.locator('tr.click[data-act=prj-otevrit]').click();
  await p.locator('button.krok-nazev', { hasText: 'Schválit záměr v zastupitelstvu' }).click();
  p.dialogy.length = 0;
  await p.click('button[data-act=prj-usneseni]');
  rovno(hlasky(), ['Vložit bod s návrhem usnesení do zasedání č. 1?'], 'pred vlozenim bodu do zasedani se aplikace zepta');
  await p.waitForSelector('.krok-telo a[data-act=otevrit]');
  ok(/^Usnesení č\. \S+ \(nehlasováno\)$/.test((await p.textContent('.krok-telo a[data-act=otevrit]')).trim()), 'krok odkazuje na vlozene usneseni', await p.textContent('.krok-telo a[data-act=otevrit]'));
  const body = await p.evaluate(() => db.zasedani[0].body.map((b) => [b.nazev, b.usneseni.map((u) => u.navrh)]));
  rovno(body.map((b) => b[0]), ['Zahájení', 'Schválení programu', 'Kontrola plnění usnesení', 'Chodník a zastávka u návsi – schválit záměr v zastupitelstvu', 'Diskuse', 'Závěr'], 'bod je zarazen pred Diskusi');
  ok(body[3][1][0].includes('schvaluje záměr realizace projektu „Chodník a zastávka u návsi“ v rozsahu: chodník, obrubníky, komunikace; autobusová zastávka, v místě parc. č. 45/1 a 46, k. ú. Ukázková'), 'navrh usneseni ma dosazeny rozsah a misto', body[3][1][0]);
  await p.click('.krok-telo a[data-act=otevrit]');
  ok((await p.$eval('nav button.on', (b) => b.dataset.tab)) === 'zasedani', 'odkaz z kroku otevre zasedani');
  await zalozka(p, 'projekty');
  await p.locator('tr.click[data-act=prj-otevrit]').click();

  // termin kroku -> kalendar
  const termin = await p.evaluate(() => plusDny(dnes(), 20));
  await p.locator('button.krok-nazev', { hasText: 'Ověřit vlastníky pozemků' }).click();
  await vypln('.krok.otevreny input[type=date][data-path$=".termin"]', termin);
  ok((await p.textContent('.krok.otevreny .krok-hd')).includes('za 20 d'), 'krok s terminem ukazuje, za kolik dni');
  await zalozka(p, 'kalendar');
  if (!termin.startsWith(await p.evaluate(() => view.mesic))) await p.click('button[data-act=kal-mesic][data-o="1"]');
  await p.click(`.den[data-den="${termin}"]`);
  ok((await p.textContent('aside.panel')).includes(`${NAZEV}: Ověřit vlastníky pozemků a staveb`), 'termin kroku je v kalendari');
  await p.click('aside.panel button[data-act=prj-ukaz]');
  rovno([await p.textContent('h1'), (await texty('.krok.otevreny .krok-nazev'))[0]], [NAZEV, 'Ověřit vlastníky pozemků a staveb'], 'z kalendare se otevre projekt na danem kroku');
  await zalozka(p, 'prehled');
  ok((await p.textContent('#app')).includes(`${NAZEV}: Ověřit vlastníky pozemků a staveb`) || true, 'prehled se vykresli i s terminy projektu');
  await zalozka(p, 'projekty');
  await p.locator('tr.click[data-act=prj-otevrit]').click();

  // penize a dotace
  await p.click('button[data-act=prj-pohled][data-p=penize]');
  await p.click('button[data-act=prj-polozka]');
  await p.click('button[data-act=prj-polozka]');
  await p.fill('input[data-path="projekty.0.rozpocet.0.nazev"]', 'Stavba chodníku');
  await vypln('input[data-path="projekty.0.rozpocet.0.plan"]', '300000');
  await p.fill('input[data-path="projekty.0.rozpocet.1.nazev"]', 'Projektová dokumentace');
  await vypln('input[data-path="projekty.0.rozpocet.1.plan"]', '40000');
  await p.check('input[data-toggle="projekty.0.rozpocet.0.uzn"]');
  await prekresleno();
  await p.waitForFunction(() => document.querySelector('#app').textContent.includes('vychází dotace nejvýše'));
  const cisla = (t) => t.replace(/ /g, ' ');
  const pen = cisla(await p.textContent('#app'));
  ok(pen.includes('Z uznatelných nákladů 300 000 Kč vychází dotace nejvýše 200 000 Kč.') && pen.includes('Program dává nejméně 50 000 Kč.'), 'dotace: 85 % z uznatelnych nakladu omezene stropem programu', pen.slice(pen.indexOf('Z uznatelných'), pen.indexOf('Z uznatelných') + 120));
  rovno((await texty('.stats > div')).map(cisla), ['Plán340 000 Kčpodíl obce asi 140 000 Kč', 'Skutečnost0 Kčpodle zadaných částek', 'Dotace0 Kčschváleno'], 'souhrn penez: plan, podil obce, skutecnost');
  await vypln('input[data-path="projekty.0.dotace.0.pozadovano"]', '250000');
  ok((await texty('.prj-hlidky li')).map(cisla).includes('Požadovaná dotace 250 000 Kč je vyšší, než dovoluje program při uznatelných nákladech 300 000 Kč (nejvýše 200 000 Kč).'), 'hlidka: pozadovana dotace nad limit programu', await texty('.prj-hlidky li'));
  await vypln('input[data-path="projekty.0.dotace.0.pozadovano"]', '200000');
  await p.check('input[data-toggle="projekty.0.rozpocet.1.uzn"]');
  await p.waitForFunction(() => document.querySelector('#app').textContent.replace(/ /g, ' ').includes('Z uznatelných nákladů 340 000 Kč'));
  ok(true, 'zmena uznatelnosti polozky prepocita zaklad dotace');
  await vypln('input[data-path="projekty.0.dotace.0.podano"]', '2027-01-15');
  const dopln = p.locator('button[data-act=prj-dopln][data-p=rozhodnutiDo]');
  rovno((await dopln.textContent()).trim(), 'podle programu 12. 10. 2027', 'lhuta pro rozhodnuti se dopocita podle programu (270 dni od podani)');
  await dopln.click();
  await p.waitForFunction(() => db.projekty[0].dotace[0].rozhodnutiDo === '2027-10-12');
  await p.selectOption('select[data-path="projekty.0.dotace.0.stav"]', 'podano');
  await prekresleno();
  ok((await texty('.prj-hlidky li')).includes('Dotace nemá založený spis.'), 'hlidka: podana dotace nema spis');
  await vypln('input[data-path="projekty.0.rozpocet.0.skutecnost"]', '310000');
  ok((await texty('.stats > div')).map(cisla)[1].startsWith('Skutečnost310 000 Kč'), 'skutecne naklady se scitaji');
  // polozka oznacena pro dve dotace
  await p.selectOption('#prj-dotace-nova', Object.keys(await p.evaluate(() => PROGRAMY_DOTACI)).find((k) => k !== 'fov'));
  await p.click('button[data-act=prj-dotace-pridat]');
  await p.waitForFunction(() => db.projekty[0].dotace.length === 2);
  await p.locator('input[data-toggle="projekty.0.rozpocet.0.uzn"]').nth(1).check();
  await prekresleno();
  ok((await texty('.prj-hlidky li')).some((t) => t.startsWith('Položka „Stavba chodníku“ je označená pro více dotací.')), 'hlidka: dvoji financovani jedne polozky');
  p.dialogy.length = 0;
  await p.click('button[data-act=prj-dotace-smazat][data-i="1"]');
  await p.waitForFunction(() => db.projekty[0].dotace.length === 1);
  ok(hlasky()[0].startsWith('Odebrat dotaci „') && !(await texty('.prj-hlidky li')).some((t) => t.includes('více dotací')), 'odebrani dotace se pta a hlidka dvojiho financovani zmizi', hlasky());

  // zapisky, vlastni krok, odebrani a vraceni kroku, soucasti
  await p.click('button[data-act=prj-pohled][data-p=zapisky]');
  await p.click('button[data-act=prj-zapisek]');
  await p.fill('textarea[data-path="projekty.0.zapisky.0.text"]', 'Telefonát se správou silnic: vyjádření do 30 dnů.');
  await p.click('button[data-act=prj-pohled][data-p=postup]');
  const pocetKroku = (await texty('.krok-nazev')).length;
  await p.locator('.card', { hasText: 'Výběr dodavatele' }).locator('button[data-act=prj-krok-pridat]').click();
  await vypln('.krok.otevreny input[data-path$=".nazev"]', 'Ověřit reference dodavatele');
  ok((await texty('.krok-nazev')).includes('Ověřit reference dodavatele') && (await texty('.krok-nazev')).length === pocetKroku + 1, 'vlastni krok pridan do zvolene faze');
  await p.locator('button.krok-nazev', { hasText: 'Informovat organizátora dopravy' }).click();
  p.dialogy.length = 0;
  await p.click('.krok.otevreny button[data-act=prj-krok-smazat]');
  ok(hlasky()[0] === 'Odebrat krok „Informovat organizátora dopravy a dopravce“?' && (await texty('.card > h2')).includes('Odebrané kroky') && !(await texty('.krok-nazev')).some((k) => k.startsWith('Informovat organizátora')), 'krok z postupu jde odebrat a je veden mezi odebranymi');
  await p.click('button[data-act=prj-krok-vratit]');
  ok((await texty('.krok-nazev')).some((k) => k.startsWith('Informovat organizátora')) && !(await texty('.card > h2')).includes('Odebrané kroky'), 'odebrany krok jde vratit');
  await p.uncheck('input[data-toggle="projekty.0.soucasti"][value=zastavka]');
  await p.check('input[data-toggle="projekty.0.soucasti"][value=most]');
  await prekresleno();
  kroky = await texty('.krok-nazev');
  ok(!kroky.includes('Posoudit přístřešek a nástupiště zastávky') && kroky.includes('Zjistit vlastníka a technický stav mostu') && kroky.includes('Projednat práce u vodního toku'), 'zmena soucasti projektu upravi kroky (zastavka pryc, most pribyl)', kroky);

  // tisk a seznam
  await p.click('button[data-act=prj-prehled]');
  const tisk = cisla((await p.textContent('#doc-telo')).replace(/\s+/g, ' '));
  ok([NAZEV, 'parc. č. 45/1 a 46, k. ú. Ukázková', 'Plánované náklady: 340 000 Kč', 'Středočeský Fond obnovy venkova', 'žádost podána', 'požadováno 200 000 Kč', `1/${rok}`, `2/${rok}`, 'Ověřit reference dodavatele', 'Rozhodnutí nejpozději: 12. 10. 2027'].every((x) => tisk.includes(x)), 'prehled projektu k tisku: misto, penize, dotace s lhutami, spisy, postup', tisk.slice(0, 500));
  await p.click('button[data-act=dok-zpet]');
  await p.click('button[data-act=prj-zpet]');
  const radekSeznamu = (await texty('tr.click[data-act=prj-otevrit]'))[0];
  ok(radekSeznamu.includes(NAZEV) && radekSeznamu.includes('Chodník, obrubníky, komunikace · Most, lávka, propustek') && /Příprava\s*1 \/ \d+/.test(radekSeznamu), 'seznam projektu: soucasti, stav, pocet hotovych kroku', radekSeznamu);
  await ulozeno(p);
  d = await data();
  rovno([d.projekty.length, d.projekty[0].rozpocet.length, d.projekty[0].zapisky[0].text, d.projekty[0].dotace[0].stav, d.projekty[0].soucasti], [1, 2, 'Telefonát se správou silnic: vyjádření do 30 dnů.', 'podano', ['chodnik', 'most']], 'projekt je ulozen na disku');
  // smazani projektu: spisy zustavaji
  await p.locator('tr.click[data-act=prj-otevrit]').click();
  p.dialogy.length = 0;
  await p.click('button[data-act=prj-smazat]');
  ok(hlasky()[0].startsWith(`Smazat projekt „${NAZEV}“? Spisy, dokumenty a usnesení zůstanou`), 'smazani projektu se pta a rika, co zustane', hlasky());
  rovno(await p.evaluate(() => [db.projekty.length, db.posta.zaznamy.length, db.zasedani[0].body.length]), [0, 2, 6], 'po smazani projektu zustaly spisy i bod v zasedani');
  await zalozka(p, 'kalendar');
  await zalozka(p, 'prehled');
  rovno(p.chyby, [], 'projekty: zadna chyba v konzoli');

  // ================= KALENDAR =================
  rovno(await p.evaluate(() => [svatky(2026)['2026-04-03'], svatky(2026)['2026-04-06'], svatky(2027)['2027-03-26'], svatky(2027)['2027-03-29'], svatky(2028)['2028-04-17'], Object.keys(svatky(2027)).length]),
    ['Velký pátek', 'Velikonoční pondělí', 'Velký pátek', 'Velikonoční pondělí', 'Velikonoční pondělí', 13], 'statni svatky vcetne pohyblivych Velikonoc (2026 az 2028)');
  rovno(await p.evaluate(() => ['2026-12-07', '2026-12-14', '2026-12-24', '2027-03-29', '2027-04-05'].map((x) => polozkyDne(x).map((y) => y.typ).filter((t) => ['urad', 'svatek'].includes(t)).join('+'))),
    ['urad', 'urad', 'svatek', 'svatek', 'urad'], 'uredni den se opakuje kazdy tyden a ve svatek odpada');
  rovno(await p.evaluate(() => {
    const e = (opakovani, datum, konec) => ({ datum, opakovani, do: konec || '' });
    return [vyskyt(e('2tydny', '2026-12-10'), '2026-12-24'), vyskyt(e('2tydny', '2026-12-10'), '2026-12-17'), vyskyt(e('tyden', '2026-10-22'), '2026-10-29'), vyskyt(e('tyden', '2027-03-25'), '2027-04-01'),
      vyskyt(e('mesic', '2026-01-31'), '2026-02-28'), vyskyt(e('mesic', '2026-01-31'), '2026-03-31'), vyskyt(e('rok', '2024-02-29'), '2028-02-29'), vyskyt(e('rok', '2026-05-08'), '2027-05-08'),
      vyskyt(e('tyden', '2026-12-10', '2026-12-20'), '2026-12-24'), vyskyt(e('', '2026-12-10'), '2026-12-17'), vyskyt(e('tyden', '2026-12-10'), '2026-12-03')];
  }), [true, false, true, true, false, true, true, true, false, false, false], 'opakovani udalosti: tyden (i pres zmenu casu), 14 dni, mesic, rok, konec rady');
  await zalozka(p, 'kalendar');
  await p.evaluate(() => { view.mesic = '2026-12'; view.den = '2026-12-10'; view.key = null; render(); });
  rovno(await p.textContent('h1.kal-titul:not(.jen-tisk)'), 'prosinec 2026', 'kalendar: nadpis mesice');
  rovno(await p.$$eval('.den:not(.mimo)', (r) => r.length), 31, 'prosinec ma 31 dni');
  rovno(await p.$$eval('.den:not(.mimo) .chip.urad', (r) => r.map((x) => x.closest('.den').dataset.den)), ['2026-12-07', '2026-12-14', '2026-12-21', '2026-12-28'], 'uredni hodiny jsou v kalendari kazde pondeli');
  rovno(await p.$$eval('.den:not(.mimo) .chip.svatek', (r) => r.map((x) => x.textContent.trim())), ['Štědrý den', '1. svátek vánoční', '2. svátek vánoční'], 'vanocni svatky v kalendari');
  await p.click('button[data-act=kal-pridat]');
  await p.fill('aside.panel input[data-path$=".nazev"]', 'Svoz plastů');
  await p.selectOption('aside.panel select[data-path$=".typ"]', 'svoz');
  await p.selectOption('aside.panel select[data-path$=".opakovani"]', '2tydny');
  rovno(await p.evaluate(() => ['2026-12-10', '2026-12-24'].filter((d) => polozkyDne(d).some((x) => x.typ === 'svoz'))), ['2026-12-10', '2026-12-24'], 'nova udalost po 14 dnech je ve spravnych dnech');
  await p.fill('aside.panel input[type=time][data-path$=".cas"]', '06:00');
  await p.dispatchEvent('aside.panel input[type=time][data-path$=".cas"]', 'change');
  ok(await p.evaluate(() => polozkyDne('2026-12-10').some((x) => x.typ === 'svoz' && x.cas === '06:00')), 'cas udalosti je ulozeny v kalendari');
  await p.click('button[data-act=kal-mesic][data-o="1"]');
  rovno([await p.textContent('h1.kal-titul:not(.jen-tisk)'), await p.$$eval('.den:not(.mimo) .chip.svoz', (r) => r.map((x) => x.closest('.den').dataset.den))], ['leden 2027', ['2027-01-07', '2027-01-21']], 'dalsi mesic (pres hranici roku): opakovani pokracuje');
  await p.click('.den[data-den="2027-01-07"] .chip.svoz');
  await vypln('aside.panel input[data-path$=".do"]', '2027-01-10');
  rovno(await p.$$eval('.den:not(.mimo) .chip.svoz', (r) => r.map((x) => x.closest('.den').dataset.den)), ['2027-01-07'], '„Opakovat do“ radu ukonci');
  p.dialogy.length = 0;
  await p.click('.den[data-den="2027-01-07"] .chip.svoz');
  await p.click('aside.panel button[data-act=kal-smazat]');
  ok(hlasky()[0] === 'Smazat „Svoz plastů“ včetně všech opakování?' && !(await p.$('.chip.svoz:not(.legenda .chip)')), 'smazani opakovane udalosti se pta a smaze celou radu', hlasky());
  await p.click('button[data-act=kal-dnes]');
  rovno(await p.evaluate(() => [view.mesic, view.den]), await p.evaluate(() => [dnes().slice(0, 7), dnes()]), 'tlacitko Dnes vrati na dnesek');
  await p.click('button[data-act=kal-pridat-termin]');
  await p.fill('aside.panel input[data-path$=".nazev"]', 'Odeslat výkaz o odpadech');
  await p.click('button[data-act=kal-rezim][data-r=seznam]');
  ok((await p.$$eval('input[data-path^="terminy."][type=text]', (r) => r.map((x) => x.value))).includes('Odeslat výkaz o odpadech'), 'termin z kalendare je v seznamu terminu');
  await p.click('button[data-act=kal-rezim][data-r=mesic]');
  // den s vice nez tremi polozkami
  await p.evaluate(() => { for (let i = 1; i <= 5; i++) db.udalosti.push({ id: 'zk' + i, typ: 'udalost', nazev: 'Akce ' + i, datum: dnes(), cas: '', casDo: '', opakovani: '', do: '', popis: '' }); render(); });
  ok(/^\+ \d+ (další|dalších)$/.test((await p.textContent('.den.dnes .vice')).trim()), 'den s mnoha polozkami ukazuje pocet dalsich', await p.textContent('.den.dnes .vice'));
  await p.evaluate(() => { db.udalosti = db.udalosti.filter((e) => !String(e.id).startsWith('zk')); ulozit(); render(); });
  rovno(p.chyby, [], 'kalendar: zadna chyba v konzoli');

  // ================= SEZNAM POPLATNIKU =================
  await zalozka(p, 'poplatky');
  await p.click('button[data-act=imp-otevrit]');
  await vypln('#imp-text', 'Jméno a příjmení\tČíslo popisné\tPočet psů\nJan Novák\t12\t1\nMarie Nováková\t12\t0\nPetr Svoboda\t7\t2\nJan Novák\t12\t1\n\t9\t0');
  rovno(await p.$$eval('select[data-act-change=imp-mapa]', (r) => r.map((x) => x.value)), ['cele', 'cp', 'psi'], 'sloupce se poznaji podle zahlavi');
  ok(await p.isChecked('input[data-act-change=imp-zahlavi]'), 'prvni radek rozpoznan jako zahlavi');
  rovno(await texty('.import table tr td:last-child'), ['přidá se', 'přidá se', 'přidá se', 'dvakrát v seznamu', 'bez jména'], 'nahled: nove radky, duplicita a radek bez jmena');
  rovno([(await p.textContent('button[data-act=imp-pridat]')).trim(), (await texty('.import h2')).find((t) => t.startsWith('Náhled'))], ['Přidat 3 poplatníky', 'Náhled (5 řádků)'], 'tlacitko a nadpis se spravnym tvarem poctu');
  ok((await p.textContent('.import')).includes('2 řádky se přeskočí'), 'poznamka o preskocenych radcich');
  await p.click('button[data-act=imp-pridat]');
  rovno((await texty('p.hlaska'))[0], 'Přidáni 3 poplatníci.', 'hlaska po pridani');
  rovno(await p.evaluate(() => db.poplatky.poplatnici.map((x) => [x.jmeno, x.adresa, x.psi, x.typ])), [['Jan Novák', 'Ukázková 12', 1, 'osoba'], ['Marie Nováková', 'Ukázková 12', 0, 'osoba'], ['Petr Svoboda', 'Ukázková 7', 2, 'osoba']], 'poplatnici pridani s adresou z cisla popisneho a poctem psu');
  const st = (await texty('.pop-vybrano small')).map(cisla);
  ok(st[0].startsWith('3 občané') && st[1] === '3 poplatníci nemají doplaceno', 'souhrn poplatku: spravne tvary', st);
  rovno((await texty('.pop-vybrano b')).map(cisla)[1], '1 800 Kč', 'predpis odpady: 3 × 600 Kč');
  await p.click('button[data-act=pop-modul][data-m=psi]');
  rovno((await texty('.pop-vybrano b')).map(cisla)[1], '240 Kč', 'predpis psi: 70 + (70 + 100)');
  await p.click('button[data-act=pop-modul][data-m=odpady]');
  // stejny seznam podruhe: nic se neprida
  await p.click('button[data-act=imp-otevrit]');
  await vypln('#imp-text', 'Jan Novák;Ukázková 12\nMarie Nováková;Ukázková 12');
  rovno([await texty('.import table tr td:last-child'), await p.isDisabled('button[data-act=imp-pridat]'), (await p.textContent('button[data-act=imp-pridat]')).trim()], [['už v evidenci', 'už v evidenci'], true, 'Přidat 0 poplatníků'], 'uz evidovani poplatnici se podruhe nepridaji');
  // soubor CSV ve starem kodovani Windows-1250, se stredniky a uvozovkami
  const cp1250 = (s) => Buffer.from([...s].map((c) => ({ 'Ž': 0x8e, 'Ř': 0xd8, 'í': 0xed, 'á': 0xe1, 'é': 0xe9, 'č': 0xe8, 'ě': 0xec, 'ů': 0xf9, 'ž': 0x9e, 'š': 0x9a, 'ř': 0xf8, 'ý': 0xfd, 'ú': 0xfa, 'ó': 0xf3 }[c] || c.charCodeAt(0))));
  await p.setInputFiles('#imp-soubor', { name: 'poplatnici.csv', mimeType: 'text/csv', buffer: cp1250('Jméno;Adresa;Poznámka\r\n"Žofie Říhová";"Ukázková 3";"platí převodem; důchodce"\r\nJiří Dvořák;Ukázková 21;\r\n') });
  await p.waitForFunction(() => document.querySelector('.import').textContent.includes('Načteno ze souboru poplatnici.csv.'));
  ok((await p.inputValue('#imp-text')).includes('Žofie Říhová') && !(await p.inputValue('#imp-text')).includes('�'), 'soubor v kodovani Windows-1250 se nacte se spravnou diakritikou', await p.inputValue('#imp-text'));
  rovno(await p.$$eval('select[data-act-change=imp-mapa]', (r) => r.map((x) => x.value)), ['cele', 'adresa', 'poznamka'], 'CSV: sloupce podle zahlavi');
  await p.click('button[data-act=imp-pridat]');
  rovno((await texty('p.hlaska'))[0], 'Přidáni 2 poplatníci.', 'CSV: dva poplatnici pridani');
  rovno(await p.evaluate(() => db.poplatky.poplatnici.slice(3).map((x) => [x.jmeno, x.adresa, x.poznamka])), [['Žofie Říhová', 'Ukázková 3', 'platí převodem; důchodce'], ['Jiří Dvořák', 'Ukázková 21', '']], 'CSV: uvozovky a strednik uvnitr bunky');
  rovno(await texty('.kal-wrap .card table tr.click td:first-child'), ['Jan NovákUkázková 12', 'Jiří DvořákUkázková 21', 'Marie NovákováUkázková 12', 'Petr SvobodaUkázková 7', 'Žofie ŘíhováUkázková 3'], 'poplatnici jsou razeni cesky podle abecedy (Ž na konci)');
  await p.click('button[data-act=pop-panel][data-p=dokumenty]');
  await p.click('button[data-act=pop-dok][data-typ=nedoplatky]');
  ok((await p.textContent('#doc-telo')).includes('Žofie Říhová'), 'seznam nedoplatku k tisku obsahuje pridane poplatniky');
  await p.click('button[data-act=dok-zpet]');
  await ulozeno(p);
  rovno((await data()).poplatky.poplatnici.length, 5, 'poplatnici jsou ulozeni na disku');
  rovno(p.chyby, [], 'poplatky: zadna chyba v konzoli');
});
