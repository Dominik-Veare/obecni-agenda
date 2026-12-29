// Datova schranka v zalozce Posta a spisy: seznam prijatych zprav a jejich zaevidovani vcetne ulozeni .zfo a priloh.
let dsNast = null;
let dsHlaska = '';
let dsPracuje = false;

const dsNastavena = () => dsNast && (dsNast.demo || (dsNast.user && dsNast.maHeslo));
// prihlaseni je vyplnene, ale v tomto pocitaci k nemu chybi heslo (po obnove ze zalohy nebo prenosu dat na jiny pocitac)
const dsChybiHeslo = () => !!(dsNast && !dsNast.demo && dsNast.user && !dsNast.maHeslo);

async function nacistDatovky(dni) {
  const zpravy = await api('/api/datovka/stahnout', { dni });
  let pridano = 0;
  for (const m of zpravy) {
    const stara = dsZprava(m.id);
    // udaje poskozene starsi verzi pri ukladani (znak U+FFFD) se pri novem nacteni vrati do puvodni podoby
    if (stara) { for (const k of ['od', 'predmet', 'adresa']) if (String(stara[k] || '').includes('\ufffd') && m[k]) stara[k] = m[k]; }
    else if (!(db.datovka.smazane || []).includes(m.id)) { db.datovka.zpravy.push({ ...m, stav: 'nova', zaznam: null }); pridano += 1; }
  }
  if (pridano && typeof uplatnitPravidlaPosty === 'function') uplatnitPravidlaPosty(db.datovka.zpravy);
  db.datovka.nacteno = new Date().toISOString();
  ulozit();
  return `Ve schránce ${kolik(zpravy.length, 'přijatá zpráva', 'přijaté zprávy', 'přijatých zpráv')} za ${dni} dní, nových ${pridano}.`;
}
const dsZprava = (id) => db.datovka.zpravy.find((m) => m.id === id);

// nastaveni datovky ze serveru (bez hesla); nacita se jednou a po nacteni prekresli stranku
function nactiDsNast() {
  if (dsNast) return true;
  if (!nactiDsNast.bezi) {
    nactiDsNast.bezi = true;
    api('/api/datovka/nastaveni').then((n) => { dsNast = n; }).catch((e) => { dsNast = {}; dsHlaska = e.message; }).then(() => { nactiDsNast.bezi = false; if (db) render(); });
  }
  return false;
}

// Prihlaseni k datove schrance. Zpravy z datovky jsou ve spolecnem prehledu zprav (posta-zpravy.js).
function vDatovka() {
  const hlava = `<div class="between"><h1>Pošta <span class="rok">datová schránka</span></h1>${prepinacPosty()}</div>`;
  if (!nactiDsNast()) return `${hlava}<p class="muted" style="margin-top:20px">Načítám nastavení…</p>`;
  const n = dsNast;
  if (n.demo || !(view.dsEdit || !dsNastavena())) { view.pv = 'zpravy'; return vZpravy(); }
  return `${hlava}
    <div class="card" style="margin-top:22px;max-width:640px"><h2>Přihlášení k datové schránce ${esc(db.obec.ds)}</h2>
      ${dsChybiHeslo() ? `<p class="hlaska" style="margin-top:12px">${HESLO_CHYBI}</p>` : ''}
      <div class="row"><label>Uživatelské jméno<input type="text" id="ds-user" value="${esc(n.user)}" autocomplete="off"></label>
        <label>Heslo${n.maHeslo ? ' (prázdné = beze změny)' : ''}<input type="password" id="ds-heslo" autocomplete="off"></label></div>
      <label class="inline"><input type="checkbox" id="ds-test" ${n.test ? 'checked' : ''}> Testovací prostředí (czebox.cz)</label>
      <p><button class="btn primary" data-act="ds-ulozit-nast">Uložit přihlášení</button> <button class="btn" data-act="posta-pohled" data-p="zpravy">Zpět na zprávy</button> ${demoTlacitko('datovka')}
        ${n.user || n.maHeslo ? '<button class="link" data-act="ds-odpojit" style="margin-left:8px">Odpojit datovou schránku</button>' : ''}</p>
      ${dsHlaska ? `<p class="hlaska">${esc(dsHlaska)}</p>` : ''}
      <p class="muted">Použijte údaje osoby s přístupem ke schránce obce, kterými se přihlašujete jménem a heslem. Přihlášení přes mobilní klíč nebo identitu občana takto použít nejde.<br>
        Aplikace se do schránky přihlašuje jen po vašem kliknutí (jinak až po zapnutí volby v Pošta → Adresář). Načtení zpráv je přihlášením do datové schránky se stejnými účinky jako na portálu: dodané zprávy se jím považují za doručené (§ 17 odst. 3 zákona č. 300/2008 Sb.). Aplikace ve schránce nic nemaže a datovou zprávu odešle jen po vašem potvrzení v průvodci vypravením.<br>
        ${n.sifrovani ? 'Heslo se uloží zašifrované pod vaším účtem Windows, mimo datový soubor.' : 'V tomto režimu se heslo neukládá a po zavření je potřeba ho zadat znovu.'}</p>
    </div>`;
}

async function dsPrace(popis, prace) {
  dsPracuje = true; dsHlaska = popis; render();
  try { dsHlaska = (await prace()) || ''; } catch (e) { dsHlaska = e.message; }
  dsPracuje = false; render();
}

Object.assign(akce, {
  'ds-ulozit-nast': () => {
    const data = { user: $('#ds-user').value, heslo: $('#ds-heslo').value, test: $('#ds-test').checked };
    dsPrace('Ukládám…', async () => { dsNast = await api('/api/datovka/nastaveni', data); view.dsEdit = false; return dsNastavena() ? 'Přihlášení uloženo. Stiskněte Načíst zprávy.' : 'Doplňte uživatelské jméno a heslo.'; });
    return false;
  },
  'ds-odpojit': () => {
    if (!confirm('Odpojit datovou schránku?\n\nSmaže se uložené přihlašovací jméno a heslo. Načtené zprávy a zaevidované dokumenty v aplikaci zůstanou; ze schránky se nic nemaže.')) return false;
    dsPrace('Odpojuji…', async () => {
      dsNast = await api('/api/datovka/nastaveni', { smazatHeslo: true });
      view = { tab: 'posta', pv: 'zpravy' };
      return 'Datová schránka je odpojená.';
    });
    return false;
  },
  'ds-evidovat': (d) => { dsEvidovat(d.klic, null); return false; },
  'ds-preskocit': (d) => { dsZprava(d.klic).stav = 'preskoceno'; ulozit(); },
  'ds-vratit': (d) => { dsZprava(d.klic).stav = 'nova'; ulozit(); },
  'ds-zfo-zkusit': (d) => { dsZfoDoplnit(d.z, d.d, true); return false; },
});

// Automaticke dostahovani chybejicich podepsanych zprav (.zfo) na pozadi po chybe ISDS 0005.
let dsZfoBezi = false;
async function dsZfoDoplnit(jenSpis, jenDok, rucne = false) {
  if (dsZfoBezi || !db?.posta?.zaznamy) return;
  const cekajici = [];
  for (const z of db.posta.zaznamy) {
    if (jenSpis && z.id !== jenSpis) continue;
    for (const d of z.dokumenty || []) {
      if (jenDok && d.id !== jenDok) continue;
      if (d.cekaZfo && d.cekaZfo.id && !d.demo) cekajici.push([z, d]);
    }
  }
  if (!cekajici.length) return;
  dsZfoBezi = true;
  let zmena = false;
  try {
    for (const [z, d] of cekajici) {
      try {
        const r = await api('/api/datovka/zfo', { id: d.cekaZfo.id, zaznam: d.id });
        d.soubory ||= [];
        if (r.soubor && !d.soubory.includes(r.soubor)) d.soubory.unshift(r.soubor);
        delete d.cekaZfo;
        zapisProtokol(z, `Podepsaná datová zpráva (${r.soubor}) byla dodatečně stažena.`);
        zmena = true;
      } catch (e) {
        d.cekaZfo.pokusy = (d.cekaZfo.pokusy || 0) + 1;
        d.cekaZfo.posledni = new Date().toISOString();
        d.cekaZfo.chyba = e.message;
        zmena = true;
        if (rucne) alert(`Podepsanou zprávu (.zfo) se zatím nepodařilo stáhnout: ${e.message}`);
      }
    }
    if (zmena) { ulozit(); render(); }
  } finally { dsZfoBezi = false; }
}

// samo jen s volbou db.posta.dsAuto; jinak po nacteni datovek a po kliknuti ve spisu
const dsZfoSamo = () => { if (db?.posta?.dsAuto && (typeof pinStav === 'undefined' || pinStav.odemceno)) dsZfoDoplnit(); };
setTimeout(dsZfoSamo, 6000);
setInterval(dsZfoSamo, 5 * 60 * 1000);

ZDROJE_PREHLEDU.push(() => {
  const out = [];
  for (const z of db.posta?.zaznamy || []) {
    for (const d of z.dokumenty || []) {
      if (d.cekaZfo && !d.demo) {
        out.push([`Č. j. ${cisloJednaci(z)}: čeká na dostáhnutí podepsané datové zprávy (.zfo)`, '<span class="tag warn">čeká .zfo</span>', { act: 'posta-otevrit', id: z.id }]);
      }
    }
  }
  return out;
});

function dsEvidovat(id, spisId) {
  const m = dsZprava(id);
  const zarazeni = spisId ? null : zarazeniProNovySpis(m, `ds:${id}`);
  dsPrace('Stahuji datovou zprávu a přílohy…', async () => {
    const hlaska = await zaevidovatZpravu({ kanal: 'datovka', m, spisId, zarazeni, uloz: (idDokumentu) => api('/api/datovka/ulozit', { id: m.id, zaznam: idDokumentu }) });
    // u datove zpravy se do poznamky spisu hodi jeji ID
    const z = spisPodleId(m.zaznam);
    const pozn = `Datová zpráva ID ${m.id}${m.znacka ? ', sp. zn. odesílatele ' + m.znacka : ''}`;
    if (z && !(z.poznamka || '').includes(m.id)) { z.poznamka = [z.poznamka, pozn].filter(Boolean).join('; '); ulozit(); }
    return hlaska;
  });
}

document.addEventListener('change', (e) => {
  const a = e.target.dataset && e.target.dataset.actChange;
  if (a === 'ds-prirad' && e.target.value) dsEvidovat(e.target.dataset.klic, e.target.value);
});
