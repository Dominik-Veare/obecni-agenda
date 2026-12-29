// Spolecne pomucky zkousek: zkusebni sluzba nad vlastni slozkou dat, prohlizec, okno aplikace, vyhodnoceni.
// Zkousky nikdy nesahaji na data aplikace: vsechno vznika v docasne slozce a bezi na vlastnich portech.
const { spawn, spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const net = require('net');

const REPO = path.resolve(__dirname, '..');
// pracovni slozka zkousek (zkusebni data, profily okna, zkusebni zalohy); pred kazdou zkouskou se jeji cast smaze
const S = path.resolve(process.env.ZK_SLOZKA || path.join(os.tmpdir(), 'obecni-agenda-zkousky'));
// Zkousky pracuji s daty obce Ukazkova v podobe, v jake je zakladaly verze do 1.21: hlidaji tak i to, ze stavajici data funguji dal.
// Neutralni vychozi data nove obce (vychozi-data.json) overuje z58.
const DATA_OBCE = path.join(__dirname, 'data-obce.json');
// a k tem datum patri i mistni profil se smyslenou obci (profil.js); dedi ho sluzba i okno
process.env.AGENDA_PROFIL = path.join(__dirname, 'profil');
// porty zkousek jsou zamerne jine nez ostra aplikace (4780) a vyvojova verze (4781)
const PORT = +process.env.ZK_PORT || 4791;             // sluzba spustena primo (zkousky v prohlizeci)
const PORT_OKNA = +process.env.ZK_PORT_OKNA || 4792;   // sluzba v okne aplikace
const PORT_CIZI = +process.env.ZK_PORT_CIZI || 4790;   // napodobena cizi sluzba (AI, cizi stranka)
const PORT_SMTP = +process.env.ZK_PORT_SMTP || 2525;   // napodobeny server odchozi posty
const PORT_VYVOJ = 4781;                               // pevny port vyvojove verze aplikace
for (const p of [PORT, PORT_OKNA, PORT_CIZI, PORT_SMTP]) {
  if (p === 4780 || p === PORT_VYVOJ) { console.error('Zkoušky nesmějí běžet na portech aplikace (4780 a 4781).'); process.exit(3); }
}
const ADRESA = `http://127.0.0.1:${PORT}`;
const ADRESA_OKNA = `http://127.0.0.1:${PORT_OKNA}`;
const ADRESA_CIZI = `http://127.0.0.1:${PORT_CIZI}`;
const cekej = (ms) => new Promise((r) => setTimeout(r, ms));

function playwright() {
  try { return require('playwright'); } catch (e) {
    if (e.code !== 'MODULE_NOT_FOUND') throw e;
    console.error('Chybí Playwright, kterým zkoušky ovládají prohlížeč a okno aplikace. Nainstalujte ho bez zápisu do package.json:\n  npm install --no-save playwright\n  npx playwright install chromium');
    process.exit(3);
  }
}

// je port na tomto pocitaci volny? (zkouska se nesmi omylem pripojit k jine bezici kopii aplikace)
const portVolny = (port, host = '127.0.0.1') => new Promise((vysledek) => {
  const s = net.createServer();
  s.once('error', () => vysledek(false));
  s.listen(port, host, () => s.close(() => vysledek(true)));
});
async function chciVolnyPort(port) {
  for (let i = 0; i < 20; i++) { if (await portVolny(port)) return; await cekej(150); }
  throw new Error(`Port ${port} je obsazený. Zkouška se nespustí, aby se nepřipojila k jiné běžící kopii aplikace.`);
}

let server = null;
const logServeru = [];
function pozadavek(cesta, { method = 'GET', body, headers = {} } = {}) {
  return new Promise((ok, chyba) => {
    const r = http.request(ADRESA + cesta, { method, headers: { ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...headers } }, (res) => {
      const casti = [];
      res.on('data', (c) => casti.push(c));
      res.on('end', () => ok({ stav: res.statusCode, text: Buffer.concat(casti).toString('utf8'), hlavicky: res.headers }));
    });
    r.on('error', chyba);
    if (body !== undefined) r.write(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
    r.end();
  });
}
async function zastavServer() {
  if (!server) return;
  const s = server; server = null;
  await new Promise((r) => { s.once('exit', r); s.kill(); setTimeout(r, 2000); });
}
// sluzba aplikace (server.js) nad danou slozkou dat; bezi vzdy nejvys jedna
async function spustServer(data, env = {}) {
  await zastavServer();
  await chciVolnyPort(PORT);
  fs.mkdirSync(data, { recursive: true });
  server = spawn(process.execPath, ['server.js'], { cwd: REPO, env: { ...process.env, AGENDA_PORT: String(PORT), AGENDA_DATA: data, ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
  server.stdout.on('data', (d) => logServeru.push(String(d)));
  server.stderr.on('data', (d) => logServeru.push('ERR ' + String(d)));
  const s = server;
  s.on('exit', (kod) => { if (server === s) { logServeru.push(`SLUZBA SKONCILA kod ${kod}`); server = null; } });
  for (let i = 0; i < 100; i++) {
    if (server !== s) break;
    try { await pozadavek('/api/verze'); return; } catch (e) { await cekej(100); }
  }
  throw new Error('zkusebni sluzba nenabehla: ' + logServeru.join(''));
}
const bezi = () => !!server;

// cista slozka dat; obec = objekt (nebo null = data Ukazkove tak, jak je zakladaly starsi verze, false = bez hlavniho souboru), dalsi = { 'email.json': {...}, 'zalohy/obec-2026-11-30.json': {...} }
function novaData(nazev, obec = null, dalsi = {}) {
  const dir = path.join(S, 't', nazev);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  if (obec) fs.writeFileSync(path.join(dir, 'obec.json'), JSON.stringify(obec, null, 2)); else if (obec === null) fs.copyFileSync(DATA_OBCE, path.join(dir, 'obec.json'));
  for (const [n, o] of Object.entries(dalsi)) {
    fs.mkdirSync(path.dirname(path.join(dir, n)), { recursive: true });
    fs.writeFileSync(path.join(dir, n), typeof o === 'string' || Buffer.isBuffer(o) ? o : JSON.stringify(o, null, 2));
  }
  return dir;
}
const vychozi = () => JSON.parse(fs.readFileSync(DATA_OBCE, 'utf8'));
const data = async () => JSON.parse((await pozadavek('/api/data')).text);
// cely stav ze slozky dat bez sluzby (zpravy jsou na disku zvlast v zpravy.json)
const stavNaDisku = (dir) => JSON.parse(require('../uloziste').ctiCele(dir).toString('utf8'));

// vyhodnoceni
let dobre = 0; const spatne = []; const vynechane = [];
function ok(podminka, popis, podrobnosti) {
  if (podminka) { dobre += 1; console.log('  ok   ' + popis); } else { spatne.push(popis); console.log('  CHYBA ' + popis + (podrobnosti !== undefined ? '\n        -> ' + (typeof podrobnosti === 'string' ? podrobnosti : JSON.stringify(podrobnosti)) : '')); }
}
const rovno = (a, b, popis) => ok(JSON.stringify(a) === JSON.stringify(b), popis, `cekano ${JSON.stringify(b)}, je ${JSON.stringify(a)}`);
// cast zkousky, kterou v tomto prostredi nejde provest (chybi nastroj, obsazeny port vyvojove verze)
function vynechano(popis) { vynechane.push(popis); console.log('  VYNECHANO ' + popis); }
function souhrn() {
  console.log(`\n${spatne.length ? 'SELHALO ' + spatne.length + ': ' + spatne.join(' | ') : 'VSE V PORADKU'} (${dobre} kontrol proslo${vynechane.length ? `, vynechano ${vynechane.length}` : ''})`);
  return spatne.length;
}

let prohlizec = null;
// Zkousky bezi s vypnutym pohybem (prechody a animace by jen zdrzovaly a kazily mereni); pohyb: true ho necha zapnuty.
async function stranka({ cekat = true, pohyb = false } = {}) {
  prohlizec ||= await playwright().chromium.launch();
  const kontext = await prohlizec.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, reducedMotion: pohyb ? 'no-preference' : 'reduce' });
  const p = await kontext.newPage();
  p.chyby = [];
  p.on('console', (m) => { if (m.type() === 'error') p.chyby.push(m.text()); });
  p.on('pageerror', (e) => p.chyby.push('pageerror: ' + e.message));
  p.dialogy = [];
  p.prijmout = true;   // potvrzovat dialogy; false = odmitat
  p.on('dialog', async (d) => { p.dialogy.push({ typ: d.type(), text: d.message() }); try { if (p.prijmout) await d.accept(); else await d.dismiss(); } catch (e) { /* uz zavreny */ } });
  await p.goto(ADRESA);
  if (cekat) await p.waitForSelector('nav button');
  return p;
}
// zalozka si pamatuje rozpracovany stav; druhy klik na uz otevrenou zalozku ji vrati na zacatek, odkud zkousky vychazeji
const zalozka = async (p, t) => { await p.click(`nav button[data-tab=${t}]`); await p.click(`nav button[data-tab=${t}]`); await p.waitForTimeout(120); };
// detail zasedani: krok 0 Program, 1 Pozvanka, 2 Rozeslani, 3 Jednani, 4 Zapis, 5 Zverejneni; bod programu od nuly
const krokZasedani = async (p, i) => { await p.click(`button[data-act=zas-krok][data-i="${i}"]`); await p.waitForSelector(`button[data-act=zas-krok][data-i="${i}"].on`); };
const bodZasedani = async (p, i) => { await p.locator('button[data-act=zas-bod]').nth(i).click(); await p.waitForTimeout(80); };
// stranka se po zmene pole prekresluje az po dobehnuti udalosti (viz „odlozenePrekresleni“ v app.js)
const prekresleno = (p) => p.waitForFunction(() => !cekaPrekresleni);
// vyplni pole a ohlasi zmenu, jako kdyz uzivatel pole opusti
// (u pole s datem hlasi zmenu uz samo vyplneni a pole se mezitim muze prekreslit)
const vypln = async (p, sel, v) => {
  const datum = await p.getAttribute(sel, 'type') === 'date';
  await p.fill(sel, v);
  if (!datum) await p.dispatchEvent(sel, 'change');
  await prekresleno(p);
};
const ulozeno = (p) => p.waitForFunction(() => document.querySelector('#stav-ulozeni').textContent === 'Uloženo' && !ulozeniCeka, null, { timeout: 8000 });

// program okna aplikace a jeho parametry (v kontejneru pod spravcem se okno bez vypnuteho sandboxu nespusti)
const programOkna = () => require(path.join(REPO, 'node_modules', 'electron'));
const parametryOkna = (profil, args = []) => ['.', ...(process.platform === 'linux' ? ['--no-sandbox'] : []), `--user-data-dir=${profil}`, ...args];

// Okno aplikace (Electron) nad vlastni slozkou dat a vlastnim profilem. Promenna prostredi s hodnotou null se odebere.
// Vraci { app, win, data }; win.dialogy = texty dialogu, win.prijmout = potvrzovat je, win.chyby = chyby stranky, win.konzole = chyby v konzoli.
// volby.kBeziciSluzbe: na portu uz bezi sluzba spustena zkouskou nad stejnou slozkou dat; slozka se nemaze a port se nekontroluje.
// volby.ponechatData: slozku dat pripravila zkouska predem, nemaze se.
const okna = new Set();
async function spustOkno(nazev, env = {}, args = [], volby = {}) {
  const data = path.join(S, 't', nazev), profil = path.join(S, 't', nazev + '-profil');
  for (const d of volby.kBeziciSluzbe || volby.ponechatData ? [profil] : [data, profil]) fs.rmSync(d, { recursive: true, force: true });
  if (!volby.kBeziciSluzbe && !volby.ponechatData) { fs.mkdirSync(data, { recursive: true }); fs.copyFileSync(DATA_OBCE, path.join(data, 'obec.json')); }
  const e = { ...process.env, AGENDA_PORT: String(PORT_OKNA), AGENDA_DATA: data, ...env };
  for (const k of Object.keys(e)) if (e[k] === null) delete e[k];
  // bez urceneho portu by okno bezelo na portu ostre aplikace; s prepinacem --vyvoj ma pevny port vyvojove verze
  const port = e.AGENDA_PORT ? +e.AGENDA_PORT : (args.includes('--vyvoj') ? PORT_VYVOJ : 0);
  if (!port || port === 4780) throw new Error('Okno aplikace se ve zkoušce nesmí spustit na portu ostré aplikace.');
  if (!volby.kBeziciSluzbe) await chciVolnyPort(port);
  const app = await playwright()._electron.launch({ executablePath: programOkna(), args: parametryOkna(profil, args), cwd: REPO, env: e, timeout: 60000 });
  okna.add(app);
  app.process().once('exit', () => okna.delete(app));
  const win = await app.firstWindow();
  await win.emulateMedia({ reducedMotion: 'reduce' }).catch(() => {});
  win.dialogy = []; win.prijmout = true;
  win.on('dialog', async (d) => { win.dialogy.push(d.message()); try { if (win.prijmout) await d.accept(); else await d.dismiss(); } catch (x) { /* zavreny */ } });
  win.chyby = []; win.konzole = [];
  win.on('pageerror', (x) => win.chyby.push(x.message));
  win.on('console', (m) => { if (m.type() === 'error') win.konzole.push(m.text()); });
  await win.waitForSelector('nav button', { timeout: 30000 });
  return { app, win, data };
}
const skoncil = (app) => new Promise((r) => { const p = app.process(); if (p.exitCode !== null) return r(true); p.once('exit', () => r(true)); setTimeout(() => r(false), 12000); });
// Okno se na Windows spousti pres prikazovy radek: ukonceni samotneho spusteneho procesu by nechalo okno bezet a drzet port
// (dalsi zkouska s oknem by pak nenabehla). Proto se tam ukoncuje cely strom procesu.
async function zavriOkna() {
  for (const a of [...okna]) {
    try {
      const pid = a.process().pid;
      if (process.platform === 'win32' && pid) spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore' });
      else a.process().kill();
    } catch (e) { /* uz skoncilo */ }
  }
  okna.clear();
}

async function uklid() { if (prohlizec) await prohlizec.close().catch(() => {}); await zavriOkna(); await zastavServer(); }
async function konec() { await uklid(); process.exit(souhrn() ? 1 : 0); }
// spusti zkousku, po ni uklidi (prohlizec, okna, sluzba) a skonci s kodem 0 = vse v poradku, 1 = neco selhalo, 2 = zkouska spadla
function hlavni(f) {
  f().then(konec).catch(async (e) => {
    console.error('ZKOUSKA SPADLA:', e); console.error(logServeru.join(''));
    await uklid();
    console.log(`\nZKOUSKA NEDOBEHLA (${dobre} kontrol proslo pred padem${spatne.length ? ', selhalo ' + spatne.length + ': ' + spatne.join(' | ') : ''})`);
    process.exit(2);
  });
}

module.exports = { REPO, S, DATA_OBCE, PORT, PORT_OKNA, PORT_CIZI, PORT_SMTP, PORT_VYVOJ, ADRESA, ADRESA_OKNA, ADRESA_CIZI, cekej, playwright, portVolny, pozadavek, spustServer, zastavServer, bezi,
  novaData, vychozi, data, stavNaDisku, ok, rovno, vynechano, souhrn, stranka, zalozka, krokZasedani, bodZasedani, ulozeno, prekresleno, vypln, programOkna, parametryOkna, spustOkno, skoncil, konec, hlavni, logServeru };
