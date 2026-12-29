// Poplatky po rocich: sazby a udaje poplatnika s platnosti od roku, nedoplatky za vsechny roky, platebni vymer.
// Zakladni pole (p.osob, db.poplatky.odpady.sazba...) drzi vzdy nejnovejsi hodnoty. Starsi jsou v p.historie
// a db.poplatky.historieSazeb jako { do: rok, ...hodnoty }; pro rok r plati zaznam s nejmensim „do“ >= r, jinak zaklad.
// Nove zaznamy se jen pridavaji na konec, aby se nezmenily cesty (data-path) uz vykreslenych poli.
const POLE_ROKU = ['typ', 'osob', 'osvobozen', 'duvod', 'psi', 'psiOsvobozen', 'psiDuvod', 'psiSazba', 'ulevy', 'zaklad'];
const letosPop = () => +dnes().slice(0, 4);

DOPLNKY_DAT.push(() => {
  const n = db.poplatky;
  n.historieSazeb ??= [];
  n.vymery ??= [];
  n.odpady.ozv ??= zProfilu('ozvOdpady');
  n.psi.ozv ??= zProfilu('ozvPsi');
  n.odRoku ??= Math.min(letosPop(), ...n.platby.map((x) => +x.rok).filter((r) => r > 2000));
  for (const p of n.poplatnici) p.historie ??= [];
});

// ---------- useky platnosti ----------
function usekRoku(historie, r) {
  let j = -1;
  (historie || []).forEach((h, i) => { if (h.do >= r && (j < 0 || h.do < historie[j].do)) j = i; });
  return j;
}
const udajeRoku = (p, r) => { const j = usekRoku(p.historie, r); return j < 0 ? p : p.historie[j]; };
const sazbyPoplatku = (r) => { const j = usekRoku(db.poplatky.historieSazeb, r); return j < 0 ? db.poplatky : db.poplatky.historieSazeb[j]; };
const cestaUdaju = (p, r) => {
  const j = usekRoku(p.historie, r);
  return `poplatky.poplatnici.${db.poplatky.poplatnici.indexOf(p)}${j < 0 ? '' : `.historie.${j}`}`;
};
const cestaSazeb = (r) => { const j = usekRoku(db.poplatky.historieSazeb, r); return j < 0 ? 'poplatky' : `poplatky.historieSazeb.${j}`; };
const prvniRok = (p) => Math.max(+db.poplatky.odRoku || 0, +p?.od || 0);
// prvni rok useku, do ktereho rok r patri
const zacatekUseku = (historie, r, prvni) => Math.max(prvni, ...(historie || []).filter((h) => h.do < r).map((h) => h.do + 1));

function platnostUseku(o, r, klic = 'historie') {
  const j = usekRoku(o[klic], r);
  const konec = j < 0 ? 0 : o[klic][j].do;
  return konec === r ? `Změna se projeví jen v roce ${r}, další roky mají vlastní údaje.`
    : konec ? `Změna bude platit pro roky ${r} až ${konec}, další roky mají vlastní údaje.`
    : `Změna bude platit od roku ${r} dál.`;
}
// Zmena udaje v roce r nesmi prepsat drivejsi roky: pred zapisem se jejich hodnoty odlozi do historie.
function oddelRoky(cil, klic, r, prvni, kopie) {
  if (r > zacatekUseku(cil[klic], r, prvni)) (cil[klic] ??= []).push({ do: r - 1, ...kopie });
}
function oddelSazby(r) {
  const s = sazbyPoplatku(r);
  oddelRoky(db.poplatky, 'historieSazeb', r, +db.poplatky.odRoku || 0, structuredClone({ odpady: s.odpady, psi: s.psi }));
}
PRED_ZAPISEM.push((cesta) => {
  if (view.tab !== 'poplatky' || !view.rok) return;
  const m = /^poplatky\.poplatnici\.(\d+)\.(?:historie\.\d+\.)?(\w+)(?:\.\w+)?$/.exec(cesta);
  if (m && POLE_ROKU.includes(m[2])) {
    const p = db.poplatky.poplatnici[m[1]], u = udajeRoku(p, view.rok);
    oddelRoky(p, 'historie', view.rok, prvniRok(p), Object.fromEntries(POLE_ROKU.filter((k) => u[k] !== undefined).map((k) => [k, structuredClone(u[k])])));
    if (m[2] === 'ulevy') u.ulevy ??= {};
  } else if (m && m[2] === 'psiMesice') {
    db.poplatky.poplatnici[m[1]].psiMesice ??= {};
  } else if (/^poplatky\.(historieSazeb\.\d+\.)?(odpady|psi)\./.test(cesta)) oddelSazby(view.rok);
});

const platiVRoce = (p, r) => r >= prvniRok(p) && !(+p.do && r > +p.do);
// koho ukazat v seznamu roku: kdo v nem plati, nebo uz neco zaplatil
const vEvidenciRoku = (p, r) => platiVRoce(p, r) || zaplaceno(p, r) > 0;
// novy poplatnik se nepocita do let pred tim, ve kterem byl pridan
const odRokuNoveho = () => { const r = view.rok || letosPop(); return { historie: [], ...(r > db.poplatky.odRoku ? { od: r } : {}) }; };

document.addEventListener('change', (e) => {
  const el = e.target;
  if (el.dataset?.popSplatnost && el.value) {
    oddelSazby(view.rok);
    const n = sazbyPoplatku(view.rok), md = el.value.slice(5);
    if (el.dataset.popSplatnost === 'psi') n.psi.splatnost = md;
    else {
      n.odpady.splatky[+el.dataset.popSplatnost.split('.')[1]] = md;
      n.odpady.splatky.sort();
    }
    ulozit(); odlozPrekresleniPop();
  }
  if (el.id === 'pop-od-roku' && +el.value >= 2000 && +el.value <= letosPop() + 1) {
    db.poplatky.odRoku = +el.value;
    ulozit(); odlozPrekresleniPop();
  }
});
// prekresleni az po dobehnuti kliknuti, ktere zmenu pole vyvolalo (viz app.js)
function odlozPrekresleniPop() { cekaPrekresleni = true; if (!mysDole) setTimeout(odlozenePrekresleni, 0); }

// ---------- nedoplatky za vsechny roky ----------
// [{ r, odpady, psi, dalsi druhy..., celkem }] jen po splatnosti, od nejstarsiho roku
function dluhyPoplatnika(p) {
  const out = [];
  for (let r = +db.poplatky.odRoku; r <= letosPop(); r++) {
    const d = Object.fromEntries(KLICE_POPLATKU.map((k) => [k, dluhDruhu(p, r, k)]).filter(([k, v]) => v > 0 || k === 'odpady' || k === 'psi'));
    const celkem = Object.values(d).reduce((a, b) => a + b, 0);
    if (celkem > 0) out.push({ r, ...d, celkem });
  }
  return out;
}
const dluznici = () => jednou('pop-dluznici', () => db.poplatky.poplatnici.map((p) => ({ p, dluhy: dluhyPoplatnika(p) })).filter((x) => x.dluhy.length)
  .map((x) => ({ ...x, celkem: x.dluhy.reduce((a, d) => a + d.celkem, 0) }))
  .sort((a, b) => a.dluhy[0].r - b.dluhy[0].r || a.p.jmeno.localeCompare(b.p.jmeno, 'cs')));
// Lhuta pro stanoveni poplatku jsou 3 roky od splatnosti (danovy rad § 148), prodluzovat nebo stavet ji mohou dalsi skutecnosti.
const vymeritDo = (r, druh, p) => { const d = terminyPoplatku(r, druh, p)[0] || `${r}-12-31`; return `${+d.slice(0, 4) + 3}${d.slice(4)}`; };

// co hrozi po nezaplaceni; pravidla se od poplatku za rok 2024 zmenila (zakon c. 565/1990 Sb., § 11 a § 11c)
function pouceniNezaplaceni(roky) {
  const nove = roky.some((r) => r >= 2024), stare = roky.some((r) => r < 2024);
  return [
    nove && `Nebude-li poplatek${stare ? ' za rok 2024 a další roky' : ''} zaplacen, obecní úřad jej vyměří platebním výměrem (§ 11 odst. 2 zákona č. 565/1990 Sb., o místních poplatcích) a může jej zvýšit nejvýše o dvojnásobek rozdílu mezi částkou, která měla být zaplacena, a částkou zaplacenou do původního dne splatnosti (§ 11c téhož zákona).`,
    stare && `Nebude-li poplatek${nove ? ' za rok 2023 a dřívější' : ''} zaplacen, obecní úřad jej vyměří platebním výměrem a včas nezaplacené poplatky může zvýšit až na trojnásobek (§ 11 zákona č. 565/1990 Sb., ve znění účinném do 31. 12. 2023).`,
  ].filter(Boolean).join(' ');
}

// upozorneni v detailu poplatnika na dluhy z jinych let
function vStarsiDluhy(p, r) {
  const jine = dluhyPoplatnika(p).filter((d) => d.r !== r);
  return jine.length ? `<p class="hlaska" id="pop-jine-roky"><b>Po splatnosti i z jiných let:</b> ${jine.map((d) => `${d.r}: ${kc(d.celkem)}`).join(', ')}. <button type="button" class="link" data-act="pop-nedoplatky" data-id="${p.id}">Otevřít nedoplatky</button></p>` : '';
}

function vNedoplatky() {
  view.rok ??= letosPop();
  const seznam = dluznici(), letos = letosPop(), od = db.poplatky.odRoku;
  const hledani = bezDiakritiky(view.popHledat || '').trim();
  const jenStarsi = view.nedStarsi, ukazane = seznam.filter((x) => (!jenStarsi || x.dluhy[0].r < letos) && odpovidaHledaniPoplatnika(x.p, hledani));
  const roky = [...new Set(seznam.flatMap((x) => x.dluhy.map((d) => d.r)))].sort();
  const soucet = (l) => l.reduce((a, x) => a + x.celkem, 0);
  const starsi = seznam.reduce((a, x) => a + x.dluhy.filter((d) => d.r < letos).reduce((b, d) => b + d.celkem, 0), 0);
  const vybrany = db.poplatky.poplatnici.find((p) => p.id === view.pid);
  const radky = ukazane.map(({ p, dluhy, celkem }) => `<tr class="click ${p.id === view.pid ? 'vybrany' : ''}" data-act="pop-vybrat" data-id="${p.id}">
      <td>${esc(p.jmeno) || '<span class="muted">bez jména</span>'}<br><span class="muted">${esc(p.adresa)}${p.do ? ` · naposledy za rok ${p.do}` : ''}</span></td>
      ${roky.map((r) => { const d = dluhy.find((x) => x.r === r); return `<td class="num">${d ? kc(d.celkem) : '<span class="muted">—</span>'}</td>`; }).join('')}
      <td class="num"><b>${kc(celkem)}</b></td></tr>`).join('');
  const fs = (k, t) => `<button type="button" class="${!!jenStarsi === k ? 'on' : ''}" data-act="ned-filtr" data-s="${k ? 1 : ''}">${t}</button>`;
  const vymery = [...db.poplatky.vymery].sort((a, b) => (b.datum || '9').localeCompare(a.datum || '9'));
  const vymer = db.poplatky.vymery.find((v) => v.id === view.vymer);
  return `
    <div class="between pop-hlavicka">
      <div class="hd-levy"><h1>Poplatky</h1>${prepinacPopModulu()}</div>
      <span class="hd-pravy">${seznam.length ? '<button type="button" class="btn" data-act="ned-seznam">Vytisknout seznam</button><button type="button" class="btn" data-act="ned-upominky">Upomínky všem</button>' : ''}</span>
    </div>
    <div class="stats" style="margin-top:16px">
      <div class="stat"><b>${kc(soucet(seznam))}</b><span>po splatnosti celkem</span></div>
      <div class="stat"><b>${kc(starsi)}</b><span>z toho z minulých let</span></div>
      <div class="stat"><b>${seznam.length}</b><span>${tvar(seznam.length, 'poplatník dluží', 'poplatníci dluží', 'poplatníků dluží')}</span></div>
    </div>
    <p class="muted" style="margin-top:12px">Počítá se od roku ${od}, jen částky po splatnosti, každý rok podle svých sazeb a údajů. Vedou se poplatky od jiného roku? <button type="button" class="link" data-act="ned-sazby">Změnit v sazbách</button></p>
    ${vymer ? vVymer(vymer) : ''}
    <div class="kal-wrap">
      <div>
        <div class="card">
          <div class="between" style="margin-bottom:12px"><span class="prepinac">${fs(false, 'Všechny')}${fs(true, 'Z minulých let')}</span>
            <input type="text" id="pop-hledat" value="${esc(view.popHledat || '')}" placeholder="Hledat jméno nebo č. p.…" style="width:220px;margin:0"></div>
          ${radky ? `<table id="ned-tab"><tr><th>Poplatník</th>${roky.map((r) => `<th class="num">${r}</th>`).join('')}<th class="num">Celkem</th></tr>${radky}</table>` : `<p class="muted">${seznam.length ? 'Nic neodpovídá výběru.' : 'Nikdo nemá poplatek po splatnosti.'}</p>`}
        </div>
        ${vymery.length ? `<div class="card" id="ned-vymery"><h2>Platební výměry</h2>
          <table><tr><th>Poplatník</th><th>Poplatek</th><th class="num">Vyměřeno</th><th>Stav</th></tr>${vymery.map((v) => {
            const p = db.poplatky.poplatnici.find((q) => q.id === v.poplatnik);
            return `<tr class="click ${v.id === view.vymer ? 'vybrany' : ''}" data-act="vym-otevrit" data-id="${v.id}"><td>${esc(p?.jmeno || '')}</td><td>${nazevDruhu(v.druh)} ${v.rok}</td><td class="num">${kc(v.castka + (+v.zvyseni || 0))}</td><td>${stavVymeru(v)[1]}</td></tr>`;
          }).join('')}</table></div>` : ''}
      </div>
      <aside class="panel ${objeveni('pop-detail', view.pid || '')}">${vybrany ? vDluhyPoplatnika(vybrany) : '<h2>Detail nedoplatku</h2><p class="muted" style="margin:14px 0">Kliknutím na poplatníka zobrazíte dluhy po letech, upomínku a platební výměr.</p>'}</aside>
    </div>`;
}

function vDluhyPoplatnika(p) {
  const dluhy = dluhyPoplatnika(p);
  const radek = (d, druh) => {
    if (!d[druh]) return '';
    const v = vymerZa(p, d.r, druh), konec = vymeritDo(d.r, druh, p);
    return `<li><span><b>${kc(d[druh])}</b> · ${nazevDruhu(druh)} ${d.r}<br><span class="muted">${v ? `výměr: ${stavVymeru(v)[0]}` : `vyměřit nejpozději ${fmt(konec)}`}</span>${!v && dniDo(konec) < 180 ? ` <span class="tag ${dniDo(konec) < 0 ? 'bad' : 'warn'}">${dniDo(konec) < 0 ? 'lhůta zřejmě uplynula' : 'lhůta končí'}</span>` : ''}</span>
      <span><button type="button" class="link" data-act="pop-otevrit-rok" data-id="${p.id}" data-r="${d.r}" data-druh="${druh}">zapsat platbu</button> <button type="button" class="btn" data-act="${v ? 'vym-otevrit' : 'vym-novy'}" data-id="${v ? v.id : p.id}" data-r="${d.r}" data-druh="${druh}">${v ? 'Výměr' : 'Vyměřit'}</button></span></li>`;
  };
  return `<h2>${esc(p.jmeno) || 'bez jména'}</h2><p class="muted">${esc(p.adresa)}</p>
    ${dluhy.length ? `<ul class="list" id="ned-roky">${dluhy.map((d) => KLICE_POPLATKU.map((k) => radek(d, k)).join('')).join('')}</ul>
      <p><b>Celkem po splatnosti ${kc(dluhy.reduce((a, d) => a + d.celkem, 0))}</b></p>
      <p><button type="button" class="btn primary" data-act="ned-upominka" data-id="${p.id}">Upomínka za všechny roky</button></p>
      <p class="muted">Obvyklý postup: nejdřív neformální upomínka, a když nezaplatí, platební výměr. Lhůta pro vyměření jsou 3 roky od splatnosti (daňový řád § 148); mohou ji ovlivnit i další skutečnosti, proto ji před vyměřením ověřte.</p>` : '<p><span class="tag ok">nic po splatnosti</span></p>'}`;
}

function dokumentNedoplatky() {
  const seznam = dluznici(), roky = [...new Set(seznam.flatMap((x) => x.dluhy.map((d) => d.r)))].sort();
  return `<h1>Nedoplatky na místních poplatcích</h1><p class="center">po splatnosti ke dni ${fmt(dnes())}</p>
    <table class="doc-table" border="1" cellspacing="0" cellpadding="4" width="100%"><tr><th align="left">Poplatník</th><th align="left">Adresa</th>${roky.map((r) => `<th>${r}</th>`).join('')}<th>Celkem</th></tr>
    ${seznam.map((x) => `<tr><td>${esc(x.p.jmeno)}</td><td>${esc(x.p.adresa)}</td>${roky.map((r) => `<td align="right">${kc(x.dluhy.find((d) => d.r === r)?.celkem || 0)}</td>`).join('')}<td align="right"><b>${kc(x.celkem)}</b></td></tr>`).join('')}
    <tr><td colspan="2"><b>Celkem</b></td>${roky.map((r) => `<td align="right"><b>${kc(seznam.reduce((a, x) => a + (x.dluhy.find((d) => d.r === r)?.celkem || 0), 0))}</b></td>`).join('')}<td align="right"><b>${kc(seznam.reduce((a, x) => a + x.celkem, 0))}</b></td></tr></table>
    <p style="font-size:9.5pt"><i>Obsahuje osobní údaje, jen pro vnitřní potřebu obecního úřadu.</i></p>`;
}

// ---------- platebni vymer ----------
const vymerZa = (p, r, druh) => db.poplatky.vymery.find((v) => v.poplatnik === p.id && v.rok === r && v.druh === druh);
const posledniSplatnost = (r, druh, p) => terminyPoplatku(r, druh, p).at(-1) || `${r}-12-31`;
const zaplacenoVcas = (p, r, druh) => platbyRoku(p, r).filter((x) => druhPlatby(x) === druh && x.datum <= posledniSplatnost(r, druh, p)).reduce((a, x) => a + +x.castka, 0);
// nejvyssi zvyseni: od roku 2024 dvojnasobek rozdilu (§ 11c); drive „az na trojnasobek“ vcas nezaplacene castky, tedy take +2x
const maxZvyseni = (p, r, druh) => 2 * Math.max(0, (predpis(p, r)[druh] || 0) - zaplacenoVcas(p, r, druh));
const vymerSplatnost = (v) => (v.doruceno ? posunNaPracovni(plusDny(v.doruceno, 30)) : '');
const vymerUhrazen = (v, p) => zaplaceno(p, v.rok, v.druh) >= v.predpis && (!(+v.zvyseni) || !!v.zvyseniUhrazeno);
function stavVymeru(v) {
  const p = db.poplatky.poplatnici.find((q) => q.id === v.poplatnik), s = vymerSplatnost(v);
  const t = (text, barva) => [text, `<span class="tag ${barva}">${text}</span>`];
  if (p && vymerUhrazen(v, p)) return t('uhrazen', 'ok');
  if (!v.datum) return t('rozpracovaný', 'plain');
  if (!v.doruceno) return t('čeká na doručení', 'warn');
  return dniDo(s) < 0 ? t(`nezaplacen, splatný ${fmt(s)}`, 'bad') : t(`splatný ${fmt(s)}`, 'warn');
}

function vVymer(v) {
  const i = db.poplatky.vymery.indexOf(v), c = `poplatky.vymery.${i}`, p = db.poplatky.poplatnici.find((q) => q.id === v.poplatnik);
  const u = udajeRoku(p, v.rok), max = maxZvyseni(p, v.rok, v.druh), spis = v.spis && spisPodleId(v.spis);
  const ted = Math.max(0, (predpis(p, v.rok)[v.druh] || 0) - zaplaceno(p, v.rok, v.druh));
  const hlidky = [];
  if (!v.datum && ted !== v.castka) hlidky.push([`Nedoplatek je teď ${kc(ted)}, výměr počítá s ${kc(v.castka)}. <button type="button" class="link" data-act="vym-prepocitat" data-id="${v.id}">Přepočítat</button>`, true]);
  if (+v.zvyseni > max) hlidky.push([`Zvýšení překračuje nejvyšší přípustnou částku ${kc(max)}.`, true]);
  if (+v.zvyseni > 0 && !String(v.oduvodneni || '').trim()) hlidky.push(['Zvýšení je na úvaze úřadu a musí být odůvodněné (délka prodlení, opakované neplacení). Doplňte důvody.', true]);
  if (v.druh === 'odpady' && u.typ !== 'nemovitost' && osobPoplatnika(u) > 1) hlidky.push([`Předpis zahrnuje ${kolik(osobPoplatnika(u), 'osobu', 'osoby', 'osob')}. Poplatníkem je každá přihlášená osoba zvlášť a výměr zní na jednu z nich. Ověřte, zda je třeba vydat samostatný výměr každé, a u dětí komu ho adresovat.`, true]);
  if (dniDo(vymeritDo(v.rok, v.druh, p)) < 0 && !v.datum) hlidky.push([`Tříletá lhůta pro vyměření zřejmě uplynula ${fmt(vymeritDo(v.rok, v.druh, p))}.`, true]);
  if (!spis) hlidky.push(['Výměr potřebuje číslo jednací: založte k němu spis.', false]);
  if (!ucetObce()) hlidky.push(['Není vyplněné číslo účtu obce (Sazby a účet).', false]);
  return `<div class="card import ${objeveni('pop-vymer', v.id)}" id="vymer">
    <div class="between"><h2>Platební výměr: ${esc(p.jmeno)}, ${nazevDruhu(v.druh)} ${v.rok} ${stavVymeru(v)[1]}</h2><button type="button" class="link" data-act="vym-zavrit">zavřít</button></div>
    ${hlidky.length ? `<ul class="hlidky">${hlidky.map(([t, z]) => `<li class="${z ? 'zle' : ''}">${t}</li>`).join('')}</ul>` : ''}
    <p>Předpis za rok ${v.rok} je ${kc(v.predpis)}, vyměřuje se nezaplacená část <b>${kc(v.castka)}</b>.</p>
    <div class="row">
      <label>Zvýšení (Kč, nejvýš ${kc(max)})<input type="number" min="0" max="${max}" data-path="${c}.zvyseni" data-rr value="${+v.zvyseni || 0}"></label>
      <label>Datum vydání<input type="date" data-path="${c}.datum" data-rr value="${esc(v.datum)}"></label>
      <label>Doručeno poplatníkovi<input type="date" data-path="${c}.doruceno" data-rr value="${esc(v.doruceno)}"></label>
      ${+v.zvyseni ? `<label>Zvýšení uhrazeno<input type="date" data-path="${c}.zvyseniUhrazeno" data-rr value="${esc(v.zvyseniUhrazeno || '')}"></label>` : ''}
    </div>
    <label>Odůvodnění (doplní se do výměru)<textarea rows="4" data-path="${c}.oduvodneni" data-rr placeholder="např. Poplatník byl upomenut dne … a do vydání tohoto rozhodnutí nezaplatil.">${esc(v.oduvodneni)}</textarea></label>
    ${v.doruceno ? `<p>Náhradní lhůta splatnosti končí <b>${fmt(vymerSplatnost(v))}</b>. Úhradu poplatku zapište u poplatníka v roce ${v.rok}, zvýšení se eviduje jen tady.</p>` : ''}
    <p style="margin-top:12px"><button type="button" class="btn primary" data-act="vym-tisk" data-id="${v.id}">Zobrazit výměr</button>
      ${spis ? `<button type="button" class="btn" data-act="vym-spis" data-id="${v.id}">Otevřít spis ${esc(cisloJednaci(spis))}</button>` : `<button type="button" class="btn" data-act="vym-zalozit-spis" data-id="${v.id}">Založit spis s č. j.</button>`}
      <button type="button" class="link" data-act="vym-smazat" data-id="${v.id}">odstranit</button></p>
    <p class="muted">Text je vzor podle zákona č. 565/1990 Sb. a daňového řádu (§ 102, § 109, § 139). Než ho vydáte, projděte ho a nejisté věci ověřte.</p>
  </div>`;
}

function dokumentVymer(v) {
  const p = db.poplatky.poplatnici.find((q) => q.id === v.poplatnik), ozv = ozvPoplatku(v.druh, v.rok, p);
  const spis = v.spis && spisPodleId(v.spis), zvyseni = +v.zvyseni || 0, stare = v.rok < 2024;
  const duvody = String(v.oduvodneni || '').trim();
  return zeSablony('vymer', { 'č. j.': spis ? cisloJednaci(spis) : TECKY, rok: v.rok, poplatek: nazevPoplatku(v.druh, v.rok),
    poplatku: nazevPoplatku(v.druh, v.rok, 2), poplatník: p.jmeno, adresa: p.adresa, 'vyhláška': ozv || TECKY,
    'znění zákona': stare ? ', ve znění účinném do 31. 12. 2023' : '', 'odstavec § 11': stare ? 'odst. 1' : 'odst. 2', 'číslo výroku I': zvyseni ? 'I. ' : '',
    nezaplaceno: kc(v.castka), 'zvýšení od 2024': zvyseni && !stare ? kc(zvyseni) : null, 'zvýšení do 2023': zvyseni && stare ? kc(zvyseni) : null, celkem: kc(v.castka + zvyseni), 'variabilní symbol': vsPoplatnika(p) || '..........',
    předpis: kc(v.predpis), splatnost: splatnostSlovy(v.rok, v.druh, { p, stejnych: '' }) || TECKY,
    'ke dni': v.kDni ? fmt(v.kDni) : '..........', uhrazeno: kc(v.predpis - v.castka),
    'důvody zvýšení': duvody ? { html: odstavce(duvody) } : zvyseni ? `Důvody zvýšení: ${TECKY_DLOUHE}${TECKY}` : null, 'místo a datum': { text: vObciDne(v.datum ? fmt(v.datum) : undefined) } });
}

const otevriNedoplatky = (id) => { view = { tab: 'poplatky', popModul: 'nedoplatky', rok: letosPop(), pid: id || null }; };
Object.assign(akce, {
  'pop-nedoplatky': (d) => { otevriNedoplatky(d.id); return 'nahoru'; },
  'ned-filtr': (d) => { view.nedStarsi = !!d.s; },
  'ned-sazby': () => { view = { tab: 'poplatky', rok: letosPop(), popPanel: 'sazby' }; return 'nahoru'; },
  'ned-seznam': () => { otevritDokument({ nazev: `Nedoplatky-${dnes()}`, html: dokumentNedoplatky(), pozn: 'Obsahuje osobní údaje, jen pro vnitřní potřebu.' }); },
  'ned-upominka': (d) => {
    const p = db.poplatky.poplatnici.find((q) => q.id === d.id);
    otevritDokument({ nazev: `Upominka-${vsPoplatnika(p) || 'poplatnik'}`, sablona: 'upominka', vytvor: () => dokumentUpominky([p], (q) => dluhyPoplatnika(q).map((x) => x.r)), pozn: 'Obsahuje osobní údaje, předává se jen poplatníkovi. Před odesláním ověřte stav plateb.' });
  },
  'ned-upominky': () => {
    otevritDokument({ nazev: `Upominky-${dnes()}`, sablona: 'upominka', vytvor: () => dokumentUpominky(dluznici().map((x) => x.p), (q) => dluhyPoplatnika(q).map((x) => x.r)), pozn: 'Každá upomínka je na vlastní straně a předává se jen svému poplatníkovi. Před odesláním ověřte stav plateb.' });
  },
  'pop-otevrit-rok': (d) => { view = { tab: 'poplatky', popModul: DALSI_POPLATKY[d.druh] ? 'dalsi' : d.druh === 'psi' ? 'psi' : 'odpady', rok: +d.r, pid: d.id }; return 'nahoru'; },
  'vym-novy': (d) => {
    const p = db.poplatky.poplatnici.find((q) => q.id === d.id), r = +d.r, pr = predpis(p, r)[d.druh];
    const v = { id: uid(), poplatnik: p.id, druh: d.druh, rok: r, predpis: pr, castka: pr - zaplaceno(p, r, d.druh), kDni: dnes(), zvyseni: 0, oduvodneni: '', spis: '', datum: '', doruceno: '', zvyseniUhrazeno: '' };
    db.poplatky.vymery.push(v); view.vymer = v.id; view.pid = p.id; ulozit();
    return 'nahoru';
  },
  'vym-otevrit': (d) => {
    const v = db.poplatky.vymery.find((x) => x.id === d.id);
    if (!v) return false;
    otevriNedoplatky(v.poplatnik); view.vymer = v.id;
    return 'nahoru';
  },
  'vym-zavrit': () => { delete view.vymer; },
  'vym-prepocitat': (d) => {
    const v = db.poplatky.vymery.find((x) => x.id === d.id), p = db.poplatky.poplatnici.find((q) => q.id === v.poplatnik);
    v.predpis = predpis(p, v.rok)[v.druh] || 0; v.castka = Math.max(0, v.predpis - zaplaceno(p, v.rok, v.druh)); v.kDni = dnes(); ulozit();
  },
  'vym-tisk': (d) => {
    const v = db.poplatky.vymery.find((x) => x.id === d.id);
    otevritDokument({ nazev: `Platebni-vymer-${nazevDruhu(v.druh)}-${v.rok}`, sablona: 'vymer', vytvor: () => dokumentVymer(v), pozn: 'Vzor rozhodnutí s osobními údaji. Před vydáním doplňte datum narození a podpis a ověřte znění i stav plateb. Doručuje se do vlastních rukou nebo do datové schránky.' });
  },
  'vym-zalozit-spis': (d) => {
    const v = db.poplatky.vymery.find((x) => x.id === d.id), p = db.poplatky.poplatnici.find((q) => q.id === v.poplatnik);
    const vec = `Platební výměr na místní poplatek (${nazevDruhu(v.druh)}) za rok ${v.rok}`;
    const z = novyVlastniSpis(`${vec} – ${p.jmeno}`, '2.9', { adresat: p.jmeno });
    pridejDokument(z, { smer: 'odeslany', kdo: p.jmeno, popis: vec });
    v.spis = z.id; ulozit();
  },
  'vym-spis': (d) => { const z = spisPodleId(db.poplatky.vymery.find((x) => x.id === d.id).spis); view = { tab: 'spisy', prok: z.rok, zid: z.id, zpetView: view }; return 'nahoru'; },
  'vym-smazat': (d) => {
    const v = db.poplatky.vymery.find((x) => x.id === d.id);
    if (!confirm(`Odstranit platební výměr z evidence?${v.spis ? ' Spis zůstane.' : ''}`)) return false;
    db.poplatky.vymery.splice(db.poplatky.vymery.indexOf(v), 1); delete view.vymer; ulozit();
  },
});

// ---------- prehled a kalendar ----------
const vymeryOtevrene = () => db.poplatky.vymery.filter((v) => { const p = db.poplatky.poplatnici.find((q) => q.id === v.poplatnik); return p && v.doruceno && !vymerUhrazen(v, p); });
ZDROJE_PREHLEDU.push(() => {
  const out = [], jmenoP = (v) => db.poplatky.poplatnici.find((q) => q.id === v.poplatnik)?.jmeno || '';
  const stare = dluznici().filter((x) => x.dluhy[0].r < letosPop());
  if (stare.length) {
    const kolikKc = stare.reduce((a, x) => a + x.dluhy.filter((d) => d.r < letosPop()).reduce((b, d) => b + d.celkem, 0), 0);
    out.push([`Nedoplatky na poplatcích z minulých let: ${kolik(stare.length, 'poplatník', 'poplatníci', 'poplatníků')}, ${kc(kolikKc)}`, '<span class="tag warn">poplatky</span>', { act: 'pop-nedoplatky' }]);
  }
  for (const v of vymeryOtevrene()) out.push([`Platební výměr, ${jmenoP(v)}: konec náhradní lhůty`, tagTermin(vymerSplatnost(v)), { act: 'vym-otevrit', id: v.id }, vymerSplatnost(v)]);
  return out;
});
ZDROJE_KALENDARE.push((d) => podleDne('kal-vymery', d, () => vymeryOtevrene().map((v) => [vymerSplatnost(v), v]))
  .map((v) => ({ typ: 'lhuta', key: 'vymer:' + v.id, text: `Splatnost platebního výměru (${nazevDruhu(v.druh)} ${v.rok})`, popis: '', odkaz: { act: 'vym-otevrit', id: v.id, text: 'Otevřít výměr' } })));
