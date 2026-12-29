// email.js s napodobenou schrankou (misto knihovny imapflow): vadne datum, zmena cisel zprav, jen cteni
const fs = require('fs');
const path = require('path');
const { REPO, S, ok, rovno, souhrn } = require('./spolecne');

const cisty = (t) => String(t || '').replace(/^<|>$/g, '');
const zdroj = (mid, predmet, telo, priloha) => Buffer.from([
  'From: Odesilatel <od@example.com>', 'To: urad@example.cz', `Subject: ${predmet}`, mid ? `Message-ID: ${mid}` : null, 'Date: Tue, 01 Dec 2026 10:00:00 +0100', 'MIME-Version: 1.0',
  ...(priloha ? ['Content-Type: multipart/mixed; boundary="HR"', '', '--HR', 'Content-Type: text/plain; charset=utf-8', '', telo, '--HR', `Content-Type: application/octet-stream; name="${priloha}"`, `Content-Disposition: attachment; filename="${priloha}"`, 'Content-Transfer-Encoding: base64', '', Buffer.from('obsah prilohy').toString('base64'), '--HR--', '']
    : ['Content-Type: text/plain; charset=utf-8', '', telo]),
].filter((x) => x !== null).join('\r\n'));

const volani = [];
let schranka = [];
let slozky = [];
class Napodobenina {
  constructor(cfg) { this.cfg = cfg; volani.push(['new', cfg.host, cfg.auth.user, cfg.secure]); }
  on() {}
  async connect() { volani.push(['connect']); }
  async getMailboxLock(slozka, o) { volani.push(['lock', slozka, o]); return { release: () => volani.push(['release']) }; }
  async logout() { volani.push(['logout']); }
  async search(q) {
    volani.push(['search', JSON.stringify(q)]);
    if (q.since) return schranka.map((m) => m.uid);
    if (q.header) return schranka.filter((m) => cisty(m.envelope.messageId) === q.header['message-id']).map((m) => m.uid);
    return [];
  }
  async* fetch(uids) { volani.push(['fetch']); for (const m of schranka.filter((x) => uids.includes(x.uid))) yield m; }
  async list() { volani.push(['list']); return slozky; }
  async append(cesta, zprava, priznaky) { volani.push(['append', cesta, String(zprava), priznaky]); }
  async fetchOne(uid) { volani.push(['fetchOne', String(uid)]); return schranka.find((m) => String(m.uid) === String(uid)) || false; }
}
// cokoli jineho nez cteni by byla chyba: aplikace schranku nesmi menit
const zapisy = () => volani.filter((v) => v[0] === 'append' || v[0] === 'list');
const jenCteni = new Proxy(Napodobenina, { construct(T, args) { const k = new T(...args); return new Proxy(k, { get(o, jm) { if (jm in o || typeof jm === 'symbol' || jm === 'then') return o[jm]; throw new Error('nepovolene volani schranky: ' + String(jm)); } }); } });
require.cache[require.resolve('imapflow', { paths: [REPO] })] = { id: 'imapflow', filename: 'imapflow', loaded: true, exports: { ImapFlow: jenCteni } };
const email = require(path.join(REPO, 'email.js'));

(async () => {
  console.log('Z8 e-mail: napodobena schranka');
  const dir = path.join(S, 't', 'z8'); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  email.init(dir);
  await email.stahnout(30, '').then(() => ok(false, 'bez nastaveni ma stahnout selhat'), (e) => ok(/E-mail není nastavený/.test(e.message), 'bez nastaveni: srozumitelna chyba'));
  const n = email.ulozNastaveni({ host: 'imap.example.cz', user: 'urad@example.cz', heslo: 'TajneHeslo', slozka: 'INBOX' }, '');
  ok(n.maHeslo === true && !('heslo' in n) && !fs.readFileSync(path.join(dir, 'email.json'), 'utf8').includes('TajneHeslo'), 'heslo se nevraci a neni v souboru nastaveni');

  const d1 = new Date('2026-12-01T09:00:00Z'), d2 = new Date('2026-12-02T08:30:00Z');
  schranka = [
    { uid: 11, envelope: { messageId: '<a@x>', date: d1, from: [{ name: 'Úřad práce', address: 'up@example.cz' }], subject: 'Řádná zpráva' }, internalDate: d1, bodyStructure: {}, source: zdroj('<a@x>', 'Radna zprava', 'Telo A') },
    { uid: 12, envelope: { messageId: '<b@x>', date: 'Tue, 99 Foo 2026 25:61:00 +0000', from: [{ address: 'spam@example.net' }], subject: 'Vadné datum' }, internalDate: d2, bodyStructure: { childNodes: [{ disposition: 'attachment' }, { dispositionParameters: { filename: 'x.pdf' } }] }, source: zdroj('<b@x>', 'Vadne datum', 'Telo B', '..\\..\\zly soubor?.txt') },
    { uid: 13, envelope: { messageId: '<c@x>', from: [], subject: '' }, bodyStructure: null, source: zdroj('<c@x>', '', 'Telo C') },
    { uid: 14, envelope: { date: d1, from: [{ name: 'Bez ID', address: 'x@example.cz' }], subject: 'Bez Message-ID' }, internalDate: d1, bodyStructure: {}, source: zdroj(null, 'Bez Message-ID', 'Telo D') },
  ];
  const pred = Date.now();
  const seznam = await email.stahnout(30, '');
  rovno(seznam.length, 4, 'vadne datum jedne zpravy nezastavi nacteni cele schranky (4 zpravy)');
  rovno(seznam.map((m) => m.mid), ['<a@x>', '<b@x>', '<c@x>', 'uid-14'], 'identifikace zprav (bez Message-ID nahradni uid-…)');
  rovno(seznam[0], { uid: 11, mid: '<a@x>', datum: d1.toISOString(), od: 'Úřad práce <up@example.cz>', predmet: 'Řádná zpráva', priloh: 0 }, 'radna zprava: vsechny udaje');
  rovno([seznam[1].datum, seznam[1].priloh, seznam[1].od], [d2.toISOString(), 2, 'spam@example.net'], 'zprava s vadnou hlavickou Date dostane cas doruceni na server');
  ok(new Date(seznam[2].datum).getTime() >= pred - 1000 && seznam[2].predmet === '(bez předmětu)' && seznam[2].od === '', 'zprava bez data a predmetu: nahradni hodnoty');
  ok(volani.some((v) => v[0] === 'lock' && v[1] === 'INBOX' && v[2] && v[2].readOnly === true), 'schranka se otevira jen pro cteni');
  ok(volani.filter((v) => v[0] === 'logout').length === 1 && volani.some((v) => v[0] === 'release'), 'po praci se zamek uvolni a spojeni odhlasi');

  // --- nahled: cislo sedi
  const cache = path.join(dir, 'nahledy', 'email-11');
  let nah = await email.nahled({ uid: 11, ucet: '', mid: '<a@x>' }, cache);
  rovno([nah.predmet, nah.text.trim(), nah.prilohy.length], ['Radna zprava', 'Telo A', 0], 'nahled: zprava podle cisla, kdyz Message-ID sedi');
  // --- cisla zprav se zmenila (jina slozka / obnova schranky): pod starym cislem je jina zprava
  volani.length = 0;
  nah = await email.nahled({ uid: 11, ucet: '', mid: '<b@x>' }, path.join(dir, 'nahledy', 'email-x'));
  rovno(nah.predmet, 'Vadne datum', 'pod cislem je jina zprava: spravna se dohleda podle Message-ID');
  ok(volani.some((v) => v[0] === 'search' && v[1] === JSON.stringify({ header: { 'message-id': 'b@x' } })), 'dohledani pouzilo hledani podle hlavicky Message-ID');
  rovno(nah.prilohy.length, 1, 'priloha je ulozena do docasne slozky nahledu');
  ok(!/[\\/?]/.test(nah.prilohy[0].nazev) && fs.existsSync(path.join(dir, 'nahledy', 'email-x', nah.prilohy[0].nazev)), 'nebezpecny nazev prilohy je zneskodnen a soubor je uvnitr slozky', nah.prilohy);
  // --- zprava uz ve schrance neni
  await email.nahled({ uid: 99, ucet: '', mid: '<neni@x>' }, cache).then(() => ok(false, 'chybejici zprava ma selhat'), (e) => rovno(e.message, 'Zpráva už ve schránce není. Načtěte zprávy znovu.', 'zprava uz ve schrance neni: srozumitelna chyba'));
  await email.nahled({ uid: 11, ucet: '', mid: '<neni@x>' }, cache).then(() => ok(false, 'cizi zprava se nesmi vratit'), (e) => rovno(e.message, 'Zpráva už ve schránce není. Načtěte zprávy znovu.', 'pod cislem je jina zprava a hledana nikde: radsi chyba nez cizi zprava'));
  // --- zprava bez Message-ID se bere podle cisla
  nah = await email.nahled({ uid: 14, ucet: '', mid: 'uid-14' }, cache);
  rovno(nah.predmet, 'Bez Message-ID', 'zprava bez Message-ID se cte podle cisla');
  // --- starsi data bez ulozeneho Message-ID (mid undefined) funguji jako driv
  nah = await email.nahled({ uid: 13, ucet: '' }, cache);
  rovno(nah.text.trim(), 'Telo C', 'pozadavek bez Message-ID funguje jako driv');

  // --- ulozeni do spisu
  const slozka = path.join(dir, 'prilohy', 'dok1');
  const ul = await email.ulozit(11, slozka, '', '<b@x>');
  ok(ul.soubory.includes('zprava.txt') && ul.soubory.includes('zprava.eml') && ul.soubory.length === 3, 'ulozeni: zprava.txt, zprava.eml a priloha', ul.soubory);
  ok(fs.readFileSync(path.join(slozka, 'zprava.eml'), 'utf8').includes('Subject: Vadne datum'), 'ulozena je spravna zprava (podle Message-ID), ne ta pod starym cislem');
  ok(fs.readdirSync(path.join(dir, 'prilohy')).length === 1 && fs.readdirSync(slozka).length === 3, 'vsechny soubory jsou jen ve slozce dokumentu');
  const ze = await email.nahledZeSlozky(slozka);
  rovno([ze.predmet, ze.prilohy.length, ze.k], ['Vadne datum', 1, 'p'], 'nahled zaevidovaneho dokumentu ze slozky (bez pripojeni)');
  // --- kopie odeslaneho e-mailu do slozky odeslane posty: jediny zapis do schranky
  rovno(zapisy(), [], 'cteni, ukladani ani nahled do schranky nic nezapsaly');
  const kopie = 'From: urad@example.cz\r\nSubject: Kopie\r\n\r\nText';
  volani.length = 0;
  slozky = [{ path: 'INBOX', name: 'INBOX' }, { path: 'INBOX.Odeslane', name: 'Odeslane', specialUse: '\\Sent' }, { path: 'Sent', name: 'Sent' }];
  rovno([await email.ulozDoOdeslanych('', kopie), volani.filter((v) => v[0] === 'append')], ['INBOX.Odeslane', [['append', 'INBOX.Odeslane', kopie, ['\\Seen']]]], 'kopie jde do slozky, kterou server oznacuje jako odeslanou postu, a je prectena');
  ok(!volani.some((v) => v[0] === 'lock') && volani.filter((v) => v[0] === 'logout').length === 1, 'pri ukladani kopie se doruceny posta neotevira a spojeni se odhlasi');
  slozky = [{ path: 'INBOX', name: 'INBOX' }, { path: 'Odeslaná pošta', name: 'Odeslaná pošta' }];
  rovno(await email.ulozDoOdeslanych('', kopie), 'Odeslaná pošta', 'bez oznaceni serveru se slozka najde podle obvykleho nazvu');
  slozky = [{ path: 'INBOX', name: 'INBOX' }, { path: 'Archiv', name: 'Archiv' }];
  await email.ulozDoOdeslanych('', kopie).then(() => ok(false, 'bez slozky ma ulozeni selhat'), (e) => ok(/Složka odeslané pošty nebyla ve schránce nalezena/.test(e.message), 'chybejici slozka: srozumitelna chyba'));
  email.ulozNastaveni({ host: 'imap.example.cz', user: 'urad@example.cz', slozka: 'INBOX', slozkaOdeslane: 'Archiv' }, '');
  rovno([await email.ulozDoOdeslanych('', kopie), email.verejneNastaveni('').kopieOdeslane], ['Archiv', true], 'slozka z nastaveni ma prednost; ukladani kopie je vychozi');
  rovno(email.ulozNastaveni({ host: 'imap.example.cz', user: 'urad@example.cz', kopieOdeslane: false }, '').kopieOdeslane, false, 'ukladani kopie jde vypnout');

  // druhy ucet ma vlastni nastaveni
  rovno(email.verejneNastaveni('2').maHeslo, false, 'druhy ucet nema heslo prvniho');
  rovno(email.ucetOk('../x'), '', 'neplatne oznaceni uctu se bere jako prvni ucet');
  process.exit(souhrn() ? 1 : 0);
})().catch((e) => { console.error('ZKOUSKA SPADLA', e); process.exit(2); });
