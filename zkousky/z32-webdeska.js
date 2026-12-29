// napojeni uredni desky na web obce (Galileo CMS): prihlaseni, overeni, nahrani PDF pres gcmfile,
// odeslani formulare s double-submit CSRF, vyprseni relace, odhlaseni. Vse proti mistni napodobenine webu.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { spustServer, novaData, vychozi, data, ok, rovno, stranka, zalozka, ulozeno, hlavni, krokZasedani, bodZasedani } = require('./spolecne');

const FORM_HTML = `<!DOCTYPE html><html lang="cs"><body>
<form name="document_form" method="post">
  <select name="document_form[category]">
    <option value="">-- Zvolte kategorii --</option>
    <option value="1">Vyhlášky</option>
    <option value="2">Usnesení</option>
    <option value="3">Ostatní dokumenty</option>
    <option value="4">Rozpočet a další dokumenty</option>
  </select>
  <select name="document_form[shift]">
    <option value=""></option>
    <optgroup label="Úřad / Vyhlášky obce">
      <option value="75_7">Obecně závazné vyhlášky</option>
    </optgroup>
  </select>
  <input type="text" name="document_form[insertedDate]" value="10. 12. 2026">
  <input type="hidden" name="document_form[_token]" data-controller="csrf-protection" value="csrf-token">
  <script>edt.editor.gcm_phpsessid='test-php-sess-99';</script>
</form></body></html>`;

function spustMockGalileo() {
  const zaznam = { nahrane: [], odeslane: [], platnaRelace: true };
  const srv = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const buf = Buffer.concat(chunks);
      const cookie = String(req.headers.cookie || '');
      const maRelaci = zaznam.platnaRelace && cookie.includes('PHPSESSID=test-sid-123');
      if (!maRelaci) {
        res.writeHead(302, { Location: '/admin/login' });
        return res.end();
      }
      if (req.url === '/admin/content/urad/uredni-deska/-/documents/create' && req.method === 'GET') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        return res.end(FORM_HTML);
      }
      if (req.url === '/modules/editor/swfupload/gcmfile/upload.php' && req.method === 'POST') {
        const text = buf.toString('latin1');
        const mFile = /name="resume_file"; filename="([^"]+)"/.exec(text);
        const nazev = mFile ? Buffer.from(mFile[1], 'latin1').toString('utf8') : 'soubor.pdf';
        const maSess = text.includes('name="PHPSESSID"\r\n\r\ntest-php-sess-99');
        const maMod = text.includes('name="module_config"\r\n\r\nuredni_deska');
        zaznam.nahrane.push({ nazev, maSess, maMod, velikost: buf.length });
        const idx = zaznam.nahrane.length;
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({
          result: {
            element: {
              class: 'file',
              title: `Soubor ke stáhnutí: ${nazev}`,
              href: `/e_download.php?file=/data/uredni_deska/obsah900_${idx}.pdf&original=${encodeURIComponent(nazev)}`,
              text: nazev,
              fileData: ' Typ: PDF dokument, Velikost: 1.2 kB',
            },
          },
        }));
      }
      if (req.url === '/admin/content/urad/uredni-deska/-/documents/create' && req.method === 'POST') {
        const q = new URLSearchParams(buf.toString('utf8'));
        const token = q.get('document_form[_token]') || '';
        const csrfOk = token.length >= 20 && cookie.includes(`csrf-token_${token}=csrf-token`);
        zaznam.odeslane.push({ pole: Object.fromEntries(q.entries()), csrfOk });
        if (!csrfOk) {
          res.writeHead(422, { 'Content-Type': 'text/html; charset=utf-8' });
          return res.end('<div class="alert-danger">Neplatný CSRF token</div>');
        }
        res.writeHead(302, { Location: '/admin/content/urad/uredni-deska/-/documents/901' });
        return res.end();
      }
      res.writeHead(404);
      res.end('Nenalezeno');
    });
  });
  return new Promise((resolve) => {
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      resolve({ url: `http://127.0.0.1:${port}`, zaznam, zavrit: () => new Promise((r) => srv.close(r)) });
    });
  });
}

hlavni(async () => {
  console.log('Z32 webdeska (Galileo CMS)');
  const mock = await spustMockGalileo();
  try {
    const obec = vychozi();
    obec.posta = {
      zkratka: 'OM',
      zaznamy: [{
        id: 'sp1', poradi: 12, rok: 2026, smer: 'doruceny', datum: '2026-12-01',
        vec: 'Rozpočtové opatření č. 3/2026', odesilatel: 'Obec Ukázková',
        dokumenty: [{ id: 'dok1', c: 1, smer: 'odeslany', datum: '2026-12-01', popis: 'Rozpočtové opatření', soubory: ['opatreni-3-2026.pdf'] }],
        protokol: [],
      }],
    };
    obec.zasedani = [{
      id: 'zas1', cislo: 6, datum: '2026-12-20', cas: '18:00', misto: 'Obecní úřad Ukázková',
      probehlo: false, zapisHotov: false, zverejneno: false,
      pritomni: obec.zastupitele.map((c) => c.id), omluveni: [], zapisovatel: 'Jan Novák',
      overovatel1: '', overovatel2: '', hoste: '', konec: '', vyhotoveno: '', soubory: [],
      body: [{ id: 'b1', nazev: 'Zahájení', rozprava: '', usneseni: [] }, { id: 'b2', nazev: 'Rozpočet 2027', rozprava: '', usneseni: [] }],
    }];
    obec.deska = {
      zaznamy: [{
        id: 'ud1', nazev: 'Schválené rozpočtové opatření č. 3/2026', druh: 'opatreni',
        puvodce: '', cj: 'OM-12/2026', vyveseno: '2026-12-10', dni: null, do: '2027-03-31',
        sejmuto: '', elektronicky: false, vratit: false, vraceno: '', spis: 'sp1', zdroj: '', poznamka: '',
      }],
    };
    const dir = novaData('z32', obec);
    const prilDir = path.join(dir, 'prilohy', 'dok1');
    fs.mkdirSync(prilDir, { recursive: true });
    fs.writeFileSync(path.join(prilDir, 'opatreni-3-2026.pdf'), '%PDF-1.4 test spis pdf');

    await spustServer(dir, { AGENDA_WEB: mock.url });
    const p = await stranka();

    await zalozka(p, 'deska');
    await p.click('button[data-act=wd-panel]');
    await p.waitForSelector('#wd-stav');
    rovno(await p.textContent('#wd-stav'), 'nepřihlášeno', 'bez prihlaseni je stav neprihlaseno');

    // prihlaseni ve zkusebnim rezimu + nacteni kategorii z napodobeneho webu
    const stavPo = await p.evaluate(() => api('/api/webdeska/prihlasit-zkouska', { cookies: [{ name: 'PHPSESSID', value: 'test-sid-123' }] }));
    rovno(stavPo.prihlaseno, true, 'prihlaseni ulozi relaci');
    rovno(stavPo.kategorie.length, 4, 'overeni nacte kategorie z formulare webu');
    rovno(stavPo.presuny[0].value, '75_7', 'overeni nacte moznosti presunu po sejmuti');

    // otevrit zaznam a formular vyveseni na web
    await p.click('.dok button[data-act=deska-upravit]');
    await p.waitForSelector('button[data-act=wd-otevrit]');
    await p.click('button[data-act=wd-otevrit]');
    await p.waitForSelector('#wd-form');
    await p.evaluate(() => nactiWebDeska());
    await p.waitForFunction(() => !document.querySelector('button[data-act=wd-odeslat]')?.disabled);

    rovno(await p.inputValue('#wd-kat'), '4', 'druh opatreni predvybere kategorii Rozpocet');
    rovno(await p.inputValue('#wd-nazev'), 'Schválené rozpočtové opatření č. 3/2026', 'predvyplni nazev dokumentu');
    rovno(await p.inputValue('#wd-vyveseno'), '2026-12-10', 'predvyplni datum vyveseni');
    rovno(await p.inputValue('#wd-sejmuto'), '2027-03-31', 'predvyplni datum sejmuti');
    ok(await p.isChecked('input[data-wd-spis-soubor="dok1/opatreni-3-2026.pdf"]'), 'PDF ze spisu je automaticky zaskrtnute');

    // pridat druhy soubor z pocitace a doprovodny text
    const tmpPdf = path.join(dir, 'priloha-navic.pdf');
    fs.writeFileSync(tmpPdf, '%PDF-1.4 druhy soubor');
    await p.setInputFiles('#wd-soubor', tmpPdf);
    await p.waitForFunction(() => document.querySelector('#wd-form').innerText.includes('priloha-navic.pdf'));
    await p.fill('#wd-text', 'Schváleno usnesením zastupitelstva.');

    // odeslat na web
    await p.click('button[data-act=wd-odeslat]');
    await p.waitForFunction(() => !document.querySelector('#wd-form'));
    await ulozeno(p);

    // overeni na strane napodobeneho Galilea
    rovno(mock.zaznam.nahrane.length, 2, 'na web se nahraly obe PDF prilohy pres gcmfile');
    ok(mock.zaznam.nahrane.every((x) => x.maSess && x.maMod), 'gcmfile dostal PHPSESSID i module_config=uredni_deska');
    rovno(mock.zaznam.odeslane.length, 1, 'formular dokumentu se odeslal jednou');
    const odesl = mock.zaznam.odeslane[0];
    ok(odesl.csrfOk, 'odeslani pouzilo platny Symfony double-submit CSRF token');
    rovno(odesl.pole['document_form[category]'], '4', 'odeslana kategorie');
    rovno(odesl.pole['document_form[postedDate]'], '10. 12. 2026', 'datum vyveseni ve formatu d. m. Y');
    rovno(odesl.pole['document_form[removedDate]'], '31. 3. 2027', 'datum sejmuti ve formatu d. m. Y');
    rovno(odesl.pole['document_form[showInTitlePage]'], '1', 'titulni stranka je zapnuta');
    ok(odesl.pole['document_form[obsah]'].includes('Schváleno usnesením zastupitelstva.'), 'obsah obsahuje doprovodny text');
    ok(odesl.pole['document_form[obsah]'].includes('obsah900_1.pdf') && odesl.pole['document_form[obsah]'].includes('obsah900_2.pdf'), 'obsah obsahuje odkazy na obe nahrane PDF');

    // overeni ulozenych dat v aplikaci
    const z = (await data()).deska.zaznamy[0];
    rovno(z.elektronicky, true, 'zaznam se oznacil jako zverejneny elektronicky');
    rovno(z.web.id, '901', 'ulozilo se ID dokumentu z webu');
    rovno(z.web.priloh, 2, 'ulozil se pocet priloh');
    ok(await p.evaluate(() => document.querySelector('.dok.otevreny').innerText.includes('Na webu vyvěšeno')), 'u zaznamu se zobrazuje stav vyveseni na webu');

    // --- vyveseni pozvanky primo z modulu Zasedani + automaticke dolozky v pozvance i zapisu
    await zalozka(p, 'zasedani');
    await p.click('tr[data-act=otevrit]');
    // pred vyvesenim ma zapis i pozvanka prazdne tecky pro vyveseni
    await krokZasedani(p, 4);
    await p.click('button[data-act=dokument][data-typ=zapis]');
    ok((await p.innerText('#doc-telo')).includes('Informace o konání zasedání byla vyvěšena na úřední desce i elektronicky dne: ........................'), 'zapis bez vyveseni obsahuje dolozku s teckami');
    await p.click('button[data-act=dok-zpet]');

    // otevrit pozvanku rovnou pro vyveseni na web z detailu zasedani
    await krokZasedani(p, 1);
    await p.click('a[data-act=deska-pozvanka-web]');
    await p.waitForSelector('#wd-form');
    ok(await p.isChecked('#dok-vr'), 'otevreni pozvanky k vyveseni automaticky zapne verzi v. r.');
    rovno(await p.inputValue('#wd-sejmuto'), '2026-12-21', 'datum sejmuti pozvanky je den po zasedani');
    await p.fill('#wd-vyveseno', '2026-12-10');
    const predNahr = mock.zaznam.nahrane.length;
    await p.click('button[data-act=wd-dok-odeslat]');
    await p.waitForSelector('#wd-dok-zprava', { timeout: 60000 });
    await ulozeno(p);

    rovno(mock.zaznam.nahrane.length, predNahr + 1, 'pozvanka se automaticky prevedla do PDF a nahrala na web');
    ok(/Pozvanka-6-2026-uredni-deska\.pdf/i.test(mock.zaznam.nahrane[predNahr].nazev), 'nahrane PDF ma nazev pozvanky pro uredni desku');
    ok((await p.innerText('#doc-telo')).includes('Vyvěšeno na úřední desce i elektronicky dne: 10. 12. 2026'), 'po vyveseni se datum ihned propise do pozvanky');

    // zpet do zasedani: radek hlida vyveseni a zapis ma dolozku o vyveseni
    await p.click('button[data-act=dok-zpet]');
    await krokZasedani(p, 1);
    ok((await p.innerText('#app')).includes('Pozvánka na úřední desce od 10. 12. 2026 (i na webu)'), 'detail zasedani ukazuje vyveseni pozvanky vcetne webu');
    await krokZasedani(p, 4);
    await p.click('button[data-act=dokument][data-typ=zapis]');
    ok((await p.innerText('#doc-telo')).includes('Informace o konání zasedání byla vyvěšena na úřední desce i elektronicky dne 10. 12. 2026 (dosud nesejmuto).'), 'zapis automaticky prebira datum vyveseni pozvanky');
    await p.click('button[data-act=dok-zpet]');

    // po sejmuti pozvanky se datum sejmuti propise do pozvanky i do zapisu
    await p.evaluate(() => { const z = deskaPodleZdroje('zasedani:zas1')[0]; z.sejmuto = '2026-12-21'; ulozit(); render(); });
    await ulozeno(p);
    await krokZasedani(p, 1);
    await p.click('button[data-act=dokument][data-typ=pozvanka]');
    ok((await p.innerText('#doc-telo')).includes('Sejmuto dne: 21. 12. 2026'), 'pozvanka po sejmuti ukazuje datum sejmuti');
    await p.click('button[data-act=dok-zpet]');
    await krokZasedani(p, 4);
    await p.click('button[data-act=dokument][data-typ=zapis]');
    ok((await p.innerText('#doc-telo')).includes('vyvěšena na úřední desce i elektronicky dne 10. 12. 2026 a sejmuta dne 21. 12. 2026.'), 'zapis po sejmuti ukazuje datum vyveseni i sejmuti');
    await p.click('button[data-act=dok-zpet]');

    // vyprseni relace na serveru
    await zalozka(p, 'deska');
    mock.zaznam.platnaRelace = false;
    await p.click('.dok button[data-act=deska-upravit]');
    await p.waitForSelector('button[data-act=wd-otevrit]');
    await p.click('button[data-act=wd-otevrit]');
    await p.waitForSelector('#wd-form');
    await p.click('button[data-act=wd-odeslat]');
    await p.waitForSelector('#wd-chyba');
    ok(await p.evaluate(() => /vypršelo/i.test(document.querySelector('#wd-chyba').innerText)), 'pri vyprseni relace se zobrazi srozumitelna hlaska');
    if (!(await p.$('#wd-stav'))) await p.click('button[data-act=wd-panel]');
    await p.waitForFunction(() => document.querySelector('#wd-stav')?.textContent === 'nepřihlášeno');
    ok(true, 'po vyprseni relace se stav prepne zpet na neprihlaseno');
  } finally {
    await mock.zavrit();
  }
});
