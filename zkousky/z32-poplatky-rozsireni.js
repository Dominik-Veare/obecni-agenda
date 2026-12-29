// Poplatky rozsireni: rozdeleni na Odpady / Psi / Nemovitosti (c. p.), paragon k tisku pro hotovost,
// a pripravene rozhrani poplatkyOnline pro budouci online napojeni Ceske sporitelny (/0800).
const { spustServer, novaData, vychozi, ok, rovno, stranka, zalozka, hlavni } = require('./spolecne');

hlavni(async () => {
  console.log('Z32 poplatky: odpady/psi/nemovitosti, paragon a online rozhrani');
  const d = vychozi();
  const rok = new Date().getFullYear();
  d.obec.ucet = '19-2000145399/0800';
  d.poplatky = {
    odpady: { sazba: 600, splatky: ['03-31', '06-30'] },
    psi: { sazba1: 70, sazba2: 100, splatnost: '03-31' },
    platby: [],
    poplatnici: [
      { id: 'p1', jmeno: 'Jan Novák', adresa: 'Ukázková 12', typ: 'osoba', osob: 3, mesice: {}, osvobozen: false, duvod: '', psi: 2, psiOsvobozen: false, poznamka: '' },
      { id: 'p2', jmeno: 'Marie Dvořáková', adresa: 'Ukázková 15', typ: 'osoba', osob: 1, mesice: {}, osvobozen: true, duvod: 'platí v jiné obci', psi: 0, psiOsvobozen: false, poznamka: '' },
      { id: 'p3', jmeno: 'Karel Chalupář', adresa: 'Praha, Dlouhá 5', typ: 'nemovitost', vs: '42', mesice: {}, osvobozen: false, duvod: '', psi: 0, psiOsvobozen: false, poznamka: 'chalupa č. p. 42' },
      { id: 'p4', jmeno: 'Petr Bytový', adresa: 'Ukázková 19/1', typ: 'osoba', osob: 2, mesice: {}, osvobozen: false, duvod: '', psi: 0, psiOsvobozen: false, poznamka: '' },
      { id: 'p5', jmeno: 'Jana Bytová', adresa: 'Ukázková 19/2', typ: 'osoba', osob: 1, mesice: {}, osvobozen: false, duvod: '', psi: 0, psiOsvobozen: false, poznamka: '' },
      { id: 'p6', jmeno: 'Eva Spolu', adresa: 'Ukázková 19/1', typ: 'osoba', osob: 1, mesice: {}, osvobozen: false, duvod: '', psi: 0, psiOsvobozen: false, poznamka: '' },
    ],
  };
  await spustServer(novaData('z32', d));
  const p = await stranka();
  await zalozka(p, 'poplatky');

  // 1) Prepinac Obcane (ROB) / Chalupari / Psi / Podle c. p. + osvobozeni bez dokladu
  await p.click('button[data-act=pop-pohled][data-p=obcane]');
  let txt = await p.textContent('#app');
  ok(txt.includes('Jan Novák') && txt.includes('Marie Dvořáková') && !txt.includes('Karel Chalupář'), 'pohled Obcane (ROB) ukazuje jen prihlasene obcany');
  ok(txt.includes('osvobozen · chybí doklad'), 'u osvobozeneho bez dolozeneho potvrzeni sviti upozorneni chybi doklad');

  // dolozeni dokladu a tisk prohlaseni o osvobozeni
  await p.click('tr[data-act=pop-vybrat][data-id=p2]');
  await p.click('button[data-act=pop-prohlaseni][data-id=p2]');
  ok((await p.textContent('#doc-telo')).includes('Ohlášení osvobození od místního poplatku za odpady'), 'prohlaseni o osvobozeni se vygeneruje k tisku');
  await p.click('button[data-act=dok-zpet]');
  await p.click('input[data-act=pop-doklad-osv][data-id=p2]');
  ok((await p.textContent('#app')).includes('osvobozen (doloženo)'), 'po zaskrtnuti dolozeni dokladu zmizi varovani');

  await p.click('button[data-act=pop-pohled][data-p=chalupari]');
  txt = await p.textContent('#app');
  ok(txt.includes('Karel Chalupář') && !txt.includes('Jan Novák'), 'pohled Chalupari ukazuje jen objekty bez trvaleho pobytu');

  // rychle odskrtnuti platby primo v radku
  await p.click('button[data-act=pop-radek][data-id=p3]');
  ok(+(await p.inputValue('#pr-castka')) > 0 && await p.inputValue('#pr-zpusob') === 'hotově', 'platba v radku ma predvyplnenou zbyvajici castku a platbu hotove');
  await p.click('button[data-act=pop-radek-zapsat]:not([data-paragon])');
  ok((await p.textContent('#app')).includes('zaplaceno') && !(await p.$('.pop-radek-platba')), 'Zapsat platbu primo v radku zapise platbu a radek se zavre');
  ok((await p.getAttribute('.pop-pruh', 'aria-label')).startsWith('Vybráno '), 'pruh ukazuje, kolik je z predpisu vybrano');
  // smazeme ji, aby nizsi cast zkusila paragon
  await p.click('aside.panel button[data-act=pop-platba-smazat]');

  // podmodul Poplatek ze psu uvnitr Poplatku + pevna poloha prepinace
  await p.click('button[data-act=pop-modul][data-m=psi]');
  const posPsi = await p.locator('button[data-act=pop-modul][data-m=odpady]').boundingBox();
  txt = await p.textContent('.card table');
  ok(txt.includes('Držitel psa') && txt.includes('Jan Novák') && !txt.includes('Karel Chalupář'), 'podmodul Poplatek ze psu ukazuje jen drzitele psu');
  await p.click('button[data-act=pop-modul][data-m=odpady]');
  const posOdp = await p.locator('button[data-act=pop-modul][data-m=odpady]').boundingBox();
  rovno([Math.round(posOdp.x), Math.round(posOdp.y)], [Math.round(posPsi.x), Math.round(posPsi.y)], 'prepinac Odpady / Poplatek ze psu ma v obou podmodulech pevnou polohu');

  await p.click('button[data-act=pop-pohled][data-p=nemovitosti]');
  txt = await p.textContent('#app');
  ok(txt.includes('č. p. / VS 12') && txt.includes('č. p. / VS 42'), 'pohled Nemovitosti seskupuje podle cisla popisneho / VS');
  ok(txt.includes('č. p. 19/1 (VS 19)') && txt.includes('č. p. 19/2 (VS 19)'), 'bytovy dum 19/1 a 19/2 je interne rozliseny, ale oba maji VS 19');
  ok(txt.includes('1\u00a0800 Kč') || txt.includes('1 800 Kč'), 'castka na odpady za 3 osoby v c. p. 12 je 1 800 Kc (3 x 600)');

  // vice platcu ze stejneho c. p. (VS 19: 19/1 Petr Bytovy + Eva Spolu, 19/2 Jana Bytova): platba od Evy Spolu se pripise primarne ji
  const viceVysl = await p.evaluate((r) => {
    const radky = window.poplatkyOnline.sparuj([
      { datum: `${r}-03-20`, castka: 600, vs: '19', text: 'Eva Spolu', id: 'CS-BYT1' },
      { datum: `${r}-03-21`, castka: 600, vs: '19', text: 'Jana Bytová', id: 'CS-BYT2' },
    ], r);
    return { stavy: radky.map((x) => x.stav), komu: radky.map((x) => x.rozdeleni.map((y) => y.p.jmeno)) };
  }, rok);
  rovno(viceVysl, { stavy: ['ok', 'ok'], komu: [['Eva Spolu'], ['Jana Bytová']] }, 'platby s VS 19 od ruznych platcu z bytu 19/1 a 19/2 se pripisou podle jmena spravnym platcum');

  // 2) Hotovostni platba + okamzity tisk paragonu (original + kopie + castka slovy)
  await p.click('button[data-act=pop-pohled][data-p=vse]');
  await p.click('tr[data-act=pop-vybrat][data-id=p3]');
  await p.click('button[data-act=pop-platba-paragon]');
  await p.waitForSelector('.paragon-dil');
  rovno(await p.locator('.paragon-dil').count(), 2, 'paragon ma dva dily (original pro poplatnika a kopii pro pokladnu)');
  const dok = await p.textContent('#doc-telo');
  ok(dok.includes('PŘÍJMOVÝ POKLADNÍ DOKLAD (PARAGON)') && dok.includes('šest set korun českých') && dok.includes('Karel Chalupář'), 'paragon obsahuje udaje poplatnika a castku slovy');
  await p.click('button[data-act=dok-zpet]');

  // tlacitko u hotovostni platby se jmenuje Paragon + moznost editace paragonu a srovnani cislovani
  ok((await p.textContent('aside.panel button[data-act=pop-potvrzeni]')).trim() === 'Paragon', 'hotovostni platba nabizi tlacitko Paragon');
  await p.click('aside.panel button[data-act=pop-platba-upravit]');
  await p.fill('#pe-cislo', `${rok}/001`);
  await p.fill('#pe-castka', '600');
  await p.click('button[data-act=pop-platba-ulozit]');
  ok((await p.textContent('aside.panel')).includes(`doklad ${rok}/001`), 'cislo paragonu lze rucne upravit zpet na 001');
  await p.click('button[data-act=pop-panel][data-p=sazby]');
  await p.click('button[data-act=pop-srovnat-cisla]');
  rovno(await p.inputValue('#pop-posledni-doklad'), '1', 'srovnani cislovani nastavi posledni cislo podle zapsanych plateb');

  // 3) Online rozhrani pro Ceskou sporitelnu (/0800) a parovani podle VS = c. p.
  const onlineVysl = await p.evaluate((r) => {
    const jeCs = window.poplatkyOnline.jeCeskaSporitelna();
    const radky = window.poplatkyOnline.sparuj([{ datum: `${r}-03-15`, castka: 1970, vs: '12', text: 'Jan Novák', id: 'CS-1' }], r);
    const zaps = window.poplatkyOnline.zapis(radky.filter((x) => x.stav === 'ok'), r);
    return { jeCs, stav: radky[0]?.stav, pocetCasti: radky[0]?.rozdeleni.length, zaps };
  }, rok);
  rovno(onlineVysl.jeCs, true, 'ucet /0800 je rozpoznan jako Ceska sporitelna');
  rovno([onlineVysl.stav, onlineVysl.pocetCasti, onlineVysl.zaps.celkem], ['ok', 2, 1970], 'online rozhrani sparuje a rozdeli 1970 Kc na c. p. 12 (3x600 odpady + 170 psi)');

  // 4) Vypis z banky ukazuje informaci o Ceske sporitelne
  await p.click('button[data-act=vypis-otevrit]');
  ok((await p.textContent('.import')).includes('Česká spořitelna /0800'), 'vypis z banky rozpozna ucet u Ceske sporitelny');

  rovno(p.chyby, [], 'za celou dobu zadna chyba v konzoli');
});
