// volby jako druh projektu: harmonogram pocitany od prvniho dne voleb, kroky podle druhu voleb, kalendar, spis, starsi projekty beze zmeny
const { spustServer, novaData, vychozi, data, ok, rovno, stranka, zalozka, ulozeno, prekresleno, vypln, hlavni } = require('./spolecne');

hlavni(async () => {
  console.log('Z20 volby jako sablona harmonogramu');
  const pad = (n) => String(n).padStart(2, '0');
  const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const posun = (n, od) => { const d = od ? new Date(od + 'T12:00:00') : new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return iso(d); };
  const cz = (s) => { const [y, m, d] = s.split('-'); return `${+d}. ${+m}. ${y}`; };
  const obec = vychozi();
  // starsi projekt bez typu (verze 1.6): musi zustat stavebnim projektem se stejnymi kroky
  obec.projekty = [{ id: 'pr1', nazev: 'Oprava návsi', soucasti: ['chodnik'], popis: '', misto: 'parc. č. 1', stav: 'priprava', zalozeno: '2026-11-01', spisy: [], dotace: [], rozpocet: [], zapisky: [],
    kroky: [{ id: 'k1', kod: 'rozsah', faze: 'zamer', nazev: 'Popsat záměr', termin: '2026-12-30', hotovo: '2026-11-05', poznamka: 'hotovo s projektantem', podbod: '' }] }];
  await spustServer(novaData('z20', obec));
  const p = await stranka();
  const projekty = async () => (await data()).projekty;
  const nazvy = () => p.evaluate(() => [...document.querySelectorAll('.krok-nazev')].map((x) => x.innerText));
  const den = posun(100), den2 = posun(107);

  // --- starsi projekt
  await zalozka(p, 'projekty');
  await p.locator('tr.click[data-act=prj-otevrit]').click();
  ok((await nazvy()).includes('Ověřit vlastníky pozemků a staveb') && !(await nazvy()).some((n) => n.includes('komise')), 'starsi projekt bez druhu zustava stavebnim projektem');
  ok(await p.evaluate(() => !document.querySelector('input[data-prj-den]') && document.querySelector('#app').innerText.includes('Místo, pozemky')), 'stavebni projekt nema den voleb');
  await p.click('button[data-act=prj-zpet]');

  // --- zalozeni voleb
  await p.click('button[data-act=prj-novy]');
  ok(await p.evaluate(() => document.querySelector('#prj-den').closest('label').hidden && !document.querySelector('#prj-dotace').closest('label').hidden), 'novy projekt: vychozi druh je stavba, pole pro volby jsou skryta');
  await p.selectOption('#prj-typ', 'volby');
  ok(await p.evaluate(() => !document.querySelector('#prj-den').closest('label').hidden && document.querySelector('#prj-dotace').closest('label').hidden
    && [...document.querySelectorAll('.prj-jen:not([hidden]) .prj-soucast')].map((x) => x.value).join() === 'obce,senat,snemovna,kraje,prezident,ep'), 'po volbe druhu Volby se nabidne den voleb a druhy voleb');
  await p.fill('#prj-nazev', 'Volby do zastupitelstva obce');
  await p.fill('#prj-den', den);
  await p.check('.prj-jen:not([hidden]) .prj-soucast[value=obce]');
  await p.click('button[data-act=prj-zalozit]');
  await ulozeno(p);
  let v = (await projekty())[1];
  rovno([v.typ, v.den, v.soucasti, v.denPouzity], ['volby', den, ['obce'], den], 'projekt voleb je zalozen se dnem a druhem voleb');
  const termin = (kod) => v.kroky.find((k) => k.kod === kod)?.termin;
  rovno([termin('v-pocet-clenu'), termin('v-prvni-zasedani'), termin('v-oznameni'), termin('v-listky'), termin('v-hlasovani'), termin('v-odmeny'), termin('v-ustavujici')],
    [posun(-85, den), posun(-21, den), posun(-15, den), posun(-3, den), den, posun(30, den), ''], 'terminy kroku se predvyplni od prvniho dne voleb; krok bez lhuty zustane bez terminu');
  ok(v.kroky.every((k) => k.kod.startsWith('v-')), 'projekt voleb nema stavebni kroky');
  let n = await nazvy();
  ok(n.includes('Stanovit počet členů zastupitelstva na další volební období') && n.includes('Svolat ustavující zasedání nového zastupitelstva') && !n.some((x) => x.includes('Senátu') || x.includes('voličské průkazy')), 'ukazuji se kroky pro volby do zastupitelstva obce, ne pro jine volby', n);
  rovno(await p.evaluate(() => [...document.querySelectorAll('.card > h2')].map((h) => h.innerText.replace(/\s*\(.*/, '').toUpperCase())), ['PŘÍPRAVA', 'OKRSKOVÁ VOLEBNÍ KOMISE', 'VOLIČI A HLASOVACÍ LÍSTKY', 'HLASOVÁNÍ', 'PO VOLBÁCH'], 'postup ma faze voleb');
  ok(await p.evaluate(() => document.querySelector('#app').innerText.includes('každý je třeba ověřit podle harmonogramu úkolů a lhůt, který pro dané volby vydává Ministerstvo vnitra')), 'postup upozornuje, ze lhuty je treba overit');
  ok(await p.evaluate(() => /Volby · Příprava · za 100 dnů/i.test(document.querySelector('.eyebrow').innerText)), 'hlavicka ukazuje, za kolik dni volby jsou', await p.textContent('.eyebrow'));

  // --- krok: predvyplneny termin, vlastni zmena, navrat
  await p.locator('button.krok-nazev', { hasText: 'Svolat první zasedání komise' }).click();
  ok(await p.evaluate((d) => document.querySelector('.krok.otevreny').innerText.includes(`Předvyplněný termín: 21 dnů před prvním dnem, tedy ${d}. K ověření podle harmonogramu`), cz(posun(-21, den))), 'krok rika, odkud se termin vzal, a ze je k overeni');
  ok(await p.evaluate(() => !document.querySelector('.krok.otevreny button[data-act=prj-termin-sablony]') && !!document.querySelector('.krok.otevreny button[data-act=prj-dopis]')), 'u nezmeneneho terminu se navrat nenabizi; krok ma dopis do spisu');
  await vypln(p, '.krok.otevreny input[data-path$=".termin"]', posun(-25, den));
  await ulozeno(p);
  // zmena dne voleb: prepocita se vse krome terminu, ktery uzivatel zmenil
  await vypln(p, 'input[data-prj-den]', den2);
  await ulozeno(p);
  v = (await projekty())[1];
  rovno([termin('v-prvni-zasedani'), termin('v-oznameni'), termin('v-hlasovani'), v.denPouzity], [posun(-25, den), posun(-15, den2), den2, den2], 'zmena dne voleb prepocita terminy, rucne zmeneny termin zustane');
  await p.click('.krok.otevreny button[data-act=prj-termin-sablony]');
  await ulozeno(p);
  v = (await projekty())[1];
  rovno(termin('v-prvni-zasedani'), posun(-21, den2), 'predvyplneny termin jde vratit');

  // --- dalsi druh voleb prida sve kroky
  await p.check('input[data-toggle$=".soucasti"][value=senat]');
  await prekresleno(p);
  n = await nazvy();
  ok(n.includes('Připravit druhé kolo voleb do Senátu') && n.includes('Vyřizovat voličské průkazy a zvláštní seznamy') && !n.includes('Připravit druhé kolo volby prezidenta'), 'zaskrtnuti Senatu prida druhe kolo a volicske prukazy', n);

  // --- kalendar a prehled
  await p.evaluate((d) => { view = { tab: 'kalendar', kal: 'mesic', mesic: d.slice(0, 7), den: d }; render(); }, den2);
  ok(await p.evaluate(() => { const t = document.querySelector('.panel').innerText; return t.includes('Volby do zastupitelstva obce: první den voleb') && t.includes('Volby do zastupitelstva obce: Dny voleb: být komisi k dispozici'); }), 'den voleb i krok jsou v kalendari');
  await p.evaluate((d) => { view = { tab: 'kalendar', kal: 'mesic', mesic: d.slice(0, 7), den: d }; render(); }, posun(-15, den2));
  ok(await p.evaluate(() => document.querySelector('.panel').innerText.includes('Zveřejnit oznámení o době a místě konání voleb')), 'termin oznameni volicum je v kalendari');
  await p.click('.panel button[data-act=prj-ukaz]');
  rovno(await p.evaluate(() => [document.querySelector('h1').innerText, document.querySelector('.krok.otevreny .krok-nazev')?.innerText]), ['Volby do zastupitelstva obce', 'Zveřejnit oznámení o době a místě konání voleb'], 'z kalendare se otevre spravny krok');

  // --- spis voleb, dopis s dosazenym dnem a mistnosti
  await vypln(p, 'input[data-path$=".misto"]', 'Obecní úřad Ukázková č.p. 15');
  await p.click('button[data-act=prj-pohled][data-p=spisy]');
  rovno(await p.evaluate(() => [...document.querySelectorAll('.card table tr td:first-child b')].map((b) => b.innerText)), ['Volby'], 'projekt voleb nabizi jen spis voleb');
  await p.click('button[data-act=prj-pohled][data-p=postup]');
  await p.locator('button.krok-nazev', { hasText: 'Svolat první zasedání komise' }).click();
  p.dialogy.length = 0;
  await p.click('.krok.otevreny button[data-act=prj-dopis]');
  await ulozeno(p);
  ok(p.dialogy[0].text.includes('Projekt ještě nemá spis „Volby“'), 'dopis zalozi spis voleb po potvrzeni', p.dialogy[0]?.text);
  const po = await data();
  const spis = po.posta.zaznamy.find((z) => z.id === po.projekty[1].spisy[0].id);
  rovno([po.projekty[1].spisy[0].druh, spis.vec, spis.dokumenty.at(-1).popis], ['volby', 'Volby do zastupitelstva obce – volby', 'Svolání prvního zasedání okrskové volební komise'], 'spis voleb a dopis clenum komise');
  ok(spis.dokumenty.at(-1).text.includes(`ve dnech ${cz(den2)}`) && spis.dokumenty.at(-1).text.includes('Obecní úřad Ukázková č.p. 15'), 'do dopisu se dosadi den voleb a volebni mistnost', spis.dokumenty.at(-1).text);

  // --- prehled projektu k tisku a seznam projektu
  await p.evaluate((id) => { view = { tab: 'projekty', prid: id }; render(); }, po.projekty[1].id);
  await p.click('button[data-act=prj-prehled]');
  const dok = await p.evaluate(() => document.querySelector('#doc').innerText.replace(/\s+/g, ' '));
  ok(dok.includes(`První den voleb: ${cz(den2)}`) && dok.includes('Volební místnost: Obecní úřad Ukázková č.p. 15') && dok.includes('Jmenovat zapisovatele komise'), 'prehled k tisku uvadi den voleb, mistnost a kroky', dok.slice(0, 400));
  await p.click('button[data-act=dok-zpet]');
  await p.click('button[data-act=prj-zpet]');
  ok(await p.evaluate((d) => document.querySelector('#app').innerText.includes(`Zastupitelstvo obce · Senát · ${d}`), cz(den2)), 'seznam projektu ukazuje druhy voleb a den');
  // volby bez dne: aplikace o den pozada a terminy nevymysli
  await p.click('button[data-act=prj-novy]');
  await p.selectOption('#prj-typ', 'volby');
  await p.fill('#prj-nazev', 'Volby bez data');
  await p.click('button[data-act=prj-zalozit]');
  await ulozeno(p);
  v = (await projekty())[2];
  ok(v.kroky.every((k) => !k.termin) && await p.evaluate(() => document.querySelector('.prj-hlidky').innerText.includes('Doplňte první den voleb, podle něj se vyplní termíny kroků.')), 'bez dne voleb nejsou zadne terminy a aplikace o den pozada');
  await vypln(p, 'input[data-prj-den]', den);
  await ulozeno(p);
  v = (await projekty())[2];
  rovno(termin('v-listky'), posun(-3, den), 'po doplneni dne se terminy vyplni');
  const stary = (await projekty())[0];
  rovno([stary.typ, stary.kroky.find((k) => k.kod === 'rozsah').hotovo, stary.kroky.find((k) => k.kod === 'rozsah').poznamka, stary.kroky.some((k) => k.kod.startsWith('v-'))], ['akce', '2026-11-05', 'hotovo s projektantem', false], 'starsi projekt po ulozeni: druh doplnen, kroky a poznamky beze zmeny');
  rovno(p.chyby, [], 'bez chyb v konzoli');
});
