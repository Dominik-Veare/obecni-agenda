// zasedani: slozeni zastupitelstva ulozene u probehleho zasedani, bod Kontrola plneni usneseni z otevrenych ukolu,
// rozeslani pozvanky a podkladu zastupitelum e-mailem (proti mistnimu napodobenemu serveru, nic neodchazi ven)
const net = require('net');
const { PORT_SMTP, spustServer, novaData, vychozi, data, ok, rovno, vynechano, stranka, zalozka, ulozeno, prekresleno, vypln, hlavni, pozadavek, krokZasedani, bodZasedani } = require('./spolecne');

hlavni(async () => {
  console.log('Z22 zasedani: slozeni zastupitelstva, kontrola usneseni, rozeslani zastupitelum');
  const pad = (n) => String(n).padStart(2, '0');
  const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const posun = (n) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return iso(d); };
  const cz = (s) => { const [y, m, d] = s.split('-'); return `${+d}. ${+m}. ${y}`; };

  // napodobeny server odchozi posty
  const spojeni = [];
  const smtp = net.createServer((s) => {
    const z = { prikazy: [], data: '' }; spojeni.push(z);
    let vData = false, zbytek = '';
    s.write('220 napodobenina ESMTP\r\n');
    s.on('data', (c) => {
      zbytek += c.toString('utf8');
      for (;;) {
        if (vData) { const k = zbytek.indexOf('\r\n.\r\n'); if (k < 0) return; z.data = zbytek.slice(0, k); zbytek = zbytek.slice(k + 5); vData = false; s.write('250 OK\r\n'); continue; }
        const k = zbytek.indexOf('\r\n'); if (k < 0) return;
        const radek = zbytek.slice(0, k); zbytek = zbytek.slice(k + 2); z.prikazy.push(radek);
        const p = radek.toUpperCase();
        if (p.startsWith('EHLO')) s.write('250-napodobenina\r\n250 AUTH PLAIN\r\n');
        else if (p.startsWith('AUTH')) s.write('235 OK\r\n');
        else if (p === 'DATA') { vData = true; s.write('354 pokracujte\r\n'); }
        else if (p === 'QUIT') { s.write('221 nashle\r\n'); s.end(); }
        else s.write('250 OK\r\n');
      }
    });
    s.on('error', () => {});
  });
  await new Promise((r) => smtp.listen(PORT_SMTP, '127.0.0.1', r));

  const obec = vychozi();
  const maily = { doubicek: 'starosta@example.cz', bulc: 'mistostarosta@example.cz', kamenova: 'kamenova@example.net', polednova: ' polednova@example.net ', cap: 'cap(zavinac)example.net' };
  for (const c of obec.zastupitele) if (maily[c.id]) c.email = maily[c.id];
  const usn = (id, navrh, pro, dalsi = {}) => ({ id, nadpis: '', text: '', navrh, pro, proti: 0, zdrzel: 7 - pro, ...dalsi });
  obec.zasedani = [{ id: 'zas1', cislo: 1, datum: posun(-30), cas: '18:00', misto: 'Obecní úřad', probehlo: true, zapisHotov: true, zverejneno: true, pritomni: obec.zastupitele.map((c) => c.id), omluveni: [],
    zapisovatel: '', overovatel1: 'cap', overovatel2: 'kolb', hoste: '', konec: '', vyhotoveno: '', soubory: [],
    body: [{ id: 'b1', nazev: 'Různé', rozprava: '', usneseni: [
      usn('u1', 'Zastupitelstvo ukládá starostovi opravit plot u hřbitova.', 7, { ukol: 'Opravit plot u hřbitova', ukolKomu: 'starosta', ukolTermin: posun(20) }),
      usn('u2', 'Zastupitelstvo ukládá objednat kontejner.', 7, { ukol: 'Objednat kontejner', splneno: true }),
      usn('u3', 'Zastupitelstvo ukládá prodat traktor.', 3, { ukol: 'Prodat traktor' }),
      usn('u4', 'Zastupitelstvo ukládá místostarostovi aktualizovat web.', 4, { ukol: 'Aktualizovat web', ukolKomu: 'místostarosta' })] }] }];
  const dir = novaData('z22', obec);
  await spustServer(dir);
  await pozadavek('/api/email/nastaveni', { method: 'POST', body: { host: '127.0.0.1', port: PORT_SMTP + 2, tls: false, kopieOdeslane: false, user: 'urad@example.cz', odesilatel: 'obec@example.cz', heslo: 'TajneHeslo22', smtpHost: '127.0.0.1', smtpPort: PORT_SMTP } });
  const p = await stranka();
  const text = async (sel) => (await p.evaluate((s) => document.querySelector(s)?.innerText || '', sel)).replace(/ /g, ' ');
  const zas = async (i) => (await data()).zasedani[i];

  // --- slozeni zastupitelstva u probehleho zasedani
  rovno(await p.evaluate(() => [db.zasedani[0].clenove.length, Object.keys(db.zasedani[0].clenove[0]).join()]), [7, 'id,jmeno,funkce'], 'probehle zasedani dostane po nacteni kopii slozeni (bez e-mailu)');
  await zalozka(p, 'obec');
  await p.click('button[data-act=clen-smazat][data-i="6"]');   // Jan Kolb
  await p.click('button[data-act=clen-smazat][data-i="5"]');   // Ema Růžková
  await ulozeno(p);
  rovno([(await data()).zastupitele.length, (await zas(0)).clenove.length], [5, 7], 'po zmene zastupitelstva ma stare zasedani porad sedm clenu');
  await zalozka(p, 'zasedani');
  await p.click('[data-act=otevrit][data-id=zas1]');
  await krokZasedani(p, 3);
  let t = await text('#app');
  ok(t.includes('Přítomno 7 ze 7 členů') && t.includes('potřeba aspoň 4 hlasů pro') && t.includes('Jan Kolb') && t.includes('Ema Růžková'), 'stare zasedani pocita se svym slozenim', t.slice(0, 900));
  ok((await text('#zas-slozeni')).includes('Složení zastupitelstva (7 členů) je uložené u tohoto zasedání') && !!(await p.$('button[data-act=zas-slozeni-prevzit]')), 'detail rika, ze slozeni je ulozene, a nabizi prevzeti soucasneho');
  rovno(await p.$$eval('.podbod .hlasovani .tag', (x) => x.map((e) => e.textContent).filter((s) => /schváleno|nepřijato/.test(s))), ['schváleno', 'schváleno', 'nepřijato', 'schváleno'], 'tri hlasy ze sedmi nestaci, i kdyz by v petiiclennem zastupitelstvu stacily');
  await krokZasedani(p, 4);
  await p.click('button[data-act=dokument][data-typ=zapis]');
  t = await p.evaluate(() => document.querySelector('#doc').innerText.replace(/\s+/g, ' '));
  ok(t.includes('Vladislav Čáp, Ema Růžková, Jan Kolb') && t.includes('Usnesení č. 3 nebylo přijato'), 'zapis stareho zasedani uvadi tehdejsi cleny', t.slice(0, 700));
  await p.click('button[data-act=dok-zpet]');
  await zalozka(p, 'usneseni');
  rovno(await p.$$eval('#app table tr td .tag', (x) => x.map((e) => e.textContent).filter((s) => /schváleno|nepřijato/.test(s)).sort()), ['nepřijato', 'schváleno', 'schváleno', 'schváleno'], 'prehled usneseni hodnoti podle slozeni v den zasedani');

  // --- nove zasedani: soucasne slozeni a predvyplnena kontrola plneni usneseni
  await zalozka(p, 'zasedani');
  await p.click('button[data-act=nove-zasedani]');
  await ulozeno(p);
  let z = await zas(1);
  const ukol1 = `- Usnesení č. 1 z ${cz(posun(-30))}: Opravit plot u hřbitova, odpovídá starosta, termín ${cz(posun(20))} – stav: `;
  const ukol4 = `- Usnesení č. 4 z ${cz(posun(-30))}: Aktualizovat web, odpovídá místostarosta – stav: `;
  rovno([z.body[2].nazev, z.body[2].rozprava, z.clenove], ['Kontrola plnění usnesení', `${ukol1}\n${ukol4}`, undefined], 'bod Kontrola plneni usneseni: jen otevrene ukoly ze schvalenych usneseni; slozeni se zatim neuklada');
  await krokZasedani(p, 3);
  t = await text('#app');
  ok(t.includes('Přítomno 5 z 5 členů') && t.includes('potřeba aspoň 3 hlasů pro') && !t.includes('Jan Kolb'), 'nove zasedani pocita se soucasnym slozenim', t.slice(0, 600));
  await bodZasedani(p, 2);
  p.dialogy.length = 0;
  await p.click('button[data-act=bod-ukoly]');
  ok(p.dialogy.length === 1 && p.dialogy[0].text === 'Všechny otevřené úkoly už v bodu jsou.', 'ukoly se do bodu nevlozi dvakrat', p.dialogy);
  await vypln(p, 'textarea[data-path="zasedani.1.body.2.rozprava"]', `Starosta informoval o plnění.\n${ukol1}splněno`);
  ok((await p.textContent('button[data-act=bod-ukoly]')).includes('(2)'), 'tlacitko ukazuje pocet otevrenych ukolu');
  await p.click('button[data-act=bod-ukoly]');
  await ulozeno(p);
  rovno((await zas(1)).body[2].rozprava, `Starosta informoval o plnění.\n${ukol1}splněno\n${ukol4}`, 'chybejici ukol se doplni na konec, rozepsany text zustane');

  // --- pozvanka rozeslana mimo aplikaci: jen zaskrtnuti, nic se neposila
  await vypln(p, 'input[data-path="zasedani.1.datum"]', posun(5));
  const upozorneni = () => p.evaluate(() => polozkyPrehledu(db.nastaveni?.prehled || { sekce: VYCHOZI_PREHLED_SEKCE, skryte: [], terminyDni: 60 }).filter((x) => JSON.stringify(x).includes('nebyla rozeslána')).length);
  const krok2 = () => text('.zas-kroky button[data-i="2"]');
  await krokZasedani(p, 2);
  rovno([await upozorneni(), (await krok2()).includes('neodesláno'), await p.isChecked('#roz-mimo')], [1, true, false], 'nerozeslana pozvanka: Prehled upozornuje');
  await p.check('#roz-mimo');
  await ulozeno(p);
  rovno([(await zas(1)).rozeslano, await upozorneni(), (await krok2()).includes('✓'), spojeni.length], [[{ datum: posun(0), cas: '', komu: [], prilohy: [], info: '', mimo: true }], 0, true, 0], 'zaskrtnuti Rozeslano mimo aplikaci: krok je hotovy, Prehled neupozornuje, nic neodeslo');
  await vypln(p, '#roz-mimo-udaje input[type=date]', posun(-2));
  await vypln(p, '#roz-mimo-udaje input[type=text]', 'osobně všem');
  await ulozeno(p);
  const mimo = (await zas(1)).rozeslano[0];
  rovno([mimo.datum, mimo.info], [posun(-2), 'osobně všem'], 'den a poznamka se ulozi');
  await p.click('button[data-act=rozeslat-otevrit]');
  rovno(await text('#roz-historie'), `Rozesláno mimo aplikaci ${cz(posun(-2))}: osobně všem`, 'historie rozeslani uvadi rucni zapis');
  await p.click('button[data-act=rozeslat-otevrit]');
  await vypln(p, '#roz-mimo-udaje input[type=date]', '');
  ok(/odesláno$/.test((await krok2()).trim()), 'bez data krok ukaze jen odesláno', await krok2());
  p.prijmout = false;
  await p.click('#roz-mimo');
  await prekresleno(p);
  rovno([await p.isChecked('#roz-mimo'), (await zas(1)).rozeslano.length], [true, 1], 'odmitnute zruseni nic nesmaze');
  p.prijmout = true;
  await p.click('#roz-mimo');
  await ulozeno(p);
  rovno([(await zas(1)).rozeslano, await upozorneni(), await p.isChecked('#roz-mimo')], [[], 1, false], 'odskrtnuti zaznam zrusi a upozorneni se vrati');
  await krokZasedani(p, 3);

  // --- rozeslani pozvanky zastupitelum
  await vypln(p, 'input[data-path="zasedani.1.datum"]', posun(10));
  await vypln(p, 'textarea[data-path="zasedani.1.body.2.rozprava"]', '');
  await krokZasedani(p, 2);
  await p.click('button[data-act=rozeslat-otevrit]');
  await p.waitForSelector('#rozeslani button[data-act=rozeslat-odeslat]:not([disabled])');
  rovno([await p.$$eval('.roz-komu', (x) => x.map((e) => e.value)), await text('#roz-bez')], [['doubicek', 'bulc', 'kamenova', 'polednova'], 'Bez e-mailu: Vladislav Čáp. Adresy doplníte v záložce Nastavení; těmto členům pozvánku předejte jinak.'], 'prijemci: clenove s platnou adresou, ostatni vypsani');
  const predmet = `Pozvánka na 2. zasedání Zastupitelstva obce Ukázková dne ${cz(posun(10))}`;
  t = await p.inputValue('#roz-text');
  ok((await p.inputValue('#roz-predmet')) === predmet && t.includes(`které se koná ${cz(posun(10))} od 18:00 hodin`) && t.includes('Navržený program:\n1. Zahájení\n2. Schválení programu\n3. Kontrola plnění usnesení') && t.includes('Jakub Doubíček\nstarosta obce Ukázková'), 'predmet a text s programem', t);
  await p.setInputFiles('#rozeslani input.zas-soubory', { name: 'Navrh rozpoctu.txt', mimeType: 'text/plain', buffer: Buffer.from('podklad k bodu rozpočet') });
  await p.waitForSelector('.roz-pril[value="Navrh rozpoctu.txt"]');
  await p.check('.roz-pril[value="Navrh rozpoctu.txt"]');
  await p.uncheck('.roz-komu[value=kamenova]');
  // odmitnute potvrzeni nic neodesle
  p.prijmout = false; p.dialogy.length = 0;
  await p.click('button[data-act=rozeslat-odeslat]');
  await p.waitForTimeout(300);
  ok(p.dialogy.length === 1 && p.dialogy[0].typ === 'confirm' && p.dialogy[0].text.startsWith('Odeslat e-mail 3 zastupitelům ze schránky obec@example.cz?') && p.dialogy[0].text.includes('Jakub Doubíček <starosta@example.cz>') && p.dialogy[0].text.includes('Irena Polednová <polednova@example.net>')
    && !p.dialogy[0].text.includes('kamenova@') && p.dialogy[0].text.includes('Přílohy: Pozvanka-zasedani-2-') && p.dialogy[0].text.includes('Navrh rozpoctu.txt'), 'pred odeslanim dotaz s adresami a prilohami', p.dialogy);
  rovno([spojeni.length, (await zas(1)).rozeslano || []], [0, []], 'bez potvrzeni se nic neodesle');
  p.prijmout = true;
  await p.click('button[data-act=rozeslat-odeslat]');
  await p.waitForFunction(() => /odešel|nepodařilo/.test(document.querySelector('#roz-hlaska')?.textContent || '') && !rozPracuje, null, { timeout: 90000 });
  let sPdf = true;
  if ((await text('#roz-hlaska')).includes('Pozvánku v PDF se nepodařilo vytvořit')) {
    // pocitac bez programu pro prevod do PDF: aplikace nic neodesle a poradi, co dal
    sPdf = false;
    vynechano('pozvanka v PDF jako priloha', 'na tomto pocitaci neni LibreOffice');
    rovno([spojeni.length, await p.isChecked('.roz-komu[value=kamenova]'), await p.isChecked('.roz-pril[value="Navrh rozpoctu.txt"]')], [0, false, true], 'bez PDF se nic neodeslalo a formular zustal vyplneny');
    await p.uncheck('#roz-pdf');
    await p.click('button[data-act=rozeslat-odeslat]');
    await p.waitForFunction(() => /odešel/.test(document.querySelector('#roz-hlaska')?.textContent || '') && !rozPracuje);
  }
  rovno([await text('#roz-hlaska'), spojeni.length], ['E-mail odešel 3 zastupitelům.', 1], 'e-mail odesel jednim spojenim');
  const s = spojeni[0], hl = s.data.split('\r\n\r\n')[0].replace(/\r\n\s+/g, ' ');
  rovno(s.prikazy.filter((x) => /^RCPT TO/i.test(x)).map((x) => x.match(/<(.*?)>/)[1]), ['starosta@example.cz', 'mistostarosta@example.cz', 'polednova@example.net'], 'obalka: vybrani zastupitele, adresa bez mezer');
  ok(/^To: starosta@example\.cz, mistostarosta@example\.cz, polednova@example\.net$/m.test(hl) && /^From: .*<obec@example\.cz>$/m.test(hl), 'hlavicky From a To', hl);
  rovno((s.data.match(/Content-Disposition: attachment/g) || []).length, sPdf ? 2 : 1, 'prilohy e-mailu');
  ok(s.data.includes(Buffer.from('podklad k bodu rozpočet').toString('base64')) && (!sPdf || s.data.includes(Buffer.from('%PDF-').toString('base64').slice(0, 6))), 'obsah priloh: podklad a pozvanka v PDF');
  await ulozeno(p);
  z = await zas(1);
  rovno([z.rozeslano.length, z.rozeslano[0].datum, z.rozeslano[0].komu, z.rozeslano[0].prilohy.length, /^ID zprávy <.+>$/.test(z.rozeslano[0].info), z.soubory.includes('Navrh rozpoctu.txt')],
    [1, posun(0), ['Jakub Doubíček', 'Mgr. Filip Bulč', 'Irena Polednová'], sPdf ? 2 : 1, true, true], 'rozeslani je zapsane u zasedani');
  ok((await text('#roz-historie')).includes(`Rozesláno ${cz(posun(0))}`) && (await text('#roz-historie')).includes('Jakub Doubíček, Mgr. Filip Bulč, Irena Polednová'), 'historie rozeslani je videt');

  // --- oznaceni Probehlo ulozi slozeni; prevzeti soucasneho slozeni u stareho zasedani
  await krokZasedani(p, 3);
  await p.check('input[data-path="zasedani.1.probehlo"]');
  await prekresleno(p);
  await ulozeno(p);
  rovno((await zas(1)).clenove.map((c) => c.id), ['doubicek', 'bulc', 'kamenova', 'polednova', 'cap'], 'po oznaceni Probehlo se ulozi tehdejsi slozeni');
  ok(!(await p.$('button[data-act=zas-slozeni-prevzit]')) && !(await p.$('button[data-act=bod-ukoly]')), 'shodne slozeni neni co prebirat; probehle zasedani uz ukoly nedoplnuje');
  await p.click('button[data-act=zpet]');
  await p.click('[data-act=otevrit][data-id=zas1]');
  await krokZasedani(p, 3);
  await p.click('button[data-act=zas-slozeni-prevzit]');
  await ulozeno(p);
  rovno([(await zas(0)).clenove.length, (await text('#app')).includes('z 5 členů')], [5, true], 'prevzeti soucasneho slozeni po potvrzeni');
  rovno(p.chyby.filter((c) => (sPdf || !/501/.test(c)) && !/502/.test(c)), [], 'zadne chyby stranky');
  await new Promise((r) => smtp.close(r));
});
