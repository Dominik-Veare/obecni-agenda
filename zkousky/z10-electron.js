// okno aplikace (Electron): odkazy ven, navigace ramu, ulozeni pred zavrenim, PDF, vyvojova verze
const http = require('http');
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
const { REPO, S, PORT_OKNA, PORT_CIZI, PORT_VYVOJ, ADRESA_OKNA, ADRESA_CIZI, ok, rovno, vynechano, cekej, vychozi, portVolny, programOkna, parametryOkna, spustOkno: spust, skoncil, hlavni } = require('./spolecne');

hlavni(async () => {
  console.log('Z10 okno aplikace (Electron)');
  // mistni "cizi" server: jiny puvod nez aplikace, pocita prichozi pozadavky
  const zasahy = [];
  const cizi = http.createServer((req, res) => { zasahy.push(req.url); res.writeHead(200, { 'Content-Type': 'text/html' }); res.end('<title>cizi</title>cizi stranka'); });
  await new Promise((r) => cizi.listen(PORT_CIZI, '127.0.0.1', r));

  let { app, win, data } = await spust('e1', { AGENDA_SKRYTE: '1' });
  rovno(win.url(), ADRESA_OKNA + '/', 'okno zobrazuje aplikaci');
  const verze = await win.evaluate(() => fetch('/api/verze').then((r) => r.json()));
  rovno([verze.verze, verze.vyvoj, /^[0-9a-f]{16}$/.test(verze.data)], [require(path.join(REPO, 'package.json')).version, false, true], 'sluzba verze odpovida (cislo verze, ostry rezim, otisk slozky dat)');
  // otevirani ven se zaznamenava misto skutecneho spusteni prohlizece
  await app.evaluate(({ shell }) => { global.zkVen = []; shell.openExternal = async (u) => { global.zkVen.push(u); }; });
  const ven = () => app.evaluate(() => global.zkVen.splice(0));   // app se cte az pri volani, plati i pro dalsi spusteni
  // pocka, az se nasbira ocekavany pocet predani prohlizeci (nejdele 8 s), a vrati je: vysledek nezavisi na rychlosti pocitace
  const venPo = async (n) => { for (let i = 0; i < 80 && (await app.evaluate(() => global.zkVen.length)) < n; i++) await cekej(100); await cekej(150); return ven(); };

  // --- nova okna: ven jen web a e-mail
  for (const u of ['https://www.example.com/a?b=1', 'http://example.org/', 'mailto:nekdo@example.com']) {
    await win.evaluate((x) => { window.open(x, '_blank', 'noopener'); }, u);
    rovno(await venPo(1), [u], `window.open(${u}) se preda vychozimu prohlizeci`);
  }
  for (const u of ['file:///etc/passwd', 'ms-settings:privacy', 'javascript:alert(1)', 'data:text/html,<b>x</b>', 'smb://server/sdilena', 'vbscript:x', 'file://server/sdilena/soubor.exe']) {
    await win.evaluate((x) => { try { window.open(x, '_blank', 'noopener'); } catch (e) { /* neplatna adresa */ } }, u);
    await cekej(250);
    rovno(await ven(), [], `window.open(${u}) se nikam nepreda`);
  }
  rovno(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length), 1, 'zadne dalsi okno aplikace nevzniklo');

  // --- ctecka e-mailu v okne aplikace: odkaz az po potvrzeni, prostredni tlacitko take
  await win.evaluate((ciziAdresa) => {
    db.email.zpravy.push({ uid: 5, mid: '<zk@example.com>', datum: new Date().toISOString(), od: 'Odesílatel <od@example.com>', predmet: 'Zpráva s odkazem', priloh: 0, stav: 'nova', zaznam: null });
    cteckaCache.set('email:<zk@example.com>:', { stav: 'hotovo', data: { k: 'n', slozka: 'email-5', od: 'x', komu: 'y', kopie: '', html: '<p style="font-size:30px"><a id="o" href="https://www.example.com/clanek">odkaz ve zprávě</a></p><script>parent.document.title="SKRIPT"</script><img src="' + ciziAdresa + '/pixel.gif">', text: '', prilohy: [] } });
    view = { tab: 'posta', pv: 'zpravy', zpr: 'em:<zk@example.com>' }; render();
  }, ADRESA_CIZI);
  const zprava = win.frameLocator('iframe.ct-ram');
  await zprava.locator('#o').waitFor({ timeout: 20000 });
  await cekej(400);
  ok(!/SKRIPT/.test(await win.title()) && zasahy.length === 0, 'obsah e-mailu: skript se nespustil a obrazek z internetu se nenacetl', [await win.title(), zasahy]);
  win.prijmout = false; win.dialogy.length = 0;
  await zprava.locator('#o').click();
  await cekej(400);
  ok(win.dialogy.length === 1 && win.dialogy[0].includes('Server: www.example.com'), 'kliknuti na odkaz ve zprave: dotaz se serverem', win.dialogy);
  rovno(await ven(), [], 'bez potvrzeni se prohlizec neotevre');
  win.dialogy.length = 0;
  await zprava.locator('#o').click({ button: 'middle' });
  await cekej(400);
  rovno([win.dialogy.length, await ven()], [1, []], 'prostredni tlacitko: stejny dotaz, bez potvrzeni nic');
  win.prijmout = true; win.dialogy.length = 0;
  await zprava.locator('#o').click();
  rovno(await venPo(1), ['https://www.example.com/clanek'], 'po potvrzeni se odkaz preda vychozimu prohlizeci (prave jednou)');
  rovno(await win.evaluate(() => document.querySelector('iframe.ct-ram').contentWindow.location.href), 'about:srcdoc', 'ram se zpravou zustal na miste');

  // --- PDF dokumentu z jadra aplikace
  const pdf = await win.evaluate(async () => {
    const r = await fetch('/api/dokument-pdf', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ html: htmlProExport('<h1>Zkouška PDF</h1><p>Příliš žluťoučký kůň úpěl ďábelské ódy.</p>'), zapati: patickaText() }) });
    const b = new Uint8Array(await r.arrayBuffer());
    return { stav: r.status, typ: r.headers.get('content-type'), zacatek: String.fromCharCode(...b.slice(0, 5)), delka: b.length };
  });
  ok(pdf.stav === 200 && pdf.typ === 'application/pdf' && pdf.zacatek === '%PDF-' && pdf.delka > 5000, 'PDF dokumentu se vytvori v jadru aplikace', pdf);
  rovno(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length), 1, 'pomocne okno pro PDF po sobe nezustalo');
  rovno((await win.evaluate(() => fetch('/api/tema', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"tmavy":true}' }).then((r) => r.status))), 200, 'prepnuti barvy horniho pruhu okna nespadne');

  // --- zavreni okna tesne po zapsani: zmena se nejdriv ulozi
  await win.evaluate(() => { view = { tab: 'obec' }; render(); });
  await win.fill('input[data-path="obec.telefon"]', 'ZAPSANO TESNE PRED ZAVRENIM');
  await app.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0].close(); });
  ok(await skoncil(app), 'aplikace se po zavreni okna ukoncila');
  rovno(JSON.parse(fs.readFileSync(path.join(data, 'obec.json'), 'utf8')).obec.telefon, 'ZAPSANO TESNE PRED ZAVRENIM', 'zmena zapsana tesne pred zavrenim okna je na disku');
  rovno(win.chyby, [], 'zadne chyby stranky');

  // --- ulozeni se nedari: aplikace se zepta a po navratu jde zmenu ulozit (okno viditelne, dialog nahrazen zaznamem)
  ({ app, win, data } = await spust('e2', { AGENDA_SKRYTE: null }));
  await app.evaluate(({ dialog }) => { global.zkDialogy = []; global.zkVolba = 0; dialog.showMessageBoxSync = (okno, o) => { global.zkDialogy.push(o.message + ' | ' + o.buttons.join(' / ')); return global.zkVolba; }; });
  await win.evaluate(() => { view = { tab: 'obec' }; render(); });
  await win.route('**/api/data', (r) => (r.request().method() === 'PUT' ? r.abort() : r.continue()));
  await win.fill('input[data-path="obec.telefon"]', 'NEJDE ULOZIT');
  await app.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0].close(); });
  for (let i = 0; i < 120 && !(await app.evaluate(() => global.zkDialogy.length)); i++) await cekej(100);   // dotaz prijde, az ulozeni selze (nejdele 5 s)
  await cekej(300);
  rovno(await app.evaluate(() => global.zkDialogy), ['Poslední změny se nepodařilo uložit. | Zpět do aplikace / Zavřít bez uložení'], 'kdyz ulozeni selze, aplikace se pred zavrenim zepta');
  rovno(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length), 1, 'po volbe „Zpět do aplikace“ okno zustalo otevrene');
  ok(await win.isVisible('#neulozeno'), 'v okne je videt pruh o neulozenych zmenach');
  await win.unroute('**/api/data');
  await win.waitForFunction(() => document.querySelector('#stav-ulozeni').textContent === 'Uloženo', null, { timeout: 9000 });
  await app.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0].close(); });
  ok(await skoncil(app), 'po ulozeni se okno zavre bez dotazu');
  rovno(JSON.parse(fs.readFileSync(path.join(data, 'obec.json'), 'utf8')).obec.telefon, 'NEJDE ULOZIT', 'zmena se po obnoveni ulozila a je na disku');

  // --- volba „Zavřít bez uložení“
  ({ app, win, data } = await spust('e3', { AGENDA_SKRYTE: null }));
  await app.evaluate(({ dialog }) => { global.zkDialogy = []; dialog.showMessageBoxSync = (okno, o) => { global.zkDialogy.push(o.message); return 1; }; });
  await win.evaluate(() => { view = { tab: 'obec' }; render(); });
  await win.route('**/api/data', (r) => (r.request().method() === 'PUT' ? r.abort() : r.continue()));
  await win.fill('input[data-path="obec.telefon"]', 'ZAHOZENO');
  await app.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0].close(); });
  ok(await skoncil(app), 'volba „Zavřít bez uložení“ aplikaci zavre');
  rovno(JSON.parse(fs.readFileSync(path.join(data, 'obec.json'), 'utf8')).obec.telefon, vychozi().obec.telefon, 'na disku zustal posledni ulozeny stav');

  // --- zastavene navigace (vlastni spusteni: zkusebni nastroj po zastavene navigaci ceka na jeji dokonceni)
  ({ app, win, data } = await spust('e5', { AGENDA_SKRYTE: '1' }));
  await app.evaluate(({ shell }) => { global.zkVen = []; shell.openExternal = async (u) => { global.zkVen.push(u); }; });
  // --- hlavni okno se nesmi presmerovat jinam
  await win.evaluate((ciziAdresa) => { location.href = ciziAdresa + '/hlavni'; }, ADRESA_CIZI);
  await cekej(500);
  rovno([win.url(), zasahy.length], [ADRESA_OKNA + '/', 0], 'presmerovani hlavniho okna na cizi adresu se zastavi');

  // --- ramy: cizi stranka se v ramu nenacte, vlastni obsah ano
  // ceka = adresa, na kterou se ma ram dostat (ceka se na ni nejdele 8 s); bez ni pevna prodleva pro pripady, kdy se ram nacist nema
  const ram = (html, ceka) => win.evaluate(([h, cil]) => new Promise((hotovo) => {
    const d = document.createElement('div'); d.innerHTML = h; const r = d.firstElementChild; r.id = 'zk-ram';
    document.getElementById('zk-ram')?.remove(); document.body.appendChild(r);
    const adresa = () => { try { return r.contentWindow.location.href; } catch (e) { return 'cizi puvod'; } };
    if (!cil) { setTimeout(() => hotovo(adresa()), 700); return; }
    let pokusu = 0;
    const i = setInterval(() => { if (adresa() === cil || ++pokusu >= 80) { clearInterval(i); hotovo(adresa()); } }, 100);
  }), [html, ceka]);
  rovno([await ram(`<iframe src="${ADRESA_CIZI}/ram"></iframe>`), zasahy.length], ['about:blank', 0], 'ram s cizi adresou se nenacte (zadny pozadavek neodesel)');
  rovno(await ram('<iframe src="/znak.png"></iframe>', ADRESA_OKNA + '/znak.png'), ADRESA_OKNA + '/znak.png', 'ram s obsahem aplikace se nacte (nahledy priloh)');
  rovno(await ram('<iframe sandbox="allow-same-origin" srcdoc="<p>zprava</p>"></iframe>', 'about:srcdoc'), 'about:srcdoc', 'ram s obsahem e-mailu (srcdoc) se nacte');
  // odkaz v ramu bez osetreni kliknuti (druha pojistka): navigace ramu se zastavi v hlavnim procesu
  await ram(`<iframe sandbox="allow-same-origin" srcdoc="<a id=o href=${ADRESA_CIZI}/odkaz style=font-size:40px>odkaz</a>" style="position:fixed;left:300px;top:100px;width:400px;height:200px;z-index:99;background:#fff"></iframe>`, 'about:srcdoc');
  await win.mouse.click(330, 135);   // primo mysi: zastavenou navigaci ramu by cekani zkousky nikdy nedockalo
  await cekej(800);
  rovno([await win.evaluate(() => document.getElementById('zk-ram').contentWindow.location.href), zasahy.length], ['about:srcdoc', 0], 'kliknuti na odkaz v neosetrenem ramu: ram zustava, nic se nenacte');
  await win.evaluate(() => document.getElementById('zk-ram')?.remove());

  rovno(await ven(), [], 'pri zastavenych navigacich se prohlizec neotevrel');
  await app.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0].close(); });
  ok(await skoncil(app), 'aplikace se zavrela');

  // --- obsazeny port: okno se nesmi pripojit ke sluzbe nad jinymi daty, ke sluzbe nad stejnymi daty ano
  {
    const dataA = path.join(S, 't', 'e6'), dataB = path.join(S, 't', 'e6-jina');
    for (const d of [dataA, dataB, dataB + '-profil']) fs.rmSync(d, { recursive: true, force: true });
    fs.mkdirSync(dataA, { recursive: true });
    const stavA = vychozi(); stavA.obec.telefon = 'DATA BEZICI SLUZBY';
    fs.writeFileSync(path.join(dataA, 'obec.json'), JSON.stringify(stavA));
    const prostredi = (data, dalsi = {}) => ({ ...process.env, AGENDA_PORT: String(PORT_OKNA), AGENDA_DATA: data, ...dalsi });
    ok(await portVolny(PORT_OKNA), 'port okna je po predchozich zkouskach volny');
    // sluzba spustena zvlast nad daty A
    const sluzba = spawn(process.execPath, ['server.js'], { cwd: REPO, env: prostredi(dataA), stdio: 'ignore' });
    const odpovida = () => new Promise((v) => { http.get(ADRESA_OKNA + '/api/verze', (r) => { r.resume(); v(r.statusCode === 200); }).on('error', () => v(false)); });
    for (let i = 0; i < 100 && !(await odpovida()); i++) await cekej(100);
    try {
      // okno nad jinou slozkou dat na stejnem portu: skonci s vysvetlenim, k cizim datum se nepripoji
      const jine = spawn(programOkna(), parametryOkna(dataB + '-profil'), { cwd: REPO, env: prostredi(dataB, { AGENDA_SKRYTE: '1' }), stdio: ['ignore', 'ignore', 'pipe'] });
      let hlaseni = '';
      jine.stderr.on('data', (c) => { hlaseni += c; });
      const kod = await new Promise((v) => { jine.once('exit', v); setTimeout(() => { jine.kill(); v('nedobehlo'); }, 30000); });
      rovno(kod, 1, 'okno nad jinymi daty se na obsazenem portu nespusti (kod 1)');
      ok(hlaseni.includes(`port ${PORT_OKNA} na tomto počítači už používá`), 'duvod je srozumitelne vypsany', hlaseni.slice(0, 300));
      rovno(JSON.parse(fs.readFileSync(path.join(dataA, 'obec.json'), 'utf8')).obec.telefon, 'DATA BEZICI SLUZBY', 'data bezici sluzby zustala beze zmeny');
      // okno nad stejnou slozkou dat: pripoji se k bezici sluzbe
      ({ app, win } = await spust('e6', { AGENDA_SKRYTE: '1' }, [], { kBeziciSluzbe: true }));
      rovno([win.url(), await win.evaluate(() => db.obec.telefon)], [ADRESA_OKNA + '/', 'DATA BEZICI SLUZBY'], 'okno nad stejnymi daty se k bezici sluzbe pripoji');
      await app.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0].close(); });
      ok(await skoncil(app), 'pripojene okno se zavrelo');
    } finally {
      await new Promise((v) => { sluzba.once('exit', v); sluzba.kill(); setTimeout(v, 3000); });
    }
  }

  // --- vyvojova verze: vlastni port, slozka dat a oznaceni
  // Vyvojova verze ma pevny port. Kdyz na nem prave bezi „Obecní agenda – vývoj“, tato cast se vynecha, aby se ji zkouska nedotkla.
  // Domovska slozka je pro spustene okno presmerovana do pracovni slozky zkousek, takze skutecna zkusebni data zustanou stranou.
  if (await portVolny(PORT_VYVOJ)) {
    const domov = path.join(S, 't', 'e4-domov');
    fs.rmSync(domov, { recursive: true, force: true }); fs.mkdirSync(domov, { recursive: true });
    ({ app, win } = await spust('e4', { AGENDA_SKRYTE: '1', AGENDA_PORT: null, AGENDA_DATA: null, HOME: domov, USERPROFILE: domov }, ['--vyvoj']));
    await win.waitForFunction(() => !document.querySelector('#vyvoj').hidden, null, { timeout: 5000 });
    rovno(win.url(), `http://127.0.0.1:${PORT_VYVOJ}/`, 'vyvojova verze bezi na vlastnim portu 4781');
    ok(/VÝVOJ/.test(await win.title()) && /VÝVOJ/.test(await win.textContent('#vyvoj')), 'vyvojova verze je oznacena v titulku i v panelu');
    ok(fs.existsSync(path.join(domov, 'Obecni-agenda-vyvoj', 'data', 'obec.json')), 'zkusebni data jsou ve vlastni slozce Obecni-agenda-vyvoj/data');
    rovno(await app.evaluate(({ app: a }) => a.getPath('userData')), path.join(domov, 'Obecni-agenda-vyvoj', 'profil'), 'vyvojova verze ma vlastni profil');
    rovno(await win.evaluate(() => fetch('/api/zaloha/stav').then((r) => r.json()).then((s) => s.vyvoj)), true, 'zalohy vedi, ze jde o vyvojovou verzi');
    await app.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0].close(); });
    ok(await skoncil(app), 'vyvojova verze se zavrela');
  } else vynechano(`vyvojova verze: port ${PORT_VYVOJ} je obsazeny (nejspis bezi „Obecní agenda – vývoj“)`);

  await new Promise((r) => cizi.close(r));
});
