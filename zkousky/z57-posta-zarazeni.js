// Navrh zarazeni nove zpravy: existujici spis podle cisel, veci a odesilatele, jinak novy spis s veci, znakem a lhutou
const { spustServer, novaData, vychozi, ok, rovno, stranka, ulozeno, stavNaDisku, hlavni } = require('./spolecne');
const den = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString('sv'); };
hlavni(async () => {
  console.log('Z57 Posta: navrh zarazeni zpravy');
  const d = vychozi(), rok = new Date().getFullYear();
  const spis = (poradi, vec, kdo, o = {}, dok = {}) => ({ id: 's' + poradi, poradi, rok, smer: 'doruceny', datum: den(-40), zpusob: 'e-mail', odesilatel: kdo, cjOdesilatele: '', vec, vyrizuje: '', lhuta: '', zpusobVyrizeni: '', vyrizeno: '', adresat: '', spisZnak: '', skart: '', poznamka: '', protokol: [],
    dokumenty: [{ id: 'd' + poradi, c: 1, smer: 'prijaty', datum: den(-40), zpusob: 'e-mail', kdo, cj: '', popis: vec, soubory: [], ...dok }], ...o });
  d.posta = { ...(d.posta || {}), zkratka: 'OUX', zaznamy: [
    spis(1, 'Oprava místní cesty', 'Petr <petr@example.cz>', { spisZnak: '5.3' }),
    spis(2, 'Územní řízení, chata', 'Stavební úřad', { poznamka: 'Datová zpráva ID 1, sp. zn. odesílatele Výst./11/2026' }, { schranka: 'abc1234', cj: 'MUVZ/55/2026' }),
    spis(3, 'Zrušená věc', 'Petr <petr@example.cz>', { zruseno: { datum: den(-3), duvod: 'omyl' } }),
    spis(4, 'Pravidelná revize hasicích přístrojů', 'Revize <rev@example.cz>', { spisZnak: '3.3', vyrizeno: den(-20) }),
    spis(5, 'Faktura', 'Dodavatel <fa@example.cz>', { spisZnak: '2.4' }),
    spis(6, 'Ukázka', 'Petr <petr@example.cz>', { demo: true })] };
  const cas = (dni) => new Date(Date.now() - dni * 86400000).toISOString();
  const em = (id, od, predmet, o = {}) => ({ uid: 1, mid: id, datum: cas(1), od, predmet, priloh: 0, stav: 'nova', precteno: true, zaznam: null, ...o });
  const petr = 'Petr <petr@example.cz>', jiny = 'Jana <jana@example.cz>';
  d.email = { smazane: [], zpravy: [
    em('cislo', jiny, `Re: Oprava – č. j. OUX-1/${rok}-2`), em('text', jiny, 'Doplnění'), em('zrusene', jiny, `Dotaz OUX-3/${rok}`), em('ukazka', jiny, `Dotaz OUX-6/${rok}`), em('cizi', jiny, `Věc č. j. 1/${rok}`),
    em('re', petr, 'RE: Oprava místní cesty'), em('faktura', 'Dodavatel <fa@example.cz>', 'Faktura'), em('revize', 'Revize <rev@example.cz>', 'Pravidelná revize hasicích přístrojů 2027'),
    em('info', jiny, 'Žádost o informace podle zákona č. 106/1999 Sb.'), em('reinfo', jiny, 'Re: Žádost o informace podle zákona č. 106/1999 Sb.'), em('stiz', jiny, 'Stížnost na hluk'), em('cizistiz', jiny, 'Vyřízení stížnosti'),
    em('svoz', 'Svoz <svoz@example.cz>', 'Harmonogram svozu odpadu'), em('nic', jiny, 'Dobrý den')] };
  const ds = (id, o) => ({ id, datum: cas(2), od: 'Stavební úřad', schranka: 'abc1234', predmet: 'Usnesení', cj: '', znacka: '', stav: 'nova', precteno: true, zaznam: null, ...o });
  d.datovka = { smazane: [], zpravy: [ds('10', { cj: 'MUVZ/55/2026' }), ds('11', { znacka: 'Výst./11/2026' }), ds('12', { cj: 'MUVZ/55/2026', od: 'Jiný úřad', schranka: 'zzz9999' }), ds('13', { cj: 'MUVZ/56/2026' })] };
  const slozka = novaData('z57', d);
  await spustServer(slozka);
  const p = await stranka();
  const volano = [];
  await p.route(/\/api\/(email|datovka)\/(nahled|ulozit|stahnout)/, (r) => {
    const cesta = r.request().url().split('/api/')[1].split('?')[0]; volano.push(cesta);
    return r.fulfill({ json: cesta.endsWith('ulozit') ? { soubory: ['zprava.txt'] } : { k: 'n', slozka: 'x', text: r.request().postData()?.includes('"text"') ? `Dobrý den,\nk Vašemu č. j. OUX-1/${rok} doplňuji údaje.` : 'Text.', prilohy: [] } });
  });
  const navrh = (klic) => p.evaluate((k) => { const n = navrhZarazeni(zpravaPodleKlice(k).m, k); return n.spis ? n.spis.id : { znak: n.znak, druh: n.druh, lhuta: n.lhuta }; }, klic);
  const novy = (znak, druh = '', lhuta = '') => ({ znak, druh, lhuta });

  // --- existujici spis
  rovno([await navrh('em:cislo'), await navrh('em:re'), await navrh('ds:10'), await navrh('ds:11')], ['s1', 's1', 's2', 's2'], 'spis podle naseho c. j., odpovedi ve stejne veci, jejich c. j. a spisove znacky');
  rovno([await navrh('em:zrusene'), await navrh('em:ukazka')].map((x) => typeof x), ['object', 'object'], 'zruseny ani ukazkovy spis se nenabizi');
  rovno([await navrh('em:cizi'), await navrh('ds:12'), await navrh('ds:13')].map((x) => typeof x), ['object', 'object', 'object'], 'cizi cislo, jiny odesilatel ani jine cislo se nespoji');
  rovno(await navrh('em:faktura'), novy('2.4'), 'stejny predmet po mesici je novy spis, znak zustava');

  // --- novy spis
  const lhuta = (dni) => p.evaluate((n) => posunNaPracovni(plusDny(iso(new Date(Date.now() - 86400000)), n)), dni);
  rovno(await navrh('em:info'), novy('4.3', 'info106', await lhuta(15)), 'zadost o informace: znak, druh a 15 dni');
  rovno((await navrh('em:reinfo')).druh, '', 'odpoved neni nove podani');
  rovno([await navrh('em:stiz'), (await navrh('em:cizistiz')).druh], [novy('4.2', 'stiznost', await lhuta(60)), ''], 'stiznost ano, zprava o vyrizeni cizi stiznosti ne');
  rovno([await navrh('em:revize'), await navrh('em:svoz'), await navrh('em:nic')], [novy('3.3'), novy('5.1'), novy('')], 'znak podle podobneho spisu, podle slov, nebo zadny');

  // --- ctecka: cislo jednaci v textu a prirazeni
  rovno(volano, [], 'navrh sam nic nestahuje');
  await p.evaluate(() => { view = { tab: 'posta', pv: 'zpravy', zpr: 'em:text' }; render(); });
  await p.waitForSelector('[data-act=zar-priradit]');
  ok((await p.textContent('.zarazeni')).includes('v textu zprávy je číslo jednací'), 'cislo jednaci v prectenem textu a duvod navrhu');
  rovno(stavNaDisku(slozka).posta.zaznamy.map((z) => z.dokumenty.length), [1, 1, 1, 1, 1, 1], 'bez potvrzeni se nic nezapsalo');
  await p.click('[data-act=zar-novy]');
  ok((await p.textContent('.zarazeni')).includes('Navazuje na č. j.'), 'misto navrzeneho spisu jde zalozit novy');
  await p.click('[data-act=zar-zpet]'); await p.click('[data-act=zar-priradit]');
  await p.waitForFunction(() => zpravaPodleKlice('em:text').m.stav === 'evidovano'); await ulozeno(p);
  rovno([stavNaDisku(slozka).posta.zaznamy[0].dokumenty.length, await p.locator('.zarazeni').count()], [2, 0], 'zprava je druhy dokument spisu a navrh zmizel');

  // --- uprava navrhu a zalozeni; rozepsana uprava prezije prechod na jinou zpravu
  const otevri = (k) => p.evaluate((x) => { view.zpr = x; render(); }, k);
  await otevri('em:info'); await p.click('[data-act=zar-upravit]');
  await p.fill('#zar-vec', 'Informace o odpadech'); await p.selectOption('#zar-druh', 'zadost');
  rovno(await p.inputValue('#zar-lhuta'), await lhuta(30), 'jiny druh podani zmeni lhutu');
  await p.selectOption('#zar-druh', 'info106'); await p.fill('#zar-lhuta', den(5)); await p.selectOption('#zar-znak', '5.1');
  await otevri('em:nic'); await otevri('em:info');
  rovno([await p.inputValue('#zar-vec'), await p.inputValue('#zar-lhuta')], ['Informace o odpadech', den(5)], 'uprava prezije prechod na jinou zpravu');
  await p.click('[data-act=em-evidovat]');
  await p.waitForFunction(() => zpravaPodleKlice('em:info').m.stav === 'evidovano'); await ulozeno(p);
  const z = stavNaDisku(slozka).posta.zaznamy.at(-1);
  rovno([z.poradi, z.vec, z.druh, z.lhuta, z.spisZnak, z.skart], [7, 'Informace o odpadech', 'info106', den(5), '5.1', 'S/5'], 'spis je zalozeny podle upraveneho navrhu');

  // --- uzavreny rok
  await p.evaluate(() => { const s = db.posta.zaznamy[0]; s.rok -= 1; s.spisZnak = '5.3'; (db.posta.uzaverky ??= {})[s.rok] = { datum: dnes() }; zpravaPodleKlice('em:re').m.predmet = `OUX-1/${s.rok} dotaz`; view.zpr = 'em:re'; render(); });
  ok(/nový spis.*je ale uzavřený.*5\.3/s.test(await p.textContent('.zarazeni')), 'do uzavreneho roku se nepridava, novy spis prevezme znak', await p.textContent('.zarazeni'));
  ok(!volano.some((x) => x.startsWith('datovka')), 'datovka se kvuli navrhu nevolala', volano);
});
