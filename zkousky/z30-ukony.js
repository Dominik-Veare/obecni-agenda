// Dalsi ukony: umisteni zalozky nad Obci, prepinani agend, odskrtavani postupu a vyhledavani.
const { spustServer, novaData, vychozi, ok, rovno, stranka, zalozka, hlavni } = require('./spolecne');

hlavni(async () => {
  console.log('Z30 dalsi ukony');
  await spustServer(novaData('z30', vychozi()));
  const p = await stranka();

  // zalozka Dalsi ukony je v levem panelu hned nad Obci
  const poradi = await p.$$eval('nav button[data-tab]', (b) => b.map((x) => x.dataset.tab));
  rovno(poradi.indexOf('ukony'), poradi.indexOf('obec') - 1, 'zalozka Dalsi ukony je hned nad zalozkou Obec');

  await zalozka(p, 'ukony');
  let text = await p.textContent('#app');
  ok(text.includes('Legalizace – ověření pravosti podpisu'), 'vychozi pohled je legalizace');
  ok(text.includes('50 Kč') && text.includes('21/2006'), 'legalizace uvadi aktualni poplatek 50 Kc a zakon 21/2006 Sb.');
  ok(text.includes('eDoklady') && text.includes('řidičský průkaz'), 'legalizace uvadi eDoklady a omezeni ridicskeho prukazu');

  // odskrtavani kroku a reset
  ok(text.includes('(0 z 6)'), 'na zacatku je odskrtnuto 0 kroku');
  await p.click('input[data-act=ukon-krok][data-u=legalizace][data-i="0"]');
  await p.click('button[data-act=ukon-krok][data-u=legalizace][data-i="1"]');
  text = await p.textContent('#app');
  ok(text.includes('(2 z 6)'), 'odskrtnuti pres policko i nazev zvysi pocet hotovych kroku');
  rovno(await p.locator('.krok.hotovy').count(), 2, 'dva kroky maji tridu hotovy');
  await p.click('button[data-act=ukon-reset]');
  text = await p.textContent('#app');
  ok(text.includes('(0 z 6)'), 'vymazani odskrtnuti vrati postup na zacatek');

  // prepnuti na Vidimaci
  await p.click('button[data-act=ukon-vyber][data-u=vidimace]');
  text = await p.textContent('#app');
  ok(text.includes('Vidimace – ověření shody opisu nebo kopie'), 'zobrazi se vidimace');
  ok(text.includes('30 Kč') && text.includes('§ 9'), 'vidimace uvadi poplatek 30 Kc a zakazy dle § 9');

  // prepnuti na Trvaly pobyt
  await p.click('button[data-act=ukon-vyber][data-u=trvaly-pobyt]');
  text = await p.textContent('#app');
  ok(text.includes('Přihlášení nového občana k trvalému pobytu'), 'zobrazi se trvaly pobyt');
  ok(text.includes('133/2000') && text.includes('15 pracovních dnů') && text.includes('50 Kč'), 'trvaly pobyt uvadi zakon 133/2000, lhutu 15 prac. dnu a poplatek 50 Kc');

  // prepnuti na Vypisy z rejstriku
  await p.click('button[data-act=ukon-vyber][data-u=vypisy]');
  text = await p.textContent('#app');
  ok(text.includes('Výpisy z rejstříků přes Czech POINT'), 'zobrazi se vypisy z rejstriku');
  ok(text.includes('365/2000') && text.includes('269/1994') && text.includes('304/2013'), 'vypisy uvadi prislusne zakony');
  ok(text.includes('100 Kč') && text.includes('50 Kč'), 'vypisy uvadi poplatky za RT i verejne rejstriky');

  // odkazy na zakonyprolidi.cz
  const odkazy = await p.$$eval('.ukon-pravo a', (a) => a.map((x) => x.getAttribute('href')));
  ok(odkazy.length >= 3 && odkazy.every((u) => u.startsWith('https://www.zakonyprolidi.cz/cs/')), 'predpisy odkazuji na zakonyprolidi.cz');

  // hledani najde i Dalsi ukony a otevre spravnou agendu
  await zalozka(p, 'prehled');
  await p.fill('#hledat', 'bianco');
  await p.waitForSelector('a[data-act=hledani-jdi]');
  const vysledek = await p.textContent('#app');
  ok(vysledek.includes('Další úkony') && vysledek.includes('Legalizace'), 'hledani najde legalizaci v Dalsich ukonech');
  await p.click('a[data-act=hledani-jdi]');
  ok((await p.textContent('#app')).includes('Legalizace – ověření pravosti podpisu'), 'klik ve vysledcich hledani otevre legalizaci');

  rovno(p.chyby, [], 'zadna chyba v konzoli');
});
