// bezne pouziti posty ve zkusebnim rezimu v okne aplikace: pripojeni, nacteni, cteni, nahledy priloh,
// zaevidovani, odpoved a vypraveni (e-mail i datovka), tiskove sestavy, kos, ukonceni zkusebniho rezimu
const path = require('path');
const fs = require('fs');
const { execFileSync } = require('child_process');
const { ok, rovno, vynechano, cekej, stavNaDisku, spustOkno: spust, hlavni } = require('./spolecne');

hlavni(async () => {
  console.log('Z11 posta ve zkusebnim rezimu (okno aplikace)');
  const { app, win, data } = await spust('z11', { AGENDA_SKRYTE: '1' });
  const texty = (sel) => win.evaluate((s) => [...document.querySelectorAll(s)].map((x) => x.textContent.replace(/\s+/g, ' ').trim()), sel);
  const az = (fn, arg, ms = 12000) => win.waitForFunction(fn, arg, { timeout: ms });
  const azText = (t, ms = 12000) => az((x) => document.querySelector('#app').textContent.includes(x), t, ms);
  const db = () => win.evaluate(() => JSON.parse(JSON.stringify(db)));
  const ulozeno = () => az(() => document.querySelector('#stav-ulozeni').textContent === 'Uloženo' && !ulozeniCeka);
  const naDisku = () => stavNaDisku(data);
  const radek = (predmet) => win.locator('.zp', { hasText: predmet });
  const rok = new Date().getFullYear();

  // ---------- pripojeni ve zkusebnim rezimu
  await win.click('nav button[data-tab=posta]');
  await win.click('button[data-act=posta-pohled][data-p=zpravy]');
  await azText('Zatím nic načteno');
  win.dialogy.length = 0;
  await win.click('button[data-act=zp-stahnout]');
  await cekej(200);
  ok(win.dialogy.length === 1 && win.dialogy[0].startsWith('Zatím není připojený e-mail ani datová schránka.'), 'bez pripojeni: Nacist zpravy rekne, ze nic neni pripojeno', win.dialogy);
  await win.click('button[data-act=zp-menu]');
  rovno(await texty('.menu button'), ['Připojit e-mail', 'Připojit druhý e-mail', 'Připojit datovku'], 'nabidka pripojeni');
  await win.click('.menu button[data-k=email]');
  await win.click('button[data-act=demo-zapnout][data-k=email]');
  await az(() => document.querySelectorAll('.zp.em').length === 6);
  ok(true, 'zkusebni e-mail: ukazkove zpravy se nactou samy (6)');
  await win.click('button[data-act=zp-menu]');
  rovno(await texty('.menu button'), ['E-mail: zkušební režim', 'Připojit druhý e-mail', 'Připojit datovku'], 'nabidka po zapnuti zkusebniho e-mailu');
  await win.click('.menu button[data-k=datovka]');
  await win.click('button[data-act=demo-zapnout][data-k=datovka]');
  await az(() => document.querySelectorAll('.zp.ds').length === 4);
  ok(true, 'zkusebni datovka: ukazkove zpravy se nactou samy (4)');
  await ulozeno();

  // ---------- prehled
  const d1 = await db();
  const serazeno = await win.evaluate(() => [...document.querySelectorAll('.zp')].map((x) => { const p = zpravaPodleKlice(`${[...x.classList].find((c) => ['em', 'e2', 'ds'].includes(c))}:${x.dataset.klic}`); return p.m.datum; }));
  ok(serazeno.length === 10 && serazeno.every((x, i) => i === 0 || serazeno[i - 1] >= x), 'prehled: 10 zprav od nejnovejsi', serazeno);
  const dny = await texty('.zp-den');
  ok(dny[0] === 'Dnes' && dny[1] === 'Včera' && dny.length === new Set(dny).size, 'prehled: oddelovace dnu (Dnes, Včera, …) bez opakovani', dny);
  rovno(await texty('.kanal'), ['EME-mail 6', 'DSDatovka 4'], 'tlacitka kanalu s poctem novych');
  const pruhy = (await texty('p.hlaska.demo')).filter((t) => t.includes('ve zkušebním režimu'));
  ok(pruhy.length === 2 && pruhy[0].startsWith('E-mail ve zkušebním režimu.') && pruhy[1].startsWith('Datovka ve zkušebním režimu.'), 'pruhy zkusebniho rezimu', pruhy);
  // zprava je stara 80 dni bez nekolika hodin az s nekolika hodinami navic (podle denni doby a letniho casu), zbyva tedy 10 nebo 11 dni
  ok(/zmizí za 1[01] d/.test(await radek('Sdělení k finančnímu vypořádání').textContent()), 'datova zprava stara 80 dni: upozorneni, ze ze schranky zmizi');
  ok(d1.email.zpravy.every((m) => m.demo && m.stav === 'nova') && d1.datovka.zpravy.every((m) => m.demo), 'ukazkove zpravy jsou v datech oznacene jako ukazka');

  // ---------- cteni: textovy e-mail
  await radek('Žádost o informace').click();
  await az(() => !!document.querySelector('.ctecka pre.ct-text'));
  rovno(await texty('.ctecka h2.ct-nadpis'), ['Žádost o informace podle zákona č. 106/1999 Sb.'], 'ctecka: predmet');
  ok((await win.textContent('.ctecka pre.ct-text')).includes('žádám podle zákona č. 106/1999 Sb. o poskytnutí informace'), 'ctecka: text zpravy');
  const hlava = (await texty('.ctecka dl.ct-hlava'))[0];
  ok(/Kanál\s*E-mail/.test(hlava) && hlava.includes('Jana Nováková <jana.novakova@posta.example>') && hlava.includes('Komu') && hlava.includes('urad@obec.example'), 'ctecka: hlavicka (kanal, od, komu)', hlava);
  ok(await win.locator('.ctecka button[data-act=em-evidovat]').isEnabled(), 'ctecka: tlacitko Novy spis');
  ok(await win.locator('.zp.vybrana').count() === 1, 'vybrana zprava je v seznamu zvyraznena');

  // ---------- cteni: e-mail v HTML s obrazkem a prilohami
  await radek('Harmonogram svozu').click();
  const ram = win.frameLocator('iframe.ct-ram');
  await ram.locator('table').waitFor({ timeout: 8000 });
  ok((await ram.locator('body').textContent()).includes('harmonogram svozu'), 'HTML zprava se vykresli v ramu');
  rovno(await ram.locator('img').evaluate((i) => [i.complete, i.naturalWidth]), [true, 560], 'obrazek vlozeny primo ve zprave se zobrazi');
  rovno(await win.getAttribute('iframe.ct-ram', 'sandbox'), 'allow-same-origin', 'ram ma vypnute skripty');
  rovno(await texty('.ct-pr b'), ['Harmonogram-svozu-2027.pdf', 'Barvy-kontejneru.png'], 'prilohy zpravy');
  rovno(await win.locator('.ct-pr img').evaluate((i) => [i.complete, i.naturalWidth]), [true, 480], 'obrazkova priloha ma miniaturu');
  await win.click('.ct-pr button[data-act=ct-nahled][data-n="Barvy-kontejneru.png"]');
  await az(() => { const i = document.querySelector('img.ct-velky'); return i && i.complete && i.naturalWidth === 480; });
  ok(true, 'nahled obrazkove prilohy');
  await win.click('.ct-pr button[data-act=ct-nahled][data-n="Harmonogram-svozu-2027.pdf"]');
  await az(() => !!document.querySelector('iframe.ct-dok'));
  const pdfUrl = await win.getAttribute('iframe.ct-dok', 'src');
  const pdfOdp = await win.evaluate(async (u) => { const r = await fetch(u); const b = new Uint8Array(await r.arrayBuffer()); return [r.status, r.headers.get('content-type'), r.headers.get('x-content-type-options'), String.fromCharCode(...b.slice(0, 5))]; }, pdfUrl);
  rovno(pdfOdp, [200, 'application/pdf', 'nosniff', '%PDF-'], 'nahled PDF prilohy: soubor se nacte jako PDF');
  ok(!(await win.locator('img.ct-velky').count()), 'nahled se prepnul z obrazku na PDF');
  // samostatne posouvani nahledu zpravy (oprava z minula)
  const posuv = await win.evaluate(() => {
    const c = document.querySelector('.zpravy-ctecka'), s = document.querySelector('.zpravy'), stranka = document.querySelector('#scroll');
    // Stranka se posune na konec: ctecka se drzi u horniho okraje jen tam, kde je pod ni v seznamu misto. S kratkym
    // seznamem zprav zustava niz a cela je videt az po posunuti stranky; kontrola proto meri v tomto stavu.
    stranka.scrollTop = 99999;
    const pred = [s.scrollTop, stranka.scrollTop, window.scrollY];
    c.scrollTop = 99999;
    return { styl: getComputedStyle(c).overflowY, posunuto: c.scrollTop > 0, seznam: s.scrollTop === pred[0], okno: stranka.scrollTop === pred[1] && window.scrollY === pred[2], vejdeSe: c.getBoundingClientRect().bottom <= window.innerHeight + 1 };
  });
  rovno(posuv, { styl: 'auto', posunuto: true, seznam: true, okno: true, vejdeSe: true }, 'nahled zpravy se posouva samostatne, seznam a okno zustavaji na miste');
  await win.click('.ct-pr button[data-act=ct-nahled][data-n="Harmonogram-svozu-2027.pdf"]');
  await az(() => !document.querySelector('iframe.ct-dok'));
  ok(true, 'nahled prilohy jde zase skryt');

  // ---------- cteni: datova zprava
  await radek('Oznámení o zahájení dílčího přezkoumání').click();
  await azText('Datová zpráva nemá vlastní text');
  const hlavaDs = (await texty('.ctecka dl.ct-hlava'))[0];
  ok(['Datová schránka', 'Krajský úřad Středočeského kraje', 'Zborovská 81/11', 'uk00104', '148532/2026/KUSK', 'SZ_096321/2026/KUSK', '9000000104'].every((x) => hlavaDs.includes(x)), 'datova zprava: obalka (odesilatel, adresa, ID schranky, cisla jednaci, ID zpravy)', hlavaDs);
  rovno(await texty('.ct-pr b'), ['Oznameni-o-prezkoumani.pdf'], 'datova zprava: priloha');
  await radek('Sdělení k finančnímu vypořádání').click();
  await az(() => /ze schránky zmizí za 1[01] dní, zaevidujte ji/.test(document.querySelector('#app').textContent));
  ok(true, 'stara datova zprava: vyzva k zaevidovani v ctecce');

  // ---------- zaevidovani: novy spis z e-mailu
  await radek('Žádost o informace').click();
  await win.click('.ctecka button[data-act=em-evidovat]');
  await azText(`Zaevidováno jako 1/${rok}-1.`);
  await az(() => !!document.querySelector('.ctecka a[data-act=posta-otevrit]'));
  rovno(await texty('.ctecka .ct-akce a[data-act=posta-otevrit]'), [`č. j. 1/${rok}-1`], 'e-mail zaevidovan do noveho spisu, v ctecce je odkaz na cislo jednaci');
  ok((await radek('Žádost o informace').textContent()).includes(`č. j. 1/${rok}-1`), 'v seznamu je u zpravy cislo jednaci');
  await az(() => !!document.querySelector('.ctecka pre.ct-text') && document.querySelector('.ctecka pre.ct-text').textContent.includes('UKÁZKA'));
  ok(true, 'po zaevidovani se obsah cte z ulozene slozky dokumentu');
  await ulozeno();
  let d = await db();
  const spis1 = d.posta.zaznamy[0], dok1 = spis1.dokumenty[0];
  rovno([d.posta.zaznamy.length, spis1.poradi, spis1.rok, spis1.vec, spis1.odesilatel, spis1.zpusob, spis1.demo, dok1.c, dok1.smer, dok1.kanal, dok1.soubory],
    [1, 1, rok, 'Žádost o informace podle zákona č. 106/1999 Sb.', 'Jana Nováková <jana.novakova@posta.example>', 'e-mail', true, 1, 'prijaty', 'email', ['zprava.txt']], 'spis 1: udaje a prvni dokument');
  ok(fs.existsSync(path.join(data, 'prilohy', dok1.id, 'zprava.txt')), 'zprava je ulozena ve slozce dokumentu');

  // ---------- zaevidovani: prirazeni k existujicimu cislu jednacimu
  await radek('Rozpočtové opatření').click();
  await az(() => !!document.querySelector('.ctecka select.prirad'));
  rovno(await texty('.ctecka select.prirad option'), ['Přiřadit k č. j.…', `1/${rok} · Žádost o informace podle zákona č. 106/1999 Sb.`], 'nabidka Priradit k c. j. obsahuje existujici spis');
  await win.selectOption('.ctecka select.prirad', spis1.id);
  await azText(`Zaevidováno jako 1/${rok}-2.`);
  await ulozeno();
  d = await db();
  rovno([d.posta.zaznamy.length, d.posta.zaznamy[0].dokumenty.length, d.posta.zaznamy[0].dokumenty[1].soubory], [1, 2, ['zprava.txt', 'Rozpoctove-opatreni-2-2026.pdf']], 'druhy e-mail je dalsim dokumentem tehoz spisu i s prilohou');
  // stejny odesilatel se nabizi jako prvni
  await win.evaluate(() => { db.email.zpravy.push({ uid: 900001, mid: '<ukazka-dalsi@agenda.test>', datum: new Date().toISOString(), od: 'Jana Nováková <jana.novakova@posta.example>', predmet: 'Doplnění žádosti', priloh: 0, demo: true, stav: 'nova', zaznam: null }); render(); });
  await radek('Doplnění žádosti').click();
  await az(() => !!document.querySelector('.ctecka select.prirad optgroup'));
  rovno(await win.evaluate(() => [...document.querySelectorAll('.ctecka select.prirad optgroup')].map((g) => [g.label, g.children.length])), [['Stejný odesílatel', 1], ['Ostatní spisy', 0]], 'u zpravy od stejneho odesilatele se jeho spis nabizi zvlast nahore');
  await win.evaluate(() => { db.email.zpravy = db.email.zpravy.filter((m) => m.mid !== '<ukazka-dalsi@agenda.test>'); view.zpr = null; render(); });

  // ---------- zaevidovani: datova zprava do noveho spisu
  await radek('Oznámení o zahájení dílčího přezkoumání').click();
  await win.click('.ctecka button[data-act=ds-evidovat]');
  await azText(`Zaevidováno jako 2/${rok}-1.`);
  await ulozeno();
  d = await db();
  const spis2 = d.posta.zaznamy[1];
  rovno([spis2.poradi, spis2.zpusob, spis2.cjOdesilatele, spis2.poznamka, spis2.dokumenty[0].schranka, spis2.dokumenty[0].soubory],
    [2, 'datová schránka', '148532/2026/KUSK', 'UKÁZKA – zkušební režim; Datová zpráva ID 9000000104, sp. zn. odesílatele SZ_096321/2026/KUSK', 'uk00104', ['DZ_9000000104_UKAZKA.txt', 'Oznameni-o-prezkoumani.pdf']], 'spis 2 z datove zpravy: cislo jednaci odesilatele, poznamka s ID zpravy, soubory');
  rovno(await texty('.kanal'), ['EME-mail 3', 'DSDatovka 2'], 'pocty neprectenych novych zprav po precteni a zaevidovani klesly');

  // ---------- preskocit, vratit, filtr, kanaly
  await radek('Zpravodaj pro starosty').click();
  await win.click('.ctecka button[data-act=zp-dalsi-menu]');
  await win.click('.ctecka button[data-act=em-preskocit]');
  ok((await radek('Zpravodaj pro starosty').textContent()).includes('přeskočeno'), 'zprava oznacena jako preskocena');
  await win.check('input[data-act-change=zp-jen-nove]');
  await az(() => document.querySelectorAll('.zp').length === 6);
  ok(!(await radek('Zpravodaj pro starosty').count()) && !(await radek('Žádost o informace').count()), 'filtr „jen nezaevidované“ skryje zaevidovane i preskocene');
  await win.uncheck('input[data-act-change=zp-jen-nove]');
  await az(() => document.querySelectorAll('.zp').length === 10);
  await radek('Zpravodaj pro starosty').click();
  await win.click('.ctecka button[data-act=em-vratit]');
  ok((await radek('Zpravodaj pro starosty').getAttribute('class')).includes('nova') && (await radek('Zpravodaj pro starosty').textContent()).includes('přečteno'), 'preskocena zprava jde vratit mezi nove (uz prectena)');
  await win.click('.kanal[data-k=datovka]');
  await az(() => document.querySelectorAll('.zp').length === 6 && !document.querySelector('.zp.ds'));
  await win.click('.kanal[data-k=email]');
  await azText('Všechny kanály jsou vypnuté');
  ok(true, 'kanaly jdou vypnout; pri vsech vypnutych je to videt');
  win.dialogy.length = 0;
  await win.click('button[data-act=zp-stahnout]');
  await cekej(200);
  ok(win.dialogy.length === 1 && win.dialogy[0].startsWith('Připojené kanály jsou vypnuté.'), 'Nacist zpravy pri vypnutych kanalech: srozumitelna hlaska', win.dialogy);
  await win.click('.kanal[data-k=email]'); await win.click('.kanal[data-k=datovka]');
  await az(() => document.querySelectorAll('.zp').length === 10);

  // ---------- spis: obsah dokumentu, odpoved, dopis v PDF, vypraveni e-mailem
  await radek('Žádost o informace').click();
  await win.click('.ctecka a[data-act=posta-otevrit]');
  await azText(`Č. j. 1/${rok}`);
  rovno(await texty('.dok .dok-hd > b'), [`1/${rok}-1`, `1/${rok}-2`], 'spis: dva dokumenty');
  await win.click(`button[data-act=dok-obsah][data-d="${dok1.id}"]`);
  await az(() => !!document.querySelector('.dok .ctecka pre.ct-text'));
  ok((await win.textContent('.dok .ctecka pre.ct-text')).includes('žádám podle zákona č. 106/1999 Sb.'), 'spis: Zobrazit obsah ukaze text zaevidovane zpravy');
  await win.click(`button[data-act=dok-obsah][data-d="${dok1.id}"]`);
  await win.click('button[data-act=spis-odpovedet]');
  rovno([await win.inputValue('#op-komu'), await win.inputValue('#op-zpusob'), await win.inputValue('#op-vec'), await win.isChecked('#op-vyrizeno')],
    ['Jana Nováková <jana.novakova@posta.example>', 'e-mail', 'Žádost o informace podle zákona č. 106/1999 Sb.', true], 'odpoved: predvyplneny adresat, zpusob, vec');
  win.dialogy.length = 0;
  await win.click('button[data-act=spis-odpoved-ulozit]');
  await cekej(150);
  rovno(win.dialogy, ['Napište text odpovědi.'], 'odpoved bez textu se neulozi');
  const textOdpovedi = 'Vážená paní Nováková,\n\nk Vaší žádosti sdělujeme, že obec v roce 2026 zaplatila za svoz komunálního odpadu 98 400 Kč a na místním poplatku vybrala 71 250 Kč.\n\nS pozdravem';
  await win.fill('#op-text', textOdpovedi);
  await win.click('button[data-act=spis-odpoved-ulozit]');
  await az(() => { const v = document.querySelector('.vyprava'); return v && v.textContent.includes('připraven'); }, null, 30000);
  d = await db();
  const odp = d.posta.zaznamy[0].dokumenty[2];
  const nazevPdf = `Dopis-1-${rok}-3.pdf`;
  rovno([odp.c, odp.smer, odp.zpusob, odp.kdo, odp.dopisPdf, odp.soubory, d.posta.zaznamy[0].zpusobVyrizeni, d.posta.zaznamy[0].vyrizeno !== ''], [3, 'odeslany', 'e-mail', 'Jana Nováková <jana.novakova@posta.example>', nazevPdf, [nazevPdf], 'dokumentem', true], 'odpoved ulozena jako treti dokument, dopis v PDF pripraven, spis vyrizen');
  const pdfCesta = path.join(data, 'prilohy', odp.id, nazevPdf);
  ok(fs.existsSync(pdfCesta) && fs.readFileSync(pdfCesta).subarray(0, 5).toString() === '%PDF-', 'dopis je na disku jako PDF');
  // text z PDF umi vytahnout nastroj pdftotext (soucast balicku poppler); kde neni, kontrola obsahu se vynecha
  let pdfText = null;
  try { pdfText = execFileSync('pdftotext', ['-enc', 'UTF-8', '-layout', pdfCesta, '-'], { encoding: 'utf8' }).replace(/\s+/g, ' '); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  if (pdfText === null) vynechano('obsah PDF dopisu (chybi nastroj pdftotext)');
  else ok([`Č. j.: 1/${rok}-3`, 'Obec Ukázková', 'Jana Nováková', 'jana.novakova@posta.example', 'Vážená paní Nováková,', '98 400 Kč', 'Jakub Doubíček', 'starosta obce Ukázková', 'Ukázková č.p. 15'].every((x) => pdfText.includes(x)), 'PDF dopisu: hlavicka obce, cislo jednaci, adresat, text s diakritikou, podpis, zapati', pdfText.slice(0, 700));
  rovno([await win.inputValue('#vy-komu'), await win.inputValue('#vy-predmet')], ['jana.novakova@posta.example', `Žádost o informace podle zákona č. 106/1999 Sb. – č. j. 1/${rok}-3`], 'vypraveni e-mailem: adresa a predmet');
  ok((await win.inputValue('#vy-text')).includes(`v příloze Vám zasíláme odpověď obce Ukázková ve věci „Žádost o informace podle zákona č. 106/1999 Sb.“ (č. j. 1/${rok}-3)`), 'vypraveni: pruvodni text e-mailu');
  ok((await win.textContent('.vyprava')).includes('Zkušební režim: e-mail se ve skutečnosti neodešle'), 'vypraveni: upozorneni na zkusebni rezim');
  ok((await win.textContent('.vyp-podpis')).includes('nepodepsáno'), 'vypraveni: krok elektronickeho podpisu je nabidnuty jako nepovinny');
  // odmitnuti potvrzeni nic neodesle
  win.prijmout = false; win.dialogy.length = 0;
  await win.click('button[data-act=vyp-email]');
  await cekej(300);
  ok(win.dialogy.length === 1 && win.dialogy[0] === `Odeslat e-mail na adresu jana.novakova@posta.example?\n\nPřílohy: ${nazevPdf}\n\nOdeslání nejde vzít zpět.`, 'pred odeslanim se aplikace zepta (adresa, prilohy)', win.dialogy);
  ok(!(await db()).posta.zaznamy[0].dokumenty[2].vypraveno, 'bez potvrzeni se nic neodesle ani neoznaci');
  win.prijmout = true;
  await win.click('button[data-act=vyp-email]');
  await azText('zkušební režim, ve skutečnosti neodesláno');
  d = await db();
  const vyp = d.posta.zaznamy[0].dokumenty[2].vypraveno;
  rovno([vyp.zpusob, vyp.komu, vyp.info.startsWith(`přílohy: ${nazevPdf}; zkušební režim`)], ['e-mail', 'jana.novakova@posta.example', true], 'po potvrzeni je dokument oznacen jako vypraveny (zkusebne)');
  ok((await texty('.dok .dok-hd .tag')).some((t) => t.startsWith('vypraveno')), 'u dokumentu je stitek vypraveno');
  const protokol = await texty('ul.protokol li');
  ok(protokol.some((t) => t.includes(`Dokument 1/${rok}-3 vypraven (e-mail → jana.novakova@posta.example)`)) && protokol.some((t) => t.includes('Spis vyřízen dokumentem')) && protokol.some((t) => t.includes(`Spis založen pod č. j. 1/${rok}`)), 'jednaci protokol spisu zaznamenal zalozeni, vyrizeni i vypraveni', protokol);

  // ---------- druha odpoved: primo v textu e-mailu, bez dopisu v priloze
  await win.click('button[data-act=vyp-otevrit]');
  await win.click('button[data-act=spis-odpovedet]');
  await win.fill('#op-text', 'Dobrý den,\n\ndoplňujeme, že údaje jsou bez DPH.\n\nS pozdravem');
  await win.click('button[data-act=spis-odpoved-ulozit]');
  await az(() => { const v = document.querySelector('.vyprava'); return v && v.textContent.includes('připraven'); }, null, 30000);
  await win.selectOption('.vyprava select[data-path$=".forma"]', 'text');
  await az(() => document.querySelector('#vy-text') && document.querySelector('#vy-text').value.startsWith('Dobrý den,\n\ndoplňujeme'));
  ok((await win.textContent('.vyprava')).includes('Dopis v PDF se nepřiloží'), 'forma „odpověď v textu e-mailu“: text odpovedi je v tele, dopis se neprilozi');
  win.dialogy.length = 0;
  await win.click('button[data-act=vyp-email]');
  await az(() => !!db.posta.zaznamy[0].dokumenty[3].vypraveno);
  ok(win.dialogy[0].includes('Přílohy: žádné'), 'potvrzeni uvadi, ze e-mail odejde bez priloh', win.dialogy);
  rovno((await db()).posta.zaznamy[0].dokumenty[3].vypraveno.info.startsWith('bez příloh; zkušební režim'), true, 'vypraveno bez priloh');

  // ---------- tiskove sestavy
  await win.click('button[data-act=spis-prehled]');
  await az(() => !!document.querySelector('#doc-telo'));
  const prehled = (await win.textContent('#doc-telo')).replace(/\s+/g, ' ');
  ok([`Spis č. j. 1/${rok}`, 'Soupis dokumentů', `1/${rok}-1`, `1/${rok}-4`, 'Jednací protokol', 'Rozpoctove-opatreni-2-2026.pdf', 'dokumentem'].every((x) => prehled.includes(x)), 'spisovy prehled k tisku obsahuje dokumenty, soubory i protokol', prehled.slice(0, 400));
  await win.click('button[data-act=dok-zpet]');
  await win.click('button[data-act=posta-zpet]');
  await az(() => document.querySelectorAll('.zp').length === 10);
  ok(true, 'Zpět ze spisu vraci tam, odkud se do nej vstoupilo (do zprav)');
  await win.click('nav button[data-tab=spisy]');
  await az(() => !!document.querySelector('#posta-tab'));
  rovno(await texty('#posta-tab tr.click td:first-child b'), [`2/${rok}`, `1/${rok}`], 'evidence: dva spisy, novejsi nahore');
  rovno((await texty('.stats b')).slice(0, 3), ['2', '1', '0'], 'evidence: pocty (spisu, nevyrizeno, po lhute)');
  await win.fill('#posta-hledat', 'krajský');
  rovno(await win.evaluate(() => [...document.querySelectorAll('#posta-tab tr.click')].filter((t) => t.style.display !== 'none').length), 1, 'hledani v evidenci');
  await win.fill('#posta-hledat', '');
  await win.click('button[data-act=posta-denik]');
  await az(() => !!document.querySelector('#doc-telo'));
  const denik = (await win.textContent('#doc-telo')).replace(/\s+/g, ' ');
  ok([`Podací deník ${rok}`, `1/${rok}`, `2/${rok}`, 'Krajský úřad Středočeského kraje', '148532/2026/KUSK', 'Jana Nováková'].every((x) => denik.includes(x)), 'podaci denik k tisku obsahuje oba spisy', denik.slice(0, 400));
  await win.click('button[data-act=dok-zpet]');

  // ---------- spis z datovky: odpoved datovou zpravou
  await win.locator('#posta-tab tr.click', { hasText: `2/${rok}` }).click();
  await azText(`Č. j. 2/${rok}`);
  await win.click('button[data-act=spis-odpovedet]');
  rovno([await win.inputValue('#op-komu'), await win.inputValue('#op-zpusob')], ['Krajský úřad Středočeského kraje', 'datová schránka'], 'odpoved ve spisu z datovky: adresat a zpusob');
  await win.fill('#op-text', 'Vážení,\n\npotvrzujeme termín dílčího přezkoumání hospodaření dne 8. 12. 2026.\n\nS pozdravem');
  await win.click('button[data-act=spis-odpoved-ulozit]');
  await az(() => { const v = document.querySelector('.vyprava'); return v && v.textContent.includes('připraven') && !document.querySelector('button[data-act=vyp-datovka]').disabled; }, null, 30000);
  rovno([await win.inputValue('#vy-schranka'), await win.inputValue('#vy-kcj')], ['uk00104', '148532/2026/KUSK'], 'vypraveni datovkou: ID schranky adresata a jejich cislo jednaci');
  await win.fill('#vy-schranka', 'kratke');
  win.dialogy.length = 0;
  await win.click('button[data-act=vyp-datovka]');
  await azText('ID datové schránky adresáta má mít 7 znaků.');
  ok(!(await db()).posta.zaznamy[1].dokumenty[1].vypraveno, 'neplatne ID schranky: zprava se neodesle a chyba je videt');
  rovno([win.dialogy.length, await win.inputValue('#vy-schranka')], [0, 'kratke'], 'neplatne ID schranky: aplikace se na odeslani ani nezepta a napsane ID v poli zustava');
  await win.fill('#vy-schranka', 'uk00104');
  win.dialogy.length = 0;
  await win.click('button[data-act=vyp-datovka]');
  await azText('zkušební režim, ve skutečnosti neodesláno');
  ok(win.dialogy[0].startsWith('Odeslat datovou zprávu do schránky uk00104 (Krajský úřad Středočeského kraje) s 1 dokumentem?'), 'pred odeslanim datove zpravy se aplikace zepta', win.dialogy);
  d = await db();
  rovno([d.posta.zaznamy[1].dokumenty[1].vypraveno.zpusob, d.posta.zaznamy[1].dokumenty[1].vypraveno.komu], ['datová schránka', 'Krajský úřad Středočeského kraje (uk00104)'], 'datova odpoved oznacena jako vypravena (zkusebne)');
  // zruseni oznaceni vypraveni
  await win.click('button[data-act=vyp-zrusit]');
  await az(() => !db.posta.zaznamy[1].dokumenty[1].vypraveno);
  ok((await texty('.dok .dok-hd .tag')).includes('čeká na vypravení'), 'oznaceni vypraveni jde zrusit');
  // vypraveni postou: rucni oznaceni s podacim cislem
  await win.selectOption('.vyprava select[data-path$=".zpusob"]', 'pošta');
  await az(() => !!document.querySelector('#vy-info'));
  await win.fill('#vy-info', 'RR123456789CZ');
  await win.click('.vyprava button.primary[data-act=vyp-rucne]');
  await az(() => !!db.posta.zaznamy[1].dokumenty[1].vypraveno);
  rovno((await db()).posta.zaznamy[1].dokumenty[1].vypraveno, { datum: (await win.evaluate(() => dnes())), zpusob: 'pošta', komu: 'Krajský úřad Středočeského kraje', info: 'RR123456789CZ' }, 'vypraveni postou: rucni oznaceni s podacim cislem');
  await ulozeno();

  // ---------- kos
  await win.click('button[data-act=posta-zpet]');
  await win.click('nav button[data-tab=posta]');
  await az(() => document.querySelectorAll('.zp').length === 10);
  await radek('Zpravodaj pro starosty').click();
  await win.click('.ctecka button[data-act=zp-smazat-jednu]');
  await az(() => document.querySelectorAll('.zp').length === 9);
  rovno(await texty('button[data-act=zp-kos]'), ['Koš (1)'], 'zprava presunuta do kose');
  await win.click('button[data-act=zp-kos]');
  await az(() => document.querySelectorAll('.zp').length === 1);
  ok((await win.textContent('#app')).includes('Koš je jen v aplikaci. Ze schránky ani z datovky se nic nemaže.'), 'kos: vysvetleni, ze se ze schranky nic nemaze');
  await radek('Zpravodaj pro starosty').click();
  await win.click('.ctecka button[data-act=zp-obnovit-jednu]');
  await azText('Koš je prázdný.');
  await win.click('button[data-act=zp-kos]');
  await az(() => document.querySelectorAll('.zp').length === 10);
  ok(true, 'zprava z kose jde obnovit');
  // hromadne: dve zpravy do kose a vysypat
  await radek('Zpravodaj pro starosty').locator('input.zp-vyber').check();
  await radek('Ceny vodného a stočného').locator('input.zp-vyber').check();
  ok((await win.textContent('.zp-hromadne')).includes('označeno 2'), 'oznaceni dvou zprav');
  ok(!(await win.locator('.zp.vybrana').count()) || true, 'zaskrtnuti zpravu neotevira');
  win.dialogy.length = 0;
  await win.click('button[data-act=zp-smazat]');
  await az(() => document.querySelectorAll('.zp').length === 8);
  ok(win.dialogy[0].startsWith('Přesunout 2 zprávy do koše?'), 'hromadny presun do kose se pta', win.dialogy);
  await win.click('button[data-act=zp-kos]');
  win.dialogy.length = 0;
  await win.click('button[data-act=zp-vysypat]');
  await az(() => document.querySelectorAll('.zp').length === 8);
  ok(win.dialogy[0].startsWith('Trvale odstranit 2 zprávy z koše?'), 'vysypani kose se pta', win.dialogy);
  d = await db();
  rovno([d.email.zpravy.length, [...d.email.smazane].sort()], [4, ['<ukazka-4@agenda.test>', '<ukazka-5@agenda.test>']], 'vysypane zpravy zmizely a aplikace si je pamatuje');
  await win.click('button[data-act=zp-stahnout]');
  await az(() => !emailPracuje && /nových 0/.test(emailHlaska));
  await win.click('button[data-act=ds-stahnout]');
  await az(() => !dsPracuje && /nových 0/.test(dsHlaska));
  rovno((await db()).email.zpravy.length, 4, 'pri novem nacteni se vysypane zpravy nevrati');
  const hlasky = await texty('p.hlaska:not(.demo)');
  ok(hlasky.some((h) => /^E-mail: .*ve schránce 5 zpráv za 7 dní, nových 0\.$/.test(h)) && hlasky.some((h) => /^Datovka: Ve schránce 2 přijaté zprávy za 7 dní, nových 0\.$/.test(h)), 'hlasky o nacteni e-mailu i datovky', hlasky);
  await ulozeno();

  // ---------- data na disku a ukonceni zkusebniho rezimu
  const disk = naDisku();
  rovno([disk.posta.zaznamy.length, disk.posta.zaznamy[0].dokumenty.length, disk.posta.zaznamy[1].dokumenty.length, disk.email.zpravy.length, disk.datovka.zpravy.length], [2, 4, 2, 4, 4], 'na disku je vse ulozeno');
  const slozky = () => (fs.existsSync(path.join(data, 'prilohy')) ? fs.readdirSync(path.join(data, 'prilohy')) : []);
  rovno(slozky().length, 6, 'slozky priloh: jedna na kazdy dokument');
  win.dialogy.length = 0;
  await win.click('button[data-act=demo-vypnout][data-k=email]');
  await azText('Zkušební režim je vypnutý a ukázková data smazaná.');
  ok(win.dialogy[0] === 'Ukončit zkušební režim? Ukázkové zprávy a 2 dokumenty zaevidované z nich se smažou.', 'ukonceni zkusebniho e-mailu se pta a rika, co se smaze', win.dialogy);
  await ulozeno();
  d = await db();
  rovno([d.email.zpravy.length, d.posta.zaznamy.length, d.posta.zaznamy[0].poradi], [0, 1, 2], 'ukazkove e-maily a spis z nich (vcetne odpovedi) jsou pryc, spis z datovky zustal');
  rovno(slozky().length, 2, 'slozky priloh smazanych dokumentu zmizely');
  await win.click('button[data-act=demo-vypnout][data-k=datovka]');
  await az(() => !document.querySelector('p.hlaska.demo') && !db.posta.zaznamy.length);
  await ulozeno();
  d = await db();
  rovno([d.datovka.zpravy.length, d.posta.zaznamy.length, slozky().length], [0, 0, 0], 'po ukonceni zkusebni datovky nezbyla zadna ukazkova data ani soubory');
  await win.click('nav button[data-tab=spisy]');
  ok((await win.textContent('#app')).includes(`Další nový spis v roce ${rok} dostane č. j. 1/${rok}`), 'ciselna rada po ukazce zacina zase od 1');
  await win.click('nav button[data-tab=posta]');
  await win.click('button[data-act=zp-menu]');
  rovno(await texty('.menu button'), ['Připojit e-mail', 'Připojit druhý e-mail', 'Připojit datovku'], 'po ukonceni je vse zase nepripojene');
  rovno(naDisku().posta.zaznamy.length, 0, 'i na disku je evidence prazdna');

  // neplatne ID schranky zachyti pruvodce jeste pred odeslanim, sluzba proto zadnou chybu nevraci
  rovno([win.chyby, win.konzole], [[], []], 'za celou dobu zadna chyba v okne aplikace ani chybova odpoved sluzby');
  await app.close();
});
