// Prehled (jeden seznam podle nalehavosti, karty, prizpusobeni) a Posta (datovka ma vlastni tlacitko, jedno hlavni tlacitko u zpravy)
const { spustServer, novaData, vychozi, ok, rovno, stranka, zalozka, ulozeno, stavNaDisku, hlavni } = require('./spolecne');
const den = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString('sv'); };
hlavni(async () => {
  console.log('Z48 Prehled a Posta v novem usporadani');
  const d = vychozi();
  d.terminy = [
    { id: 't1', nazev: 'Pozdější termín', datum: den(40), hotovo: false }, { id: 't2', nazev: 'Blízký termín', datum: den(5), hotovo: false },
    { id: 't3', nazev: 'Zmeškaný termín', datum: den(-3), hotovo: false }, { id: 't4', nazev: 'Splněný termín', datum: den(-5), hotovo: true },
    { id: 't5', nazev: 'Vzdálený termín', datum: den(80), hotovo: false }];
  const usneseni = { id: 'u1', nadpis: '', text: '', navrh: 'Zastupitelstvo schvaluje opravu.', pro: 7, proti: 0, zdrzel: 0, ukol: 'Oslovit dodavatele', ukolKomu: 'starosta', ukolTermin: '' };
  d.zastupitele = Array.from({ length: 7 }, (_, i) => ({ id: 'c' + i, jmeno: 'Člen ' + i, funkce: 'člen zastupitelstva' }));
  const zas = (o) => ({ cas: '18:00', misto: 'Obecní úřad', pritomni: d.zastupitele.map((c) => c.id), omluveni: [], body: [], ...o });
  d.zasedani = [
    zas({ id: 'z1', cislo: 1, datum: den(-30), probehlo: true, zapisHotov: true, zverejneno: true, body: [{ id: 'b1', nazev: 'Oprava', rozprava: '', usneseni: [usneseni] }] }),
    zas({ id: 'z2', cislo: 2, datum: den(20), body: [{ id: 'b2', nazev: 'Zahájení', rozprava: '', usneseni: [] }] })];
  const cas = (h) => new Date(Date.now() - h * 3600000).toISOString();
  const zprava = (id, h, predmet, o) => ({ uid: h, mid: `<${id}@test>`, datum: cas(h), od: `${id} <${id}@example.cz>`, predmet, priloh: 0, stav: 'nova', zaznam: null, ...o });
  d.email = { zpravy: [zprava('jana', 2, 'Žádost o informace podle zákona č. 106/1999 Sb.'), zprava('petr', 30, 'Pozvánka'), zprava('stara', 50, 'Přečtená', { precteno: true })], smazane: [] };
  d.nastaveni = { prehled: { sekce: ['statistiky', 'rychle', 'hori', 'terminy', 'ukoly', 'poznamka'], skryte: [], terminyDni: 60, poznamka: '' } };
  const slozka = novaData('z48', d);
  await spustServer(slozka);
  const p = await stranka();
  const text = (s) => p.$eval(s, (e) => e.textContent.replace(/\s+/g, ' ').trim());
  const skupiny = () => p.$$eval('.pr-prace h3', (h) => h.map((x) => [x.textContent, [...x.nextElementSibling.querySelectorAll('li a:first-child, li .pr-text')].map((y) => y.textContent)]));
  const vSkupine = async (nazev, co) => (await skupiny()).some(([n, r]) => n === nazev && r.some((x) => x.includes(co)));

  // --- seznam podle nalehavosti
  await zalozka(p, 'prehled');
  rovno([await vSkupine('Po termínu', 'Zmeškaný termín'), await vSkupine('Do dvou týdnů', 'Blízký termín'), await vSkupine('Do dvou týdnů', 'vyvěsit pozvánku'), await vSkupine('Bez termínu', 'Oslovit dodavatele'), await vSkupine('Později', 'Pozdější termín')],
    [true, true, true, true, true], 'terminy, upozorneni i ukoly jsou v jednom seznamu ve spravne skupine');
  const vse = await text('.pr-prace');
  ok(!vse.includes('Splněný termín') && !vse.includes('Vzdálený termín'), 'splnene a prilis vzdalene terminy v seznamu nejsou');
  rovno((await skupiny()).map(([n]) => n), ['Po termínu', 'Do dvou týdnů', 'Bez termínu', 'Později'], 'nejnalehavejsi skupina je prvni');
  ok(/po termínu.*do dvou týdnů\.$/.test(await text('.pr-hlava p')), 'veta pod datem shrnuje, co specha', await text('.pr-hlava p'));
  await p.click('button[data-act=prehled-filtr][data-k=po]');
  rovno((await skupiny()).map(([n]) => n), ['Po termínu'], 'filtr ukaze jen vybranou skupinu');
  await p.click('.cipy button[data-act=prehled-filtr][data-k=""]');

  // --- odskrtnuti jde vratit
  await p.click('input[data-pr-klic="t:t3"]');
  await p.waitForSelector('.pr-seznam li.hotovo');
  ok((await text('.pr-seznam li.hotovo')).includes('Znovu za rok'), 'odskrtnuty termin zustane videt a jde zalozit na dalsi rok');
  await ulozeno(p);
  rovno(stavNaDisku(slozka).terminy.find((t) => t.id === 't3').hotovo, true, 'splneni se ulozilo');
  await p.click('input[data-pr-klic="t:t3"]');
  await p.waitForFunction(() => !document.querySelector('.pr-seznam li.hotovo'));
  await p.click('input[data-pr-klic="t:t3"]');
  await p.waitForSelector('.pr-seznam li.hotovo');
  await p.click('nav button[data-tab=prehled]');
  ok(!(await text('.pr-prace')).includes('Zmeškaný termín'), 'po novem otevreni Prehledu uz splneny termin v seznamu neni');

  // --- karty
  ok((await text('.pr-k-statistiky')).includes('zasedání č. 2') && (await text('.pr-k-statistiky')).includes('Na řadě: vyvěsit pozvánku'), 'karta pristiho zasedani rika, co je na rade');
  rovno(await p.$$eval('.pr-k-posta li b', (b) => b.map((x) => x.textContent)), ['jana', 'petr'], 'nova posta: jen neprectene, nejnovejsi prvni');
  rovno(await p.$$eval('.pr-karty > section', (s) => s.map((x) => x.className.split('pr-k-')[1])), ['statistiky', 'posta', 'tyden', 'rychle', 'poznamka'], 'kdo poradi nemenil, dostane nove vychozi');
  await p.click('button[data-act=prehled-upravit]');
  await p.click('button[data-act=prehled-sekce-posun][data-k=posta][data-s="-1"]');
  await p.click('input[data-act=prehled-sekce-videt][data-k=terminy]');
  rovno([await p.$eval('.pr-karty > section', (s) => s.className.includes('pr-k-posta')), (await text('.pr-prace')).includes('Blízký termín'), (await text('.pr-prace')).includes('Oslovit dodavatele')], [true, false, true], 'karty jdou preradit a cast seznamu skryt');
  await p.click('button[data-act=prehled-upravit] >> nth=0');
  await ulozeno(p);

  // --- z Prehledu primo na zpravu
  await p.route(/\/api\/email\/nahled/, (r) => r.fulfill({ json: { k: 'n', slozka: 'x', text: 'Žádám o informace.', prilohy: [] } }));
  await p.click('.pr-k-posta li button');
  rovno(await p.evaluate(() => [view.tab, view.zpr]), ['posta', 'em:<jana@test>'], 'klik na novou zpravu ji otevre v Poste');
  ok(/Může jít o žádost o informace.*§ 14 odst\. 5/.test(await text('.ct-lhuta')), 'u zadosti o informace je navrh lhuty s predpisem');
  rovno(await p.locator('.ctecka .btn.primary').count(), 1, 'u zpravy je jedno hlavni tlacitko');

  // --- nacteni e-mailu se nikdy neprihlasi do datovky
  const volano = [];
  await p.route(/\/api\/(email|datovka)\/stahnout/, (r) => { volano.push(r.request().url().split('/api/')[1].split('?')[0]); return r.fulfill({ json: [] }); });
  await p.evaluate(() => { dsNast = { user: 'x', maHeslo: true }; emailNast.email = { host: 'h', user: 'u', maHeslo: true }; view = { tab: 'posta', pv: 'zpravy' }; render(); });
  await p.click('button[data-act=zp-stahnout]');
  await p.waitForFunction(() => !emailPracuje && /nových 0/.test(emailHlaska));
  await p.waitForTimeout(150);
  rovno(volano, ['email/stahnout'], 'Nacist e-maily se do datove schranky neprihlasi');
  await p.click('button[data-act=ds-stahnout]');
  await p.waitForFunction(() => !dsPracuje && /nových 0/.test(dsHlaska));
  rovno(volano, ['email/stahnout', 'datovka/stahnout'], 'datovka se nacte jen svym tlacitkem');
  await p.evaluate(() => { emailHlaska = ''; dsHlaska = ''; render(); });
  ok(/E-mail načtený dnes v \d+:\d+\. Datovka naposledy dnes v/.test(await text('.zp-nacteno')), 'pod nadpisem je videt, kdy se naposledy nacitalo', await text('.zp-nacteno'));
  rovno(p.chyby, [], 'zadna chyba v konzoli');
});
