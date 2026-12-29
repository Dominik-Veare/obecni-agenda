// Napojeni na datovou schranku obce pres webove sluzby ISDS (prihlaseni jmenem a heslem).
// Cteni: seznam prijatych zprav a jejich stazeni. Odeslani datove zpravy jen po potvrzeni uzivatelem v pruvodci
// vypravenim. Nic se nemaze. Pozor: uz samo prihlaseni opravnene osoby do schranky ma pravni ucinky doruceni
// dodanych zprav (§ 17 odst. 3 zakona c. 300/2008 Sb.), i kdyz probehne z teto aplikace.
// Heslo se uklada sifrovane pres Windows (Electron safeStorage), mimo datovy soubor.
const fs = require('fs');
const path = require('path');
const { XMLParser } = require('fast-xml-parser');
const demo = require('./demo');
const { bezpecnyNazev, oznacStazene } = require('./email');

let safeStorage = null;
try { if (process.versions.electron) safeStorage = require('electron').safeStorage; } catch (e) { /* bezi mimo Electron */ }

const NS = 'http://isds.czechpoint.cz/v20';
// htmlEntities: i ciselne zapsane znaky (&#345;) v nazvech a predmetech se prevedou na pismena
const parser = new XMLParser({ removeNSPrefix: true, ignoreAttributes: false, attributeNamePrefix: '@', parseTagValue: false, htmlEntities: true, isArray: (n) => ['dmRecord', 'dmFile', 'dbResult'].includes(n) });

let CFG, TAJNE;
let hesloVPameti = null;

function init(dataDir) {
  CFG = path.join(dataDir, 'datovka.json');
  TAJNE = path.join(dataDir, 'datovka-heslo.bin');
}

const sifrovani = () => !!(safeStorage && safeStorage.isEncryptionAvailable());

function nastaveni() {
  let n = {};
  try { n = JSON.parse(fs.readFileSync(CFG, 'utf8')); } catch (e) { /* zatim nenastaveno */ }
  return { user: '', test: false, demo: false, ...n };
}

function heslo() {
  if (hesloVPameti) return hesloVPameti;
  if (sifrovani() && fs.existsSync(TAJNE)) {
    try { hesloVPameti = safeStorage.decryptString(fs.readFileSync(TAJNE)); } catch (e) { /* jiny uzivatel Windows */ }
  }
  return hesloVPameti;
}

const verejneNastaveni = () => ({ ...nastaveni(), maHeslo: !!heslo(), sifrovani: sifrovani() });

function ulozNastaveni(n) {
  fs.writeFileSync(CFG, JSON.stringify({ user: String(n.user || '').trim(), test: !!n.test, demo: !!n.demo }, null, 2), 'utf8');
  // odpojeni schranky: heslo pryc z pameti i z disku
  if (n.smazatHeslo) { hesloVPameti = null; fs.rmSync(TAJNE, { force: true }); }
  if (n.heslo) {
    hesloVPameti = String(n.heslo);
    if (sifrovani()) fs.writeFileSync(TAJNE, safeStorage.encryptString(hesloVPameti));
  }
  return verejneNastaveni();
}

// hodnota elementu jako text (prazdny nebo xsi:nil element vraci '')
const txt = (v) => (v == null ? '' : typeof v === 'object' ? String(v['#text'] ?? '') : String(v));
const esc = (v) => String(v).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

// sluzba: 'dx' (informace o zpravach) nebo 'dz' (operace se zpravami)
async function volani(sluzba, operace, teloXml) {
  const n = nastaveni();
  const pass = heslo();
  if (!n.user || !pass) throw new Error('Datová schránka není nastavená. Vyplňte uživatelské jméno a heslo.');
  // AGENDA_ISDS_ZAKLAD slouzi jen pro zkouseni proti napodobenemu serveru
  const zaklad = process.env.AGENDA_ISDS_ZAKLAD || `https://ws1.${n.test ? 'czebox.cz' : 'mojedatovaschranka.cz'}`;
  const xml = `<?xml version="1.0" encoding="utf-8"?><soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><soap:Body><${operace} xmlns="${NS}">${teloXml}</${operace}></soap:Body></soap:Envelope>`;
  let r, odpoved;
  const signal = AbortSignal.timeout(+process.env.AGENDA_ISDS_LIMIT || 180000);
  // Odeslani se nesmi po chybe spojeni opakovat naslepo: pozadavek mohl dojit a zprava odejit, jen se nevratila odpoved.
  const neznamyVysledek = ' Není jisté, jestli zpráva odešla. Než ji pošlete znovu, ověřte na portálu mojedatovaschranka.cz ve složce Odeslané zprávy, jestli tam už není.';
  const selhalo = () => new Error((signal.aborted ? 'Systém datových schránek neodpověděl včas.' : 'Se systémem datových schránek se nepodařilo spojit. Zkontrolujte připojení k internetu.')
    + (operace === 'CreateMessage' ? neznamyVysledek : signal.aborted ? ' Zkuste to za chvíli.' : ''));
  try {
    r = await fetch(`${zaklad}/DS/${sluzba}`, {
      method: 'POST',
      headers: { 'Content-Type': 'text/xml; charset=utf-8', SOAPAction: '""', Authorization: 'Basic ' + Buffer.from(`${n.user}:${pass}`).toString('base64') },
      body: xml, signal,
    });
  } catch (e) {
    throw selhalo();
  }
  if (r.status === 401) throw new Error('Přihlášení bylo odmítnuto. Zkontrolujte jméno a heslo (heslo mohlo vypršet). Pokus neopakujte naslepo, opakované chyby mohou přístup dočasně zablokovat.');
  // casovy limit plati i pro cteni odpovedi (velke prilohy)
  try { odpoved = await r.text(); } catch (e) { throw selhalo(); }
  const telo = parser.parse(odpoved)?.Envelope?.Body;
  if (telo?.Fault) throw new Error('Datové schránky vrátily chybu: ' + txt(telo.Fault.faultstring));
  const odp = telo?.[`${operace}Response`];
  if (odp === undefined) throw new Error(`Neočekávaná odpověď systému datových schránek (HTTP ${r.status}).`);
  const kod = txt(odp?.dmStatus?.dmStatusCode);
  if (kod && kod !== '0000') throw new Error(`${txt(odp.dmStatus.dmStatusMessage)} (kód ${kod})`);
  // sluzby hledani schranek hlasi vysledek ve vlastnim stavu (dbStatus)
  const kodHledani = txt(odp?.dbStatus?.dbStatusCode);
  if (kodHledani && kodHledani !== '0000' && !odp.dbResults?.dbResult) {
    const e = new Error(`${txt(odp.dbStatus.dbStatusMessage) || 'Hledání datové schránky se nepovedlo'} (kód ${kodHledani})`);
    e.kod = kodHledani;
    throw e;
  }
  return odp || {};
}

const cas = (v) => { const t = txt(v); const d = t ? new Date(t) : null; return d && !isNaN(d) ? d.toISOString() : ''; };

// Seznam prijatych zprav dodanych za poslednich `dni` dni. Starsi nez 90 dni uz ve schrance nebyvaji.
async function stahnout(dni) {
  if (nastaveni().demo) return demo.datovky(Math.min(+dni || 30, 90));
  const od = new Date(Date.now() - Math.min(+dni || 30, 90) * 86400000);
  const odp = await volani('dx', 'GetListOfReceivedMessages',
    `<dmFromTime>${od.toISOString()}</dmFromTime><dmToTime>${new Date(Date.now() + 86400000).toISOString()}</dmToTime>` +
    '<dmRecipientOrgUnitNum xsi:nil="true"/><dmStatusFilter>-1</dmStatusFilter><dmOffset>1</dmOffset><dmLimit>1000</dmLimit>');
  return (odp.dmRecords?.dmRecord || []).map((z) => ({
    id: txt(z.dmID), schranka: txt(z.dbIDSender), datum: cas(z.dmDeliveryTime) || cas(z.dmAcceptanceTime) || new Date().toISOString(), od: txt(z.dmSender), adresa: txt(z.dmSenderAddress),
    predmet: txt(z.dmAnnotation) || '(bez předmětu)', cj: txt(z.dmSenderRefNumber), znacka: txt(z.dmSenderIdent), velikost: txt(z.dmAttachmentSize),
  })).filter((z) => z.id);
}

const jeChybaRazitka = (e) => /\(kód 0005\)|časové razítko/i.test(String(e?.message || e || ''));
const pockej = (ms) => new Promise((r) => setTimeout(r, ms));

function zapisSoubor(slozka, nazev, obsah) {
  fs.mkdirSync(slozka, { recursive: true });
  let cil = path.join(slozka, nazev), i = 2;
  const { name, ext } = path.parse(nazev);
  while (fs.existsSync(cil)) cil = path.join(slozka, `${name} (${i++})${ext}`);
  fs.writeFileSync(cil, obsah);
  oznacStazene(cil);
  return path.basename(cil);
}

// Stahne samostatne podepsanou zpravu (.zfo) — pouziva se pro dodatecne doplneni po docasne chybe 0005.
async function stahnoutZfo(id, slozka) {
  if (nastaveni().demo) {
    fs.mkdirSync(slozka, { recursive: true });
    const nazev = `DZ_${id}.zfo`;
    const cil = path.join(slozka, nazev);
    if (!fs.existsSync(cil)) { fs.writeFileSync(cil, `Ukázková podepsaná datová zpráva ID ${id}\n`, 'utf8'); oznacStazene(cil); }
    return { soubor: nazev };
  }
  const nazev = `DZ_${id}.zfo`;
  if (fs.existsSync(path.join(slozka, nazev))) return { soubor: nazev };
  const podepsana = await volani('dz', 'SignedMessageDownload', `<dmID>${esc(id)}</dmID>`);
  const zfo = txt(podepsana.dmSignature);
  if (!zfo) throw new Error('Podepsanou zprávu (.zfo) se nepodařilo stáhnout, ve schránce už nejspíš není.');
  return { soubor: zapisSoubor(slozka, nazev, Buffer.from(zfo, 'base64')) };
}

// Stahne podepsanou zpravu (.zfo, lze otevrit v aplikaci Datovka nebo na portalu) a jednotlive prilohy.
// Pri docasne chybe casoveho razitka ISDS (kod 0005) zkusi jednou znovu; kdyz selze i podruhe,
// stahne aspon jednotlive prilohy a oznaci zpravu k dodatecnemu dostazeni .zfo na pozadi.
async function ulozit(id, slozka) {
  if (nastaveni().demo) return demo.ulozDatovku(id, slozka);
  const dmId = `<dmID>${esc(id)}</dmID>`;
  fs.mkdirSync(slozka, { recursive: true });
  const soubory = [];
  const zapis = (nazev, obsah) => { soubory.push(zapisSoubor(slozka, nazev, obsah)); };
  let cekaZfo = false, zfoChyba = '';
  const stahniPodepsanou = async () => {
    const podepsana = await volani('dz', 'SignedMessageDownload', dmId);
    const zfo = txt(podepsana.dmSignature);
    if (!zfo) throw new Error('Zprávu se nepodařilo stáhnout, ve schránce už nejspíš není.');
    zapis(`DZ_${id}.zfo`, Buffer.from(zfo, 'base64'));
  };
  try {
    await stahniPodepsanou();
  } catch (e) {
    if (!jeChybaRazitka(e)) throw e;
    const pauza = process.env.AGENDA_ISDS_PAUZA !== undefined ? +process.env.AGENDA_ISDS_PAUZA : 1500;
    if (pauza > 0) await pockej(pauza);
    try {
      await stahniPodepsanou();
    } catch (e2) {
      if (!jeChybaRazitka(e2)) throw e2;
      cekaZfo = true;
      zfoChyba = e2.message;
    }
  }
  let upozorneni = '';
  try {
    const zprava = await volani('dz', 'MessageDownload', dmId);
    const prilohy = zprava.dmReturnedMessage?.dmDm?.dmFiles?.dmFile || [];
    prilohy.forEach((f, i) => { const obsah = txt(f.dmEncodedContent); if (obsah) zapis(bezpecnyNazev(f['@dmFileDescr'], `priloha-${i + 1}`), Buffer.from(obsah, 'base64')); });
  } catch (e) {
    if (cekaZfo) {
      upozorneni = `Spis byl založen, ale kvůli chybě ISDS (${zfoChyba}) se nepodařilo stáhnout .zfo ani přílohy (${e.message}). Soubor .zfo se doplní při dalším načtení datových zpráv.`;
    } else {
      upozorneni = 'Uložena je podepsaná zpráva (.zfo), jednotlivé přílohy se rozbalit nepodařilo: ' + e.message;
    }
  }
  if (cekaZfo && !upozorneni) {
    upozorneni = 'Spis byl založen s přílohami, ale podepsanou zprávu (.zfo) se kvůli výpadku časového razítka ISDS (kód 0005) nepodařilo stáhnout. Doplní se při dalším načtení datových zpráv, nebo tlačítkem u dokumentu ve spisu.';
  }
  return { soubory, upozorneni, cekaZfo };
}

// Obsah datove zpravy pro cteni pred zaevidovanim: udaje obalky a dokumenty ulozene do docasne slozky nahledu.
async function nahled({ id }, cache) {
  if (nastaveni().demo) return demo.nahledDatovky(id, cache);
  const odp = await volani('dz', 'MessageDownload', `<dmID>${esc(id)}</dmID>`);
  const zprava = odp.dmReturnedMessage || {};
  const o = zprava.dmDm || {};
  fs.rmSync(cache, { recursive: true, force: true });
  fs.mkdirSync(cache, { recursive: true });
  const pouzite = new Set();
  (o.dmFiles?.dmFile || []).forEach((f, i) => {
    const obsah = txt(f.dmEncodedContent);
    if (!obsah) return;
    let nazev = bezpecnyNazev(f['@dmFileDescr'], `priloha-${i + 1}`), n = 2;
    const { name, ext } = path.parse(nazev);
    // bez ohledu na velikost pismen: ve Windows by se „Rozhodnuti.pdf“ a „rozhodnuti.PDF“ prepsaly navzajem
    while (pouzite.has(nazev.toLowerCase())) nazev = `${name} (${n++})${ext}`;
    pouzite.add(nazev.toLowerCase());
    fs.writeFileSync(path.join(cache, nazev), Buffer.from(obsah, 'base64'));
    oznacStazene(path.join(cache, nazev));
  });
  return { k: 'n', slozka: path.basename(cache), html: '', text: '',
    obalka: { od: txt(o.dmSender), adresa: txt(o.dmSenderAddress), schranka: txt(o.dbIDSender), komu: txt(o.dmRecipient), kRukam: txt(o.dmToHands), predmet: txt(o.dmAnnotation),
      cj: txt(o.dmSenderRefNumber), znacka: txt(o.dmSenderIdent), naseCj: txt(o.dmRecipientRefNumber), dodano: cas(zprava.dmDeliveryTime), doruceno: cas(zprava.dmAcceptanceTime) },
    prilohy: fs.readdirSync(cache).map((n) => ({ nazev: n, velikost: fs.statSync(path.join(cache, n)).size })) };
}

const MIME = { '.pdf': 'application/pdf', '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', '.doc': 'application/msword', '.odt': 'application/vnd.oasis.opendocument.text',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.txt': 'text/plain', '.zfo': 'application/vnd.software602.filler.form-xml-zip', '.xml': 'application/xml' };

// Odeslani datove zpravy (CreateMessage). Vola se az po potvrzeni uzivatelem v pruvodci vypravenim.
// Poradi elementu obalky odpovida schematu ISDS (gMessageEnvelopeSub).
async function odeslat({ schranka, predmet, kCj, naseCj, prilohy }) {
  if (!/^[a-z0-9]{7}$/i.test(schranka || '')) throw new Error('ID datové schránky adresáta má mít 7 znaků.');
  if (!prilohy || !prilohy.length) throw new Error('Datová zpráva musí obsahovat aspoň jeden dokument.');
  if (!String(predmet || '').trim()) throw new Error('Vyplňte věc zprávy.');
  if (nastaveni().demo) return { id: '9' + String(Date.now()).slice(-9), ukazka: true };
  const nil = (n) => `<${n} xsi:nil="true"/>`;
  const el = (n, v) => (String(v || '').trim() ? `<${n}>${esc(String(v).trim())}</${n}>` : nil(n));
  const obalka = nil('dmSenderOrgUnit') + nil('dmSenderOrgUnitNum') + `<dbIDRecipient>${esc(schranka)}</dbIDRecipient>` + nil('dmRecipientOrgUnit') + nil('dmRecipientOrgUnitNum') + nil('dmToHands') +
    el('dmAnnotation', String(predmet).slice(0, 255)) + el('dmRecipientRefNumber', String(kCj || '').slice(0, 50)) + el('dmSenderRefNumber', String(naseCj || '').slice(0, 50)) + nil('dmRecipientIdent') + nil('dmSenderIdent') +
    nil('dmLegalTitleLaw') + nil('dmLegalTitleYear') + nil('dmLegalTitleSect') + nil('dmLegalTitlePar') + nil('dmLegalTitlePoint') + '<dmPersonalDelivery>false</dmPersonalDelivery><dmAllowSubstDelivery>true</dmAllowSubstDelivery>';
  const soubory = prilohy.map((p, i) => `<dmFile dmMimeType="${MIME[path.extname(p.nazev).toLowerCase()] || 'application/octet-stream'}" dmFileMetaType="${i === 0 ? 'main' : 'enclosure'}" dmFileDescr="${esc(p.nazev).replace(/"/g, '&quot;')}"><dmEncodedContent>${fs.readFileSync(p.cesta).toString('base64')}</dmEncodedContent></dmFile>`).join('');
  const odp = await volani('dz', 'CreateMessage', `<dmEnvelope>${obalka}</dmEnvelope><dmFiles>${soubory}</dmFiles>`);
  const id = txt(odp.dmID);
  if (!id) throw new Error('Systém datových schránek nevrátil číslo zprávy, odeslání není potvrzené.');
  return { id };
}

const STAVY_ISDS = {
  1: 'podána',
  2: 'opatřena časovým razítkem',
  3: 'neprošla antivirovou kontrolou',
  4: 'dodána do schránky',
  5: 'doručena fikcí (10 dnů)',
  6: 'doručena přihlášením',
  7: 'přečtena',
  8: 'nedoručitelná',
  9: 'smazána',
  10: 'v trezoru',
};

// Seznam odeslanych datovych zprav za poslednich `dni` dni (GetListOfSentMessages).
async function stahnoutOdeslane(dni) {
  if (nastaveni().demo) {
    return [{
      id: '8800112233', schranka: 'uk00104', komu: 'Krajský úřad Středočeského kraje',
      datum: new Date(Date.now() - 3 * 86400000).toISOString(), doruceno: new Date(Date.now() - 2 * 86400000).toISOString(),
      predmet: 'Ukázka odeslané datové zprávy', stav: 6, stavText: STAVY_ISDS[6], demo: true,
    }];
  }
  const od = new Date(Date.now() - Math.min(+dni || 90, 90) * 86400000);
  const odp = await volani('dx', 'GetListOfSentMessages',
    `<dmFromTime>${od.toISOString()}</dmFromTime><dmToTime>${new Date(Date.now() + 86400000).toISOString()}</dmToTime>` +
    '<dmSenderOrgUnitNum xsi:nil="true"/><dmStatusFilter>-1</dmStatusFilter><dmOffset>1</dmOffset><dmLimit>1000</dmLimit>');
  return (odp.dmRecords?.dmRecord || []).map((z) => {
    const stav = +txt(z.dmMessageStatus) || 0;
    return {
      id: txt(z.dmID), schranka: txt(z.dbIDRecipient), komu: txt(z.dmRecipient),
      datum: cas(z.dmDeliveryTime) || cas(z.dmAcceptanceTime) || new Date().toISOString(),
      doruceno: cas(z.dmAcceptanceTime), predmet: txt(z.dmAnnotation) || '(bez předmětu)',
      stav, stavText: STAVY_ISDS[stav] || (stav ? `stav ${stav}` : ''),
    };
  }).filter((z) => z.id);
}

// Overeni stavu doruceni odeslane datove zpravy (GetDeliveryInfo + volitelne ulozeni podepsane dorucenky .zfo).
async function dorucenka(id, slozka) {
  if (nastaveni().demo) {
    const res = { id: String(id), stav: 6, stavText: STAVY_ISDS[6], dodano: new Date(Date.now() - 86400000).toISOString(), doruceno: new Date().toISOString(), ukazka: true };
    if (slozka) res.soubor = zapisSoubor(slozka, `Dorucenka-${id}.zfo`, Buffer.from('UKAZKA DORUCENKY ISDS', 'utf8'));
    return res;
  }
  const odp = await volani('dx', 'GetDeliveryInfo', `<dmID>${esc(id)}</dmID>`);
  const del = odp.dmDelivery || {};
  const stav = +txt(del.dmMessageStatus) || 0;
  const res = {
    id: String(id), stav, stavText: STAVY_ISDS[stav] || (stav ? `stav ${stav}` : 'neznámý stav'),
    dodano: cas(del.dmDeliveryTime), doruceno: cas(del.dmAcceptanceTime),
  };
  if (slozka) {
    try {
      const sig = await volani('dx', 'GetSignedDeliveryInfo', `<dmID>${esc(id)}</dmID>`);
      const b64 = txt(sig.dmSignature);
      if (b64) res.soubor = zapisSoubor(slozka, `Dorucenka-${id}.zfo`, Buffer.from(b64, 'base64'));
    } catch (e) { /* podepsana dorucenka nemusi byt docasne dostupna (napr. 0005) */ }
  }
  return res;
}

// Vyhledani datove schranky podle nazvu, ICO nebo obce (ISDS sluzba df, ISDSSearch3).
async function vyhledatSchranku(dotaz) {
  const q = String(dotaz || '').trim();
  if (q.length < 2) throw new Error('Zadejte alespoň 2 znaky (název úřadu, firmy, obce nebo IČO).');
  if (nastaveni().demo) {
    const ukazky = [
      { id: 'uk00104', nazev: 'Krajský úřad Středočeského kraje', adresa: 'Zborovská 81/11, Praha 5', typ: 'OVM', ic: '70891095' },
      { id: 'k6qb29r', nazev: 'Město Vzorkov', adresa: 'Náměstí 1, 123 01 Vzorkov', typ: 'OVM', ic: '00000002' },
      { id: 'd7m2abc', nazev: 'Finanční úřad pro Středočeský kraj', adresa: 'Krátká 3, Vzorkov', typ: 'OVM', ic: '00000003' },
    ];
    const ql = q.toLowerCase();
    return { vysledky: ukazky.filter((x) => `${x.id} ${x.nazev} ${x.adresa} ${x.ic}`.toLowerCase().includes(ql)), ukazka: true };
  }
  let odp;
  try {
    odp = await volani('df', 'ISDSSearch3',
      `<searchText>${esc(q)}</searchText><searchType>GENERAL</searchType><searchScope>ALL</searchScope><page>0</page><pageSize>20</pageSize><highlighting>false</highlighting>`);
  } catch (e) {
    if (e.kod === '0002') return { vysledky: [] };   // podmince neodpovida zadna schranka
    throw e;
  }
  const pol = odp.dbResults?.dbResult || [];
  return {
    vysledky: pol.map((x) => ({
      id: txt(x.dbID), nazev: txt(x.dbName), adresa: txt(x.dbAddress), typ: txt(x.dbType), ic: txt(x.dbICO) || txt(x.dbIC),
    })).filter((x) => x.id),
  };
}

module.exports = { init, verejneNastaveni, ulozNastaveni, stahnout, stahnoutOdeslane, dorucenka, vyhledatSchranku, ulozit, stahnoutZfo, odeslat, nahled };
