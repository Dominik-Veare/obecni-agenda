// Propojeni s webem obce (Galileo CMS / GCM): prihlaseni v okne aplikace (kvuli reCAPTCHA) a odesilani
// dokumentu na elektronickou uredni desku na pozadi vcetne nahrani PDF priloh pres gcmfile.
// Cookies relace se ukladaji sifrovane pres Windows (Electron safeStorage) a nikdy se nevraci do rozhrani.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

let electron = null;
let safeStorage = null;
try {
  if (process.versions.electron) {
    electron = require('electron');
    safeStorage = electron.safeStorage;
  }
} catch (e) { /* bezi mimo Electron */ }

// adresa z mistniho profilu: plati pro nastaveni, ktere vzniklo tehdy a adresu v sobe nema
const URL_DRIVE = require('./profil').drive.web || '';
const VYCHOZI_CESTA = '/admin/content/urad/uredni-deska';
const LIMIT = +process.env.AGENDA_WEB_LIMIT || 30000;

let CFG, RELACE, PRILOHY_DIR, OTISK = '';
let relaceVPameti = null;   // { cookies: [{ name, value }], ulozeno }
let prihlasovaniOkno = null;

function init(dataDir, otiskDat) {
  CFG = path.join(dataDir, 'webdeska.json');
  RELACE = path.join(dataDir, 'webdeska-relace.bin');
  PRILOHY_DIR = path.join(dataDir, 'prilohy');
  OTISK = otiskDat || '';
  relaceVPameti = null;
  // starsi nastaveni dostane otisk slozky dat
  try {
    const n = JSON.parse(fs.readFileSync(CFG, 'utf8'));
    if (OTISK && n.url && !n.otiskDat) ulozCfg({ ...n, otiskDat: OTISK });
  } catch (e) { /* zatim nenastaveno */ }
}

const sifrovani = () => !!(safeStorage && safeStorage.isEncryptionAvailable());
const vyvojBlokovan = () => !!(process.env.AGENDA_VYVOJ && !process.env.AGENDA_WEB);

function normalizujUrl(u) {
  const s = String(u || '').trim().replace(/\/+$/, '');
  if (!s) return '';
  const p = new URL(s);
  if (!['http:', 'https:'].includes(p.protocol)) throw new Error('Adresa webu musí začínat https:// nebo http://.');
  return p.origin;
}
function normalizujCestu(c) {
  const s = String(c || '').trim().replace(/\/+$/, '');
  if (!s) return VYCHOZI_CESTA;
  if (!s.startsWith('/') || /[\s?#]/.test(s)) throw new Error('Cesta úřední desky musí začínat lomítkem (např. /admin/content/urad/uredni-deska).');
  return s;
}

function nastaveni() {
  let n = {}, drive = '';
  try { n = JSON.parse(fs.readFileSync(CFG, 'utf8')); drive = URL_DRIVE; } catch (e) { /* zatim nenastaveno */ }
  const url = process.env.AGENDA_WEB ? normalizujUrl(process.env.AGENDA_WEB) : (n.url || drive);
  return {
    url,
    cestaDesky: n.cestaDesky || VYCHOZI_CESTA,
    kategorie: Array.isArray(n.kategorie) ? n.kategorie : [],
    presuny: Array.isArray(n.presuny) ? n.presuny : [],
    posledni: n.posledni || null,
    otiskDat: n.otiskDat || '',
  };
}
const ulozCfg = (n) => fs.writeFileSync(CFG, JSON.stringify(n, null, 2), 'utf8');
const jinaSlozkaDat = (n = nastaveni()) => !!(OTISK && n.otiskDat && n.otiskDat !== OTISK);

function nactiRelaci() {
  if (relaceVPameti) return relaceVPameti;
  if (sifrovani() && fs.existsSync(RELACE)) {
    try { relaceVPameti = JSON.parse(safeStorage.decryptString(fs.readFileSync(RELACE))); } catch (e) { /* jiny uzivatel Windows */ }
  }
  return (relaceVPameti ||= { cookies: [] });
}
function ulozRelaci(cookies) {
  const ciste = (cookies || []).filter((c) => c && c.name && c.value != null).map((c) => ({ name: String(c.name), value: String(c.value) }));
  relaceVPameti = { cookies: ciste, ulozeno: ciste.length ? new Date().toISOString() : '' };
  if (!ciste.length) {
    fs.rmSync(RELACE, { force: true });
  } else if (sifrovani()) {
    fs.writeFileSync(RELACE, safeStorage.encryptString(JSON.stringify(relaceVPameti)));
  }
}

function stav() {
  const n = nastaveni(), r = nactiRelaci();
  return {
    url: n.url,
    cestaDesky: n.cestaDesky,
    prihlaseno: !!(r.cookies && r.cookies.length),
    ulozeno: r.ulozeno || '',
    kategorie: n.kategorie,
    presuny: n.presuny,
    posledni: n.posledni,
    sifrovani: sifrovani(),
    oknoDostupne: !!electron,
    vyvoj: vyvojBlokovan(),
    jinaSlozkaDat: jinaSlozkaDat(n),
  };
}

function nastav({ url, cestaDesky }) {
  const n = nastaveni();
  const novaUrl = url ? normalizujUrl(url) : n.url;
  const novaCesta = cestaDesky ? normalizujCestu(cestaDesky) : n.cestaDesky;
  ulozCfg({ ...n, url: novaUrl, cestaDesky: novaCesta, otiskDat: OTISK });
  return stav();
}

// ---------- pomocne funkce pro HTTP a HTML ----------
function cookieHlavicka(cookies, extra = []) {
  const mapa = new Map();
  for (const c of cookies || []) if (c && c.name) mapa.set(c.name, c.value);
  for (const c of extra || []) if (c && c.name) mapa.set(c.name, c.value);
  return [...mapa.entries()].map(([k, v]) => `${k}=${v}`).join('; ');
}

function sloucitSetCookie(cookies, res) {
  const nove = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [];
  if (!nove.length) return cookies;
  const mapa = new Map((cookies || []).map((c) => [c.name, c.value]));
  for (const radek of nove) {
    const prvni = String(radek || '').split(';')[0];
    const eq = prvni.indexOf('=');
    if (eq <= 0) continue;
    const name = prvni.slice(0, eq).trim();
    const value = prvni.slice(eq + 1).trim();
    if (!name || name.startsWith('__Host-csrf-token_') || name.startsWith('csrf-token_')) continue;
    if (!value || /max-age=0/i.test(radek)) mapa.delete(name);
    else mapa.set(name, value);
  }
  return [...mapa.entries()].map(([name, value]) => ({ name, value }));
}

function chybaSpojeni() {
  const e = new Error('S webem obce se nepodařilo spojit. Zkontrolujte připojení k internetu.');
  e.sit = true;
  return e;
}
function chybaVyprselo() {
  const e = new Error('Přihlášení k webu vypršelo nebo není platné. Přihlaste se prosím znovu.');
  e.vyprselo = true;
  return e;
}

const dekodujEntity = (s) => String(s || '')
  .replace(/&nbsp;/g, ' ')
  .replace(/&amp;/g, '&')
  .replace(/&lt;/g, '<')
  .replace(/&gt;/g, '>')
  .replace(/&quot;/g, '"')
  .replace(/&#0?39;/g, "'");

const escHtml = (s) => String(s || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ISO (YYYY-MM-DD) -> format Galilea "d. m. Y" (napr. "9. 9. 2026")
function formatDatumGalileo(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || '').trim());
  if (!m) return '';
  return `${Number(m[3])}. ${Number(m[2])}. ${m[1]}`;
}

function dnesGalileo() {
  const d = new Date();
  return `${d.getDate()}. ${d.getMonth() + 1}. ${d.getFullYear()}`;
}

function vytahniMoznostiSelectu(html, name) {
  const reSel = new RegExp(`<select[^>]*name=["']${name.replace(/[[\]]/g, '\\$&')}["'][^>]*>([\\s\\S]*?)<\\/select>`, 'i');
  const m = reSel.exec(html);
  if (!m) return [];
  const telo = m[1];
  const out = [];
  let skupina = '';
  const reTok = /<optgroup[^>]*label=["']([^"']*)["'][^>]*>|<\/optgroup>|<option[^>]*value=["']([^"']*)["'][^>]*>([\s\S]*?)<\/option>/gi;
  let tok;
  while ((tok = reTok.exec(telo))) {
    if (tok[0].toLowerCase().startsWith('<optgroup')) skupina = dekodujEntity(tok[1]).trim();
    else if (tok[0].toLowerCase().startsWith('</optgroup')) skupina = '';
    else if (tok[2]) out.push({ value: dekodujEntity(tok[2]), label: dekodujEntity(tok[3].replace(/<[^>]+>/g, '')).trim(), skupina });
  }
  return out;
}

function rozebratFormular(html) {
  const mCsrf = /name=["']document_form\[_token\]["'][^>]*value=["']([^"']+)["']|value=["']([^"']+)["'][^>]*name=["']document_form\[_token\]["']/i.exec(html);
  const csrfName = (mCsrf && (mCsrf[1] || mCsrf[2])) || 'csrf-token';
  const mSess = /gcm_phpsessid\s*=\s*['"]([^'"]+)['"]/i.exec(html);
  const gcmPhpsessid = mSess ? mSess[1] : '';
  const kategorie = vytahniMoznostiSelectu(html, 'document_form[category]');
  const presuny = vytahniMoznostiSelectu(html, 'document_form[shift]');
  const mIns = /name=["']document_form\[insertedDate\]["'][^>]*value=["']([^"']+)["']/i.exec(html);
  const rozpoznany = !!mCsrf && kategorie.length > 0;
  return { rozpoznany, csrfName, gcmPhpsessid, kategorie, presuny, dnesText: mIns ? mIns[1] : dnesGalileo() };
}

function jePrihlasovaciStranka(res, html) {
  const loc = res.headers.get('location') || '';
  if (res.status >= 300 && res.status < 400 && /\/admin\/login/i.test(loc)) return true;
  if (html && /id=["']form_login["']|action=["'][^"']*\/admin\/login["']/i.test(html)) return true;
  return false;
}

function zkontrolujOpravneni() {
  if (vyvojBlokovan()) throw new Error('Vývojová verze se k ostrému webu obce nepřipojuje, aby se zkušební data nedostala na veřejnou úřední desku.');
  const n = nastaveni();
  if (jinaSlozkaDat(n)) throw new Error('Tato složka dat je kopie jiné složky. Aby se odsud omylem nezveřejňovala stará data, přihlaste se k webu znovu.');
  const r = nactiRelaci();
  if (!r.cookies || !r.cookies.length) throw chybaVyprselo();
  return { n, cookies: r.cookies };
}

async function nactiFormular(n, cookies) {
  let r;
  try {
    r = await fetch(`${n.url}${n.cestaDesky}/-/documents/create`, {
      method: 'GET',
      headers: { Cookie: cookieHlavicka(cookies), Accept: 'text/html,application/xhtml+xml' },
      redirect: 'manual',
      signal: AbortSignal.timeout(LIMIT),
    });
  } catch (e) { throw chybaSpojeni(); }
  const html = await r.text().catch(() => '');
  if (jePrihlasovaciStranka(r, html)) {
    ulozRelaci([]);
    throw chybaVyprselo();
  }
  if (r.status < 200 || r.status >= 300) throw new Error(`Web vrátil neočekávanou odpověď (${r.status}).`);
  const noveCookies = sloucitSetCookie(cookies, r);
  ulozRelaci(noveCookies);
  const info = rozebratFormular(html);
  if (info.kategorie.length) {
    ulozCfg({ ...n, kategorie: info.kategorie, presuny: info.presuny, otiskDat: OTISK });
  }
  return { ...info, cookies: noveCookies };
}

// ---------- prihlaseni ----------
async function prihlasitOkno() {
  if (vyvojBlokovan()) throw new Error('Vývojová verze se k ostrému webu obce nepřipojuje.');
  if (!electron) throw new Error('Přihlášení oknem je dostupné jen v desktopové aplikaci.');
  if (prihlasovaniOkno && !prihlasovaniOkno.isDestroyed()) {
    prihlasovaniOkno.focus();
    throw new Error('Přihlašovací okno už je otevřené.');
  }
  const n = nastaveni();
  if (!n.url) throw new Error('Nejdřív vyplňte a uložte adresu webu obce.');
  const ses = electron.session.fromPartition('webdeska-login', { cache: false });
  await ses.clearStorageData({ storages: ['cookies'] }).catch(() => {});

  return new Promise((resolve, reject) => {
    const rodic = electron.BrowserWindow.getAllWindows().find((w) => !w.isDestroyed());
    const okno = new electron.BrowserWindow({
      width: 540,
      height: 700,
      parent: rodic || undefined,
      modal: false,
      title: 'Přihlášení k webu obce',
      autoHideMenuBar: true,
      webPreferences: { session: ses, nodeIntegration: false, contextIsolation: true, sandbox: true },
    });
    prihlasovaniOkno = okno;
    let hotovo = false;

    const dokonci = async (uspech, chyba) => {
      if (hotovo) return;
      hotovo = true;
      prihlasovaniOkno = null;
      try { if (!okno.isDestroyed()) okno.destroy(); } catch (e) { /* uz zavreno */ }
      if (chyba) return reject(chyba);
      if (!uspech) return resolve({ prihlaseno: false, zruseno: true, stav: stav() });
      try {
        await overit();
        resolve({ prihlaseno: true, stav: stav() });
      } catch (e) {
        resolve({ prihlaseno: !!nactiRelaci().cookies.length, chyba: e.message, stav: stav() });
      }
    };

    const zkontrolujUrl = async (urlStr) => {
      if (hotovo) return;
      let u;
      try { u = new URL(urlStr); } catch (e) { return; }
      if (u.origin !== n.url) return;
      if (u.pathname.startsWith('/admin/') && !u.pathname.startsWith('/admin/login') && !u.pathname.startsWith('/admin/logout')) {
        try {
          const cookies = await ses.cookies.get({ url: n.url });
          if (cookies && cookies.length) {
            ulozRelaci(cookies);
            ulozCfg({ ...n, otiskDat: OTISK });
            await dokonci(true);
          }
        } catch (e) { /* zkusi pri dalsi udalosti */ }
      }
    };

    okno.webContents.on('did-navigate', (_e, u) => zkontrolujUrl(u));
    okno.webContents.on('did-redirect-navigation', (_e, u) => zkontrolujUrl(u));
    okno.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    okno.on('closed', () => dokonci(false));
    okno.loadURL(`${n.url}/admin/login`).catch((e) => dokonci(false, new Error('Přihlašovací stránku webu se nepodařilo načíst: ' + e.message)));
  });
}

// Pro automaticke zkousky nad mistni napodobeninou (bez reCAPTCHA)
async function prihlasitZkouska(cookies) {
  if (!process.env.AGENDA_WEB) throw new Error('Tento postup je povolený jen ve zkušebním režimu.');
  const n = nastaveni();
  ulozRelaci(cookies);
  ulozCfg({ ...n, otiskDat: OTISK });
  return overit();
}

async function overit() {
  const { n, cookies } = zkontrolujOpravneni();
  await nactiFormular(n, cookies);
  return stav();
}

async function odhlasit() {
  ulozRelaci([]);
  if (electron) {
    try { await electron.session.fromPartition('webdeska-login', { cache: false }).clearStorageData({ storages: ['cookies'] }); } catch (e) { /* */ }
  }
  return stav();
}

// ---------- nahrani PDF prilohy pres gcmfile ----------
function nactiPrilohuBuffer(p) {
  if (!p || typeof p !== 'object') throw new Error('Neplatná příloha.');
  const nazev = path.basename(String(p.nazev || p.soubor || 'dokument.pdf')).replace(/[<>:"/\\|?*\x00-\x1f]/g, '_');
  if (p.dok && p.soubor) {
    if (!/^[a-z0-9]+(-[a-z0-9]+)?$/i.test(String(p.dok))) throw new Error('Neplatný odkaz na přílohu spisu.');
    const soubor = path.resolve(PRILOHY_DIR, String(p.dok), path.basename(String(p.soubor)));
    if (!soubor.startsWith(path.resolve(PRILOHY_DIR) + path.sep) || !fs.existsSync(soubor)) throw new Error(`Příloha „${nazev}“ nebyla nalezena.`);
    return { buf: fs.readFileSync(soubor), nazev };
  }
  if (p.dataBase64) {
    const buf = Buffer.from(String(p.dataBase64), 'base64');
    if (!buf.length) throw new Error(`Soubor „${nazev}“ je prázdný.`);
    if (buf.length > 25 * 1024 * 1024) throw new Error(`Soubor „${nazev}“ je příliš velký (limit 25 MB).`);
    return { buf, nazev };
  }
  throw new Error(`Příloha „${nazev}“ nemá obsah.`);
}

async function nahrajSoubor(n, cookies, gcmPhpsessid, priloha) {
  const { buf, nazev } = nactiPrilohuBuffer(priloha);
  const textOdkazu = String(priloha.popis || nazev).trim() || nazev;
  const phpsessid = gcmPhpsessid || (cookies.find((c) => c.name === 'PHPSESSID')?.value || '');
  const form = new FormData();
  form.append('PHPSESSID', phpsessid);
  form.append('gcm_lang', 'cs');
  form.append('gcm_basehref', `${n.url}/`);
  form.append('module_config', 'uredni_deska');
  form.append('item_id', 'document_form[obsah]');
  form.append('editor_path', '');
  form.append('name_text', textOdkazu);
  const mime = /\.pdf$/i.test(nazev) ? 'application/pdf' : 'application/octet-stream';
  form.append('resume_file', new Blob([buf], { type: mime }), nazev);

  let r;
  try {
    r = await fetch(`${n.url}/modules/editor/swfupload/gcmfile/upload.php`, {
      method: 'POST',
      headers: { Cookie: cookieHlavicka(cookies), 'X-Requested-With': 'XMLHttpRequest' },
      body: form,
      redirect: 'manual',
      signal: AbortSignal.timeout(LIMIT),
    });
  } catch (e) { throw chybaSpojeni(); }
  if (r.status >= 300 && r.status < 400 && /\/admin\/login/i.test(r.headers.get('location') || '')) {
    ulozRelaci([]);
    throw chybaVyprselo();
  }
  const text = await r.text().catch(() => '');
  let d = null;
  try { d = JSON.parse(text); } catch (e) { /* neplatny json */ }
  const el = d && d.result && d.result.element;
  if (!r.ok || !el || !el.href) {
    throw new Error(`Soubor „${nazev}“ se nepodařilo nahrát na web${d && d.message ? ': ' + d.message : ` (stav ${r.status})`}.`);
  }
  const cls = escHtml(el.class || 'file');
  const href = escHtml(el.href);
  const title = escHtml(el.title || '');
  const label = escHtml(el.text || textOdkazu);
  const fileData = el.fileData ? `<i>${escHtml(el.fileData)}</i>` : '';
  return `<p><a class="${cls}" href="${href}" target="_blank" title="${title}">${label}</a>${fileData}</p>`;
}

// ---------- vyveseni dokumentu ----------
function vytahniChybuFormulare(html) {
  const vzory = [
    /<div[^>]*class=["'][^"']*(?:Banner--toneCritical|alert-danger|invalid-feedback|form-error-message)[^"']*["'][^>]*>([\s\S]*?)<\/div>/i,
    /<li[^>]*class=["'][^"']*form-error[^"']*["'][^>]*>([\s\S]*?)<\/li>/i,
  ];
  for (const re of vzory) {
    const m = re.exec(html);
    if (m) {
      const c = dekodujEntity(m[1].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
      if (c) return c;
    }
  }
  return '';
}

async function vyvesit(zadani = {}) {
  const { n, cookies: vychoziCookies } = zkontrolujOpravneni();
  const nazev = String(zadani.nazev || '').trim();
  const kategorie = String(zadani.kategorie || '').trim();
  const vyveseno = formatDatumGalileo(zadani.vyveseno) || dnesGalileo();
  const sejmuto = zadani.sejmuto ? formatDatumGalileo(zadani.sejmuto) : '';
  if (!nazev) throw new Error('Vyplňte název dokumentu.');
  if (!kategorie) throw new Error('Vyberte kategorii na úřední desce webu.');

  // 1. nacist formular (overi relaci, nacte CSRF jmeno a PHPSESSID pro gcmfile)
  const formInfo = await nactiFormular(n, vychoziCookies);
  const cookies = formInfo.cookies;
  // Web je cizi system a jeho podoba se muze zmenit: do neznameho formulare se nic neodesila.
  if (!formInfo.rozpoznany) throw new Error('Formulář úřední desky na webu obce vypadá jinak, než aplikace zná. Nic se neodeslalo; vyvěste dokument ručně v administraci webu.');
  if (!formInfo.kategorie.some((k) => k.value === kategorie)) throw new Error('Zvolená kategorie už na webu obce není. Nic se neodeslalo; načtěte kategorie znovu tlačítkem pro ověření připojení a vyberte platnou.');

  // 2. nahrat prilohy (pokud nejake jsou)
  const prilohy = Array.isArray(zadani.prilohy) ? zadani.prilohy : [];
  const odstavce = [];
  const uvod = String(zadani.text || '').trim();
  if (uvod) {
    for (const r of uvod.split(/\r?\n\s*\r?\n/)) {
      const radky = r.trim().split(/\r?\n/).map(escHtml).join('<br>');
      if (radky) odstavce.push(`<p>${radky}</p>`);
    }
  }
  for (const p of prilohy) {
    odstavce.push(await nahrajSoubor(n, cookies, formInfo.gcmPhpsessid, p));
  }
  const obsahHtml = odstavce.length ? odstavce.join('\n') : '<p></p>';

  // 3. vygenerovat Symfony stateless double-submit CSRF token (podle csrf_protection_controller.js)
  const csrfName = formInfo.csrfName || 'csrf-token';
  const csrfToken = crypto.randomBytes(18).toString('base64');
  const csrfCookieName = (n.url.startsWith('https:') ? '__Host-' : '') + `${csrfName}_${csrfToken}`;

  const pole = new URLSearchParams();
  pole.set('document_form[category]', kategorie);
  pole.set('document_form[name]', nazev);
  pole.set('document_form[postedDate]', vyveseno);
  pole.set('document_form[removedDate]', sejmuto);
  pole.set('document_form[zodpovida]', String(zadani.zodpovida || '').trim());
  pole.set('document_form[registrySymbol]', String(zadani.cj || '').trim());
  pole.set('document_form[registryCase]', String(zadani.spis || '').trim());
  if (zadani.titulka !== false) pole.set('document_form[showInTitlePage]', '1');
  if (zadani.nepresouvatDoArchivu) pole.set('document_form[notMoveToArchive]', '1');
  if (zadani.nezobrazovatVArchivu) pole.set('document_form[notShowInArchive]', '1');
  if (zadani.pouzeElektronicky) pole.set('document_form[onlyElectronic]', '1');
  if (zadani.povolitVyhledani) pole.set('document_form[enableIndex]', '1');
  pole.set('document_form[shift]', String(zadani.presun || '').trim());
  pole.set('document_form[insertedDate]', formInfo.dnesText || dnesGalileo());
  pole.set('document_form[updatedDate]', formInfo.dnesText || dnesGalileo());
  pole.set('document_form[obsah]', obsahHtml);
  pole.set('document_form[_token]', csrfToken);
  pole.set('editor_config', 'uredni_deska');
  pole.set('editor_ta2FileId', 'document_form[obsah]');
  pole.set('lang', 'cs');
  pole.set('DataPath', 'var/data/uredni_deska/');
  pole.set('ModulConfig', 'uredni_deska');
  pole.set('action', '');

  let r;
  try {
    r = await fetch(`${n.url}${n.cestaDesky}/-/documents/create`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Cookie: cookieHlavicka(cookies, [{ name: csrfCookieName, value: csrfName }]),
        Referer: `${n.url}${n.cestaDesky}/-/documents/create`,
        Origin: n.url,
      },
      body: pole.toString(),
      redirect: 'manual',
      signal: AbortSignal.timeout(LIMIT),
    });
  } catch (e) {
    // pozadavek mohl dojit a dokument se mohl zverejnit, jen se nevratila odpoved
    throw new Error('Web obce neodpověděl a není jisté, jestli se dokument zveřejnil. Než ho odešlete znovu, ověřte na úřední desce webu, jestli tam už není.');
  }

  const loc = r.headers.get('location') || '';
  const telo = await r.text().catch(() => '');
  if (jePrihlasovaciStranka(r, telo)) {
    ulozRelaci([]);
    throw chybaVyprselo();
  }
  if (r.status >= 300 && r.status < 400) {
    const noveCookies = sloucitSetCookie(cookies, r);
    ulozRelaci(noveCookies);
    const adminUrl = loc.startsWith('http') ? loc : `${n.url}${loc.startsWith('/') ? '' : '/'}${loc}`;
    const mId = /\/-\/documents\/(\d+)/.exec(adminUrl);
    const webId = mId ? mId[1] : '';
    const verejnaCesta = n.cestaDesky.replace(/^\/admin\/content/, '') + '/';
    const verejnaUrl = `${n.url}${verejnaCesta}`;
    const posledni = { cas: new Date().toISOString(), nazev, webId, adminUrl, verejnaUrl, priloh: prilohy.length };
    ulozCfg({ ...nastaveni(), posledni, otiskDat: OTISK });
    return { ok: true, webId, adminUrl, verejnaUrl, priloh: prilohy.length, stav: stav() };
  }

  const zprava = vytahniChybuFormulare(telo) || `Web dokument neuložil (odpověď ${r.status}). Zkontrolujte zadané údaje nebo přihlášení.`;
  throw new Error(zprava);
}

module.exports = {
  init,
  stav,
  nastav,
  prihlasitOkno,
  prihlasitZkouska,
  overit,
  odhlasit,
  vyvesit,
  formatDatumGalileo,
};
