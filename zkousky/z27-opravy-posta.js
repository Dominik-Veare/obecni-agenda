// opravy v poste, spisech a rozesilani: nazvy a znacky stazenych priloh, datum zpravy, sifrovani spojeni se schrankou,
// prijemci odmitnuti serverem, casovy limit datove schranky, rozepsana odpoved a pruvodce vypravenim, aktualnost dopisu
// v PDF, zkusebni rezim schranky, kos a faktury k uhrade, odkazy ve ctecce, spisovy plan, pozvanka zastupitelum a SMS.
// Odesila se jen na mistni napodobene servery (SMTP, IMAP, ISDS), ktere si zkouska sama spusti; ven nejde nic.
// Dopis v PDF se ve zkousce nevyrabi pres LibreOffice: pozadavek stranky na /api/dopis-pdf obslouzi zkouska sama.
const fs = require('fs');
const path = require('path');
const net = require('net');
const http = require('http');
const { REPO, PORT_CIZI, PORT_SMTP, ADRESA_CIZI, cekej, pozadavek, spustServer, novaData, vychozi, data, ok, rovno, vynechano, stranka, zalozka, ulozeno, vypln, hlavni, krokZasedani, bodZasedani } = require('./spolecne');

// Modul email.js se tu zkousi i primo: knihovnu imapflow mu nahradi napodobena schranka (jako v z8).
// Sluzba aplikace spustena nize bezi ve vlastnim procesu a ma knihovnu pravou.
let schranka = [];
const klienti = [];
class Napodobenina {
  constructor(cfg) { klienti.push(cfg); }
  on() {}
  async connect() {}
  async getMailboxLock() { return { release() {} }; }
  async logout() {}
  async search() { return schranka.map((m) => m.uid); }
  async* fetch(uids) { for (const m of schranka.filter((x) => uids.includes(x.uid))) yield m; }
  async fetchOne(uid) { return schranka.find((m) => String(m.uid) === String(uid)) || false; }
}
require.cache[require.resolve('imapflow', { paths: [REPO] })] = { id: 'imapflow', filename: 'imapflow', loaded: true, exports: { ImapFlow: Napodobenina } };
const email = require(path.join(REPO, 'email.js'));
const datovka = require(path.join(REPO, 'datovka.js'));

const PORT_IMAP = PORT_SMTP + 1;   // napodobena schranka pro cteni (bez sifrovani)
const b64 = (t) => Buffer.from(t).toString('base64');
const znacka = (cesta) => { try { return fs.readFileSync(`${cesta}:Zone.Identifier`, 'utf8'); } catch (e) { return null; } };
const cekejNa = async (podminka, ms = 10000) => { const konec = Date.now() + ms; while (Date.now() < konec) { if (await podminka()) return true; await cekej(40); } return false; };
const pad = (n) => String(n).padStart(2, '0');
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const posun = (n) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return iso(d); };
const cas = (n) => { const d = new Date(); d.setDate(d.getDate() + n); d.setHours(9, 30, 0, 0); return d.toISOString(); };
const rok = new Date().getFullYear();

hlavni(async () => {
  console.log('Z27 opravy: posta, datovka, spisy, vypraveni, pozvanky');

  // ================= moduly email.js a datovka.js primo =================
  const dirM = novaData('z27m');
  const bn = (n) => email.bezpecnyNazev(n, 'nahradni');
  rovno(['zprava.pdf. . ', 'Smlouva .', 'prace.docx...', '  mezery.txt  '].map(bn), ['zprava.pdf', 'Smlouva', 'prace.docx', 'mezery.txt'], 'nazev prilohy: tecky a mezery na konci se odriznou');
  rovno(['CON', 'nul.txt', 'COM1.pdf', 'LPT9.tar.gz', 'aux. ', 'Prn.TXT', 'console.txt', 'com10.txt', 'nula.txt', 'lpt.txt'].map(bn),
    ['_CON', '_nul.txt', '_COM1.pdf', '_LPT9.tar.gz', '_aux', '_Prn.TXT', 'console.txt', 'com10.txt', 'nula.txt', 'lpt.txt'], 'nazev prilohy: vyhrazena jmena Windows dostanou podtrzitko, podobna bezna jmena ne');
  const dlouhyNazev = bn(`${'a'.repeat(200)}.pdf`), bezPripony = bn(`${'b'.repeat(160)}.${'c'.repeat(30)}`);
  rovno([dlouhyNazev.length, dlouhyNazev.endsWith('.pdf'), /^a+\.pdf$/.test(dlouhyNazev), bezPripony.length, bn('kratky.pdf')], [150, true, true, 150, 'kratky.pdf'], 'dlouhy nazev prilohy se zkrati na 150 znaku a pripona zustane');
  rovno(['', '...', '. .', null, '???'].map(bn), ['nahradni', 'nahradni', 'nahradni', 'nahradni', '___'], 'nazev prilohy: prazdny dostane nahradni, zakazane znaky se nahradi');

  const s = new Date('2026-12-01T09:00:00Z'), min = 60000, den = 86400000;
  const posunuto = (ms) => new Date(s.getTime() + ms);
  const dz = (h) => email.datumZpravy(h, s);
  rovno([dz(undefined), dz('Tue, 99 Foo 2026 25:61:00 +0000'), dz(posunuto(5 * min)), dz(posunuto(11 * min)), dz(posunuto(400 * den)), dz(posunuto(-2 * den)), dz(posunuto(-8 * den)), dz(posunuto(-6 * den).toUTCString()), email.datumZpravy(posunuto(-30 * den), undefined)],
    [s, s, posunuto(5 * min), s, s, posunuto(-2 * den), s, posunuto(-6 * den), posunuto(-30 * den)].map((d) => d.toISOString()),
    'datum zpravy: chybejici, vadne, budouci nebo o vic nez tyden starsi datum z hlavicky nahradi cas doruceni na server');
  ok(Math.abs(new Date(email.datumZpravy(undefined, undefined)).getTime() - Date.now()) < 5000, 'datum zpravy: bez hlavicky i bez casu doruceni plati soucasny cas');

  const proba = path.join(dirM, 'proba.txt');
  fs.writeFileSync(proba, 'obsah');
  let umiZnacky = process.platform === 'win32';
  if (umiZnacky) { try { fs.writeFileSync(`${proba}:zkouska`, 'x'); } catch (e) { umiZnacky = false; } }
  if (umiZnacky) {
    email.oznacStazene(proba);
    rovno([znacka(proba), fs.readFileSync(proba, 'utf8')], ['[ZoneTransfer]\r\nZoneId=3\r\n', 'obsah'], 'oznacStazene da souboru znacku „z internetu“ a obsah nezmeni');
  } else vynechano('znacka souboru z internetu (Zone.Identifier): jen ve Windows na disku, ktery znacky umi');
  const sMarkou = (cesta) => /ZoneId=3/.test(znacka(cesta) || '');

  // zprava s obrazkem vlozenym do textu, s PDF ve stejne casti zpravy a s prilohami, jejichz nazvy delaji potize
  const cast = (typ, nazev, obsah, dalsi = []) => [`Content-Type: ${typ}; name="${nazev}"`, `Content-Disposition: ${dalsi.some((x) => /^inline/.test(x)) ? 'inline' : 'attachment'}; filename="${nazev}"`, ...dalsi.filter((x) => !/^inline/.test(x)), 'Content-Transfer-Encoding: base64', '', b64(obsah)];
  const zdroj = Buffer.from([
    'From: Odesilatel <od@example.com>', 'To: urad@example.cz', 'Subject: Prilohy', 'Message-ID: <p@x>', 'Date: Tue, 01 Dec 2026 10:00:00 +0100', 'MIME-Version: 1.0',
    'Content-Type: multipart/mixed; boundary="SM"', '',
    '--SM', 'Content-Type: multipart/related; boundary="SR"', '',
    '--SR', 'Content-Type: text/html; charset=utf-8', '', '<p>Text zpravy <img src="cid:obr1"></p>',
    '--SR', ...cast('image/png', 'logo.png', 'OBRAZEK-V-TEXTU', ['inline', 'Content-ID: <obr1>']),
    '--SR', ...cast('application/pdf', 'Smlouva.pdf', 'PDF-PRVNI', ['inline', 'Content-ID: <dok1>']),
    '--SR--',
    '--SM', ...cast('application/pdf', 'smlouva.PDF', 'PDF-DRUHE'),
    '--SM', ...cast('image/png', 'foto.png', 'FOTO', ['Content-ID: <foto1>']),
    '--SM', ...cast('text/plain', 'CON.txt', 'vyhrazene jmeno'),
    '--SM', ...cast('application/pdf', `${'d'.repeat(200)}.pdf`, 'dlouhy nazev'),
    '--SM', ...cast('application/octet-stream', 'zprava.docx. ', 'tecka na konci'),
    '--SM--', ''].join('\r\n'));
  const zp = (uid, hlavicka) => ({ uid, envelope: { messageId: `<d${uid}@x>`, date: hlavicka, from: [{ address: 'od@example.com' }], subject: `Datum ${uid}` }, internalDate: s, bodyStructure: {} });
  schranka = [zp(1, posunuto(2 * min)), zp(2, posunuto(400 * den)), zp(3, posunuto(-20 * den)),
    { uid: 21, envelope: { messageId: '<p@x>', date: s, from: [{ address: 'od@example.com' }], subject: 'Prilohy' }, internalDate: s, bodyStructure: {}, source: zdroj }];
  email.init(dirM);
  email.ulozNastaveni({ host: 'imap.example.cz', port: 143, tls: false, user: 'urad@example.cz', heslo: 'ZkusebniHeslo27' }, '');
  rovno((await email.stahnout(30, '')).slice(0, 3).map((m) => m.datum), [posunuto(2 * min), s, s].map((d) => d.toISOString()), 'nacteni schranky: budouci a o tydny starsi datum z hlavicky nahradi cas doruceni');
  const spojeniS = async (host, tls) => { email.ulozNastaveni({ host, port: tls ? 993 : 143, tls, user: 'urad@example.cz' }, ''); klienti.length = 0; await email.stahnout(1, ''); return [klienti[0].secure, klienti[0].doSTARTTLS === true]; };
  rovno([await spojeniS('imap.example.cz', false), await spojeniS('imap.example.cz', true), await spojeniS('LOCALHOST', false), await spojeniS('127.0.0.1', false), await spojeniS('127.0.0.2', false)],
    [[false, true], [true, false], [false, false], [false, false], [false, true]], 'schranka bez TLS: STARTTLS se vyzaduje u kazdeho serveru krome mistniho zkusebniho');

  const cache = path.join(dirM, 'nahledy', 'email-21');
  const nah = await email.nahled({ uid: 21, ucet: '', mid: '<p@x>' }, cache);
  const nazvy = nah.prilohy.map((x) => x.nazev);
  const obsah = (slozka, n) => { try { return fs.readFileSync(path.join(slozka, n), 'utf8'); } catch (e) { return null; } };
  ok(!nazvy.includes('logo.png') && nazvy.includes('foto.png'), 'nahled: obrazek vlozeny do textu se mezi prilohami neopakuje, jiny obrazek ano', nazvy);
  rovno([obsah(cache, 'Smlouva.pdf'), obsah(cache, 'smlouva (2).PDF')], ['PDF-PRVNI', 'PDF-DRUHE'], 'nahled: PDF ze stejne casti zpravy jako text je priloha; nazvy lisici se jen velikosti pismen se neprepisou');
  ok(nazvy.length === 6 && nazvy.includes('_CON.txt') && nazvy.includes('zprava.docx') && nazvy.some((n) => n.length === 150 && /^d+\.pdf$/.test(n)), 'nahled: vyhrazene jmeno, tecka na konci a dlouhy nazev prilohy', nazvy);
  const slozkaE = path.join(dirM, 'prilohy', 'dok1');
  const ulE = await email.ulozit(21, slozkaE, '', '<p@x>');
  rovno([ulE.soubory.slice(0, 2), ulE.soubory.filter((n) => /^smlouva/i.test(n)).length, fs.readdirSync(slozkaE).length], [['zprava.txt', 'zprava.eml'], 2, ulE.soubory.length], 'ulozeni do spisu: zadna priloha neprepise jinou', ulE.soubory);
  if (umiZnacky) {
    ok(nazvy.every((n) => sMarkou(path.join(cache, n))), 'prilohy v nahledu maji znacku souboru z internetu');
    rovno([sMarkou(path.join(slozkaE, 'zprava.eml')), sMarkou(path.join(slozkaE, 'Smlouva.pdf')), znacka(path.join(slozkaE, 'zprava.txt'))], [true, true, null], 'ulozeni do spisu: zprava.eml a prilohy maji znacku, text vytvoreny aplikaci ne');
  }

  // --- datova schranka proti napodobenemu ISDS
  const isds = { rezim: 'ok', pozadavky: [], spojeni: new Set() };
  const NS = 'xmlns:p="http://isds.czechpoint.cz/v20"';
  const stavOk = '<p:dmStatus><p:dmStatusCode>0000</p:dmStatusCode><p:dmStatusMessage>Provedeno</p:dmStatusMessage></p:dmStatus>';
  const dmSoubor = (popis, o) => `<p:dmFile dmMimeType="application/pdf" dmFileMetaType="enclosure" dmFileDescr="${popis}"><p:dmEncodedContent>${b64(o)}</p:dmEncodedContent></p:dmFile>`;
  const ODPOVEDI = {
    GetListOfReceivedMessages: `<p:GetListOfReceivedMessagesResponse ${NS}><p:dmRecords><p:dmRecord dmType="V"><p:dmOrdinal>1</p:dmOrdinal><p:dmID>123</p:dmID><p:dbIDSender>abc1234</p:dbIDSender><p:dmSender>Obec &#352;t&#283;chovice</p:dmSender>`
      + `<p:dmSenderAddress>Hlavn&#237; 1</p:dmSenderAddress><p:dmAnnotation>Vyj&#225;d&#345;en&#237; k &amp;#345;&#237;zen&#237; A&amp;B</p:dmAnnotation><p:dmSenderRefNumber>OU-5/2026</p:dmSenderRefNumber><p:dmDeliveryTime>2026-12-01T10:00:00.000+01:00</p:dmDeliveryTime></p:dmRecord></p:dmRecords>${stavOk}</p:GetListOfReceivedMessagesResponse>`,
    MessageDownload: `<p:MessageDownloadResponse ${NS}><p:dmReturnedMessage><p:dmDm><p:dmID>123</p:dmID><p:dbIDSender>abc1234</p:dbIDSender><p:dmSender>Obec &#352;t&#283;chovice</p:dmSender><p:dmAnnotation>Vyj&#225;d&#345;en&#237;</p:dmAnnotation><p:dmFiles>`
      + `${dmSoubor('Rozhodnut&#237;.pdf', 'PRVNI')}${dmSoubor('rozhodnut&#237;.PDF', 'DRUHE')}${dmSoubor('NUL.txt', 'vyhrazene')}${dmSoubor('P&amp;#345;&#237;loha.pdf. ', 'tecka')}</p:dmFiles></p:dmDm><p:dmDeliveryTime>2026-12-01T10:00:00.000+01:00</p:dmDeliveryTime></p:dmReturnedMessage>${stavOk}</p:MessageDownloadResponse>`,
    SignedMessageDownload: `<p:SignedMessageDownloadResponse ${NS}><p:dmSignature>${b64('ZFO-OBSAH')}</p:dmSignature>${stavOk}</p:SignedMessageDownloadResponse>`,
    CreateMessage: `<p:CreateMessageResponse ${NS}><p:dmID>777001</p:dmID>${stavOk}</p:CreateMessageResponse>`,
  };
  const obalka = (telo) => `<?xml version="1.0" encoding="utf-8"?><SOAP-ENV:Envelope xmlns:SOAP-ENV="http://schemas.xmlsoap.org/soap/envelope/"><SOAP-ENV:Body>${telo}</SOAP-ENV:Body></SOAP-ENV:Envelope>`;
  const isdsServer = http.createServer((req, res) => {
    const casti = [];
    req.on('data', (c) => casti.push(c));
    req.on('end', () => {
      const telo = Buffer.concat(casti).toString('utf8');
      const operace = (/<soap:Body><(\w+)/.exec(telo) || [])[1];
      isds.pozadavky.push({ url: req.url, operace, telo });
      if (isds.rezim === 'mlci') return;                                        // odpoved neprijde vubec
      res.writeHead(200, { 'Content-Type': 'text/xml; charset=utf-8' });
      if (isds.rezim === 'vazne') { res.write(obalka('').slice(0, 60)); return; }   // hlavicky a zacatek odpovedi, pak ticho
      res.end(obalka(ODPOVEDI[operace] || ''));
    });
  });
  isdsServer.on('connection', (x) => { isds.spojeni.add(x); x.on('close', () => isds.spojeni.delete(x)); });
  await new Promise((r) => isdsServer.listen(PORT_CIZI, '127.0.0.1', r));
  process.env.AGENDA_ISDS_ZAKLAD = ADRESA_CIZI;   // zdedi ho i sluzba aplikace spustena nize: ke skutecnemu ISDS se zkouska nedostane
  datovka.init(dirM);
  datovka.ulozNastaveni({ user: 'zkusebni', heslo: 'ZkusebniHeslo27' });
  const dz1 = (await datovka.stahnout(30))[0] || {};
  rovno([dz1.id, dz1.od, dz1.adresa, dz1.predmet, dz1.cj, isds.pozadavky[0].url], ['123', 'Obec Štěchovice', 'Hlavní 1', 'Vyjádření k &#345;ízení A&B', 'OU-5/2026', '/DS/dx'], 'datovka: ciselne zapsane znaky se prevedou na pismena, a to prave jednou');
  const cacheD = path.join(dirM, 'nahledy', 'datovka-123');
  const nahD = await datovka.nahled({ id: '123' }, cacheD);
  rovno([nahD.prilohy.map((x) => x.nazev).sort(), obsah(cacheD, 'Rozhodnutí.pdf'), obsah(cacheD, 'rozhodnutí (2).PDF'), nahD.obalka.od],
    [['Rozhodnutí.pdf', 'rozhodnutí (2).PDF', '_NUL.txt', 'P&#345;íloha.pdf'].sort(), 'PRVNI', 'DRUHE', 'Obec Štěchovice'], 'datovka, nahled: nazvy priloh jako u e-mailu (velikost pismen, vyhrazene jmeno, tecka na konci)');
  const slozkaD = path.join(dirM, 'prilohy', 'dok2');
  const ulD = await datovka.ulozit('123', slozkaD);
  rovno([ulD.soubory[0], ulD.soubory.length, ulD.soubory.filter((n) => /^rozhodnut/i.test(n)).length, ulD.soubory.includes('_NUL.txt'), fs.readdirSync(slozkaD).length, ulD.upozorneni], ['DZ_123.zfo', 5, 2, true, 5, ''], 'datovka, ulozeni do spisu: podepsana zprava a vsechny prilohy', ulD);
  if (umiZnacky) ok(nahD.prilohy.every((x) => sMarkou(path.join(cacheD, x.nazev))) && ulD.soubory.every((n) => sMarkou(path.join(slozkaD, n))), 'datovka: stazene soubory maji znacku souboru z internetu');
  const kOdeslani = { schranka: 'abc1234', predmet: 'Zkouška odeslání', kCj: 'OU-5/2026', naseCj: '1/2026-2', prilohy: [{ nazev: 'proba.txt', cesta: proba }] };
  isds.pozadavky.length = 0;
  rovno([await datovka.odeslat(kOdeslani), isds.pozadavky.map((x) => x.url + ' ' + x.operace), isds.pozadavky[0].telo.includes('<dbIDRecipient>abc1234</dbIDRecipient>') && isds.pozadavky[0].telo.includes(b64('obsah'))],
    [{ id: '777001' }, ['/DS/dz CreateMessage'], true], 'datovka: odeslani na napodobeny server vraci cislo zpravy');
  // server neodpovida: limit z AGENDA_ISDS_LIMIT
  process.env.AGENDA_ISDS_LIMIT = '500';
  isds.rezim = 'mlci';
  let od = Date.now();
  let chyba = await datovka.stahnout(30).then(() => null, (e) => e.message);
  ok(chyba === 'Systém datových schránek neodpověděl včas. Zkuste to za chvíli.' && Date.now() - od < 6000, 'datovka: kdyz server neodpovi v limitu, cteni skonci srozumitelnou chybou', [chyba, Date.now() - od]);
  isds.pozadavky.length = 0;
  od = Date.now();
  chyba = await datovka.odeslat(kOdeslani).then(() => null, (e) => e.message);
  ok(/^Systém datových schránek neodpověděl včas\. Není jisté, jestli zpráva odešla\. Než ji pošlete znovu, ověřte/.test(chyba || '') && /Odeslané zprávy/.test(chyba) && !/Zkuste to za chvíli/.test(chyba) && Date.now() - od < 6000,
    'datovka: vyprseni limitu pri odeslani upozorni, ze neni jiste, jestli zprava odesla', [chyba, Date.now() - od]);
  ok(isds.pozadavky.length === 1 && isds.pozadavky[0].operace === 'CreateMessage', 'datovka: pozadavek na odeslani pritom na server dosel jednou (aplikace ho sama neopakuje)', isds.pozadavky.map((x) => x.operace));
  isds.rezim = 'vazne';
  od = Date.now();
  chyba = await datovka.nahled({ id: '123' }, path.join(dirM, 'nahledy', 'datovka-x')).then(() => null, (e) => e.message);
  ok(chyba === 'Systém datových schránek neodpověděl včas. Zkuste to za chvíli.' && Date.now() - od < 6000, 'datovka: limit plati i pro odpoved, ktera se zastavi v pulce', [chyba, Date.now() - od]);
  // server neni dostupny
  for (const x of isds.spojeni) x.destroy();
  await new Promise((r) => isdsServer.close(r));
  delete process.env.AGENDA_ISDS_LIMIT;
  chyba = await datovka.stahnout(30).then(() => null, (e) => e.message);
  rovno(chyba, 'Se systémem datových schránek se nepodařilo spojit. Zkontrolujte připojení k internetu.', 'datovka: nedostupny server pri cteni: chyba spojeni bez varovani o odeslani');

  // ================= sluzba aplikace: napodobene servery prichozi a odchozi posty =================
  const odchozi = [];   // spojeni se serverem odchozi posty: { prikazy, data }; adresy se slovem „odmitnut“ server odmita
  const smtp = net.createServer((x) => {
    const z = { prikazy: [], data: '' }; odchozi.push(z);
    let vData = false, zbytek = '';
    x.write('220 napodobenina ESMTP\r\n');
    x.on('data', (c) => {
      zbytek += c.toString('utf8');
      for (;;) {
        if (vData) { const k = zbytek.indexOf('\r\n.\r\n'); if (k < 0) return; z.data = zbytek.slice(0, k); zbytek = zbytek.slice(k + 5); vData = false; x.write('250 OK\r\n'); continue; }
        const k = zbytek.indexOf('\r\n'); if (k < 0) return;
        const radek = zbytek.slice(0, k); zbytek = zbytek.slice(k + 2); z.prikazy.push(radek);
        const p = radek.toUpperCase();
        if (p.startsWith('EHLO')) x.write('250-napodobenina\r\n250 AUTH PLAIN\r\n');
        else if (p.startsWith('AUTH')) x.write('235 OK\r\n');
        else if (p.startsWith('RCPT TO') && /odmitnut/i.test(radek)) x.write('550 5.1.1 adresat neexistuje\r\n');
        else if (p === 'DATA') { vData = true; x.write('354 pokracujte\r\n'); }
        else if (p === 'QUIT') { x.write('221 nashle\r\n'); x.end(); }
        else x.write('250 OK\r\n');
      }
    });
    x.on('error', () => {});
  });
  await new Promise((r) => smtp.listen(PORT_SMTP, '127.0.0.1', r));
  const prijemci = (z) => z.prikazy.filter((x) => /^RCPT TO/i.test(x)).map((x) => x.match(/<(.*?)>/)[1]);
  // schranka pro cteni bez sifrovani: STARTTLS nenabizi a prihlaseni odmita. 127.0.0.1 je pro aplikaci mistni zkusebni
  // server, 127.0.0.2 uz cizi server, u ktereho sifrovani vyzaduje.
  const imapSpojeni = [];
  const imapObsluha = (x) => {
    const z = { adresa: x.localAddress, prikazy: [] }; imapSpojeni.push(z);
    let zbytek = '';
    x.write('* OK IMAP4rev1 napodobenina\r\n');
    x.on('data', (c) => {
      zbytek += c.toString('utf8');
      for (;;) {
        const k = zbytek.indexOf('\r\n'); if (k < 0) return;
        const radek = zbytek.slice(0, k); zbytek = zbytek.slice(k + 2); z.prikazy.push(radek);
        const [tag, prikaz = ''] = radek.split(' ');
        const p = prikaz.toUpperCase();
        if (p === 'CAPABILITY') x.write(`* CAPABILITY IMAP4rev1\r\n${tag} OK hotovo\r\n`);
        else if (p === 'LOGIN' || p === 'AUTHENTICATE') x.write(`${tag} NO [AUTHENTICATIONFAILED] prihlaseni odmitnuto\r\n`);
        else if (p === 'LOGOUT') { x.write(`* BYE nashle\r\n${tag} OK hotovo\r\n`); x.end(); }
        else x.write(`${tag} BAD neznamy prikaz\r\n`);
      }
    });
    x.on('error', () => {});
  };
  const imap = [net.createServer(imapObsluha), net.createServer(imapObsluha)];
  await new Promise((r) => imap[0].listen(PORT_IMAP, '127.0.0.1', r));
  await new Promise((r) => imap[1].listen(PORT_IMAP, '127.0.0.2', r));

  // --- zkusebni data
  const dok = (id, c, smer, pole = {}) => ({ id, c, smer, datum: posun(0), zpusob: '', kdo: '', cj: '', popis: '', soubory: [], ...pole });
  const spis = (id, poradi, pole, dokumenty) => ({ id, poradi, rok, smer: 'doruceny', datum: posun(-3), zpusob: 'pošta', odesilatel: '', cjOdesilatele: '', vec: `Spis ${poradi}`, vyrizuje: '', lhuta: '', zpusobVyrizeni: '', vyrizeno: '',
    adresat: '', spisZnak: '', skart: '', poznamka: '', protokol: [], ...pole, dokumenty });
  const obec = vychozi();
  const maily = { doubicek: 'starosta@example.cz', bulc: 'mistostarosta@example.cz', kamenova: 'odmitnuta@example.net' };
  for (const c of obec.zastupitele) if (maily[c.id]) c.email = maily[c.id];
  obec.posta = { zkratka: '', zaznamy: [
    // spis s vice ucastniky: stavebni urad (odesilatel spisu), soused a Lesy
    spis('s1', 1, { odesilatel: 'Stavební úřad Vzorkov', cjOdesilatele: 'SU/100/2026', vec: 'Stavba plotu', zpusob: 'datová schránka' }, [
      dok('s1d1', 1, 'prijaty', { kdo: 'Stavební úřad Vzorkov', cj: 'SU/100/2026', schranka: 'aaaaaa1', zpusob: 'datová schránka', popis: 'Výzva' }),
      dok('s1d2', 2, 'prijaty', { kdo: 'Jan Novák <novak@example.net>', zpusob: 'e-mail', popis: 'Námitka souseda' }),
      dok('s1d3', 3, 'prijaty', { kdo: 'Lesy s. p.', cj: 'LES-7/2026', schranka: 'bbbbbb2', zpusob: 'datová schránka', popis: 'Vyjádření' }),
      dok('s1d4', 4, 'prijaty', { kdo: 'Stavební úřad Vzorkov', cj: 'SU/222/2026', schranka: 'aaaaaa9', zpusob: 'datová schránka', popis: 'Doplnění' })]),
    spis('s2', 2, { odesilatel: 'Jan Novák <novak@example.net>', vec: 'Žádost o vyjádření', zpusob: 'e-mail' }, [
      dok('s2d1', 1, 'prijaty', { kdo: 'Jan Novák <novak@example.net>', zpusob: 'e-mail', popis: 'Žádost' }),
      dok('dopisA', 2, 'odeslany', { kdo: 'Jan Novák <novak@example.net>', zpusob: 'e-mail', popis: 'Vyjádření obce', text: 'Vážený pane Nováku,\n\nsdělujeme Vám, že obec nemá námitek.\n\nS pozdravem', soubory: ['Priloha A.txt'], podepisuje: 'bulc' })]),
    spis('s3', 3, { odesilatel: 'Krajský úřad', cjOdesilatele: 'KU-5/2026', vec: 'Dotaz kraje', zpusob: 'datová schránka' }, [
      dok('s3d1', 1, 'prijaty', { kdo: 'Krajský úřad', cj: 'KU-5/2026', schranka: 'abc1234', zpusob: 'datová schránka', popis: 'Dotaz' }),
      dok('dopisB', 2, 'odeslany', { kdo: 'Krajský úřad', zpusob: 'datová schránka', schranka: 'abc1234', popis: 'Odpověď kraji', text: 'Vážení,\n\nzasíláme požadované údaje.', soubory: ['Mapa.txt'], podepisuje: 'doubicek' })]),
    spis('s4', 4, { vec: 'Různá korespondence', smer: 'vlastni' }, [
      // dopis s PDF z drivejsi verze aplikace (bez dopisPdfV): otisk jen z textu, popisu, adresata, data a podpisu
      dok('stary', 1, 'odeslany', { kdo: 'Úřad práce', zpusob: 'pošta', popis: 'Starý dopis', text: 'Starý text', datum: posun(-90), podepisuje: 'doubicek', soubory: ['Dopis-stary.pdf'], dopisPdf: 'Dopis-stary.pdf', dopisPdfZ: `Starý text|Starý dopis|Úřad práce|${posun(-90)}|doubicek` }),
      dok('davny', 2, 'odeslany', { kdo: 'Úřad práce', zpusob: 'pošta', popis: 'Dávný dopis', text: 'Text', datum: posun(-91) }),
      dok('hotovy', 3, 'odeslany', { kdo: 'Úřad práce', zpusob: 'pošta', popis: 'Odeslaný dopis', text: 'Text', podepisuje: 'byvaly', vypraveno: { datum: posun(-1), zpusob: 'pošta', komu: 'Úřad práce', info: 'vypraveno ručně' }, podepsal: { id: 'byvaly', jmeno: 'Karel Bývalý', funkce: 'starosta' } }),
      dok('bezTextu', 4, 'odeslany', { kdo: 'Úřad práce', zpusob: 'pošta', popis: 'Jen příloha' }),
      dok('bezPopisu', 5, 'odeslany', { kdo: 'Úřad práce', zpusob: 'pošta', text: 'Text' })]),
    spis('sDemo', 5, { odesilatel: 'Ukázka <ukazka@example.net>', vec: 'Ukázkový spis', zpusob: 'e-mail', demo: true }, [
      dok('demoPrijaty', 1, 'prijaty', { kdo: 'Ukázka <ukazka@example.net>', zpusob: 'e-mail', popis: 'Ukázková zpráva', demo: true, kanal: 'email' }),
      dok('demoDopis', 2, 'odeslany', { kdo: 'Ukázka <ukazka@example.net>', zpusob: 'e-mail', popis: 'Ukázková odpověď', text: 'Ukázkový text.', demo: true })]),
  ] };
  const uhrada = (castka, vyreseno = '') => ({ castka, splatnost: '', vs: '', poznamka: '', vyreseno });
  obec.email = { zpravy: [
    { uid: 31, mid: '<n1@test>', datum: cas(-1), od: 'Jan Novák <novak@example.net>', predmet: 'Žádost o informace', priloh: 0, stav: 'nova' },
    { uid: 32, mid: '<n2@test>', datum: cas(-2), od: 'Petr Dvořák <dvorak@example.net>', predmet: 'Podnět k osvětlení', priloh: 0, stav: 'nova' },
    { uid: 35, mid: '<o1@test>', datum: cas(-3), od: 'Dodavatel <info@example.org>', predmet: 'Zpráva s vloženou přílohou', priloh: 0, stav: 'nova' },
    { uid: 36, mid: '<f1@test>', datum: cas(-4), od: 'Dodavatel s.r.o. <fakturace@example.org>', predmet: 'Faktura 118', priloh: 1, stav: 'nova', uhrada: uhrada('1.250,50') },
    { uid: 37, mid: '<k1@test>', datum: cas(-5), od: 'Energie a.s. <vyuctovani@example.org>', predmet: 'Faktura v koši', priloh: 1, stav: 'nova', kos: true, uhrada: uhrada('1 250,50') },
    { uid: 38, mid: '<k2@test>', datum: cas(-6), od: 'Reklama <reklama@example.org>', predmet: 'Nabídka', priloh: 0, stav: 'nova', kos: true },
    { uid: 39, mid: '<k3@test>', datum: cas(-7), od: 'Voda a.s. <voda@example.org>', predmet: 'Zaplacená faktura', priloh: 0, stav: 'nova', kos: true, uhrada: uhrada('300', posun(-1)) }] };
  obec.datovka = { zpravy: [{ id: '9001', datum: cas(-8), od: 'Finanční úřad', adresa: '', schranka: 'abc1234', predmet: 'Stará výzva', stav: 'nova', kos: true }] };
  obec.zasedani = [{ id: 'zas1', cislo: 5, datum: posun(10), cas: '18:00', misto: 'Obecní úřad', probehlo: false, zapisHotov: false, zverejneno: false, pritomni: [], omluveni: [],
    zapisovatel: '', overovatel1: '', overovatel2: '', hoste: '', konec: '', vyhotoveno: '', soubory: [],
    body: [{ id: 'b0', nazev: 'Zahájení', rozprava: '', usneseni: [] }, { id: 'b1', nazev: 'Rozpočet obce na příští rok', rozprava: '', usneseni: [] }, { id: 'b2', nazev: 'Různé', rozprava: '', usneseni: [] }] }];
  const dir = novaData('z27', obec, { 'prilohy/dopisA/Priloha A.txt': 'příloha A', 'prilohy/dopisB/Mapa.txt': 'mapa', 'prilohy/stary/Dopis-stary.pdf': '%PDF-1.4 stary dopis' });
  await spustServer(dir);
  const nastavEmail = (n = {}) => pozadavek('/api/email/nastaveni', { method: 'POST', body: { host: '127.0.0.1', port: PORT_IMAP, tls: false, kopieOdeslane: false, user: 'urad@example.cz', odesilatel: 'obec@example.cz', smtpHost: '127.0.0.1', smtpPort: PORT_SMTP, ...n } });

  // --- cizi server bez sifrovani: aplikace se neprihlasi a heslo neposle
  await nastavEmail({ host: '127.0.0.2', heslo: 'ZkusebniHeslo27' });
  let r = await pozadavek('/api/email/stahnout', { method: 'POST', body: { dni: 7 } });
  const cizi = imapSpojeni.filter((x) => x.adresa === '127.0.0.2');
  ok(r.stav === 502 && /nenabídl šifrované spojení, proto se aplikace nepřihlásila/.test(r.text), 'schranka bez sifrovani na cizim serveru: nacteni skonci hlaskou o chybejicim sifrovani', r);
  ok(cizi.length >= 1 && !cizi.some((x) => x.prikazy.some((l) => /LOGIN|AUTHENTICATE|ZkusebniHeslo27/i.test(l))), 'cizimu serveru bez sifrovani se jmeno ani heslo neposlalo', cizi);
  await nastavEmail();
  r = await pozadavek('/api/email/stahnout', { method: 'POST', body: { dni: 7 } });
  const mistni = imapSpojeni.filter((x) => x.adresa === '127.0.0.1');
  ok(r.stav === 502 && /Přihlášení se nezdařilo/.test(r.text) && mistni.some((x) => x.prikazy.some((l) => / LOGIN /i.test(l))), 'mistni zkusebni server je vyjimka: aplikace se bez sifrovani prihlasuje', [r, mistni]);

  // --- server odchozi posty cast prijemcu odmitne
  const odesli = (n) => pozadavek('/api/email/odeslat', { method: 'POST', body: { dok: 'dopisA', soubory: ['Priloha A.txt'], predmet: 'Zkouška', text: 'Text zprávy', odJmeno: 'Obec Ukázková', ...n } });
  r = await odesli({ komu: 'obcan@example.net, odmitnuty@example.net', kopie: 'kopie-odmitnuta@example.net' });
  let vys = r.stav === 200 ? JSON.parse(r.text) : {};
  rovno([r.stav, vys.odmitnuti, /^<.+@.+>$/.test(vys.id || ''), prijemci(odchozi[0] || { prikazy: [] }), (odchozi[0] || {}).data.includes(b64('příloha A'))],
    [200, ['odmitnuty@example.net', 'kopie-odmitnuta@example.net'], true, ['obcan@example.net', 'odmitnuty@example.net', 'kopie-odmitnuta@example.net'], true], 'odeslani: adresy odmitnute serverem jsou ve vysledku, ostatnim e-mail odesel', r.text);
  r = await odesli({ komu: 'obcan@example.net' });
  rovno([r.stav, Object.keys(r.stav === 200 ? JSON.parse(r.text) : {})], [200, ['id']], 'odeslani bez odmitnutych adres pole odmitnuti nevraci', r.text);
  odchozi.length = 0;
  r = await odesli({ komu: 'odmitnuty@example.net' });
  ok(r.stav === 502 && odchozi.length === 1 && !odchozi[0].data, 'odeslani: kdyz server odmitne vsechny prijemce, je to chyba a zprava neodejde', r);

  // ================= rozhrani =================
  // faze 1: e-mail i datovka ve zkusebnim rezimu
  await nastavEmail({ demo: true });
  await pozadavek('/api/datovka/nastaveni', { method: 'POST', body: { demo: true } });
  const p = await stranka();
  const pdf = [];   // dopisy v PDF vytvorene misto LibreOffice zkouskou: { dok, nazev, html }
  await p.route('**/api/dopis-pdf', async (x) => {
    const d = JSON.parse(x.request().postData());
    fs.mkdirSync(path.join(dir, 'prilohy', d.dok), { recursive: true });
    fs.writeFileSync(path.join(dir, 'prilohy', d.dok, d.nazev), `%PDF-1.4 zkusebni dopis ${pdf.length + 1}`);
    pdf.push(d);
    await x.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ nazev: d.nazev }) });
  });
  let ulozeni = 0;   // stazeni zpravy do spisu trva (schvalne) dele nez sekundu
  await p.route('**/api/email/ulozit', async (x) => { ulozeni += 1; await cekej(1200); await x.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ soubory: ['zprava.txt'], text: '' }) }); });
  const blok = `Dobrý den, pište na podatelna@example.cz (nebo info@example.org), web www.example.cz/kontakt.\n${'A'.repeat(100000)}@${'B'.repeat(100000)}\nS pozdravem jan.novak+urad@example.net.`;
  const CILE = ['mailto:podatelna@example.cz', 'mailto:info@example.org', 'https://www.example.cz/kontakt', 'mailto:jan.novak+urad@example.net'];
  await p.route('**/api/email/nahled', async (x) => {
    const d = JSON.parse(x.request().postData());
    await x.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ k: 'n', slozka: `email-${d.uid}`, od: 'Odesilatel <od@example.net>', komu: 'urad@example.cz', kopie: '', datum: cas(-1), predmet: 'Zpráva', html: '', text: d.uid === 35 ? blok : 'Text zprávy.', prilohy: [] }) });
  });
  const odeslano = [];   // pozadavky stranky na odeslani e-mailu a datove zpravy
  p.on('request', (q) => { const c = new URL(q.url()).pathname; if (/^\/api\/(email|datovka)\/odeslat$/.test(c)) odeslano.push(c); });
  const text = async (sel) => (await p.evaluate((x) => document.querySelector(x)?.innerText || '', sel)).replace(/[  ]/g, ' ');
  const otevriSpis = async (id) => { await p.evaluate((x) => { view = { tab: 'spisy', prok: spisPodleId(x).rok, zid: x }; render(); }, id); await p.waitForSelector('button[data-act=spis-odpovedet]'); };
  const spisDat = async (id) => (await data()).posta.zaznamy.find((z) => z.id === id);
  const dokDat = async (sid, did) => (await spisDat(sid)).dokumenty.find((d) => d.id === did);
  const dopisPripraven = () => p.waitForFunction(() => !vypPracuje && [...document.querySelectorAll('.vyprava .tag.ok')].some((t) => t.textContent === 'připraven'));
  const noveDopisy = async (kolik) => { const bylo = pdf.length; return async () => { const stalo = await cekejNa(() => pdf.length >= bylo + kolik, 8000); return stalo; }; };
  const pruvodce = () => p.evaluate(() => ['#vy-komu', '#vy-kopie', '#vy-predmet', '#vy-text'].map((x) => document.querySelector(x).value).concat([...document.querySelectorAll('.vy-pril')].map((x) => `${x.value}:${x.checked}`)));
  const ZKOUSKA = 'Schránka je ve zkušebním režimu, zpráva se ve skutečnosti neodeslala. Dokument proto zůstává nevypravený; zkušební režim vypnete v připojení schránky.';

  // --- prehled: napsane dopisy, ktere jeste neodesly
  await p.waitForSelector('#app .card');
  const naPrehledu = async () => (await p.$$eval('#app .list li a', (x) => x.map((e) => e.textContent))).filter((t) => t.startsWith('Odeslat dopis'));
  rovno(await naPrehledu(), [`Odeslat dopis č. j. 2/${rok}-2: Vyjádření obce`, `Odeslat dopis č. j. 3/${rok}-2: Odpověď kraji`, `Odeslat dopis č. j. 4/${rok}-1: Starý dopis`, `Odeslat dopis č. j. 4/${rok}-5: Různá korespondence`],
    'prehled pripomina nevypravene dopisy do 90 dni; starsi, vypravene, ukazkove a dokumenty bez dopisu ne');
  await p.click('#app .list li a:has-text("Starý dopis")');
  rovno(await p.evaluate(() => [view.tab, view.zid]), ['spisy', 's4'], 'polozka prehledu otevre spis s dopisem');

  // --- funkce spisu a vypraveni
  rovno(await p.evaluate(() => {
    const puvodni = db.zastupitele, v = [];
    db.zastupitele = [puvodni[1], puvodni[0], ...puvodni.slice(2)]; v.push(podepisujeDopis({}).id);                                               // mistostarosta pred starostou
    db.zastupitele = [{ id: 'm', jmeno: 'M', funkce: 'Místostarostka' }, { id: 's', jmeno: 'S', funkce: ' Starostka ' }]; v.push(podepisujeDopis({}).id);
    db.zastupitele = [{ id: 'c', jmeno: 'C', funkce: 'člen' }, { id: 'm', jmeno: 'M', funkce: 'místostarosta' }]; v.push(podepisujeDopis({}).id);    // bez starosty
    db.zastupitele = [{ id: 'x', jmeno: 'X' }, { id: 's', jmeno: 'S', funkce: 'starosta' }]; v.push(podepisujeDopis({}).id, podepisujici().map((c) => c.id).join()); // clen bez vyplnene funkce
    db.zastupitele = puvodni;
    const ulozeny = { id: 'byvaly', jmeno: 'Karel Bývalý', funkce: 'starosta' };
    v.push(podepisujeDopis({ vypraveno: { datum: '2026-01-05' }, podepsal: ulozeny, podepisuje: 'bulc' }).jmeno, podepisujeDopis({ podepsal: ulozeny, podepisuje: 'bulc' }).id, podepisujeDopis({ podepisuje: 'bulc' }).id);
    return v;
  }), ['doubicek', 's', 'm', 's', 's', 'Karel Bývalý', 'bulc', 'bulc'], 'dopis podepisuje starosta (mistostarosta jim neni); u vypraveneho dopisu plati ulozeny podpis');
  rovno(await p.evaluate(() => [kCj({ cjOdesilatele: 'A-1' }, { cj: '' }), kCj({ cjOdesilatele: 'A-1' }, { cj: '', jinyAdresat: true }), kCj({ cjOdesilatele: 'A-1' }, { cj: 'B-2', jinyAdresat: true }), kCj({}, {})]), ['A-1', '', 'B-2', ''],
    '„K c. j.“: vlastni udaj dokumentu, jinak cislo odesilatele spisu, to ale ne u odpovedi jinemu adresatovi');
  rovno(await p.evaluate(() => {
    const puvodni = db.posta.zaznamy;
    db.posta.zaznamy = [...puvodni, ...Array.from({ length: 205 }, (_, i) => ({ id: `stary${i}`, rok: 2019, poradi: i + 1, vec: `Starý spis ${i + 1}`, dokumenty: [] }))];
    const pocet = (h) => (h.match(/<option/g) || []).length;
    const bez = moznostiSpisu(''), se = moznostiSpisu('stary0'), sNovym = moznostiSpisu('s1');
    db.posta.zaznamy = puvodni;
    return [pocet(bez), bez.includes('value="stary0"'), pocet(se), /^<option value="stary0" selected>1\/2019 · Starý spis 1</.test(se), pocet(sNovym), /<option value="s1" selected>/.test(sNovym)];
  }), [200, false, 201, true, 200, true], 'nabidka spisu: 200 nejnovejsich a navic prave vybrany starsi spis');
  rovno(await p.evaluate(() => {
    const z = { id: 'zk', poradi: 9, rok: 2026, vyrizuje: '', cjOdesilatele: 'X-1', dokumenty: [] };
    const d = { id: 'zkd', c: 1, smer: 'odeslany', text: 'Text', popis: 'Věc', kdo: 'Adresát', datum: '2026-12-01', zpusob: 'pošta', podepisuje: 'doubicek', soubory: ['Dopis.pdf'], dopisPdf: 'Dopis.pdf', dopisPdfV: 2 };
    d.dopisPdfZ = otiskDopisu(z, d);
    const zmena = (zz, dd) => pdfAktualni({ ...z, ...zz }, { ...d, ...dd });
    const stary = { ...d, dopisPdfV: undefined, dopisPdfZ: 'Text|Věc|Adresát|2026-12-01|doubicek' };
    const v = [zmena({}, {}), zmena({ poradi: 10 }, {}), zmena({ rok: 2027 }, {}), zmena({}, { c: 2 }), zmena({}, { zpusob: 'osobně' }), zmena({ cjOdesilatele: 'X-2' }, {}), zmena({}, { cj: 'Y-1' }), zmena({ vyrizuje: 'Někdo' }, {}), zmena({}, { text: 'Jiný text' }), zmena({}, { soubory: [] }),
      pdfAktualni(z, stary), pdfAktualni({ ...z, poradi: 10 }, stary), pdfAktualni(z, { ...stary, text: 'Jiný text' })];
    const clen = db.zastupitele[0], jmeno = clen.jmeno, nazev = db.obec.nazev;
    clen.jmeno = 'Jiné Jméno'; v.push(zmena({}, {})); clen.jmeno = jmeno;
    db.obec.nazev = 'Jinde'; v.push(zmena({}, {})); db.obec.nazev = nazev;
    db.posta.zkratka = 'OÚ'; v.push(zmena({}, {})); db.posta.zkratka = '';
    return v;
  }), [true, false, false, false, false, false, false, false, false, false, true, true, false, false, false, false],
  'dopis v PDF je aktualni, jen dokud se nezmeni nic z toho, co je v nem napsano; PDF z drivejsi verze se posuzuje podle puvodniho otisku');
  rovno(await p.evaluate(() => ['601 111 222', '+420 601 111 222', '00420 601 111 222', '420601111222', '+1 (202) 555-0147', '60111122', '6011112223', '0601111222', '42060111122', '+42060111', '', 'abc601111222'].map(platnyTelefon)),
    [true, true, true, true, true, false, false, false, false, false, false, false], 'telefon: devet cislic nebo cislo s predvolbou; jine delky neplati');
  rovno(await p.evaluate(() => ['601 111 222', '+420 601 111 222', '00420 601 111 222', '420601111222', '0049 151 123 4567'].map(telefonMezinarodni)), ['+420601111222', '+420601111222', '+420601111222', '+420601111222', '+491511234567'], 'telefon v mezinarodnim tvaru');
  rovno(await p.evaluate(() => ['a'.repeat(160), 'a'.repeat(161), 'a'.repeat(306), 'a'.repeat(307), 'á'.repeat(70), 'á'.repeat(71), `${'a'.repeat(158)}[]`, `${'a'.repeat(156)}[]`, `${'a'.repeat(159)}\``, 'a\nb'].map((t) => { const d = delkaSms(t); return [d.n, d.prosty, d.zprav]; })),
    [[160, true, 1], [161, true, 2], [306, true, 2], [307, true, 3], [70, false, 1], [71, false, 2], [160, true, 2], [158, true, 1], [160, false, 3], [3, true, 1]], 'delka SMS: zakladni abeceda, diakritika, znaky za dve mista a zpetny apostrof');

  // odkazy v textu zpravy: dlouhy souvisly blok znaku se zavinacem nesmi ctecku zastavit (zkousi se na vlastni strance s limitem)
  const p2 = await stranka();
  const odkazy = await Promise.race([
    p2.evaluate((t) => { const zacatek = performance.now(); const h = textSOdkazy(t); return { ms: Math.round(performance.now() - zacatek), cile: [...h.matchAll(/data-cil="([^"]*)"/g)].map((m) => m[1]), znovu: textSOdkazy(t) === h }; }, blok),
    cekej(20000).then(() => null)]);
  ok(!!odkazy && odkazy.ms < 3000, 'ctecka: 200 kB souvisleho textu se zavinacem se zpracuje hned (driv na nem zamrzla)', odkazy ? `${odkazy.ms} ms` : 'nedobehlo do 20 s');
  rovno(odkazy && [odkazy.cile, odkazy.znovu], [CILE, true], 'ctecka: bezne webove a e-mailove adresy se dal meni na odkazy');
  if (odkazy) await p2.context().close();

  // --- pruvodce vypravenim: zmena zpusobu vytvori nepodepsany dopis znovu
  await otevriSpis('s2');
  let hotovo = await noveDopisy(1);
  await p.click('button[data-act=vyp-otevrit][data-d=dopisA]');
  ok(await hotovo(), 'otevreni pruvodce vytvori dopis v PDF');
  await dopisPripraven();
  rovno([pdf.length, pdf[0].nazev, pdf[0].html.includes('e-mail</i>')], [1, `Dopis-2-${rok}-2.pdf`, true], 'dopis v PDF nese cislo jednaci a zpusob odeslani');
  hotovo = await noveDopisy(1);
  await p.selectOption('.vyprava select[data-path$=".zpusob"]', 'pošta');
  ok(await hotovo() && pdf[pdf.length - 1].html.includes('pošta</i>') && !pdf[pdf.length - 1].html.includes('e-mail</i>'), 'zmena zpusobu vypraveni vytvori nepodepsany dopis znovu s novym zpusobem', pdf.length);
  await dopisPripraven();
  await ulozeno(p);
  ok((await dokDat('s2', 'dopisA')).dopisPdfZ.includes('|pošta|'), 'otisk dopisu obsahuje zpusob odeslani');
  hotovo = await noveDopisy(1);
  await p.selectOption('.vyprava select[data-path$=".zpusob"]', 'e-mail');
  ok(await hotovo(), 'navrat k e-mailu vytvori dopis znovu');
  await dopisPripraven();
  await p.waitForSelector('button[data-act=vyp-email]:not([disabled])');

  // --- rozepsany pruvodce prezije klik jinam i prekresleni na pozadi
  await p.fill('#vy-komu', 'novak@example.net, druhy@example.net');
  await p.fill('#vy-kopie', 'kopie@example.net');
  await p.fill('#vy-predmet', 'Upravený předmět');
  await p.fill('#vy-text', 'Upravený průvodní text.');
  await p.uncheck('.vy-pril[value="Priloha A.txt"]');
  const ROZEPSANO = ['novak@example.net, druhy@example.net', 'kopie@example.net', 'Upravený předmět', 'Upravený průvodní text.', 'Priloha A.txt:false'];
  await p.click('[data-act=dok-upravit][data-d=s2d1]');
  await p.waitForSelector('.dok.otevreny input[data-path$=".kdo"]');
  rovno(await pruvodce(), ROZEPSANO, 'rozepsany pruvodce vypravenim (adresy, predmet, text, vyber priloh) prezije klik na jine tlacitko');
  await p.evaluate(() => render());
  rovno(await pruvodce(), ROZEPSANO, 'rozepsany pruvodce prezije i prekresleni na pozadi');
  await p.click('[data-act=dok-upravit][data-d=s2d1]');

  // --- zkusebni rezim schranky: skutecny dokument se za vypraveny neoznaci
  p.dialogy.length = 0;
  await p.click('button[data-act=vyp-email]');
  await p.waitForFunction(() => !vypPracuje && /zkušebním režimu/.test(document.querySelector('.vyprava .hlaska')?.textContent || ''));
  await ulozeno(p);
  rovno([await text('.vyprava .hlaska'), (await dokDat('s2', 'dopisA')).vypraveno, odeslano, await pruvodce()], [ZKOUSKA, undefined, ['/api/email/odeslat'], ROZEPSANO], 'e-mail ve zkusebnim rezimu: skutecny dopis zustane nevypraveny, hlaska rekne proc a rozepsane udaje zustanou');
  ok(p.dialogy.length === 1 && p.dialogy[0].text.startsWith('Odeslat e-mail na adresu novak@example.net, druhy@example.net (kopie: kopie@example.net) ze schránky obec@example.cz?') && p.dialogy[0].text.includes(`Přílohy: Dopis-2-${rok}-2.pdf\n`), 'dotaz pred odeslanim e-mailu jmenuje adresy a jen vybrane prilohy', p.dialogy);
  await otevriSpis('sDemo');
  hotovo = await noveDopisy(1);
  await p.click('button[data-act=vyp-otevrit][data-d=demoDopis]');
  await hotovo();
  await dopisPripraven();
  await p.waitForSelector('button[data-act=vyp-email]:not([disabled])');
  await p.click('button[data-act=vyp-email]');
  await p.waitForFunction(() => /zkušební režim, ve skutečnosti neodesláno/.test(document.querySelector('.vyprava')?.textContent || ''));
  await ulozeno(p);
  ok(!!(await dokDat('sDemo', 'demoDopis')).vypraveno, 'ukazkovy dokument se ve zkusebnim rezimu dal oznaci jako vypraveny (zkusebne)');

  // --- datova schranka: ID schranky, dotaz se soubory, zkusebni rezim
  await otevriSpis('s3');
  hotovo = await noveDopisy(1);
  await p.click('button[data-act=vyp-otevrit][data-d=dopisB]');
  await hotovo();
  await dopisPripraven();
  await p.waitForSelector('button[data-act=vyp-datovka]:not([disabled])');
  rovno([await p.inputValue('#vy-schranka'), await p.inputValue('#vy-kcj')], ['abc1234', 'KU-5/2026'], 'datovka: ID schranky z dokumentu a „K c. j.“ odesilatele spisu');
  await p.fill('#vy-predmet', 'Upravená věc');
  odeslano.length = 0; p.dialogy.length = 0;
  const spatna = [];
  for (const id of ['abc12', 'abc12-4']) {
    await p.fill('#vy-schranka', id);
    await p.click('button[data-act=vyp-datovka]');
    spatna.push([await text('.vyprava .hlaska'), await p.inputValue('#vy-schranka'), await p.inputValue('#vy-predmet')]);
  }
  rovno([spatna, p.dialogy.length, odeslano.length], [[['ID datové schránky adresáta má mít 7 znaků.', 'abc12', 'Upravená věc'], ['ID datové schránky adresáta má mít 7 znaků.', 'abc12-4', 'Upravená věc']], 0, 0],
    'datovka: kratke ID i ID s nepovolenym znakem se odmitne hned, bez dotazu a bez odeslani; rozepsana pole zustanou');
  await p.fill('#vy-schranka', 'abc1234');
  p.prijmout = false;
  await p.click('button[data-act=vyp-datovka]');
  rovno([p.dialogy.map((d) => d.text), odeslano.length], [[`Odeslat datovou zprávu do schránky abc1234 (Krajský úřad) s 2 dokumenty?\n\nDopis-3-${rok}-2.pdf, Mapa.txt\n\nZkontrolujte ID schránky: odeslání nejde vzít zpět.`], 0],
    'datovka: dotaz pred odeslanim vyjmenuje soubory a pripomene kontrolu ID; bez souhlasu se nic neodesle');
  p.prijmout = true;
  await p.click('button[data-act=vyp-datovka]');
  await p.waitForFunction(() => !vypPracuje && /zkušebním režimu/.test(document.querySelector('.vyprava .hlaska')?.textContent || ''));
  await ulozeno(p);
  rovno([await text('.vyprava .hlaska'), (await dokDat('s3', 'dopisB')).vypraveno, odeslano], [ZKOUSKA, undefined, ['/api/datovka/odeslat']], 'datovka ve zkusebnim rezimu: skutecny dokument zustane nevypraveny');

  // faze 2: zkusebni rezim vypnuty, odchozi posta jde na napodobeny server
  await nastavEmail();
  await pozadavek('/api/datovka/nastaveni', { method: 'POST', body: { demo: false } });
  await p.reload();
  await p.waitForSelector('nav button');
  const napodobOkno = () => p.evaluate(() => {
    window.otevrene = []; window.open = (u) => { window.otevrene.push(u); return null; };
    window.schranka = null; window.schrankaSelze = false;
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: (t) => (window.schrankaSelze ? Promise.reject(new Error('zakazano')) : ((window.schranka = t), Promise.resolve())) } });
  });
  const otevrene = () => p.evaluate(() => window.otevrene);
  const enc = encodeURIComponent;
  const DLOUHY = 'Dlouhý text, který se do adresy pro poštovní program nevejde. '.repeat(60);

  // --- odpoved ve spisu: rozepsany formular a udaje adresata
  await otevriSpis('s1');
  await p.click('button[data-act=spis-odpovedet]');
  rovno([await p.inputValue('#op-komu'), await p.inputValue('#op-zpusob')], ['Stavební úřad Vzorkov', 'datová schránka'], 'odpoved: adresat a zpusob podle prvniho dokumentu spisu');
  await p.fill('#op-vec', 'Vyjádření ke stavbě');
  await p.selectOption('#op-podepisuje', 'bulc');
  await p.uncheck('#op-vyrizeno');
  await p.fill('#op-text', 'Rozepsaná odpověď stavebnímu úřadu.');
  const odpoved = () => p.evaluate(() => ['#op-komu', '#op-zpusob', '#op-vec', '#op-podepisuje', '#op-text'].map((x) => document.querySelector(x).value).concat(document.querySelector('#op-vyrizeno').checked));
  const ODPOVED = ['Stavební úřad Vzorkov', 'datová schránka', 'Vyjádření ke stavbě', 'bulc', 'Rozepsaná odpověď stavebnímu úřadu.', false];
  await p.click('[data-act=dok-upravit][data-d=s1d2]');
  await p.waitForSelector('.dok.otevreny input[data-path$=".kdo"]');
  rovno(await odpoved(), ODPOVED, 'rozepsana odpoved prezije klik na jiny dokument spisu');
  await p.evaluate(() => render());
  rovno(await odpoved(), ODPOVED, 'rozepsana odpoved prezije i prekresleni na pozadi');
  hotovo = await noveDopisy(1);
  await p.click('button[data-act=spis-odpoved-ulozit]');
  await hotovo();
  await dopisPripraven();
  await ulozeno(p);
  let z = await spisDat('s1'), d = z.dokumenty[z.dokumenty.length - 1];
  rovno([d.c, d.kdo, d.cj, d.schranka, !!d.jinyAdresat, d.podepisuje, d.popis, z.vyrizeno], [5, 'Stavební úřad Vzorkov', 'SU/222/2026', 'aaaaaa9', false, 'bulc', 'Vyjádření ke stavbě', ''],
    'odpoved odesilateli spisu: schranka a cislo jednaci z jeho posledniho dokumentu, ne z prvniho dokumentu spisu');
  let html = pdf[pdf.length - 1].html;
  ok(html.includes('K č. j.') && html.includes('SU/222/2026') && !html.includes('SU/100/2026') && html.includes('Mgr. Filip Bulč<br>místostarosta obce Ukázková'), 'dopis uvadi „K c. j.“ adresata a zvoleneho podepisujiciho', html.slice(0, 600));
  rovno([await p.inputValue('#vy-schranka'), await p.inputValue('#vy-kcj')], ['aaaaaa9', 'SU/222/2026'], 'pruvodce nabizi schranku a cislo jednaci tehoz adresata');
  const odpovez = async (komu, zpusob, txt) => {
    const dalsi = await noveDopisy(1);
    await p.click('button[data-act=spis-odpovedet]');
    await p.waitForSelector('#op-text');
    const cisty = [await p.inputValue('#op-text'), await p.inputValue('#op-vec')];
    await p.fill('#op-komu', komu); await p.selectOption('#op-zpusob', zpusob); await p.uncheck('#op-vyrizeno'); await p.fill('#op-text', txt);
    await p.click('button[data-act=spis-odpoved-ulozit]');
    await dalsi();
    await dopisPripraven();
    await ulozeno(p);
    const sp = await spisDat('s1');
    return { cisty, d: sp.dokumenty[sp.dokumenty.length - 1] };
  };
  let o = await odpovez('lesy s. p.', 'datová schránka', 'Odpověď Lesům.');
  rovno(o.cisty, ['', 'Stavba plotu'], 'po ulozeni odpovedi se dalsi odpoved otevre cista');
  rovno([o.d.c, o.d.cj, o.d.schranka, !!o.d.jinyAdresat, await p.inputValue('#vy-schranka'), await p.inputValue('#vy-kcj')], [6, 'LES-7/2026', 'bbbbbb2', true, 'bbbbbb2', 'LES-7/2026'],
    'odpoved jinemu ucastnikovi: jeho datova schranka a jeho cislo jednaci, oznaceni jineho adresata');
  o = await odpovez('novak@example.net', 'e-mail', 'Odpověď sousedovi.');
  html = pdf[pdf.length - 1].html;
  rovno([o.d.c, o.d.cj, o.d.schranka, !!o.d.jinyAdresat, html.includes('K č. j.'), html.includes('SU/'), await p.inputValue('#vy-komu')], [7, '', '', true, false, false, 'novak@example.net'],
    'odpoved ucastnikovi bez vlastniho cisla jednaciho a schranky: zadne udaje odesilatele spisu se mu nepripisou');

  // --- cislo smazaneho dopisu se znovu neprideli
  await p.click(`[data-act=dok-upravit][data-d="${o.d.id}"]`);
  await p.click(`[data-act=dok-smazat][data-d="${o.d.id}"]`);
  await ulozeno(p);
  await p.click('button[data-act=dok-novy][data-smer=prijaty]');
  await ulozeno(p);
  z = await spisDat('s1'); d = z.dokumenty[z.dokumenty.length - 1];
  rovno([z.posledniC, d.c, await p.evaluate(() => !!document.querySelector('.vyprava'))], [7, 8, false], 'po smazani dokumentu s dopisem dostane dalsi dokument nove cislo a pruvodce smazaneho dokumentu se zavre');
  await p.click(`[data-act=dok-smazat][data-d="${d.id}"]`);
  await ulozeno(p);
  await p.click('button[data-act=dok-novy][data-smer=prijaty]');
  await ulozeno(p);
  z = await spisDat('s1');
  rovno([z.posledniC, z.dokumenty[z.dokumenty.length - 1].c], [7, 8], 'cislo smazaneho dokumentu bez dopisu se prideli znovu');

  // --- pruvodce vypravenim e-mailem: postovni program
  await otevriSpis('s2');
  let n = pdf.length;
  await p.click('button[data-act=vyp-otevrit][data-d=dopisA]');
  await dopisPripraven();
  await p.waitForSelector('button[data-act=vyp-email]:not([disabled])');
  rovno(pdf.length, n, 'aktualni dopis se pri otevreni pruvodce nevytvari znovu');
  await napodobOkno();
  await p.fill('#vy-komu', 'a@example.net; b@example.net');
  await p.fill('#vy-kopie', 'c@example.net');
  await p.fill('#vy-predmet', 'Věc č. 1 & spol');
  await p.fill('#vy-text', 'Krátký text\ns diakritikou: žluťoučký kůň');
  await p.click('button[data-act=vyp-program]');
  rovno([await otevrene(), (await text('.vyprava .hlaska')).startsWith('E-mail je připravený v poštovním programu.'), await p.inputValue('#vy-komu')],
    [[`mailto:a@example.net,b@example.net?subject=${enc('Věc č. 1 & spol')}&cc=${enc('c@example.net')}&body=${enc('Krátký text\ns diakritikou: žluťoučký kůň')}`], true, 'a@example.net; b@example.net'],
    'postovni program dostane adresy, kopii, predmet a text tak, jak jsou prave v pruvodci');
  await p.fill('#vy-text', DLOUHY);
  await p.click('button[data-act=vyp-program]');
  await p.waitForFunction(() => window.otevrene.length === 2);
  rovno([(await otevrene())[1], await p.evaluate(() => window.schranka), /Je zkopírovaný ve schránce/.test(await text('.vyprava .hlaska'))], [`mailto:a@example.net,b@example.net?subject=${enc('Věc č. 1 & spol')}&cc=${enc('c@example.net')}`, DLOUHY, true],
    'dlouhy text se postovnimu programu nepredava v adrese, ale pres schranku');
  await p.evaluate(() => { window.schrankaSelze = true; });
  await p.click('button[data-act=vyp-program]');
  await p.waitForFunction(() => window.otevrene.length === 3);
  ok(/zkopírovat se ho nepodařilo/.test(await text('.vyprava .hlaska')) && !(await otevrene())[2].includes('body='), 'kdyz kopirovani do schranky selze, hlaska to rekne');
  await p.fill('#vy-komu', ' ');
  p.dialogy.length = 0;
  await p.click('button[data-act=vyp-program]');
  rovno([p.dialogy.map((x) => x.text), (await otevrene()).length], [['Vyplňte adresu příjemce.'], 3], 'bez adresy se postovni program neotevre');

  // --- zmena cisla jednaciho: dopis neni aktualni, puvodni PDF se uz samo neodesila
  n = pdf.length; p.dialogy.length = 0;
  await p.fill('#spis-poradi', '7');
  await p.dispatchEvent('#spis-poradi', 'change');
  await p.waitForFunction(() => /není aktuální/.test(document.querySelector('.vyprava')?.textContent || ''));
  await cekej(300);
  rovno([p.dialogy.length, pdf.length - n, await p.evaluate(() => document.querySelector('button[data-act=vyp-email]').disabled)], [1, 0, true], 'po zmene cisla jednaciho neni dopis aktualni a nejde odeslat');
  hotovo = await noveDopisy(1);
  await p.click('button[data-act=vyp-pdf]');
  await hotovo();
  await dopisPripraven();
  await ulozeno(p);
  let da = await dokDat('s2', 'dopisA');
  rovno([da.dopisPdf, da.stareDopisy, da.soubory.length, await p.$$eval('.vy-pril', (x) => x.map((e) => [e.value, e.checked, /dřívější znění dopisu/.test(e.parentElement.textContent)]))],
    [`Dopis-7-${rok}-2.pdf`, [`Dopis-2-${rok}-2.pdf`], 3, [[`Dopis-2-${rok}-2.pdf`, false, true], ['Priloha A.txt', true, false]]], 'dopis pod puvodnim cislem ve spisu zustava, mezi prilohami je ale oznaceny a nezaskrtnuty');

  // --- podepsany dopis se sam znovu nevytvari
  await p.setInputFiles('.pod-soubor', { name: 'podepsano.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n1 0 obj << /Type /Sig /SubFilter /adbe.pkcs7.detached /ByteRange [0 10 20 30] >> endobj\n') });
  await p.waitForFunction(() => !vypPracuje && [...document.querySelectorAll('.vyp-podpis .tag.ok')].some((t) => t.textContent === 'podepsáno'));
  await ulozeno(p);
  da = await dokDat('s2', 'dopisA');
  const podepsany = `Dopis-7-${rok}-2-podepsany.pdf`;
  rovno([da.podpis && da.podpis.soubor, da.soubory.includes(podepsany)], [podepsany, true], 'prevzeti podepsaneho souboru');
  n = pdf.length;
  await p.selectOption('.vyprava select[data-path$=".zpusob"]', 'pošta');
  await p.waitForFunction(() => /není aktuální/.test(document.querySelector('.vyprava')?.textContent || ''));
  await cekej(500);
  await p.click('.dok-akce button[data-act=vyp-otevrit][data-d=dopisA]');
  await p.click('.dok-akce button[data-act=vyp-otevrit][data-d=dopisA]');
  await p.waitForSelector('.vyprava');
  await cekej(500);
  await ulozeno(p);
  da = await dokDat('s2', 'dopisA');
  rovno([pdf.length - n, !!da.podpis, da.zpusob, /není aktuální/.test(await text('.vyprava'))], [0, true, 'pošta', true], 'podepsany dopis se po zmene zpusobu ani po novem otevreni pruvodce sam nevytvori znovu (podpis by zanikl)');
  p.prijmout = false; p.dialogy.length = 0;
  await p.click('button[data-act=vyp-pdf]');
  await cekej(300);
  rovno([p.dialogy.length, pdf.length - n], [1, 0], 'pred novym vytvorenim podepsaneho dopisu se aplikace zepta; bez souhlasu se nic nestane');
  p.prijmout = true;
  hotovo = await noveDopisy(1);
  await p.click('button[data-act=vyp-pdf]');
  await hotovo();
  await dopisPripraven();
  await ulozeno(p);
  da = await dokDat('s2', 'dopisA');
  rovno([da.podpis, [...(da.stareDopisy || [])].sort(), (await spisDat('s2')).protokol.some((x) => /dřívější elektronický podpis už neplatí/.test(x.text))], [undefined, [`Dopis-2-${rok}-2.pdf`, podepsany].sort(), true], 'po souhlasu se dopis vytvori znovu, podpis zanikne a podepsany soubor se uz sam neodesila');
  hotovo = await noveDopisy(1);
  await p.selectOption('.vyprava select[data-path$=".zpusob"]', 'e-mail');
  await hotovo();
  await dopisPripraven();
  await p.waitForSelector('button[data-act=vyp-email]:not([disabled])');

  // --- odeslani e-mailu: server jednu adresu odmitne
  await p.fill('#vy-komu', 'novak@example.net, odmitnuty@example.net');
  await p.fill('#vy-kopie', 'kopie@example.net');
  odchozi.length = 0; p.dialogy.length = 0;
  await p.click('button[data-act=vyp-email]');
  await p.waitForFunction(() => !vypPracuje && !!spisPodleId('s2').dokumenty.find((x) => x.id === 'dopisA').vypraveno, null, { timeout: 20000 });
  await ulozeno(p);
  da = await dokDat('s2', 'dopisA');
  rovno(p.dialogy.map((x) => x.text), [`Odeslat e-mail na adresu novak@example.net, odmitnuty@example.net (kopie: kopie@example.net) ze schránky obec@example.cz?\n\nPřílohy: Dopis-7-${rok}-2.pdf, Priloha A.txt\n\nOdeslání nejde vzít zpět.`], 'dotaz pred odeslanim: drivejsi zneni dopisu mezi prilohami neni');
  rovno([da.vypraveno.komu, prijemci(odchozi[0] || { prikazy: [] }), ((odchozi[0] || {}).data.match(/Content-Disposition: attachment/g) || []).length], ['novak@example.net; kopie: kopie@example.net', ['novak@example.net', 'odmitnuty@example.net', 'kopie@example.net'], 2],
    'do zaznamu o vypraveni jdou jen adresy, ktere server prijal');
  ok(new RegExp(`^ze schránky obec@example\\.cz; přílohy: Dopis-7-${rok}-2\\.pdf, Priloha A\\.txt; ID zprávy <.+>; server odmítl: odmitnuty@example\\.net$`).test(da.vypraveno.info) && (await text('.vyprava')).includes('server odmítl: odmitnuty@example.net'), 'zaznam o vypraveni jmenuje odmitnutou adresu a je videt v pruvodci', da.vypraveno.info);
  rovno(da.podepsal, { id: 'bulc', jmeno: 'Mgr. Filip Bulč', funkce: 'místostarosta' }, 'k vypravenemu dopisu se ulozi, kdo ho podepsal');
  ok((await text('#app')).includes('e-mail neodešel; ostatním příjemcům ano'), 'po odeslani je na strance videt upozorneni, ze na odmitnutou adresu e-mail neodesel', await text('.vyprava'));
  rovno(await p.evaluate(() => {
    const sp = spisPodleId('s2'), dk = sp.dokumenty.find((x) => x.id === 'dopisA'), c = db.zastupitele.find((x) => x.id === 'bulc'), puvodni = { ...c };
    c.jmeno = 'Nový Místostarosta'; c.funkce = 'člen zastupitelstva';
    const h = dokumentDopis(sp, dk), s4 = spisPodleId('s4'), h2 = dokumentDopis(s4, s4.dokumenty.find((x) => x.id === 'hotovy'));
    Object.assign(c, puvodni);
    return [h.includes('Mgr. Filip Bulč<br>místostarosta obce Ukázková'), h.includes('Nový Místostarosta'), h2.includes('Karel Bývalý<br>starosta obce Ukázková')];
  }), [true, false, true], 'vypraveny dopis ukazuje podpis z doby vypraveni i po zmene slozeni zastupitelstva');

  // --- zpravy: jedna zprava se nezaeviduje dvakrat
  await zalozka(p, 'posta');
  await p.click('button[data-act=posta-pohled][data-p=zpravy]');
  await p.waitForSelector('.zpravy .zp');
  await p.click('.zp[data-klic="<n1@test>"]');
  await p.waitForSelector('.ctecka button[data-act=em-evidovat]:not([disabled])');
  await p.click('.ctecka button[data-act=em-evidovat]');
  await p.selectOption('.ctecka select.prirad', 's2');   // behem stahovani jeste vyber spisu
  const mezitim = await p.evaluate(() => new Promise((res) => setTimeout(() => res(emailHlaska), 150)));
  await p.waitForFunction(() => !emailPracuje && /^Zaevidováno jako/.test(emailHlaska), null, { timeout: 15000 });
  await ulozeno(p);
  let dd = await data();
  let m = dd.email.zpravy.find((x) => x.mid === '<n1@test>');
  rovno([mezitim, ulozeni, dd.posta.zaznamy.length, dd.posta.zaznamy.find((x) => x.id === 's2').dokumenty.length, m.stav, dd.posta.zaznamy.some((x) => x.id === m.zaznam && x.dokumenty.length === 1)],
    ['Tato zpráva se právě eviduje.', 1, 6, 2, 'evidovano', true], 'druhy pokyn behem stahovani zpravu podruhe nezaeviduje: jeden novy spis, zadny dokument navic');
  await p.evaluate(() => emailEvidovat('<n1@test>', 's2'));
  await p.waitForFunction(() => !emailPracuje && /^Zaevidováno jako/.test(emailHlaska));
  await ulozeno(p);
  rovno([await p.evaluate(() => spisPodleId('s2').dokumenty.length), await p.evaluate(() => vazbyZpravy(db.email.zpravy.find((x) => x.mid === '<n1@test>')).length)], [3, 2], 'z jiz zaevidovane zpravy lze zalozit dalsi vazbu do jineho cisla jednaciho');
  await p.click('.zp[data-klic="<n2@test>"]');
  await p.waitForSelector('.ctecka button[data-act=em-evidovat]:not([disabled])');
  await p.click('.ctecka button[data-act=em-evidovat]');
  await p.evaluate(() => { db.email.zpravy = db.email.zpravy.map((x) => ({ ...x })); });   // seznam zprav se behem stahovani nacetl znovu
  await p.waitForFunction(() => !emailPracuje && /^Zaevidováno jako/.test(emailHlaska), null, { timeout: 15000 });
  await ulozeno(p);
  m = (await data()).email.zpravy.find((x) => x.mid === '<n2@test>');
  rovno([m.stav, !!m.dokument], ['evidovano', true], 'zaevidovani se zapise ke zprave i tehdy, kdyz se seznam zprav behem stahovani nacetl znovu');

  // --- kos: nevyresena faktura k uhrade v nem zustava
  await p.click('button[data-act=zp-kos]');
  await p.waitForSelector('button[data-act=zp-vysypat]');
  p.dialogy.length = 0;
  await p.click('button[data-act=zp-vysypat]');
  await ulozeno(p);
  dd = await data();
  ok(p.dialogy.length === 1 && p.dialogy[0].text.startsWith('Trvale odstranit 3 zprávy z koše?') && p.dialogy[0].text.endsWith('1 zpráva v koši zůstane, protože je vedená mezi nevyřešenými fakturami k úhradě.'), 'dotaz pred vysypanim kose rekne, kolik zprav zustane a proc', p.dialogy);
  rovno([dd.email.zpravy.filter((x) => x.kos).map((x) => x.mid), dd.email.smazane, dd.datovka.zpravy.length, dd.datovka.smazane, await p.$$eval('.zpravy .zp', (x) => x.map((e) => e.dataset.klic))], [['<k1@test>'], ['<k2@test>', '<k3@test>'], 0, ['9001'], ['<k1@test>']],
    'vysypani kose necha zpravu vedenou mezi nevyresenymi fakturami; ostatni (i vyresenou fakturu) odstrani');
  p.dialogy.length = 0;
  await p.click('button[data-act=zp-vysypat]');
  ok(p.dialogy.length === 1 && p.dialogy[0].typ === 'alert' && /V koši je jen zpráva vedená mezi fakturami k úhradě, které ještě nejsou vyřešené/.test(p.dialogy[0].text) && (await p.evaluate(() => db.email.zpravy.filter((x) => x.kos).length)) === 1, 'kos jen s nevyresenou fakturou: vysypat nejde a aplikace rekne proc', p.dialogy);
  await p.click('button[data-act=posta-pohled][data-p=uhrady]');
  await p.waitForSelector('#uhrady-tab');
  rovno([await text('.stats div:first-child b'), await text('.stats div:first-child small')], ['2', '2 501 Kč celkem'], 'k uhrade: castky „1 250,50“ a „1.250,50“ se sectou spravne');
  rovno(await p.evaluate(() => ['1 250,50', '1.250,50', '1250.5', '12 Kč', '', 'neuvedeno'].map((c) => castkaUhrady({ castka: c }))), [1250.5, 1250.5, 1250.5, 12, 0, 0], 'castka faktury: ruzne zapisy tisicu a haleru');

  // --- ctecka a seznam zprav
  await p.click('button[data-act=posta-pohled][data-p=zpravy]');
  await p.waitForSelector('.zpravy .zp');
  if (odkazy) {
    await p.click('.zp[data-klic="<o1@test>"]');
    await p.waitForSelector('.ct-text');
    rovno(await p.$$eval('.ct-text a.ct-odkaz', (x) => x.map((e) => e.dataset.cil)), CILE, 'ctecka zobrazi zpravu s dlouhym blokem znaku a jeji adresy jsou odkazy');
  }
  rovno(await p.evaluate(() => {
    window.puvodniZpravy = db.email.zpravy;
    db.email.zpravy = [...puvodniZpravy, ...Array.from({ length: 160 }, (_, i) => ({ uid: 1000 + i, mid: `<h${i}@test>`, datum: new Date(Date.now() - (i + 240) * 3600000).toISOString(), od: `Hromadný ${i} <h${i}@example.net>`, predmet: `Hromadná zpráva ${i}`, priloh: 0, stav: 'nova' }))];
    view = { tab: 'posta', pv: 'zpravy' }; render();
    return [document.querySelectorAll('.zpravy .zp').length, document.querySelector('.zp-dalsi .muted').textContent];
  }), [150, 'zobrazeno 150 z 164'], 'dlouhy seznam zprav se vykresli po castech (150 zprav)');
  await p.click('button[data-act=zp-dalsi]');
  rovno(await p.evaluate(() => { const v = [document.querySelectorAll('.zpravy .zp').length, !!document.querySelector('.zp-dalsi')]; db.email.zpravy = puvodniZpravy; view = { tab: 'spisy', pv: 'plan' }; render(); return v; }), [164, false], 'tlacitko doplni starsi zpravy');
  rovno(await p.evaluate(async () => {
    const nacti = (k) => nactiObsah(k, () => Promise.resolve({ text: k }));
    for (let i = 0; i < 35; i++) nacti(`zk:${i}`);
    await new Promise((res) => setTimeout(res, 100));
    nacti('zk:0');     // znovu ctena zprava se pocita jako posledni
    nacti('zk:35');
    await new Promise((res) => setTimeout(res, 100));
    const v = [cteckaCache.size, cteckaCache.has('zk:0'), cteckaCache.has('zk:1'), cteckaCache.has('zk:35')];
    for (let i = 0; i < 36; i++) cteckaCache.delete(`zk:${i}`);
    return v;
  }), [30, true, false, true], 'ctecka drzi v pameti nejvys 30 naposledy ctenych zprav');

  // --- spisovy plan: novy znak ve skupine 7
  await p.waitForSelector('button[data-act=plan-pridat]');
  for (let i = 0; i < 3; i++) await p.click('button[data-act=plan-pridat]');
  const sedmicky = () => p.evaluate(() => db.posta.plan.map((x) => x.znak).filter((x) => x.startsWith('7.')));
  rovno(await sedmicky(), ['7.1', '7.2', '7.3'], 'nove znaky spisoveho planu se cisluji ve skupine 7');
  await p.click('tr:has(input[data-path$=".znak"][value="7.1"]) button[data-act=plan-smazat]');
  await p.click('button[data-act=plan-pridat]');
  rovno(await sedmicky(), ['7.2', '7.3', '7.4'], 'po smazani znaku dostane novy znak cislo o jedno vyssi nez nejvyssi pouzite (ne dvojity znak)');
  await vypln(p, 'tr:has(input[value="7.4"]) input[data-path$=".znak"]', '7.12');
  await p.click('button[data-act=plan-pridat]');
  rovno(await sedmicky(), ['7.2', '7.3', '7.12', '7.13'], 'rucne prepsane cislo znaku se bere v uvahu');
  await ulozeno(p);

  // --- pouceni u prihlaseni k datove schrance
  await p.evaluate(() => { view = { tab: 'posta', pv: 'datovka', dsEdit: true }; render(); });
  await p.waitForFunction(() => /300\/2008/.test(document.querySelector('#app').innerText));
  ok(/dodané zprávy se jím považují za doručené \(§ 17 odst\. 3 zákona č\. 300\/2008 Sb\.\)/.test(await text('#app')) && /odešle jen po vašem potvrzení/.test(await text('#app')), 'prihlaseni k datovce pouci o ucincich prihlaseni a o tom, ze aplikace umi odesilat');

  // --- pozvanka zastupitelum e-mailem
  await zalozka(p, 'zasedani');
  await p.click('[data-act=otevrit][data-id=zas1]');
  await krokZasedani(p, 2);
  await p.click('button.btn[data-act=rozeslat-otevrit]');
  await p.waitForSelector('#rozeslani button[data-act=rozeslat-odeslat]:not([disabled])');
  await p.fill('#roz-predmet', 'Vlastní předmět');
  await p.fill('#roz-text', 'Vlastní text pozvánky.');
  await p.evaluate(() => { db.zasedani[0].body[1].nazev = 'Rozpočet obce (upraveno)'; render(); });   // prekresleni na pozadi, navrzeny text je uz jiny
  rovno([await p.inputValue('#roz-predmet'), await p.inputValue('#roz-text')], ['Vlastní předmět', 'Vlastní text pozvánky.'], 'pozvanka: prave psany text prezije prekresleni na pozadi, i kdyz se navrh mezitim zmenil');
  await p.uncheck('.roz-komu[value=bulc]');
  await p.uncheck('#roz-pdf');
  await p.click('button[data-act=bod-pridat]');
  await ulozeno(p);
  const formular = () => p.evaluate(() => [...document.querySelectorAll('.roz-komu')].map((x) => `${x.value}:${x.checked}`).concat(document.querySelector('#roz-pdf').checked, document.querySelector('#roz-predmet').value, document.querySelector('#roz-text').value));
  rovno(await formular(), ['doubicek:true', 'bulc:false', 'kamenova:true', false, 'Vlastní předmět', 'Vlastní text pozvánky.'], 'pozvanka: vyber prijemcu, priloh a texty preziji klik na jine tlacitko');
  await napodobOkno();
  await p.click('button[data-act=rozeslat-program]');
  rovno(await otevrene(), [`mailto:starosta@example.cz,odmitnuta@example.net?subject=${enc('Vlastní předmět')}&body=${enc('Vlastní text pozvánky.')}`], 'pozvanka: postovni program dostane prave vybrane prijemce a upraveny predmet a text');
  await p.uncheck('.roz-komu[value=doubicek]'); await p.uncheck('.roz-komu[value=kamenova]');
  p.dialogy.length = 0;
  await p.click('button[data-act=rozeslat-program]');
  rovno([p.dialogy.map((x) => x.text), (await otevrene()).length], [['Vyberte aspoň jednoho příjemce.'], 1], 'pozvanka: bez prijemce se postovni program neotevre');
  await p.check('.roz-komu[value=doubicek]'); await p.check('.roz-komu[value=kamenova]');
  await p.fill('#roz-text', DLOUHY);
  await p.click('button[data-act=rozeslat-program]');
  await p.waitForFunction(() => window.otevrene.length === 2);
  rovno([(await otevrene())[1], await p.evaluate(() => window.schranka), /Je zkopírovaný ve schránce/.test(await text('#roz-hlaska'))], [`mailto:starosta@example.cz,odmitnuta@example.net?subject=${enc('Vlastní předmět')}`, DLOUHY, true], 'pozvanka: dlouhy text jde postovnimu programu pres schranku');
  await p.fill('#roz-text', 'Vlastní text pozvánky.');
  odchozi.length = 0;
  await p.click('button[data-act=rozeslat-odeslat]');
  await p.waitForFunction(() => !rozPracuje && /odešel/.test(document.querySelector('#roz-hlaska')?.textContent || ''), null, { timeout: 20000 });
  await ulozeno(p);
  let zs = (await data()).zasedani[0];
  rovno([await text('#roz-hlaska'), zs.rozeslano.length, zs.rozeslano[0] && zs.rozeslano[0].komu, prijemci(odchozi[0] || { prikazy: [] })],
    ['E-mail odešel 1 zastupiteli. Server odchozí pošty odmítl adresu odmitnuta@example.net; na tuto adresu e-mail neodešel.', 1, ['Jakub Doubíček'], ['starosta@example.cz', 'odmitnuta@example.net']],
    'pozvanka: zastupitel s adresou odmitnutou serverem se mezi obeslane nezapise a hlaska ho jmenuje');
  await p.uncheck('.roz-komu[value=doubicek]');
  await p.click('button[data-act=rozeslat-odeslat]');
  await p.waitForFunction(() => !rozPracuje && !/Odesílám/.test(document.querySelector('#roz-hlaska')?.textContent || 'Odesílám'), null, { timeout: 20000 });
  const poChybe = await text('#roz-hlaska');
  rovno([await p.evaluate(() => db.zasedani[0].rozeslano.length), /E-mail odešel/.test(poChybe), poChybe.length > 0], [1, false, true], 'pozvanka: kdyz server odmitne vsechny, nic se nezapise a hlaska netvrdi, ze e-mail odesel', poChybe);
  await vypln(p, '#sms-text', `${'a'.repeat(158)}[]`);
  ok((await text('#sms-delka')).startsWith('160 znaků, 2 zprávy SMS'), 'SMS: text se znaky za dve mista se pocita jako dve zpravy', await text('#sms-delka'));

  // odmitnuti vsech prijemcu (a pripadne nedostupny server datovky pri auto-stazeni po startu) skonci chybou 502; jine chyby stranka hlasit nesmi
  rovno(p.chyby.filter((c) => !/502/.test(c)), [], 'zadne neocekavane chyby stranky');
  for (const x of [smtp, ...imap]) x.close();
});
