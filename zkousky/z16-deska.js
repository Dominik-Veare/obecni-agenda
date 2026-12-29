// uredni deska: vyveseni, nejkratsi doba, sejmuti, vraceni potvrzeni, pozvanka na zasedani, Prehled, kalendar, dokumenty
const { spustServer, novaData, vychozi, data, ok, rovno, stranka, zalozka, krokZasedani, ulozeno, hlavni } = require('./spolecne');

hlavni(async () => {
  console.log('Z16 uredni deska');
  const pad = (n) => String(n).padStart(2, '0');
  const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const posun = (n) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return iso(d); };
  const cz = (s) => { const [y, m, d] = s.split('-'); return `${+d}. ${+m}. ${y}`; };
  const obec = vychozi();
  obec.zasedani = [{ id: 'zas1', cislo: 5, datum: posun(20), cas: '18:00', misto: 'OÚ', pritomni: [], omluveni: [], body: [], soubory: [] }];
  obec.posta = { zkratka: '', zaznamy: [{ id: 'sp1', poradi: 7, rok: new Date().getFullYear(), smer: 'doruceny', datum: posun(-3), vec: 'Dražební vyhláška', odesilatel: 'Exekutorský úřad', dokumenty: [], protokol: [] }] };
  const dir = novaData('z16', obec);
  await spustServer(dir);
  const p = await stranka();
  const zaznamy = async () => (await data()).deska.zaznamy;

  await zalozka(p, 'deska');
  ok(await p.evaluate(() => document.querySelector('#app').innerText.includes('Na desce teď podle evidence nic nevisí')), 'prazdna deska ma vysvetlujici text');
  rovno((await data()).deska, undefined, 'starsi data cast pro uredni desku nemaji, dokud se nic nezapise');

  // --- pisemnost jineho uradu: 15 dnu, vraceni potvrzeni
  await p.click('button[data-act=deska-novy]');
  await p.waitForSelector('.dok.otevreny select[data-deska-druh]');
  await p.selectOption('.dok.otevreny select[data-deska-druh]', 'jiny-urad');
  await p.waitForFunction(() => document.querySelector('.dok.otevreny input[data-path$=".dni"]').value === '15');
  await p.fill('.dok.otevreny input[data-path$=".nazev"]', 'Dražební vyhláška');
  await p.fill('.dok.otevreny input[data-path$=".puvodce"]', 'Exekutorský úřad');
  await p.fill('.dok.otevreny input[data-path$=".vyveseno"]', posun(-10));
  await p.dispatchEvent('.dok.otevreny input[data-path$=".vyveseno"]', 'change');
  await p.selectOption('.dok.otevreny select[data-path$=".spis"]', 'sp1');
  await ulozeno(p);
  let z = (await zaznamy())[0];
  rovno([z.druh, z.dni, z.vratit, z.elektronicky, z.spis, z.sejmuto], ['jiny-urad', 15, true, false, 'sp1', ''], 'druh predvyplni dobu vyveseni a vraceni potvrzeni (elektronicky vychozi false)');
  ok(await p.evaluate((d) => document.querySelector('.dok.otevreny').innerText.includes(`Nejdříve lze sejmout ${d}`), cz(posun(6))), 'nejdrive lze sejmout 16. den po vyveseni (15 celych dnu)');
  ok(await p.evaluate(() => /sejmout za 6 d/.test(document.querySelector('.dok.otevreny .dok-hd').innerText)), 'stav ukazuje, za kolik dni lze sejmout');
  ok(await p.evaluate(() => !!document.querySelector('.dok.otevreny button[data-act=posta-otevrit]')), 'ze zaznamu jde otevrit spis');
  // predcasne sejmuti
  await p.click('.dok.otevreny button[data-act=deska-sejmout]');
  await ulozeno(p);
  z = (await zaznamy())[0];
  rovno(z.sejmuto, posun(0), 'tlacitko zapise dnesni sejmuti');
  await p.click('button[data-act=deska-pohled][data-p=sejmute]');
  ok(await p.evaluate(() => /sejmuto předčasně/.test(document.querySelector('.dok').innerText) && /visel jen 9 celých dnů, nejkratší doba je 15/.test(document.querySelector('.dok').innerText)), 'predcasne sejmuti se pozna a vypise');
  await zalozka(p, 'prehled');
  ok(await p.evaluate(() => document.querySelector('#app').innerText.includes('vrátit původci potvrzení o vyvěšení „Dražební vyhláška“')), 'Prehled pripomina vraceni potvrzeni');
  await p.click('a[data-act=deska-otevrit]');
  await p.waitForSelector('.dok.otevreny input[data-path$=".vraceno"]');
  ok(true, 'z Prehledu se otevre spravny zaznam mezi sejmutymi');
  // oprava: sejmuto az po lhute, potvrzeni vraceno
  await p.fill('.dok.otevreny input[data-path$=".vyveseno"]', posun(-20));
  await p.dispatchEvent('.dok.otevreny input[data-path$=".vyveseno"]', 'change');
  await p.fill('.dok.otevreny input[data-path$=".vraceno"]', posun(0));
  await p.dispatchEvent('.dok.otevreny input[data-path$=".vraceno"]', 'change');
  await ulozeno(p);
  ok(await p.evaluate(() => !document.querySelector('.dok.otevreny ul.hlidky') && /sejmuto/.test(document.querySelector('.dok.otevreny .dok-hd').innerText)), 'po oprave dat zaznam nema zadne upozorneni');
  await zalozka(p, 'prehled');
  ok(await p.evaluate(() => !document.querySelector('#app').innerText.includes('Úřední deska:')), 'vyrizeny zaznam uz na Prehledu neni');

  // --- zaznam o vyveseni a evidence k tisku
  await zalozka(p, 'deska');
  await p.click('button[data-act=deska-pohled][data-p=sejmute]');
  await p.click('.dok button[data-act=deska-upravit]');
  await p.click('.dok.otevreny button[data-act=deska-dolozka]');
  let text = await p.evaluate(() => document.querySelector('#doc').innerText);
  ok(text.includes('Záznam o vyvěšení na úřední desce') && text.includes('Dražební vyhláška') && text.includes('Exekutorský úřad') && text.includes(cz(posun(-20))) && text.includes(`7/${new Date().getFullYear()}`), 'zaznam o vyveseni obsahuje dokument, puvodce, data a cislo jednaci obce', text);
  await p.click('button[data-act=dok-zpet]');
  await p.click('button[data-act=deska-evidence]');
  text = await p.evaluate(() => document.querySelector('#doc').innerText);
  ok(text.includes('Evidence úřední desky') && text.includes('Dražební vyhláška'), 'evidence uredni desky k tisku');
  await p.click('button[data-act=dok-zpet]');

  // --- pozvanka na zasedani
  await zalozka(p, 'prehled');
  ok(await p.evaluate(() => /Zasedání č\. 5 .* vyvěsit pozvánku/.test(document.querySelector('#app').innerText)), 'Prehled pripomina vyveseni pozvanky');
  await zalozka(p, 'zasedani');
  await p.click('tr[data-act=otevrit]');
  await krokZasedani(p, 1);
  await p.click('a[data-act=deska-pozvanka]');
  await p.waitForSelector('.dok.otevreny');
  await ulozeno(p);
  z = (await zaznamy()).find((x) => x.druh === 'zasedani');
  rovno([z.zdroj, z.dni, z.vyveseno, z.do], ['zasedani:zas1', 7, posun(0), posun(21)], 'pozvanka: vyvesena dnes, sejmout den po zasedani');
  ok(z.nazev.startsWith('Pozvánka na 5. zasedání zastupitelstva'), 'pozvanka ma nazev podle zasedani', z.nazev);
  await zalozka(p, 'prehled');
  ok(await p.evaluate(() => !/vyvěsit pozvánku/.test(document.querySelector('#app').innerText)), 'po zapsani vyveseni uz Prehled pozvanku nepripomina');
  await zalozka(p, 'zasedani');
  await p.click('tr[data-act=otevrit]');
  await krokZasedani(p, 1);
  ok(await p.evaluate(() => /Pozvánka na úřední desce od/.test(document.querySelector('#app').innerText)), 'detail zasedani ukazuje, ze pozvanka visi');
  // pozde vyvesena pozvanka
  await p.click('a[data-act=deska-otevrit]');
  await p.waitForSelector('.dok.otevreny');
  await p.fill('.dok.otevreny input[data-path$=".vyveseno"]', posun(15));
  await p.dispatchEvent('.dok.otevreny input[data-path$=".vyveseno"]', 'change');
  await p.waitForFunction(() => !cekaPrekresleni);
  ok(await p.evaluate(() => /později než 7 dní před zasedáním/.test(document.querySelector('.dok.otevreny').innerText)), 'pozde vyvesena pozvanka ma upozorneni');
  await zalozka(p, 'prehled');
  ok(await p.evaluate(() => /pozvánka byla vyvěšena až/.test(document.querySelector('#app').innerText)), 'a hlasi ji i Prehled');

  // --- zamer: kalendar a Prehled v den, kdy lze sejmout
  await zalozka(p, 'deska');
  await p.click('button[data-act=deska-novy]');
  await p.waitForSelector('.dok.otevreny select[data-deska-druh]');
  await p.selectOption('.dok.otevreny select[data-deska-druh]', 'zamer');
  await p.fill('.dok.otevreny input[data-path$=".nazev"]', 'Záměr pronájmu');
  await p.fill('.dok.otevreny input[data-path$=".vyveseno"]', posun(-16));
  await p.dispatchEvent('.dok.otevreny input[data-path$=".vyveseno"]', 'change');
  await p.uncheck('.dok.otevreny input[data-path$=".elektronicky"]');
  await ulozeno(p);
  ok(await p.evaluate(() => /lze sejmout/.test(document.querySelector('.dok.otevreny .dok-hd').innerText) && /elektronické úřední desce/.test(document.querySelector('.dok.otevreny ul.hlidky').innerText)), 'po uplynuti doby lze sejmout; chybejici elektronicke zverejneni ma upozorneni');
  await zalozka(p, 'prehled');
  ok(await p.evaluate(() => document.querySelector('#app').innerText.includes('Úřední deska: sejmout „Záměr pronájmu“')), 'Prehled nabizi sejmuti', await p.evaluate(() => document.querySelector('#app').innerText.slice(0, 900)));
  await p.evaluate((d) => { view = { tab: 'kalendar', kal: 'mesic', mesic: d.slice(0, 7), den: d }; render(); }, posun(0));
  ok(await p.evaluate(() => document.querySelector('.panel').innerText.includes('Úřední deska: lze sejmout „Záměr pronájmu“')), 'kalendar ukazuje den, kdy lze sejmout');
  await p.click('.panel .chip.lhuta ~ b, .panel .polozka b').catch(() => {});
  await p.click('.panel button[data-act=deska-otevrit]');
  await p.waitForSelector('.dok.otevreny');
  ok(await p.evaluate(() => document.querySelector('.dok.otevreny input[data-path$=".nazev"]').value === 'Záměr pronájmu'), 'z kalendare se otevre spravny zaznam');
  // dokument bez lhuty visi do odvolani; smazani
  await p.selectOption('.dok.otevreny select[data-deska-druh]', 'rozpocet');
  await ulozeno(p);
  ok(await p.evaluate(() => /visí do odvolání/.test(document.querySelector('.dok.otevreny .dok-hd').innerText)), 'oznameni o rozpoctu nema pevnou dobu vyveseni');
  p.prijmout = false;
  await p.click('.dok.otevreny button[data-act=deska-smazat]');
  rovno((await zaznamy()).length, 3, 'odmitnute smazani nic nesmaze');
  p.prijmout = true;
  await p.click('.dok.otevreny button[data-act=deska-smazat]');
  await ulozeno(p);
  rovno((await zaznamy()).length, 2, 'zaznam jde smazat');
  rovno(p.chyby, [], 'bez chyb v konzoli');
});
