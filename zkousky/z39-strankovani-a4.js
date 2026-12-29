// Strankovani nahledu dokumentu na jednotlive listy A4 v cele aplikaci:
// kazde nove c. j. v sanonu na samostatne strane, jednotlive kapitoly na nove strance,
// automaticke rozdeleni dlouheho dokumentu na vice listu A4.
const { spustServer, novaData, vychozi, ok, rovno, stranka, zalozka, hlavni, krokZasedani, bodZasedani } = require('./spolecne');

hlavni(async () => {
  console.log('Z39 strankovani nahledu dokumentu na listy A4');
  const obec = vychozi();
  obec.posta = {
    zkratka: '', pisemnosti: [], odeslaneBezCj: [],
    zaznamy: [
      {
        id: 's1', poradi: 1, rok: 2026, smer: 'doruceny', datum: '2026-12-01', zpusob: 'pošta', odesilatel: 'Jan Novák', vec: 'Žádost č. 1',
        vyrizuje: 'starosta', lhuta: '', zpusobVyrizeni: 'dokumentem', vyrizeno: '2026-12-05', adresat: 'Jan Novák', spisZnak: '4.3', skart: 'S/5', poznamka: '',
        protokol: [{ cas: '2026-12-01T10:00:00.000Z', text: 'Spis založen' }, { cas: '2026-12-05T10:00:00.000Z', text: 'Spis vyřízen' }],
        dokumenty: [
          { id: 'd1', c: 1, smer: 'prijaty', datum: '2026-12-01', zpusob: 'pošta', kdo: 'Jan Novák', popis: 'Žádost', soubory: [] },
          { id: 'd2', c: 2, smer: 'odeslany', datum: '2026-12-05', zpusob: 'pošta', kdo: 'Jan Novák', popis: 'Odpověď', text: 'Sdělujeme Vám požadovanou informaci.', soubory: [] },
        ],
      },
      {
        id: 's2', poradi: 2, rok: 2026, smer: 'doruceny', datum: '2026-12-10', zpusob: 'datová schránka', odesilatel: 'Krajský úřad', vec: 'Oznámení č. 2',
        vyrizuje: 'místostarosta', lhuta: '', zpusobVyrizeni: '', vyrizeno: '', adresat: '', spisZnak: '2.1', skart: 'S/5', poznamka: '',
        protokol: [{ cas: '2026-12-10T10:00:00.000Z', text: 'Spis založen' }],
        dokumenty: [
          { id: 'd3', c: 1, smer: 'prijaty', datum: '2026-12-10', zpusob: 'datová schránka', kdo: 'Krajský úřad', popis: 'Oznámení', soubory: [] },
        ],
      },
    ],
  };
  obec.zasedani = [{
    id: 'z1', cislo: 5, datum: '2026-12-15', cas: '18:00', konec: '20:00', misto: 'Obecní úřad Ukázková',
    probehlo: true, pritomni: obec.zastupitele.map((c) => c.id), omluveni: [],
    zapisovatel: 'Mgr. Filip Bulč', overovatel1: 'kamenova', overovatel2: 'polednova', soubory: [],
    body: Array.from({ length: 14 }, (_, i) => ({
      id: `b${i + 1}`, nazev: `Bod programu č. ${i + 1} – projednání obecní záležitosti`,
      rozprava: `Podrobný průběh projednání bodu ${i + 1}. Zastupitelstvo projednalo všechny podklady, cenové nabídky i připomínky přítomných občanů a shodlo se na dalším postupu obce v této věci.`,
      usneseni: [{ id: `u${i + 1}`, nadpis: '', text: '', navrh: `Zastupitelstvo obce Ukázková schvaluje postup v bodu č. ${i + 1}.`, pro: 7, proti: 0, zdrzel: 0 }],
    })),
  }];
  obec.odmeny = {
    usneseni: 'Usnesení č. 1', clenove: { doubicek: { mesicne: 10000, prohlaseni: true, sp: false, zp: true } }, sazby: {},
    vyplaty: [{ id: 'v1', clen: 'doubicek', jmeno: 'Jakub Doubíček', funkce: 'starosta', mesic: '2026-11', vyplaceno: '2026-12-05', hruba: 10000, prohlaseni: true, sp: false, zp: true }],
  };
  await spustServer(novaData('z39', obec));
  const p = await stranka();

  // 1) Sanon spisovky: podaci denik, obsah a kazde nove c. j. / dokument na samostatnem listu A4
  await zalozka(p, 'spisy');
  await p.click('button[data-act=posta-pohled][data-p=tisk]');
  await p.click('button[data-act=sanon-vyber][data-co=vse]');
  await p.click('button[data-act=sanon-tisk]');
  await p.waitForSelector('.a4-list');
  const listySanon = await p.$$eval('.a4-list', (els) => els.map((e) => ({
    strana: e.dataset.strana,
    cislo: e.querySelector('.a4-cislo')?.textContent.trim(),
    maHlavicku: !!e.querySelector('.a4-hlavicka table.hlavicka'),
    text: e.querySelector('.a4-obsah')?.innerText.replace(/\s+/g, ' ').trim() || '',
  })));
  rovno(listySanon.length, 5, 'sanon se rozdeli na 5 samostatnych listu A4 (denik, obsah, 3 dokumenty po 1 jednotnem uvodnim listu)');
  ok(listySanon[0].text.includes('Podací deník 2026') && !listySanon[0].text.includes('Obsah šanonu'), '1. list A4 je Podaci denik');
  ok(listySanon[1].text.includes('Obsah šanonu 2026') && !listySanon[1].text.includes('ÚVODNÍ SPISOVÝ LIST'), '2. list A4 je samostatny Obsah sanonu');
  ok(/úvodní spisový list/i.test(listySanon[2].text) && listySanon[2].text.includes('1/2026-1') && listySanon[2].maHlavicku, '3. list A4 je jednotny spisovy list 1/2026-1 s vlastni hlavickou');
  ok(listySanon[3].text.includes('Sdělujeme Vám požadovanou informaci.') && listySanon[3].maHlavicku, '4. list A4 je dokument 1/2026-2 na samostatne strane');
  ok(/úvodní spisový list/i.test(listySanon[4].text) && listySanon[4].text.includes('2/2026-1') && listySanon[4].maHlavicku, '5. list A4 je jednotny spisovy list 2/2026-1');
  rovno(listySanon[0].cislo, 'Strana 1 / 5', 'kazdy list A4 ma cislo strany v zapati');
  ok((await p.innerText('#doc-a4-info')).includes('celkem 5 stran'), 'lista nad listy ukazuje celkovy pocet stran A4');
  await p.click('button[data-act=dok-zpet]');

  // 2) Spisovy prehled: kapitola Jednaci protokol zacina na nove strane A4
  await p.click('button[data-act=posta-pohled][data-p=evidence]');
  await p.click('tr[data-act=posta-otevrit][data-id=s1]');
  await p.click('button[data-act=spis-prehled]');
  await p.waitForSelector('.a4-list');
  const listySpis = await p.$$eval('.a4-list .a4-obsah', (els) => els.map((e) => e.innerText));
  ok(listySpis.length >= 2 && listySpis[0].includes('Soupis dokumentů') && listySpis[1].includes('Jednací protokol'), 've spisovem prehledu zacina kapitola Jednaci protokol na nove strance A4');
  await p.click('button[data-act=dok-zpet]');

  // 3) Odmeny: kapitola Jednotlive vyplaty zacina na nove strane A4
  await zalozka(p, 'odmeny');
  await p.click('button[data-act=odm-dok]');
  await p.waitForSelector('.a4-list');
  const listyOdm = await p.$$eval('.a4-list .a4-obsah', (els) => els.map((e) => e.innerText));
  ok(listyOdm.length >= 2 && listyOdm[0].includes('Souhrn podle členů') && listyOdm[1].includes('Jednotlivé výplaty'), 'v prehledu odmen zacina kapitola Jednotlive vyplaty na nove strance A4');
  await p.click('button[data-act=dok-zpet]');

  // 4) Dlouhy zapis ze zasedani se automaticky rozdeli na vice listu A4
  await zalozka(p, 'zasedani');
  await p.click('tr[data-act=otevrit]');
  await krokZasedani(p, 4);
  await p.click('button[data-act=dokument][data-typ=zapis]');
  await p.waitForSelector('.a4-list');
  const pocetListuZapis = await p.$$eval('.a4-list', (els) => els.length);
  ok(pocetListuZapis >= 2, `dlouhy zapis ze zasedani se automaticky rozdelil na vice listu A4 (je ${pocetListuZapis})`);
});
