// Skeny ze slozky skeneru: novy soubor se nabidne v evidenci spisu a u dokumentu, ktery ceka na original.
// Slozku cte sluzba (skeny.js); sken se do spisu kopiruje, puvodni soubor ve slozce zustava.
let skenyStav = { slozka: '', dostupna: true, soubory: [], dalsich: 0 };
let skenyPracuje = false, skenyHlaska = '';
const skenyCile = new Map();   // sken -> zvoleny cil (prezije prekresleni)
const klicSkenu = (s) => `${s.nazev}|${s.cas}`;

async function nactiSkeny(kreslit = true) {
  let novy;
  try { const r = await fetch('/api/skeny/stav'); if (!r.ok) return; novy = await r.json(); } catch (e) { return; }
  const zmena = JSON.stringify(novy) !== JSON.stringify(skenyStav);
  skenyStav = novy;
  if (zmena && kreslit && db && view.tab === 'spisy' && !view.dokument && !view.hledat) render();
}
PO_SPUSTENI.push(() => { nactiSkeny(false); });
setInterval(() => { if (db && skenyStav.slozka && !document.hidden && !skenyPracuje) nactiSkeny(); }, 15000);

// dokumenty, ktere prisly na papire a sken jeste nemaji
const cekaNaSken = () => jednou('ceka-na-sken', () => db.posta.zaznamy.filter((z) => !z.zruseno).sort((a, b) => (b.rok - a.rok) || (b.poradi - a.poradi))
  .flatMap((z) => z.dokumenty.filter((d) => sanonJeListinnyOrigin(d) && !(d.soubory || []).length).map((d) => ({ z, d }))));
// cislo jednaci v nazvu souboru (12-2026, 12_2026-2) urci spis; jinak se predvybere jen jediny cekajici dokument
function navrhCileSkenu(s) {
  const m = /(?:^|\D)(\d{1,5})[-_ ](20\d\d)(?:[-_ ](\d{1,3}))?(?!\d)/.exec(s.nazev);
  const z = m && db.posta.zaznamy.find((x) => x.poradi === +m[1] && x.rok === +m[2] && !x.zruseno);
  if (z) {
    const d = z.dokumenty.find((x) => (m[3] ? x.c === +m[3] : sanonJeListinnyOrigin(x) && !(x.soubory || []).length));
    return d ? `d:${d.id}` : `z:${z.id}`;
  }
  const ceka = cekaNaSken();
  return ceka.length === 1 && skenyStav.soubory.length === 1 ? `d:${ceka[0].d.id}` : '';
}
function volbaCileSkenu(s) {
  const vybrany = skenyCile.get(klicSkenu(s)) ?? navrhCileSkenu(s);
  const m = (hodnota, popis) => `<option value="${hodnota}" ${hodnota === vybrany ? 'selected' : ''}>${esc(popis)}</option>`;
  const ceka = cekaNaSken().slice(0, 60).map(({ z, d }) => [`d:${d.id}`, `${cisloDokumentu(z, d)} · ${(d.popis || z.vec || 'bez popisu').slice(0, 48)}`]);
  const nalez = vybrany.startsWith('d:') && !ceka.some(([h]) => h === vybrany) && sanonNajdiDok(vybrany.slice(2));
  return `<select data-sken-cil="${esc(klicSkenu(s))}" aria-label="Kam sken ${esc(s.nazev)} patří"><option value="">Vyberte, kam patří…</option>${m('novy', 'Nový spis z tohoto skenu')}
    ${nalez ? `<optgroup label="Podle názvu souboru">${m(vybrany, `${cisloDokumentu(nalez.z, nalez.d)} · ${(nalez.d.popis || nalez.z.vec || 'bez popisu').slice(0, 48)}`)}</optgroup>` : ''}
    ${ceka.length ? `<optgroup label="Papírové dokumenty bez skenu">${ceka.map(([h, p]) => m(h, p)).join('')}</optgroup>` : ''}
    <optgroup label="Další dokument do spisu">${moznostiSpisu(vybrany.startsWith('z:') ? vybrany.slice(2) : '').replace(/value="/g, 'value="z:')}</optgroup></select>`;
}
const skenUrl = (s) => `/api/skeny/soubor?n=${encodeURIComponent(s.nazev)}`;
const casSkenu = (s) => new Date(s.cas).toLocaleString('cs-CZ', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });
const nahledSkenu = (s) => (/\.pdf$/i.test(s.nazev) ? `<iframe class="sken-ram" src="${skenUrl(s)}" title="Náhled ${esc(s.nazev)}"></iframe>` : `<img class="sken-ram" src="${skenUrl(s)}" alt="Náhled ${esc(s.nazev)}">`);

const SKENU_NAJEDNOU = 5;
function vNoveSkeny() {
  if (!skenyStav.slozka) return '';
  if (!skenyStav.dostupna) return `<p class="hlaska">Složka skeneru ${esc(skenyStav.slozka)} teď není dostupná. Nové skeny se ukážou, až bude.</p>`;
  const vse = skenyStav.soubory;
  if (!vse.length) return skenyHlaska ? `<p class="hlaska" role="status">${esc(skenyHlaska)}</p>` : '';
  const ukazat = view.skenyVse ? vse : vse.slice(0, SKENU_NAJEDNOU);
  return `<div class="card" id="nove-skeny" style="margin-top:22px"><div class="between"><h2>Nové skeny (${vse.length + skenyStav.dalsich})</h2><button class="link" data-act="sken-slozka-skryt-vse">Skrýt všechny</button></div>
    ${skenyHlaska ? `<p class="muted" role="status">${esc(skenyHlaska)}</p>` : ''}
    <ul class="skeny-seznam">${ukazat.map((s) => `<li><div class="sken-radek"><span><b>${esc(s.nazev)}</b><small>${casSkenu(s)}</small></span>
      <button class="link" data-act="sken-slozka-nahled" data-n="${esc(s.nazev)}">${view.skenNahled === s.nazev ? 'Skrýt náhled' : 'Náhled'}</button>${volbaCileSkenu(s)}
      <button class="btn" data-act="sken-slozka-prilozit" data-n="${esc(s.nazev)}" ${skenyPracuje ? 'disabled' : ''}>Přiložit</button><button class="link" data-act="sken-slozka-skryt" data-n="${esc(s.nazev)}">Skrýt</button></div>
      ${view.skenNahled === s.nazev ? nahledSkenu(s) : ''}</li>`).join('')}</ul>
    ${vse.length > ukazat.length ? `<button class="link" data-act="sken-slozka-vse">Zobrazit další (${vse.length - ukazat.length})</button>` : ''}
    <p class="muted" style="margin:8px 0 0">Sken se do spisu zkopíruje, ve složce skeneru zůstane.</p></div>`;
}
// u dokumentu ve spisu: odkaz a po kliknuti seznam skenu
const odkazNaSkeny = (d) => (skenyStav.soubory.length ? `<button class="link" data-act="sken-slozka-dok" data-d="${d.id}">Ze skeneru (${skenyStav.soubory.length})</button>` : '');
function vSkenyKDokumentu(z, d) {
  if (view.skenDok !== d.id || !skenyStav.soubory.length) return '';
  return `<ul class="skeny-seznam ${objeveni('skeny-dok', d.id)}">${skenyStav.soubory.slice(0, 10).map((s) => `<li><div class="sken-radek"><span><b>${esc(s.nazev)}</b><small>${casSkenu(s)}</small></span>
    <button class="link" data-act="sken-slozka-nahled" data-n="${esc(s.nazev)}">${view.skenNahled === s.nazev ? 'Skrýt náhled' : 'Náhled'}</button><button class="btn male" data-act="sken-slozka-sem" data-d="${d.id}" data-n="${esc(s.nazev)}" ${skenyPracuje ? 'disabled' : ''}>Přiložit sem</button></div>
    ${view.skenNahled === s.nazev ? nahledSkenu(s) : ''}</li>`).join('')}</ul>`;
}
function vNastaveniSkenu() {
  return `<details id="skeny-nastaveni" ${view.skenyNast ? 'open' : ''}><summary>Skeny ze složky skeneru${skenyStav.slozka ? ' (zapnuto)' : ''}</summary>
    <p class="muted">Vyberte složku, do které skener ukládá. Nový sken (PDF, JPG, PNG) se pak nabídne tady v evidenci. Když má soubor v názvu číslo jednací, třeba 12-2026, spis se předvybere. Skenovat jde i mobilem: v aplikaci Disk Google uložte sken do složky na Disku a tady vyberte tutéž složku na disku G:. Nastavení platí jen pro tento počítač.</p>
    <div class="row" style="align-items:flex-end;max-width:760px"><label style="flex:1">Složka skeneru<input type="text" id="skeny-slozka" value="${esc(skenyStav.slozka)}" placeholder="např. C:\\Skeny"></label>
      <button class="btn" data-act="skeny-vybrat">Vybrat…</button><button class="btn" data-act="skeny-ulozit">Uložit</button>${skenyStav.slozka ? '<button class="link" data-act="skeny-vypnout">Vypnout</button>' : ''}</div></details>`;
}
document.addEventListener('toggle', (e) => { if (e.target.id === 'skeny-nastaveni') view.skenyNast = e.target.open; }, true);
document.addEventListener('change', (e) => { if (e.target.dataset?.skenCil !== undefined) skenyCile.set(e.target.dataset.skenCil, e.target.value); });

async function prilozSken(nazev, z, d) {
  if (skenyPracuje) return false;
  skenyPracuje = true; skenyHlaska = ''; render();
  try {
    const v = await api('/api/skeny/prilozit', { nazev, dok: d.id, jako: skenVychoziNazev(z, d) });
    (d.soubory ??= []).push(v.nazev);
    if (!+d.listu) d.listu = v.stran;
    zapisProtokol(z, `K dokumentu ${cisloDokumentu(z, d)} přiložen sken ${v.nazev} (${kolik(v.stran, 'list', 'listy', 'listů')})`);
    skenyStav = v.stav; skenyHlaska = `Sken ${nazev} je přiložený k č. j. ${cisloDokumentu(z, d)}.`;
    ulozit();
    return true;
  } catch (e) { alert('Sken se nepodařilo přiložit. ' + e.message); return false; } finally { skenyPracuje = false; render(); }
}
// spis zalozeny ze skenu: u vlastniho podnetu bez dokumentu se dokument teprve prida
function prilozSkenPoZalozeni(nazev, z, dok) {
  const d = dok || pridejDokument(z, { smer: 'vlastni', datum: z.datum, popis: z.vec });
  setTimeout(() => prilozSken(nazev, z, d), 0);
}
async function skenyNastav(slozka) {
  try { skenyStav = await api('/api/skeny/nastav', { slozka }); skenyHlaska = ''; } catch (e) { alert(e.message); }
  render();
}

Object.assign(akce, {
  'sken-slozka-vse': () => { view.skenyVse = true; },
  'sken-slozka-nahled': (d) => { view.skenNahled = view.skenNahled === d.n ? null : d.n; },
  'sken-slozka-dok': (d) => { view.skenDok = view.skenDok === d.d ? null : d.d; },
  'sken-slozka-sem': (d) => { const z = otevrenySpis(), dok = dokumentSpisu(d.d); view.skenNahled = null; view.skenDok = null; prilozSken(d.n, z, dok); return false; },
  'sken-slozka-prilozit': (d) => {
    const s = skenyStav.soubory.find((x) => x.nazev === d.n);
    if (!s) return;
    const cil = skenyCile.get(klicSkenu(s)) ?? navrhCileSkenu(s);
    if (!cil) { alert('Vyberte, ke kterému spisu sken patří.'); return false; }
    view.skenNahled = null;
    if (cil === 'novy') { akce['posta-novy']({ smer: 'doruceny' }); novySpisKoncept.sken = s.nazev; return 'nahoru'; }
    const nalez = cil.startsWith('d:') ? sanonNajdiDok(cil.slice(2)) : null, z = nalez ? nalez.z : spisPodleId(cil.slice(2));
    if (!z) return false;
    const dok = nalez ? nalez.d : pridejDokument(z, { smer: 'prijaty', zpusob: 'pošta', datum: dnes(), popis: 'Naskenovaný dokument' });
    prilozSken(s.nazev, z, dok).then((ok) => { if (!ok && !nalez) { z.dokumenty.splice(z.dokumenty.indexOf(dok), 1); z.protokol.pop(); render(); } });
    return false;
  },
  'sken-slozka-skryt': (d) => { api('/api/skeny/skryt', { nazvy: [d.n] }).then((s) => { skenyStav = s; render(); }, (e) => alert(e.message)); return false; },
  'sken-slozka-skryt-vse': () => {
    if (!confirm('Skrýt všechny nabízené skeny? Ve složce skeneru zůstanou.')) return false;
    api('/api/skeny/skryt', { nazvy: skenyStav.soubory.map((s) => s.nazev) }).then((s) => { skenyStav = s; render(); }, (e) => alert(e.message));
    return false;
  },
  'skeny-ulozit': () => { skenyNastav($('#skeny-slozka').value); return false; },
  'skeny-vypnout': () => { skenyNastav(''); return false; },
  'skeny-vybrat': () => { api('/api/skeny/vybrat', {}).then((v) => { if (v.slozka) skenyNastav(v.slozka); }, (e) => alert(e.message)); return false; },
});
