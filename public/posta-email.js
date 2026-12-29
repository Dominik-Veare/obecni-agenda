// E-mail uradu v zalozce Posta a spisy: nacteni zprav ze schranky (jen cteni) a jejich zaevidovani.
// Obec muze mit dve schranky. Kazda ma vlastni pripojeni, vlastni zpravy (db.email, db.email2) a da se v prehledu zapnout a vypnout.
const EMAIL_UCTY = ['email', 'email2'];
const ucetParam = (kl) => (kl === 'email2' ? '2' : '');        // oznaceni uctu pro server
const kodUctu = (kl) => (kl === 'email2' ? 'e2' : 'em');        // predpona klice zpravy a akci
const ucetPodleKodu = (k) => (k === 'e2' ? 'email2' : 'email');
const emailNast = { email: null, email2: null };  // nastaveni ze serveru (bez hesla), null = jeste nenacteno
let emailHlaska = '';      // posledni stav nebo chyba
let emailPracuje = false;

async function api(cesta, data) {
  const r = await fetch(cesta, data === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
  const t = await r.text();
  if (!r.ok) throw new Error(t || 'Chyba serveru');
  return t ? JSON.parse(t) : null;
}

const prepinacPosty = () => `<span class="prepinac"><button class="${!['uhrady', 'odeslane', 'adresar', 'odeslat'].includes(view.pv) ? 'on' : ''}" data-act="posta-pohled" data-p="zpravy">Zprávy</button><button class="${view.pv === 'uhrady' ? 'on' : ''}" data-act="posta-pohled" data-p="uhrady">K úhradě${uhradyOtevrene().length ? ` (${uhradyOtevrene().length})` : ''}</button><button class="${view.pv === 'odeslane' ? 'on' : ''}" data-act="posta-pohled" data-p="odeslane">Odeslané</button><button class="${view.pv === 'adresar' ? 'on' : ''}" data-act="posta-pohled" data-p="adresar">Adresář</button><button class="${view.pv === 'odeslat' ? 'on' : ''}" data-act="posta-poslat">+ Odeslat zprávu</button></span>`;
const prepinacSpisu = () => `<span class="prepinac"><button class="${!['pisemnosti', 'plan', 'tisk', 'uzaverka'].includes(view.pv) ? 'on' : ''}" data-act="posta-pohled" data-p="evidence">Evidence</button><button class="${view.pv === 'pisemnosti' ? 'on' : ''}" data-act="posta-pohled" data-p="pisemnosti">Písemnosti</button><button class="${view.pv === 'tisk' ? 'on' : ''}" data-act="posta-pohled" data-p="tisk">Tisk šanonu</button></span>`;
const emailNastaven = (kl = 'email') => { const n = emailNast[kl]; return !!(n && (n.demo || (n.host && n.user && n.maHeslo))); };
// pripojeni je vyplnene, ale v tomto pocitaci k nemu chybi heslo: po obnove ze zalohy nebo prenosu dat na jiny pocitac.
// Hesla jsou vazana na ucet Windows a v zaloze nejsou, takze se neprenaseji.
const emailChybiHeslo = (kl) => { const n = emailNast[kl]; return !!(n && !n.demo && n.host && n.user && !n.maHeslo); };
const HESLO_CHYBI = 'Připojení se přeneslo ze zálohy nebo z jiného počítače, ale heslo ne: hesla se ukládají jen v počítači, kde byla zadána. Doplňte heslo a uložte.';
const emailMuzeOdeslat = (kl) => { const n = emailNast[kl]; return !!(n && (n.demo || (n.smtpHost && n.user && n.maHeslo))); };
// jak se ucet jmenuje v prehledu: vlastni oznaceni, jinak adresa
const nazevUctu = (kl) => { const n = emailNast[kl] || {}; return n.nazev || n.odesilatel || n.user || (kl === 'email2' ? 'Druhý e-mail' : 'E-mail'); };
// hlavni schranka: jedina, ze ktere aplikace odesila e-maily (db.posta.hlavniEmail, vychozi prvni). Druha se jen cte.
const hlavniEmail = () => (EMAIL_UCTY.includes(db.posta.hlavniEmail) ? db.posta.hlavniEmail : 'email');
const nactiEmailNast = (kl) => api(`/api/email/nastaveni?ucet=${ucetParam(kl)}`);
function nactiEmailUcty() {
  if (EMAIL_UCTY.every((kl) => emailNast[kl])) return true;
  if (!nactiEmailUcty.bezi) {
    nactiEmailUcty.bezi = true;
    Promise.all(EMAIL_UCTY.map((kl) => nactiEmailNast(kl).then((n) => { emailNast[kl] = n; }).catch((e) => { emailNast[kl] = {}; emailHlaska = e.message; })))
      .then(() => { nactiEmailUcty.bezi = false; if (db) render(); });
  }
  return false;
}

// ---------- zkusebni rezim (spolecne pro e-mail i datovku) ----------
const demoTlacitko = (k) => `<button class="btn" data-act="demo-zapnout" data-k="${k}">Zkušební režim s ukázkovými zprávami</button>`;
const DEMO_ZPUSOB = { email: 'e-mail', email2: 'e-mail', datovka: 'datová schránka' };

// ukazkove dokumenty daneho kanalu (email / email2 / datovka) napric spisy
const kanalDokumentu = (d) => (d.kanal === 'email' && d.ucet === 'email2' ? 'email2' : d.kanal);
const demoDokumenty = (k) => db.posta.zaznamy.flatMap((z) => z.dokumenty.filter((d) => d.demo && kanalDokumentu(d) === k).map((d) => [z, d]));

async function prepnoutDemo(k, zapnout) {
  // aktualni nastaveni se bere ze serveru, aby prepnuti rezimu nikdy neprepsalo ulozene pripojeni prazdnymi udaji
  const jeEmail = EMAIL_UCTY.includes(k);
  const cesta = jeEmail ? '/api/email/nastaveni' : `/api/${k}/nastaveni`;
  const stare = await api(jeEmail ? `${cesta}?ucet=${ucetParam(k)}` : cesta);
  const nove = await api(cesta, { ...stare, heslo: '', demo: zapnout, ucet: ucetParam(k) });
  if (jeEmail) emailNast[k] = nove; else dsNast = nove;
  if (!zapnout) {
    // ukazkove zpravy a dokumenty z nich pryc vcetne priloh; ukazkovy spis zmizi, kdyz v nem nezbyde zadny prijaty dokument
    db[k].zpravy = db[k].zpravy.filter((m) => !m.demo);
    for (const [z, d] of demoDokumenty(k)) {
      await fetch(prilohaUrl(d), { method: 'DELETE' });
      z.dokumenty.splice(z.dokumenty.indexOf(d), 1);
    }
    for (const z of db.posta.zaznamy.filter((x) => x.demo && !x.dokumenty.some((d) => d.smer === 'prijaty'))) {
      for (const d of z.dokumenty) await fetch(prilohaUrl(d), { method: 'DELETE' });
      db.posta.zaznamy.splice(db.posta.zaznamy.indexOf(z), 1);
    }
    ulozit();
  }
}

const zpravaPodleMid = (mid, kl = 'email') => db[kl].zpravy.find((m) => m.mid === mid);

async function nacistEmaily(dni, kl = 'email') {
  const zpravy = await api('/api/email/stahnout', { dni, ucet: ucetParam(kl) });
  let pridano = 0;
  for (const m of zpravy) {
    const stara = zpravaPodleMid(m.mid, kl);
    if (stara) {
      stara.uid = m.uid;
      // udaje poskozene starsi verzi pri ukladani (znak U+FFFD) se pri novem nacteni vrati do puvodni podoby
      for (const k of ['od', 'predmet']) if (String(stara[k] || '').includes('\ufffd') && m[k]) stara[k] = m[k];
    } else if (!(db[kl].smazane || []).includes(m.mid)) { db[kl].zpravy.push({ ...m, stav: 'nova', zaznam: null }); pridano += 1; }
  }
  if (pridano && typeof uplatnitPravidlaPosty === 'function') uplatnitPravidlaPosty(db[kl].zpravy);
  db[kl].nacteno = new Date().toISOString();
  ulozit();
  return `${nazevUctu(kl)}: ve schránce ${kolik(zpravy.length, 'zpráva', 'zprávy', 'zpráv')} za ${dni} dní, nových ${pridano}.`;
}

// nacte vic uctu po sobe; chyba jednoho nezastavi druhy
async function nacistUcty(dni, ucty) {
  const hlasky = [];
  for (const kl of ucty) {
    try { hlasky.push(await nacistEmaily(dni, kl)); } catch (e) { hlasky.push(`${nazevUctu(kl)}: ${e.message}`); }
  }
  return hlasky.join(' ');
}

// pripojeni jedne schranky (view.emUcet = 'email' nebo 'email2')
function vEmail() {
  const kl = EMAIL_UCTY.includes(view.emUcet) ? view.emUcet : 'email';
  const hlava = `<div class="between"><h1>Pošta <span class="rok">${kl === 'email2' ? 'druhý e-mail' : 'e-mail'}</span></h1>${prepinacPosty()}</div>`;
  if (!nactiEmailUcty()) return `${hlava}<p class="muted" style="margin-top:20px">Načítám nastavení…</p>`;
  const n = emailNast[kl];
  const upravit = !n.demo && (view.emEdit || !emailNastaven(kl));
  if (!upravit) { view.pv = 'zpravy'; return vZpravy(); }
  const jeHlavni = hlavniEmail() === kl;
  return `${hlava}
    <div class="card" style="margin-top:22px;max-width:640px"><h2>${kl === 'email2' ? 'Připojení ke druhé schránce' : 'Připojení ke schránce úřadu'}</h2>
      ${emailChybiHeslo(kl) ? `<p class="hlaska" style="margin-top:12px">${HESLO_CHYBI}</p>` : ''}
      <label style="max-width:320px">Označení v přehledu (nepovinné)<input type="text" id="em-nazev" value="${esc(n.nazev)}" maxlength="40" placeholder="${kl === 'email2' ? 'např. Starosta' : 'např. Podatelna'}"></label>
      <div class="row"><label style="flex:3">Server příchozí pošty (IMAP)<input type="text" id="em-host" value="${esc(n.host)}" placeholder="např. imap.poskytovatel.cz"></label>
        <label>Port<input type="number" id="em-port" style="width:100%" value="${n.port || 993}"></label></div>
      <div class="row"><label>Uživatelské jméno<input type="text" id="em-user" value="${esc(n.user)}" placeholder="${kl === 'email2' ? 'adresa druhé schránky' : esc(db.obec.email)}"></label>
        <label>Heslo${n.maHeslo ? ' (prázdné = beze změny)' : ''}<input type="password" id="em-heslo" autocomplete="off"></label></div>
      <div class="row"><label>Složka<input type="text" id="em-slozka" value="${esc(n.slozka || 'INBOX')}"></label>
        <label class="inline" style="flex:1"><input type="checkbox" id="em-tls" ${n.tls !== false ? 'checked' : ''}> Šifrované spojení SSL/TLS (port 993)</label></div>
      <label class="inline"><input type="checkbox" id="em-hlavni" ${jeHlavni ? 'checked disabled' : ''}> Hlavní schránka: z ní aplikace odesílá všechny e-maily</label>
      <p class="muted" style="margin:2px 0 10px">${jeHlavni ? 'Tato schránka je hlavní. Změníte to zaškrtnutím u druhé schránky.' : `Hlavní je teď „${esc(nazevUctu(hlavniEmail()))}“. Tato schránka se jen čte, odchozí server u ní vyplňovat nemusíte.`}</p>
      <div class="row"><label style="flex:3">Server odchozí pošty (SMTP), pro vypravování odpovědí<input type="text" id="em-smtp" value="${esc(n.smtpHost)}" placeholder="např. smtp.poskytovatel.cz"></label>
        <label>Port<input type="number" id="em-smtp-port" style="width:100%" value="${n.smtpPort || 465}"></label></div>
      <label>Adresa odesílatele (prázdné = uživatelské jméno)<input type="text" id="em-od" value="${esc(n.odesilatel)}" placeholder="${kl === 'email2' ? '' : esc(db.obec.email)}"></label>
      <div class="row"><label class="inline" style="flex:3"><input type="checkbox" id="em-kopie" ${n.kopieOdeslane !== false ? 'checked' : ''}> Kopii odeslaného e-mailu uložit do složky odeslané pošty</label>
        <label style="flex:2">Název složky (prázdné = najít)<input type="text" id="em-kopie-slozka" value="${esc(n.slozkaOdeslane)}" placeholder="např. Sent"></label></div>
      <p><button class="btn primary" data-act="em-ulozit-nast">Uložit připojení</button> <button class="btn" data-act="posta-pohled" data-p="zpravy">Zpět na zprávy</button> ${demoTlacitko(kl)}
        ${n.host || n.user || n.maHeslo ? '<button class="link" data-act="em-odpojit" style="margin-left:8px">Odpojit schránku</button>' : ''}</p>
      ${emailHlaska ? `<p class="hlaska">${esc(emailHlaska)}</p>` : ''}
      <p class="muted">Údaje o serveru vám sdělí poskytovatel e-mailu obce. Aplikace schránku jen čte: zprávy nemaže, nepřesouvá ani neoznačuje jako přečtené. Jediné, co do ní ukládá, je kopie e-mailu, který z aplikace sami odešlete.
        ${n.sifrovani ? 'Heslo se uloží zašifrované pod vaším účtem Windows, mimo datový soubor.' : 'V tomto režimu se heslo neukládá a po zavření je potřeba ho zadat znovu.'}</p>
    </div>`;
}

async function emailPrace(popis, prace) {
  emailPracuje = true; emailHlaska = popis; render();
  try { emailHlaska = (await prace()) || ''; } catch (e) { emailHlaska = e.message; }
  emailPracuje = false; render();
}

function emailEvidovat(mid, spisId, kl = 'email') {
  const m = zpravaPodleMid(mid, kl);
  const zarazeni = spisId ? null : zarazeniProNovySpis(m, `${kodUctu(kl)}:${mid}`);
  emailPrace('Stahuji zprávu a přílohy…', () => zaevidovatZpravu({ kanal: 'email', ucet: kl, m, spisId, zarazeni, uloz: (idDokumentu) => api('/api/email/ulozit', { uid: m.uid, mid: m.mid, zaznam: idDokumentu, ucet: ucetParam(kl) }) }));
}

Object.assign(akce, {
  'posta-pohled': (d) => { const prok = view.tab === 'spisy' ? view.prok : undefined; view = { tab: ['evidence', 'plan', 'pisemnosti', 'tisk', 'uzaverka'].includes(d.p) ? 'spisy' : 'posta', pv: d.p, ...(prok ? { prok } : {}) }; },
  'em-ulozit-nast': () => {
    const kl = EMAIL_UCTY.includes(view.emUcet) ? view.emUcet : 'email';
    if ($('#em-hlavni').checked && hlavniEmail() !== kl) { db.posta.hlavniEmail = kl; ulozit(); }
    const data = { ucet: ucetParam(kl), nazev: $('#em-nazev').value, host: $('#em-host').value, port: $('#em-port').value, user: $('#em-user').value, slozka: $('#em-slozka').value, tls: $('#em-tls').checked, heslo: $('#em-heslo').value,
      smtpHost: $('#em-smtp').value, smtpPort: $('#em-smtp-port').value, odesilatel: $('#em-od').value,
      kopieOdeslane: $('#em-kopie').checked, slozkaOdeslane: $('#em-kopie-slozka').value };
    emailPrace('Ukládám…', async () => {
      emailNast[kl] = await api('/api/email/nastaveni', data);
      if (emailNastaven(kl)) { view.emEdit = false; kanalyZprav()[kl] = true; ulozit(); return 'Připojení uloženo. Stiskněte Načíst zprávy.'; }
      return emailChybiHeslo(kl) ? 'Uloženo, ale chybí heslo. Bez něj se aplikace ke schránce nepřipojí.' : 'Doplňte server, uživatele a heslo.';
    });
    return false;
  },
  'em-odpojit': () => {
    const kl = EMAIL_UCTY.includes(view.emUcet) ? view.emUcet : 'email';
    if (!confirm(`Odpojit schránku „${nazevUctu(kl)}“?\n\nSmaže se uložené připojení a heslo. Načtené zprávy a zaevidované dokumenty v aplikaci zůstanou; ze schránky se nic nemaže.`)) return false;
    emailPrace('Odpojuji…', async () => {
      emailNast[kl] = await api('/api/email/nastaveni', { ucet: ucetParam(kl), smazatHeslo: true });
      view = { tab: 'posta', pv: 'zpravy' };
      return 'Schránka je odpojená.';
    });
    return false;
  },
  'demo-zapnout': (d) => {
    const prace = d.k === 'datovka' ? dsPrace : emailPrace;
    prace('Zapínám zkušební režim…', async () => { await prepnoutDemo(d.k, true); if (d.k !== 'datovka') kanalyZprav()[d.k] = true; view.emEdit = false; view.dsEdit = false; return ''; });
    return false;
  },
  'demo-vypnout': (d) => {
    const pocet = demoDokumenty(d.k).length;
    if (!confirm(`Ukončit zkušební režim? Ukázkové zprávy${pocet ? ` a ${kolik(pocet, 'dokument zaevidovaný', 'dokumenty zaevidované', 'dokumentů zaevidovaných')} z nich` : ''} se smažou.`)) return false;
    const prace = d.k === 'datovka' ? dsPrace : emailPrace;
    prace('Ukončuji zkušební režim…', async () => { await prepnoutDemo(d.k, false); return 'Zkušební režim je vypnutý a ukázková data smazaná.'; });
    return false;
  },
});
// akce u zpravy maji predponu podle uctu: em-… pro prvni, e2-… pro druhy
for (const kl of EMAIL_UCTY) {
  const k = kodUctu(kl);
  Object.assign(akce, {
    [`${k}-evidovat`]: (d) => { emailEvidovat(d.klic, null, kl); return false; },
    [`${k}-preskocit`]: (d) => { zpravaPodleMid(d.klic, kl).stav = 'preskoceno'; ulozit(); },
    [`${k}-vratit`]: (d) => { zpravaPodleMid(d.klic, kl).stav = 'nova'; ulozit(); },
  });
}

document.addEventListener('change', (e) => {
  const a = e.target.dataset && e.target.dataset.actChange;
  if (!a || !e.target.value) return;
  for (const kl of EMAIL_UCTY) if (a === `${kodUctu(kl)}-prirad`) emailEvidovat(e.target.dataset.klic, e.target.value, kl);
});
