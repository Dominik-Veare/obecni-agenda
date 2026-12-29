// po prenosu dat na jiny pocitac: pripojeni je nastavene, heslo chybi. Hlasky, cesta k zadani hesla, odpojeni.
const fs = require('fs');
const path = require('path');
const { spustServer, novaData, vychozi, data, ok, rovno, stranka, zalozka, ulozeno, hlavni, pozadavek } = require('./spolecne');
hlavni(async () => {
  console.log('Z4 chybejici hesla po prenosu dat');
  const d = vychozi();
  d.email = { zpravy: [{ uid: 5, mid: '<a@b>', datum: '2026-11-20T10:00:00.000Z', od: 'Úřad práce <up@example.cz>', predmet: 'Sdělení k žádosti', priloh: 0, stav: 'nova', zaznam: null }] };
  d.posta = { zkratka: '', zaznamy: [], kanaly: { email: true, email2: true, datovka: true } };
  const dir = novaData('z4', d, {
    'email.json': { nazev: 'Podatelna', host: 'imap.example.cz', port: 993, tls: true, user: 'urad@example.cz', slozka: 'INBOX', demo: false, smtpHost: 'smtp.example.cz', smtpPort: 465, odesilatel: '' },
    'datovka.json': { user: 'abc123', test: false, demo: false },
  });
  await spustServer(dir);
  const p = await stranka();

  // --- Prehled
  await p.waitForFunction(() => document.querySelector('#app').innerText.includes('chybí heslo'), null, { timeout: 5000 });
  const hori = await p.$$eval('.card ul.list li', (r) => r.map((x) => x.innerText.replace(/\s+/g, ' ').trim()).filter((t) => t.includes('heslo')));
  rovno(hori, ['E-mail Podatelna: v tomto počítači chybí heslo, zprávy nejde načíst zadat heslo', 'Datová schránka: v tomto počítači chybí heslo, zprávy nejde načíst zadat heslo'], 'Prehled: upozorneni na chybejici heslo e-mailu i datovky');
  await p.click('a[data-act=heslo-zadat][data-id=email]');
  ok((await p.textContent('#app')).includes('Připojení ke schránce úřadu'), 'odkaz z Prehledu vede na pripojeni e-mailu');
  ok((await p.innerText('.card p.hlaska')).includes('heslo ne: hesla se ukládají jen v počítači, kde byla zadána'), 've formulari e-mailu je vysvetleni, proc heslo chybi');
  rovno(await p.inputValue('#em-host'), 'imap.example.cz', 'server zustal predvyplneny');
  rovno(await p.inputValue('#em-heslo'), '', 'pole hesla je prazdne');

  // --- Zpravy
  await p.click('button[data-act=posta-pohled][data-p=zpravy]');
  const pruhy = await p.$$eval('p.hlaska.demo', (r) => r.map((x) => x.innerText.replace(/\s+/g, ' ').trim()));
  ok(pruhy.length === 2 && pruhy[0].startsWith('E-mail Podatelna: v tomto počítači chybí heslo.') && pruhy[1].startsWith('Datová schránka: v tomto počítači chybí heslo.'), 'Zpravy: dva pruhy o chybejicim heslu', pruhy);
  ok((await p.innerText('.zpravy')).includes('Sdělení k žádosti'), 'drive nactene zpravy jsou v prehledu dal videt');
  p.dialogy.length = 0;
  await p.click('button[data-act=zp-stahnout]');
  await p.waitForTimeout(150);
  rovno(p.dialogy.length, 1, 'Nacist zpravy: jedna hlaska');
  ok(/K načtení zpráv chybí v tomto počítači heslo \(E-mail Podatelna, Datová schránka\)/.test(p.dialogy[0].text) && /nepřenášejí zálohou/.test(p.dialogy[0].text), 'hlaska rika, ze chybi heslo a proc', p.dialogy[0].text);
  ok(!/Není zapnutý žádný připojený kanál/.test(p.dialogy[0].text), 'puvodni matouci hlaska se uz neukazuje');
  await p.click('button[data-act=zp-menu]');
  const menu = await p.$$eval('.menu button', (b) => b.map((x) => x.textContent.trim()));
  rovno(menu, ['Zadat heslo: Podatelna', 'Připojit druhý e-mail', 'Zadat heslo k datovce'], 'nabidka ozubeneho kola nabizi zadani hesla');
  await p.click('.menu button[data-k=datovka]');
  ok((await p.textContent('.card h2')).includes('Přihlášení k datové schránce'), 'otevrel se formular datovky');
  ok((await p.innerText('.card p.hlaska')).includes('heslo ne'), 've formulari datovky je vysvetleni');
  rovno(await p.inputValue('#ds-user'), 'abc123', 'jmeno k datovce zustalo predvyplnene');

  // --- zadani hesla k datovce (mimo Electron se drzi jen v pameti serveru)
  await p.fill('#ds-heslo', 'ZkusebniHeslo1');
  await p.click('button[data-act=ds-ulozit-nast]');
  await p.waitForFunction(() => document.querySelector('#app').innerText.includes('Přihlášení uloženo'), null, { timeout: 4000 });
  rovno((await p.$$eval('p.hlaska.demo', (r) => r.length)), 1, 'po zadani hesla k datovce zbyva jen pruh e-mailu');
  const nast = JSON.parse((await pozadavek('/api/datovka/nastaveni')).text);
  rovno([nast.user, nast.maHeslo, 'heslo' in nast], ['abc123', true, false], 'server: datovka ma heslo a heslo samo se do rozhrani nevraci');
  ok(!fs.readFileSync(path.join(dir, 'datovka.json'), 'utf8').includes('ZkusebniHeslo1'), 'heslo neni v souboru nastaveni');

  // --- odpojeni datovky
  await p.click('button[data-act=zp-menu]');
  rovno(await p.textContent('.menu button[data-k=datovka]'), 'Přihlášení datovky', 'nabidka: datovka je pripojena');
  await p.click('.menu button[data-k=datovka]');
  p.dialogy.length = 0;
  await p.click('button[data-act=ds-odpojit]');
  await p.waitForFunction(() => document.querySelector('#app').innerText.includes('Datová schránka je odpojená'), null, { timeout: 4000 });
  ok(/Odpojit datovou schránku\?/.test(p.dialogy[0].text) && /ze schránky se nic nemaže/.test(p.dialogy[0].text), 'odpojeni se pta a vysvetluje, co se stane');
  const po = JSON.parse((await pozadavek('/api/datovka/nastaveni')).text);
  rovno([po.user, po.maHeslo], ['', false], 'server: datovka je odpojena (bez jmena i hesla)');
  rovno(JSON.parse(fs.readFileSync(path.join(dir, 'datovka.json'), 'utf8')).user, '', 'v souboru nastaveni neni jmeno');

  // --- e-mail: ulozeni bez hesla rekne, ze heslo chybi; s heslem se pripoji
  await p.click('button[data-act=zp-menu]');
  await p.click('.menu button[data-k=email]');
  await p.click('button[data-act=em-ulozit-nast]');
  await p.waitForFunction(() => document.querySelector('#app').innerText.includes('Uloženo, ale chybí heslo'), null, { timeout: 4000 });
  ok(true, 'ulozeni bez hesla: „Uloženo, ale chybí heslo“');
  await p.fill('#em-heslo', 'ZkusebniHeslo2');
  await p.click('button[data-act=em-ulozit-nast]');
  await p.waitForFunction(() => document.querySelector('#app').innerText.includes('Připojení uloženo'), null, { timeout: 4000 });
  rovno(await p.$$eval('p.hlaska.demo', (r) => r.length), 0, 'po zadani hesla k e-mailu zadny pruh nezbyva');
  await zalozka(p, 'prehled');
  await p.waitForTimeout(200);
  ok(!(await p.innerText('#app')).includes('chybí heslo'), 'upozorneni z Prehledu zmizela');

  // --- kanal vypnuty / nic pripojeno
  await zalozka(p, 'posta');
  await p.click('button[data-act=posta-pohled][data-p=zpravy]');
  await p.click('button.kanal[data-k=email]');     // vypnout e-mail
  p.dialogy.length = 0;
  await p.click('button[data-act=zp-stahnout]');
  await p.waitForTimeout(150);
  ok(/Připojené kanály jsou vypnuté/.test(p.dialogy[0]?.text || ''), 'vypnuty kanal: hlaska o vypnutych kanalech', p.dialogy);
  await p.click('button.kanal[data-k=email]');     // zapnout zpet
  await p.click('button[data-act=zp-menu]');
  await p.click('.menu button[data-k=email]');
  await p.click('button[data-act=em-odpojit]');
  await p.waitForFunction(() => document.querySelector('#app').innerText.includes('Schránka je odpojená'), null, { timeout: 4000 });
  p.dialogy.length = 0;
  await p.click('button[data-act=zp-stahnout]');
  await p.waitForTimeout(150);
  ok(/Zatím není připojený e-mail ani datová schránka/.test(p.dialogy[0]?.text || ''), 'nic pripojeno: hlaska vede k pripojeni', p.dialogy);
  ok((await p.innerText('.zpravy')).includes('Sdělení k žádosti'), 'po odpojeni schranky nactene zpravy zustaly');
  await ulozeno(p).catch(() => {});
  rovno(p.chyby, [], 'zadne chyby v konzoli');
});
