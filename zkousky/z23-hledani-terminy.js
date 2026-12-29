// hledani pres celou aplikaci (bez diakritiky, vice slov, otevreni nalezene polozky) a nabidka rocniho terminu na dalsi rok
const { spustServer, novaData, vychozi, data, ok, rovno, stranka, zalozka, ulozeno, prekresleno, hlavni } = require('./spolecne');

hlavni(async () => {
  console.log('Z23 hledani a rocni terminy');
  const rok = new Date().getFullYear();
  const obec = vychozi();
  obec.zasedani = [{ id: 'zas1', cislo: 4, datum: `${rok}-02-10`, cas: '18:00', misto: 'Hasičská zbrojnice', probehlo: true, zapisHotov: true, zverejneno: true, pritomni: obec.zastupitele.map((c) => c.id), omluveni: [],
    zapisovatel: '', overovatel1: 'cap', overovatel2: 'kolb', hoste: '', konec: '', vyhotoveno: '', soubory: [],
    body: [{ id: 'b1', nazev: 'Oprava hřbitovní zdi', rozprava: 'Starosta předložil nabídku firmy Zednictví Dvořák.', usneseni: [{ id: 'u1', nadpis: '', text: '', navrh: 'Zastupitelstvo schvaluje opravu hřbitovní zdi.', pro: 7, proti: 0, zdrzel: 0, ukol: 'Objednat opravu zdi', ukolKomu: 'starosta' }] }] }];
  obec.terminy = [{ id: 'tA', nazev: 'Výroční zpráva o poskytování informací', datum: `${rok}-03-01`, popis: 'zveřejnit na webu', hotovo: false, navod: 'vyrocni-zprava-106' },
    { id: 'tB', nazev: 'Přestupný den', datum: '2028-02-29', popis: '', hotovo: true }, { id: 'tC', nazev: 'Bez data', datum: '', popis: '', hotovo: true }];
  obec.poplatky = { odpady: { sazba: 600, splatky: ['03-31', '06-30'] }, psi: { sazba1: 70, sazba2: 100, splatnost: '03-31' }, ucet: '', platby: [],
    poplatnici: [{ id: 'p1', jmeno: 'Žofie Říhová', adresa: 'Ukázková 33', typ: 'osoba', mesice: {}, osvobozen: false, duvod: '', psi: 0, psiOsvobozen: false, poznamka: 'platí převodem' }] };
  await spustServer(novaData('z23', obec));
  const p = await stranka();
  const cisty = (t) => t.replace(/ /g, ' ');
  const hledej = async (t) => { await p.fill('#hledat', t); await p.waitForTimeout(50); };
  const vysledky = () => p.$$eval('#app .card', (k) => k.map((c) => [c.querySelector('h2').textContent.replace(/\s+/g, ' '), [...c.querySelectorAll('ul.hledani a')].map((a) => a.innerText)]));

  // --- hledani
  await hledej('z');
  ok((await p.innerText('#app')).includes('Napište aspoň dva znaky'), 'jeden znak nehleda');
  await hledej('HRBITOVNI zdi');
  rovno(await vysledky(), [['Zasedání (1)', [`Zasedání č. 4/${rok}`]], ['Usnesení a úkoly (1)', [`Usnesení č. 1 (10. 2. ${rok})`]]], 'vice slov bez diakritiky a velkymi pismeny: zasedani i usneseni');
  rovno(await p.$$eval('#app mark', (m) => m.map((x) => x.textContent)), ['hřbitovní', 'zdi', 'hřbitovní', 'zdi', 'zdi'], 'nalezena slova jsou v textu zvyraznena i s diakritikou');
  await hledej('zednictvi');
  rovno(await vysledky(), [['Zasedání (1)', [`Zasedání č. 4/${rok}`]]], 'hleda se i v prubehu bodu, ktery se ve vysledku neukazuje');
  await hledej('rihova');
  rovno(await vysledky(), [['Poplatníci (1)', ['Žofie Říhová']]], 'poplatnik podle prijmeni bez diakritiky');
  await p.click('ul.hledani a');
  rovno([await p.evaluate(() => [view.tab, view.pid, view.hledat]), await p.inputValue('#hledat'), await p.inputValue('aside.panel input[data-path$=".jmeno"]')], [['poplatky', 'p1', undefined], '', 'Žofie Říhová'], 'klik na vysledek otevre poplatnika a hledani zavre');
  await hledej('objednat opravu');
  await p.click('ul.hledani a');
  await p.waitForSelector('#u-u1');
  rovno(await p.evaluate(() => [view.tab, view.id]), ['zasedani', 'zas1'], 'usneseni se otevre v zasedani');
  await hledej('poskytovani informaci');
  let v = await vysledky();
  ok(v.some(([o, x]) => o.startsWith('Termíny a kalendář') && x.includes('Výroční zpráva o poskytování informací')) && v.some(([o]) => o.startsWith('Právní opora')), 'termin i pravni opora', v);
  await p.click('ul.hledani a:has-text("Výroční zpráva o poskytování informací")');
  rovno(await p.evaluate(() => [view.tab, view.den, view.key]), ['kalendar', `${rok}-03-01`, 't:tA'], 'termin se otevre v kalendari');
  await hledej('xyzneexistuje');
  ok(!!(await p.$('#hledani-nic')), 'nic nenalezeno: vysvetleni, kde se hleda');
  await p.keyboard.press('Escape');
  rovno([await p.evaluate(() => view.hledat), await p.inputValue('#hledat'), await p.evaluate(() => view.tab)], [undefined, '', 'kalendar'], 'Esc hledani zavre a vrati puvodni zalozku');
  await p.keyboard.press('Control+k');
  rovno(await p.evaluate(() => document.activeElement.id), 'hledat', 'Ctrl+K skoci do pole hledani');
  await hledej('ukazkova');
  await p.click('nav button[data-tab=prehled]');
  rovno([await p.inputValue('#hledat'), await p.evaluate(() => view.tab)], ['', 'prehled'], 'prechod na zalozku hledani ukonci');

  // --- rocni termin: po odskrtnuti nabidka na dalsi rok
  await zalozka(p, 'kalendar');
  await p.click('button[data-act=kal-rezim][data-r=seznam]');
  rovno(await p.$$eval('button[data-act=termin-dalsi]', (b) => b.map((x) => [x.dataset.id, x.textContent])), [['tB', 'Znovu za rok (2029)']], 'nabidka jen u splneneho terminu s datem');
  await p.check('input[data-path="terminy.0.hotovo"]');
  await prekresleno(p);
  ok((await p.$$eval('button[data-act=termin-dalsi]', (b) => b.map((x) => x.textContent))).includes(`Znovu za rok (${rok + 1})`), 'po odskrtnuti se nabidka objevi');
  await p.click('button[data-act=termin-dalsi][data-id=tA]');
  await p.click('button[data-act=termin-dalsi][data-id=tB]');
  await ulozeno(p);
  const t = (await data()).terminy;
  rovno(t.filter((x) => x.z).map((x) => [x.nazev, x.datum, x.popis, x.hotovo, x.navod, x.z]), [['Výroční zpráva o poskytování informací', `${rok + 1}-03-01`, 'zveřejnit na webu', false, 'vyrocni-zprava-106', 'tA'], ['Přestupný den', '2029-02-28', '', false, undefined, 'tB']],
    'novy termin o rok pozdeji prevezme nazev, poznamku a pravni oporu; 29. unor se posune na 28.');
  const novy = t.find((x) => x.z === 'tA');
  rovno([t[0].dalsi, t[0].hotovo, await p.$$eval('button[data-act=termin-dalsi]', (b) => b.length)], [novy.id, true, 0], 'puvodni termin zustava splneny a nabidka se neopakuje');
  // nabidka je i v kalendari u dne
  await p.check(`input[data-path="terminy.${t.indexOf(novy)}.hotovo"]`);
  await prekresleno(p);
  await p.click(`button[data-act=kal-ukaz][data-key="t:${novy.id}"]`);
  ok((cisty(await p.innerText('aside.panel'))).includes(`Znovu za rok (${rok + 2})`), 'nabidka dalsiho roku je i v detailu dne v kalendari', await p.innerText('aside.panel'));
  rovno(p.chyby, [], 'zadne chyby stranky');
});
