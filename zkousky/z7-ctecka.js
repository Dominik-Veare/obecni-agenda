// ctecka e-mailu: obsah v uzavrenem ramu, odkazy az po potvrzeni, nic se nenacita z internetu
const { ADRESA, spustServer, novaData, vychozi, ok, rovno, stranka, zalozka, hlavni } = require('./spolecne');
hlavni(async () => {
  console.log('Z7 ctecka zprav a odkazy');
  const d = vychozi();
  d.email = { zpravy: [{ uid: 5, mid: '<zkouska@example.com>', datum: new Date().toISOString(), od: 'Odesílatel <odesilatel@example.com>', predmet: 'Zpráva s odkazy', priloh: 0, stav: 'nova', zaznam: null }] };
  await spustServer(novaData('z7', d));
  const p = await stranka();
  const ven = [];      // pozadavky mimo aplikaci
  const okna = [];     // nove otevrena okna
  await p.context().route((u) => !u.href.startsWith(ADRESA), (r) => { ven.push(r.request().url()); r.fulfill({ status: 200, contentType: 'text/html', body: '<title>cizi</title>cizi stranka' }); });
  p.context().on('page', (n) => okna.push(n));
  const html = `<div style="height:20px">Dobrý den, <b>zkouška</b>.</div>
    <p><a id="web" href="https://www.example.com/cesta?x=1">odkaz na web</a> <a id="posta" href="mailto:nekdo@example.com">napište</a>
    <a id="js" href="javascript:parent.document.title='JS'">js</a> <a id="rel" href="/api/data">relativní</a> <a id="soubor" href="file:///C:/Windows/system32/calc.exe">soubor</a>
    <a id="kotva" href="#dole">dolů</a> <a id="img" href="https://tracker.example.net/klik"><img id="obr" src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7" width="30" height="30" alt="obrazek"></a>
    <a id="cil" href="https://example.org/novy" target="_blank">nové okno</a> <a id="top" href="https://example.org/top" target="_top">top</a></p>
    <form action="https://zly.example/sber" method="post"><input name="heslo" value="x"><button id="odeslat">Odeslat</button></form>
    <meta http-equiv="refresh" content="0;url=https://zly.example/presmerovani">
    <script>parent.document.title='SKRIPT'</script><img src="https://tracker.example.net/pixel.gif"><link rel="stylesheet" href="https://tracker.example.net/styl.css">
    <p id="dole" style="margin-top:900px">konec</p>`;
  await p.route('**/api/email/nahled', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ k: 'n', slozka: 'email-5', od: 'Odesílatel <odesilatel@example.com>', komu: 'urad@obec-ukazkova.example', kopie: '', datum: new Date().toISOString(), predmet: 'Zpráva s odkazy', html, text: 'text', prilohy: [] }) }));

  await zalozka(p, 'posta');
  await p.click('button[data-act=posta-pohled][data-p=zpravy]');
  await p.click('.zp[data-act=zprava-otevrit]');
  await p.waitForSelector('iframe.ct-ram');
  rovno(await p.getAttribute('iframe.ct-ram', 'sandbox'), 'allow-same-origin', 'ram ma sandbox bez skriptu, formularu a novych oken');
  const ram = p.frameLocator('iframe.ct-ram');
  await ram.locator('#web').waitFor();
  await p.waitForTimeout(1200);   // cas na pripadne presmerovani pres meta refresh
  const adresaRamu = () => p.evaluate(() => document.querySelector('iframe.ct-ram').contentWindow.location.href);
  rovno(await adresaRamu(), 'about:srcdoc', 'meta refresh ram nepresmeroval');
  ok(!/SKRIPT|JS/.test(await p.title()), 'skript ze zpravy se nespustil', await p.title());
  rovno(ven, [], 'pri zobrazeni zpravy neodesel zadny pozadavek mimo aplikaci (obrazky, styly)');
  ok((await p.innerText('.ctecka')).includes('Odkazy ze zprávy se otevírají v prohlížeči až po potvrzení adresy') && (await p.innerText('.ctecka')).includes('Obrázky načítané z internetu jsou z bezpečnostních důvodů vypnuté'), 'pod zpravou jsou vysvetlivky k odkazum a obrazkum');

  // po kliknuti se ceka na ocekavany pocet novych oken (nejdele 8 s), aby vysledek nezavisel na rychlosti pocitace
  const klik = async (id, moznosti, oken = 0) => {
    p.dialogy.length = 0; okna.length = 0; ven.length = 0;
    await ram.locator(id).click(moznosti);
    for (let i = 0; i < 80 && okna.length < oken; i++) await p.waitForTimeout(100);
    await p.waitForTimeout(400);
  };
  // odmitnuty odkaz
  p.prijmout = false;
  await klik('#web');
  ok(p.dialogy.length === 1 && p.dialogy[0].typ === 'confirm' && p.dialogy[0].text.includes('Server: www.example.com') && p.dialogy[0].text.includes('https://www.example.com/cesta?x=1'), 'odkaz na web: dotaz ukazuje server a celou adresu', p.dialogy);
  rovno([okna.length, ven.length, await adresaRamu()], [0, 0, 'about:srcdoc'], 'po odmitnuti se nic neotevre a ram zustava');
  // potvrzeny odkaz
  p.prijmout = true;
  await klik('#web', undefined, 1);
  rovno([okna.length, okna[0] && okna[0].url(), await adresaRamu()], [1, 'https://www.example.com/cesta?x=1', 'about:srcdoc'], 'po potvrzeni se odkaz otevre v novem okne (v aplikaci = vychozi prohlizec), ram zustava');
  rovno(await okna[0].evaluate(() => window.opener), null, 'nove okno nema pristup k oknu aplikace (noopener)');
  await okna[0].close();
  // odkaz s obrazkem, s cilem _blank a _top
  await klik('#obr', undefined, 1);
  ok(p.dialogy.length === 1 && p.dialogy[0].text.includes('Server: tracker.example.net'), 'klik na obrazek v odkazu: dotaz se serverem');
  for (const o of okna) await o.close();
  await klik('#cil', undefined, 1);
  rovno([p.dialogy.length, okna.length], [1, 1], 'odkaz s target=_blank: jeden dotaz, jedno okno');
  for (const o of okna) await o.close();
  await klik('#top', undefined, 1);
  rovno([p.dialogy.length, okna.length, p.url()], [1, 1, ADRESA + '/'], 'odkaz s target=_top: okno aplikace se nikam nepresmeruje');
  for (const o of okna) await o.close();
  // nebezpecne nebo vnitrni adresy: bez dotazu, bez otevreni
  for (const id of ['#js', '#rel', '#soubor']) {
    await klik(id);
    rovno([p.dialogy.length, okna.length, ven.length, await adresaRamu()], [0, 0, 0, 'about:srcdoc'], `odkaz ${id}: nic se neotevre`);
  }
  ok(!/JS/.test(await p.title()), 'javascript: odkaz se neprovedl');
  // stredni tlacitko a Ctrl+klik
  p.prijmout = false;
  await klik('#web', { button: 'middle' });
  rovno([p.dialogy.length, okna.length, ven.length], [1, 0, 0], 'prostredni tlacitko mysi: stejny dotaz, bez potvrzeni se nic neotevre');
  await klik('#web', { button: 'right' });
  rovno([p.dialogy.length, okna.length, ven.length], [0, 0, 0], 'prave tlacitko mysi: bez dotazu, nic se neotevre');
  await klik('#web', { modifiers: ['Control'] });
  rovno([p.dialogy.length, okna.length], [1, 0], 'Ctrl+klik: stejny dotaz, bez potvrzeni nic');
  p.prijmout = true;
  // formular ve zprave
  await klik('#odeslat');
  rovno([ven.length, okna.length, await adresaRamu()], [0, 0, 'about:srcdoc'], 'formular ve zprave se neodesle');
  // kotva uvnitr zpravy funguje
  await klik('#kotva');
  rovno([p.dialogy.length, okna.length, await adresaRamu()], [0, 0, 'about:srcdoc'], 'odkaz na misto uvnitr zpravy: bez dotazu, ram zustava na zprave');
  ok(await p.evaluate(() => document.querySelector('iframe.ct-ram').contentWindow.scrollY) > 300, 'odkaz na misto uvnitr zpravy zpravu posune');
  ok(await ram.locator('#posta').count() === 1, 'obsah zpravy je po skoku porad zobrazeny');
  // e-mailova adresa
  p.prijmout = false;
  await klik('#posta');
  ok(p.dialogy.length === 1 && /Napsat e-mail na adresu z této zprávy\?/.test(p.dialogy[0].text) && p.dialogy[0].text.includes('nekdo@example.com') && !p.dialogy[0].text.includes('mailto:'), 'e-mailova adresa: dotaz s adresou', p.dialogy);
  p.prijmout = true;

  // po prekresleni (jiny pohled a zpet) osetreni odkazu plati dal
  await p.click('button[data-act=zp-menu]'); await p.click('button[data-act=zp-menu]');
  await ram.locator('#web').waitFor();
  await p.waitForTimeout(200);
  p.prijmout = false;
  await klik('#web');
  rovno([p.dialogy.length, await adresaRamu()], [1, 'about:srcdoc'], 'po prekresleni stranky jsou odkazy osetrene znovu');
  // --- zprava jen s textem: adresy se zmeni na odkazy a otevrou se az po potvrzeni
  rovno(await p.evaluate(() => textSOdkazy('Viz https://www.example.com/a?b=1&c=2. Nebo (www.example.org/x) a <b> pište na urad@example.cz, díky.')),
    'Viz <a class="ct-odkaz" data-act="ct-odkaz" data-cil="https://www.example.com/a?b=1&amp;c=2">https://www.example.com/a?b=1&amp;c=2</a>. Nebo (<a class="ct-odkaz" data-act="ct-odkaz" data-cil="https://www.example.org/x">www.example.org/x</a>) a &lt;b&gt; pište na <a class="ct-odkaz" data-act="ct-odkaz" data-cil="mailto:urad@example.cz">urad@example.cz</a>, díky.',
    'text zpravy: webove a e-mailove adresy jsou odkazy, zbytek zustava textem');
  await p.evaluate(() => document.querySelector('.ctecka').insertAdjacentHTML('beforeend', `<pre class="ct-text" id="zk-text">${textSOdkazy('Formulář je na https://formulare.example.com/zadost a javascript:alert(1) nic.')}</pre>`));
  rovno(await p.$$eval('#zk-text a', (a) => a.map((x) => x.dataset.cil)), ['https://formulare.example.com/zadost'], 'jiny druh adresy nez web a e-mail se odkazem nestane');
  p.dialogy.length = 0; okna.length = 0; p.prijmout = false;
  await p.click('#zk-text a');
  await p.waitForTimeout(400);
  ok(p.dialogy.length === 1 && p.dialogy[0].text.includes('Server: formulare.example.com') && okna.length === 0, 'odkaz v textu: dotaz se serverem, bez potvrzeni se nic neotevre', p.dialogy);
  p.dialogy.length = 0; p.prijmout = true;
  await p.click('#zk-text a');
  for (let i = 0; i < 80 && okna.length < 1; i++) await p.waitForTimeout(100);
  rovno([okna.length, okna[0] && okna[0].url()], [1, 'https://formulare.example.com/zadost'], 'po potvrzeni se odkaz z textu otevre v novem okne');
  rovno(p.chyby.filter((c) => !/Content Security Policy|sandboxed|Blocked|Refused/i.test(c)), [], 'zadne neocekavane chyby v konzoli');
});
