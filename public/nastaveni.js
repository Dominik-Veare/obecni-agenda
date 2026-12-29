// Nastaveni aplikace: poradi a skryvani modulu v levem panelu (vcetne pretahovani dlouhym pridrzenim),
// zabezpeceni aplikace PINem a personalizace Prehledu.
// Klice jsou ulozene v datech, proto zustavaji: „statistiky“ je dnes karta s pristim zasedanim.
const VYCHOZI_PREHLED_SEKCE = ['hori', 'terminy', 'ukoly', 'statistiky', 'posta', 'tyden', 'rychle', 'poznamka'];
const SEKCE_SEZNAMU_PREHLEDU = ['hori', 'terminy', 'ukoly'];   // skladaji jeden seznam, ostatni jsou karty vedle nej
const NAZVY_PREHLED_SEKCE = {
  statistiky: 'Příští zasedání',
  rychle: 'Rychlé akce',
  hori: 'Upozornění z agend',
  terminy: 'Blízké termíny z kalendáře',
  ukoly: 'Nesplněné úkoly z usnesení',
  posta: 'Nová pošta',
  tyden: 'Nejbližších 7 dní',
  poznamka: 'Vlastní poznámka / nástěnka',
};

DOPLNKY_DAT.push(() => {
  db.nastaveni ??= {};
  if (!Array.isArray(db.nastaveni.poradiZalozek)) db.nastaveni.poradiZalozek = [];
  if (!Array.isArray(db.nastaveni.skryteZalozky)) db.nastaveni.skryteZalozky = [];
  // Nastaveni (klic 'obec') nesmi byt nikdy skryte
  db.nastaveni.skryteZalozky = db.nastaveni.skryteZalozky.filter((k) => k !== 'obec');
  db.nastaveni.prehled ??= {};
  const p = db.nastaveni.prehled;
  // puvodni vychozi poradi (do verze 1.19) uzivatel nemenil, dostane nove vychozi
  if (!Array.isArray(p.sekce) || !p.sekce.length || p.sekce.join() === 'statistiky,rychle,hori,terminy,ukoly,poznamka') p.sekce = [...VYCHOZI_PREHLED_SEKCE];
  else {
    p.sekce = p.sekce.filter((k) => VYCHOZI_PREHLED_SEKCE.includes(k));
    for (const k of VYCHOZI_PREHLED_SEKCE) if (!p.sekce.includes(k)) p.sekce.push(k);
  }
  if (!Array.isArray(p.skryte)) p.skryte = [];
  const td = +p.terminyDni;
  p.terminyDni = Number.isInteger(td) && td >= 7 && td <= 365 ? td : 60;
  if (typeof p.poznamka !== 'string') p.poznamka = '';
});

function serazeneZalozky() {
  const poradi = db?.nastaveni?.poradiZalozek || [];
  if (!poradi.length) return zalozkyPoSkupinach(TABS, false);
  const mapa = new Map(TABS.map((t) => [t[0], t]));
  const out = [];
  for (const k of poradi) if (mapa.has(k)) { out.push(mapa.get(k)); mapa.delete(k); }
  // nove zalozky pridane v novejsi verzi: Spisy hned za Postu, ostatni pred Nastaveni ('obec')
  if (mapa.has('spisy')) {
    const postaIdx = out.findIndex((t) => t[0] === 'posta');
    if (postaIdx >= 0) { out.splice(postaIdx + 1, 0, mapa.get('spisy')); mapa.delete('spisy'); }
  }
  const zbytek = [...mapa.values()];
  const obecIdx = out.findIndex((t) => t[0] === 'obec');
  if (obecIdx >= 0 && zbytek.length) out.splice(obecIdx, 0, ...zbytek);
  else out.push(...zbytek);
  return zalozkyPoSkupinach(out, true);
}

function viditelneZalozky() {
  const skryte = new Set(db?.nastaveni?.skryteZalozky || []);
  skryte.delete('obec');
  return serazeneZalozky().filter(([k]) => !skryte.has(k));
}

const jeZalozkaSkryta = (k) => k !== 'obec' && (db?.nastaveni?.skryteZalozky || []).includes(k);

// ---------- dlouhe pridrzeni a pretahovani v levem panelu ----------
let navPresun = null;
let navPotlacKlik = false;

function pripojPresunNavigace() {
  const nav = $('#nav');
  if (!nav || nav.dataset.presunPripojen) return;
  nav.dataset.presunPripojen = '1';

  const ukonci = (uloz) => {
    if (!navPresun) return;
    clearTimeout(navPresun.casovac);
    if (navPresun.aktivni) {
      nav.classList.remove('presouvani');
      navPresun.btn.classList.remove('presouvany');
      if (uloz && db?.nastaveni) {
        const viditelne = [...nav.querySelectorAll('button[data-tab]')].map((b) => b.dataset.tab);
        const skryte = (db.nastaveni.skryteZalozky || []).filter((k) => !viditelne.includes(k));
        db.nastaveni.poradiZalozek = [...viditelne, ...skryte];
        navZalozka = null;
        ulozit();
        vykresliNavigaci();
      }
      navPotlacKlik = true;
      setTimeout(() => { navPotlacKlik = false; }, 0);
    }
    navPresun = null;
  };

  nav.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || !db?.nastaveni) return;
    const btn = e.target.closest('button[data-tab]');
    if (!btn) return;
    navPresun = { btn, startY: e.clientY, pointerId: e.pointerId, aktivni: false, casovac: null };
    navPresun.casovac = setTimeout(() => {
      if (!navPresun) return;
      navPresun.aktivni = true;
      nav.classList.add('presouvani');
      btn.classList.add('presouvany');
      try { btn.setPointerCapture(navPresun.pointerId); } catch (err) { /* */ }
    }, 350);
  });

  nav.addEventListener('pointermove', (e) => {
    if (!navPresun) return;
    if (!navPresun.aktivni) {
      if (Math.abs(e.clientY - navPresun.startY) > 8) ukonci(false);
      return;
    }
    const tlacitka = [...nav.querySelectorAll('button[data-tab]')];
    const cil = tlacitka.find((b) => {
      if (b === navPresun.btn || skupinaZalozky(b.dataset.tab) !== skupinaZalozky(navPresun.btn.dataset.tab)) return false;
      const r = b.getBoundingClientRect();
      return e.clientY >= r.top && e.clientY <= r.bottom;
    });
    if (!cil) return;
    const r = cil.getBoundingClientRect();
    const pred = e.clientY < r.top + r.height / 2;
    if (pred) nav.insertBefore(navPresun.btn, cil);
    else nav.insertBefore(navPresun.btn, cil.nextSibling);
  });

  nav.addEventListener('pointerup', () => ukonci(true));
  nav.addEventListener('pointercancel', () => ukonci(false));
}

// ---------- karty v Nastaveni ----------
function vNastaveniModulu() {
  const seznam = serazeneZalozky();
  const jinaSkupina = (i, j) => !seznam[j] || skupinaZalozky(seznam[i][0]) !== skupinaZalozky(seznam[j][0]);
  const skrytePocet = (db.nastaveni?.skryteZalozky || []).length;
  return `<div class="card" id="karta-moduly">
    <div class="between">
      <h2>Moduly v levém panelu${skrytePocet ? ` (${kolik(skrytePocet, 'skrytý', 'skryté', 'skrytých')})` : ''}</h2>
      <button class="link" data-act="moduly-obnovit">Obnovit výchozí</button>
    </div>
    <p class="muted" style="margin-top:6px">Pořadí modulů můžete měnit tlačítky níže, nebo <b>dlouhým přidržením a přetažením</b> položky přímo v levém panelu, vždy uvnitř její skupiny. Skryté moduly si kdykoliv znovu zapnete tady.</p>
    <ul class="list moduly-seznam">
      ${seznam.map(([k, nazev], i) => {
        const skryta = jeZalozkaSkryta(k);
        const jeNastaveni = k === 'obec';
        return `<li>
          <label class="inline" style="margin:0;flex:1">
            <input type="checkbox" data-act="modul-videt" data-k="${k}" ${skryta ? '' : 'checked'} ${jeNastaveni ? 'disabled' : ''}>
            <span class="${skryta ? 'muted' : ''}">${esc(nazev)}${jeNastaveni ? ' <span class="muted">(vždy zobrazeno)</span>' : ''}</span>
          </label>
          <span>
            <button class="btn" data-act="modul-posun" data-k="${k}" data-s="-1" ${jinaSkupina(i, i - 1) ? 'disabled' : ''} title="Posunout nahoru" style="padding:3px 9px">↑</button>
            <button class="btn" data-act="modul-posun" data-k="${k}" data-s="1" ${jinaSkupina(i, i + 1) ? 'disabled' : ''} title="Posunout dolů" style="padding:3px 9px">↓</button>
          </span>
        </li>`;
      }).join('')}
    </ul>
  </div>`;
}

// ---------- zabezpeceni PINem ----------
let pinStav = { zapnuty: false, odemceno: true, nacteno: false };
let pinHlaska = '';

function aktualizujTlacitkoZamknout() {
  const btn = $('#zamknout');
  if (!btn) return;
  btn.hidden = !pinStav.zapnuty;
}

function vPinNastaveni() {
  return `<div class="card" id="karta-pin">
    <div class="between">
      <h2>Zabezpečení aplikace (PIN)</h2>
      ${pinStav.zapnuty ? '<span class="tag ok">PIN zapnutý</span>' : '<span class="tag plain">bez PINu</span>'}
    </div>
    <p class="muted" style="margin-top:6px">Při zapnutém PINu aplikace při spuštění požádá o 4 až 8 číslic. PIN se ukládá pouze v šifrované podobě (hash) mimo datový soubor.
      Chrání před někým, kdo si sedne k odemčenému počítači. Soubory na disku nešifruje: proti krádeži počítače chrání heslo k účtu Windows a zapnuté šifrování disku (BitLocker).</p>
    ${pinStav.zapnuty ? `
      <div class="row">
        <label>Současný PIN<input type="password" id="pin-stary" inputmode="numeric" maxlength="8" autocomplete="off"></label>
        <label>Nový PIN (4–8 číslic, prázdné = vypnout PIN)<input type="password" id="pin-novy" inputmode="numeric" maxlength="8" autocomplete="off"></label>
      </div>
      <p style="margin-top:12px">
        <button class="btn primary" data-act="pin-ulozit">Změnit / uložit PIN</button>
        <button class="btn" data-act="pin-vypnout">Vypnout PIN</button>
        <button class="btn" data-act="pin-zamknout">Zamknout aplikaci teď</button>
      </p>
    ` : `
      <div class="row">
        <label style="max-width:220px">Nový PIN (4–8 číslic)<input type="password" id="pin-novy" inputmode="numeric" maxlength="8" autocomplete="off"></label>
        <label style="max-width:220px">Potvrzení PINu<input type="password" id="pin-potvrzeni" inputmode="numeric" maxlength="8" autocomplete="off"></label>
      </div>
      <p style="margin-top:12px"><button class="btn primary" data-act="pin-ulozit">Zapnout PIN</button></p>
    `}
    ${pinHlaska ? `<p class="hlaska" style="margin-top:10px">${esc(pinHlaska)}</p>` : ''}
  </div>`;
}

function zobrazPinZamek(poOdemceni) {
  const zamek = $('#pin-zamek');
  zamek.hidden = false;
  zamek.innerHTML = `<div class="pin-box">
    <img src="znak.png" alt="Znak obce">
    <h1>Obecní agenda</h1>
    <p class="muted">Aplikace je chráněná PINem. Zadejte PIN pro odemknutí.</p>
    <form id="pin-form">
      <input type="password" id="pin-vstup" inputmode="numeric" maxlength="8" placeholder="Zadejte PIN" autocomplete="off" autofocus>
      <p id="pin-chyba" class="pin-chyba" hidden></p>
      <button type="submit" class="btn primary" style="width:100%;margin-top:10px">Odemknout</button>
    </form>
  </div>`;
  const vstup = $('#pin-vstup');
  setTimeout(() => vstup && vstup.focus(), 30);
  $('#pin-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const chyba = $('#pin-chyba');
    chyba.hidden = true;
    const r = await fetch('/api/pin/overit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pin: vstup.value }) });
    if (r.ok) {
      pinStav = { zapnuty: true, odemceno: true, nacteno: true };
      zamek.hidden = true;
      zamek.innerHTML = '';
      aktualizujTlacitkoZamknout();
      if (poOdemceni) poOdemceni();
    } else {
      chyba.textContent = await r.text();
      chyba.hidden = false;
      vstup.value = '';
      vstup.focus();
    }
  });
}

// Zamceni bezici aplikace. Po odemknuti se dokonci, co na zamcenou sluzbu nedosahlo.
function zamknoutOkno() {
  if (!pinStav.odemceno) return;
  pinStav = { zapnuty: true, odemceno: false, nacteno: true };
  zobrazPinZamek(() => { ulozitHned(); sdilKontrola(true); });
}

async function pinZkontroluj() {
  try {
    const s = await (await fetch('/api/pin')).json();
    pinStav = { ...s, nacteno: true };
  } catch (e) {
    pinStav = { zapnuty: false, odemceno: true, nacteno: true };
  }
  aktualizujTlacitkoZamknout();
  if (!pinStav.zapnuty || pinStav.odemceno) return true;
  return new Promise((resolve) => zobrazPinZamek(() => resolve(true)));
}

Object.assign(akce, {
  'modul-videt': (d) => {
    if (d.k === 'obec') return false;
    const s = db.nastaveni.skryteZalozky;
    const i = s.indexOf(d.k);
    if (i >= 0) s.splice(i, 1); else s.push(d.k);
    ulozit();
  },
  'modul-posun': (d) => {
    const poradi = serazeneZalozky().map((t) => t[0]);
    const i = poradi.indexOf(d.k), j = i + (+d.s);
    if (i < 0 || j < 0 || j >= poradi.length || skupinaZalozky(poradi[i]) !== skupinaZalozky(poradi[j])) return false;
    [poradi[i], poradi[j]] = [poradi[j], poradi[i]];
    db.nastaveni.poradiZalozek = poradi;
    ulozit();
  },
  'moduly-obnovit': () => {
    db.nastaveni.poradiZalozek = [];
    db.nastaveni.skryteZalozky = [];
    ulozit();
  },
  'pin-ulozit': () => {
    const stary = $('#pin-stary')?.value || '';
    const novy = ($('#pin-novy')?.value || '').trim();
    const potvrzeni = $('#pin-potvrzeni')?.value;
    if (!pinStav.zapnuty) {
      if (!/^\d{4,8}$/.test(novy)) { pinHlaska = 'PIN musí mít 4 až 8 číslic.'; render(); return false; }
      if (novy !== potvrzeni) { pinHlaska = 'Zadané PINy se neshodují.'; render(); return false; }
    } else if (novy && !/^\d{4,8}$/.test(novy)) {
      pinHlaska = 'Nový PIN musí mít 4 až 8 číslic.'; render(); return false;
    }
    fetch('/api/pin/nastavit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ staryPin: stary, novyPin: novy }) })
      .then(async (r) => {
        if (!r.ok) throw new Error(await r.text());
        const res = await r.json();
        pinStav = { zapnuty: !!res.zapnuty, odemceno: true, nacteno: true };
        aktualizujTlacitkoZamknout();
        pinHlaska = res.zapnuty ? 'PIN byl uložen.' : 'PIN byl vypnut.';
      })
      .catch((e) => { pinHlaska = e.message; })
      .finally(render);
    return false;
  },
  'pin-vypnout': () => {
    const stary = $('#pin-stary')?.value || '';
    if (!stary) { pinHlaska = 'Pro vypnutí PINu zadejte současný PIN.'; render(); return false; }
    fetch('/api/pin/nastavit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ staryPin: stary, novyPin: '' }) })
      .then(async (r) => {
        if (!r.ok) throw new Error(await r.text());
        pinStav = { zapnuty: false, odemceno: true, nacteno: true };
        aktualizujTlacitkoZamknout();
        pinHlaska = 'PIN byl vypnut.';
      })
      .catch((e) => { pinHlaska = e.message; })
      .finally(render);
    return false;
  },
  // rozepsana zmena se ulozi jeste pred zamknutim; zamcena sluzba uz ji neprijme
  'pin-zamknout': () => {
    ulozitHned().then(() => fetch('/api/pin/zamknout', { method: 'POST' })).then(zamknoutOkno);
    return false;
  },
});

window.addEventListener('DOMContentLoaded', () => {
  const btn = $('#zamknout');
  if (btn) btn.addEventListener('click', () => akce['pin-zamknout']());
});
