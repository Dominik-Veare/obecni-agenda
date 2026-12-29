// Projekty obce: postup krok za krokem, spisy a korespondence, dotace a penize na jednom miste.
// Projekt nema vlastni prilohy ani cisla jednaci: dokumenty zustavaji ve spisech (posta.js), projekt na ne jen odkazuje.
const STAVY_PROJEKTU = { priprava: 'Příprava', realizace: 'Realizace', udrzitelnost: 'Udržitelnost', ukonceno: 'Ukončeno', zruseno: 'Zrušeno' };
const STAVY_DOTACE = { zvazuje: 'Zvažuje se', podano: 'Žádost podána', schvaleno: 'Schváleno', smlouva: 'Smlouva uzavřena', vyuctovano: 'Vyúčtováno', zamitnuto: 'Neposkytnuta' };
const LHUTY_DOTACE = { lhutaPodani: 'Konec příjmu žádostí', podano: 'Žádost podána', rozhodnutiDo: 'Rozhodnutí nejpozději', smlouva: 'Smlouva podepsána', realizaceDo: 'Dokončit do', dokonceno: 'Skutečně dokončeno', vyuctovaniDo: 'Vyúčtovat do', udrzitelnostDo: 'Udržitelnost do' };

// Typ projektu urcuje postup: faze, kroky a z ceho se projekt sklada. Typ s „den“ ma harmonogram pocitany od zvoleneho dne (krok sablony ma „dni“).
const TYPY_PROJEKTU = {
  akce: { nazev: 'Stavba, oprava, nákup', faze: FAZE_PROJEKTU, soucasti: SOUCASTI_PROJEKTU, soucastiPopis: 'Z čeho se projekt skládá', kroky: KROKY_PROJEKTU, spisy: ['stavba', 'zakazka', 'dotace'],
    misto: ['Místo, pozemky', 'parc. č. …, k. ú. …'], poznamka: 'Postup je orientační pomůcka, závazné jsou předpisy a smlouva o dotaci. Ověřeno k 1. 12. 2026.' },
  volby: { nazev: 'Volby (harmonogram ke dni voleb)', faze: FAZE_VOLEB, soucasti: DRUHY_VOLEB, soucastiPopis: 'Které volby se konají', kroky: KROKY_VOLEB, spisy: ['volby'], den: 'První den voleb',
    misto: ['Volební místnost', 'adresa volební místnosti'], poznamka: 'Harmonogram je orientační. Termíny jsou předvyplněné podle obvyklých lhůt a každý je třeba ověřit podle harmonogramu úkolů a lhůt, který pro dané volby vydává Ministerstvo vnitra (zákon č. 88/2024 Sb., o správě voleb, a příslušný volební zákon).' },
};
const typProjektu = (p) => TYPY_PROJEKTU[p.typ] || TYPY_PROJEKTU.akce;
const VSECHNY_KROKY = Object.values(TYPY_PROJEKTU).flatMap((t) => t.kroky);
const nazevSoucasti = (p, k) => typProjektu(p).soucasti[k] || k;
const popisPosunu = (dni) => (dni === 0 ? 'první den voleb' : `${kolik(Math.abs(dni), 'den', 'dny', 'dnů')} ${dni < 0 ? 'před prvním dnem' : 'po prvním dni'}`);
// Terminy kroku podle zvoleneho dne: vyplni prazdne a prepocita ty, ktere uzivatel od posledniho vypoctu nezmenil.
function terminyPodleDne(p) {
  if (!typProjektu(p).den || !p.den) return;
  for (const k of p.kroky) {
    const s = sablonaKroku(k);
    if (s.dni === undefined) continue;
    if (!k.termin || (p.denPouzity && k.termin === plusDny(p.denPouzity, s.dni))) k.termin = plusDny(p.den, s.dni);
  }
  p.denPouzity = p.den;
}

const projektPodleId = (id) => db.projekty.find((p) => p.id === id);
const otevrenyProjekt = () => projektPodleId(view.prid);
const projektSpisu = (idSpisu) => db.projekty.find((p) => p.spisy.some((s) => s.id === idSpisu));
const spisyProjektu = (p) => p.spisy.map((s) => ({ ...s, z: spisPodleId(s.id) })).filter((s) => s.z);
const spisDruhu = (p, druh) => spisyProjektu(p).find((s) => s.druh === druh)?.z;
const projektBezi = (p) => !['ukonceno', 'zruseno'].includes(p.stav);
const sablonaKroku = (k) => VSECHNY_KROKY.find((x) => x.kod === k.kod) || {};
// projekt jen z nakupu vybaveni nema stavebni kroky
const jenNakup = (p) => p.soucasti.length > 0 && p.soucasti.every((x) => x === 'nakup');
const ziveDotace = (p) => p.dotace.filter((d) => d.stav !== 'zamitnuto');
const aktivniKroky = (p) => p.kroky.map((k, i) => ({ k, i, s: sablonaKroku(k) }))
  .filter(({ k, s }) => !k.odebran && (!s.pro || s.pro.some((x) => p.soucasti.includes(x))) && (s.jen !== 'dotace' || ziveDotace(p).length) && (s.jen !== 'stavba' || !jenNakup(p)));
const rozsahProjektu = (p) => p.popis?.trim() || p.soucasti.map((x) => nazevSoucasti(p, x).toLowerCase()).join('; ') || '[popis rozsahu]';
const dosadTexty = (p, t) => t.replaceAll('{obec}', db.obec.nazev).replaceAll('{projekt}', p.nazev).replaceAll('{misto}', p.misto || (typProjektu(p).den ? '[adresa]' : '[parcely, k. ú.]')).replaceAll('{den}', p.den ? fmt(p.den) : '[den voleb]').replaceAll('{rozsah}', rozsahProjektu(p)).replaceAll('{program}', ziveDotace(p)[0]?.nazev || '[název programu]');

function doplnitProjekty() {
  db.projekty ??= [];
  for (const p of db.projekty) {
    for (const k of ['spisy', 'dotace', 'rozpocet', 'zapisky', 'kroky']) p[k] ??= [];
    p.popis ??= '';
    p.typ ??= 'akce';
    p.den ??= '';
    // verze 1.6.0: projekt mel sablonu (autobusova zastavka / jiny), dnes se sklada ze soucasti
    p.soucasti ??= p.sablona === 'zastavka' ? (p.nastupiste ? ['zastavka', 'chodnik'] : ['zastavka']) : [];
    for (const r of p.rozpocet) r.uzn ??= r.uznatelne ? p.dotace.map((d) => d.id) : [];
    doplnitKroky(p);
  }
}
// doplni projektu chybejici kroky z postupu a seradi je; vlastni kroky uzivatele zustavaji na konci
function doplnitKroky(p) {
  for (const k of p.kroky) if (k.kod === 'projekt-nastupiste') k.kod = 'dokumentace';
  const sablona = typProjektu(p).kroky;
  for (const s of sablona) {
    const k = p.kroky.find((x) => x.kod === s.kod);
    if (k) { k.nazev = s.nazev; k.faze = s.faze; }
    else p.kroky.push({ id: uid(), kod: s.kod, faze: s.faze, nazev: s.nazev, termin: '', hotovo: '', poznamka: '', podbod: '' });
  }
  const poradi = (k) => { const i = sablona.findIndex((s) => s.kod === k.kod); return i < 0 ? 999 : i; };
  p.kroky.sort((a, b) => poradi(a) - poradi(b));
}

function novaDotace(klic) {
  const s = PROGRAMY_DOTACI[klic];
  return { id: uid(), program: klic, nazev: s.nazev, poskytovatel: s.poskytovatel, stav: 'zvazuje', podil: s.podil || null, strop: s.strop || null, minimum: s.minimum || null, pozadovano: null, schvaleno: null,
    lhutaPodani: s.lhutaPodani, podano: '', rozhodnutiDo: '', smlouva: '', realizaceDo: '', dokonceno: '', vyuctovaniDo: '', udrzitelnostDo: '' };
}
function novyProjekt({ nazev, soucasti, dotace, typ = 'akce', den = '' }) {
  const p = { id: uid(), typ: TYPY_PROJEKTU[typ] ? typ : 'akce', den, nazev, soucasti, popis: '', misto: '', stav: 'priprava', zalozeno: dnes(), spisy: [], dotace: dotace ? [novaDotace(dotace)] : [], rozpocet: [], zapisky: [], kroky: [] };
  doplnitKroky(p);
  terminyPodleDne(p);
  db.projekty.push(p);
  return p;
}

// ---------- penize ----------
function penizeProjektu(p) {
  const soucet = (k, f = () => true) => p.rozpocet.filter(f).reduce((s, r) => s + (r[k] || 0), 0);
  return { plan: soucet('plan'), skutecne: soucet('skutecnost'),
    uznatelne: (d) => soucet('plan', (r) => r.uzn.includes(d.id)), skutecneUznatelne: (d) => soucet('skutecnost', (r) => r.uzn.includes(d.id)) };
}
// s jakou castkou dotace se pocita: schvalena, jinak pozadovana (nejvys mozna), jinak nejvys mozna
const pocitanaDotace = (d, m) => { const max = maxDotace(d, m.uznatelne(d)); return d.schvaleno || (d.pozadovano ? Math.min(d.pozadovano, max) : d.podil || d.strop ? max : 0); };
// nejvyssi mozna dotace z uznatelnych nakladu (procento a strop programu)
function maxDotace(d, uznatelne) {
  const zPodilu = d.podil ? Math.floor(uznatelne * d.podil / 100) : uznatelne;
  return d.strop ? Math.min(zPodilu, d.strop) : zPodilu;
}
// data, ktera se daji dopocitat z podminek programu
function dopocty(d) {
  const s = PROGRAMY_DOTACI[d.program] || {}, out = {};
  if (s.rozhodnutiDni && d.podano) out.rozhodnutiDo = plusDny(d.podano, s.rozhodnutiDni);
  if (s.realizaceMesice && d.smlouva) out.realizaceDo = plusMesice(d.smlouva, s.realizaceMesice);
  if (s.udrzitelnostRoky && d.dokonceno) out.udrzitelnostDo = plusMesice(d.dokonceno, 12 * s.udrzitelnostRoky);
  return out;
}

// vsechny hlidane terminy projektu: pro kalendar a prehled
function lhutyProjektu() {
  const out = [];
  for (const p of db.projekty.filter(projektBezi)) {
    for (const { k } of aktivniKroky(p)) if (k.termin) out.push({ datum: k.termin, text: `${p.nazev}: ${k.nazev}`, hotovo: !!k.hotovo, odkaz: `${p.id}:${k.id}` });
    if (typProjektu(p).den && p.den) out.push({ datum: p.den, text: `${p.nazev}: ${typProjektu(p).den.toLowerCase()}`, hotovo: dniDo(p.den) < 0, odkaz: `${p.id}:den` });
    for (const d of ziveDotace(p)) {
      const pridej = (den, text, hotovo) => { if (den) out.push({ datum: den, text: `${p.nazev}: ${text}`, hotovo, odkaz: `${p.id}:` }); };
      pridej(d.lhutaPodani, 'konec příjmu žádostí o dotaci', !!d.podano || d.stav !== 'zvazuje');
      pridej(d.rozhodnutiDo, 'poskytovatel má rozhodnout o dotaci', d.stav !== 'podano');
      pridej(d.realizaceDo, 'dokončit projekt podle smlouvy o dotaci', !!d.dokonceno);
      pridej(d.vyuctovaniDo, 'vyúčtovat dotaci', d.stav === 'vyuctovano');
      pridej(d.udrzitelnostDo, 'konec udržitelnosti dotace', false);
    }
  }
  return out;
}

// na co si dat v projektu pozor prave ted
function hlidkyProjektu(p) {
  const out = [], krok = (kod) => p.kroky.find((k) => k.kod === kod), hotovy = (kod) => !!(krok(kod)?.hotovo || krok(kod)?.odebran);
  const m = penizeProjektu(p), spis = spisDruhu(p, 'dotace');
  const typ = typProjektu(p);
  if (typ.den && !p.den) out.push(`Doplňte ${typ.den.toLowerCase()}, podle něj se vyplní termíny kroků.`);
  if (!typ.den && !p.misto) out.push('Doplňte pozemky (čísla parcel a katastrální území), vkládají se do dopisů a usnesení.');
  if (!p.soucasti.length) out.push(typ.den ? 'Zaškrtněte, které volby se konají, doplní se podle nich další kroky.' : 'Zaškrtněte součásti projektu, doplní se podle nich další kroky.');
  for (const r of p.rozpocet) if (r.uzn.filter((x) => ziveDotace(p).some((d) => d.id === x)).length > 1) out.push(`Položka „${r.nazev || 'bez názvu'}“ je označená pro více dotací. Stejný náklad nelze uhradit dvakrát, ověřte kombinaci u poskytovatelů.`);
  for (const { z } of spisyProjektu(p)) for (const d of z.dokumenty) if (d.smer === 'odeslany' && /\[[^\]]+\]/.test(`${d.kdo} ${d.text || ''}`)) out.push(`Dopis ${cisloDokumentu(z, d)} má nedoplněná místa v hranatých závorkách.`);
  for (const d of ziveDotace(p)) {
    const uznatelne = m.uznatelne(d), skutecne = m.skutecneUznatelne(d), max = maxDotace(d, uznatelne);
    if (d.lhutaPodani && !d.podano && d.stav === 'zvazuje' && dniDo(d.lhutaPodani) < 0) out.push(`${d.nazev}: příjem žádostí skončil ${fmt(d.lhutaPodani)}.`);
    if (d.program === 'sfdi' && d.stav === 'zvazuje' && dniDo(d.lhutaPodani) >= 0 && dniDo(d.lhutaPodani) <= 60 && !hotovy('povoleni')) out.push(`${d.nazev}: žádosti do ${fmt(d.lhutaPodani)} a musí být doloženo povolení stavby, které v postupu není odškrtnuté.`);
    if (d.pozadovano && uznatelne && d.pozadovano > max) out.push(`Požadovaná dotace ${kc(d.pozadovano)} je vyšší, než dovoluje program při uznatelných nákladech ${kc(uznatelne)} (nejvýše ${kc(max)}).`);
    if (d.minimum && uznatelne && max < d.minimum) out.push(`${d.nazev}: z uznatelných nákladů ${kc(uznatelne)} vychází dotace ${kc(max)}, program dává nejméně ${kc(d.minimum)}.`);
    if (d.program === 'fov' && (d.podano || hotovy('zadost'))) {
      for (const [kod, co] of [['smlouva', 'podepsaná smlouva o dílo'], ['stavebni-urad', 'potvrzení stavebního úřadu'], ['vlastnik', 'ověření vlastnictví v katastru']]) if (krok(kod) && !hotovy(kod)) out.push(`Žádost je podaná, ale v postupu není odškrtnuto: ${co}. Je to povinná příloha.`);
    }
    if (d.schvaleno && d.podil && skutecne && d.schvaleno > maxDotace(d, skutecne)) out.push(`${d.nazev}: skutečné uznatelné náklady zatím nestačí na celou dotaci. Při konečných ${kc(skutecne)} by šlo ponechat nejvýše ${kc(maxDotace(d, skutecne))}.`);
    for (const [pole, den] of Object.entries(dopocty(d))) if (!d[pole]) out.push(`U dotace doplňte „${LHUTY_DOTACE[pole]}“ (podle programu vychází ${fmt(den)}).`);
    if (d.stav === 'smlouva' && !d.vyuctovaniDo) out.push('Doplňte termín vyúčtování ze smlouvy o dotaci.');
    if (!spis && d.stav !== 'zvazuje') out.push('Dotace nemá založený spis.');
    if (spis?.vyrizeno && (!d.udrzitelnostDo || d.udrzitelnostDo > dnes())) out.push(`Spis dotace č. j. ${cisloJednaci(spis)} je označený jako vyřízený, ale dotace ještě neskončila (vyúčtování, udržitelnost).`);
  }
  return [...new Set(out)];
}

// ---------- seznam ----------
function vProjekty() {
  const p = view.prid && otevrenyProjekt();
  if (p) return vProjekt(p);
  const rows = [...db.projekty].sort((a, b) => (projektBezi(b) - projektBezi(a)) || (b.zalozeno || '').localeCompare(a.zalozeno || '')).map((x) => {
    const k = aktivniKroky(x), hotovo = k.filter(({ k: y }) => y.hotovo).length, dalsi = k.find(({ k: y }) => !y.hotovo)?.k;
    return `<tr class="click" data-act="prj-otevrit" data-id="${x.id}"><td>${esc(x.nazev)}<br><span class="muted" style="font-weight:400">${esc(x.soucasti.map((s) => nazevSoucasti(x, s)).join(' · ')) || 'součásti nezadány'}${typProjektu(x).den && x.den ? ` · ${fmt(x.den)}` : ''}</span></td>
      <td>${STAVY_PROJEKTU[x.stav]}</td><td class="num">${hotovo} / ${k.length}</td><td>${projektBezi(x) && dalsi ? `${esc(dalsi.nazev)}${dalsi.termin ? '<br>' + tagTermin(dalsi.termin) : ''}` : '<span class="muted">—</span>'}</td></tr>`;
  }).join('');
  return `<div class="between"><h1>Projekty</h1><button class="btn primary" data-act="prj-novy">+ Nový projekt</button></div>
    ${view.prnovy ? `<div class="card import ${objeveni('prj-novy')}"><div class="between"><h2>Nový projekt</h2><button class="link" data-act="prj-novy">zrušit</button></div>
      <div class="row"><label>Druh<select id="prj-typ">${Object.entries(TYPY_PROJEKTU).map(([k, t]) => `<option value="${k}">${t.nazev}</option>`).join('')}</select></label>
        <label style="flex:2">Název<input type="text" id="prj-nazev" placeholder="např. Oprava návsi"></label>
        <label class="prj-jen" data-typ="volby" hidden>První den voleb<input type="date" id="prj-den"></label>
        <label class="prj-jen" data-typ="akce">Dotace<select id="prj-dotace"><option value="">zatím bez dotace</option>${programyDotaci().map(([k, s]) => `<option value="${k}">${esc(s.nazev) || 'jiný program'}</option>`).join('')}</select></label></div>
      ${Object.entries(TYPY_PROJEKTU).map(([tk, t]) => `<div class="prj-jen" data-typ="${tk}" ${tk === 'akce' ? '' : 'hidden'}><p style="margin:14px 0 0" class="muted">${t.soucastiPopis} (jde kdykoli změnit)</p>
        <div>${Object.entries(t.soucasti).map(([k, n]) => `<label class="inline"><input type="checkbox" class="prj-soucast" value="${k}"> ${n}</label>`).join('')}</div></div>`).join('')}
      <p><button class="btn primary" data-act="prj-zalozit">Založit projekt</button></p>
      <p class="muted">Založí se jen postup. Spisy s čísly jednacími založíte v projektu, až je budete potřebovat.</p></div>` : ''}
    <div class="card">${rows ? `<table><tr><th>Projekt</th><th>Stav</th><th class="num">Kroků</th><th>Další krok</th></tr>${rows}</table>` : '<p class="muted">Zatím žádný projekt. Projekt drží pohromadě postup, spisy, dotaci a peníze jedné akce obce.</p>'}</div>
    <p>${navodOdkaz('stavba-obce', 'Právní opora: projekt obce')} ${navodOdkaz('dotace', 'Dotace')} ${navodOdkaz('zakazka-maleho-rozsahu', 'Zakázka malého rozsahu')}</p>`;
}

// ---------- detail ----------
function vProjekt(p) {
  const c = `projekty.${db.projekty.indexOf(p)}`, typ = typProjektu(p);
  view.pt ??= 'postup';
  const t = (k, n) => `<button class="${view.pt === k ? 'on' : ''}" data-act="prj-pohled" data-p="${k}">${n}</button>`;
  const hlidky = projektBezi(p) ? hlidkyProjektu(p) : [];
  const obsah = { postup: vProjektPostup, spisy: vProjektSpisy, penize: vProjektPenize, zapisky: vProjektZapisky }[view.pt](p, c);
  return `<div class="between noprint"><button class="btn" data-act="prj-zpet">← Všechny projekty</button><button class="btn" data-act="prj-prehled">Přehled projektu (tisk)</button></div>
    <p class="eyebrow" style="margin-top:18px">${typ.den ? 'Volby' : 'Projekt'} · ${STAVY_PROJEKTU[p.stav]}${typ.den && p.den ? ` · ${dniDo(p.den) >= 0 ? `za ${kolik(dniDo(p.den), 'den', 'dny', 'dnů')}` : 'proběhly'}` : ''}</p>
    <h1 style="margin-bottom:6px">${esc(p.nazev) || 'Projekt bez názvu'}</h1>
    <div class="row"><label style="flex:2">Název<input type="text" data-path="${c}.nazev" data-rr value="${esc(p.nazev)}"></label>
      <label style="flex:2">${typ.misto[0]}<input type="text" data-path="${c}.misto" data-rr value="${esc(p.misto)}" placeholder="${typ.misto[1]}"></label>
      ${typ.den ? `<label>${typ.den}<input type="date" data-path="${c}.den" data-rr data-prj-den="${p.id}" value="${esc(p.den)}"></label>` : ''}
      <label>Stav<select data-path="${c}.stav" data-rr>${Object.entries(STAVY_PROJEKTU).map(([k, n]) => `<option value="${k}" ${k === p.stav ? 'selected' : ''}>${n}</option>`).join('')}</select></label></div>
    <label>Stručný popis (vkládá se do dopisů a usnesení jako rozsah)<textarea data-path="${c}.popis" style="min-height:44px">${esc(p.popis)}</textarea></label>
    <div>${Object.entries(typ.soucasti).map(([k, n]) => `<label class="inline"><input type="checkbox" data-toggle="${c}.soucasti" value="${k}" ${p.soucasti.includes(k) ? 'checked' : ''}> ${n}</label>`).join('')}</div>
    ${hlidky.length ? `<div class="prj-hlidky"><h2>Na co si dát pozor</h2><ul>${hlidky.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
    <div style="margin:22px 0"><span class="prepinac">${t('postup', 'Postup')}${t('spisy', `Spisy a korespondence (${spisyProjektu(p).length})`)}${t('penize', 'Dotace a peníze')}${t('zapisky', 'Zápisky')}</span></div>
    <div class="${objeveni('prj-pohled', view.pt)}">${obsah}</div>`;
}

function vProjektPostup(p, c) {
  const vse = aktivniKroky(p);
  const naRade = vse.find(({ k }) => !k.hotovo)?.k.id;
  const vsechna = vsechnaUsneseni();
  const telo = ({ k, i, s }) => {
    const kc2 = `${c}.kroky.${i}`, u = k.podbod && vsechna.find((x) => x.b.id === k.podbod), spis = s.spis && spisDruhu(p, s.spis);
    return `<div class="krok-telo">
      ${s.proc ? `<p>${esc(s.proc)}</p>` : `<label>Název<input type="text" data-path="${kc2}.nazev" data-rr value="${esc(k.nazev)}"></label>`}
      ${s.dni !== undefined ? `<p class="muted">Předvyplněný termín: ${popisPosunu(s.dni)}${p.den ? `, tedy ${fmt(plusDny(p.den, s.dni))}` : ''}. ${OVERIT_LHUTU}
        ${p.den && k.termin !== plusDny(p.den, s.dni) ? `<button class="link" data-act="prj-termin-sablony" data-k="${k.id}">vrátit předvyplněný termín</button>` : ''}</p>` : ''}
      ${s.jak ? `<ul>${dosadObec(s.jak).map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
      ${s.pravo ? `<p class="muted">${s.pravo.map(([text, url]) => `<a href="${url}" target="_blank" rel="noopener">${esc(text)}</a>`).join('<br>')}</p>` : ''}
      <div class="row"><label>Termín<input type="date" data-path="${kc2}.termin" data-rr value="${esc(k.termin)}"></label><label>Hotovo dne<input type="date" data-path="${kc2}.hotovo" data-rr value="${esc(k.hotovo)}"></label></div>
      <label>Poznámka<textarea data-path="${kc2}.poznamka" style="min-height:44px">${esc(k.poznamka)}</textarea></label>
      <p class="dok-akce">${s.dopis ? `<button class="btn" data-act="prj-dopis" data-k="${k.id}">Připravit dopis do spisu</button>` : ''}
        ${s.usneseni && !u ? `<button class="btn" data-act="prj-usneseni" data-k="${k.id}">Vložit návrh usnesení do zasedání</button>` : ''}
        ${u ? `<a class="btn" href="#" data-act="otevrit" data-id="${u.z.id}" data-cil="${u.b.id}">Usnesení č. ${esc(u.cislo)} (${!hlasovalo(u.b) ? 'nehlasováno' : schvaleno(u.b, u.z) ? 'schváleno' : 'nepřijato'})</a>` : ''}
        ${spis ? `<button class="btn" data-act="posta-otevrit" data-id="${spis.id}">Spis č. j. ${esc(cisloJednaci(spis))}</button>` : ''}
        ${navodOdkaz(s.navod)} <button class="link" data-act="prj-krok-smazat" data-k="${k.id}">odebrat krok</button></p></div>`;
  };
  const faze = Object.entries(typProjektu(p).faze).map(([f, nazev]) => {
    const kroky = vse.filter(({ k }) => k.faze === f);
    if (!kroky.length) return '';
    return `<div class="card"><h2>${nazev} (${kroky.filter(({ k }) => k.hotovo).length}/${kroky.length})</h2>${kroky.map((x) => {
      const { k } = x, otevreny = view.krok === k.id;
      return `<div class="krok ${otevreny ? `otevreny ${objeveni('krok-otevreny', k.id)}` : ''} ${k.hotovo ? 'hotovy' : ''}" id="u-${k.id}">
        <div class="krok-hd"><input type="checkbox" data-act="prj-hotovo" data-k="${k.id}" ${k.hotovo ? 'checked' : ''} aria-label="Hotovo: ${esc(k.nazev)}">
          <button class="krok-nazev" data-act="prj-krok" data-k="${k.id}" aria-expanded="${otevreny}">${esc(k.nazev) || 'Krok bez názvu'}</button>
          ${k.hotovo ? `<span class="tag ok">${fmt(k.hotovo)}</span>` : k.termin ? tagTermin(k.termin) : k.id === naRade ? '<span class="tag warn">na řadě</span>' : ''}</div>
        ${otevreny ? telo(x) : ''}</div>`;
    }).join('')}<p><button class="link" data-act="prj-krok-pridat" data-f="${f}">+ vlastní krok</button></p></div>`;
  }).join('');
  const odebrane = p.kroky.filter((k) => k.odebran);
  return `${faze}
    ${odebrane.length ? `<div class="card"><h2>Odebrané kroky</h2><p class="muted">${odebrane.map((k) => `${esc(k.nazev)} <button class="link" data-act="prj-krok-vratit" data-k="${k.id}">vrátit</button>`).join('<br>')}</p></div>` : ''}
    <p class="muted">${typProjektu(p).poznamka}</p>
    <p class="noprint"><button class="link" data-act="prj-smazat">Smazat projekt</button></p>`;
}

function vProjektSpisy(p) {
  const spisy = spisyProjektu(p);
  const odkaz = (z) => `<a href="#" data-act="posta-otevrit" data-id="${z.id}">č. j. ${esc(cisloJednaci(z))}</a><br>${stavZaznamu(z)}`;
  const odpojit = (z) => `<button class="link" data-act="prj-spis-odpojit" data-id="${z.id}">odpojit</button>`;
  const potreba = Object.entries(SPISY_PROJEKTU).filter(([k]) => typProjektu(p).spisy.includes(k) && (k !== 'dotace' || ziveDotace(p).length));
  const radky = potreba.map(([k, s]) => {
    const z = spisDruhu(p, k), pl = polozkaPlanu(s.znak);
    return `<tr><td><b>${s.nazev}</b><br><span class="muted">${s.popis}${pl ? `<br>Spisový znak ${esc(pl.znak)} ${esc(pl.nazev)}, ${pl.skart}/${pl.lhuta}` : ''}</span></td>
      <td style="white-space:nowrap">${z ? odkaz(z) : `<button class="btn primary" data-act="prj-spis-zalozit" data-d="${k}">Založit spis</button>`}</td><td>${z ? odpojit(z) : ''}</td></tr>`;
  }).join('');
  const hlavni = potreba.map(([k]) => spisDruhu(p, k));
  const dalsi = spisy.filter((x) => !hlavni.includes(x.z)).map((x) => `<tr><td>${esc(x.z.vec) || 'bez popisu'}</td><td style="white-space:nowrap">${odkaz(x.z)}</td><td>${odpojit(x.z)}</td></tr>`).join('');
  const volne = db.posta.zaznamy.filter((z) => !z.zruseno && !projektSpisu(z.id)).sort((a, b) => (b.rok - a.rok) || (b.poradi - a.poradi));
  const doky = spisy.flatMap((x) => x.z.dokumenty.map((d) => ({ z: x.z, d }))).sort((a, b) => (b.d.datum || '').localeCompare(a.d.datum || '') || (b.d.c - a.d.c));
  return `<div class="card"><h2>Spisy projektu</h2><table><tr><th>K čemu</th><th>Číslo jednací</th><th></th></tr>${radky}${dalsi}</table>
      <div class="row"><label style="max-width:260px">Připojit existující spis jako<select id="prj-pripojit-druh"><option value="">další spis</option>${potreba.filter(([k]) => !spisDruhu(p, k)).map(([k, s]) => `<option value="${k}">${s.nazev}</option>`).join('')}</select></label>
        <label style="max-width:460px">Spis<select data-act-change="prj-pripojit"><option value="">Vybrat…</option>${volne.map((z) => `<option value="${z.id}">${esc(cisloJednaci(z))} · ${esc((z.vec || 'bez popisu').slice(0, 60))}</option>`).join('')}</select></label></div>
      <p class="muted">Nový spis dostane další číslo jednací v řadě obce. Zapište ho i do podacího deníku, který je oficiální evidencí. Došlé odpovědi přiřazujte v Poště k těmto číslům, objeví se pak tady.</p></div>
    <div class="card"><h2>Korespondence projektu (${doky.length})</h2>${doky.length ? `<table><tr><th>Číslo</th><th>Datum</th><th>Dokument</th></tr>${doky.map(({ z, d }) => `<tr class="click" data-act="prj-dokument" data-id="${z.id}" data-d="${d.id}"><td style="white-space:nowrap">${esc(cisloDokumentu(z, d))}</td><td style="white-space:nowrap">${fmt(d.datum)}</td>
      <td><span class="chip ${SMER_CHIP[d.smer]}" style="display:inline-block;width:auto;margin:0 8px 0 0">${SMERY[d.smer]}</span>${esc(d.popis) || 'bez popisu'} ${d.smer === 'odeslany' ? vypravaStav(d) : ''}${d.kdo ? `<br><span class="muted">${esc(d.kdo)}</span>` : ''}${d.soubory?.length ? `<br><span class="muted">souborů: ${d.soubory.length}</span>` : ''}</td></tr>`).join('')}</table>` : '<p class="muted">Zatím nic. Dokumenty se tu řadí podle data ze všech spisů projektu.</p>'}</div>`;
}

function vProjektPenize(p, c) {
  const m = penizeProjektu(p);
  const dotace = p.dotace.map((d, i) => {
    const dc = `${c}.dotace.${i}`, s = PROGRAMY_DOTACI[d.program] || {}, uznatelne = m.uznatelne(d), max = maxDotace(d, uznatelne), dop = dopocty(d);
    const cislo = (k, n) => `<label>${n}<input type="number" min="0" step="0.01" class="siroke" data-path="${dc}.${k}" data-rr value="${d[k] ?? ''}"></label>`;
    return `<div class="card"><div class="between"><h2>${esc(d.nazev) || 'Dotace'}</h2><button class="link" data-act="prj-dotace-smazat" data-i="${i}">odebrat</button></div>
      <div class="row"><label style="flex:2">Program<input type="text" data-path="${dc}.nazev" data-rr value="${esc(d.nazev)}"></label><label style="flex:2">Poskytovatel<input type="text" data-path="${dc}.poskytovatel" value="${esc(d.poskytovatel)}"></label>
        <label>Stav<select data-path="${dc}.stav" data-rr>${Object.entries(STAVY_DOTACE).map(([k, n]) => `<option value="${k}" ${k === d.stav ? 'selected' : ''}>${n}</option>`).join('')}</select></label></div>
      <div class="row">${cislo('podil', 'Nejvýše %')}${cislo('strop', 'Nejvýše Kč')}${cislo('minimum', 'Nejméně Kč')}${cislo('pozadovano', 'Požadováno Kč')}${cislo('schvaleno', 'Schváleno Kč')}</div>
      ${d.podil || d.strop ? `<p>Z uznatelných nákladů ${kc(uznatelne)} vychází dotace nejvýše <b>${kc(max)}</b>.${d.minimum ? ` Program dává nejméně ${kc(d.minimum)}.` : ''}</p>` : '<p class="muted">Pro výpočet dotace zadejte nejvyšší procento nebo částku podle pravidel programu.</p>'}
      <div class="prj-lhuty">${Object.entries(LHUTY_DOTACE).map(([k, n]) => `<div><label>${n}<input type="date" data-path="${dc}.${k}" data-rr value="${esc(d[k])}"></label>${dop[k] && dop[k] !== d[k] ? `<button class="link" data-act="prj-dopln" data-i="${i}" data-p="${k}" data-v="${dop[k]}">podle programu ${fmt(dop[k])}</button>` : ''}</div>`).join('')}</div>
      <p class="muted">Po podpisu smlouvy o dotaci přepište termíny podle ní, má přednost před programem.</p>
      ${s.podminky?.length ? `<h2 style="margin-top:20px">Podmínky programu</h2><ul class="prj-podminky">${s.podminky.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
      ${s.odkaz ? `<p><a href="${s.odkaz}" target="_blank" rel="noopener">Text programu</a> ${navodOdkaz('dotace')}</p>` : ''}</div>`;
  }).join('');
  return `<div class="stats"><div><span>Plán</span><b>${kc(m.plan)}</b><small>podíl obce asi ${kc(Math.max(0, m.plan - ziveDotace(p).reduce((x, d) => x + pocitanaDotace(d, m), 0)))}</small></div><div><span>Skutečnost</span><b>${kc(m.skutecne)}</b><small>podle zadaných částek</small></div>
      <div><span>Dotace</span><b>${kc(ziveDotace(p).reduce((x, d) => x + (d.schvaleno || 0), 0))}</b><small>schváleno</small></div></div>
    <div class="card"><div class="between"><h2>Rozpočet projektu</h2><button class="btn" data-act="prj-polozka">+ Položka</button></div>
      ${p.rozpocet.length ? `<table><tr><th>Položka</th><th>Plán Kč</th><th>Skutečnost Kč</th>${p.dotace.length ? '<th>Uznatelné pro</th>' : ''}<th></th></tr>${p.rozpocet.map((r, i) => `<tr><td><input type="text" data-path="${c}.rozpocet.${i}.nazev" value="${esc(r.nazev)}" aria-label="Položka"></td>
        <td><input type="number" min="0" step="0.01" class="siroke" data-path="${c}.rozpocet.${i}.plan" data-rr value="${r.plan ?? ''}" aria-label="Plán"></td><td><input type="number" min="0" step="0.01" class="siroke" data-path="${c}.rozpocet.${i}.skutecnost" data-rr value="${r.skutecnost ?? ''}" aria-label="Skutečnost"></td>
        ${p.dotace.length ? `<td>${p.dotace.map((d, di) => `<label class="inline" style="margin:0 8px 0 0;font-size:13px"><input type="checkbox" data-toggle="${c}.rozpocet.${i}.uzn" value="${d.id}" ${r.uzn.includes(d.id) ? 'checked' : ''}> ${esc(d.nazev) || `dotace ${di + 1}`}</label>`).join('<br>')}</td>` : ''}<td><button class="link" data-act="prj-polozka-smazat" data-i="${i}">smazat</button></td></tr>`).join('')}</table>` : '<p class="muted">Zadejte položky po částech projektu (příprava, stavba, dozor …) v částkách, které obec skutečně zaplatí, tedy zpravidla včetně DPH.</p>'}
      <p class="muted">Pomocný přehled, účetnictví obce nenahrazuje.</p></div>
    ${dotace}
    <p><select id="prj-dotace-nova" style="display:inline-block;width:auto;margin:0;vertical-align:middle" aria-label="Program">${programyDotaci().map(([k, s]) => `<option value="${k}">${esc(s.nazev) || 'jiný program'}</option>`).join('')}</select> <button class="btn" data-act="prj-dotace-pridat">+ Přidat dotaci</button></p>`;
}

function vProjektZapisky(p, c) {
  return `<div class="card"><div class="between"><h2>Zápisky</h2><button class="btn" data-act="prj-zapisek">+ Zápisek</button></div>
    ${p.zapisky.length ? p.zapisky.map((z, i) => ({ z, i })).reverse().map(({ z, i }) => `<div class="row" style="align-items:flex-start"><label style="max-width:170px">Datum<input type="date" data-path="${c}.zapisky.${i}.datum" value="${esc(z.datum)}"></label><label style="flex:4">Telefonát, schůzka, dohoda<textarea data-path="${c}.zapisky.${i}.text" style="min-height:44px">${esc(z.text)}</textarea></label><button class="link" data-act="prj-zapisek-smazat" data-i="${i}" style="margin-top:34px">smazat</button></div>`).join('') : '<p class="muted">Telefonáty, schůzky a dohody. Co má úřední význam, založte jako interní záznam do spisu.</p>'}</div>`;
}

// ---------- tisk ----------
function dokumentProjekt(p) {
  const m = penizeProjektu(p), tab = 'class="doc-table" border="1" cellspacing="0" cellpadding="4" width="100%"', spisy = spisyProjektu(p);
  return `<h1>${esc(p.nazev)}</h1><p class="center">přehled projektu ke dni ${fmt(dnes())}</p>
    <p><b>${typProjektu(p).misto[0]}:</b> ${esc(p.misto) || '—'}${typProjektu(p).den ? `<br><b>${typProjektu(p).den}:</b> ${p.den ? fmt(p.den) : '—'}` : ''}<br><b>Rozsah:</b> ${esc(rozsahProjektu(p))}<br><b>Stav:</b> ${STAVY_PROJEKTU[p.stav]}<br><b>Plánované náklady:</b> ${kc(m.plan)}<br><b>Skutečné náklady:</b> ${kc(m.skutecne)}</p>
    ${p.dotace.map((d) => `<p><b>Dotace:</b> ${esc(d.nazev)}, ${esc(d.poskytovatel)} – ${STAVY_DOTACE[d.stav].toLowerCase()}${d.schvaleno ? `, schváleno ${kc(d.schvaleno)}` : d.pozadovano ? `, požadováno ${kc(d.pozadovano)}` : ''}${Object.entries(LHUTY_DOTACE).filter(([k]) => d[k]).map(([k, n]) => `<br>${n}: ${fmt(d[k])}`).join('')}</p>`).join('')}
    <h2>Spisy</h2>${spisy.length ? `<table ${tab}><tr><th>Č. j.</th><th align="left">Věc</th><th>Dokumentů</th></tr>${spisy.map((s) => `<tr><td>${esc(cisloJednaci(s.z))}</td><td>${esc(s.z.vec)}</td><td align="center">${s.z.dokumenty.length}</td></tr>`).join('')}</table>` : '<p>Zatím nezaloženy.</p>'}
    <h2>Postup</h2><table ${tab}><tr><th align="left">Krok</th><th>Termín</th><th>Hotovo</th><th align="left">Poznámka</th></tr>
      ${aktivniKroky(p).map(({ k }) => `<tr><td>${esc(k.nazev)}</td><td>${k.termin ? fmt(k.termin) : ''}</td><td>${k.hotovo ? fmt(k.hotovo) : ''}</td><td>${esc(k.poznamka)}</td></tr>`).join('')}</table>`;
}

// ---------- akce ----------
function zalozSpisProjektu(p, druh) {
  const s = SPISY_PROJEKTU[druh], pl = polozkaPlanu(s.znak);
  const z = novySpis({ smer: 'vlastni', vec: `${p.nazev} – ${s.nazev.toLowerCase()}`, spisZnak: pl ? pl.znak : '', skart: pl ? `${pl.skart}/${pl.lhuta}` : '' });
  if (pl) zapisProtokol(z, `Spis zařazen pod znak ${pl.znak} ${pl.nazev}, skartační režim ${pl.skart}/${pl.lhuta}`);
  p.spisy.push({ id: z.id, druh });
  return z;
}
// Bod s navrhem usneseni do nejblizsiho nadchazejiciho zasedani, pred diskusi a zaver. Vraci podbod, nebo null (neni kam, uzivatel nechtel).
function vlozBodNaProgram(nazev, podbod) {
  const zas = db.zasedani.filter((z) => !z.probehlo).sort(poradiZasedani)[0];
  if (!zas) { alert('Není založené žádné nadcházející zasedání. Založte ho v záložce Zasedání.'); return null; }
  if (!confirm(`Vložit bod s návrhem usnesení do zasedání č. ${zas.cislo}${zas.datum ? ` dne ${fmt(zas.datum)}` : ''}?`)) return null;
  const b = novyPodbod(podbod);
  const i = zas.body.findIndex((x) => /^(\d+[.)]\s*)?(diskus|různé|závěr\b)/i.test(x.nazev || ''));
  zas.body.splice(i < 0 ? zas.body.length : i, 0, { id: uid(), nazev, rozprava: '', usneseni: [b] });
  return b;
}
const krokPodleId = (id) => otevrenyProjekt().kroky.find((k) => k.id === id);
const otevriSpisProjektu = (z, did) => { view = { tab: 'spisy', prok: z.rok, zid: z.id, did, zpetView: view }; };

Object.assign(akce, {
  'prj-otevrit': (d) => { view = { tab: 'projekty', prid: d.id, pt: d.pt, krok: d.krok, cil: d.krok }; return d.krok ? undefined : 'nahoru'; },
  // odkaz z prehledu a kalendare: id = "projekt:krok", bez kroku jde o termin dotace
  'prj-ukaz': (d) => { const [id, krok] = d.id.split(':'); return akce['prj-otevrit'](krok ? { id, krok } : { id, pt: 'penize' }); },
  'prj-zpet': () => { view = { tab: 'projekty' }; },
  'prj-novy': () => { view.prnovy = !view.prnovy; },
  'prj-zalozit': () => {
    const nazev = $('#prj-nazev').value.trim(), soucasti = [...document.querySelectorAll('.prj-jen:not([hidden]) .prj-soucast:checked')].map((x) => x.value);
    if (!nazev) { alert('Napište název projektu.'); return false; }
    const typ = $('#prj-typ').value;
    const p = novyProjekt({ nazev, soucasti, typ, den: typ === 'volby' ? $('#prj-den').value : '', dotace: typ === 'akce' ? $('#prj-dotace').value : '' });
    view = { tab: 'projekty', prid: p.id }; ulozit();
    return 'nahoru';
  },
  'prj-smazat': () => {
    const p = otevrenyProjekt();
    if (!confirm(`Smazat projekt „${p.nazev}“? Spisy, dokumenty a usnesení zůstanou, zmizí postup, rozpočet, termíny dotace a zápisky.`)) return false;
    db.projekty.splice(db.projekty.indexOf(p), 1); view = { tab: 'projekty' }; ulozit();
  },
  'prj-pohled': (d) => { view.pt = d.p; },
  'prj-krok': (d) => { view.krok = view.krok === d.k ? null : d.k; },
  'prj-hotovo': (d) => { const k = krokPodleId(d.k); k.hotovo = k.hotovo ? '' : dnes(); ulozit(); },
  'prj-krok-pridat': (d) => { const k = { id: uid(), kod: '', faze: d.f, nazev: '', termin: '', hotovo: '', poznamka: '', podbod: '' }; otevrenyProjekt().kroky.push(k); view.krok = k.id; ulozit(); },
  'prj-krok-smazat': (d) => {
    const p = otevrenyProjekt(), k = krokPodleId(d.k);
    if (!confirm(`Odebrat krok „${k.nazev || 'bez názvu'}“?`)) return false;
    // krok z postupu se jen skryje a jde vratit, vlastni krok se smaze
    if (k.kod) k.odebran = true; else p.kroky.splice(p.kroky.indexOf(k), 1);
    ulozit();
  },
  'prj-termin-sablony': (d) => { const p = otevrenyProjekt(), k = krokPodleId(d.k); k.termin = plusDny(p.den, sablonaKroku(k).dni); ulozit(); },
  'prj-krok-vratit': (d) => { delete krokPodleId(d.k).odebran; ulozit(); },
  // dopis se ulozi do spisu jako nevypraveny dokument; adresata a hranate zavorky doplni uzivatel, vypraveni je az dalsi krok
  'prj-dopis': (d) => {
    const p = otevrenyProjekt(), s = sablonaKroku(krokPodleId(d.k));
    let z = spisDruhu(p, s.spis);
    if (!z) {
      if (!confirm(`Projekt ještě nemá spis „${SPISY_PROJEKTU[s.spis].nazev}“. Založit ho s novým číslem jednacím?`)) return false;
      z = zalozSpisProjektu(p, s.spis);
    }
    const dok = pridejDokument(z, { smer: 'odeslany', zpusob: 'datová schránka', kdo: s.dopis.komu, popis: dosadTexty(p, s.dopis.vec), text: dosadTexty(p, s.dopis.text) });
    ulozit(); otevriSpisProjektu(z, dok.id);
    return 'nahoru';
  },
  'prj-usneseni': (d) => {
    const p = otevrenyProjekt(), k = krokPodleId(d.k), s = sablonaKroku(k);
    const b = vlozBodNaProgram(`${p.nazev} – ${k.nazev.charAt(0).toLowerCase()}${k.nazev.slice(1)}`, { navrh: dosadTexty(p, s.usneseni) });
    if (!b) return false;
    k.podbod = b.id; ulozit();
  },
  'prj-spis-zalozit': (d) => { zalozSpisProjektu(otevrenyProjekt(), d.d); ulozit(); },
  'prj-spis-odpojit': (d) => { const p = otevrenyProjekt(); p.spisy = p.spisy.filter((s) => s.id !== d.id); ulozit(); },
  'prj-dokument': (d) => { otevriSpisProjektu(spisPodleId(d.id), d.d); return 'nahoru'; },
  'prj-polozka': () => { otevrenyProjekt().rozpocet.push({ id: uid(), nazev: '', plan: null, skutecnost: null, uzn: [] }); ulozit(); },
  'prj-polozka-smazat': (d) => { const r = otevrenyProjekt().rozpocet; if (!confirm(`Smazat položku „${r[+d.i].nazev || 'bez názvu'}“?`)) return false; r.splice(+d.i, 1); ulozit(); },
  'prj-dotace-pridat': () => { otevrenyProjekt().dotace.push(novaDotace($('#prj-dotace-nova').value)); ulozit(); },
  'prj-dotace-smazat': (d) => { const r = otevrenyProjekt().dotace; if (!confirm(`Odebrat dotaci „${r[+d.i].nazev || 'bez názvu'}“ včetně zadaných termínů?`)) return false; r.splice(+d.i, 1); ulozit(); },
  'prj-dopln': (d) => { otevrenyProjekt().dotace[+d.i][d.p] = d.v; ulozit(); },
  'prj-zapisek': () => { otevrenyProjekt().zapisky.push({ datum: dnes(), text: '' }); ulozit(); },
  'prj-zapisek-smazat': (d) => { if (!confirm('Smazat zápisek?')) return false; otevrenyProjekt().zapisky.splice(+d.i, 1); ulozit(); },
  'prj-prehled': () => {
    const p = otevrenyProjekt();
    otevritDokument({ nazev: `Projekt-${p.nazev.replace(/[^\p{L}\p{N}]+/gu, '-')}`, html: dokumentProjekt(p), pozn: 'Interní přehled projektu.' });
    return 'nahoru';
  },
});

document.addEventListener('change', (e) => {
  // novy projekt: podle druhu se ukazou jeho soucasti a pole
  if (e.target.id === 'prj-typ') for (const el of document.querySelectorAll('.prj-jen')) el.hidden = el.dataset.typ !== e.target.value;
  // zmena dne (napr. dne voleb) prepocita terminy kroku, ktere uzivatel sam nezmenil
  if (e.target.dataset?.prjDen) { terminyPodleDne(projektPodleId(e.target.dataset.prjDen)); ulozit(); }
  if (e.target.dataset?.actChange === 'prj-pripojit' && e.target.value) {
    otevrenyProjekt().spisy.push({ id: e.target.value, druh: $('#prj-pripojit-druh').value });
    ulozit(); render();
  }
});
