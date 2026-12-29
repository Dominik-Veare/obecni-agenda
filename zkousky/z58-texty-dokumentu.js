// texty tistenych dokumentu: uprava u dokumentu i z Nastaveni, nahled, znacky, vychozi text, postupy
const { spustServer, novaData, vychozi, data, ok, rovno, stranka, zalozka, ulozeno, hlavni } = require('./spolecne');

hlavni(async () => {
  console.log('Z58 texty dokumentu');
  await spustServer(novaData('z58', vychozi()));
  const p = await stranka();
  const text = (sel) => p.evaluate((s) => document.querySelector(s)?.innerText.replace(/\u00a0/g, ' ') || '', sel);
  const pis = async (f) => { await p.evaluate((kod) => { const el = document.querySelector('#sabd-text'); el.value = eval(kod)(el.value); el.dispatchEvent(new Event('input', { bubbles: true })); }, String(f)); };
  const otevriOznameni = async () => { await zalozka(p, 'poplatky'); await p.evaluate(() => { akce['pop-dok']({ typ: 'oznameni' }); render(); }); };

  // --- uprava u otevreneho dokumentu
  await otevriOznameni();
  ok((await text('#doc-telo')).includes('Poplatek ze psů'), 'oznameni se sestavi z vychoziho textu');
  await p.click('button[data-act=sabd-upravit]');
  await pis((t) => t.replace('## Poplatek ze psů', 'Úřední hodiny: pondělí 17 až 19, rok {rok} <b>\n\n## Poplatek za psy') + '\n\n{neznámý údaj}');
  const nahled = await text('#sabd-nahled');
  const rok = await p.evaluate(() => view.rok);
  ok(nahled.includes(`Úřední hodiny: pondělí 17 až 19, rok ${rok} <b>`) && nahled.includes('Poplatek za psy'), 'nahled ukazuje rozepsany text s doplnenym rokem, znacky HTML jsou jen text', nahled);
  ok((await text('#sabd-kontrola')).includes('{neznámý údaj}'), 'neznamy udaj aplikace oznami');
  rovno((await data()).sablonyDokumentu?.oznameni, undefined, 'bez ulozeni se text nezmeni');
  // rozepsana uprava prezije odchod na jinou zalozku
  await zalozka(p, 'prehled'); await otevriOznameni(); await p.click('button[data-act=sabd-upravit]');
  ok((await p.inputValue('#sabd-text')).includes('Úřední hodiny'), 'rozepsany text zustane i po prepnuti zalozky');
  await pis((t) => t.replace('\n\n{neznámý údaj}', ''));
  await p.click('button[data-act=sabd-ulozit]'); await ulozeno(p);
  ok((await text('#doc-telo')).includes('Úřední hodiny: pondělí 17 až 19') && (await p.locator('.a4-list').count()) >= 1, 'po ulozeni je dokument s novym textem');
  ok((await data()).sablonyDokumentu.oznameni.text.includes('Poplatek za psy'), 'upraveny text je v datech');
  await p.reload(); await p.waitForSelector('nav button'); await otevriOznameni();
  ok((await text('#doc-telo')).includes('Poplatek za psy'), 'upraveny text plati i po novem spusteni');

  // --- vlozeni udaje a formatovani
  await p.click('button[data-act=sabd-upravit]');
  await p.evaluate(() => { const el = document.querySelector('#sabd-text'); el.value = 'začátek'; el.dispatchEvent(new Event('input', { bubbles: true })); el.setSelectionRange(7, 7); });
  await p.click('button[data-act=sabd-vlozit][data-k=rok]');
  await p.click('button[data-act=sabd-fmt][data-f="## "]');
  rovno(await p.inputValue('#sabd-text'), '## začátek{rok}', 'udaj se vlozi na misto kurzoru, podnadpis na zacatek radku');
  rovno(await p.evaluate(() => document.querySelector('#sabd-nahled h2').textContent), `začátek${rok}`, 'nahled ukaze podnadpis');
  p.prijmout = false;
  await p.click('button[data-act=sabd-zavrit]');
  ok(await p.locator('#sabd-text').count(), 'odmitnute zahozeni zmen necha upravu otevrenou');
  p.prijmout = true;
  await p.click('button[data-act=sabd-zavrit]');
  ok((await text('#doc-telo')).includes('Poplatek za psy'), 'zahozena uprava nic nezmeni');

  // --- zmena vychoziho zneni v nove verzi a navrat k nemu
  await p.evaluate(() => { db.sablonyDokumentu.oznameni.vychozi = 'starší znění'; ulozit(); });
  await p.click('button[data-act=sabd-upravit]');
  ok(await p.locator('#sabd-zmena').count(), 'kdyz se vychozi text od upravy zmenil, aplikace na to upozorni');
  await p.click('button[data-act=sabd-vychozi]'); await ulozeno(p);
  rovno([(await data()).sablonyDokumentu.oznameni, (await text('#doc-telo')).includes('Poplatek ze psů')], [undefined, true], 'vychozi text jde vratit');

  // --- Nastaveni: seznam, ukazkove udaje; vsechny texty se sestavi a zadna znacka v nich nezustane
  await zalozka(p, 'obec'); await p.click('button[data-act=nast-sekce][data-s=dokumenty]');
  rovno(await p.locator('#sablony-dokumentu button[data-act=sabd-upravit]').count(), await p.evaluate(() => klicSablon().length), 'Nastaveni vypise vsechny texty');
  rovno(await p.evaluate(() => klicSablon().filter((k) => !sablonaDokumentu(k).postup && (/[{}]|undefined|\[object/.test(ukazkaSablony(k)) || sabKontrola(k, sablonaDokumentu(k).text).length))), [], 'zadny vychozi text neobsahuje neznamy udaj');
  await p.click('button[data-act=sabd-upravit][data-k=zamer]');
  ok((await text('#sabd-nahled')).includes('pozemek parc. č. 123/4'), 'nahled z Nastaveni ma ukazkove udaje');
  await p.click('button[data-act=sabd-zavrit]');
  ok(await p.locator('#sablony-dokumentu').count(), 'zpet vede do Nastaveni');

  // --- letak Kam s odpadem: Ukazkova ma svuj text, jina obec obecny
  rovno(await p.evaluate(() => [dokumentPoplatky('trideni', 2026).includes('vedle kulturního domu'), ukazkaSablony('trideni').includes('č. 1/2021'), SABLONY_DOKUMENTU.trideni.text.includes('kulturního')]), [true, true, false], 'Ukazkova si ponecha stanoviste a vyhlasku, vychozi text je obecny');
  rovno(await p.evaluate(() => { const o = db.obec.ic, s = db.sablonyDokumentu; db.obec.ic = '00000009'; delete db.sablonyDokumentu; DOPLNKY_DAT.forEach((f) => f()); const v = Object.keys(db.sablonyDokumentu); db.obec.ic = o; db.sablonyDokumentu = s; return v; }), [], 'jina obec zacina bez uprav');

  // --- postupy: prevod na text a zpet beze ztraty, uprava, vlastni oddil, nebezpecny odkaz
  rovno(await p.evaluate(() => klicePostupu().filter((k) => { const [d, x] = k.split(':'), a = textNaPostup(d, x, postupNaText(d, x)), z = zdrojPostupu(d, x); return ODDILY_POSTUPU[d].some(([, o]) => JSON.stringify(a[o]) !== JSON.stringify(z[o] || [])) || a[uvodPostupu[d]] !== z[uvodPostupu[d]] || a.dalsi.length; })), [], 'postupy se prevedou na text a zpet beze zmeny');
  await zalozka(p, 'ukony');
  await p.click('button[data-act=sabd-upravit]');
  await pis((t) => t.replace('- Zkontrolujte oprávnění', '- Uvařte kávu | Žadateli i sobě.\n- Zkontrolujte oprávnění') + '\n- Vnitřní směrnice | javascript:alert(1)\n\n## Naše poznámky\n- Razítko je v zásuvce');
  await p.click('button[data-act=sabd-ulozit]'); await ulozeno(p);
  const ukon = await text('.ukon-telo');
  ok(ukon.includes('Uvařte kávu') && ukon.includes('Naše poznámky') && ukon.includes('Razítko je v zásuvce'), 'upraveny postup se ukaze v Dalsich ukonech i s vlastnim oddilem', ukon.slice(0, 400));
  rovno(await p.locator('.ukon-telo a[href^="javascript"]').count(), 0, 'odkaz na predpis smi vest jen na web');
  rovno(p.chyby, [], 'bez chyb na strance');
});
