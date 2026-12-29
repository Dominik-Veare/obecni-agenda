// Co si kazda obec urcuje vlastni vyhlaskou o mistnich poplatcich: ktere poplatky vybira, sazby, splatky, ulevy,
// cisla a clanky vyhlasek, lhuta pro ohlaseni. Nastavuje se v Poplatky -> Sazby a ucet a plati po rocich (poplatky-roky.js).
// Nepovinna pole sazeb (chybi = jako do verze 1.22, takze starsi data pocitaji stejne):
//   odpady: vybira (false = obec poplatek nema), druh ('odkladani' = za odkladani odpadu podle objemu nebo hmotnosti), jednotka,
//           splatky (1 a vic terminu), pristiRok (splatne az v nasledujicim roce), ulevy [{ id, nazev, typ, hodnota }]
//   psi:    vybira, skupiny [{ id, nazev, sazba1, sazba2 }]
//   oba:    clOsvobozeni, clOhlaseni (clanky vyhlasky do formularu), ohlaseniDnu
// U poplatnika: ulevy { id ulevy: pocet osob }, psiSazba (id skupiny), zaklad (litry nebo kg za rok), psiMesice { rok: pocet }.
// Dalsi mistni poplatky (§ 1 zakona c. 565/1990 Sb.) nemaji spolecnou rocni sazbu: castka se predepisuje kazdemu zvlast
// v db.poplatky.predpisy, ktere z nich obec vybira, je v db.poplatky.dalsi[klic] = { vybira, ozv }.

// [zkracene, 1. pad, 2. pad, nazev do nadpisu]
const DALSI_POPLATKY = {
  pobyt: ['pobyt', 'místní poplatek z pobytu', 'místního poplatku z pobytu', 'Poplatek z pobytu'],
  prostranstvi: ['veřejné prostranství', 'místní poplatek za užívání veřejného prostranství', 'místního poplatku za užívání veřejného prostranství', 'Poplatek za užívání veřejného prostranství'],
  vstupne: ['vstupné', 'místní poplatek ze vstupného', 'místního poplatku ze vstupného', 'Poplatek ze vstupného'],
  vjezd: ['vjezd', 'místní poplatek za povolení k vjezdu s motorovým vozidlem do vybraných míst a částí obce', 'místního poplatku za povolení k vjezdu s motorovým vozidlem do vybraných míst a částí obce', 'Poplatek za povolení k vjezdu'],
  zhodnoceni: ['zhodnocení pozemku', 'místní poplatek za zhodnocení stavebního pozemku', 'místního poplatku za zhodnocení stavebního pozemku', 'Poplatek za zhodnocení stavebního pozemku'],
};
const KLICE_POPLATKU = ['odpady', 'psi', ...Object.keys(DALSI_POPLATKY)];
DOPLNKY_DAT.push(() => {
  const n = db.poplatky;
  n.dalsi ??= {};
  n.predpisy ??= [];
  // clanky vyhlasek z mistniho profilu, jinak prazdne
  for (const s of [n, ...(n.historieSazeb || [])]) {
    s.odpady.clOsvobozeni ??= zProfilu('clOsvobozeni');
    s.odpady.clOhlaseni ??= zProfilu('clOhlaseni');
  }
});

const vybiraSe = (druh, r) => (DALSI_POPLATKY[druh] ? !!db.poplatky.dalsi[druh]?.vybira : sazbyPoplatku(r)[druh].vybira !== false);
const jeOdkladani = (r) => sazbyPoplatku(r).odpady.druh === 'odkladani';
const jednotkaOdpadu = (r) => (sazbyPoplatku(r).odpady.jednotka === 'kg' ? 'kg' : 'l');
const maDalsiPoplatky = () => Object.keys(DALSI_POPLATKY).some((k) => vybiraSe(k)) || db.poplatky.predpisy.length > 0;
const druhPlatby = (x) => (KLICE_POPLATKU.includes(x.druh) ? x.druh : 'odpady');
const velke = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const nazevDruhu = (druh) => DALSI_POPLATKY[druh]?.[0] || druh;
// nazev poplatku: pad 1 nebo 2; nadpis = s velkym pismenem bez slova mistni
function nazevPoplatku(druh, r, pad = 1) {
  if (DALSI_POPLATKY[druh]) return DALSI_POPLATKY[druh][pad];
  const m = pad === 2 ? 'místního poplatku' : 'místní poplatek';
  return druh === 'psi' ? `${m} ze psů` : jeOdkladani(r) ? `${m} za odkládání komunálního odpadu z nemovité věci` : `${m} za obecní systém odpadového hospodářství`;
}
const nadpisPoplatku = (druh, r) => DALSI_POPLATKY[druh]?.[3] || nazevPoplatku(druh, r).replace(/^místní p/, 'P');
const ozvPoplatku = (druh, r, p) => (DALSI_POPLATKY[druh] ? (p && predpisyPoplatnika(p, r, druh).find((x) => x.ozv)?.ozv) || db.poplatky.dalsi[druh]?.ozv : sazbyPoplatku(r)[druh].ozv) || '';
const ozvVZavorce = (druh, r, p) => { const c = ozvPoplatku(druh, r, p); return c ? ` (OZV č. ${c})` : ''; };
const ohlaseniDnu = (druh, r) => +sazbyPoplatku(r)[druh].ohlaseniDnu || 15;

// ---------- predpisy dalsich poplatku ----------
const predpisyPoplatnika = (p, r, druh) => db.poplatky.predpisy.filter((x) => x.poplatnik === p.id && x.rok === r && (!druh || x.druh === druh));
// druhy, ktere se u poplatniku v danem roce maji ukazat: odpady a psi, kdyz je obec vybira, jinak jen kdyz v nich neco je
function druhyKZobrazeni(lide, r) {
  return KLICE_POPLATKU.filter((k) => ((k === 'odpady' || k === 'psi') && vybiraSe(k, r)) || lide.some((p) => (predpis(p, r)[k] || 0) > 0 || zaplaceno(p, r, k) > 0));
}

// ---------- vypocet ----------
const sazbaPoUleve = (sazba, u) => Math.max(0, u.typ === 'osvobozeni' ? 0 : u.typ === 'procenta' ? sazba * (1 - Math.min(100, +u.hodnota || 0) / 100) : sazba - (+u.hodnota || 0));
const popisUlevy = (u) => (u.typ === 'osvobozeni' ? 'osvobození' : u.typ === 'procenta' ? `úleva ${+u.hodnota || 0} %` : `úleva ${kc(+u.hodnota || 0)}`);
// nahoru na cele koruny; setiny se predtim srovnaji, aby 0,1 × 30 nedalo 4
const nahoruKc = (x) => Math.ceil(Math.round(x * 100) / 100);
function predpisOdpady(u, n, osob, mesicu) {
  if (n.vybira === false || u.osvobozen || u.typ === 'zadny') return 0;
  if (n.druh === 'odkladani') return nahoruKc((+u.zaklad || 0) * (+n.sazba || 0));
  let zbyva = osob, celkem = 0;
  for (const v of n.ulevy || []) {
    const pocet = Math.min(zbyva, Math.max(0, +u.ulevy?.[v.id] || 0));
    zbyva -= pocet;
    celkem += pocet * nahoruKc((sazbaPoUleve(+n.sazba || 0, v) * mesicu) / 12);
  }
  return celkem + zbyva * Math.ceil(((+n.sazba || 0) * mesicu) / 12);
}
function predpisPsi(p, u, n, r) {
  const psu = +u.psi || 0;
  if (n.vybira === false || u.psiOsvobozen || !psu) return 0;
  const s = (n.skupiny || []).find((x) => x.id === u.psiSazba) || n;
  const mesicu = Math.min(12, Math.max(0, +(p.psiMesice?.[r] ?? 12) || 0));
  return Math.ceil((((+s.sazba1 || 0) + (psu - 1) * (+s.sazba2 || 0)) * mesicu) / 12);
}

// ---------- splatnost ----------
// terminy splatnosti poplatku za rok r (RRRR-MM-DD) od prvniho; poplatek se deli na stejne splatky
function terminyPoplatku(r, druh, p) {
  const n = sazbyPoplatku(r);
  if (druh === 'psi') return [`${r}-${n.psi.splatnost}`];
  if (druh === 'odpady') return n.odpady.splatky.map((md) => `${n.odpady.pristiRok ? r + 1 : r}-${md}`);
  return p ? predpisyPoplatnika(p, r, druh).map((x) => x.splatnost).filter(Boolean).sort() : [];
}
// kolik z poplatku uz melo byt k danemu dni zaplaceno
function splatnoKeDni(p, r, druh, den = dnes()) {
  if (DALSI_POPLATKY[druh]) return predpisyPoplatnika(p, r, druh).filter((x) => x.splatnost && den > x.splatnost).reduce((a, x) => a + (+x.castka || 0), 0);
  const pr = predpis(p, r)[druh], t = terminyPoplatku(r, druh), po = t.filter((d) => den > d).length;
  return po === t.length ? pr : Math.ceil((pr * po) / t.length);
}
const SPLATEK_SLOVY = ['', '', 'dvou', 'třech', 'čtyřech', 'pěti', 'šesti', 'sedmi', 'osmi', 'devíti', 'deseti', 'jedenácti', 'dvanácti'];
const denRoku = (d) => `${denMesic(d.slice(5))} ${d.slice(0, 4)}`;
const aSeznam = (l) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} a ${l.at(-1)}` : l[0] || '');
// „ve dvou stejných splátkách do 31. 3. 2027 a do 30. 6. 2027“ nebo „do 31. 3. 2027“
function splatnostSlovy(r, druh, { p, stejnych = 'stejných ', pred = '', den = (x) => `do ${x}` } = {}) {
  const t = [...new Set(terminyPoplatku(r, druh, p))];
  return `${t.length > 1 && druh === 'odpady' ? `ve ${SPLATEK_SLOVY[t.length] || t.length} ${stejnych}splátkách${pred ? ', a to' : ''} ` : ''}${pred}${aSeznam(t.map((d) => den(denRoku(d))))}`;
}

// ---------- nastaveni ----------
const CLANKY_POMOC = 'Doplní se do formuláře pro ohlášení osvobození. Prázdné pole se vynechá.';
function vSazbyOdpady(r) {
  const n = sazbyPoplatku(r).odpady, c = `${cestaSazeb(r)}.odpady`, odkl = n.druh === 'odkladani', rs = n.pristiRok ? r + 1 : r;
  const zap = n.vybira !== false;
  return `<h3>Odpady</h3>
    <label class="inline"><input type="checkbox" data-path="${c}.vybira" data-rr ${zap ? 'checked' : ''}> Obec vybírá poplatek za odpady</label>
    ${zap ? `<div class="row">
      <label>Druh poplatku<select data-path="${c}.druh" data-rr><option value="system" ${odkl ? '' : 'selected'}>za obecní systém odpadového hospodářství (za osobu)</option><option value="odkladani" ${odkl ? 'selected' : ''}>za odkládání odpadu z nemovité věci (podle množství)</option></select></label>
      ${odkl ? `<label>Základ poplatku<select data-path="${c}.jednotka" data-rr><option value="l" ${n.jednotka === 'kg' ? '' : 'selected'}>litry (objem nebo kapacita nádob)</option><option value="kg" ${n.jednotka === 'kg' ? 'selected' : ''}>kilogramy</option></select></label>
      <label>Odpady, sazba za ${n.jednotka === 'kg' ? 'kilogram' : 'litr'} (Kč)<input type="number" step="0.01" min="0" style="width:100%" data-path="${c}.sazba" data-rr value="${n.sazba}"></label>`
      : `<label>Odpady, sazba za rok (Kč)<input type="number" style="width:100%" data-path="${c}.sazba" data-rr value="${n.sazba}"></label>`}
    </div>
    <div class="row" id="pop-splatky" style="align-items:flex-end;flex-wrap:wrap">
      ${n.splatky.map((md, i) => `<label style="max-width:220px">${n.splatky.length > 1 ? `Odpady, ${i + 1}. splátka do` : 'Odpady, splatnost do'}<input type="date" data-pop-splatnost="odpady.${i}" value="${rs}-${md}"></label>`).join('')}
      <p style="margin:0 0 6px">${n.splatky.length < 12 ? '<button type="button" class="btn" data-act="pop-splatka-pridat">Přidat splátku</button>' : ''}${n.splatky.length > 1 ? ' <button type="button" class="link" data-act="pop-splatka-ubrat">ubrat poslední</button>' : ''}</p>
    </div>
    <label class="inline"><input type="checkbox" data-path="${c}.pristiRok" data-rr ${n.pristiRok ? 'checked' : ''}> Poplatek za rok ${r} je splatný až v roce ${r + 1}</label>
    ${odkl ? '' : `<div id="pop-ulevy"><p style="margin:14px 0 4px"><b>Úlevy a osvobození podle vyhlášky</b> <span class="muted">pro skupiny osob, například děti do 6 let nebo osoby nad 70 let. U poplatníka pak zadáte, kolika osob v domě se týkají.</span></p>
      ${(n.ulevy || []).map((u, i) => `<div class="row" style="align-items:flex-end">
        <label style="flex:2">Koho se týká<input type="text" data-path="${c}.ulevy.${i}.nazev" data-rr value="${esc(u.nazev)}" placeholder="např. děti do 6 let"></label>
        <label>Druh<select data-path="${c}.ulevy.${i}.typ" data-rr>${[['kc', 'úleva v Kč'], ['procenta', 'úleva v %'], ['osvobozeni', 'osvobození']].map(([k, t]) => `<option value="${k}" ${u.typ === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
        ${u.typ === 'osvobozeni' ? '' : `<label>${u.typ === 'procenta' ? 'Úleva (%)' : 'Úleva (Kč za rok)'}<input type="number" min="0" ${u.typ === 'procenta' ? 'max="100"' : ''} style="width:100%" data-path="${c}.ulevy.${i}.hodnota" data-rr value="${+u.hodnota || 0}"></label>`}
        <p style="margin:0 0 10px"><button type="button" class="link" data-act="pop-skupina-smazat" data-druh="odpady" data-id="${u.id}">odebrat</button></p></div>`).join('')}
      <p style="margin:4px 0 0"><button type="button" class="btn" data-act="pop-uleva-pridat">Přidat úlevu</button></p></div>`}
    ${vVyhlaska('odpady', n, c)}` : ''}`;
}
function vVyhlaska(druh, n, c) {
  return `<div class="row">
      <label>Vyhláška o ${druh === 'psi' ? 'psech' : 'odpadech'} č.<input type="text" data-path="${c}.ozv" data-rr value="${esc(n.ozv)}" placeholder="např. 2/2025"></label>
      ${druh === 'psi' ? '' : `<label title="${CLANKY_POMOC}">Článek o osvobození<input type="text" data-path="${c}.clOsvobozeni" data-rr value="${esc(n.clOsvobozeni)}" placeholder="např. čl. 6"></label>
      <label title="${CLANKY_POMOC}">Články o ohlášení a zániku nároku<input type="text" data-path="${c}.clOhlaseni" data-rr value="${esc(n.clOhlaseni)}" placeholder="např. čl. 3 a čl. 6 odst. 6"></label>`}
      <label>Změny ohlásit do (dnů)<input type="number" min="1" max="365" style="width:100%" data-path="${c}.ohlaseniDnu" data-rr value="${+n.ohlaseniDnu || 15}"></label>
    </div>`;
}
function vSazbyPsi(r) {
  const n = sazbyPoplatku(r).psi, c = `${cestaSazeb(r)}.psi`, zap = n.vybira !== false;
  return `<h3>Psi</h3>
    <label class="inline"><input type="checkbox" data-path="${c}.vybira" data-rr ${zap ? 'checked' : ''}> Obec vybírá poplatek ze psů</label>
    ${zap ? `<div class="row">
      <label>Pes, první (Kč)<input type="number" style="width:100%" data-path="${c}.sazba1" data-rr value="${n.sazba1}"></label>
      <label>Pes, každý další (Kč)<input type="number" style="width:100%" data-path="${c}.sazba2" data-rr value="${n.sazba2}"></label>
      <label>Psi, splatnost do<input type="date" data-pop-splatnost="psi" value="${r}-${n.splatnost}"></label>
    </div>
    <div id="pop-psi-skupiny"><p style="margin:14px 0 4px"><b>Jiné sazby pro některé držitele</b> <span class="muted">například osoby nad 65 let, bytové domy nebo část obce. U držitele pak sazbu vyberete.</span></p>
      ${(n.skupiny || []).map((s, i) => `<div class="row" style="align-items:flex-end">
        <label style="flex:2">Koho se týká<input type="text" data-path="${c}.skupiny.${i}.nazev" data-rr value="${esc(s.nazev)}" placeholder="např. držitel nad 65 let"></label>
        <label>První pes (Kč)<input type="number" min="0" style="width:100%" data-path="${c}.skupiny.${i}.sazba1" data-rr value="${+s.sazba1 || 0}"></label>
        <label>Každý další (Kč)<input type="number" min="0" style="width:100%" data-path="${c}.skupiny.${i}.sazba2" data-rr value="${+s.sazba2 || 0}"></label>
        <p style="margin:0 0 10px"><button type="button" class="link" data-act="pop-skupina-smazat" data-druh="psi" data-id="${s.id}">odebrat</button></p></div>`).join('')}
      <p style="margin:4px 0 0"><button type="button" class="btn" data-act="pop-psi-skupina-pridat">Přidat sazbu</button></p></div>
    ${vVyhlaska('psi', n, c)}` : ''}`;
}
function vSazbyDalsi() {
  return `<h3>Další místní poplatky</h3>
    <p class="muted" style="margin-top:4px">Zaškrtněte jen ty, které má obec zavedené vyhláškou. Částku a splatnost pak předepíšete jednotlivým poplatníkům v záložce Ostatní.</p>
    <div id="pop-dalsi">${Object.entries(DALSI_POPLATKY).map(([k, t]) => { const x = db.poplatky.dalsi[k];
      return `<div class="row" style="align-items:center"><label class="inline" style="flex:2;margin:4px 0"><input type="checkbox" data-pop-dalsi="${k}" ${x?.vybira ? 'checked' : ''}> ${t[3]}</label>${x?.vybira ? `<label style="margin:4px 0">Vyhláška č.<input type="text" data-path="poplatky.dalsi.${k}.ozv" data-rr value="${esc(x.ozv)}" placeholder="např. 3/2025"></label>` : ''}</div>`; }).join('')}</div>`;
}
// co v nastaveni jeste chybi, aby predpisy a dokumenty sedely s vyhlaskou obce
function chybiVSazbach(r) {
  const n = sazbyPoplatku(r), out = [];
  for (const [k, sazba, nazev] of [['odpady', n.odpady.sazba, 'odpady'], ['psi', n.psi.sazba1, 'psy']]) {
    if (!vybiraSe(k, r)) continue;
    const co = [!(+sazba > 0) && 'sazbu', !String(n[k].ozv || '').trim() && 'číslo vyhlášky'].filter(Boolean);
    if (co.length) out.push(`za ${nazev} ${co.join(' a ')}`);
  }
  return out;
}
function vChybiVSazbach(r) {
  const chybi = chybiVSazbach(r);
  return chybi.length ? `<p class="hlaska" id="pop-sazby-chybi" style="margin-top:14px"><b>Nastavte poplatky podle vyhlášky své obce.</b> Chybí ${esc(chybi.join(', '))}. Poplatek, který obec nevybírá, vypněte. ${view.popPanel === 'sazby' ? '' : '<button type="button" class="link" data-act="pop-panel" data-p="sazby">Otevřít Sazby a účet</button>'}</p>` : '';
}

document.addEventListener('change', (e) => {
  const k = e.target.dataset?.popDalsi;
  if (!k) return;
  db.poplatky.dalsi[k] = { ozv: '', ...db.poplatky.dalsi[k], vybira: e.target.checked };
  ulozit(); odlozPrekresleniPop();
});
// u koho je uleva nebo sazba pouzita v letech, na ktere se zmena vztahuje
const pouzitiSkupiny = (druh, id) => db.poplatky.poplatnici.filter((p) => { const u = udajeRoku(p, view.rok); return druh === 'psi' ? u.psiSazba === id : +u.ulevy?.[id] > 0; }).length;
Object.assign(akce, {
  'pop-splatka-pridat': () => {
    oddelSazby(view.rok);
    const s = sazbyPoplatku(view.rok).odpady.splatky, m = +s.at(-1).slice(0, 2);
    // dalsi splatka o ctvrt roku pozdeji, nejpozdeji na konci roku; den si uzivatel upravi
    s.push(`${String(Math.min(12, m + 3)).padStart(2, '0')}-${m + 3 >= 12 ? '31' : '30'}`);
    ulozit();
  },
  'pop-splatka-ubrat': () => { oddelSazby(view.rok); sazbyPoplatku(view.rok).odpady.splatky.pop(); ulozit(); },
  'pop-uleva-pridat': () => { oddelSazby(view.rok); (sazbyPoplatku(view.rok).odpady.ulevy ??= []).push({ id: uid(), nazev: '', typ: 'kc', hodnota: 0 }); ulozit(); },
  'pop-psi-skupina-pridat': () => { oddelSazby(view.rok); const n = sazbyPoplatku(view.rok).psi; (n.skupiny ??= []).push({ id: uid(), nazev: '', sazba1: n.sazba1, sazba2: n.sazba2 }); ulozit(); },
  'pop-skupina-smazat': (d) => {
    const pocet = pouzitiSkupiny(d.druh, d.id), pole = d.druh === 'psi' ? 'skupiny' : 'ulevy';
    if (pocet && !confirm(`${d.druh === 'psi' ? 'Tuto sazbu má' : 'Tuto úlevu má'} ${kolik(pocet, 'poplatník', 'poplatníci', 'poplatníků')}. Po odebrání se jim od roku ${view.rok} počítá základní sazba. Odebrat?`)) return false;
    oddelSazby(view.rok);
    const n = sazbyPoplatku(view.rok)[d.druh];
    n[pole] = n[pole].filter((x) => x.id !== d.id);
    ulozit();
  },
});

// ---------- pole u poplatnika ----------
function vUlevyPoplatnika(u, cr, r) {
  const ulevy = sazbyPoplatku(r).odpady.ulevy || [], osob = u.typ === 'nemovitost' ? 1 : osobPoplatnika(u);
  if (!ulevy.length || jeOdkladani(r) || u.typ === 'zadny' || u.osvobozen) return '';
  const soucet = ulevy.reduce((a, v) => a + (+u.ulevy?.[v.id] || 0), 0);
  return `<div id="pop-ulevy-osob">${ulevy.map((v) => `<label>${esc(v.nazev || 'Úleva bez názvu')}: počet osob <span class="muted">(${popisUlevy(v)})</span><input type="number" min="0" max="${osob}" data-path="${cr}.ulevy.${v.id}" data-rr value="${+u.ulevy?.[v.id] || 0}"></label>`).join('')}
    ${soucet > osob ? `<p class="hlaska">Úlevy má zapsané víc osob (${soucet}), než kolik jich v nemovitosti je (${osob}). Počítají se jen do počtu osob.</p>` : ''}</div>`;
}
function vSkupinaPsu(u, cr, r) {
  const sk = sazbyPoplatku(r).psi.skupiny || [];
  return sk.length ? `<label>Sazba za psy<select data-path="${cr}.psiSazba" data-rr><option value="">základní</option>${sk.map((s) => `<option value="${s.id}" ${u.psiSazba === s.id ? 'selected' : ''}>${esc(s.nazev || 'bez názvu')} (${kc(+s.sazba1 || 0)}, další ${kc(+s.sazba2 || 0)})</option>`).join('')}</select></label>` : '';
}

// ---------- zalozka Ostatni: predpisy dalsich poplatku ----------
function vDalsiPoplatky() {
  view.rok ??= letosPop();
  const r = view.rok, n = db.poplatky, hledani = bezDiakritiky(view.popHledat || '').trim();
  const zapnute = Object.keys(DALSI_POPLATKY).filter((k) => vybiraSe(k));
  const jmenoP = (x) => n.poplatnici.find((p) => p.id === x.poplatnik);
  const predpisy = n.predpisy.filter((x) => x.rok === r && jmenoP(x));
  const dvojice = [...new Map(predpisy.map((x) => [`${x.poplatnik}:${x.druh}`, { p: jmenoP(x), druh: x.druh }])).values()];
  const pred = predpisy.reduce((a, x) => a + (+x.castka || 0), 0);
  const zap = dvojice.reduce((a, x) => a + Math.min(predpis(x.p, r)[x.druh], zaplaceno(x.p, r, x.druh)), 0);
  const dluzi = dvojice.filter((x) => predpis(x.p, r)[x.druh] > zaplaceno(x.p, r, x.druh)).length;
  const vybrany = n.poplatnici.find((p) => p.id === view.pid);
  const radky = dvojice.filter((x) => odpovidaHledaniPoplatnika(x.p, hledani)).sort((a, b) => a.p.jmeno.localeCompare(b.p.jmeno, 'cs')).map(({ p, druh }) => {
    const pr = predpis(p, r)[druh], z = zaplaceno(p, r, druh), polozky = predpisyPoplatnika(p, r, druh);
    return `<tr class="click ${p.id === view.pid ? 'vybrany' : ''}" data-act="pop-vybrat" data-id="${p.id}">
      <td>${esc(p.jmeno) || '<span class="muted">bez jména</span>'}<br><span class="muted">${esc(p.adresa)}</span></td>
      <td>${nazevDruhu(druh)}${polozky.map((x) => `<br><span class="muted">${esc([x.popis, polozky.length > 1 && kc(+x.castka), x.splatnost && `do ${fmt(x.splatnost)}`].filter(Boolean).join(' · '))}</span> <button type="button" class="link" data-act="pred-smazat" data-id="${x.id}" aria-label="Smazat předpis">smazat</button>`).join('')}</td>
      <td class="num">${kc(pr)}</td><td class="num">${kc(z)}</td><td class="num">${kc(Math.max(0, pr - z))}</td><td>${stavDruhu(p, r, druh)}</td><td class="num">${akcePlatbyVRadku(p, r, druh)}</td></tr>${formularPlatbyVRadku(p, r, druh, 7)}`;
  }).join('');
  const f = view.predForm;
  return `
    ${vPoplatkyHlavicka(r, 'dalsi')}
    ${view.popPanel === 'sazby' ? vPoplatkySazby() : ''}
    ${view.popPanel === 'dokumenty' ? vPoplatkyDokumenty(n) : ''}
    ${view.imp ? vImport() : ''}
    ${view.vypis ? vVypis() : ''}
    ${view.vypisHotovo ? `<p class="hlaska" id="vyp-hotovo" style="margin-top:16px">${esc(view.vypisHotovo)}</p>` : ''}
    ${f ? `<div class="card import ${objeveni('pred-form')}" id="pred-form"><div class="between"><h2>Předepsat poplatek za rok ${r}</h2><button type="button" class="link" data-act="pred-zavrit">zavřít</button></div>
      <div class="row"><label>Poplatek<select id="pred-druh">${zapnute.map((k) => `<option value="${k}">${DALSI_POPLATKY[k][3]}</option>`).join('')}</select></label>
        <label>Poplatník<select id="pred-kdo"><option value="">nový poplatník</option>${[...n.poplatnici].sort((a, b) => a.jmeno.localeCompare(b.jmeno, 'cs')).map((p) => `<option value="${p.id}" ${p.id === view.pid ? 'selected' : ''}>${esc(p.jmeno)} (${esc(p.adresa)})</option>`).join('')}</select></label></div>
      <div class="row"><label>Jméno nebo název nového poplatníka<input type="text" id="pred-jmeno"></label><label>Adresa nebo sídlo<input type="text" id="pred-adresa"></label></div>
      <div class="row"><label>Částka (Kč)<input type="number" min="1" id="pred-castka"></label><label>Splatnost<input type="date" id="pred-splatnost"></label><label style="flex:2">Za co<input type="text" id="pred-popis" placeholder="např. stánek na pouti, 2 dny, 6 m²"></label></div>
      <p><button type="button" class="btn primary" data-act="pred-zapsat">Předepsat</button></p></div>` : ''}
    ${ukazatelVybirani(pred, zap, kolik(predpisy.length, 'předpis', 'předpisy', 'předpisů'), `${kolik(dluzi, 'poplatek není', 'poplatky nejsou', 'poplatků není')} doplaceno`)}
    <div class="kal-wrap"><div><div class="card">
      <div class="between" style="margin-bottom:12px"><h2>Předepsané poplatky</h2><input type="text" id="pop-hledat" value="${esc(view.popHledat || '')}" placeholder="Hledat jméno nebo č. p.…" style="width:220px;margin:0"></div>
      ${radky ? `<table id="pred-tab"><tr><th>Poplatník</th><th>Poplatek</th><th class="num">Předpis</th><th class="num">Zaplaceno</th><th class="num">Zbývá</th><th>Stav</th><th></th></tr>${radky}</table>` : '<p class="muted">Za tento rok není nic předepsáno.</p>'}
    </div></div>
    <aside class="panel ${objeveni('pop-detail', view.pid || '')}">${vybrany ? vPoplatnik(vybrany, r, 'dalsi') : '<h2>Detail</h2><p class="muted" style="margin:14px 0">Kliknutím na poplatníka zobrazíte jeho údaje a platby.</p>'}</aside></div>`;
}
Object.assign(akce, {
  'pred-novy': () => {
    if (!Object.keys(DALSI_POPLATKY).some((k) => vybiraSe(k))) { alert('Nejdřív v Sazbách a účtu zaškrtněte, které další poplatky obec vybírá.'); return false; }
    view.predForm = true; view.vypis = null; view.imp = null; view.popPanel = '';
  },
  'pred-zavrit': () => { delete view.predForm; },
  'pred-zapsat': () => {
    const n = db.poplatky, druh = $('#pred-druh').value, castka = Math.floor(+$('#pred-castka').value), splatnost = $('#pred-splatnost').value, jmeno = $('#pred-jmeno').value.trim();
    let p = n.poplatnici.find((q) => q.id === $('#pred-kdo').value);
    if (!p && !jmeno) { alert('Vyberte poplatníka, nebo zadejte jméno nového.'); return false; }
    if (!(castka > 0)) { alert('Zadejte částku.'); return false; }
    if (!splatnost) { alert('Zadejte den splatnosti podle vyhlášky.'); return false; }
    if (!p) {
      p = { id: uid(), jmeno, adresa: $('#pred-adresa').value.trim(), typ: 'zadny', osob: 1, mesice: {}, osvobozen: false, duvod: '', psi: 0, psiOsvobozen: false, poznamka: '', ...odRokuNoveho() };
      n.poplatnici.push(p);
    }
    n.predpisy.push({ id: uid(), poplatnik: p.id, rok: view.rok, druh, castka, splatnost, popis: $('#pred-popis').value.trim(), ozv: n.dalsi[druh]?.ozv || '' });
    view.pid = p.id; delete view.predForm; ulozit();
  },
  'pred-smazat': (d) => {
    const n = db.poplatky, x = n.predpisy.find((q) => q.id === d.id);
    if (!confirm(`Smazat předpis ${kc(+x.castka)}? Zapsané platby zůstanou.`)) return false;
    n.predpisy.splice(n.predpisy.indexOf(x), 1); ulozit();
  },
});
