// opravy jadra po verzi 1.8.0: vypocty (castky, mesice, cislovani bodu), slozeni zastupitelstva u zasedani, dlouhy seznam terminu,
// pamet vykresleni, pohyb stranky a znacka navigace, rozepsana pole, ukladani pri zastaveni, velke pozadavky a zapis dat ve sluzbe,
// slozka dat bez hlavniho souboru, zalohy (otisk slozky dat, vratna obnova), prace na vice pocitacich (pocitadla revizi), okno aplikace
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');
const { S, REPO, PORT, ADRESA_OKNA, spustServer, zastavServer, novaData, vychozi, data, ok, rovno, stranka, zalozka, prekresleno, vypln, ulozeno, spustOkno, skoncil, hlavni, pozadavek, cekej, krokZasedani, bodZasedani } = require('./spolecne');

const VERZE = require(path.join(REPO, 'package.json')).version;
const SEED = path.join(REPO, 'vychozi-data.json');
const RYCHLE = { AGENDA_SDILENI_PRODLEVA: '250', AGENDA_SDILENI_KONTROLA: '700' };
const otiskSlozky = (dir) => crypto.createHash('sha256').update(process.platform === 'win32' ? path.resolve(dir).toLowerCase() : path.resolve(dir)).digest('hex').slice(0, 16);
const cti = (soubor) => JSON.parse(fs.readFileSync(soubor, 'utf8'));
const az = async (f, ms = 10000) => { const do_ = Date.now() + ms; for (;;) { let v; try { v = await f(); } catch (e) { v = false; } if (v) return v; if (Date.now() > do_) return false; await cekej(100); } };
const uloz = (d) => pozadavek('/api/data', { method: 'PUT', body: JSON.stringify(d, null, 2) });
const dve = (n) => String(n).padStart(2, '0');
// den o n dni od dneska (mistni datum, stejne jako v aplikaci)
const den = (n = 0) => { const x = new Date(); x.setHours(12, 0, 0, 0); x.setDate(x.getDate() + n); return `${x.getFullYear()}-${dve(x.getMonth() + 1)}-${dve(x.getDate())}`; };
const fmt = (s) => { const [y, m, x] = s.split('-'); return `${+x}. ${+m}. ${y}`; };
// zalohy se jmenuji podle vteriny: dalsi zaloha do stejne slozky smi vzniknout az v dalsi vterine
const dalsiVterina = () => cekej(1150);

// ---------- jadro rozhrani ----------
async function castJadro() {
  console.log('Z26 jadro: vypocty, zasedani a slozeni zastupitelstva, seznamy, kalendar, hledani, pole formulare, pohyb');
  const d = vychozi();
  d.verze = 3;   // bez doplnovani predvyplnenych terminu
  const clenDrive = (id) => ({ id, jmeno: d.zastupitele.find((c) => c.id === id).jmeno, funkce: 'člen zastupitelstva' });
  // slozeni v dobe prvniho zasedani: 9 clenu, jina starostka; dnes je clenu 7
  const drive = [{ id: 'drive', jmeno: 'Alena Dřívější', funkce: 'Starostka obce' }, ...['doubicek', 'bulc', 'kamenova', 'polednova', 'cap', 'ruzkova'].map(clenDrive),
    { id: 'byv1', jmeno: 'Karel Bývalý', funkce: 'člen zastupitelstva' }, { id: 'byv2', jmeno: 'Marie Bývalá', funkce: 'člen zastupitelstva' }];
  d.zastupitele.find((c) => c.id === 'doubicek').funkce = ' Starosta obce';
  d.zastupitele.sort((a, b) => (a.id === 'bulc' ? -1 : b.id === 'bulc' ? 1 : 0));   // mistostarosta je v seznamu pred starostou
  const bod = (id, nazev, usneseni = []) => ({ id, nazev, rozprava: '', usneseni });
  const zas = (pole) => ({ cas: '18:00', misto: 'Obecní úřad', omluveni: [], zapisovatel: '', overovatel1: '', overovatel2: '', hoste: '', konec: '', vyhotoveno: '', soubory: [], ...pole });
  d.zasedani = [
    zas({ id: 'zs1', cislo: 1, datum: '2025-11-30', probehlo: true, zapisHotov: true, zverejneno: true, clenove: drive, pritomni: ['drive', 'doubicek', 'bulc', 'kamenova'],
      body: [bod('b11', 'Zahájení'), bod('b12', 'Rozpočet', [{ id: 'u1', nadpis: '', text: '', navrh: 'Zastupitelstvo schvaluje rozpočet.', pro: 4, proti: 0, zdrzel: 0 }]), bod('b13', '5. května – oslavy'), bod('b14', '4) Závěr')] }),
    // chystane zasedani: zbyla kopie slozeni (zaskrtnuto omylem) a v pritomnych clen, ktery uz v zastupitelstvu neni
    zas({ id: 'zs2', cislo: 2, datum: den(1), probehlo: false, zapisHotov: false, zverejneno: false, clenove: drive.slice(0, 3), pritomni: ['doubicek', 'bulc', 'kamenova', 'odesel'],
      body: [bod('b21', 'I. Zahájení'), bod('b22', 'II. Rozpočet', [{ id: 'u2', nadpis: '', text: '', navrh: 'Zastupitelstvo bere na vědomí zprávu.' }]), bod('b23', 'III. Závěr')] }),
  ];
  // 200 terminu; v poli jsou od nejpozdejsiho, deset nejpozdejsich je splnenych
  d.terminy = Array.from({ length: 200 }, (_, k) => ({ id: 'g' + k, nazev: 'Termin ' + k, datum: den(100 + 199 - k), popis: '', hotovo: k < 10 }));
  const ud = (pole) => ({ typ: 'udalost', cas: '', casDo: '', opakovani: '', do: '', popis: '', ...pole });
  d.udalosti = [
    ud({ id: 'e1', nazev: 'Jednorazova akce', datum: '2031-03-10', do: '2031-01-01' }),
    ud({ id: 'e2', typ: 'urad', nazev: 'Mimoradny uredni den', datum: '2031-01-01' }),
    ud({ id: 'e3', typ: 'urad', nazev: 'Pravidelne uredni hodiny', datum: '2030-12-25', cas: '18:00', casDo: '20:00', opakovani: 'tyden' }),
    ud({ id: 'e4', nazev: 'Akce zatim bez data', datum: '' }),
    ud({ id: 'e5', nazev: 'Rada s koncem pred zacatkem', datum: '2031-03-12', opakovani: 'tyden', do: '2031-03-01' }),
  ];
  const A = novaData('z26a', d);
  await spustServer(A);
  const p = await stranka();
  const text = () => p.evaluate(() => document.querySelector('#app').innerText);
  const obsah = () => p.evaluate(() => document.querySelector('#app').textContent);   // bez vlivu stylu (nadpisy karet jsou verzalkami)
  const ukaz =(pohled) => p.evaluate((v) => { view = v; render(); }, pohled);

  // ---------- vypocty ----------
  rovno(await p.evaluate(() => ['1 250,50', '1.250,50', '1,250.50', '1250', '1250.5', '300,00-', '-300', '−300', '1 250 Kč', '12,500', '1.250', '1.250.000', '0,500', '1234,567', '0,5', '+45,10'].map((t) => castkaZTextu(t))),
    [1250.5, 1250.5, 1250.5, 1250, 1250.5, -300, -300, -300, 1250, 12500, 1250, 1250000, 0.5, 1234.567, 0.5, 45.1], 'castka z textu: ceske i anglicke oddelovace, minus pred i za, mena, tisice');
  rovno(await p.evaluate(() => ['abc', '', null, undefined, '-', 'Kč', ',.'].map((t) => Number.isNaN(castkaZTextu(t)))), Array(7).fill(true), 'text bez cislice neni castka (NaN, ne nula)');
  rovno(await p.evaluate(() => [['2026-01-31', 1], ['2025-11-30', 3], ['2025-12-31', -1], ['2024-01-31', 1], ['2026-03-15', 2], ['2026-10-31', 4], ['2026-05-31', -3], ['2026-08-31', 12]].map(([s, n]) => plusMesice(s, n))),
    ['2026-02-28', '2026-02-28', '2025-11-30', '2024-02-29', '2026-05-15', '2027-02-28', '2026-02-28', '2027-08-31'], 'plus mesice: kdyz cilovy mesic den nema, plati jeho posledni den');
  ok(!(await p.evaluate(() => document.documentElement.classList.contains('tema-prechod'))), 'pri spusteni se barvy neprelinaji');
  rovno(await p.evaluate(() => pametVykresleni), null, 'pamet vypoctu plati jen behem vykresleni');

  // ---------- prehled ----------
  ok((await text()).includes('Další zasedání musí být nejpozději 28. 2. 2026'), 'tri mesice od zasedani 30. 11. konci 28. 2., ne v breznu');
  rovno(await p.textContent('.pr-k-statistiky .tag'), 'zítra', 'zasedani nasledujici den je „zítra“');
  await p.evaluate(() => { db.zasedani[1].datum = plusDny(dnes(), 2); render(); });
  rovno(await p.textContent('.pr-k-statistiky .tag'), 'za 2 dny', 'pocet dni do zasedani se sklonuje');
  await p.evaluate((zitra) => { db.zasedani[1].datum = zitra; render(); }, den(1));

  // ---------- probehle zasedani: slozeni ulozene u zasedani ----------
  await zalozka(p, 'zasedani');
  await p.click('tr[data-act=otevrit][data-id=zs1]');
  await krokZasedani(p, 3);
  await bodZasedani(p, 1);
  let t = await text();
  ok(/Přítomno 4 z 9 členů/.test(t) && /K přijetí usnesení je potřeba aspoň 5 hlasů pro/.test(t) && await p.evaluate(() => [...document.querySelectorAll('#app .tag.bad')].some((x) => x.textContent === 'není usnášeníschopné')),
    'probehle zasedani: ucast a vetsina se pocitaji z tehdejsich 9 clenu');
  ok(await p.evaluate(() => document.querySelector('#u-u1').innerText.includes('nepřijato')), 'ctyri hlasy z deviti usneseni neprijmou');
  await krokZasedani(p, 4);
  await p.click('button[data-act=dokument][data-typ=zapis]');
  let dok = await p.evaluate(() => ({ text: document.querySelector('#doc-telo').innerText, program: [...document.querySelectorAll('#doc-telo ul.program li')].map((x) => x.textContent), nadpisy: [...document.querySelectorAll('#doc-telo h2')].map((x) => x.textContent), podpis: document.querySelector('#doc-telo .podpisy div:last-child').innerText }));
  ok(dok.text.includes('Z 9 členů zastupitelstva obce jsou přítomni 4 členové, zastupitelstvo není usnášeníschopné'), 'zapis: veta o usnasenischopnosti vychazi ze slozeni ulozeneho u zasedani', dok.text.slice(0, 600));
  ok(/^Alena Dřívější\s+starosta obce$/.test(dok.podpis.trim()), 'zapis podepisuje tehdejsi starostka („Starostka obce“), ne dnesni starosta', dok.podpis);
  rovno(dok.program, ['1. Zahájení', '2. Rozpočet', '3. 5. května – oslavy', '4) Závěr'], 'program: bod, ktery cislem jen zacina, dostane poradi; vlastni cislo odpovidajici poradi zustava');
  ok(dok.nadpisy.includes('3. 5. května – oslavy') && dok.nadpisy.includes('4) Závěr') && !dok.nadpisy.includes('4. 4) Závěr'), 'stejne cislovani maji nadpisy bodu v jednani', dok.nadpisy);
  await p.click('button[data-act=dok-zpet]');
  // pamet vykresleni: novy navrh v drivejsim bodu hned posune cisla dalsich usneseni
  ok(await p.evaluate(() => document.querySelector('#u-u1').innerText.includes('Návrh usnesení č. 1')), 'usneseni ma pred zmenou cislo 1');
  await bodZasedani(p, 0);
  await p.click('button[data-act=usn-pridat][data-i="0"]');
  await vypln(p, 'textarea[data-path="zasedani.0.body.0.usneseni.0.navrh"]', 'Zastupitelstvo schvaluje program zasedání.');
  await bodZasedani(p, 1);
  ok(await p.evaluate(() => document.querySelector('#u-u1').innerText.includes('Návrh usnesení č. 2')), 'po pridani navrhu v drivejsim bodu se cislo usneseni hned posune');

  // ---------- chystane zasedani: plati soucasne slozeni, cizi id v pritomnych se nepocita ----------
  await p.click('button[data-act=zpet]');
  await p.click('tr[data-act=otevrit][data-id=zs2]');
  await krokZasedani(p, 3);
  await bodZasedani(p, 1);
  t = await text();
  ok(/Přítomno 3 ze 7 členů/.test(t) && /potřeba aspoň 4 hlasů pro/.test(t) && await p.evaluate(() => [...document.querySelectorAll('#app .tag.bad')].some((x) => x.textContent === 'není usnášeníschopné')),
    'chystane zasedani se ridi soucasnym slozenim (7 clenu), ne zbylou kopii, a clen, ktery odesel, se mezi pritomne nepocita');
  rovno(await p.evaluate(() => document.querySelectorAll('input[data-toggle="zasedani.1.pritomni"]').length), 7, 'ucast nabizi soucasne cleny');
  ok(await p.evaluate(() => document.querySelector('#u-u2').innerText.includes('Návrh usnesení č. 3')), 'cislo usneseni v dalsim zasedani navazuje');
  const pro = 'input[data-path="zasedani.1.body.1.usneseni.0.pro"]';
  await vypln(p, pro, '2.9');
  rovno(await p.evaluate(() => db.zasedani[1].body[1].usneseni[0].pro), 2, 'pocet hlasu je cele cislo');
  ok(await p.evaluate(() => /součet hlasů nesedí na 3 přítomné/.test(document.querySelector('#u-u2').innerText)), 'soucet hlasu se porovnava se tremi pritomnymi cleny');
  await p.click('button[data-act=vsichni-pro][data-i="1"][data-j="0"]');
  rovno(await p.evaluate(() => db.zasedani[1].body[1].usneseni[0].pro), 3, '„Všichni přítomní pro“ pocita jen cleny soucasneho zastupitelstva');
  await ulozeno(p);
  let ulozena = await data();
  rovno([ulozena.zasedani[1].clenove === undefined, ulozena.zasedani[0].clenove.length], [true, 9], 'chystane zasedani kopii slozeni nedrzi, probehlemu zustava');
  await krokZasedani(p, 1);
  await p.click('button[data-act=dokument][data-typ=pozvanka]');
  dok = await p.evaluate(() => ({ program: [...document.querySelectorAll('#doc-telo ul.program li')].map((x) => x.textContent), podpis: document.querySelector('#doc-telo .podpisy div').innerText }));
  rovno(dok.program, ['I. Zahájení', 'II. Rozpočet', 'III. Závěr'], 'body s vlastnim cislovanim se v pozvance znovu necisluji');
  ok(/^Jakub Doubíček\s+starosta obce$/.test(dok.podpis.trim()), 'starosta se pozna i podle funkce „Starosta obce“ a mistostarosta pred nim se za nej nevyda', dok.podpis);
  await p.click('button[data-act=dok-zpet]');
  await zalozka(p, 'usneseni');
  t = await text();
  ok(t.includes('č. 2') && t.includes('č. 3') && !t.includes('č. 1'), 'prehled usneseni ukazuje posunuta cisla', t.slice(0, 300));

  // ---------- dlouhy seznam terminu ----------
  await zalozka(p, 'kalendar');
  await p.click('button[data-act=kal-rezim][data-r=seznam]');
  const seznam = () => p.evaluate(() => { const r = [...document.querySelectorAll('#app table tr')].slice(1), d = document.querySelector('#terminy-dalsi'); const pole = (x) => x.querySelector('input[type=text]');
    return { radku: r.length, prvni: [pole(r[0]).value, pole(r[0]).dataset.path], posledni: pole(r[r.length - 1]).value, dalsi: d ? d.innerText : null }; });
  let sez = await seznam();
  rovno([sez.radku, sez.prvni, sez.posledni], [60, ['Termin 199', 'terminy.199.nazev'], 'Termin 140'], 'dlouhy seznam terminu ukaze prvnich 60 (nejblizsi nesplnene) a pole vedou na spravne terminy');
  ok(sez.dalsi && /Zobrazit další termíny/.test(sez.dalsi) && /zobrazeno 60 z 200/.test(sez.dalsi), 'pod seznamem je tlacitko a pocet zobrazenych', sez.dalsi);
  await p.click('button[data-act=terminy-dalsi]');
  sez = await seznam();
  ok(sez.radku === 180 && sez.posledni === 'Termin 20' && /zobrazeno 180 z 200/.test(sez.dalsi), 'tlacitko prida dalsich 120 terminu', sez);
  await p.click('input[data-path="terminy.199.hotovo"]');
  await prekresleno(p);
  sez = await seznam();
  rovno([sez.radku, sez.prvni[0]], [180, 'Termin 198'], 'po zmene v seznamu zustava rozbaleny a splneny termin se zaradi dozadu');
  await p.click('button[data-act=terminy-dalsi]');
  sez = await seznam();
  rovno([sez.radku, sez.dalsi], [200, null], 'dalsim stiskem jsou videt vsechny a tlacitko zmizi');
  await p.click('input[data-path="terminy.199.hotovo"]');
  await prekresleno(p);

  // ---------- kalendar ----------
  const bunka = (x) => p.evaluate((dd) => document.querySelector(`.kal .den[data-den="${dd}"]`).textContent, x);
  await ukaz({ tab: 'kalendar', kal: 'mesic', mesic: '2031-03', den: '2031-03-10' });
  ok((await bunka('2031-03-10')).includes('Jednorazova akce'), 'jednorazova udalost se zbylym koncem rady pred svym datem z kalendare nezmizi');
  ok((await bunka('2031-03-12')).includes('Rada s koncem pred zacatkem') && (await bunka('2031-03-19')).includes('Rada s koncem pred zacatkem'), 'konec rady pred jejim zacatkem se nepouzije');
  // pamet vypoctu po dnech: novy termin a zmena jeho data se v mrizce projevi hned
  const terminu = (x) => p.evaluate((dd) => document.querySelectorAll(`.kal .den[data-den="${dd}"] .chip.termin`).length, x);
  await p.click('.kal .den[data-den="2031-03-17"] .cislo');
  await p.click('button[data-act=kal-pridat-termin]');
  rovno([await terminu('2031-03-17'), await terminu('2031-03-24')], [1, 0], 'novy termin je hned v mrizce kalendare');
  await vypln(p, 'aside.panel input[type=date][data-path^="terminy."]', '2031-03-24');
  rovno([await terminu('2031-03-17'), await terminu('2031-03-24')], [0, 1], 'po zmene data se termin v mrizce presune');
  rovno(await p.evaluate(() => { const od = '2031-03-01', doDne = '2031-03-31', a = kalendarPolozky(od, doDne).length; db.terminy.push({ id: 'zk-pamet', nazev: 'Docasny', datum: '2031-03-05', popis: '', hotovo: false });
    const b = kalendarPolozky(od, doDne).length; db.terminy.pop(); return [b - a, kalendarPolozky(od, doDne).length - a, pametVykresleni]; }), [1, 0, null], 'polozky k prenosu ven se pocitaji pokazde z aktualnich dat');
  // povinne datum udalosti
  await p.click('button[data-act=kal-pridat]');
  const datumUdalosti = 'aside.panel input[type=date][data-povinne]';
  rovno(await p.inputValue(datumUdalosti), '2031-03-17', 'nova udalost ma datum vybraneho dne');
  await vypln(p, datumUdalosti, '');
  rovno([await p.evaluate(() => db.udalosti[db.udalosti.length - 1].datum), await p.inputValue(datumUdalosti), await p.evaluate(() => document.querySelectorAll('.kal .den[data-den="2031-03-17"] .chip.udalost').length)], ['2031-03-17', '2031-03-17', 1],
    'vymazane datum udalosti se neulozi a udalost z kalendare nezmizi');
  await ukaz({ tab: 'kalendar', kal: 'mesic', mesic: '2031-01', den: '2031-01-01' });
  t = await bunka('2031-01-01');
  ok(t.includes('Nový rok') && t.includes('Mimoradny uredni den') && !t.includes('Pravidelne uredni hodiny'), 've svatek odpada pravidelny uredni den, jednorazove zapsany zustava', t);
  ok((await bunka('2031-01-08')).includes('Pravidelne uredni hodiny'), 'tyden po svatku pravidelny uredni den je');

  // ---------- hledani ----------
  await p.fill('#hledat', 'oCoJde');
  rovno(await p.evaluate(() => [!!document.querySelector('#hledani-nic'), document.querySelectorAll('ul.list.hledani a').length]), [true, 0], 'hledani v pravni opore nenachazi nazvy vnitrnich poli');
  const hluboky = await p.evaluate(() => { const n = Object.values(NAVODY).find((x) => Array.isArray(x.pravo) && x.pravo.length); return { nazev: n.nazev, text: String(n.pravo[0][1] || n.pravo[0][0]) }; });
  await p.fill('#hledat', hluboky.text.split(/\s+/).slice(0, 6).join(' '));
  ok(await p.evaluate((nazev) => [...document.querySelectorAll('ul.list.hledani a')].some((a) => a.textContent.trim() === nazev), hluboky.nazev), 'text z vnorene casti pravni opory (predpisy) se dal najde', hluboky);
  await p.fill('#hledat', 'Akce zatim bez data');
  await p.click('ul.list.hledani a');
  rovno(await p.evaluate(() => [view.tab, view.den === dnes(), view.mesic === dnes().slice(0, 7), document.querySelectorAll('.kal .den').length >= 28]), ['kalendar', true, true, true], 'nalezena udalost bez data otevre kalendar na dnesku');

  // ---------- rozepsana pole bez vazby na data ----------
  await zalozka(p, 'obec');
  await p.waitForSelector('#zal-ponechat');
  await p.waitForSelector('#sdil-slozka');
  await p.fill('#zal-ponechat', '33');
  await p.click('input[data-path="obec.usneseniSRokem"]');
  await prekresleno(p);
  rovno(await p.inputValue('#zal-ponechat'), '33', 'prekresleni po zmene jineho pole rozepsane pole nesmaze');
  await p.click('input[data-path="obec.usneseniSRokem"]');
  await prekresleno(p);
  await p.evaluate(() => render());
  rovno(await p.inputValue('#zal-ponechat'), '33', 'ani prekresleni po praci na pozadi');
  await p.evaluate(() => { zalStav.ponechat = 20; render(); });
  rovno(await p.inputValue('#zal-ponechat'), '20', 'kdyz aplikace zmeni vychozi hodnotu pole, plati nova');
  await p.evaluate(() => { zalStav.ponechat = 14; render(); });
  await p.fill('#zal-ponechat', '33');
  p.prijmout = false;
  await p.click('button[data-act=clen-smazat][data-i="6"]');
  p.prijmout = true;
  rovno([await p.inputValue('#zal-ponechat'), await p.evaluate(() => db.zastupitele.length)], ['14', 7], 'po kliku na tlacitko se formular vykresli cisty jako dosud');
  // hledani vraci stranku, ze ktere zacalo
  await p.fill('#zal-ponechat', '33');
  const posun = await p.evaluate(() => { const s = document.querySelector('#scroll'); s.scrollTop = 240; return s.scrollTop; });
  await p.fill('#hledat', 'rozpocet');
  ok((await text()).startsWith('Hledání'), 'hledani ukazuje vysledky misto zalozky');
  await p.keyboard.press('Escape');
  rovno([await p.inputValue('#zal-ponechat'), await p.evaluate(() => document.querySelector('#scroll').scrollTop)], ['33', posun], 'zavreni hledani klavesou Esc vrati rozepsane pole i posun stranky');
  await p.fill('#hledat', 'rozpocet');
  await p.click('button[data-act=hledani-zavrit]');
  await p.waitForFunction((y) => document.querySelector('#scroll').scrollTop === y, posun, { timeout: 3000 }).catch(() => {});
  rovno([await p.inputValue('#zal-ponechat'), await p.evaluate(() => document.querySelector('#scroll').scrollTop)], ['33', posun], 'stejne tak zavreni tlacitkem');
  // prihlaseny modul se dozvi o kazde zmene dat
  await p.evaluate(() => { window.zkZmen = 0; window.zkHlasic = () => { window.zkZmen += 1; }; PO_ZMENE.push(window.zkHlasic); });
  await p.fill('input[data-path="obec.telefon"]', '111 222 333');
  rovno(await p.evaluate(() => { PO_ZMENE.splice(PO_ZMENE.indexOf(window.zkHlasic), 1); return window.zkZmen; }), 1, 'zmena pole ohlasi zmenu dat prihlasenym modulum');
  await ulozeno(p);

  // ---------- chyba v zobrazeni jedne stranky ----------
  rovno(p.chyby, [], 'do teto chvile bez chyb v konzoli');
  await p.evaluate(() => { window.zkPuvodni = vUsneseni; window.vUsneseni = () => { throw new Error('zkusebni chyba pohledu'); }; });
  await p.click('nav button[data-tab=usneseni]');
  t = await obsah();
  ok(t.includes('Tuto stránku se nepodařilo zobrazit') && t.includes('zkusebni chyba pohledu') && t.includes('Ostatní záložky fungují dál'), 'chyba v zobrazeni stranky ukaze kartu s vysvetlenim', t.slice(0, 200));
  rovno(await p.evaluate(() => [document.querySelectorAll('#app input, #app textarea, #app select').length, pametVykresleni, document.querySelector('nav button.on').dataset.tab]), [0, null, 'usneseni'], 'na strance nezustal stary formular a navigace ukazuje spravnou zalozku');
  ok(p.chyby.length === 1 && p.chyby[0].includes('zkusebni chyba pohledu') && !p.chyby[0].startsWith('pageerror'), 'chyba je zapsana v konzoli a aplikaci neshodi', p.chyby);
  p.chyby.length = 0;
  await p.click('nav button[data-tab=obec]');
  await p.fill('input[data-path="obec.telefon"]', '313 111 222');
  await ulozeno(p);
  rovno([(await text()).startsWith('Nastavení'), (await data()).obec.telefon], [true, '313 111 222'], 'ostatni zalozky i ukladani funguji dal');
  await p.evaluate(() => { window.vUsneseni = window.zkPuvodni; });
  await p.evaluate(() => { const b = document.createElement('button'); b.dataset.act = 'akce-ktera-neni'; document.querySelector('#app').append(b); b.click(); b.remove(); });
  await cekej(60);
  rovno(p.chyby, [], 'klik na prvek s neznamou akci neskonci chybou');

  // ---------- navigace: sestavi se jednou, znacka stoji u aktivni zalozky ----------
  await p.evaluate(() => { document.querySelector('nav button[data-tab=obec]').zkStejny = 1; });
  await p.click('nav button[data-tab=deska]');
  await p.click('nav button[data-tab=posta]');
  await p.evaluate(() => render());
  const nav = await p.evaluate(() => { const z = document.querySelector('#nav-znacka'), a = document.querySelector('nav button.on');
    return { stejny: document.querySelector('nav button[data-tab=obec]').zkStejny === 1, zapnute: document.querySelectorAll('nav button.on').length, oznacene: [...document.querySelectorAll('nav button[aria-current=page]')].map((b) => b.dataset.tab),
      tridy: z ? [...z.classList].sort() : null, posun: z ? z.style.transform : null, cil: `translateY(${a.offsetTop}px)`, vyska: z ? z.style.height === `${a.offsetHeight}px` : null }; });
  rovno([nav.stejny, nav.zapnute, nav.oznacene], [true, 1, ['posta']], 'tlacitka navigace se pri prekresleni nevymenuji a aktivni je prave jedno (aria-current)');
  ok(nav.tridy && nav.tridy.join(' ') === 'videt ziva' && nav.posun === nav.cil && nav.vyska, 'znacka navigace stoji u aktivni zalozky', nav);
  const klid = await p.evaluate(() => ({ stranka: parseFloat(getComputedStyle(document.querySelector('#app')).animationDuration), znacka: parseFloat(getComputedStyle(document.querySelector('#nav-znacka')).transitionDuration) }));
  ok(klid.stranka < 0.001 && klid.znacka < 0.001, 's omezenym pohybem v systemu se stranka ani znacka nehybou', klid);
  // prepnuti barev
  const tema = await p.evaluate(() => document.documentElement.dataset.theme);
  await p.click('#tema');
  rovno(await p.evaluate(() => [document.documentElement.dataset.theme !== 'dark', document.documentElement.classList.contains('tema-prechod')]), [tema === 'dark', true], 'prepnuti rezimu barvy prelne');
  ok(await p.waitForFunction(() => !document.documentElement.classList.contains('tema-prechod'), null, { timeout: 3000 }).then(() => true, () => false), 'prelnuti po chvili skonci');
  await p.click('#tema');

  // ---------- cisla s halerem ----------
  await zalozka(p, 'smlouvy');
  await p.click('button[data-act=sml-nova]');
  const castka = 'input[step="0.01"][data-path$=".castka"]';
  await p.waitForSelector(castka);
  await vypln(p, castka, '1234.567');
  rovno(await p.evaluate(() => db.smlouvy.zaznamy[db.smlouvy.zaznamy.length - 1].castka), 1234.57, 'castka v poli s halerem se zaokrouhli na dve desetinna mista, ne dolu na cele koruny');
  await vypln(p, castka, '');
  rovno(await p.evaluate(() => db.smlouvy.zaznamy[db.smlouvy.zaznamy.length - 1].castka), null, 'prazdne pole castky je bez hodnoty');

  // ---------- datum psane z klavesnice ----------
  // Stranka ukazuje lhutu pro pozvanku spocitanou z data: podle ni se pozna, jestli se uz prekreslila.
  await p.evaluate(() => { db.zasedani[1].datum = '2030-05-20'; view = { tab: 'zasedani', id: 'zs2', zasKrok: 1, zasUdaje: true }; render(); });
  const poleData = 'input[type=date][data-path="zasedani.1.datum"]';
  const lhuta = () => p.evaluate(() => { const m = /Vyvěsit nejpozději (\d+\. \d+\. \d+)/.exec(document.querySelector('#app').textContent); return { naStrance: m && m[1], zDat: fmt(plusDny(db.zasedani[1].datum, -8)), datum: db.zasedani[1].datum, ceka: cekaPrekresleni }; });
  await p.focus(poleData);
  await p.keyboard.press('1');   // prvni cislice v prvni casti pole (den nebo mesic podle jazyka prohlizece): datum je platne, pole hlasi zmenu
  let l = await lhuta();
  ok(l.datum !== '2030-05-20' && l.ceka && l.naStrance === '12. 5. 2030', 'zmena data z klavesnice se zapise, ale stranka se behem psani neprekresli', l);
  await p.keyboard.press('Enter');
  await prekresleno(p);
  l = await lhuta();
  ok(!l.ceka && l.naStrance === l.zDat && l.naStrance !== '12. 5. 2030', 'po Enteru se stranka prekresli podle napsaneho data', l);
  await p.keyboard.press('ArrowUp');
  const predOdchodem = await lhuta();
  await p.keyboard.press('Shift+Tab');
  await prekresleno(p);
  l = await lhuta();
  ok(predOdchodem.ceka && predOdchodem.naStrance !== predOdchodem.zDat && l.naStrance === l.zDat, 'po opusteni pole se stranka prekresli take', [predOdchodem, l]);
  // cele datum cislici po cislici (den a mesic stejne, aby nezalezelo na poradi casti pole)
  await p.evaluate(() => { db.zasedani[1].datum = '2030-05-20'; render(); });
  await p.focus(poleData);
  await p.keyboard.type('11112031', { delay: 60 });
  const psane = await p.evaluate(() => db.zasedani[1].datum);
  await p.keyboard.press('Enter');
  await cekej(100);
  rovno(psane, '2031-11-11', 'cele datum psane z klavesnice se zapise spravne (po vyplneni casti pole se kurzor nevrati na zacatek)');
  await ulozeno(p);
  // pocet clenu v nadpisu (jen v pameti, nic se neuklada)
  await p.evaluate(() => { db.zastupitele.splice(3); view = { tab: 'obec' }; render(); });
  ok((await obsah()).includes('Zastupitelstvo (3 členové)'), 'pocet clenu zastupitelstva se sklonuje');
  rovno(p.chyby, [], 'bez chyb v konzoli');
  await p.close();

  // ---------- pohyb (stranka se zapnutym pohybem) ----------
  const q = await stranka({ pohyb: true });
  // uvodni objeveni stranky musi dobehnout, jinak by se pocitalo k prvnimu prechodu
  await q.evaluate(() => Promise.all(document.querySelector('#app').getAnimations().map((x) => x.finished.catch(() => {}))));
  await q.waitForTimeout(100);
  await q.evaluate(() => { window.zkStart = []; document.addEventListener('animationstart', (e) => { if (e.target.id === 'app') window.zkStart.push(e.animationName); }); });
  const vstup = () => q.getAttribute('#app', 'data-vstup');
  const vstup0 = await vstup();
  await q.click('nav button[data-tab=zasedani]');
  await q.waitForFunction(() => window.zkStart.length >= 1, null, { timeout: 5000 }).catch(() => {});
  const vstup1 = await vstup();
  rovno([['a', 'b'].includes(vstup0), vstup1 !== vstup0, await q.evaluate(() => window.zkStart), await q.evaluate(() => getComputedStyle(document.querySelector('#app')).animationName)], [true, true, ['vstup-' + vstup1], 'vstup-' + vstup1],
    'prechod na jinou stranku spusti objeveni obsahu');
  ok(await q.evaluate(() => parseFloat(getComputedStyle(document.querySelector('#app')).animationDuration) >= 0.1 && parseFloat(getComputedStyle(document.querySelector('#nav-znacka')).transitionDuration) >= 0.1), 'bez omezeni pohybu maji stranka i znacka navigace skutecnou dobu pohybu');
  await q.evaluate(() => { render(); render(); });
  await q.waitForTimeout(350);
  rovno([await vstup(), await q.evaluate(() => window.zkStart.length)], [vstup1, 1], 'prekresleni teze stranky objeveni znovu nespusti');
  await q.click('tr[data-act=otevrit][data-id=zs1]');
  await q.waitForFunction(() => window.zkStart.length >= 2, null, { timeout: 5000 }).catch(() => {});
  rovno([await vstup(), await q.evaluate(() => window.zkStart)], [vstup0, ['vstup-' + vstup1, 'vstup-' + vstup0]], 'otevreni detailu je dalsi stranka: objeveni se spusti znovu (stridaji se dve stejne animace)');
  // kalendar: pri prichodu na zalozku se nehybou jednotlive casti, pri zmene dne panel, pri zmene mesice mrizka
  await q.click('nav button[data-tab=kalendar]');
  const tridy = () => q.evaluate(() => ({ kal: document.querySelector('.kal').className.trim(), panel: document.querySelector('aside.panel').className.trim() }));
  rovno(await tridy(), { kal: 'kal', panel: 'panel noprint' }, 'pri prichodu na zalozku se objevuje stranka cela, ne jeji casti');
  await q.click('.kal .den:not(.vybrany):not(.mimo) .cislo');
  rovno(await tridy(), { kal: 'kal', panel: 'panel noprint objevit' }, 'vyber jineho dne objevi jen panel dne');
  await q.click('.kal .den.vybrany .cislo');
  rovno(await tridy(), { kal: 'kal', panel: 'panel noprint' }, 'opakovany klik na stejny den uz nic nerozhybe');
  await q.click('button[data-act=kal-mesic][data-o="1"]');
  rovno((await tridy()).kal, 'kal posun-vpred', 'dalsi mesic prijede zprava');
  await q.click('button[data-act=kal-mesic][data-o="-1"]');
  rovno((await tridy()).kal, 'kal posun-zpet', 'predchozi mesic zleva');
  await q.evaluate(() => render());
  rovno(await tridy(), { kal: 'kal', panel: 'panel noprint' }, 'prekresleni tehoz mesice a dne je bez pohybu');
  await q.click('nav button[data-tab=usneseni]');
  const karta = () => q.evaluate(() => document.querySelector('#app .card').classList.contains('objevit'));
  rovno(await karta(), false, 'zalozka Usneseni: pri prichodu bez pohybu karty');
  await q.click('button[data-act=uv][data-v=ukoly]');
  rovno(await karta(), true, 'prepnuti na ukoly kartu objevi');
  await q.evaluate(() => render());
  rovno([await karta(), q.chyby], [false, []], 'prekresleni tehoz pohledu uz ne; bez chyb v konzoli');
  await q.close();
  await zastavServer();
}

// ---------- sluzba: velke pozadavky, zapis dat, slozka bez hlavniho souboru ----------
async function castSluzba() {
  console.log('Z26 sluzba: velke pozadavky, zapis pres docasny soubor, slozka dat bez hlavniho souboru');
  const D = novaData('z26s', vychozi());
  await spustServer(D);
  let r = await pozadavek('/api/ai/nastaveni', { method: 'POST', body: JSON.stringify({ x: 'a'.repeat(4200000) }) }).catch((e) => ({ stav: 0, text: e.message }));
  ok(r.stav === 413 && /příliš velký/.test(r.text) && /nejvýše 4 MB/.test(r.text), 'prilis velky pozadavek dostane srozumitelnou odpoved 413 misto preruseneho spojeni', [r.stav, r.text.slice(0, 120)]);
  const velka = vychozi(); velka.obec.poznamka = 'ž'.repeat(11000000);   // 22 MB v UTF-8
  r = await uloz(velka).catch((e) => ({ stav: 0, text: e.message }));
  rovno([r.stav, fs.statSync(path.join(D, 'obec.json')).size > 22000000, cti(path.join(D, 'obec.json')).obec.poznamka === velka.obec.poznamka], [200, true, true], 'data vetsi nez 20 MB se ulozi cela a bez poskozeni znaku');
  rovno([(await uloz(vychozi())).stav, (await pozadavek('/api/verze')).stav, fs.existsSync(path.join(D, 'obec.json.tmp'))], [200, 200, false], 'sluzba bezi dal a po zapisu nezustava docasny soubor');
  await zastavServer();

  // zapis, pri kterem system prejmenovani odmita (soubor ma otevreny jiny program): sluzba spustena s napodobenou chybou
  const selhani = path.join(S, 't', 'z26s-selhani.txt');
  fs.writeFileSync(selhani, '0');
  const kod = `const fs = require('fs'), puvodni = fs.renameSync, pocet = process.env.ZK_SELHANI;
    fs.renameSync = (z, na) => {
      if (String(na).endsWith('obec.json')) { const n = +fs.readFileSync(pocet, 'utf8') || 0; if (n > 0) { fs.writeFileSync(pocet, String(n - 1)); const e = new Error('EBUSY: zkouska'); e.code = 'EBUSY'; throw e; } }
      return puvodni(z, na);
    };
    require('./server.js').start(() => {});`;
  const sluzba = spawn(process.execPath, ['-e', kod], { cwd: REPO, env: { ...process.env, AGENDA_PORT: String(PORT), AGENDA_DATA: D, ZK_SELHANI: selhani }, stdio: 'ignore' });
  try {
    ok(await az(async () => (await pozadavek('/api/verze')).stav === 200, 15000), 'sluzba s napodobenou chybou prejmenovani bezi');
    const d = vychozi();
    fs.writeFileSync(selhani, '2');
    d.obec.telefon = 'PO DVOU ODMITNUTICH';
    r = await uloz(d);
    rovno([r.stav, fs.readFileSync(selhani, 'utf8'), cti(path.join(D, 'obec.json')).obec.telefon], [200, '0', 'PO DVOU ODMITNUTICH'], 'kdyz system prejmenovani dvakrat odmitne, zapis se zopakuje a data se ulozi');
    fs.writeFileSync(selhani, '99');
    d.obec.telefon = 'NEZAPSANO';
    r = await uloz(d);
    rovno([r.stav, fs.readFileSync(selhani, 'utf8'), cti(path.join(D, 'obec.json')).obec.telefon], [400, '93', 'PO DVOU ODMITNUTICH'], 'kdyz to nejde ani po sesti pokusech, sluzba ohlasi chybu a puvodni soubor zustane cely');
    fs.writeFileSync(selhani, '0');
    d.obec.telefon = 'ZAPSANO POTOM';
    r = await uloz(d);
    rovno([r.stav, cti(path.join(D, 'obec.json')).obec.telefon], [200, 'ZAPSANO POTOM'], 'dalsi zapis uz projde');
  } finally {
    await new Promise((x) => { sluzba.once('exit', x); sluzba.kill(); setTimeout(x, 3000); });
  }

  // slozka, ve ktere aplikace uz pracovala, ale hlavni soubor chybi: nesmi vzniknout prazdna vychozi data
  const kopie = vychozi(); kopie.obec.telefon = 'Z DENNI KOPIE';
  const vcera = den(-1);
  const stavDat = async () => JSON.parse((await pozadavek('/api/data/stav')).text);
  let X = novaData('z26x1', false, { [`zalohy/obec-${vcera}.json`]: kopie });
  await spustServer(X);
  rovno([fs.existsSync(path.join(X, 'obec.json')), await stavDat()], [false, { poskozeno: true, kopie: [{ nazev: `obec-${vcera}.json`, den: vcera }] }], 'slozka s denni kopii, ale bez hlavniho souboru: prazdna data se potichu nezalozi');
  const p = await stranka({ cekat: false });
  await p.waitForSelector('button[data-act=data-nahrada][data-n]', { timeout: 10000 });
  const karta = await p.evaluate(() => document.querySelector('#app').textContent);
  ok(karta.includes('Soubor s daty obce nejde přečíst') && karta.includes(`Vrátit stav z ${fmt(vcera)}`), 'aplikace rekne, ze soubor s daty chybi, a nabidne navrat k denni kopii', karta.slice(0, 200));
  await Promise.all([p.waitForEvent('load'), p.click(`button[data-act=data-nahrada][data-n="obec-${vcera}.json"]`)]);
  await p.waitForSelector('nav button');
  rovno((await data()).obec.telefon, 'Z DENNI KOPIE', 'po potvrzeni se data vrati z denni kopie');
  await p.close();
  X = novaData('z26x2', false, { 'prilohy/dok1/smlouva.txt': 'priloha bez dat' });
  await spustServer(X);
  rovno([fs.existsSync(path.join(X, 'obec.json')), (await stavDat()).poskozeno], [false, true], 'slozka s prilohami, ale bez hlavniho souboru: take ne');
  X = novaData('z26x3', false, { 'zalohovani.json': { slozka: '', ponechat: 14 } });
  await spustServer(X);
  rovno([fs.existsSync(path.join(X, 'obec.json')), (await stavDat()).poskozeno], [false, true], 'slozka s nastavenim, ale bez hlavniho souboru: take ne');
  X = novaData('z26x4', false);
  await spustServer(X);
  ok(fs.readFileSync(path.join(X, 'obec.json')).equals(fs.readFileSync(SEED)), 'cerstva prazdna slozka vychozi data dostane jako driv');
  await zastavServer();
}

// ---------- zalohy ----------
async function castZalohy() {
  console.log('Z26 zalohy: otisk slozky dat, vratna obnova, zmena behem zastaveneho ukladani, zbytky, prejmenovani');
  const ZAL = path.join(S, 'zal', 'z26');
  fs.rmSync(ZAL, { recursive: true, force: true });
  const ZA = path.join(ZAL, 'a');
  const zal = (cesta, body = {}) => pozadavek('/api/zaloha/' + cesta, { method: 'POST', body });
  const stavZal = async () => JSON.parse((await pozadavek('/api/zaloha/stav')).text);
  const zaloh = (slozka) => fs.readdirSync(slozka).filter((n) => /^Obecni-agenda-zaloha-\d{4}-\d{2}-\d{2}_\d{6}$/.test(n)).length;
  const d0 = vychozi(); d0.obec.telefon = 'V ZALOZE';
  const Z = novaData('z26z', d0, { 'prilohy/dok1/a.txt': 'priloha ze zalohy' });
  await spustServer(Z);
  let r = await zal('nastav', { slozka: ZA, ponechat: 5, sifrovat: false });
  rovno([r.stav, cti(path.join(Z, 'zalohovani.json')).otiskDat, JSON.parse(r.text).jinaSlozkaDat], [200, otiskSlozky(Z), false], 'nastaveni zaloh si pamatuje, ke ktere slozce dat patri');
  r = await zal('proved');
  const prvni = JSON.parse(r.text).nazev;
  rovno([r.stav, fs.existsSync(path.join(ZA, prvni, 'obec.json')), fs.readdirSync(ZA).some((n) => n.endsWith('.nedokonceno'))], [200, true, false], 'zaloha je ve slozce pod konecnym nazvem');
  // po zaloze se data zmeni a pribude priloha; zaloha se pak "poskodi" tak, aby obnova selhala az po vymene priloh a hlavniho souboru
  const d1 = await data(); d1.obec.telefon = 'PO ZALOZE'; await uloz(d1);
  await pozadavek('/api/priloha?z=dok2&n=nova.txt', { method: 'POST', body: 'priloha pridana po zaloze' });
  fs.mkdirSync(path.join(ZA, prvni, 'email.json'));
  const pred = fs.readFileSync(path.join(Z, 'obec.json'));
  const zbytky = () => [fs.existsSync(path.join(Z, 'prilohy.obnova')), fs.existsSync(path.join(Z, 'prilohy.pred-obnovou')), fs.readdirSync(Z).filter((n) => n.endsWith('.tmp'))];
  const prilohy = () => ['dok1/a.txt', 'dok2/nova.txt'].map((c) => { try { return fs.readFileSync(path.join(Z, 'prilohy', c), 'utf8'); } catch (e) { return null; } });
  r = await zal('obnov', { nazev: prvni });
  ok(r.stav === 502 && /Obnova se nepovedla, data zůstala v původním stavu/.test(r.text), 'obnova, ktera selze uprostred, to rekne', [r.stav, r.text]);
  ok(fs.readFileSync(path.join(Z, 'obec.json')).equals(pred), 'po nepovedene obnove je hlavni soubor dat puvodni', cti(path.join(Z, 'obec.json')).obec.telefon);
  rovno([prilohy(), zbytky()], [['priloha ze zalohy', 'priloha pridana po zaloze'], [false, false, []]], 'a prilohy take; pomocne slozky ani docasne soubory nezustaly');

  // totez z okna: zmena napsana ve chvili, kdy je ukladani kvuli obnove zastavene, se po nepovedene obnove ulozi sama
  const p = await stranka();
  await zalozka(p, 'obec');
  await p.waitForSelector('button[data-act=zal-obnovit]');
  const zapisy = [];
  p.on('request', (q) => { if (q.method() === 'PUT' && q.url().endsWith('/api/data')) zapisy.push(q.url()); });
  let pust; const drzeno = new Promise((x) => { pust = x; });
  await p.route('**/api/zaloha/obnov', async (c) => { await drzeno; await c.continue(); });
  const pozadana = p.waitForRequest('**/api/zaloha/obnov');
  await p.click('button[data-act=zal-obnovit]');
  await pozadana;
  ok(p.dialogy.length === 1 && p.dialogy[0].text.startsWith('Obnovit data ze zálohy'), 'obnova se nejdriv zepta', p.dialogy);
  await p.fill('input[data-path="obec.telefon"]', 'PSANO BEHEM OBNOVY');
  await cekej(700);
  rovno([zapisy.length, await p.evaluate(() => [ulozeniStop, ulozeniZameskano])], [0, [true, true]], 'behem obnovy se nic nezapisuje a zmena ceka');
  pust();
  await p.waitForFunction(() => [...document.querySelectorAll('#app p.hlaska')].some((x) => /Obnova se nepovedla, data zůstala v původním stavu/.test(x.textContent)), null, { timeout: 15000 });
  await ulozeno(p);
  rovno([(await data()).obec.telefon, zapisy.length, await p.evaluate(() => [ulozeniStop, ulozeniZameskano])], ['PSANO BEHEM OBNOVY', 1, [false, false]], 'po nepovedene obnove se zmena napsana mezitim ulozi sama, bez dalsiho zasahu');
  rovno(prilohy(), ['priloha ze zalohy', 'priloha pridana po zaloze'], 'prilohy zustaly i podruhe');
  await p.close();

  // obnova, ktera projde: stav pred ni zustava odlozeny i s prilohami
  fs.rmdirSync(path.join(ZA, prvni, 'email.json'));
  r = await zal('obnov', { nazev: prvni });
  const odlozeno = r.stav === 200 ? path.join(Z, 'zalohy', JSON.parse(r.text).odlozeno) : '';
  rovno([r.stav, (await data()).obec.telefon, prilohy(), zbytky()], [200, 'V ZALOZE', ['priloha ze zalohy', null], [false, false, []]], 'obnova nahradi data i prilohy stavem ze zalohy');
  rovno([cti(path.join(odlozeno, 'obec.json')).obec.telefon, fs.readFileSync(path.join(odlozeno, 'prilohy', 'dok2', 'nova.txt'), 'utf8')], ['PSANO BEHEM OBNOVY', 'priloha pridana po zaloze'], 'stav pred obnovou je odlozeny vcetne priloh, obnovu jde vzit zpet');

  // zbytky po nedokoncene zaloze: vlastni a stare se uklidi, cerstve a cizi zustanou
  const stara = path.join(ZA, 'Ukazkova-zaloha-2026-01-01_000000.nedokonceno'), cerstva = path.join(ZA, 'Ukazkova-zaloha-2026-01-02_000000.mzal.nedokonceno'), cizi = path.join(ZA, 'Jiny-program.nedokonceno');
  const davno = new Date(Date.now() - 2 * 3600000);
  fs.mkdirSync(stara); fs.writeFileSync(path.join(stara, 'obec.json'), '{}'); fs.utimesSync(stara, davno, davno);
  fs.writeFileSync(cerstva, 'x');
  fs.writeFileSync(cizi, 'x'); fs.utimesSync(cizi, davno, davno);
  await dalsiVterina();
  r = await zal('proved');
  rovno([r.stav, fs.existsSync(stara), fs.existsSync(cerstva), fs.existsSync(cizi), zaloh(ZA)], [200, false, true, true, 2], 'dalsi zaloha uklidi vlastni zbytek starsi nez hodinu, cerstvy a cizi necha');
  await zastavServer();

  // kopie slozky dat na jinem miste sama nezalohuje, dokud se nastaveni neulozi znovu
  const K = path.join(S, 't', 'z26zk');
  fs.rmSync(K, { recursive: true, force: true });
  fs.cpSync(Z, K, { recursive: true });
  await spustServer(K);
  rovno((await stavZal()).jinaSlozkaDat, true, 'zkopirovana slozka dat ma zalohovani pozastavene');
  r = await zal('proved');
  ok(r.stav === 502 && /pozastavené/.test(r.text) && zaloh(ZA) === 2, 'rucni zaloha z kopie se odmitne a do slozky zaloh nic nepribude', [r.stav, r.text, zaloh(ZA)]);
  const k = await stranka();
  await k.waitForFunction(() => document.querySelector('#app').innerText.includes('Zálohování je pozastavené'), null, { timeout: 8000 });
  ok(await k.evaluate(() => [...document.querySelectorAll('#app li')].some((x) => x.innerText.includes('Zálohování je pozastavené') && x.innerText.includes('pozastaveno'))), 'Prehled v kopii upozorni na pozastavene zalohovani');
  await zalozka(k, 'obec');
  await k.waitForSelector('#zal-ponechat');
  const kartaZaloh = () => k.evaluate(() => { const c = [...document.querySelectorAll('#app .card')].find((x) => x.querySelector('h2') && x.querySelector('h2').textContent === 'Zálohy'); return { znacka: c.querySelector('.between .tag').textContent, text: c.innerText }; });
  let kz = await kartaZaloh();
  ok(kz.znacka === 'pozastaveno' && kz.text.includes('zkopírována z jiného místa') && kz.text.includes('Uložit nastavení'), 'karta zaloh vysvetli proc a jak zalohovani znovu zapnout', kz.znacka);
  await k.click('button[data-act=zal-ulozit]');
  await k.waitForFunction(() => [...document.querySelectorAll('#app p.hlaska')].some((x) => x.textContent.includes('Nastavení uloženo.')), null, { timeout: 8000 });
  kz = await kartaZaloh();
  rovno([kz.znacka !== 'pozastaveno', kz.text.includes('zkopírována z jiného místa'), (await stavZal()).jinaSlozkaDat, cti(path.join(K, 'zalohovani.json')).otiskDat], [true, false, false, otiskSlozky(K)], 'po novem ulozeni nastaveni patri zalohovani teto slozce dat');
  await dalsiVterina();
  r = await zal('proved');
  rovno([r.stav, zaloh(ZA), k.chyby], [200, 3, []], 'a zalohovat jde zase');
  await k.close();
  await zastavServer();

  // cast aplikace pro zalohy spustena primo ve zkousce
  const zaloha = require(path.join(REPO, 'zaloha.js'));
  const ZB = path.join(ZAL, 'b'), ZC = path.join(ZAL, 'c');
  fs.mkdirSync(ZB, { recursive: true }); fs.mkdirSync(ZC, { recursive: true });
  const L = novaData('z26zl', vychozi(), { 'zalohovani.json': { slozka: ZB, ponechat: 3 } });
  zaloha.init(L, 'otisk-teto-slozky');
  rovno(cti(path.join(L, 'zalohovani.json')).otiskDat, 'otisk-teto-slozky', 'nastaveni ze starsi verze se prihlasi ke slozce dat, ve ktere prave je');
  zaloha.init(L, 'otisk-jine-slozky');
  await zaloha.automaticky();
  rovno(zaloh(ZB), 0, 'kopie dat se sama od sebe nezalohuje');
  zaloha.init(L, 'otisk-teto-slozky');
  await zaloha.automaticky();
  rovno(zaloh(ZB), 1, 'puvodni slozka dat se zalohuje sama dal');
  fs.writeFileSync(path.join(L, 'zalohovani.json'), JSON.stringify({ slozka: ZC, ponechat: 3, otiskDat: 'otisk-teto-slozky' }));
  const puvodni = fs.renameSync;
  let odmitnuto = 0, vysledek = null, chyba = '';
  fs.renameSync = (z, na) => { if (String(na).startsWith(ZC) && odmitnuto < 2) { odmitnuto += 1; const e = new Error('EBUSY: zkouska'); e.code = 'EBUSY'; throw e; } return puvodni(z, na); };
  try { vysledek = await zaloha.proved(); } catch (e) { chyba = e.message; } finally { fs.renameSync = puvodni; }
  ok(!!vysledek && odmitnuto === 2 && fs.existsSync(path.join(ZC, vysledek.nazev, 'obec.json')) && !fs.readdirSync(ZC).some((n) => n.endsWith('.nedokonceno')), 'zaloha se dokonci, i kdyz system jeji prejmenovani dvakrat odmitne', chyba || odmitnuto);
}

// ---------- prace na vice pocitacich ----------
async function castSdileni() {
  console.log('Z26 prace na vice pocitacich: pocitadla revizi, rozesly stav, cekani na zapis, preskocene nacteni, sifrovani');
  const koren = path.join(S, 'disk', 'z26');
  fs.rmSync(koren, { recursive: true, force: true });
  const disk = path.join(koren, 'Ukázková data');
  const souborManifestu = path.join(disk, 'Obecni-agenda-stav.json');
  const manifest = () => cti(souborManifestu);
  const pocitac = (jmeno) => ({ ...RYCHLE, AGENDA_POCITAC: jmeno });
  const sd = async (cesta, body = {}) => JSON.parse((await pozadavek('/api/sdileni/' + cesta, { method: 'POST', body })).text);
  const stavSd = async () => JSON.parse((await pozadavek('/api/sdileni/stav')).text);
  const zmenA = async (telefon) => { const d = await data(); d.obec.telefon = telefon; await uloz(d); };
  const odlozene = (dir) => (fs.existsSync(path.join(dir, 'zalohy')) ? fs.readdirSync(path.join(dir, 'zalohy')).filter((n) => n.startsWith('pred-nactenim-')).sort() : []);
  const sifrovany = (m) => fs.readFileSync(path.join(disk, 'stavy', m.soubor)).subarray(0, 4).toString() === 'MSD1';
  const bloby = () => (fs.existsSync(path.join(disk, 'prilohy')) ? fs.readdirSync(path.join(disk, 'prilohy')).flatMap((s) => fs.readdirSync(path.join(disk, 'prilohy', s)).map((n) => path.join(disk, 'prilohy', s, n))) : []);
  const hlaseni = (p, vzor) => p.waitForFunction((v) => new RegExp(v).test(document.querySelector('#oznameni').innerText), vzor.source, { timeout: 10000 });
  const dA = vychozi(); dA.obec.telefon = 'A0';
  const A = novaData('z26sa', dA, { 'prilohy/dok1/a.txt': 'priloha A' });
  const B = novaData('z26sb');
  fs.copyFileSync(SEED, path.join(B, 'obec.json'));   // druhy pocitac: cerstva instalace

  // ---------- pocitadla revizi ----------
  await spustServer(A, pocitac('KANCELAR'));
  let s = await sd('nastav', { slozka: disk, zapnuto: true, sifrovat: false });
  const m1 = manifest();
  let nA = cti(path.join(A, 'sdileni.json'));
  const pisarA = nA.pisar;
  rovno([s.stav, /^[0-9a-f]{12}$/.test(pisarA || ''), m1.citace, nA.citac, nA.zakladCitace], ['v-poradku', true, { [pisarA]: 1 }, 1, { [pisarA]: 1 }], 'prvni revize na Disku nese pocitadlo pocitace, ktery ji zapsal');
  // druhy pocitac napodobi stejna cast aplikace spustena primo ve zkousce
  process.env.AGENDA_POCITAC = 'NOTEBOOK';
  const sdileni = require(path.join(REPO, 'sdileni.js'));
  sdileni.init({ data: B, verze: VERZE, otiskDat: otiskSlozky(B), seed: SEED, heslo: () => null });
  await sdileni.nastav({ slozka: disk, zapnuto: true, sifrovat: false });
  s = await sdileni.priprav();
  rovno([s.stav, !!s.prave, cti(path.join(B, 'obec.json')).obec.telefon], ['v-poradku', true, 'A0'], 'druhy pocitac si stav nacetl');
  // zmena na druhem pocitaci: nejdriv si vezme, co je na Disku, pak zmeni telefon a odesle
  const zmenB = async (telefon) => {
    await sdileni.rozhodni('disk');
    const d = cti(path.join(B, 'obec.json')); d.obec.telefon = telefon;
    fs.writeFileSync(path.join(B, 'obec.json'), JSON.stringify(d, null, 2));
    return sdileni.zkontroluj();
  };
  rovno((await zmenB('B1')).stav, 'v-poradku', 'druhy pocitac odeslal zmenu');
  const m2 = manifest();
  const pisarB = cti(path.join(B, 'sdileni.json')).pisar;
  rovno([m2.pocitac, m2.citace], ['NOTEBOOK', { [pisarA]: 1, [pisarB]: 1 }], 'jeho revize navazuje: nese pocitadla obou pocitacu');
  s = await sd('priprava');
  rovno([s.stav, !!s.prave, (await data()).obec.telefon], ['v-poradku', true, 'B1'], 'stav, ktery navazuje na posledni odeslani odsud, se nacte bez ptani');
  rovno([odlozene(A).length, odlozene(A)[0] ? cti(path.join(A, 'zalohy', odlozene(A)[0], 'obec.json')).obec.telefon : ''], [1, 'A0'], 'dosavadni stav se pred nactenim odlozi do data/zalohy');

  // ---------- rozesly stav: posledni odeslani odsud na druhy pocitac nedorazilo ----------
  await zmenA('A2');
  ok(await az(() => manifest().pocitac === 'KANCELAR'), 'zmena z prvniho pocitace je na Disku');
  await az(async () => (await stavSd()).stav === 'v-poradku' && cti(path.join(A, 'sdileni.json')).zaklad === manifest().revize);
  // druhy pocitac tuhle revizi jeste nedostal (Disk ji nestihl prenest) a pracoval dal ze starsi
  fs.writeFileSync(souborManifestu, JSON.stringify(m2, null, 2));
  rovno((await zmenB('B3')).stav, 'v-poradku', 'druhy pocitac odeslal zmenu ze starsiho zakladu');
  const m4 = manifest();
  rovno([m4.predchozi, m4.citace], [m2.revize, { [pisarA]: 1, [pisarB]: 2 }], 'jeho revize posledni odeslani prvniho pocitace neobsahuje');
  s = await sd('priprava');
  rovno([s.stav, s.rozesly, (await data()).obec.telefon, manifest().revize, odlozene(A).length], ['konflikt', true, 'A2', m4.revize, 1], 'stav z Disku, ktery z posledniho odeslani odsud nevychazi, se sam nenacte: dvoji stav, nic se neprepsalo');
  let p = await stranka();
  await hlaseni(p, /nevychází z toho, co tento počítač naposledy odeslal/);
  ok(await p.evaluate(() => document.querySelectorAll('#oznameni button[data-act=sdil-rozhodnout]').length === 2), 'hlaseni vysvetli, ze posledni odeslani nedorazilo, a nabidne obe moznosti');
  // pruh hlaseni se pri opakovanem zjisteni stavu neprepisuje; pred zavrenim okna pribude jen nove hlaseni
  ok(await p.evaluate(() => { const el = document.querySelector('#oznameni'); el.firstElementChild.zkStejny = 1; sdilZobraz(); sdilZobraz(); return el.firstElementChild.zkStejny === 1; }), 'opakovane zjisteni stavu hlaseni neprekresluje');
  const zav = await p.evaluate(() => { sdilZavira(); const el = document.querySelector('#oznameni'); return { text: el.innerText, nove: [...el.children].filter((x) => x.classList.contains('objevit')).map((x) => x.textContent.slice(0, 13)), disk: document.querySelector('#stav-disku').textContent }; });
  ok(zav.text.includes('Odesílám stav na Disk, okno se pak samo zavře') && zav.disk === 'Odesílám na Disk…', 'pred zavrenim okna aplikace rekne, ze jeste odesila na Disk', zav);
  rovno(zav.nove, ['Odesílám stav'], 'a objevi se jen toto nove hlaseni');
  rovno(p.chyby, [], 'bez chyb v konzoli');
  await p.close();
  await zmenA('A5');
  s = await sd('zkontrolovat');
  rovno([s.stav, !!s.rozesly, !!s.mistniZmena], ['konflikt', false, true], 'kdyz se zmeni i mistni data, hlasi se to jako zmena na obou stranach');
  s = await sd('rozhodnout', { co: 'pocitac' });
  const m5 = manifest();
  rovno([s.stav, m5.pocitac, m5.citace], ['v-poradku', 'KANCELAR', { [pisarA]: 3, [pisarB]: 2 }], 'rozhodnuti pro tento pocitac zapise revizi, ktera navazuje na obe vetve');
  s = await sdileni.priprav();
  rovno([s.stav, !!s.prave, cti(path.join(B, 'obec.json')).obec.telefon], ['v-poradku', true, 'A5'], 'druhy pocitac si rozhodnuty stav nacte bez ptani');

  // ---------- rozhrani: uplna kontrola nejvys jednou za chvili, nacteni ceka na bezici zapis ----------
  p = await stranka();
  await zalozka(p, 'obec');
  const udalosti = [];
  const cesta = (q) => `${q.method()} ${new URL(q.url()).pathname}`;
  p.on('request', (q) => { if (q.url().includes('/api/')) udalosti.push(cesta(q)); });
  p.on('response', (o) => { if (o.url().includes('/api/')) udalosti.push('odpoved ' + cesta(o.request())); });
  const kolikrat = (co) => udalosti.filter((x) => x === co).length;
  await p.evaluate(async () => { sdilKontrolovano = 0; await sdilKontrola(true); await sdilKontrola(true); });
  rovno([kolikrat('POST /api/sdileni/zkontrolovat'), kolikrat('GET /api/sdileni/stav') >= 1], [1, true], 'uplna kontrola Disku se pri rychlem opakovani spusti jen jednou, podruhe se jen precte stav');
  udalosti.length = 0;
  let pust; const drzeno = new Promise((x) => { pust = x; });
  await p.route('**/api/data', async (c) => { if (c.request().method() === 'PUT') await drzeno; await c.continue(); });
  const zapis = p.waitForRequest((q) => q.method() === 'PUT' && q.url().endsWith('/api/data'));
  await p.fill('input[data-path="obec.telefon"]', 'A-ROZEPSANO');
  await zapis;   // zapis bezi (zkouska ho drzi), ulozeniCeka uz je false
  rovno((await zmenB('B7')).stav, 'v-poradku', 'mezitim druhy pocitac odeslal novejsi stav');
  await p.evaluate(() => { sdilKontrolovano = 0; sdilKontrola(true); });
  await cekej(1000);
  ok(!udalosti.includes('POST /api/sdileni/priprava'), 'dokud bezi zapis dat, nacteni z Disku se nespusti', udalosti);
  pust();
  await hlaseni(p, /Dvojí stav dat/);
  ok(udalosti.indexOf('odpoved PUT /api/data') >= 0 && udalosti.indexOf('POST /api/sdileni/priprava') > udalosti.indexOf('odpoved PUT /api/data'), 'sluzba se o nacteni pozada az po dokonceni zapisu', udalosti);
  rovno([(await data()).obec.telefon, manifest().pocitac, (await stavSd()).stav], ['A-ROZEPSANO', 'NOTEBOOK', 'konflikt'], 'rozepsana zmena zustala a stav z Disku ji neprepsal: dvoji stav k rozhodnuti');
  await p.close();
  s = await sd('rozhodnout', { co: 'disk' });
  rovno([s.stav, (await data()).obec.telefon], ['v-poradku', 'B7'], 'po rozhodnuti pro Disk plati stav z druheho pocitace');

  // ---------- preskocene nacteni pri spusteni: samo se uz nespusti, jen se nabidne ----------
  p = await stranka();
  let zrus; const drzeno2 = new Promise((x) => { zrus = x; });
  await p.route('**/api/sdileni/priprava', async (c) => { await drzeno2; await c.abort(); });
  rovno((await zmenB('B8')).stav, 'v-poradku', 'na Disku je dalsi stav z druheho pocitace');
  await p.reload();
  await p.waitForSelector('#sdil-preskocit', { timeout: 10000 });
  ok((await p.textContent('#app')).includes('Načítám stav z Disku'), 'kdyz nacitani z Disku trva, aplikace to rekne a nabidne pokracovat bez nej');
  await p.click('#sdil-preskocit');
  zrus();
  await p.waitForSelector('nav button');
  await p.unroute('**/api/sdileni/priprava');
  await p.evaluate(async () => { sdilKontrolovano = 0; await sdilKontrola(true); });
  await cekej(600);
  rovno([(await data()).obec.telefon, await p.evaluate(() => [sdilPreskoceno, sdilStav && sdilStav.stav])], ['B7', [true, 'novejsi']], 'po preskoceni se novejsi stav pri dalsi kontrole sam nenacte');
  ok(await p.evaluate(() => /jeho načtení jste při spuštění přeskočili/.test(document.querySelector('#oznameni').innerText) && !!document.querySelector('#oznameni button[data-act=sdil-nacist]')), 'aplikace preskocene nacteni pripomina a nabizi ho tlacitkem');
  await Promise.all([p.waitForEvent('load'), p.click('#oznameni button[data-act=sdil-nacist]')]);
  await p.waitForSelector('nav button');
  rovno((await data()).obec.telefon, 'B8', 'tlacitkem „Načíst teď“ se stav nacte');

  // ---------- nacteni, ktere neprobehlo (Disk jeste nestahl prilohu), nezapisuje nezmenena data ----------
  await sdileni.rozhodni('disk');
  fs.mkdirSync(path.join(B, 'prilohy', 'dok9'), { recursive: true });
  fs.writeFileSync(path.join(B, 'prilohy', 'dok9', 'velka.txt'), 'priloha, ktera se jeste stahuje');
  rovno((await zmenB('B9')).stav, 'v-poradku', 'druhy pocitac odeslal stav s novou prilohou');
  const blob = bloby().find((b) => fs.readFileSync(b, 'utf8').startsWith('priloha, ktera se jeste stahuje'));
  fs.renameSync(blob, blob + '.jeste-ne');
  const zapisy = [];
  p.on('request', (q) => { if (q.method() === 'PUT' && q.url().endsWith('/api/data')) zapisy.push(q.url()); });
  await p.evaluate(async () => { sdilKontrolovano = 0; await sdilKontrola(true); });
  await hlaseni(p, /ještě se na tento počítač nestáhl celý/);
  await cekej(900);
  rovno([zapisy.length, await p.evaluate(() => [ulozeniStop, ulozeniCeka]), (await data()).obec.telefon], [0, [false, false], 'B8'], 'nacteni, ktere neprobehlo, nezapise nezmenena data a ukladani zase bezi');
  await p.close();
  fs.renameSync(blob + '.jeste-ne', blob);
  s = await sd('priprava');
  rovno([s.stav, !!s.prave, (await data()).obec.telefon, fs.readFileSync(path.join(A, 'prilohy', 'dok9', 'velka.txt'), 'utf8')], ['v-poradku', true, 'B9', 'priloha, ktera se jeste stahuje'], 'po dostazeni se stav nacte bez dvojiho stavu');

  // ---------- stav zapsany starsi verzi aplikace (bez pocitadel) se nacita jako driv ----------
  rovno((await zmenB('B10')).stav, 'v-poradku', 'dalsi zmena z druheho pocitace');
  const stary = manifest(); delete stary.citace;
  fs.writeFileSync(souborManifestu, JSON.stringify(stary, null, 2));
  s = await sd('priprava');
  rovno([s.stav, !!s.prave, (await data()).obec.telefon], ['v-poradku', true, 'B10'], 'revize bez pocitadel se nacte podle puvodniho pravidla (zadne zmeny tady)');
  await zmenA('A11');
  ok(await az(() => manifest().pocitac === 'KANCELAR' && !!manifest().citace), 'dalsi zmena odsud uz pocitadla zase nese');
  await az(async () => (await stavSd()).stav === 'v-poradku' && cti(path.join(A, 'sdileni.json')).zaklad === manifest().revize);
  const m12 = manifest();
  await zastavServer();

  // ---------- prvni setkani se slozkou, kde jsou soubory stavu, ale chybi soubor, ktery rika, ktery plati ----------
  const disk3 = path.join(koren, 'Nedostazena');
  fs.mkdirSync(path.join(disk3, 'stavy'), { recursive: true });
  fs.writeFileSync(path.join(disk3, 'stavy', 'stav-abc123-zkouska.bin'), 'obsah, ktery se teprve stahuje');
  const dN = vychozi(); dN.obec.telefon = 'N1';
  const N = novaData('z26sn', dN);
  await spustServer(N, pocitac('TRETI'));
  s = await sd('nastav', { slozka: disk3, zapnuto: true, sifrovat: false });
  rovno([s.stav, /chybí soubor Obecni-agenda-stav\.json/.test(s.podrobnosti || ''), fs.existsSync(path.join(disk3, 'Obecni-agenda-stav.json')), fs.readdirSync(path.join(disk3, 'stavy')).length], ['neuplne', true, false, 1],
    'slozka se soubory stavu, ale bez souboru Obecni-agenda-stav.json: ceka se na Disk, vlastni stav se do ni neodesle');
  p = await stranka();
  await hlaseni(p, /ještě se na tento počítač nestáhl celý/);
  const oznameni = await p.evaluate(() => document.querySelector('#oznameni').innerText);
  ok(!/\(\s*\)|undefined|null/.test(oznameni) && oznameni.includes('chybí soubor Obecni-agenda-stav.json'), 'hlaseni bez udaju o stavu na Disku nema prazdne zavorky a rekne, co chybi', oznameni);
  rovno([(await data()).obec.telefon, fs.existsSync(path.join(disk3, 'Obecni-agenda-stav.json'))], ['N1', false], 'ani po otevreni okna se do slozky nic neodeslalo');
  await p.close();
  await zastavServer();

  // ---------- kopie slozky dat, ktera sdileni znovu zapne, se hlasi pod vlastnim oznacenim ----------
  const K = path.join(S, 't', 'z26sk');
  fs.rmSync(K, { recursive: true, force: true });
  fs.cpSync(A, K, { recursive: true });
  await spustServer(K, pocitac('KANCELAR'));
  rovno((await sd('zkontrolovat')).stav, 'jina-slozka', 'zkopirovana slozka dat ma sdileni pozastavene');
  s = await sd('nastav', { slozka: disk, zapnuto: true, sifrovat: false });
  rovno([s.stav, manifest().revize], ['konflikt', m12.revize], 'po zapnuti v kopii se nic samo neprepise');
  s = await sd('rozhodnout', { co: 'pocitac' });
  const nK = cti(path.join(K, 'sdileni.json')), mK = manifest();
  ok(s.stav === 'v-poradku' && /^[0-9a-f]{12}$/.test(nK.pisar || '') && nK.pisar !== pisarA && mK.citace[nK.pisar] === 1 && mK.citace[pisarA] === m12.citace[pisarA], 'kopie zapisuje pod vlastnim oznacenim a pocitadlo puvodni slozky nemeni',
    { stav: s.stav, stejne: nK.pisar === pisarA, citace: mK.citace, pred: m12.citace });
  await zastavServer();
  // hlavni soubor dat zmizel ze slozky, ktera sdili: prazdna data se nezalozi a na Disk se nic neodesle
  fs.renameSync(path.join(K, 'obec.json'), path.join(K, 'obec.json.pryc'));
  await spustServer(K, pocitac('KANCELAR'));
  s = await sd('zkontrolovat');
  await cekej(1200);
  rovno([s.stav, /nejdou přečíst/.test(s.podrobnosti || ''), fs.existsSync(path.join(K, 'obec.json')), manifest().revize], ['chyba', true, false, mK.revize], 'kdyz hlavni soubor dat zmizi, stav na Disku se neprepise prazdnymi daty');
  await zastavServer();

  // ---------- sifrovani: prepnuti na pocitaci s aktualnim stavem, zapis do sifrovane slozky z pocitace bez sifrovani ----------
  await spustServer(A, pocitac('KANCELAR'));
  s = await sd('priprava');
  rovno([s.stav, !!s.prave], ['v-poradku', true], 'prvni pocitac si nacetl stav zapsany kopii (navazuje)');
  const mN = manifest();
  s = await sd('nastav', { slozka: disk, zapnuto: true, sifrovat: true, heslo: 'heslo pro zkousku 26' });
  const mS = manifest();
  rovno([s.stav, mS.sifrovano, mS.predchozi, sifrovany(mS), sifrovany(mN)], ['v-poradku', true, mN.revize, true, false], 'zapnuti sifrovani na pocitaci s aktualnim stavem zapise novou, sifrovanou revizi (data se nezmenila)');
  s = await sd('nastav', { slozka: disk, zapnuto: true, sifrovat: false });
  const mO = manifest();
  rovno([s.stav, mO.sifrovano, mO.predchozi, sifrovany(mO)], ['v-poradku', false, mS.revize, false], 'vypnuti sifrovani zapise novou nesifrovanou revizi');
  s = await sd('nastav', { slozka: disk, zapnuto: true, sifrovat: true });
  rovno([s.stav, manifest().sifrovano], ['v-poradku', true], 'spolecna slozka je zase sifrovana');
  await zastavServer();
  const dD = vychozi(); dD.obec.telefon = 'D-VLASTNI';
  const D = novaData('z26sd', dD);
  await spustServer(D, pocitac('CTVRTY'));
  s = await sd('nastav', { slozka: disk, zapnuto: true, sifrovat: false });
  const mE = manifest();
  rovno(s.stav, 'konflikt', 'pocitac s vlastnimi daty a bez sifrovani vidi ve slozce cizi stav');
  s = await sd('rozhodnout', { co: 'pocitac' });
  rovno([s.stav, manifest().revize, cti(path.join(D, 'sdileni.json')).sifrovat], ['chybi-heslo', mE.revize, true], 'do sifrovane slozky se bez hesla nezapise nic, ani nesifrovane');
  await pozadavek('/api/sdileni/heslo', { method: 'POST', body: { heslo: 'heslo pro zkousku 26' } });
  s = await sd('rozhodnout', { co: 'pocitac' });
  const mD = manifest();
  rovno([s.stav, mD.pocitac, mD.sifrovano, sifrovany(mD), fs.readFileSync(path.join(disk, 'stavy', mD.soubor)).includes('D-VLASTNI')], ['v-poradku', 'CTVRTY', true, true, false], 's heslem se stav odesle sifrovane');
  await zastavServer();
}

// ---------- okno aplikace ----------
async function castOkno() {
  console.log('Z26 okno aplikace: odkazy sms a vlastni adresa, druhe zavreni behem ukladani');
  const { app, win, data: slozka } = await spustOkno('z26e', { AGENDA_SKRYTE: '1' });
  await app.evaluate(({ shell }) => { global.zkVen = []; shell.openExternal = async (u) => { global.zkVen.push(u); }; });
  const ven = () => app.evaluate(() => global.zkVen.splice(0));
  const venPo = async (n) => { for (let i = 0; i < 80 && (await app.evaluate(() => global.zkVen.length)) < n; i++) await cekej(100); await cekej(150); return ven(); };
  const oken = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length).catch(() => 0);
  for (const u of ['sms:+420601111222,+420602333444?body=Zasedani%20ZO', 'mailto:urad@example.com?subject=Pozvanka']) {
    await win.evaluate((x) => { window.open(x, '_blank', 'noopener'); }, u);
    rovno(await venPo(1), [u], `window.open(${u.split(':')[0]}:) se preda systemu`);
  }
  for (const u of [ADRESA_OKNA + '/', ADRESA_OKNA + '/?zalozka=posta#spis']) {
    await win.evaluate((x) => { window.open(x, '_blank', 'noopener'); }, u);
    await cekej(300);
    rovno(await ven(), [], `window.open(${u.replace(ADRESA_OKNA, 'adresa aplikace')}) se do prohlizece neposila`);
  }
  rovno(await oken(), 1, 'zadne dalsi okno aplikace nevzniklo');
  // druhe zavreni okna ve chvili, kdy se jeste uklada, ukladani neprerusi
  await win.evaluate(() => { view = { tab: 'obec' }; render(); });
  let pust; const drzeno = new Promise((x) => { pust = x; });
  await win.route('**/api/data', async (c) => { if (c.request().method() === 'PUT') await drzeno; await c.continue().catch(() => {}); });
  await win.fill('input[data-path="obec.telefon"]', 'ZAVRENO DVAKRAT');
  const zavri = () => app.evaluate(({ BrowserWindow }) => { const o = BrowserWindow.getAllWindows()[0]; if (o) o.close(); }).catch(() => {});
  await zavri();
  await cekej(500);
  await zavri();
  await cekej(600);
  rovno(await oken(), 1, 'druhe zavreni okna behem ukladani okno nezavre');
  pust();
  ok(await skoncil(app), 'po dokonceni ulozeni se aplikace ukonci sama');
  rovno(cti(path.join(slozka, 'obec.json')).obec.telefon, 'ZAVRENO DVAKRAT', 'zmena rozepsana pri zavirani je na disku');
  rovno(win.chyby, [], 'zadne chyby stranky');
}

hlavni(async () => {
  const casti = { jadro: castJadro, sluzba: castSluzba, zalohy: castZalohy, sdileni: castSdileni, okno: castOkno };
  for (const [n, f] of Object.entries(casti)) if (!process.env.ZK_CAST || process.env.ZK_CAST.split(',').includes(n)) await f();
});
