// Zruseni spisu misto smazani, kontrola a uzavreni roku s dolozkou v podacim deniku, sanony, stitky a obal spisu.
const { spustServer, novaData, vychozi, data, ok, rovno, stranka, zalozka, ulozeno, vypln, hlavni } = require('./spolecne');

hlavni(async () => {
  console.log('Z52 spisy: zrušení, uzavření roku, šanony a obal');
  const rok = new Date().getFullYear(), lonsky = rok - 1;
  const spis = (id, poradi, r, pole = {}) => ({ id, poradi, rok: r, datum: `${r}-01-${String(poradi).padStart(2, '0')}`, smer: 'doruceny', zpusob: 'e-mail', odesilatel: 'Firma', cjOdesilatele: '', vec: `Věc ${id}`, vyrizuje: '', lhuta: '', zpusobVyrizeni: 'odpověď', vyrizeno: `${r}-02-01`, adresat: '', spisZnak: '81', skart: 'S/5', poznamka: '', protokol: [],
    dokumenty: [{ id: `d${id}`, c: 1, smer: 'prijaty', datum: `${r}-01-05`, zpusob: 'e-mail', kdo: 'Firma', cj: '', popis: '', soubory: [], vytisteno: `${r}-02-02`, vytistenoStran: 2 }], ...pole });
  const d = vychozi();
  d.posta = { zkratka: '', zaznamy: [spis('a1', 1, lonsky), spis('a2', 2, lonsky, { vyrizeno: '', lhuta: `${lonsky}-03-01` }), spis('a5', 5, lonsky, { spisZnak: '' }), spis('b1', 1, rok), spis('b2', 2, rok, { vyrizeno: '', lhuta: `${rok}-01-02` })] };
  await spustServer(novaData('z52', d), { AGENDA_SKRYTE: '1' });
  const p = await stranka();
  const zaznam = async (id) => (await data()).posta.zaznamy.find((z) => z.id === id);
  const otevri = async (id) => { await zalozka(p, 'spisy'); await p.evaluate((x) => { view = { tab: 'spisy', zid: x }; render(); }, id); await p.waitForSelector('.spis-cesta, #zruseny-spis'); };

  // --- zruseni
  rovno(await p.evaluate((r) => ['b1', 'b2'].map((id) => spisJdeSmazat(spisPodleId(id))), rok), [false, false], 'vytisteny spis nejde smazat, jen zrusit');
  await otevri('b2');
  await p.click('button[data-act=spis-rusit]');
  await p.click('button[data-act=spis-zrusit]');
  ok(/důvod/.test(p.dialogy.pop()?.text || ''), 'bez duvodu se spis nezrusi');
  await p.fill('#rusi-duvod', 'zapsáno dvakrát');
  await p.click('button[data-act=spis-zrusit]');
  await p.waitForSelector('#zruseny-spis'); await ulozeno(p);
  const b2 = await zaznam('b2');
  rovno([b2.zruseno.duvod, b2.dokumenty.length, /zrušen/.test(b2.protokol.at(-1).text)], ['zapsáno dvakrát', 1, true], 'zruseny spis zustane i s dokumentem, duvodem a zapisem v protokolu');
  const denik = await p.evaluate((r) => htmlPodaciDenikSanonu(r), rok);
  ok(/<s>/.test(denik) && /zapsáno dvakrát/.test(denik), 'v podacim deniku je preskrtnuty s duvodem');
  rovno(await p.evaluate(() => [postaPoLhute(spisPodleId('b2')), moznostiSpisu('').includes('b2'), dalsiPoradi(new Date().getFullYear())]), [false, false, 3], 'zruseny spis nema lhutu ani se nenabizi, ale jeho cislo se znovu neprideli');
  await zalozka(p, 'spisy');
  rovno(await p.locator('tr.zruseny').count(), 1, 'v evidenci je videt preskrtnuty');
  await otevri('b2');
  await p.click('button[data-act=spis-obnovit]'); await ulozeno(p);
  ok(!(await zaznam('b2')).zruseno, 'zruseni jde vzit zpet');

  // --- kontrola roku a mezery
  await zalozka(p, 'spisy');
  await p.evaluate((r) => { akce['rok-ukaz']({ id: r }); render(); }, lonsky);
  const pocty = () => p.$$eval('.uz-kontroly li i', (els) => els.map((e) => e.textContent));
  rovno(await pocty(), ['2', '1', '1', '✓', '✓', '✓'], 'kontrola najde mezery, nevyrizeny spis a spis bez znaku');
  await p.click('button[data-act=rok-mezery]'); await ulozeno(p);
  const nepouzita = (await data()).posta.zaznamy.filter((z) => z.rok === lonsky && z.zruseno);
  rovno([nepouzita.map((z) => z.poradi), (await pocty())[0]], [[3, 4], '✓'], 'chybejici cisla se zapisi jako zrusena');
  await p.click('button[data-act=rok-nahled]');
  await p.waitForFunction(() => document.body.textContent.includes('pořadovým číslem 5'));
  ok(true, 'nahled deniku ukaze dolozku jeste pred uzavrenim');
  ok(!(await data()).posta.uzaverky?.[lonsky], 'nahled rok neuzavre');

  // --- uzavreni
  await p.evaluate((r) => { view = {}; akce['rok-ukaz']({ id: r }); render(); spustitTiskSanonu = (rr, co) => { window.tisk = [rr, co.denik, co.obsah, co.ids.size]; }; }, lonsky);
  await p.click('button[data-act=rok-uzavrit]');
  ok(/kdo deník uzavírá/.test(p.dialogy.pop()?.text || ''), 'uzavreni chce jmeno');
  await p.fill('#uz-kdo', 'Jan Novák');
  await p.click('button[data-act=rok-uzavrit]');
  ok(/Nevyřízené spisy \(1\)/.test(p.dialogy.pop()?.text || ''), 'pred uzavrenim se vypise, co zbyva');
  await ulozeno(p);
  rovno((await data()).posta.uzaverky[lonsky], { den: await p.evaluate(() => dnes()), cislo: 5, kdo: 'Jan Novák' }, 'uzaverka drzi den, posledni cislo a jmeno');
  rovno(await p.evaluate(() => window.tisk), [lonsky, true, true, 0], 'po uzavreni se pripravi denik a obsah k tisku');
  ok(await p.evaluate((r) => /Ukončeno dne .* pořadovým číslem 5\./.test(htmlPodaciDenikSanonu(r)) && !/Ukončeno dne/.test(htmlPodaciDenikSanonu(r + 1)), lonsky), 'dolozka je jen v deniku uzavreneho roku');
  rovno(await p.evaluate((r) => { const z = novySpis({ rok: r, datum: `${r}-12-30`, vec: 'Opožděný' }); return [z.rok, z.poradi, z.datum]; }, lonsky), [rok, 3, `${lonsky}-12-30`], 'opozdeny spis dostane cislo v letosnim roce');
  ok(await p.evaluate(() => /uzavřený/.test(zmenCisloSpisu(spisPodleId('a1'), 9, spisPodleId('a1').rok) || '')), 'v uzavrenem roce nejde menit cisla');
  await p.evaluate((r) => { (db.posta.uzaverky)[r] = { den: `${r}-12-31`, cislo: 3, kdo: 'X' }; novySpis({ rok: r, vec: 'Silvestr' }); }, rok);
  rovno(await p.evaluate((r) => !!uzaverkaRoku(r), rok), false, 'spis zapsany po uzavreni letosniho roku ho znovu otevre');
  ok(/znovu otevřel/.test(p.dialogy.pop()?.text || ''), 'a rekne to');
  await p.evaluate((r) => { view = {}; akce['rok-ukaz']({ id: r }); render(); }, lonsky);
  await p.click('button[data-act=rok-otevrit]'); await ulozeno(p);
  ok(!(await data()).posta.uzaverky[lonsky], 'rok jde znovu otevrit');

  // --- sanony, stitky, obal
  await p.evaluate((r) => { akce['sanony-ukaz']({ r }); render(); }, lonsky);
  await p.click('button[data-act=sanon-pridat]');
  const i = await p.evaluate(() => db.posta.sanony.length - 1);
  await vypln(p, `[data-path="posta.sanony.${i}.misto"]`, 'skříň 2');
  await vypln(p, `[data-path="posta.sanony.${i}.do"]`, '3');
  await p.click('button[data-act=sanon-pridat]'); await ulozeno(p);
  const sanony = (await data()).posta.sanony;
  rovno(sanony.map((s) => [+s.od, +s.do || 0, s.misto]), [[1, 3, 'skříň 2'], [4, 0, 'skříň 2']], 'dalsi sanon navaze cislem i mistem');
  rovno(await p.evaluate(() => [ulozeniSpisu(spisPodleId('a2')), ulozeniSpisu(spisPodleId('a5')), ulozeniSpisu(spisPodleId('b1'))]), ['Spisy, skříň 2', 'Spisy 2. díl, skříň 2', ''], 'spis vi, ve kterem sanonu lezi');
  const stitky = await p.evaluate((r) => dokumentStitky(sanonyRoku(r)), lonsky);
  ok((stitky.match(/class="stitek"/g) || []).length === 2 && (stitky.match(/class="slav-list"/g) || []).length === 1 && stitky.includes('1 až 3'), 'dva stitky se vejdou na jeden list');
  await otevri('a2');
  await p.click('button[data-act=spis-obal]');
  await p.waitForFunction(() => document.body.textContent.includes('Obsah spisu'));
  const obal = await p.evaluate(() => dokumentObal(spisPodleId('a2')));
  ok(['Věc a2', 'skříň 2', 'S/5', 'Skartační znak'].every((t) => obal.includes(t)), 'obal ma vec, ulozeni a skartacni rezim');

  // --- smazani jen posledniho cisla, ktere neni na papire
  await p.evaluate(() => { novySpis({ vec: 'Překlep' }); ulozit(); });
  const posledni = await p.evaluate(() => db.posta.zaznamy.at(-1).id);
  ok(await p.evaluate((id) => spisJdeSmazat(spisPodleId(id)), posledni), 'cerstve zalozeny posledni spis smazat jde');
  rovno(p.chyby, [], 'bez chyb v prohlizeci');
});
