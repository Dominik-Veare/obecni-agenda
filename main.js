// Okno aplikace: spusti lokalni server a zobrazi rozhrani bez prohlizece.
const { app, BrowserWindow, Menu, shell, dialog } = require('electron');
const path = require('path');
const nazvy = require('./nazvy');
const profil = require('./profil');

// Nainstalovana aplikace: program se pri aktualizaci prepisuje, proto data patri mimo nej,
// do slozky uzivatele (%APPDATA%\Obecní agenda\data; kdo ji pouzival uz pod drivejsim jmenem, ma dal
// svou slozku i s ulozenymi hesly, viz nazvy.js). Musi se nastavit pred nactenim serveru.
if (!app.commandLine.hasSwitch('user-data-dir')) app.setPath('userData', nazvy.profilOkna(app.getPath('appData')));
if (app.isPackaged && !process.env.AGENDA_DATA) process.env.AGENDA_DATA = path.join(app.getPath('userData'), 'data');
// jen nainstalovana aplikace se aktualizuje instalatorem (kopie z uloziste kodu se aktualizuje vydanim)
if (app.isPackaged) process.env.AGENDA_INSTALOVANA = '1';

// Vyvojova verze (spousti se s prepinacem --vyvoj, napr. zastupcem „Obecní agenda – vývoj“): vlastni port, vlastni slozka
// zkusebnich dat a vlastni profil, aby mohla bezet vedle ostre aplikace a nikdy nesahla na ostra data.
// V okne je trvale oznacena. Nainstalovana aplikace tento rezim nema.
const VYVOJ = !app.isPackaged && process.argv.includes('--vyvoj');
if (VYVOJ) {
  const zaklad = nazvy.slozkaVyvoje(require('os').homedir());
  process.env.AGENDA_VYVOJ = '1';
  process.env.AGENDA_PORT ||= '4781';
  process.env.AGENDA_DATA ||= path.join(zaklad, 'data');
  app.setPath('userData', path.join(zaklad, 'profil'));
}

const { start, PORT, DATA_DIR, OTISK_DAT, sdileni } = require('./server');

const URL_APP = `http://127.0.0.1:${PORT}`;
let win = null;

function createWindow() {
  win = new BrowserWindow({
    width: 1320,
    height: 880,
    minWidth: 980,
    minHeight: 640,
    title: VYVOJ ? 'Obecní agenda – VÝVOJ' : 'Obecní agenda',
    icon: VYVOJ ? path.join(__dirname, 'ikona-vyvoj.ico') : nazvy.ikonaOkna(DATA_DIR),
    backgroundColor: '#f2f7f4',
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#f2f7f4', symbolColor: '#15211b', height: 40 },
    show: false,
    webPreferences: { plugins: true },
  });
  // AGENDA_SKRYTE: zkusebni kopie bez viditelneho okna
  win.once('ready-to-show', () => { if (!process.env.AGENDA_SKRYTE) { win.maximize(); win.show(); } });
  // odkazy ven otevirat v beznem prohlizeci, ne v okne aplikace; jen webove a e-mailove adresy, nic jineho (soubory, programy)
  // vlastni adresu aplikace ven neposilat (klik koleckem mysi na odkaz by ji otevrel v prohlizeci jako druhe okno nad stejnymi daty)
  win.webContents.setWindowOpenHandler(({ url }) => { if (!jeAdresaAplikace(url)) otevritVen(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!jeAdresaAplikace(url)) e.preventDefault(); });
  // ani ram uvnitr okna (obsah e-mailu, nahled prilohy) nesmi nacist stranku z internetu
  win.webContents.on('will-frame-navigate', (e) => {
    if (e.isMainFrame || jeAdresaAplikace(e.url) || !/^(https?|mailto):/i.test(e.url)) return;
    e.preventDefault();
  });
  win.on('close', predZavrenim);
  win.loadURL(URL_APP);
}

function jeAdresaAplikace(url) {
  try { return new URL(url).origin === URL_APP; } catch (e) { return false; }
}
function otevritVen(url) {
  try { if (['http:', 'https:', 'mailto:', 'sms:'].includes(new URL(url).protocol)) shell.openExternal(url).catch(() => {}); } catch (e) { /* neplatna adresa */ }
}

// Zmeny se ukladaji s malym zpozdenim po poslednim stisku klavesy. Pred zavrenim okna se proto
// rozpracovane ulozeni nejdriv dokonci; kdyz se nepovede, aplikace se zepta, nez zmeny zahodi.
// Dokud se uklada, dalsi zavreni okna (druhe kliknuti na krizek, Alt+F4) nic nedela: drive okno zavrelo hned
// a rozpracovane ulozeni prerusilo. Pri odesilani na Disk jsou data uz ulozena; kdo nechce cekat, zavre okno
// podruhe a odeslani probehne pri pristim spusteni.
let zavira = '';   // '' | 'ukladam' | 'disk'
let diskOd = 0;
function predZavrenim(e) {
  if (!win || win.webContents.isDestroyed()) return;
  if (zavira === 'disk' && Date.now() - diskOd > 1500) return;
  e.preventDefault();
  if (zavira) return;
  zavira = 'ukladam';
  const cekani = new Promise((hotovo) => setTimeout(() => hotovo('cas'), 5000));
  const ulozeni = win.webContents.executeJavaScript('typeof ulozitHned === "function" ? ulozitHned() : true', true).catch(() => true);
  Promise.race([ulozeni, cekani]).then((vysledek) => {
    if (!win || win.isDestroyed()) return;
    if (vysledek === true || process.env.AGENDA_SKRYTE) return naDiskAZavrit();
    const volba = dialog.showMessageBoxSync(win, {
      type: 'warning', title: 'Obecní agenda', message: 'Poslední změny se nepodařilo uložit.',
      detail: 'Když aplikaci teď zavřete, naposledy zapsané údaje se ztratí. Vraťte se do aplikace a zkuste to za chvíli znovu.',
      buttons: ['Zpět do aplikace', 'Zavřít bez uložení'], defaultId: 0, cancelId: 0, noLink: true,
    });
    if (volba === 1) win.destroy(); else zavira = '';
  });
}
// Posledni krok pred zavrenim: stav se bez ptani odesle do spolecne slozky na Disku. Kdyz to nejde (slozka neni
// dostupna, dvoji stav), okno se zavre i tak a odeslani probehne pri pristim spusteni.
function naDiskAZavrit() {
  zavira = 'disk'; diskOd = Date.now();
  win.webContents.executeJavaScript('typeof sdilZavira === "function" && sdilZavira()', true).catch(() => {});
  const cekani = new Promise((hotovo) => setTimeout(hotovo, 30000));
  Promise.race([sdileni.dokoncit().catch(() => {}), cekani]).then(() => { if (win && !win.isDestroyed()) win.destroy(); });
}

// Port aplikace uz pouziva jiny proces. Okno se k nemu pripoji jen tehdy, kdyz je to sluzba teto aplikace nad stejnou slozkou dat
// (spustena zvlast prikazem node server.js). Jinak by okno bez upozorneni ukazovalo cizi data nebo cizi stranku.
async function stejnaSluzba() {
  try {
    const r = await fetch(`${URL_APP}/api/verze`, { signal: AbortSignal.timeout(4000) });
    return (await r.json()).data === OTISK_DAT;
  } catch (e) { return false; }
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  // oznaceni se nesmi menit: Windows podle nej poznaji pripnutou ikonu a instalator predchozi verzi (appId v electron-builder.config.js)
  app.setAppUserModelId(VYVOJ ? `${profil.APP_ID}.vyvoj` : profil.APP_ID);
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    start(async (obsazeno) => {
      if (obsazeno && !(await stejnaSluzba())) {
        const zprava = `Aplikaci se nepodařilo spustit: port ${PORT} na tomto počítači už používá jiný program nebo jiná spuštěná kopie aplikace Obecní agenda nad jinými daty.\n\nZavřete ji a spusťte aplikaci znovu.`;
        if (process.env.AGENDA_SKRYTE) console.error(zprava); else dialog.showErrorBox('Obecní agenda', zprava);
        return app.exit(1);
      }
      createWindow();
    });
  });
  app.on('window-all-closed', () => app.quit());
}
