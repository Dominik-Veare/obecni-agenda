// opravy z analyzy verze 1.18.0: datovka jen na pokyn, zamceni PINem pro vsechny sluzby, zpravy ve vlastnim souboru,
// dve okna nad stejnymi daty, zalohy po castech a v cloudu sifrovane, hledani schranky, web obce bez odpovedi, sazby 2027
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const zlib = require('zlib');
const crypto = require('crypto');
const { S, PORT_CIZI, ADRESA_CIZI, cekej, pozadavek, spustServer, zastavServer, novaData, vychozi, data, stavNaDisku, ok, rovno, stranka, zalozka, ulozeno, prekresleno, hlavni } = require('./spolecne');

const cti = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const posli = (cesta, body, headers = {}) => pozadavek(cesta, { method: 'POST', body, headers });
const uloz = (d, headers = {}) => pozadavek('/api/data', { method: 'PUT', body: JSON.stringify(d, null, 2), headers });
const zprava = (id, stav = 'nova') => ({ mid: id, id, od: 'Úřad', predmet: `Zpráva ${id} s háčkem ř`, datum: '2026-12-01T08:00:00.000Z', stav, zaznam: null });
const seZpravami = () => {
  const d = vychozi();
  d.email = { zpravy: [zprava('e1'), zprava('e2')], smazane: [] };
  d.datovka = { zpravy: [zprava('100')], smazane: [] };
  return d;
};

// ---------- napodobena datova schranka ----------
const isds = { dotazy: [], hledani: '' };
const cizi = http.createServer((req, res) => {
  const casti = [];
  req.on('data', (c) => casti.push(c));
  req.on('end', () => {
    const telo = Buffer.concat(casti).toString('utf8');
    const op = (/<soap:Body><(\w+)/.exec(telo) || [])[1] || '';
    isds.dotazy.push(op);
    const vnitrek = op === 'ISDSSearch3' ? isds.hledani : op === 'GetListOfReceivedMessages' ? '<dmRecords/><dmStatus><dmStatusCode>0000</dmStatusCode></dmStatus>' : '<dmStatus><dmStatusCode>0000</dmStatusCode></dmStatus>';
    res.writeHead(200, { 'Content-Type': 'text/xml; charset=utf-8' });
    res.end(`<?xml version="1.0"?><s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/"><s:Body><${op}Response>${vnitrek}</${op}Response></s:Body></s:Envelope>`);
  });
});

async function castDatovka() {
  console.log('Z46 datova schranka: prihlaseni jen na pokyn, hledani schranky');
  await spustServer(novaData('z46d', vychozi()), { AGENDA_ISDS_ZAKLAD: ADRESA_CIZI });
  await posli('/api/datovka/nastaveni', { user: 'zkouska', heslo: 'zkouska-heslo' });
  let p = await stranka();
  await cekej(3500);
  rovno(isds.dotazy, [], 'po spusteni se aplikace do datove schranky neprihlasi');
  await p.evaluate(() => { db.posta.zaznamy.push({ id: 'zz1', cislo: 1, rok: 2026, predmet: 'x', protokol: [], dokumenty: [{ id: 'dd1', soubory: [], cekaZfo: { id: '555', pokusy: 1 } }] }); dsZfoSamo(); });
  await cekej(300);
  rovno(isds.dotazy, [], 'ani chybejici podepsana zprava se bez volby sama nestahuje');
  await p.evaluate(() => { db.posta.zaznamy.pop(); });
  await zalozka(p, 'posta');
  await p.click('button[data-act=posta-pohled][data-p=adresar]');
  ok(!(await p.isChecked('#posta-ds-auto')), 'volba samostatneho prihlasovani je ve vychozim stavu vypnuta');
  ok(/§ 17 odst\. 3 zákona č\. 300\/2008/.test(await p.textContent('#adr-podpisy')), 'u volby je vysvetleni ucinku doruceni');
  await p.check('#posta-ds-auto');
  await ulozeno(p);
  await p.close();
  p = await stranka();
  for (let i = 0; i < 40 && !isds.dotazy.length; i++) await cekej(100);
  rovno(isds.dotazy.filter((x) => x === 'GetListOfReceivedMessages').length, 1, 'se zapnutou volbou se seznam po spusteni nacte');
  await p.close();

  isds.hledani = '<dbStatus><dbStatusCode>1105</dbStatusCode><dbStatusMessage>Hledání není dostupné</dbStatusMessage></dbStatus>';
  let r = await posli('/api/datovka/hledat', { dotaz: 'Vzorkov' });
  rovno([r.stav, /Hledání není dostupné \(kód 1105\)/.test(r.text)], [502, true], 'chyba hledani schranky se ohlasi a netvari se jako „nic nenalezeno“');
  isds.hledani = '<dbResults><dbResult><dbID>abc1234</dbID><dbName>Obec</dbName><dbICO>00000001</dbICO></dbResult></dbResults><dbStatus><dbStatusCode>0000</dbStatusCode></dbStatus>';
  r = JSON.parse((await posli('/api/datovka/hledat', { dotaz: 'Obec' })).text);
  rovno(r.vysledky.map((x) => [x.id, x.ic]), [['abc1234', '00000001']], 'nalezena schranka se vrati vcetne IC');
  await zastavServer();
}

async function castPin() {
  console.log('Z46 PIN: zamcena aplikace nepusti k zadne sluzbe, omezeni pokusu');
  const D = novaData('z46p', vychozi());
  fs.mkdirSync(path.join(D, 'prilohy', 'dok1'), { recursive: true });
  fs.writeFileSync(path.join(D, 'prilohy', 'dok1', 'a.txt'), 'obsah');
  await spustServer(D);
  await posli('/api/pin/nastavit', { novyPin: '2580' });
  const p = await stranka();
  await p.evaluate(() => { db.obec.telefon = 'TESNE PRED ZAMCENIM'; ulozit(); akce['pin-zamknout'](); });
  await p.waitForSelector('#pin-vstup');
  rovno(stavNaDisku(D).obec.telefon, 'TESNE PRED ZAMCENIM', 'rozepsana zmena se ulozi jeste pred zamcenim');
  const kody = [];
  for (const [c, o] of [['/api/data'], ['/api/data', { method: 'PUT', body: vychozi() }], ['/api/data/stav'], ['/api/priloha?z=dok1&n=a.txt', { method: 'DELETE' }], ['/api/priloha?z=dok1&n=b.txt', { method: 'POST', body: 'x' }],
    ['/api/zaloha/stav'], ['/api/zaloha/obnov', { method: 'POST', body: { nazev: 'x' } }], ['/api/email/nastaveni'], ['/api/datovka/stahnout', { method: 'POST', body: {} }], ['/api/ai/nastaveni'], ['/api/sdileni/stav'], ['/api/webdeska/stav'], ['/api/neco-noveho']]) kody.push((await pozadavek(c, o)).stav);
  rovno([...new Set(kody)], [401], 'data, prilohy, zalohy, posta, AI, sdileni i web obce jsou zamcene');
  ok(fs.existsSync(path.join(D, 'prilohy', 'dok1', 'a.txt')), 'prilohu nejde pri zamceni smazat');
  rovno([(await pozadavek('/api/verze')).stav, (await pozadavek('/api/pin')).stav, (await pozadavek('/')).stav], [200, 200, 200], 'zamykaci obrazovka funguje');
  await cekej(300);
  rovno(p.chyby, [], 'zamceni nevyvola chyby v konzoli');
  await p.fill('#pin-vstup', '2580');
  await p.click('#pin-form button[type=submit]');
  await p.waitForFunction(() => document.querySelector('#pin-zamek').hidden);
  await p.evaluate(() => { db.obec.telefon = 'PO ODEMCENI'; ulozit(); });
  await ulozeno(p);
  rovno(stavNaDisku(D).obec.telefon, 'PO ODEMCENI', 'po odemceni se dal uklada');
  await p.close();
  const stavy = [];
  for (let i = 0; i < 6; i++) stavy.push((await posli('/api/pin/nastavit', { staryPin: '000' + i, novyPin: '' })).stav);
  rovno([stavy, (await posli('/api/pin/overit', { pin: '2580' })).stav, (await posli('/api/pin/nastavit', { staryPin: '2580', novyPin: '' })).stav], [[403, 403, 403, 403, 403, 429], 429, 429],
    'po peti chybach se neoveruje zmena PINu ani odemknuti');
  await zastavServer();
}

async function castUloziste() {
  console.log('Z46 uloziste: zpravy ve vlastnim souboru, starsi verze, poskozeny soubor');
  const D = novaData('z46u', seZpravami()), hlavni_ = path.join(D, 'obec.json'), vedle = path.join(D, 'zpravy.json');
  await spustServer(D);
  rovno((await data()).email.zpravy.length, 2, 'data ze starsi verze (vse v jednom souboru) se nactou');
  let d = await data(); d.obec.telefon = 'A';
  rovno((await uloz(d)).stav, 200, 'ulozeni');
  rovno([fs.readFileSync(hlavni_, 'utf8').includes('Zpráva e1'), cti(vedle).email.length, cti(vedle).datovka.length], [false, 2, 1], 'zpravy jsou v zpravy.json, v obec.json uz ne');
  rovno((await pozadavek('/api/data')).text, JSON.stringify(d, null, 2), 'sluzba vraci presne to, co se ulozilo, i s poradim poli');
  const dnesni = fs.readdirSync(path.join(D, 'zalohy')).find((n) => /^obec-/.test(n));
  rovno(cti(path.join(D, 'zalohy', dnesni)).email.zpravy.length, 2, 'denni kopie obsahuje cely stav vcetne zprav');
  const m1 = fs.statSync(vedle).mtimeMs; await cekej(30);
  d.obec.telefon = 'B'; await uloz(d);
  rovno([fs.statSync(vedle).mtimeMs === m1, stavNaDisku(D).obec.telefon], [true, 'B'], 'drobna zmena evidence soubor se zpravami neprepisuje');

  // starsi verze aplikace nad rozdelenymi daty: zpravy nevidi, stahne je znovu a prida novou
  const st = cti(hlavni_); st.email.zpravy = [zprava('e1'), zprava('e9')]; fs.writeFileSync(hlavni_, JSON.stringify(st, null, 2));
  d.email.zpravy[0].stav = 'zaevidovano'; fs.writeFileSync(vedle, JSON.stringify({ email: d.email.zpravy, datovka: d.datovka.zpravy }));
  rovno((await data()).email.zpravy.map((m) => [m.id, m.stav]), [['e1', 'zaevidovano'], ['e2', 'nova'], ['e9', 'nova']], 'po navratu ke starsi verzi a zpet se zpravy spoji a nic se neztrati');
  // poskozeny soubor se zpravami
  fs.writeFileSync(vedle, '{"email":[{"id"');
  d = await data();
  rovno([d.email.zpravy.some((m) => m.id === 'e2'), d.datovka.zpravy.length, d.obec.telefon], [true, 1, 'B'], 'poskozeny soubor se zpravami se doplni z denni kopie a evidence zustane');
  await uloz(d);
  rovno([cti(vedle).datovka.length, fs.readdirSync(path.join(D, 'zalohy')).filter((n) => n.startsWith('poskozeny-zpravy-')).length], [1, 1], 'poskozeny soubor se odlozi a zapise se novy');
  // nahrazeni celym souborem (rucni obnova zalohy): zpravy.json od predchozich dat se nepouzije
  fs.writeFileSync(hlavni_, JSON.stringify(vychozi(), null, 2));
  rovno(((await data()).email || { zpravy: [] }).zpravy.length, 0, 'k datum nahrazenym celym souborem se stare zpravy neprimichaji');
  d = await data(); await uloz(d);
  ok(!fs.existsSync(vedle), 'soubor se zpravami, ktere v datech nejsou, na disku nezustava');
  await zastavServer();
}

async function castDveOkna() {
  console.log('Z46 dve okna nad stejnymi daty');
  const D = novaData('z46o', vychozi());
  await spustServer(D);
  const a = await stranka(), b = await stranka();
  await cekej(1200);
  const zmen = (p, t) => p.evaluate((x) => { db.obec.telefon = x; ulozit(); }, t);
  await zmen(a, 'OKNO A'); await ulozeno(a);
  await zmen(a, 'OKNO A2'); await ulozeno(a);
  rovno(stavNaDisku(D).obec.telefon, 'OKNO A2', 'jedno okno uklada opakovane bez hlaseni');
  await zmen(b, 'OKNO B');
  await b.waitForSelector('#neulozeno button[data-act=data-ponechat]');
  rovno(stavNaDisku(D).obec.telefon, 'OKNO A2', 'starsi okno praci novejsiho neprepise');
  await b.click('#neulozeno button[data-act=data-ponechat]');
  await ulozeno(b);
  rovno([stavNaDisku(D).obec.telefon, await b.isVisible('#neulozeno')], ['OKNO B', false], 'na vyslovny pokyn se stav z okna ulozi');
  await zmen(a, 'OKNO A3');
  await a.waitForSelector('#neulozeno button[data-act=data-nacist-znovu]');
  await a.click('#neulozeno button[data-act=data-nacist-znovu]');
  await a.waitForFunction(() => typeof db !== 'undefined' && db && db.obec.telefon === 'OKNO B');
  ok(true, 'druha moznost nacte aktualni data');
  const r1 = await pozadavek('/api/data');
  const rev = r1.hlavicky['x-agenda-revize'], h = { 'X-Agenda-Revize': rev, 'X-Agenda-Okno': 'zk' };
  const d = JSON.parse(r1.text); d.obec.telefon = 'X';
  rovno([(await uloz(d, h)).stav, (await uloz(d, h)).stav, (await uloz(d, { ...h, 'X-Agenda-Okno': 'jine' })).stav], [200, 200, 409], 'opakovany zapis tehoz okna po ztracene odpovedi projde, zapis jineho okna ne');
  await a.close(); await b.close();
  await zastavServer();
}

// zaloha tak, jak ji zapisovala verze 1.18.0 (cela v pameti)
function staraZaloha(soubory, heslo) {
  const casti = [];
  for (const [rel, obsah] of soubory) {
    const c = Buffer.from(rel, 'utf8'), h = Buffer.alloc(6); h.writeUInt16BE(c.length, 0); h.writeUInt32BE(obsah.length, 2);
    casti.push(h.subarray(0, 2), c, h.subarray(2), obsah);
  }
  const sul = crypto.randomBytes(16), iv = crypto.randomBytes(12);
  const s = crypto.createCipheriv('aes-256-gcm', crypto.scryptSync(heslo, sul, 32, { N: 32768, r: 8, p: 1, maxmem: 128 * 1024 * 1024 }), iv);
  const t = Buffer.concat([s.update(zlib.gzipSync(Buffer.concat(casti))), s.final()]);
  return Buffer.concat([Buffer.from('MZAL1'), sul, iv, s.getAuthTag(), t]);
}
function ctiStarouVerzi(buf, heslo) {
  const d = crypto.createDecipheriv('aes-256-gcm', crypto.scryptSync(heslo, buf.subarray(5, 21), 32, { N: 32768, r: 8, p: 1, maxmem: 128 * 1024 * 1024 }), buf.subarray(21, 33));
  d.setAuthTag(buf.subarray(33, 49));
  const x = zlib.gunzipSync(Buffer.concat([d.update(buf.subarray(49)), d.final()])), out = {};
  for (let i = 0; i < x.length;) { const dc = x.readUInt16BE(i); i += 2; const n = x.subarray(i, i + dc).toString('utf8'); i += dc; const dl = x.readUInt32BE(i); i += 4; out[n] = x.subarray(i, i + dl); i += dl; }
  return out;
}
async function castZalohy() {
  console.log('Z46 zalohy: po castech, sifrovani jako vychozi, upozorneni na cloud');
  const HESLO = 'heslo pro zkousku 46';
  const D = novaData('z46z', seZpravami()), Z = path.join(S, 'z46-zalohy');
  fs.rmSync(Z, { recursive: true, force: true });
  const velka = crypto.randomBytes(30 * 1024 * 1024);
  fs.mkdirSync(path.join(D, 'prilohy', 'dok1'), { recursive: true });
  fs.writeFileSync(path.join(D, 'prilohy', 'dok1', 'velká příloha.bin'), velka);
  fs.writeFileSync(path.join(D, 'prilohy', 'dok1', 'prázdná.txt'), '');
  await spustServer(D);
  let d = await data(); d.obec.telefon = 'V ZALOZE'; await uloz(d);   // rozdeli zpravy do vlastniho souboru
  ok(JSON.parse((await pozadavek('/api/zaloha/stav')).text).sifrovat, 'nove zalohovani ma sifrovani predem zapnute');
  let r = await posli('/api/zaloha/nastav', { slozka: Z, ponechat: 5 });
  rovno([r.stav, /šifrování záloh zadejte heslo/.test(r.text)], [502, true], 'a chce heslo');
  await posli('/api/zaloha/nastav', { slozka: Z, ponechat: 5, sifrovat: true, heslo: HESLO });
  const beh = posli('/api/zaloha/proved', {});
  await cekej(150);
  const t0 = Date.now(); await pozadavek('/api/verze'); const odezva = Date.now() - t0;
  const druha = await posli('/api/zaloha/proved', {});
  r = await beh;
  const v = JSON.parse(r.text);
  ok(odezva < 250, 'aplikace behem zalohovani odpovida', odezva + ' ms');
  rovno([druha.stav, /už právě probíhá/.test(druha.text)], [502, true], 'dve zalohy najednou nebezi');
  const uvnitr = ctiStarouVerzi(fs.readFileSync(path.join(Z, v.nazev)), HESLO);
  rovno([Object.keys(uvnitr).sort(), v.souboru, uvnitr['prilohy/dok1/velká příloha.bin'].equals(velka), JSON.parse(uvnitr['obec.json']).email.zpravy.length],
    [['obec.json', 'prilohy/dok1/prázdná.txt', 'prilohy/dok1/velká příloha.bin'], 3, true, 2], 'zalohu precte i verze 1.18.0 a je v ni cely stav vcetne zprav');
  ok(/Nastavení > Sdílení a zálohy/.test(fs.readFileSync(path.join(Z, 'Jak-obnovit.txt'), 'utf8')), 'navod k obnove vede do spravneho mista');
  d.obec.telefon = 'PO ZALOZE'; d.email.zpravy = [zprava('e7')]; await uloz(d);
  rovno((await posli('/api/zaloha/obnov', { nazev: v.nazev, heslo: 'spatne heslo 000' })).text, 'Heslo k záloze nesouhlasí, nebo je soubor poškozený.', 'spatne heslo se pozna');
  rovno((await data()).obec.telefon, 'PO ZALOZE', 'a data se nezmeni');
  const poskozena = fs.readFileSync(path.join(Z, v.nazev)); poskozena[poskozena.length - 100] ^= 1;
  fs.writeFileSync(path.join(Z, 'Ukazkova-zaloha-2020-01-01_000000.mzal'), poskozena);
  rovno((await posli('/api/zaloha/obnov', { nazev: 'Ukazkova-zaloha-2020-01-01_000000.mzal' })).stav, 502, 'poskozena zaloha se neobnovi');
  rovno((await posli('/api/zaloha/obnov', { nazev: v.nazev })).stav, 200, 'obnova ze zalohy');
  d = await data();
  rovno([d.obec.telefon, d.email.zpravy.map((m) => m.id), fs.readFileSync(path.join(D, 'prilohy', 'dok1', 'velká příloha.bin')).equals(velka)], ['V ZALOZE', ['e1', 'e2'], true], 'obnovi data, zpravy i prilohy');
  const jina = vychozi(); jina.obec.telefon = 'ZE STARE VERZE';
  fs.writeFileSync(path.join(Z, 'Ukazkova-zaloha-2020-01-02_000000.mzal'), staraZaloha([['obec.json', Buffer.from(JSON.stringify(jina))], ['prilohy/x/y.txt', Buffer.from('ahoj')]], HESLO));
  await posli('/api/zaloha/obnov', { nazev: 'Ukazkova-zaloha-2020-01-02_000000.mzal' });
  rovno([(await data()).obec.telefon, fs.readFileSync(path.join(D, 'prilohy', 'x', 'y.txt'), 'utf8')], ['ZE STARE VERZE', 'ahoj'], 'zaloha z verze 1.18.0 jde obnovit');
  fs.writeFileSync(path.join(Z, 'Ukazkova-zaloha-2020-01-03_000000.mzal'), staraZaloha([['obec.json', Buffer.from('{}')], ['../../unik.txt', Buffer.from('x')]], HESLO));
  r = await posli('/api/zaloha/obnov', { nazev: 'Ukazkova-zaloha-2020-01-03_000000.mzal' });
  rovno([r.text, fs.readdirSync(os.tmpdir()).filter((n) => n.startsWith('obecni-agenda-obnova-'))], ['Záloha obsahuje neplatnou cestu.', []], 'soubor mimo slozku se z archivu nezapise a docasna slozka nezustane');

  const cloud = path.join(S, 'z46-cloud', 'OneDrive - Obec', 'Zalohy');
  await posli('/api/zaloha/nastav', { slozka: cloud, ponechat: 5, sifrovat: false });
  await posli('/api/zaloha/proved', {});
  const p = await stranka();
  await p.waitForFunction(() => document.querySelector('#app').textContent.includes('Zálohy v cloudu nejsou šifrované'));
  ok(true, 'na nesifrovane zalohy v cloudu upozorni Prehled');
  await p.close();
  await zastavServer();
}

async function castSazbyAi() {
  console.log('Z46 sazby odmen pro rok 2027 a potvrzeni pred odeslanim zpravy do AI');
  const d = seZpravami();
  d.odmeny = { usneseni: '', clenove: {}, sazby: { 2026: { spZam: 7.1, zpZam: 4.5, spObec: 24.8, zpObec: 9, dan: 15, sleva: 2570, limit: 4500 }, 2027: { sleva: 2570, limit: 4500 } }, vyplaty: [] };
  await spustServer(novaData('z46a', d));
  const p = await stranka();
  rovno(await p.evaluate(() => [2024, 2025, 2026, 2027, 2028].map((r) => sazbyRoku(r).limit)), [4000, 4500, 4500, 5000, 5000], 'hranice rozhodneho prijmu podle roku, i kdyz ji drivejsi verze ulozila z roku 2026');
  rovno(await p.evaluate(() => { const n = { sp: false, zp: true, prohlaseni: false }; return [2026, 2027].map((r) => { const v = vypocetOdmeny(4700, n, sazbyRoku(r)); return [v.spZam > 0, v.danDruh]; }); }), [[true, 'záloha'], [false, 'srážková daň']], 'odmena 4 700 Kc: v roce 2026 s pojistnym, v roce 2027 bez nej a se srazkovou dani');
  rovno(await p.evaluate(() => { db.odmeny.sazby[2027].limit = 4500; doplnitData(); return sazbyRoku(2027).limit; }), 4500, 'pozdejsi rucni zmenu uzivatele aplikace neopravuje');
  // AI shrnuti: bez souhlasu nic neodejde
  const volani = [];
  await p.route('**/api/ai/zapis', (r) => { volani.push(r.request().postDataJSON()); r.fulfill({ status: 200, contentType: 'application/json', body: '{"shrnuti":"ok"}' }); });
  const shrn = () => p.evaluate(() => {
    aiNast = { maKlic: true };
    const m = db.email.zpravy[0], klic = `em:${m.mid}`;
    cteckaCache.set(klicCtecky(ucetPodleKodu('em'), m), { data: { text: 'Text zprávy' } });
    akce['zp-ai-shrnout']({ klic });
  });
  p.prijmout = false; await shrn(); await cekej(200);
  rovno([volani.length, /Google Gemini/.test(p.dialogy.at(-1)?.text || ''), /odesílatel, předmět a text/.test(p.dialogy.at(-1)?.text || '')], [0, true, true], 'pred shrnutim se aplikace zepta a rekne, co odejde; bez souhlasu nic neodesle');
  p.prijmout = true; await shrn(); await cekej(300);
  rovno(volani.length, 1, 'po souhlasu se zprava odesle');
  await prekresleno(p);
  await p.close();
  await zastavServer();
}

hlavni(async () => {
  await new Promise((r) => cizi.listen(PORT_CIZI, '127.0.0.1', r));
  try {
    await castDatovka();
    await castPin();
    await castUloziste();
    await castDveOkna();
    await castZalohy();
    await castSazbyAi();
  } finally { cizi.closeAllConnections(); cizi.close(); }
});
