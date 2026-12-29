// Co patri ke konkretni obci: jeji nazev, kraj a okres v textech, znak, barvy a vychozi hodnoty pri prvnim spusteni.
// Nova obec zacina prazdna a vse si nastavi v Nastaveni; predvyplnit ji muze mistni profil.
const DRUHY_OBCE = ['Obec', 'Městys', 'Město'];
const nazevObceCely = () => `${db.obec.druh || 'Obec'} ${db.obec.nazev || ''}`.trim();
const webObceUrl = () => { const w = (db.obec.web || '').trim(); return !w || /^https?:\/\//i.test(w) ? w : `https://${w}`; };

// kraj -> jeho krajsky urad, jak se pise v textech
const KRAJE = {
  'Středočeský kraj': 'Krajský úřad Středočeského kraje', 'Jihočeský kraj': 'Krajský úřad Jihočeského kraje', 'Plzeňský kraj': 'Krajský úřad Plzeňského kraje',
  'Karlovarský kraj': 'Krajský úřad Karlovarského kraje', 'Ústecký kraj': 'Krajský úřad Ústeckého kraje', 'Liberecký kraj': 'Krajský úřad Libereckého kraje',
  'Královéhradecký kraj': 'Krajský úřad Královéhradeckého kraje', 'Pardubický kraj': 'Krajský úřad Pardubického kraje', 'Kraj Vysočina': 'Krajský úřad Kraje Vysočina',
  'Jihomoravský kraj': 'Krajský úřad Jihomoravského kraje', 'Olomoucký kraj': 'Krajský úřad Olomouckého kraje', 'Zlínský kraj': 'Krajský úřad Zlínského kraje',
  'Moravskoslezský kraj': 'Krajský úřad Moravskoslezského kraje',
};
const okresObce = () => { const o = (db.obec.okres || '').trim(); return o ? ` ${o}` : ''; };
// Znacky v pevnych textech. Hodnoty se neosetruji (esc), dela to az vypis.
function dosadObec(x) {
  if (Array.isArray(x)) return x.filter((r) => maProgram('fov') || typeof r !== 'string' || !r.startsWith('Fond obnovy venkova')).map(dosadObec);
  if (x && typeof x === 'object') return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, dosadObec(v)]));
  if (typeof x !== 'string' || !x.includes('{')) return x;
  const orp = (db.obec.orp || '').trim();
  return x.replaceAll('{krajskyUrad}', () => KRAJE[db.obec.kraj] || 'krajský úřad').replaceAll('{okres}', () => okresObce())
    .replaceAll('{orpUrad}', () => (orp ? ` (${orp}, k ověření)` : ''));
}
// program oznaceny jenProfil se nabizi jen obci, ktera ho ma v mistnim profilu; projekt, ktery ho uz ma, ho zna dal
const programyDotaci = () => Object.entries(PROGRAMY_DOTACI).filter(([k, s]) => !s.jenProfil || maProgram(k));

// ---------- barvy ----------
// [nazev, barva panelu, barva tlacitek, linka v hlavicce dokumentu]; palety samy jsou ve style.css
const BARVY_OBCE = {
  malina: ['Malina a list', '#14392a', '#c4161c', '#c4161c'],
  modra: ['Modrá', '#17324d', '#1c5d99', '#1c5d99'],
  zelena: ['Zelená', '#1d3b2a', '#1f6b43', '#1f6b43'],
  grafit: ['Grafitová', '#2a2f37', '#475160', '#475160'],
};
const barvyObce = () => (Object.hasOwn(BARVY_OBCE, db.obec.barvy || '') ? db.obec.barvy : 'malina');
const barvaDokumentu = () => BARVY_OBCE[barvyObce()][3];
function pouzijBarvy() {
  const b = barvyObce();
  if (document.documentElement.dataset.barvy === b) return;
  document.documentElement.dataset.barvy = b;
  try { localStorage.setItem('barvy', b); } catch (e) { /* pri pristim spusteni jen kratce blikne vychozi barva */ }
}

// ---------- vychozi hodnoty ----------
// Mistni profil (PROFIL, viz profil.js) predvyplni jen data obce, jejiz ICO v nem je.
const maProfil = () => !!PROFIL.ic && String(db.obec.ic || '').replace(/\s/g, '') === PROFIL.ic;
const zProfilu = (klic) => (maProfil() && PROFIL.poplatky?.[klic]) || '';
const maProgram = (k) => maProfil() && (PROFIL.programy || []).includes(k);

// Obvykle povinnosti obce s nejblizsim terminem. {r} = rok terminu, {r+} a {r-} = rok po nem a pred nim.
const ROCNI_POVINNOSTI = [
  ['12-01', 'rozpocet', 'Vyvěsit návrh rozpočtu na rok {r+}', 'Návrh musí být na úřední desce a webu nejméně 15 dní před projednáním v zastupitelstvu (zákon č. 250/2000 Sb., § 11).'],
  ['12-10', 'inventarizace', 'Plán inventur a jmenování inventarizační komise', 'Inventarizace majetku a závazků k 31. 12. (vyhláška č. 270/2010 Sb.).'],
  ['12-10', 'vyhlasky-poplatky', 'Zkontrolovat vyhlášky o místních poplatcích na rok {r+}', 'Změna sazby musí být účinná od 1. 1., vyhlašuje se ve Sbírce právních předpisů územních samosprávných celků.'],
  ['12-31', 'rozpocet', 'Schválit rozpočet na rok {r+} nebo rozpočtové provizorium', 'Bez schváleného rozpočtu hospodaří obec od 1. 1. podle pravidel rozpočtového provizoria, která musí schválit zastupitelstvo.'],
  ['01-31', 'inventarizace', 'Inventarizační zpráva za rok {r-}', 'Vyhodnocení inventur, podklad pro účetní závěrku.'],
  ['03-01', 'vyrocni-zprava-106', 'Výroční zpráva o poskytování informací za rok {r-}', 'Zveřejnit do 1. března (zákon č. 106/1999 Sb., § 18).'],
  ['06-30', 'prezkum', 'Požádat o přezkoumání hospodaření za rok {r}', 'Do 30. 6. požádat krajský úřad nebo oznámit, že přezkum provede auditor (zákon č. 420/2004 Sb., § 4).'],
  ['06-30', 'zaverecny-ucet', 'Schválit závěrečný účet a účetní závěrku za rok {r-}', 'Návrh závěrečného účtu vyvěsit nejméně 15 dní před projednáním, projednat do 30. 6.'],
];
function rocniTerminy() {
  const den = dnes(), letos = +den.slice(0, 4);
  return ROCNI_POVINNOSTI.map(([md, navod, nazev, popis], i) => {
    const r = `${letos}-${md}` >= den ? letos : letos + 1;
    return { id: `t${i + 1}`, nazev: nazev.replace('{r+}', r + 1).replace('{r-}', r - 1).replace('{r}', r), datum: `${r}-${md}`, popis, navod, hotovo: false };
  });
}

// vola doplnitData() jako prvni
function doplnitObec() {
  const o = db.obec, m = maProfil() ? PROFIL : null, s = m?.poplatky || {};
  o.druh ??= 'Obec';
  for (const k of ['nazevLokal', 'kraj', 'okres', 'orp']) o[k] ??= m?.obec?.[k] || '';
  o.barvy ??= 'malina';   // data z doby pred volbou barev maji dosavadni vzhled
  if (db.predvyplnitTerminy) { if (!db.terminy.length) db.terminy = rocniTerminy(); delete db.predvyplnitTerminy; }
  db.udalosti ??= (m?.udalosti || []).map((u) => ({ ...u }));
  db.poplatky ??= { odpady: { sazba: s.odpady || 0, splatky: ['03-31', '06-30'] }, psi: { sazba1: s.psi?.[0] || 0, sazba2: s.psi?.[1] || 0, splatnost: '03-31' }, ucet: '', poplatnici: [], platby: [] };
}
ZDROJE_PREHLEDU.push(() => {
  const chybi = [!db.obec.nazev && 'název', !db.obec.adresa && 'adresu', !db.obec.ic && 'IČ', !db.zastupitele.length && 'členy zastupitelstva'].filter(Boolean);
  return chybi.length ? [[`Nastavte svou obec: doplňte ${chybi.join(', ').replace(/, ([^,]*)$/, ' a $1')}`, '<span class="tag warn">doplnit</span>', { act: 'nast-obec', id: 'obec' }]] : [];
});

// ---------- karta v Nastaveni ----------
let znakHlaska = '';
function vZnakABarvy() {
  return `<div class="card" id="karta-znak"><h2>Znak a barvy</h2>
    <div class="znak-volba"><img src="znak.png" alt="Současný znak obce">
      <div><p style="margin-top:0">Znak je v levém panelu, v hlavičce dokumentů a na slavnostních listech.</p>
        <p><button class="btn" data-act="znak-vybrat">Nahrát jiný znak…</button> <button class="link" data-act="znak-vychozi">vrátit výchozí</button>
          <input type="file" id="znak-soubor" accept="image/png,image/jpeg,image/webp,image/svg+xml" style="display:none"></p>
        ${znakHlaska ? `<p class="hlaska">${esc(znakHlaska)}</p>` : ''}</div></div>
    <h3>Barvy aplikace</h3>
    <div class="barvy-volba">${Object.entries(BARVY_OBCE).map(([k, [nazev, panel, tl]]) => `<button type="button" data-act="barvy-obce" data-b="${k}" class="${k === barvyObce() ? 'on' : ''}" aria-pressed="${k === barvyObce()}"><i style="background:${panel}"></i><i style="background:${tl}"></i>${nazev}</button>`).join('')}</div>
    <p class="muted">Podle barev je i linka v hlavičce dokumentů.</p></div>`;
}
// Dokumenty pocitaji s pomerem stran 50 : 63. Obrazek se proto vlozi na pruhledne platno v tomto pomeru a nikde se nezdeformuje.
async function znakNaPng(soubor) {
  const url = URL.createObjectURL(soubor);
  try {
    const img = new Image();
    img.src = url;
    await img.decode().catch(() => { throw new Error('Soubor se nepodařilo přečíst jako obrázek.'); });
    const p = Object.assign(document.createElement('canvas'), { width: 400, height: 504 });
    const s = img.naturalWidth || 400, v = img.naturalHeight || 504, m = Math.min(p.width / s, p.height / v);
    p.getContext('2d').drawImage(img, (p.width - s * m) / 2, (p.height - v * m) / 2, s * m, v * m);
    return await new Promise((ok) => p.toBlob(ok, 'image/png'));
  } finally { URL.revokeObjectURL(url); }
}
async function ulozitZnak(telo) {
  try {
    const r = await fetch('/api/znak', { method: 'POST', headers: { 'Content-Type': 'image/png' }, body: telo ? await telo : '' });
    if (!r.ok) throw new Error(await r.text());
    // stejna adresa obrazku zustava v pameti stranky, proto cele nove nacteni; pred nim se dokonci rozpracovane ukladani
    if (await ulozitHned() === false) throw new Error('Znak je uložený, ukáže se po dalším spuštění aplikace.');
    location.reload();
  } catch (e) { znakHlaska = e.message; render(); }
}
document.addEventListener('change', (e) => {
  if (e.target.id !== 'znak-soubor' || !e.target.files[0]) return;
  ulozitZnak(znakNaPng(e.target.files[0]));
});
Object.assign(akce, {
  'nast-obec': () => { view = { tab: 'obec', nastSekce: 'obec' }; return 'nahoru'; },
  'barvy-obce': (d) => { db.obec.barvy = d.b; ulozit(); },
  'znak-vybrat': () => { $('#znak-soubor').click(); return false; },
  'znak-vychozi': () => {
    if (confirm('Vrátit výchozí znak?\n\nNahraný obrázek se smaže.')) ulozitZnak(null);
    return false;
  },
});
