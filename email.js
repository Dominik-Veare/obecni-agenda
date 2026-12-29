// Napojeni na e-mailovou schranku uradu (IMAP pro cteni, SMTP pro odeslani).
// Zpravy se nikdy nemazou ani neoznacuji jako prectene. Jediny zapis do schranky je kopie e-mailu,
// ktery aplikace sama odeslala, do slozky odeslane posty (jde vypnout v nastaveni). Heslo se uklada sifrovane pres Windows (Electron safeStorage).
const fs = require('fs');
const path = require('path');
const { ImapFlow } = require('imapflow');
const { simpleParser } = require('mailparser');
const demo = require('./demo');
const nodemailer = require('nodemailer');
const MailComposer = require('nodemailer/lib/mail-composer');

let safeStorage = null;
try { if (process.versions.electron) safeStorage = require('electron').safeStorage; } catch (e) { /* bezi mimo Electron */ }

// Dva ucty: prvni ('' = email.json, email-heslo.bin) a druhy ('2' = email2.json, email2-heslo.bin).
const UCTY = ['', '2'];
const ucetOk = (u) => (UCTY.includes(String(u || '')) ? String(u || '') : '');
let DATA;
const hesloVPameti = {};
const cfgSoubor = (u) => path.join(DATA, `email${u}.json`);
const tajnySoubor = (u) => path.join(DATA, `email${u}-heslo.bin`);

function init(dataDir) { DATA = dataDir; }

const sifrovani = () => !!(safeStorage && safeStorage.isEncryptionAvailable());

function nastaveni(u = '') {
  let n = {};
  try { n = JSON.parse(fs.readFileSync(cfgSoubor(u), 'utf8')); } catch (e) { /* zatim nenastaveno */ }
  return { nazev: '', host: '', port: 993, tls: true, user: '', slozka: 'INBOX', demo: false, smtpHost: '', smtpPort: 465, odesilatel: '', kopieOdeslane: true, slozkaOdeslane: '', ...n };
}

function heslo(u = '') {
  if (hesloVPameti[u]) return hesloVPameti[u];
  if (sifrovani() && fs.existsSync(tajnySoubor(u))) {
    try { hesloVPameti[u] = safeStorage.decryptString(fs.readFileSync(tajnySoubor(u))); } catch (e) { /* jiny uzivatel Windows */ }
  }
  return hesloVPameti[u];
}

// co smi videt rozhrani: heslo nikdy
function verejneNastaveni(u) {
  u = ucetOk(u);
  return { ...nastaveni(u), maHeslo: !!heslo(u), sifrovani: sifrovani() };
}

function ulozNastaveni(n, u) {
  u = ucetOk(u);
  const cfg = { nazev: String(n.nazev || '').trim().slice(0, 40), host: String(n.host || '').trim(), port: +n.port || 993, tls: n.tls !== false, user: String(n.user || '').trim(), slozka: String(n.slozka || 'INBOX').trim() || 'INBOX', demo: !!n.demo,
    smtpHost: String(n.smtpHost || '').trim(), smtpPort: +n.smtpPort || 465, odesilatel: String(n.odesilatel || '').trim(),
    kopieOdeslane: n.kopieOdeslane !== false, slozkaOdeslane: String(n.slozkaOdeslane || '').trim().slice(0, 100) };
  fs.writeFileSync(cfgSoubor(u), JSON.stringify(cfg, null, 2), 'utf8');
  // odpojeni uctu: heslo pryc z pameti i z disku
  if (n.smazatHeslo) { delete hesloVPameti[u]; fs.rmSync(tajnySoubor(u), { force: true }); }
  if (n.heslo) {
    hesloVPameti[u] = String(n.heslo);
    if (sifrovani()) fs.writeFileSync(tajnySoubor(u), safeStorage.encryptString(hesloVPameti[u]));
  }
  return verejneNastaveni(u);
}

function chyba(e) {
  if (e.tlsFailed) return new Error('Poštovní server nenabídl šifrované spojení, proto se aplikace nepřihlásila: heslo by šlo po síti nechráněné. Zkontrolujte port a zabezpečení (obvykle port 993 se šifrováním).');
  if (e.authenticationFailed) return new Error('Přihlášení se nezdařilo. Zkontrolujte uživatelské jméno a heslo.');
  if (['ENOTFOUND', 'EAI_AGAIN'].includes(e.code)) return new Error('Poštovní server nebyl nalezen. Zkontrolujte adresu serveru a připojení k internetu.');
  if (['ECONNREFUSED', 'ETIMEDOUT', 'ECONNRESET'].includes(e.code)) return new Error('K poštovnímu serveru se nepodařilo připojit. Zkontrolujte port a zabezpečení.');
  return new Error(e.responseText || e.message || 'Neznámá chyba');
}

// Spojeni se schrankou. Bez sifrovani od zacatku (volba „TLS“ vypnuta) se sifruje az prikazem STARTTLS a ten se tu
// vyzaduje: jinak by se heslo poslalo necitelne jen tehdy, kdyz to server zrovna nabidne (a nabidku jde cestou odstranit).
// Vyjimkou je mistni napodobeny server pri zkouseni.
const MISTNI = ['localhost', '127.0.0.1', '::1'];
function imapKlient(n, pass) {
  const mistni = MISTNI.includes(String(n.host).toLowerCase());
  const klient = new ImapFlow({ host: n.host, port: n.port, secure: n.tls, ...(n.tls || mistni ? {} : { doSTARTTLS: true }), auth: { user: n.user, pass }, logger: false, socketTimeout: 60000 });
  klient.on('error', () => {});
  return klient;
}

// Znacka „soubor z internetu“ (Zone.Identifier), jakou stazenym souborum davaji prohlizece a postovni programy.
// Windows podle ni pred spustenim programu varuje a Word, Excel i dalsi otevrou prilohu v chranenem zobrazeni.
function oznacStazene(cesta) {
  if (process.platform !== 'win32') return;
  try { fs.writeFileSync(`${cesta}:Zone.Identifier`, '[ZoneTransfer]\r\nZoneId=3\r\n'); } catch (e) { /* disk, ktery znacky neumi (FAT, sitova slozka) */ }
}

// Otevre schranku jen pro cteni, provede praci a odhlasi se.
async function seSchrankou(u, prace) {
  const n = nastaveni(u);
  const pass = heslo(u);
  if (!n.host || !n.user || !pass) throw new Error('E-mail není nastavený. Vyplňte server, uživatele a heslo.');
  const klient = imapKlient(n, pass);
  try {
    await klient.connect();
    const zamek = await klient.getMailboxLock(n.slozka, { readOnly: true });
    try { return await prace(klient); } finally { zamek.release(); }
  } catch (e) {
    throw chyba(e);
  } finally {
    try { await klient.logout(); } catch (e) { /* uz odpojeno */ }
  }
}

function pocetPriloh(uzel) {
  if (!uzel) return 0;
  const je = uzel.disposition === 'attachment' || (uzel.dispositionParameters && uzel.dispositionParameters.filename) ? 1 : 0;
  return je + (uzel.childNodes || []).reduce((s, d) => s + pocetPriloh(d), 0);
}

// Datum zpravy: hlavicku Date pise odesilatel a hlavne u nevyzadane posty byva poskozena nebo vymyslena. Kdyz chybi,
// je v budoucnosti proti casu doruceni na server, nebo je o vic nez tyden starsi (posta se dorucuje nejvys par dni),
// plati cas doruceni na server. Od data zpravy se pocitaji lhuty, proto nesmi zalezet na hodinach odesilatele.
function datumZpravy(hlavicka, doruceno) {
  const datum = (k) => { const d = k instanceof Date ? k : k ? new Date(k) : null; return d && !Number.isNaN(d.getTime()) ? d : null; };
  const h = datum(hlavicka), s = datum(doruceno);
  if (h && s && (h - s > 10 * 60000 || s - h > 7 * 86400000)) return s.toISOString();
  return (h || s || new Date()).toISOString();
}

// Zprava se ve schrance hleda podle cisla (UID). To plati jen pro jednu slozku v jejim soucasnem stavu: po zmene slozky
// v nastaveni nebo po obnove schranky u poskytovatele muze stejne cislo patrit jine zprave. Proto se porovna
// Message-ID s tim, co ma aplikace u zpravy ulozene, a pri neshode se zprava dohleda podle nej.
const cisteId = (t) => String(t || '').trim().replace(/^<|>$/g, '');
async function zdrojZpravy(klient, uid, mid) {
  const hledane = cisteId(mid);
  const overit = !!hledane && !hledane.startsWith('uid-');
  const sedi = (m) => !overit || cisteId(m.envelope && m.envelope.messageId) === hledane;
  let m = await klient.fetchOne(String(uid), { source: true, envelope: true }, { uid: true });
  if (overit && !(m && sedi(m))) {
    const nalezene = await klient.search({ header: { 'message-id': hledane } }, { uid: true });
    m = nalezene && nalezene.length ? await klient.fetchOne(String(nalezene[nalezene.length - 1]), { source: true, envelope: true }, { uid: true }) : null;
    if (m && !sedi(m)) m = null;
  }
  if (!m || !m.source) throw new Error('Zpráva už ve schránce není. Načtěte zprávy znovu.');
  return m.source;
}

// Seznam zprav za poslednich `dni` dni (jen hlavicky).
function stahnout(dni, u) {
  u = ucetOk(u);
  // ukazka u druheho uctu: jen cast zprav a s vlastnim oznacenim, aby se nepletly s prvnim
  if (nastaveni(u).demo) return Promise.resolve(u ? demo.emaily(dni).filter((m, i) => i % 2 === 0).map((m) => ({ ...m, mid: m.mid.replace('<ukazka-', '<ukazka2-') })) : demo.emaily(dni));
  const od = new Date(Date.now() - (Math.min(+dni || 30, 365)) * 86400000);
  return seSchrankou(u, async (klient) => {
    const uids = await klient.search({ since: od }, { uid: true });
    const zpravy = [];
    if (!uids || !uids.length) return zpravy;
    for await (const m of klient.fetch(uids, { envelope: true, bodyStructure: true, internalDate: true }, { uid: true })) {
      const e = m.envelope || {};
      const f = (e.from || [])[0] || {};
      zpravy.push({
        uid: m.uid, mid: e.messageId || `uid-${m.uid}`,
        datum: datumZpravy(e.date, m.internalDate),
        od: f.name ? `${f.name} <${f.address || ''}>` : (f.address || ''),
        predmet: e.subject || '(bez předmětu)', priloh: pocetPriloh(m.bodyStructure),
      });
    }
    return zpravy;
  });
}

// Nazev prilohy bezpecny pro Windows: bez cesty a zakazanych znaku, bez tecky a mezery na konci, ne vyhrazene jmeno
// (CON, NUL, COM1…). Dlouhy nazev se zkrati tak, aby pripona zustala: podle ni se soubor otevira.
function bezpecnyNazev(n, nahradni) {
  let cisty = path.basename(String(n || '')).replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').replace(/^\.+/, '').replace(/[. ]+$/, '').trim() || nahradni;
  if (/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(cisty)) cisty = `_${cisty}`;
  if (cisty.length <= 150) return cisty;
  const { name, ext } = path.parse(cisty);
  const pripona = ext.length <= 12 ? ext : '';
  return name.slice(0, 150 - pripona.length) + pripona;
}

// Stahne celou zpravu a ulozi ji do slozky priloh zaznamu: zprava.eml, citelny text a jednotlive prilohy.
function ulozit(uid, slozka, u, mid) {
  u = ucetOk(u);
  if (nastaveni(u).demo) return Promise.resolve().then(() => demo.ulozEmail(uid, slozka));
  return seSchrankou(u, async (klient) => {
    const zdroj = await zdrojZpravy(klient, uid, mid);
    const p = await simpleParser(zdroj);
    fs.mkdirSync(slozka, { recursive: true });
    const soubory = [];
    const zapis = (nazev, obsah) => {
      let cil = path.join(slozka, nazev), i = 2;
      const { name, ext } = path.parse(nazev);
      while (fs.existsSync(cil)) cil = path.join(slozka, `${name} (${i++})${ext}`);
      fs.writeFileSync(cil, obsah);
      if (nazev !== 'zprava.txt') oznacStazene(cil);
      soubory.push(path.basename(cil));
    };
    const hlavicka = [`Od: ${p.from ? p.from.text : ''}`, `Komu: ${p.to ? p.to.text : ''}`, `Datum: ${p.date ? p.date.toLocaleString('cs-CZ') : ''}`, `Předmět: ${p.subject || ''}`, '', ''].join('\r\n');
    zapis('zprava.txt', hlavicka + (p.text || '(zpráva nemá textovou část, otevřete zprava.eml)'));
    zapis('zprava.eml', zdroj);
    (p.attachments || []).forEach((a, i) => zapis(bezpecnyNazev(a.filename, `priloha-${i + 1}`), a.content));
    return { soubory, text: (p.text || '').slice(0, 1500) };
  });
}

const hlavickaZpravy = (p) => ({ od: p.from ? p.from.text : '', komu: p.to ? p.to.text : '', kopie: p.cc ? p.cc.text : '', datum: p.date ? p.date.toISOString() : '', predmet: p.subject || '', html: p.html || '', text: p.text || '' });
const seznamSouboru = (slozka, vynechat = []) => (fs.existsSync(slozka) ? fs.readdirSync(slozka) : []).filter((n) => !vynechat.includes(n)).map((n) => ({ nazev: n, velikost: fs.statSync(path.join(slozka, n)).size }));

// Obsah zpravy ze schranky pro cteni pred zaevidovanim. Prilohy se ulozi do docasne slozky nahledu.
// Obrazky vlozene v textu (cid) prevadi mailparser primo do HTML jako data URI.
async function nahled({ uid, ucet, mid }, cache) {
  const u = ucetOk(ucet);
  if (nastaveni(u).demo) return demo.nahledEmailu(uid, cache);
  const zdroj = await seSchrankou(u, (klient) => zdrojZpravy(klient, uid, mid));
  const p = await simpleParser(zdroj);
  fs.rmSync(cache, { recursive: true, force: true });
  fs.mkdirSync(cache, { recursive: true });
  // Vynechaji se jen obrazky vlozene do textu (uz jsou v HTML). Jine soubory ze stejne casti zpravy jsou skutecne
  // prilohy: nektere postovni programy tak posilaji i PDF. Nazvy se porovnavaji bez ohledu na velikost pismen,
  // jinak by se ve Windows „Smlouva.pdf“ a „smlouva.PDF“ prepsaly navzajem.
  const pouzite = new Set();
  (p.attachments || []).filter((a) => !(a.related && /^image\//i.test(a.contentType || ''))).forEach((a, i) => {
    let nazev = bezpecnyNazev(a.filename, `priloha-${i + 1}`), n = 2;
    const { name, ext } = path.parse(nazev);
    while (pouzite.has(nazev.toLowerCase())) nazev = `${name} (${n++})${ext}`;
    pouzite.add(nazev.toLowerCase());
    fs.writeFileSync(path.join(cache, nazev), a.content);
    oznacStazene(path.join(cache, nazev));
  });
  return { k: 'n', slozka: path.basename(cache), ...hlavickaZpravy(p), prilohy: seznamSouboru(cache) };
}

// Obsah uz zaevidovaneho dokumentu z jeho slozky priloh (funguje bez pripojeni ke schrance).
async function nahledZeSlozky(slozka) {
  const existuje = fs.existsSync(slozka);
  const soubory = existuje ? fs.readdirSync(slozka) : [];
  const vysledek = { k: 'p', slozka: path.basename(slozka), html: '', text: '' };
  if (!existuje) vysledek.chybiSlozka = true;
  const vynechat = [];
  if (soubory.includes('zprava.eml')) {
    Object.assign(vysledek, hlavickaZpravy(await simpleParser(fs.readFileSync(path.join(slozka, 'zprava.eml')))));
    vynechat.push('zprava.eml', 'zprava.txt');
  } else {
    const textovy = soubory.find((n) => n === 'zprava.txt') || soubory.find((n) => /^DZ_.*_UKAZKA\.txt$/.test(n));
    if (textovy) { vysledek.text = fs.readFileSync(path.join(slozka, textovy), 'utf8'); vynechat.push(textovy); }
  }
  vysledek.prilohy = seznamSouboru(slozka, vynechat);
  return vysledek;
}

// seznam adres oddeleny carkou, strednikem nebo novym radkem
const adresy = (t) => String(Array.isArray(t) ? t.join(',') : t || '').split(/[;,\n]+/).map((a) => a.trim()).filter(Boolean);
const NEJVIC_PRIJEMCU = 50;

// Kopie odeslaneho e-mailu do slozky odeslane posty. Slozku urci nastaveni, jinak oznaceni serveru (\Sent), jinak obvykly nazev.
async function ulozDoOdeslanych(u, zprava) {
  const n = nastaveni(u), pass = heslo(u);
  if (!n.host || !n.user || !pass) throw new Error('Schránka pro čtení není nastavená.');
  const klient = imapKlient(n, pass);
  try {
    await klient.connect();
    const slozky = await klient.list();
    const cil = n.slozkaOdeslane ? slozky.find((x) => x.path === n.slozkaOdeslane || x.name === n.slozkaOdeslane)
      : slozky.find((x) => x.specialUse === '\\Sent') || slozky.find((x) => /^(sent|sent items|sent messages|odeslan[aáeé]( po[sš]ta)?)$/i.test(x.name || ''));
    if (!cil) throw new Error(n.slozkaOdeslane ? `Složka „${n.slozkaOdeslane}“ ve schránce není.` : 'Složka odeslané pošty nebyla ve schránce nalezena.');
    await klient.append(cil.path, zprava, ['\\Seen']);
    return cil.path;
  } catch (e) {
    throw chyba(e);
  } finally {
    try { await klient.logout(); } catch (e) { /* uz odpojeno */ }
  }
}

// Odeslani e-mailu s prilohami pres SMTP. Vola se az po potvrzeni uzivatelem (pruvodce vypravenim, rozeslani podkladu).
// komu, kopie a skryte mohou obsahovat vic adres. Vraci { id, odeslanoDo } nebo { id, kopieChyba }, kdyz se kopie neulozila.
// Kdyz server cast adres odmitl (ostatnim e-mail odesel), jsou v poli odmitnuti.
async function odeslat({ komu, kopie, skryte, predmet, text, html, prilohy, odJmeno, ucet }) {
  const u = ucetOk(ucet);
  const n = nastaveni(u);
  const to = adresy(komu), cc = adresy(kopie), bcc = adresy(skryte);
  const spatna = [...to, ...cc, ...bcc].find((a) => !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(a));
  if (!to.length || spatna !== undefined) throw new Error(to.length + cc.length + bcc.length > 1 ? `Adresa příjemce není platná: ${spatna}` : 'Adresa příjemce není platná.');
  if (to.length + cc.length + bcc.length > NEJVIC_PRIJEMCU) throw new Error(`Nejvýš ${NEJVIC_PRIJEMCU} příjemců v jednom e-mailu.`);
  if (n.demo) return { id: `ukazka-${Date.now()}`, ukazka: true };
  const pass = heslo(u);
  if (!n.smtpHost || !n.user || !pass) throw new Error('Odchozí pošta není nastavená. Doplňte server odchozí pošty v připojení e-mailu.');
  // Port 465 sifruje spojeni od zacatku. Na ostatnich portech se sifruje az prikazem STARTTLS a ten se tu vyzaduje:
  // bez nej by se heslo a obsah zpravy poslaly necitelne jen tehdy, kdyz to server zrovna nabidne.
  // Vyjimkou je mistni napodobeny server pri zkouseni.
  const mistni = MISTNI.includes(n.smtpHost.toLowerCase());
  const transport = nodemailer.createTransport({ host: n.smtpHost, port: n.smtpPort, secure: n.smtpPort === 465, requireTLS: n.smtpPort !== 465 && !mistni, auth: { user: n.user, pass }, connectionTimeout: 30000 });
  const zprava = { from: { name: odJmeno || '', address: n.odesilatel || n.user }, to, cc, bcc, subject: predmet || '', text: text || '', ...(html ? { html } : {}), date: new Date(),
    attachments: (prilohy || []).map((p) => ({ filename: p.nazev, path: p.cesta })) };
  let info;
  try {
    info = await transport.sendMail(zprava);
  } catch (e) {
    if (e.code === 'EAUTH') throw new Error('Přihlášení k odchozí poště se nezdařilo. Zkontrolujte jméno a heslo.');
    if (e.code === 'ETLS') throw new Error('Server odchozí pošty nenabídl šifrované spojení. Zkontrolujte port (obvykle 465 nebo 587).');
    if (['EDNS', 'ENOTFOUND', 'ECONNECTION', 'ETIMEDOUT', 'ESOCKET', 'ECONNREFUSED'].includes(e.code)) throw new Error('K serveru odchozí pošty se nepodařilo připojit. Zkontrolujte adresu a port.');
    throw new Error(e.response || e.message);
  }
  const vysledek = { id: info.messageId };
  const odmitnuti = (info.rejected || []).map((a) => (typeof a === 'string' ? a : (a && a.address) || '')).filter(Boolean);
  if (odmitnuti.length) vysledek.odmitnuti = odmitnuti;
  if (n.kopieOdeslane) {
    // e-mail uz odesel; kdyz se kopie neulozi, je to jen poznamka k vysledku
    try {
      const kopieZpravy = new MailComposer({ ...zprava, messageId: info.messageId }).compile();
      kopieZpravy.keepBcc = true;
      vysledek.odeslanoDo = await ulozDoOdeslanych(u, await kopieZpravy.build());
    } catch (e) { vysledek.kopieChyba = e.message; }
  }
  return vysledek;
}

module.exports = { init, ucetOk, verejneNastaveni, ulozNastaveni, stahnout, ulozit, odeslat, ulozDoOdeslanych, nahled, nahledZeSlozky, bezpecnyNazev, oznacStazene, datumZpravy };
