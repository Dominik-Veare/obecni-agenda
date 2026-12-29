// Tisk fyzickeho spisu (sanonu) po letech: vsechny dokumenty roku od c. j. 1 po posledni,
// chytre vychozi pravidlo (listinne doruceni osobne/postou bez .eml/.zfo se vychoze netiskne; e-mail/datovka ano),
// sjednoceny uvodni spisovy list podle zakona c. 499/2004 Sb. a § 10 vyhlasky c. 259/2012 Sb.
// (bez duplicitniho druheho listu na konci), vylepsena tabulka podaciho deniku, trvale ukladani
// vyskrtnutych priloh (d.sanonVyloucene), uprava poctu listu (d.listu) a kompletni PDF nahled v okne.
// Fyzicky sanon je hlavni, aplikace hlida rozdil: co v nem jeste chybi, co se od tisku zmenilo a zda v nem odpovida
// podaci denik a obsah (d.vytisteno, d.sanonOtisk, db.posta.sanonTisk[rok]).
let sanonVyber = null;          // { rok, ids: Set<dokId>, prilohy: Map<dokId, Set<nazev>>, denik, obsah (undefined = podle zmen) }
let sanonPripravuje = false;
let sanonPdfUrl = null;         // ObjectURL kompletniho PDF nahledu
let sanonPdfNacita = false;
let sanonPdfChyba = '';

const SANON_OBRAZEK_RE = /\.(png|jpe?g|gif|webp|bmp|ico|svg)$/i;
const SANON_TECHNICKY_RE = /\.(eml|zfo|p7s|p7m|xml|ics|vcf|zip|rar|7z|html?|htm)$/i;
const SANON_LOGO_RE = /^(image\d+|img\d+|logo|podpis|signature|banner|icon|ikona|facebook|linkedin|instagram|twitter|youtube|outlook|cid|att\d+)/i;

// Pravidlo, zda je soubor duplicitni kopii samotneho dopisu (aktualni PDF dopisu, podepsana verze nebo starsi zneni).
function sanonJeKopieDopisu(d, nazev) {
  if (!d || d.text === undefined) return false;
  if (nazev && (nazev === d.dopisPdf || nazev === d.podpis?.soubor)) return true;
  if (Array.isArray(d.stareDopisy) && d.stareDopisy.includes(nazev)) return true;
  return false;
}

// Pravidlo, zda ma byt priloha vychoze zaskrtnuta k tisku (loga/ikony, technicke obalky a kopie samotneho dopisu se vychoze vynechaji).
function sanonPrilohaVychozi(nazev, d) {
  const n = String(nazev || '').trim();
  if (!n) return false;
  if (SANON_TECHNICKY_RE.test(n)) return false;
  if (SANON_OBRAZEK_RE.test(n) && SANON_LOGO_RE.test(n)) return false;
  if (d && sanonJeKopieDopisu(d, n)) return false;
  return true;
}

// Pravidlo, zda je dokument vychoze navrzen k tisku: listinne dorucene (osobne/posta) bez e-mailu/datovky se netisknou.
function sanonJeListinnyOrigin(d) {
  if (!d || d.smer !== 'prijaty') return false;
  const zp = String(d.zpusob || '').toLowerCase();
  const maEl = (d.soubory || []).some((n) => /\.(eml|zfo)$/i.test(n)) || d.kanal === 'email' || d.kanal === 'datovka';
  if (maEl) return false;
  return /osobn|pošt|listin/.test(zp);
}

// Kratky otisk textu; slouzi jen k poznani, ze se od tisku neco zmenilo.
function sanonOtiskTextu(text) {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h * 33) ^ text.charCodeAt(i)) >>> 0;
  return h.toString(36);
}
// Udaje, ktere jsou na vytistenych listech dokumentu. Vyrizeni spisu, spisovy znak ani vypraveni sem zamerne nepatri:
// meni se u kazdeho spisu a kvuli nim se listy znovu netisknou (jsou v podacim deniku).
function sanonOtiskDokumentu(d) {
  const prilohy = (d.soubory || []).filter((n) => !SANON_TECHNICKY_RE.test(n) && !sanonJeKopieDopisu(d, n) && sanonPrilohaVybrana(d, n));
  return sanonOtiskTextu(JSON.stringify([d.smer, d.datum, d.kdo || '', d.cj || '', d.popis || '', d.text || '', d.prilohy || '', d.druhDok || '', prilohy]));
}

// Stav dokumentu ve fyzickem sanonu: tisk = chybi a ma se vytisknout, original = chybi zalozit listinny original,
// zmena = zalozeny list uz neodpovida, ok = zalozeno.
const SANON_STAVY = { tisk: ['k dotištění', 'warn'], original: ['založit originál', 'warn'], zmena: ['změněno po tisku', 'warn'], ok: ['v šanonu', 'ok'] };
function sanonStavDok(d) {
  if (!d.vytisteno) return sanonJeListinnyOrigin(d) ? 'original' : 'tisk';
  return d.sanonOtisk && !sanonJeListinnyOrigin(d) && d.sanonOtisk !== sanonOtiskDokumentu(d) ? 'zmena' : 'ok';
}
function sanonOznac(d, stran) {
  d.vytisteno = dnes();
  d.sanonOtisk = sanonOtiskDokumentu(d);
  if (stran > 0) d.vytistenoStran = stran;
}
// zruseny spis se uz do sanonu nedoplnuje; listy, ktere v nem byly pred zrusenim, tam zustavaji
const sanonChybiVeSpisu = (z) => (z.zruseno ? [] : z.dokumenty || []).filter((d) => sanonStavDok(d) !== 'ok');
// znacka spisu v evidenci: co je potreba udelat s papirem
function sanonZnackaSpisu(z) {
  if (!z.dokumenty.length || z.zruseno) return '<span class="muted">—</span>';
  const chybi = sanonChybiVeSpisu(z);
  if (!chybi.length) return '<span class="tag ok">v šanonu</span>';
  const tisk = chybi.filter((d) => sanonStavDok(d) !== 'original').length;
  return [tisk ? `<span class="tag warn">${tisk} k dotištění</span>` : '', chybi.length > tisk ? '<span class="tag warn">založit originál</span>' : ''].filter(Boolean).join(' ');
}

// Otisky radku podaciho deniku a obsahu: podle nich se pozna, kolik radku se od posledniho tisku zmenilo.
function sanonOtiskyDeniku(r) {
  const uzaverka = uzaverkaRoku(r);
  return Object.fromEntries([...(uzaverka ? [['uzaverka', sanonOtiskTextu(JSON.stringify([uzaverka.den, uzaverka.cislo, uzaverka.kdo]))]] : []), ...zaznamyRoku(r).map((z) => [z.id, sanonOtiskTextu(JSON.stringify([cisloJednaci(z), z.datum, z.smer, z.odesilatel, z.cjOdesilatele, z.zpusob, z.vec, z.dokumenty.length, z.vyrizuje, z.zpusobVyrizeni, z.vyrizeno, z.adresat, z.spisZnak, z.skart, ...(z.zruseno ? [z.zruseno.den, z.zruseno.duvod] : [])]))])]);
}
function sanonOtiskyObsahu(r) {
  return Object.fromEntries(sanonPolozkyRoku(r).map(({ z, d }) => [d.id, sanonOtiskTextu(JSON.stringify([cisloDokumentu(z, d), d.datum, z.vec, d.popis, z.spisZnak, d.listu || '']))]));
}
// { den, zmen } posledniho tisku (co = 'denik' nebo 'obsah'); den je prazdny, dokud se vytisteni neoznacilo
function sanonStavPrehledu(r, co) {
  const minule = db.posta.sanonTisk?.[r]?.[co];
  const ted = (co === 'denik' ? sanonOtiskyDeniku : sanonOtiskyObsahu)(r);
  const stare = minule?.radky || {};
  const zmen = Object.keys(ted).filter((id) => ted[id] !== stare[id]).length + Object.keys(stare).filter((id) => !(id in ted)).length;
  return { den: minule?.den || '', zmen };
}

function sanonDokVychoziKTisku(d) {
  return !!d && ['tisk', 'zmena'].includes(sanonStavDok(d));
}

function sanonPrilohaVybrana(d, nazev) {
  if (Array.isArray(d?.sanonVyloucene)) return !d.sanonVyloucene.includes(nazev);
  return sanonPrilohaVychozi(nazev, d);
}

function sanonUlozPrilohyDok(d, set) {
  if (!d) return;
  d.sanonVyloucene = (d.soubory || []).filter((n) => !set.has(n));
}

function sanonZrusPdfUrl() {
  if (sanonPdfUrl) {
    try { URL.revokeObjectURL(sanonPdfUrl); } catch (e) { /* nic */ }
    sanonPdfUrl = null;
  }
  sanonPdfChyba = '';
}

function sanonPolozkyRoku(r) {
  const spisy = [...zaznamyRoku(r)].reverse(); // od c. j. 1 po posledni
  const out = [];
  for (const z of spisy) {
    const doky = [...(z.dokumenty || [])].sort((a, b) => a.c - b.c);
    for (const d of doky) if (!z.zruseno || d.vytisteno) out.push({ z, d });
  }
  return out;
}

function sanonNajdiDok(dokId) {
  for (const z of db.posta?.zaznamy || []) {
    const d = (z.dokumenty || []).find((x) => x.id === dokId);
    if (d) return { z, d };
  }
  return null;
}

// vybrane soubory a zaskrtnuti dokumentu podle pravidel; znovu, kdyz se od minula zmenil stav dokumentu nebo jeho soubory
function sanonObnovVyber(vyber, d) {
  const klic = `${sanonStavDok(d)}|${(d.soubory || []).join('|')}`;
  if (vyber.znam.get(d.id) === klic) return;
  vyber.znam.set(d.id, klic);
  vyber.prilohy.set(d.id, new Set((d.soubory || []).filter((n) => sanonPrilohaVybrana(d, n))));
  if (sanonDokVychoziKTisku(d)) vyber.ids.add(d.id); else vyber.ids.delete(d.id);
}
function zajistiSanonVyber(r) {
  const pol = sanonPolozkyRoku(r);
  const platne = new Set(pol.map(({ d }) => d.id));
  if (!sanonVyber || sanonVyber.rok !== r) sanonVyber = { rok: r, ids: new Set(), prilohy: new Map(), znam: new Map() };
  for (const id of [...sanonVyber.ids]) if (!platne.has(id)) sanonVyber.ids.delete(id);
  for (const { d } of pol) sanonObnovVyber(sanonVyber, d);
  return sanonVyber;
}

// Kam v sanonu listy patri: za posledni predchozi dokument, ktery v nem uz je nebo se prave zaklada. Sousedni dokumenty se
// spoji. Listinne originaly tisknutych spisu, ktere v sanonu jeste nejsou, jsou v poradi taky, at se zalozi najednou.
function sanonZarazeni(r, ids) {
  const tisknute = new Set(ids);
  const spisyTisku = new Set(sanonPolozkyRoku(r).filter(({ d }) => tisknute.has(d.id)).map(({ z }) => z.id));
  const skupiny = [];
  let predchozi = '', posledni = null;
  for (const { z, d } of sanonPolozkyRoku(r)) {
    const cj = cisloDokumentu(z, d);
    const original = !tisknute.has(d.id) && spisyTisku.has(z.id) && sanonStavDok(d) === 'original';
    if (tisknute.has(d.id) || original) {
      const druh = original ? 'original' : d.vytisteno ? 'vymena' : 'nove';
      if (posledni && posledni.druh === druh) posledni.cisla.push(cj);
      else { posledni = { cisla: [cj], za: predchozi, druh }; skupiny.push(posledni); }
      predchozi = cj;
    } else if (d.vytisteno) { predchozi = cj; posledni = null; }
  }
  return skupiny;
}

const SANON_NAJEDNOU = 60;
function vSanonRadek({ z, d }, stavVyberu) {
  const druh = d.text !== undefined && druhPisemnosti(d) !== 'dopis' ? DRUHY_PISEMNOSTI[druhPisemnosti(d)] : SMERY[d.smer];
  const vybrPril = stavVyberu.prilohy.get(d.id) || new Set();
  const stav = sanonStavDok(d);
  const vybrany = stavVyberu.ids.has(d.id);
  const prilohy = (d.soubory || []).map((n) => {
    const jeStary = Array.isArray(d.stareDopisy) && d.stareDopisy.includes(n);
    const zask = vybrPril.has(n);
    const duvod = jeStary ? 'starší znění dopisu' : sanonJeKopieDopisu(d, n) ? 'kopie dopisu, už je v tisku' : !sanonPrilohaVychozi(n, d) ? 'automaticky netištěno' : 'vyškrtnuto';
    return `<label class="inline ${zask ? '' : 'mimo'}"><input type="checkbox" data-sanon-priloha="${esc(d.id)}" data-nazev="${esc(n)}" ${zask ? 'checked' : ''}> <span>${esc(n)}</span>${zask ? '' : ` <small>(${duvod})</small>`}</label>`;
  }).join('');
  const tl = (v, popis) => `<button class="link" data-act="sanon-stav" data-z="${z.id}" data-d="${d.id}" data-v="${v}">${popis}</button>`;
  const akceStavu = { ok: tl(0, 'zrušit'), original: tl(1, 'založeno'), tisk: tl(1, 'už je v šanonu'), zmena: tl(1, 'ponechat starý list') }[stav];
  return `<tr class="${vybrany ? 'vybrany' : ''}">
    <td><input type="checkbox" data-sanon-vyber="${esc(d.id)}" aria-label="Vybrat k tisku ${esc(cisloDokumentu(z, d))}" ${vybrany ? 'checked' : ''}></td>
    <td class="nowrap"><b><a href="#" data-act="posta-otevrit" data-id="${z.id}">${esc(cisloDokumentu(z, d))}</a></b><br><span class="muted">${fmt(d.datum)}</span></td>
    <td><b>${esc(z.vec || 'bez popisu')}</b>${d.popis && d.popis !== z.vec ? `<br>${esc(d.popis)}` : ''}
      <br><span class="muted">${[druh, d.kdo || z.odesilatel || z.adresat, d.zpusob].filter(Boolean).map(esc).join(' · ')}</span>
      ${prilohy ? `<div class="sanon-prilohy">${prilohy}</div>` : ''}</td>
    <td><input type="number" class="sanon-listu" min="1" step="1" data-sanon-listy="${esc(d.id)}" value="${esc(d.listu || '')}" placeholder="${+d.vytistenoStran || 1}" aria-label="Počet listů ${esc(cisloDokumentu(z, d))}" title="Skutečný počet listů. Bez vyplnění se spočítá při tisku."></td>
    <td class="nowrap"><span class="tag ${SANON_STAVY[stav][1]}">${SANON_STAVY[stav][0]}</span>${d.vytisteno ? `<br><span class="muted">${fmt(d.vytisteno)}${d.vytistenoStran ? ` · ${d.vytistenoStran} str.` : ''}</span>` : ''}<br>${akceStavu}</td>
  </tr>`;
}

// radek s volbou, zda vymenit podaci denik nebo obsah
function vSanonPrehled(r, co, zaskrtnuto) {
  const { den, zmen } = sanonStavPrehledu(r, co);
  const popis = !den ? 'v aplikaci zatím není označený jako vytištěný' : zmen ? `v šanonu je z ${fmt(den)}, od té doby ${zmen === 1 ? 'se změnil 1 řádek' : zmen < 5 ? `se změnily ${zmen} řádky` : `se změnilo ${zmen} řádků`}` : `v šanonu je z ${fmt(den)} a odpovídá evidenci`;
  return `<label class="sanon-prehled"><input type="checkbox" data-sanon-prehled="${co}" ${zaskrtnuto ? 'checked' : ''}>
    <span><b>${co === 'denik' ? 'Podací deník' : 'Obsah šanonu'}</b><small>${popis}</small></span>${den && !zmen ? '<span class="tag ok">aktuální</span>' : '<span class="tag warn">vyměnit</span>'}</label>`;
}
const sanonPrehledVybrany = (vyber, r, co) => vyber[co] ?? (sanonPolozkyRoku(r).length > 0 && (sanonStavPrehledu(r, co).zmen > 0 || !sanonStavPrehledu(r, co).den));

function vTiskSanonu() {
  view.prok ??= new Date().getFullYear();
  view.sf ??= 'chybi';
  const r = view.prok;
  const polozky = sanonPolozkyRoku(r);
  const vyber = zajistiSanonVyber(r);
  const vPoctu = (...stavy) => polozky.filter(({ d }) => stavy.includes(sanonStavDok(d))).length;
  const kTisku = vPoctu('tisk', 'zmena'), originaly = vPoctu('original'), vSanonu = vPoctu('ok');
  const vybrano = polozky.filter(({ d }) => vyber.ids.has(d.id)).length;
  const denik = sanonPrehledVybrany(vyber, r, 'denik'), obsah = sanonPrehledVybrany(vyber, r, 'obsah');
  const seznam = view.sf === 'chybi' ? polozky.filter(({ d }) => sanonStavDok(d) !== 'ok') : polozky;
  const limit = view.sLimit || SANON_NAJEDNOU;
  const radky = seznam.slice(0, limit).map((p) => vSanonRadek(p, vyber)).join('');
  const coTisknu = [vybrano ? kolik(vybrano, 'dokument', 'dokumenty', 'dokumentů') : '', denik ? 'podací deník' : '', obsah ? 'obsah' : ''].filter(Boolean).join(' + ');
  const f = (k, n) => `<button class="${view.sf === k ? 'on' : ''}" data-act="sanon-filtr" data-f="${k}">${n}</button>`;
  const prazdno = !polozky.length ? `V roce ${r} zatím nejsou žádné dokumenty.` : 'Všechny dokumenty jsou v šanonu, není co dotisknout ani založit.';

  return `
    <div class="between">
      <div class="hd-levy"><h1>Spisy</h1>${prepinacSpisu()}
        <span class="prepinac"><button type="button" data-act="posta-rok" data-o="-1">‹ ${r - 1}</button><button class="on" type="button" disabled>${r}</button><button type="button" data-act="posta-rok" data-o="1">${r + 1} ›</button></span></div>
      <span class="hd-pravy">
        <button class="btn primary" data-act="sanon-tisk" ${!coTisknu || sanonPripravuje ? 'disabled' : ''}>${sanonPripravuje ? 'Připravuji…' : 'Připravit k tisku'}</button>
      </span>
    </div>
    <div class="stats" style="margin-top:22px">
      <div><span>K dotištění</span><b>${kTisku}</b><small>${kTisku ? 'e-maily, datovky a vlastní dokumenty' : originaly ? 'nic, zbývá založit originály' : 'šanon je kompletní'}</small></div>
      <div><span>Originály k založení</span><b>${originaly}</b><small>přišly na papíře, netisknou se</small></div>
      <div><span>V šanonu</span><b>${vSanonu}</b><small>z ${kolik(polozky.length, 'dokumentu', 'dokumentů', 'dokumentů')} roku ${r}</small></div>
    </div>
    <div class="card"><h2>Přední listy šanonu</h2>
      <div class="sanon-prehledy">${vSanonPrehled(r, 'denik', denik)}${vSanonPrehled(r, 'obsah', obsah)}</div>
    </div>
    ${vSanony(r)}
    <div class="card">
      <div class="between sanon-lista-horni"><span class="prepinac">${f('chybi', `Chybí v šanonu (${kTisku + originaly})`)}${f('rok', `Celý rok (${polozky.length})`)}</span>
        <span class="muted">Vybrat:
          <button class="link" data-act="sanon-vyber" data-co="nove">k dotištění</button>
          <button class="link" data-act="sanon-vyber" data-co="vse">vše</button>
          <button class="link" data-act="sanon-vyber" data-co="nic">nic</button>
          <button class="link" data-act="sanon-vyber" data-co="bez-obrazku" title="Odškrtne obrázky mezi přílohami">bez obrázků</button></span></div>
      ${radky ? `<table class="sanon-tab"><tr><th></th><th>Č. j.</th><th>Dokument a přílohy k tisku</th><th>Listů</th><th>V šanonu</th></tr>${radky}</table>` : `<p class="muted sanon-prazdno">${prazdno}</p>`}
      ${seznam.length > limit ? `<p><button class="btn" data-act="sanon-dalsi">Zobrazit další (${seznam.length - limit})</button></p>` : ''}
      ${vybrano || originaly ? `<div class="sanon-spodek"><span class="muted">Bez tisku:</span>
        ${originaly ? `<button class="btn male" data-act="sanon-originaly">Originály jsou založené (${originaly})</button>` : ''}
        ${vybrano ? `<button class="btn male" data-act="sanon-stav-vybrane" data-v="1">Vybrané už v šanonu jsou (${vybrano})</button>
        <button class="btn male" data-act="sanon-stav-vybrane" data-v="0">Vybrané v šanonu nejsou</button>` : ''}</div>` : ''}
    </div>
    ${polozky.length ? `<p class="muted">Vytisknout se připraví: <b id="sanon-souhrn">${coTisknu || 'nic není vybráno'}</b>. Celý rok od začátku, třeba při založení nového šanonu, <button class="link" data-act="sanon-tisk-vse">připravíte zde</button>.</p>` : ''}`;
}

// Sestavi HTML pro aktualizovany podaci denik s pevnymi sirkami sloupcu (zadne osklive lamani cisel a dat)
function htmlPodaciDenikSanonu(r, strankyMap, nahledDolozky = null) {
  const spisy = [...zaznamyRoku(r)].reverse();
  const vsePolozky = sanonPolozkyRoku(r);
  const radkyDeniku = spisy.map((z) => {
    const pocetListu = (z.dokumenty || []).reduce((s, d) => s + (typeof pocetListuDok === 'function' ? pocetListuDok(d, strankyMap) : (+d.listu || 1)), 0);
    const odes = z.smer === 'vlastni'
      ? 'vlastní'
      : [esc(z.odesilatel || ''), z.cjOdesilatele ? `č. j. ${esc(z.cjOdesilatele)}` : '', z.zpusob ? esc(z.zpusob) : ''].filter(Boolean).join('<br>');
    const skrt = (html) => (z.zruseno && html ? `<s>${html}</s>` : html);
    const vyr = z.zruseno ? `<b>zrušeno ${fmt(z.zruseno.den)}</b><br>${esc(z.zruseno.duvod)}` : [z.zpusobVyrizeni, z.vyrizeno ? fmt(z.vyrizeno) : '', z.adresat].filter(Boolean).map(esc).join('<br>');
    return `<tr>
      <td style="white-space:nowrap"><b>${skrt(esc(cisloJednaci(z)))}</b></td>
      <td style="white-space:nowrap">${skrt(fmt(z.datum))}</td>
      <td style="overflow-wrap:anywhere">${skrt(odes)}</td>
      <td style="overflow-wrap:anywhere">${skrt(esc(z.vec || 'bez popisu'))}</td>
      <td align="center" style="white-space:nowrap">${z.dokumenty.length}/${pocetListu}</td>
      <td style="overflow-wrap:anywhere">${esc(z.vyrizuje || '')}</td>
      <td style="overflow-wrap:anywhere">${vyr}</td>
      <td style="white-space:nowrap">${[z.spisZnak, z.skart].filter(Boolean).map(esc).join('<br>')}</td>
    </tr>`;
  }).join('');

  return `<h1>Podací deník ${r}</h1>
    <p class="center">stav ke dni ${fmt(dnes())} · ${kolik(spisy.length, 'spis', 'spisy', 'spisů')}, ${kolik(vsePolozky.length, 'dokument', 'dokumenty', 'dokumentů')} · přehled dle § 10 vyhlášky č. 259/2012 Sb.</p>
    ${radkyDeniku ? `<table class="doc-table" border="1" cellspacing="0" cellpadding="4" width="100%" style="table-layout:fixed;font-size:7.8pt;line-height:1.3">
      <colgroup>
        <col style="width:12%"><col style="width:12%"><col style="width:16%"><col style="width:22%">
        <col style="width:7%"><col style="width:10%"><col style="width:12%"><col style="width:9%">
      </colgroup>
      <thead><tr>
        <th align="left">Č. j.</th><th align="left">Datum</th><th align="left">Odesílatel / původ</th>
        <th align="left">Věc</th><th align="center">Dok./L.</th><th align="left">Vyřizuje</th>
        <th align="left">Vyřízení</th><th align="left">Znak</th>
      </tr></thead>
      <tbody style="vertical-align:top">${radkyDeniku}</tbody></table>` : '<p>V tomto roce nejsou žádné spisy.</p>'}${dolozkaUzaverky(r, uzaverkaRoku(r) || nahledDolozky)}`;
}

// Sestavi HTML pro Obsah sanonu na samostatne strane s presnym cislovanim stran dokumentu (jednostranny tisk, od str. 1)
function htmlObsahSanonu(r, strankyMap) {
  const vsePolozky = sanonPolozkyRoku(r);
  let kurzor = 1;
  const obsahRadky = vsePolozky.map(({ z, d }, idx) => {
    const pocet = typeof pocetListuDok === 'function' ? pocetListuDok(d, strankyMap) : Math.max(1, +(strankyMap && strankyMap[d.id]) || +d.vytistenoStran || 1);
    const od = kurzor;
    const doStr = kurzor + pocet - 1;
    kurzor = doStr + 1;
    const rozsah = od === doStr ? String(od) : `${od}–${doStr}`;
    return `<tr>
      <td align="center">${idx + 1}.</td>
      <td style="white-space:nowrap"><b>${esc(cisloDokumentu(z, d))}</b></td>
      <td style="white-space:nowrap">${fmt(d.datum)}</td>
      <td style="overflow-wrap:anywhere">${esc(z.vec || 'bez popisu')}${d.popis && d.popis !== z.vec ? ' – ' + esc(d.popis) : ''}</td>
      <td align="center" style="white-space:nowrap">${pocet}</td>
      <td style="white-space:nowrap">${esc(z.spisZnak || '')}</td>
      <td align="center" style="white-space:nowrap"><b>${rozsah}</b></td></tr>`;
  }).join('');
  const celkemStran = Math.max(0, kurzor - 1);

  return `<h1>Obsah šanonu ${r}</h1>
    <p class="center">stav ke dni ${fmt(dnes())} · řazeno od č. j. 1 · jednostranný tisk · celkem ${kolik(vsePolozky.length, 'dokument', 'dokumenty', 'dokumentů')}${celkemStran ? ` (${kolik(celkemStran, 'list', 'listy', 'listů')} od str. 1)` : ''}</p>
    ${obsahRadky ? `<table class="doc-table" border="1" cellspacing="0" cellpadding="4" width="100%" style="table-layout:fixed;font-size:8.2pt;line-height:1.3">
      <colgroup>
        <col style="width:6%"><col style="width:15%"><col style="width:13%"><col style="width:39%">
        <col style="width:7%"><col style="width:10%"><col style="width:10%">
      </colgroup>
      <thead><tr><th>Poř.</th><th align="left">Č. j. dokumentu</th><th align="left">Datum</th><th align="left">Věc / popis dokumentu</th><th>Listů</th><th align="left">Znak</th><th>Strana</th></tr></thead>
      <tbody>${obsahRadky}</tbody></table>` : '<p>V tomto roce nejsou žádné dokumenty.</p>'}`;
}

// Jediny sjednoceny uvodni spisovy list dokumentu (minimum dle zakona c. 499/2004 Sb. a § 10 vyhlasky c. 259/2012 Sb.).
// Hned za nim nasleduji samotne prilohy / soubory dokumentu; zadny druhy duplicitni spisovy list na konci se netiskne.
function htmlUvodDokumentuSanonu(z, d, vybrPrilohy, nahledZpravy) {
  const druh = d.text !== undefined && druhPisemnosti(d) !== 'dopis' ? DRUHY_PISEMNOSTI[druhPisemnosti(d)] : (SMERY[d.smer] || 'Dokument');
  const tridaDruhu = d.smer === 'odeslany' || z.smer === 'vlastni' ? 'Vlastní dokument' : 'Doručený dokument';
  const radek = (popis, hod) => (hod ? `<tr><td width="34%"><b>${popis}</b></td><td>${hod}</td></tr>` : '');
  const vseSoubory = d.soubory || [];
  const zahrnute = vybrPrilohy || [];
  const vyskrtnute = vseSoubory.filter((n) => !zahrnute.includes(n));
  const pocetListu = typeof pocetListuDok === 'function' ? pocetListuDok(d) : Math.max(1, +d.listu || 1);
  const prilohyPopis = vseSoubory.length
    ? `${zahrnute.length} k tisku${zahrnute.length ? ` (${zahrnute.map(esc).join(', ')})` : ''}${vyskrtnute.length ? `; ${vyskrtnute.length} jen elektronicky (${vyskrtnute.map(esc).join(', ')})` : ''}`
    : 'žádné';
  const odeslanoInfo = d.vypraveno
    ? `${fmt(d.vypraveno.datum)}${d.vypraveno.zpusob ? ` (${esc(d.vypraveno.zpusob)})` : ''}${d.vypraveno.komu ? `, komu: ${esc(d.vypraveno.komu)}` : ''}`
    : '';
  const metadata = `<table class="doc-table" border="1" cellspacing="0" cellpadding="4" width="100%" style="font-size:9pt;margin:8pt 0 12pt">
    ${radek('Veřejnoprávní původce', esc(db.obec.nazev || 'Obec'))}
    ${radek('Číslo jednací spisu / dokumentu', `<b>${esc(cisloDokumentu(z, d))}</b> (spis ${esc(cisloJednaci(z))})`)}
    ${radek('Druh a směr dokumentu', `${esc(tridaDruhu)} · ${esc(druh)}`)}
    ${radek(d.smer === 'prijaty' ? 'Datum doručení' : 'Datum vytvoření', `${fmt(d.datum)}${d.zpusob ? ` · ${esc(d.zpusob)}` : ''}`)}
    ${radek(d.smer === 'odeslany' ? 'Adresát' : 'Odesílatel', `${esc(d.kdo || nahledZpravy?.od || z.odesilatel || z.adresat || 'neuvedeno')}${d.schranka ? ` (ISDS: ${esc(d.schranka)})` : ''}`)}
    ${radek('Identifikace dokumentu odesílatelem', esc(d.cj || z.cjOdesilatele || ''))}
    ${radek('Stručný obsah (věc / popis)', `${esc(z.vec || 'bez popisu')}${d.popis && d.popis !== z.vec ? ` – ${esc(d.popis)}` : ''}`)}
    ${radek('Počet listů a příloh', `${pocetListu} ${kolik(pocetListu, 'list', 'listy', 'listů').replace(/^\d+\s*/, '')} · přílohy: ${prilohyPopis}`)}
    ${radek('Vyřizuje', esc(z.vyrizuje || ''))}
    ${radek('Způsob a datum vyřízení', z.vyrizeno ? `${fmt(z.vyrizeno)}${z.zpusobVyrizeni ? ` (${esc(z.zpusobVyrizeni)})` : ''}` : 'v řešení')}
    ${radek('Údaje o odeslání', odeslanoInfo)}
    ${radek('Spisový a skartační znak', esc([z.spisZnak, z.skart].filter(Boolean).join(' · ')))}
  </table>`;

  if (d.text !== undefined) {
    // Pokud uzivatel rucne zaskrtl samotne PDF dopisu (nebo podepsanou verzi) jako prilohu, netiskneme HTML dopis podruhe duplicitne.
    const maVybranePdfDopisu = zahrnute.some((n) => n === d.dopisPdf || n === d.podpis?.soubor);
    if (maVybranePdfDopisu) {
      const vybranePdf = zahrnute.filter((n) => n === d.dopisPdf || n === d.podpis?.soubor);
      return `<p style="font-size:8.5pt;color:#555;margin:0 0 6pt;text-transform:uppercase;letter-spacing:.06em"><b>Úvodní spisový list</b> · ${esc(tridaDruhu)}</p>
        <h1>${esc(z.vec || d.popis || 'Vlastní dokument')}</h1>
        <p class="center"><b>č. j. ${esc(cisloDokumentu(z, d))}</b> · ${esc(druh)} · ${fmt(d.datum)}</p>
        ${metadata}
        <p style="margin-top:10pt;font-size:9.5pt;color:#555"><i>Samotný dokument (${vybranePdf.map(esc).join(', ')}) následuje hned za tímto spisovým listem.</i></p>`;
    }
    const radkyKompakt = [
      `<b>Spisový list (vlastní dokument)</b> · č. j. <b>${esc(cisloDokumentu(z, d))}</b> (spis ${esc(cisloJednaci(z))})`,
      `<b>Původce:</b> ${esc(db.obec.nazev || 'Obec')} · <b>Vytvořeno:</b> ${fmt(d.datum)}${d.zpusob ? ` (${esc(d.zpusob)})` : ''} · <b>Listů:</b> ${pocetListu} · <b>Příloh:</b> ${vseSoubory.length ? zahrnute.length : '0'}`,
      `<b>Adresát:</b> ${esc(d.kdo || z.adresat || '—')} · <b>Vyřizuje:</b> ${esc(z.vyrizuje || '—')} · <b>Vyřízení:</b> ${z.vyrizeno ? `${fmt(z.vyrizeno)}${z.zpusobVyrizeni ? ` (${esc(z.zpusobVyrizeni)})` : ''}` : 'v řešení'} · <b>Znak:</b> ${esc([z.spisZnak, z.skart].filter(Boolean).join(' ') || '—')}`,
    ].join('<br>');
    return `<div style="border:1px solid #888;padding:4pt 7pt;margin:0 0 8pt;font-size:7.6pt;line-height:1.35">${radkyKompakt}</div>
      ${dokumentPisemnost(z, d)}`;
  }
  const textZpravy = nahledZpravy && nahledZpravy.text ? String(nahledZpravy.text).trim() : '';
  const zpravaHtml = textZpravy
    ? `<h2 style="margin-top:12pt">Obsah zprávy</h2><div style="border:1px solid #bbb;padding:8pt 10pt;font-size:9.8pt;white-space:pre-wrap;word-break:break-word">${esc(textZpravy)}</div>`
    : `<p style="margin-top:12pt;font-size:9.5pt;color:#555"><i>Samotný dokument / přílohy následují za tímto listem.</i></p>`;
  return `<p style="font-size:8.5pt;color:#555;margin:0 0 6pt;text-transform:uppercase;letter-spacing:.06em"><b>Úvodní spisový list</b> · ${esc(tridaDruhu)}</p>
    <h1>${esc(z.vec || d.popis || 'Jednací dokument')}</h1>
    <p class="center"><b>č. j. ${esc(cisloDokumentu(z, d))}</b> · ${esc(druh)} · ${fmt(d.datum)}</p>
    ${metadata}
    ${zpravaHtml}
    ${z.poznamka ? `<p style="margin-top:10pt;font-size:9pt"><b>Poznámka ke spisu:</b> ${esc(z.poznamka)}</p>` : ''}`;
}

function dokumentSanon(r, vybrane, prilohyMap, nahledyMap, strankyMap, prehledy) {
  const castDenik = prehledy.denik ? htmlPodaciDenikSanonu(r, strankyMap) : '';
  const castObsah = prehledy.obsah ? `<div class="kapitola" data-hlavicka="1" style="page-break-before:always">${htmlObsahSanonu(r, strankyMap)}</div>` : '';
  const listy = vybrane.map(({ z, d }) => {
    const vybrPril = prilohyMap.get(d.id) || [];
    const uvodHtml = `<div class="nova-strana" data-hlavicka="1" style="page-break-before:always">${htmlUvodDokumentuSanonu(z, d, vybrPril, nahledyMap.get(d.id))}</div>`;
    // obrazky vybrane k tisku se ukazi i v HTML nahledu; PDF/Office se slouci do kompletniho PDF sanonu
    const obrazkyHtml = vybrPril.filter((n) => SANON_OBRAZEK_RE.test(n)).map((n) => `<div class="nova-strana" style="page-break-before:always">
      <p style="font-size:9pt;color:#555;margin:0 0 8pt">Příloha k č. j. ${esc(cisloDokumentu(z, d))}: ${esc(n)}</p>
      <img src="/api/soubor?z=${encodeURIComponent(d.id)}&n=${encodeURIComponent(n)}" style="max-width:100%;max-height:232mm;display:block;margin:0 auto" alt="${esc(n)}">
    </div>`).join('');
    return uvodHtml + obrazkyHtml;
  }).join('');
  return castDenik + castObsah + listy;
}

// listinne originaly ve spisech, ktere se prave tisknou, a v sanonu jeste nejsou
function sanonOriginalyTisku(dok) {
  const tisk = new Set(dok.sanonVybrane);
  return [...new Set(dok.sanonDokIds.map((x) => x.zId))].map(spisPodleId).filter(Boolean)
    .flatMap((z) => z.dokumenty.filter((d) => !tisk.has(d.id) && sanonStavDok(d) === 'original').map((d) => ({ z, d })));
}

function vSanonLista(d) {
  if (!d || !d.sanonRok) return '';
  const prilohy = d.sanonPrilohy || [];
  const vsePrilohy = d.sanonDokIds.flatMap(({ zId, dId }) => {
    const z = spisPodleId(zId);
    const dok = z && z.dokumenty.find((x) => x.id === dId);
    if (!dok || !(dok.soubory || []).length) return [];
    const cj = cisloDokumentu(z, dok);
    return dok.soubory.map((nazev) => ({
      dokId: dId, cj, nazev, zask: sanonPrilohaVybrana(dok, nazev),
      autoNe: !sanonPrilohaVychozi(nazev, dok),
      jeKopie: sanonJeKopieDopisu(dok, nazev),
      jeStary: Array.isArray(dok.stareDopisy) && dok.stareDopisy.includes(nazev),
    }));
  });
  const pdfRezim = !!d.sanonPdfRezim;
  const coJe = [d.sanonDenik ? 'podací deník' : '', d.sanonObsah ? 'obsah' : '', d.sanonDokIds.length ? kolik(d.sanonDokIds.length, 'dokument', 'dokumenty', 'dokumentů') : '', prilohy.length ? kolik(prilohy.length, 'příloha', 'přílohy', 'příloh') : ''].filter(Boolean).join(' + ');
  const vpredu = [d.sanonDenik ? 'podací deník' : '', d.sanonObsah ? 'obsah šanonu' : ''].filter(Boolean).join(' a ');
  const rozsah = (c) => (c.length > 1 ? `${c[0]} až ${c[c.length - 1]}` : c[0]);
  const pocetOriginalu = sanonOriginalyTisku(d).length;
  const kam = [
    vpredu ? `<li><b>${vpredu[0].toUpperCase()}${vpredu.slice(1)}</b> patří dopředu. Starší výtisk vyjměte.</li>` : '',
    ...(d.sanonZarazeni || []).map((g) => `<li>${g.druh === 'original' ? 'Papírový originál ' : ''}<b>${esc(rozsah(g.cisla))}</b> ${g.druh === 'vymena' ? 'dejte místo starých listů se stejným číslem.' : g.za ? `zařaďte za ${esc(g.za)}.` : `zařaďte jako první${vpredu ? ' za přední listy' : ''}.`}</li>`),
  ].join('');
  return `<div class="card import noprint" id="sanon-lista" style="margin-bottom:16px">
    <div class="between" style="flex-wrap:wrap;gap:10px">
      <span><b>Tisk do šanonu ${esc(d.sanonRok)}</b><br><span class="muted">${coJe}</span></span>
      <span class="prepinac">
        <button type="button" class="${!pdfRezim ? 'on' : ''}" data-act="sanon-rezim" data-r="html">Rychlý náhled</button>
        <button type="button" class="${pdfRezim ? 'on' : ''}" data-act="sanon-rezim" data-r="pdf">Přesný náhled s přílohami</button>
      </span>
    </div>
    <ol class="sanon-kroky">
      <li><div><b>Vytisknout</b><p class="muted">Otevře se jedno PDF i s přílohami. Tiskněte jednostranně.</p>
        <p><button class="btn ${d.sanonOznaceno ? '' : 'primary'}" data-act="sanon-otevrit-pdf">Otevřít PDF k tisku</button> <button class="btn" data-act="sanon-kompletni-pdf" id="btn-sanon-pdf">Uložit PDF</button></p></div></li>
      <li><div><b>Založit do šanonu</b><ul class="sanon-kam">${kam}</ul></div></li>
      <li><div><b>Potvrdit</b><p class="muted">Aplikace si zapamatuje, co v šanonu je, a příště nabídne jen nové a změněné listy.</p>
        <p>${d.sanonOznaceno ? '<span class="tag ok">zapsáno, v šanonu</span>' : '<button class="btn" data-act="sanon-oznacit-vytistene">Vytištěno a založeno</button>'}
          ${!d.sanonOznaceno && pocetOriginalu ? `<button class="btn" data-act="sanon-oznacit-vytistene" data-originaly="1">Založeno i s originály (${pocetOriginalu})</button>` : ''}</p></div></li>
    </ol>
    ${vsePrilohy.length ? `<div style="margin-top:10px;padding-top:8px;border-top:1px solid var(--line)">
      <div class="between" style="flex-wrap:wrap;gap:6px">
        <span class="muted"><b>Přílohy k tisku</b> (po změně obnovte náhled):</span>
        <button type="button" class="link" data-act="sanon-obnovit">Obnovit náhled podle výběru</button>
      </div>
      <div style="margin-top:6px;display:flex;flex-wrap:wrap;gap:6px 14px">${vsePrilohy.map((p) => {
        const duvod = p.jeStary ? 'starší znění dopisu' : p.jeKopie ? 'kopie dopisu – už v tisku' : 'automaticky netištěno';
        return `<label class="inline" style="margin:0;font-size:12.5px;${p.zask ? '' : 'opacity:.6;text-decoration:line-through'}"><input type="checkbox" data-sanon-nahled-priloha="${esc(p.dokId)}" data-nazev="${esc(p.nazev)}" ${p.zask ? 'checked' : ''}> <b>${esc(p.cj)}:</b> ${esc(p.nazev)}${p.autoNe && !p.zask ? ` <span class="muted">(${duvod})</span>` : ''}</label>`;
      }).join('')}</div>
    </div>` : ''}
    ${pdfRezim ? `<div style="margin-top:12px">
      ${sanonPdfNacita ? '<p class="muted">Sestavuji náhled včetně všech příloh…</p>' : ''}
      ${sanonPdfChyba ? `<p class="hlaska">${esc(sanonPdfChyba)}</p>` : ''}
      ${sanonPdfUrl ? `<iframe id="sanon-pdf-iframe" src="${sanonPdfUrl}" style="width:100%;height:78vh;border:1px solid var(--border);border-radius:6px;background:#fff" title="Náhled PDF šanonu"></iframe>` : ''}
    </div>` : ''}
  </div>`;
}

async function nactiSanonPdfNahled() {
  const dok = view.dokument;
  if (!dok || !Array.isArray(dok.sanonPdfCasti)) return;
  sanonPdfNacita = true; sanonPdfChyba = ''; render();
  try {
    const r = await fetch('/api/sanon-pdf', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: sanonTelo(dok),
    });
    if (!r.ok) throw new Error(await r.text());
    const blob = await r.blob();
    sanonZrusPdfUrl();
    sanonPdfUrl = URL.createObjectURL(blob);
  } catch (e) {
    sanonPdfChyba = 'Náhled se nepodařilo sestavit: ' + e.message;
  } finally {
    sanonPdfNacita = false; render();
  }
}

// co = { ids: Set vybranych dokumentu, denik, obsah }; pdf = rovnou presny nahled s prilohami
async function spustitTiskSanonu(r, co, pdf = false) {
  const polozky = sanonPolozkyRoku(r);
  const stavVyberu = zajistiSanonVyber(r);
  const vybrane = polozky.filter(({ d }) => co.ids.has(d.id));
  if (sanonPripravuje || (!vybrane.length && !co.denik && !co.obsah)) return;
  const vybraneIds = new Set(vybrane.map(({ d }) => d.id));
  // pocty listu vsech dokumentu jsou potreba jen pro podaci denik a obsah
  const pocitane = co.denik || co.obsah ? polozky : vybrane;

  sanonPripravuje = true; render();
  try {
    const nahledyMap = new Map();
    const kSpocitani = pocitane.filter(({ d }) => vybraneIds.has(d.id) || !(d.vytistenoStran || d.listu));
    await Promise.all(kSpocitani.map(async ({ d }) => {
      if (d.text === undefined && (d.soubory || []).some((n) => /\.(eml|zfo)$/i.test(n))) {
        try { nahledyMap.set(d.id, await api('/api/nahled-dok', { dok: d.id })); } catch (e) { /* bez nahledu */ }
      }
    }));

    const prilohyMap = new Map();
    const skupinyStran = [];
    const strankyMap = {};
    const zapati = patickaText();

    for (const { z, d } of pocitane) {
      const vybrSet = stavVyberu.prilohy.get(d.id) || new Set();
      const vybrPril = (d.soubory || []).filter((n) => vybrSet.has(n));
      prilohyMap.set(d.id, vybrPril);
      if (!vybraneIds.has(d.id) && d.vytistenoStran > 0) {
        strankyMap[d.id] = d.vytistenoStran;
        continue;
      }
      if (!vybraneIds.has(d.id) && d.listu > 0) continue; // rucne zadany pocet listu ma prednost, neni co pocitat
      const cj = cisloDokumentu(z, d);
      const casti = [{ typ: 'html', html: htmlProExport(htmlUvodDokumentuSanonu(z, d, vybrPril, nahledyMap.get(d.id))), zapati }];
      for (const nazev of vybrPril) casti.push({ typ: 'soubor', dok: d.id, nazev, cj });
      skupinyStran.push({ id: d.id, casti });
      // zalozni odhad, kdyby server bez Electronu/LibreOffice nemohl stranky spocitat
      strankyMap[d.id] = 1 + vybrPril.length;
    }

    if (skupinyStran.length) {
      try {
        const res = await fetch('/api/sanon-strany', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ skupiny: skupinyStran, zapati }),
        });
        if (res.ok) {
          const j = await res.json();
          if (j && j.strany) Object.assign(strankyMap, j.strany);
        }
      } catch (e) { /* zustava zalozni odhad */ }
    }

    const prilohySeznam = [];
    const pdfCasti = [];
    if (co.denik) pdfCasti.push({ typ: 'html', html: htmlProExport(htmlPodaciDenikSanonu(r, strankyMap)), zapati });
    if (co.obsah) pdfCasti.push({ typ: 'html', html: htmlProExport(htmlObsahSanonu(r, strankyMap)), zapati });

    for (const { z, d } of vybrane) {
      const vybrPril = prilohyMap.get(d.id) || [];
      pdfCasti.push({ typ: 'html', html: htmlProExport(htmlUvodDokumentuSanonu(z, d, vybrPril, nahledyMap.get(d.id))), zapati });
      for (const nazev of vybrPril) {
        const cj = cisloDokumentu(z, d);
        prilohySeznam.push({ cj, dokId: d.id, nazev });
        pdfCasti.push({ typ: 'soubor', dok: d.id, nazev, cj });
      }
    }

    sanonZrusPdfUrl();
    otevritDokument({
      nazev: `Sanon-${r}-${dnes()}`,
      html: dokumentSanon(r, vybrane, prilohyMap, nahledyMap, strankyMap, co),
      sanonRok: r,
      sanonDokIds: vybrane.map(({ z, d }) => ({ zId: z.id, dId: d.id })),
      sanonVybrane: [...vybraneIds],
      sanonDenik: co.denik ? sanonOtiskyDeniku(r) : null,
      sanonObsah: co.obsah ? sanonOtiskyObsahu(r) : null,
      sanonZarazeni: sanonZarazeni(r, vybraneIds),
      sanonStranky: strankyMap,
      sanonPrilohy: prilohySeznam,
      sanonPdfCasti: pdfCasti,
      sanonPdfRezim: pdf,
      sanonOznaceno: false,
    });
    $('#scroll').scrollTop = 0;
    if (pdf) nactiSanonPdfNahled();
  } finally {
    sanonPripravuje = false; render();
  }
}

const sanonTelo = (dok) => JSON.stringify({ casti: dok.sanonPdfCasti, zapati: patickaText(), nazev: `${dok.nazev}.pdf` });
function sanonZmenStav(z, d, zalozeno, text) {
  if (zalozeno) sanonOznac(d); else { d.vytisteno = ''; delete d.sanonOtisk; }
  zapisProtokol(z, text);
}

Object.assign(akce, {
  'sanon-filtr': (d) => { view.sf = d.f; view.sLimit = 0; },
  'sanon-dalsi': () => { view.sLimit = (view.sLimit || SANON_NAJEDNOU) + SANON_NAJEDNOU; },
  // jen dokumenty jednoho spisu primo z jeho detailu; podaci denik a obsah se vymeni pozdeji najednou
  'sanon-tisk-spis': (d) => {
    const z = spisPodleId(d.z);
    if (!z) return false;
    const ids = new Set(d.d ? [d.d] : z.dokumenty.filter(sanonDokVychoziKTisku).map((x) => x.id));
    spustitTiskSanonu(z.rok, { ids, denik: false, obsah: false });
    return false;
  },
  'sanon-originaly': () => {
    const r = view.prok || new Date().getFullYear();
    const pol = sanonPolozkyRoku(r).filter(({ d }) => sanonStavDok(d) === 'original');
    if (!pol.length || !confirm(`Je ${kolik(pol.length, 'listinný originál založený', 'listinné originály založené', 'listinných originálů založených')} v šanonu ${r}?`)) return false;
    for (const { z, d } of pol) sanonZmenStav(z, d, true, `Originál dokumentu ${cisloDokumentu(z, d)} založen do šanonu`);
    ulozit();
  },
  'sanon-otevrit-pdf': (_d, btn) => {
    const dok = view.dokument;
    if (!dok || !Array.isArray(dok.sanonPdfCasti)) return false;
    const popis = btn.textContent;
    btn.textContent = 'Sestavuji PDF…'; btn.disabled = true;
    fetch('/api/sanon-otevrit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: sanonTelo(dok) })
      .then((r) => (r.ok ? null : r.text().then((t) => { throw new Error(t); })))
      .catch((e) => alert('PDF k tisku se nepodařilo otevřít. ' + e.message))
      .finally(() => { btn.textContent = popis; btn.disabled = false; });
    return false;
  },
  'sanon-vyber': (d) => {
    const r = view.prok || new Date().getFullYear();
    const pol = sanonPolozkyRoku(r);
    const stavVyberu = zajistiSanonVyber(r);
    if (d.co === 'vse') { stavVyberu.ids = new Set(pol.map(({ d: x }) => x.id)); view.sf = 'rok'; }
    else if (d.co === 'nic') stavVyberu.ids = new Set();
    else if (d.co === 'bez-obrazku') {
      for (const { d: x } of pol) {
        const set = stavVyberu.prilohy.get(x.id);
        if (set) {
          for (const n of [...set]) if (SANON_OBRAZEK_RE.test(n)) set.delete(n);
          sanonUlozPrilohyDok(x, set);
        }
      }
      ulozit();
    } else stavVyberu.ids = new Set(pol.filter(({ d: x }) => sanonDokVychoziKTisku(x)).map(({ d: x }) => x.id));
  },
  'sanon-stav': (d) => {
    const z = spisPodleId(d.z);
    const dok = z && z.dokumenty.find((x) => x.id === d.d);
    if (!dok) return false;
    const nastavit = d.v === '1';
    sanonZmenStav(z, dok, nastavit, nastavit ? `Dokument ${cisloDokumentu(z, dok)} označen jako založený ve fyzickém šanonu` : `Zrušeno označení tisku dokumentu ${cisloDokumentu(z, dok)}`);
    if (sanonVyber) { if (sanonDokVychoziKTisku(dok)) sanonVyber.ids.add(dok.id); else sanonVyber.ids.delete(dok.id); }
    ulozit();
  },
  'sanon-stav-vybrane': (d) => {
    const r = view.prok || new Date().getFullYear();
    const stavVyberu = zajistiSanonVyber(r);
    const nastavit = d.v === '1';
    let n = 0;
    for (const id of [...stavVyberu.ids]) {
      const nalez = sanonNajdiDok(id);
      if (!nalez) continue;
      sanonZmenStav(nalez.z, nalez.d, nastavit, nastavit ? `Dokument ${cisloDokumentu(nalez.z, nalez.d)} hromadně označen jako vytištěný v šanonu` : `U dokumentu ${cisloDokumentu(nalez.z, nalez.d)} zrušeno označení tisku v šanonu`);
      n += 1;
    }
    if (nastavit) stavVyberu.ids.clear();
    if (n) ulozit();
  },
  'sanon-tisk': () => {
    const r = view.prok || new Date().getFullYear(), vyber = zajistiSanonVyber(r);
    spustitTiskSanonu(r, { ids: vyber.ids, denik: sanonPrehledVybrany(vyber, r, 'denik'), obsah: sanonPrehledVybrany(vyber, r, 'obsah') });
    return false;
  },
  'sanon-tisk-vse': () => {
    const r = view.prok || new Date().getFullYear();
    spustitTiskSanonu(r, { ids: new Set(sanonPolozkyRoku(r).map(({ d }) => d.id)), denik: true, obsah: true });
    return false;
  },
  'sanon-rezim': (d) => {
    const dok = view.dokument;
    if (!dok || !dok.sanonRok) return false;
    dok.sanonPdfRezim = d.r === 'pdf';
    if (dok.sanonPdfRezim && !sanonPdfUrl && !sanonPdfNacita) {
      nactiSanonPdfNahled();
      return false;
    }
  },
  'sanon-obnovit': () => {
    const dok = view.dokument;
    if (!dok || !dok.sanonRok) return false;
    spustitTiskSanonu(dok.sanonRok, { ids: new Set(dok.sanonVybrane), denik: !!dok.sanonDenik, obsah: !!dok.sanonObsah }, !!dok.sanonPdfRezim);
    return false;
  },
  'sanon-kompletni-pdf': (_d, btn) => {
    const dok = view.dokument;
    if (!dok || !Array.isArray(dok.sanonPdfCasti)) return false;
    const popis = btn.textContent;
    btn.textContent = 'Sestavuji PDF…'; btn.disabled = true;
    fetch('/api/sanon-pdf', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: sanonTelo(dok),
    })
      .then((r) => (r.ok ? r.blob() : r.text().then((t) => { throw new Error(t); })))
      .then((blob) => ulozitSoubor(blob, `${dok.nazev}.pdf`))
      .catch((e) => alert('Kompletní PDF šanonu se nepodařilo vytvořit. ' + e.message))
      .finally(() => { btn.textContent = popis; btn.disabled = false; });
    return false;
  },
  'sanon-oznacit-vytistene': (d) => {
    const dok = view.dokument;
    if (!dok || !Array.isArray(dok.sanonDokIds)) return false;
    const stranky = dok.sanonStranky || {};
    if (d && d.originaly) for (const { z, d: x } of sanonOriginalyTisku(dok)) sanonZmenStav(z, x, true, `Originál dokumentu ${cisloDokumentu(z, x)} založen do šanonu`);
    for (const { zId, dId } of dok.sanonDokIds) {
      const z = spisPodleId(zId);
      const x = z && z.dokumenty.find((m) => m.id === dId);
      if (x) {
        sanonOznac(x, stranky[dId]);
        zapisProtokol(z, `Dokument ${cisloDokumentu(z, x)} vytištěn do fyzického šanonu${x.vytistenoStran ? ` (${x.vytistenoStran} str.)` : ''}`);
      }
    }
    // otisky jsou z doby pripravy tisku: co se zmenilo mezitim, zustane jako zmena
    const prehledy = (db.posta.sanonTisk ??= {})[dok.sanonRok] ??= {};
    if (dok.sanonDenik) prehledy.denik = { den: dnes(), radky: dok.sanonDenik };
    if (dok.sanonObsah) prehledy.obsah = { den: dnes(), radky: dok.sanonObsah };
    dok.sanonOznaceno = true;
    sanonVyber = null;
    ulozit();
  },
  'sanon-priloha': (d) => {
    fetch(`/api/priloha-otevrit?z=${encodeURIComponent(d.d)}&n=${encodeURIComponent(d.n)}`, { method: 'POST' })
      .then((r) => { if (!r.ok) alert('Soubor se nepodařilo otevřít.'); });
    return false;
  },
});

document.addEventListener('change', (e) => {
  if (e.target.dataset && e.target.dataset.sanonListy) {
    const nalez = sanonNajdiDok(e.target.dataset.sanonListy);
    if (nalez) {
      const val = String(e.target.value || '').trim();
      if (!val) delete nalez.d.listu;
      else nalez.d.listu = Math.max(1, Math.floor(+val || 1));
      ulozit();
      render();
    }
    return;
  }
  if (e.target.dataset && e.target.dataset.sanonPrehled) {
    zajistiSanonVyber(view.prok || new Date().getFullYear())[e.target.dataset.sanonPrehled] = e.target.checked;
    render();
    return;
  }
  if (e.target.dataset && e.target.dataset.sanonVyber) {
    const stavVyberu = zajistiSanonVyber(view.prok || new Date().getFullYear());
    const id = e.target.dataset.sanonVyber;
    if (e.target.checked) stavVyberu.ids.add(id); else stavVyberu.ids.delete(id);
    render();
    return;
  }
  if (e.target.dataset && (e.target.dataset.sanonPriloha || e.target.dataset.sanonNahledPriloha)) {
    const id = e.target.dataset.sanonPriloha || e.target.dataset.sanonNahledPriloha;
    const nazev = e.target.dataset.nazev;
    const rokS = view.dokument?.sanonRok || view.prok || new Date().getFullYear();
    const stavVyberu = zajistiSanonVyber(rokS);
    let set = stavVyberu.prilohy.get(id);
    if (!set) { set = new Set(); stavVyberu.prilohy.set(id, set); }
    if (e.target.checked) set.add(nazev); else set.delete(nazev);
    const nalez = sanonNajdiDok(id);
    if (nalez) {
      sanonUlozPrilohyDok(nalez.d, set);
      ulozit();
    }
    render();
  }
});
