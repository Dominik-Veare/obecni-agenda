// Posta a spisy: pomocna evidence. Jedno cislo jednaci = spis, pod nim libovolny pocet dokumentu
// (prijate, odeslane, interni zaznamy) cislovanych 1/2026-1, 1/2026-2 ... jako ve sbernem archu.
// Oficialnim zaznamem zustava vytisteny podaci denik (vyhlaska c. 259/2012 Sb.).
const ZPUSOBY_DORUCENI = ['pošta', 'datová schránka', 'e-mail', 'e-podatelna', 'osobně'];
const ZPUSOBY_VYRIZENI = ['dokumentem', 'vzetím na vědomí', 'postoupením', 'záznamem na dokumentu', 'jinak'];
const SMERY = { prijaty: 'Přijatý', odeslany: 'Odeslaný', vlastni: 'Interní záznam' };
const SMER_CHIP = { prijaty: 'svoz', odeslany: 'urad', vlastni: 'udalost' };

const cisloJednaci = (z) => `${db.posta.zkratka ? db.posta.zkratka + '-' : ''}${z.poradi}/${z.rok}`;
const cisloDokumentu = (z, d) => `${cisloJednaci(z)}-${d.c}`;
const spisPodleId = (id) => db.posta.zaznamy.find((z) => z.id === id);
// Nabidka spisu pro vyberova pole v jinych zalozkach (uredni deska, smlouvy): 200 nejnovejsich a vzdy i prave vybrany,
// jinak by pole u starsiho spisu ukazovalo „—“. Seznam se behem jednoho vykresleni sestavi jen jednou.
function moznostiSpisu(vybrany, delka = 48) {
  const spisy = jednou('spisy-nabidka', () => db.posta.zaznamy.filter((z) => !z.zruseno).sort((a, b) => (b.rok - a.rok) || (b.poradi - a.poradi)).slice(0, 200));
  const navic = vybrany && !spisy.some((x) => x.id === vybrany) ? spisPodleId(vybrany) : null;
  return (navic ? [navic, ...spisy] : spisy).map((x) => `<option value="${x.id}" ${x.id === vybrany ? 'selected' : ''}>${esc(cisloJednaci(x))} · ${esc((x.vec || 'bez popisu').slice(0, delka))}</option>`).join('');
}
const zaznamyRoku = (r) => db.posta.zaznamy.filter((z) => z.rok === r).sort((a, b) => b.poradi - a.poradi);
const nevyrizenySpis = (z) => !z.vyrizeno && !z.zruseno;
const postaPoLhute = (z) => nevyrizenySpis(z) && z.lhuta && dniDo(z.lhuta) < 0;
const prilohaUrl = (d, nazev) => `/api/priloha?z=${encodeURIComponent(d.id)}${nazev ? '&n=' + encodeURIComponent(nazev) : ''}`;
// kdo smi podepisovat dopisy: starosta a mistostarosta (podle funkce v zalozce Obec)
const podepisujici = () => { const p = db.zastupitele.filter((c) => /starost/i.test(c.funkce || '')); return p.length ? p : db.zastupitele; };
// U vypraveneho dopisu plati jmeno a funkce z doby vypraveni (d.podepsal): po zmene slozeni zastupitelstva by jinak
// stary dopis ukazoval noveho starostu. Jinak zvoleny clen, pak starosta, pak prvni, kdo smi podepisovat.
const podepisujeDopis = (d) => (d.vypraveno && d.podepsal) || db.zastupitele.find((c) => c.id === d.podepisuje) || db.zastupitele.find((c) => (c.funkce || '').trim().toLowerCase().startsWith('starost')) || podepisujici()[0] || { jmeno: '', funkce: 'starosta' };
// „K c. j.“ odeslaneho dokumentu: jeho vlastni udaj, jinak cislo jednaci odesilatele spisu. Odpoved jinemu ucastnikovi
// (d.jinyAdresat) cislo odesilatele spisu nedostane: nepatri mu.
const kCj = (z, d) => d.cj || (d.jinyAdresat ? '' : z.cjOdesilatele || '');
const volbaPodepisujiciho = (atributy, vybrany) => `<select ${atributy}>${podepisujici().map((c) => `<option value="${c.id}" ${c.id === vybrany ? 'selected' : ''}>${esc(c.jmeno)}, ${esc(c.funkce)}</option>`).join('')}</select>`;
const adresaEmailu = (s) => (/[\w.+-]+@[\w-]+(\.[\w-]+)+/.exec(s || '') || [''])[0];

// Poradove cislo dalsiho spisu v roce: o jedno vyssi nez nejvyssi pouzite, nejmene vsak cislo, od ktereho ma rada zacinat
// (db.posta.prvniCislo[rok]; pro pripad, ze cast cisel uz byla pridelena v listinnem deniku).
const dalsiPoradi = (r) => Math.max(Math.max(0, ...db.posta.zaznamy.filter((z) => z.rok === r).map((z) => z.poradi)) + 1, +(db.posta.prvniCislo || {})[r] || 1);

// Zmena cisla jednaciho spisu. Vraci text chyby, nebo '' kdyz se zmena provedla.
function zmenCisloSpisu(z, poradi, rokSpisu) {
  if (!Number.isInteger(poradi) || poradi < 1 || poradi > 99999) return 'Pořadové číslo musí být celé číslo od 1.';
  if (!Number.isInteger(rokSpisu) || rokSpisu < 1990 || rokSpisu > 2100) return 'Rok není platný.';
  if (poradi === z.poradi && rokSpisu === z.rok) return '';
  const jiny = db.posta.zaznamy.find((x) => x !== z && x.rok === rokSpisu && x.poradi === poradi);
  const uzavreny = [z.rok, rokSpisu].find(uzaverkaRoku);
  if (uzavreny) return `Podací deník ${uzavreny} je uzavřený, čísla se v něm už nemění. Nejdřív rok znovu otevřete v Uzavření roku.`;
  if (jiny) return `Číslo jednací ${cisloJednaci({ poradi, rok: rokSpisu })} už má spis „${jiny.vec || 'bez popisu'}“. Dvě stejná čísla být nemohou.`;
  const stare = cisloJednaci(z);
  z.poradi = poradi; z.rok = rokSpisu;
  zapisProtokol(z, `Číslo jednací změněno z ${stare} na ${cisloJednaci(z)}`);
  return '';
}

function zapisProtokol(z, text) { (z.protokol ??= []).push({ cas: new Date().toISOString(), text }); }

function novySpis(pole) {
  const rokSpisu = rokProSpis(pole.rok || new Date().getFullYear());
  otevriProNovySpis(rokSpisu);
  const poradi = dalsiPoradi(rokSpisu);
  const z = { id: uid(), poradi, smer: 'doruceny', datum: dnes(), zpusob: '', odesilatel: '', cjOdesilatele: '', vec: '', vyrizuje: '', lhuta: '',
    zpusobVyrizeni: '', vyrizeno: '', adresat: '', spisZnak: '', skart: '', poznamka: '', dokumenty: [], protokol: [], ...pole, rok: rokSpisu };
  db.posta.zaznamy.push(z);
  zapisProtokol(z, `Spis založen pod č. j. ${cisloJednaci(z)}`);
  return z;
}

function pridejDokument(z, pole) {
  const d = { id: uid(), smer: 'prijaty', datum: dnes(), zpusob: '', kdo: '', cj: '', popis: '', soubory: [], ...pole };
  // z.posledniC = nejvyssi cislo dokumentu, ktery uz mel dopis nebo byl vypraven a pak byl smazan: takove cislo se znovu neprideli
  d.c = Math.max(0, +z.posledniC || 0, ...z.dokumenty.map((x) => x.c)) + 1;
  z.dokumenty.push(d);
  zapisProtokol(z, `${SMERY[d.smer]} dokument ${cisloDokumentu(z, d)}${d.popis ? ': ' + d.popis : ''}${d.zpusob ? ' (' + d.zpusob + ')' : ''}`);
  return d;
}

// Starsi zaznamy (jeden zaznam = jeden dokument) prevede na spis s jednim dokumentem. Slozka priloh zustava stejna.
function migrujPostu() {
  db.posta.plan ??= VYCHOZI_PLAN.map((p) => ({ ...p }));
  for (const z of db.posta.zaznamy) {
    if (z.dokumenty) continue;
    const vlastni = z.smer === 'vlastni';
    z.dokumenty = [{ id: z.id, c: 1, smer: vlastni ? 'odeslany' : 'prijaty', datum: z.datum, zpusob: z.zpusob || '', kdo: vlastni ? z.adresat || '' : z.odesilatel || '', cj: z.cjOdesilatele || '', popis: z.vec || '',
      soubory: z.soubory || [], demo: z.demo, kanal: z.demo ? (z.zpusob === 'e-mail' ? 'email' : 'datovka') : undefined }];
    delete z.soubory; delete z.listu;
    z.protokol = [{ cas: new Date((z.datum || dnes()) + 'T12:00:00').toISOString(), text: `Spis založen pod č. j. ${cisloJednaci(z)}` }];
  }
  // zpravy zaevidovane pred zavedenim dokumentu ukazuji na prvni dokument spisu
  for (const k of KANALY_ZPRAV) for (const m of db[k].zpravy) if (m.zaznam && !m.dokument) m.dokument = m.zaznam;
}

function stavZaznamu(z) {
  if (z.zruseno) return '<span class="tag plain">zrušeno</span>';
  if (z.vyrizeno) return '<span class="tag ok">vyřízeno</span>';
  if (z.lhuta) return tagTermin(z.lhuta);
  return '<span class="tag plain">v řešení</span>';
}

// ---------- posta (zpravy, schranky, uhrady, odeslani) ----------
function vPosta() {
  if (view.pv === 'email') return vEmail();
  if (view.pv === 'datovka') return vDatovka();
  if (view.pv === 'uhrady') return vUhrady();
  if (view.pv === 'odeslane') return vOdeslane();
  if (view.pv === 'adresar') return vAdresar();
  if (view.pv === 'odeslat') return vOdeslatZpravu();
  return vZpravy();
}

// ---------- spisy (evidence, podaci denik, pisemnosti, tisk sanonu, spisovy plan) ----------
function vSpisy() {
  if (view.pv === 'plan') return vPlan();
  if (view.pv === 'pisemnosti') return vPisemnosti();
  if (view.pv === 'tisk') return vTiskSanonu();
  if (view.pv === 'uzaverka') return vUzaverka();
  const otevreny = view.zid && spisPodleId(view.zid);
  if (otevreny) return vSpis(otevreny);

  view.prok ??= new Date().getFullYear();
  view.pf ??= 'vse';
  const r = view.prok;
  const vse = zaznamyRoku(r), platne = vse.filter((z) => !z.zruseno);
  const kTisku = vse.reduce((s, z) => s + sanonChybiVeSpisu(z).length, 0);
  const f = (k, n) => `<button class="${view.pf === k ? 'on' : ''}" data-act="posta-filtr" data-f="${k}">${n}</button>`;

  return `
    <div class="between">
      <div class="hd-levy"><h1>Spisy</h1>${prepinacSpisu()}
        <span class="prepinac"><button type="button" data-act="posta-rok" data-o="-1">‹ ${r - 1}</button><button class="on" type="button" disabled>${r}</button><button type="button" data-act="posta-rok" data-o="1">${r + 1} ›</button></span></div>
      <span class="hd-pravy">
        <button class="btn" data-act="posta-pohled" data-p="uzaverka">${uzaverkaRoku(r) ? `Rok ${r} je uzavřený` : `Uzavřít rok ${r}`}</button>
        <button class="btn primary" data-act="posta-novy" data-smer="doruceny">+ Nový spis</button>
      </span>
    </div>
    ${novySpisKoncept ? vNovySpis() : ''}
    ${vNoveSkeny()}
    <div class="stats ctyri" style="margin-top:22px">
      <div><span>Spisů v roce</span><b>${platne.length}</b><small>${kolik(platne.reduce((s, z) => s + z.dokumenty.length, 0), 'dokument', 'dokumenty', 'dokumentů')} celkem${vse.length > platne.length ? `, ${kolik(vse.length - platne.length, 'zrušený spis', 'zrušené spisy', 'zrušených spisů')}` : ''}</small></div>
      <div><span>Nevyřízeno</span><b>${vse.filter(nevyrizenySpis).length}</b><small>čeká na vyřízení</small></div>
      <div><span>Po lhůtě</span><b>${vse.filter(postaPoLhute).length}</b><small>překročená lhůta k vyřízení</small></div>
      <div><span>Chybí v šanonu</span><b>${kTisku}</b><small>${kTisku ? '<button class="link" data-act="posta-pohled" data-p="tisk">vytisknout a založit</button>' : 'papír odpovídá evidenci'}</small></div>
    </div>
    <div class="between" style="margin-bottom:10px"><span class="prepinac">${f('vse', 'Vše')}${f('nevyrizene', 'Nevyřízené')}${f('sanon', 'Chybí v šanonu')}${f('dorucene', 'Doručené')}${f('vlastni', 'Vlastní')}</span>
      <input type="text" id="posta-hledat" aria-label="Hledat ve spisech všech let" placeholder="Hledat ve všech letech…" value="${esc(view.ph || '')}" style="width:300px;margin:0"></div>
    <div class="card" id="posta-seznam">${vSeznamSpisu()}</div>
    ${zadosti106(r).length || view.z106 === r || view.karta106 ? vZprava106(r) : ''}
    <div class="card"><h2>Podací deník a nastavení</h2>
      <p><button class="btn" data-act="posta-denik">Podací deník ${r} (tisk)</button> <button class="btn" data-act="posta-pohled" data-p="plan">Spisový a skartační plán</button>
        ${zadosti106(r).length || view.z106 === r ? '' : `<button class="btn" data-act="posta-106">Žádosti o informace ${r}</button>`} ${navodOdkaz('spisova-sluzba', 'Právní opora: spisová služba')}</p>
      <details id="posta-cislovani" ${view.cislovani ? 'open' : ''}><summary>Číslování spisů</summary>
      <div class="row" style="align-items:flex-end"><label style="max-width:260px">Zkratka před číslem jednacím (nepovinné)<input type="text" data-path="posta.zkratka" data-rr value="${esc(db.posta.zkratka)}" placeholder="např. OÚM"></label>
        <label style="max-width:230px">Číslování v roce ${r} začíná od<input type="number" id="posta-prvni" min="1" step="1" value="${+(db.posta.prvniCislo || {})[r] || 1}"></label>
        <p class="muted" style="flex:2;margin:0 0 8px">Další nový spis v roce ${r} dostane č. j. <b>${esc(cisloJednaci({ poradi: dalsiPoradi(r), rok: r }))}</b>. Číslo jednotlivého spisu změníte v jeho detailu.</p></div></details>
      ${vNastaveniSkenu()}
      ${vStavTextu()}
      <p class="muted">Evidence je pomocná. Oficiálním záznamem spisové služby zůstává vytištěný podací deník; pravidla určuje spisový řád obce.</p>
    </div>`;
}

// Seznam spisu v evidenci. Hledani prochazi vsechny roky a i jednotlive dokumenty vcetne nazvu souboru.
const SPISU_NAJEDNOU = 50;
const FILTRY_SPISU = { vse: () => true, nevyrizene: nevyrizenySpis, sanon: (z) => sanonChybiVeSpisu(z).length > 0, dorucene: (z) => z.smer !== 'vlastni', vlastni: (z) => z.smer === 'vlastni' };
const textSpisu = (z) => bezDiakritiky([cisloJednaci(z), z.vec, z.odesilatel, z.cjOdesilatele, z.adresat, z.vyrizuje, z.poznamka, z.spisZnak, ...z.dokumenty.flatMap((d) => [d.popis, d.kdo, d.cj, ...(d.soubory || [])])].join(' '));
function vSeznamSpisu() {
  const slova = bezDiakritiky(view.ph).split(/\s+/).filter(Boolean);
  const zaklad = slova.length ? [...db.posta.zaznamy].sort((a, b) => (b.rok - a.rok) || (b.poradi - a.poradi)) : zaznamyRoku(view.prok);
  const spisy = zaklad.filter(FILTRY_SPISU[view.pf] || FILTRY_SPISU.vse).filter((z) => { if (!slova.length) return true; const t = textSpisu(z); return slova.every((s, i) => t.includes(s) || slovoVPriloze(z, i, view.ph)); });
  if (!spisy.length) return `<p class="muted">${slova.length ? 'Nic nenalezeno. Hledá se ve všech letech, i v dokumentech a názvech souborů.' : db.posta.zaznamy.some((z) => z.rok === view.prok) ? 'Tomuto výběru neodpovídá žádný spis.' : 'Žádné spisy. Nový založíte tlačítkem nahoře nebo zaevidováním zprávy z e-mailu či datovky.'}</p>`;
  const limit = view.pLimit || SPISU_NAJEDNOU;
  const radky = spisy.slice(0, limit).map((z) => {
    const kdo = z.smer === 'vlastni' ? 'vlastní podnět' + (z.adresat ? ' → ' + z.adresat : '') : [z.odesilatel, z.zpusob].filter(Boolean).join(' · ');
    return `<tr class="click ${z.zruseno ? 'zruseny' : ''}" data-act="posta-otevrit" data-id="${z.id}">
      <td class="nowrap"><b>${esc(cisloJednaci(z))}</b><br><span class="muted">${fmt(z.datum)}</span></td>
      <td><span class="spis-vec">${esc(z.vec) || '<span class="muted">bez popisu</span>'}</span><br><span class="muted">${esc(kdo)}${z.vyrizuje ? ` · vyřizuje ${esc(z.vyrizuje)}` : ''}${z.demo ? ' · <b>ukázka</b>' : ''}</span>${slova.length ? ukazkaZPriloh(z, view.ph, textSpisu(z), slova) : ''}</td>
      <td class="num">${z.dokumenty.length}</td>
      <td class="nowrap">${stavZaznamu(z)}${z.vyrizeno && !(z.spisZnak || '').trim() ? ' <span class="tag warn">chybí znak</span>' : ''}</td>
      <td class="spis-sanon">${sanonZnackaSpisu(z)}</td></tr>`;
  }).join('');
  return `${slova.length ? `<p class="muted">Nalezeno ${kolik(spisy.length, 'spis', 'spisy', 'spisů')} ve všech letech.</p>` : ''}
    <table id="posta-tab"><tr><th>Č. j.</th><th>Věc</th><th class="num">Dok.</th><th>Vyřízení</th><th>Šanon</th></tr>${radky}</table>
    ${spisy.length > limit ? `<p><button class="btn" data-act="posta-dalsi">Zobrazit další (${spisy.length - limit})</button></p>` : ''}`;
}

// ---------- zalozeni spisu ----------
// Kratky formular: cislo jednaci je videt hned, aby ho slo napsat na doruceny papir. Do ulozeni se nic nezaklada,
// zruseny formular tedy nenecha v rade prazdny spis.
let novySpisKoncept = null;
let novySpisHlaska = '';
const rokNovehoSpisu = () => rokProSpis(+(novySpisKoncept.datum || dnes()).slice(0, 4));
const cisloNovehoSpisu = () => cisloJednaci({ poradi: dalsiPoradi(rokNovehoSpisu()), rok: rokNovehoSpisu() });
function novySpisZaklad(smer) {
  const posledni = db.posta.zaznamy[db.posta.zaznamy.length - 1];
  return { smer, vec: '', kdo: '', cj: '', datum: dnes(), zpusob: smer === 'vlastni' ? '' : 'pošta', vyrizuje: posledni?.vyrizuje || '' };
}
function vNovySpis() {
  const n = novySpisKoncept, vlastni = n.smer === 'vlastni';
  const pole = (k, popis, extra = '', typ = 'text') => `<label>${popis}<input type="${typ}" id="ns-${k}" data-novy="${k}" value="${esc(n[k])}" ${extra}></label>`;
  const smer = (k, popis) => `<button type="button" class="${n.smer === k ? 'on' : ''}" data-act="spis-novy-smer" data-s="${k}">${popis}</button>`;
  return `<section class="card import ${objeveni('novy-spis')}" id="novy-spis">
    <div class="between"><h2>Nový spis <span id="ns-cislo">č. j. ${esc(cisloNovehoSpisu())}</span></h2><span class="prepinac">${smer('doruceny', 'Přišlo nám')}${smer('vlastni', 'Vlastní podnět')}</span></div>
    ${n.sken ? `<p class="hlaska">Ke spisu se přiloží sken <b>${esc(n.sken)}</b>.</p>` : ''}
    ${pole('vec', 'Věc', 'placeholder="Čeho se spis týká" autocomplete="off"')}
    <div class="row">${pole('kdo', vlastni ? 'Koho se týká, adresát (nepovinné)' : 'Od koho', 'list="dl-ns-osoby" autocomplete="off"')}
      ${vlastni ? '' : pole('cj', 'Jejich č. j. (nepovinné)', 'autocomplete="off"')}</div>
    <div class="row">${pole('datum', vlastni ? 'Datum vzniku' : 'Datum doručení', 'required', 'date')}
      ${vlastni ? '' : `<label>Způsob doručení<select id="ns-zpusob" data-novy="zpusob">${ZPUSOBY_DORUCENI.map((m) => `<option ${m === n.zpusob ? 'selected' : ''}>${m}</option>`).join('')}</select></label>`}
      ${pole('vyrizuje', 'Vyřizuje', 'list="dl-ns-vyrizuje"')}</div>
    <p><button type="button" class="btn primary" data-act="spis-zalozit">Založit a otevřít</button> <button type="button" class="btn" data-act="spis-zalozit" data-dalsi="1">Založit a zapsat další</button> <button type="button" class="link" data-act="spis-novy-zrusit">Zrušit</button></p>
    <p class="muted" id="ns-hlaska" role="status">${novySpisHlaska ? `<span class="tag ok">založeno</span> ${esc(novySpisHlaska)}` : esc(napovedaNovehoSpisu())}</p>
    <datalist id="dl-ns-osoby">${[...new Set(db.posta.zaznamy.flatMap((x) => [x.odesilatel, x.adresat]).filter(Boolean))].map((x) => `<option value="${esc(x)}">`).join('')}</datalist>
    <datalist id="dl-ns-vyrizuje">${db.zastupitele.map((x) => `<option value="${esc(x.jmeno)}">`).join('')}</datalist>
  </section>`;
}
for (const udalost of ['input', 'change']) document.addEventListener(udalost, (e) => {
  const klic = e.target.dataset && e.target.dataset.novy;
  if (!klic || !novySpisKoncept) return;
  novySpisKoncept[klic] = e.target.value;
  if (klic === 'datum') { $('#ns-hlaska').textContent = napovedaNovehoSpisu(); $('#ns-cislo').textContent = `č. j. ${cisloNovehoSpisu()}`; }
});
// Enter v poli zalozi spis stejne jako hlavni tlacitko
document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches?.('#novy-spis input')) { e.preventDefault(); $('#novy-spis [data-act=spis-zalozit]').click(); } });

// ---------- detail spisu ----------
// Tri veci, ktere musi byt u kazdeho spisu hotove, a u kazde jedno tlacitko. Tyz udaj jde menit i v panelu vpravo.
function vCestaSpisu(z) {
  if (z.zruseno) return vZrusenySpis(z);
  const znak = (z.spisZnak || '').trim(), plan = znak && polozkaPlanu(znak), navrh = znak ? null : navrhSpisovehoZnaku(z);
  const chybi = sanonChybiVeSpisu(z), kTisku = chybi.filter(sanonDokVychoziKTisku), originaly = chybi.length - kTisku.length;
  const cast = (hotovo, nazev, stav, tlacitko) => `<div class="${hotovo ? 'ok' : ''}"><b>${hotovo ? '<i aria-hidden="true">✓</i>' : ''}${nazev}</b><span>${stav}</span>${tlacitko}</div>`;
  const stavSanonu = !z.dokumenty.length ? 'zatím bez dokumentů' : !chybi.length ? 'všechny dokumenty jsou založené'
    : [kTisku.length ? `${kolik(kTisku.length, 'dokument', 'dokumenty', 'dokumentů')} k dotištění` : '', originaly ? `${kolik(originaly, 'originál', 'originály', 'originálů')} k založení` : ''].filter(Boolean).join(', ');
  return `<section class="spis-cesta noprint" aria-label="Co u spisu zbývá">
      ${cast(!!z.vyrizeno, 'Vyřízení', z.vyrizeno ? `vyřízeno ${fmt(z.vyrizeno)}${z.zpusobVyrizeni ? ' ' + esc(z.zpusobVyrizeni) : ''}` : z.lhuta ? `lhůta do ${fmt(z.lhuta)}` : 'v řešení, bez lhůty',
    z.vyrizeno ? '<button class="link" data-act="posta-znovu">Znovu otevřít</button>' : '<button class="btn male" data-act="posta-vyridit">Vyřízeno dnes</button>')}
      ${cast(!!znak, 'Spisový znak', znak ? `${esc(znak)}${plan ? ' ' + esc(plan.nazev) : ''}${z.skart ? `, ${esc(z.skart)}` : ''}` : navrh ? `návrh ${esc(navrh.znak)} ${esc(navrh.nazev)}` : 'není přiřazený',
    navrh ? `<button class="btn male" data-act="plan-pouzit-navrh" data-znak="${esc(navrh.znak)}">Použít návrh</button>` : '')}
      ${cast(!!z.dokumenty.length && !chybi.length, 'Šanon', stavSanonu, kTisku.length ? `<button class="btn male" data-act="sanon-tisk-spis" data-z="${z.id}">Vytisknout do šanonu</button>`
    : originaly === 1 ? `<button class="btn male" data-act="sanon-stav" data-z="${z.id}" data-d="${chybi[0].id}" data-v="1">Originál je založený</button>` : '')}
    </section>
    ${!znak && view.vyrizZnak ? `<div class="hlaska" id="vyr-znak-box" style="margin:0 0 20px">
      <b>Před vyřízením je nutné vložit spisový znak.</b>
      <label style="margin-top:6px;max-width:560px">Spisový znak<select id="vyr-znak"><option value="">— vyberte —</option>${moznostiPlanuOptions(navrh?.znak || '')}</select></label>
      <p style="margin:8px 0 0"><button class="btn primary" data-act="plan-vyber-vyridit">Přiřadit znak a vyřídit</button> <button class="link" data-act="vyr-znak-zrusit" style="margin-left:8px">zrušit</button></p>
    </div>` : ''}`;
}

function vSpis(z) {
  const zi = db.posta.zaznamy.indexOf(z);
  const c = `posta.zaznamy.${zi}`;
  const pole = (k, popis, extra = '') => `<label>${popis}<input type="text" data-path="${c}.${k}" data-rr value="${esc(z[k])}" ${extra}></label>`;
  const vyber = (cesta, hodnota, moznosti, prazdna) => `<select data-path="${cesta}" data-rr>${prazdna ? '<option value="">—</option>' : ''}${moznosti.map((m) => `<option ${m === hodnota ? 'selected' : ''}>${m}</option>`).join('')}</select>`;
  const prvni = z.dokumenty[0];

  const dokumenty = z.dokumenty.map((d, di) => {
    const dc = `${c}.dokumenty.${di}`;
    const otevreny = view.did === d.id;
    const sanon = sanonStavDok(d);
    return `<div class="dok ${otevreny ? `otevreny ${objeveni('dok-otevreny', d.id)}` : ''}">
      <div class="dok-hd"><span class="chip ${SMER_CHIP[d.smer]}">${d.text !== undefined && druhPisemnosti(d) !== 'dopis' ? DRUHY_PISEMNOSTI[druhPisemnosti(d)] : SMERY[d.smer]}</span><b>${esc(cisloDokumentu(z, d))}</b>
        <span class="muted">${fmt(d.datum)}${d.zpusob ? ' · ' + esc(d.zpusob) : ''}${d.kdo ? ` · ${d.smer === 'odeslany' ? 'komu: ' : ''}${esc(d.kdo)}` : ''}${d.cj ? ' · jejich č. j. ' + esc(d.cj) : ''}${d.demo ? ' · <b>ukázka</b>' : ''}</span>
        ${d.smer === 'odeslany' ? vypravaStav(d) : ''}
        <span class="tag ${SANON_STAVY[sanon][1]}" title="${d.vytisteno ? `Založeno ${fmt(d.vytisteno)}` : 'Papírový šanon'}">${SANON_STAVY[sanon][0]}</span>
        ${d.cekaZfo ? '<span class="tag warn">čeká na .zfo</span>' : ''}
        <span class="dok-listu"><label class="inline" title="Skutečný fyzický počet listů (provázáno s Tiskem šanonu a Obsahem)">Listů: <input type="number" min="1" step="1" data-path="${dc}.listu" data-rr value="${esc(d.listu || '')}" placeholder="${+d.vytistenoStran || 1}" ></label>
        <button class="link" data-act="dok-upravit" data-d="${d.id}">${otevreny ? 'zavřít' : 'upravit'}</button></span></div>
      ${d.cekaZfo ? `<p class="hlaska" style="margin:8px 0">Podepsaná datová zpráva (.zfo) nebyla při zaevidování stažena kvůli dočasné chybě ISDS. Aplikace to zkusí znovu při příštím načtení datových zpráv, nebo hned tlačítkem (pokusů: ${d.cekaZfo.pokusy || 1}). <button class="btn" data-act="ds-zfo-zkusit" data-z="${z.id}" data-d="${d.id}" style="margin-left:8px">Zkusit stáhnout .zfo teď</button></p>` : ''}
      ${otevreny ? `
        <div class="row"><label>Druh<select data-path="${dc}.smer" data-rr>${Object.entries(SMERY).map(([k, n]) => `<option value="${k}" ${k === d.smer ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
          <label>Datum<input type="date" data-path="${dc}.datum" data-rr value="${esc(d.datum)}"></label>
          <label>Způsob${vyber(`${dc}.zpusob`, d.zpusob, ZPUSOBY_DORUCENI, true)}</label>
          <label style="max-width:110px">Počet listů<input type="number" min="1" step="1" data-path="${dc}.listu" data-rr value="${esc(d.listu || '')}" placeholder="${+d.vytistenoStran || 1}"></label></div>
        <div class="row"><label style="flex:2">${d.smer === 'odeslany' ? 'Adresát' : 'Odesílatel'}<input type="text" data-path="${dc}.kdo" data-rr value="${esc(d.kdo)}" list="dl-odesilatele"></label>
          <label>Jejich číslo jednací<input type="text" data-path="${dc}.cj" data-rr value="${esc(d.cj)}"></label></div>
        <label>Popis dokumentu<input type="text" data-path="${dc}.popis" data-rr value="${esc(d.popis)}"></label>
        ${d.text !== undefined ? `<div class="row"><label>Druh písemnosti${volbaDruhu(`data-path="${dc}.druhDok" data-rr`, druhPisemnosti(d))}</label>
          <label style="flex:2">${druhPisemnosti(d) === 'zaznam' ? 'Záznam pořídil' : 'Podepisuje'}${volbaPodepisujiciho(`data-path="${dc}.podepisuje" data-rr`, podepisujeDopis(d).id)}</label></div>
        <label>Text${druhPisemnosti(d) === 'dopis' ? ' dopisu' : ''}<textarea data-path="${dc}.text" style="min-height:140px">${esc(d.text)}</textarea></label>
        <label>Přílohy (každá na samostatný řádek; bez vyplnění se počítají přiložené soubory)<textarea data-path="${dc}.prilohy" data-rr style="min-height:44px">${esc(d.prilohy || '')}</textarea></label>` : ''}
        <label>Přidat soubory<input type="file" class="dok-soubory" data-d="${d.id}" multiple style="margin-top:4px"></label>`
      : `${d.popis ? `<p class="dok-popis">${esc(d.popis)}</p>` : ''}`}
      ${d.soubory?.length ? `<div class="dok-soubory-seznam">${d.soubory.map((n, i) => `<span><a href="#" data-act="dok-soubor" data-d="${d.id}" data-i="${i}">${esc(n)}</a>${otevreny ? ` <button class="link" data-act="dok-soubor-smazat" data-d="${d.id}" data-i="${i}">smazat</button>` : ''}</span>`).join('')}</div>` : ''}
      <p class="dok-akce">${d.smer === 'odeslany' ? vypravaTlacitko(d) : ''}
        ${sanon === 'original' ? `<button class="btn" data-act="sanon-stav" data-z="${z.id}" data-d="${d.id}" data-v="1">Originál je založený</button>`
    : sanon !== 'ok' ? `<button class="btn" data-act="sanon-tisk-spis" data-z="${z.id}" data-d="${d.id}">Vytisknout do šanonu</button>` : ''}
        ${d.text !== undefined ? `<button class="btn" data-act="dok-dopis" data-d="${d.id}">${druhPisemnosti(d) === 'dopis' ? 'Zobrazit dopis' : 'Zobrazit dokument'}</button>` : ''}
        ${d.soubory?.length ? `<button class="btn" data-act="dok-obsah" data-d="${d.id}">${view.cte === d.id ? 'Skrýt obsah' : 'Zobrazit obsah'}</button>` : ''}
        <span class="dok-vedlejsi">
          <label class="link" title="Přidat soubory k dokumentu (u obrázků nabídne převod do jednoho PDF)">Přidat soubory<input type="file" class="dok-soubory" data-d="${d.id}" multiple></label>
          <label class="link" title="Vybrat fotky nebo skeny a sloučit je do jednoho PDF">Skeny do PDF<input type="file" class="dok-sken-input" data-d="${d.id}" multiple accept=".jpg,.jpeg,.png,.webp,.bmp,image/*"></label>
          ${odkazNaSkeny(d)}
          ${d.smer !== 'odeslany' && d.soubory?.length ? `<button class="link" data-act="vyp-otevrit" data-d="${d.id}" title="Odeslat tento dokument (např. podepsanou smlouvu) e-mailem nebo datovkou s průvodním textem">Odeslat</button>` : ''}
          ${d.text !== undefined && d.smer !== 'odeslany' ? `<button class="link" data-act="vyp-pdf" data-d="${d.id}">${d.dopisPdf ? 'Vytvořit PDF ve spisu znovu' : 'Uložit PDF do spisu'}</button>` : ''}
          ${sanon === 'ok' ? `<button class="link" data-act="sanon-tisk-spis" data-z="${z.id}" data-d="${d.id}">Vytisknout znovu</button>` : ''}
          ${otevreny ? `<button class="link" data-act="dok-smazat" data-d="${d.id}">Smazat dokument</button>` : ''}</span></p>
      ${typeof vSkenPruvodce === 'function' ? vSkenPruvodce(d.id) : ''}
      ${vSkenyKDokumentu(z, d)}
      ${d.smer !== 'odeslany' && view.pdfDok === d.id && vypHlaska ? `<p class="hlaska" id="pdf-hlaska">${esc(vypHlaska)}</p>` : ''}
      ${view.cte === d.id ? vCtecka({ klic: `dok:${d.id}:${(d.soubory || []).join('|')}`, loader: () => api('/api/nahled-dok', { dok: d.id }),
        radkyZDat: (x) => [['Od', x.od], ['Komu', x.komu], ['Předmět', x.predmet]] }) : ''}
      ${view.vyp === d.id ? vVyprava(z, d, dc) : ''}
    </div>`;
  }).join('');

  // rozepsana pisemnost (odpKoncept) prezije prekresleni stranky, treba kdyz si uzivatel pri psani otevre obsah puvodniho podani
  const ok = odpKoncept && odpKoncept.z === z.id ? odpKoncept : null;
  const kv = (k, vychozi) => (ok && ok[k] !== undefined ? ok[k] : vychozi);
  const druh = DRUHY_PISEMNOSTI[kv('druh', 'dopis')] ? kv('druh', 'dopis') : 'dopis';
  const odpoved = view.odp ? `
    <div class="dok otevreny odpoved ${objeveni('odpoved')}">
      <div class="dok-hd"><span class="chip ${druh === 'zaznam' ? 'udalost' : 'urad'}">${druh === 'dopis' ? 'Odpověď' : DRUHY_PISEMNOSTI[druh]}</span><b>nový dokument spisu</b>
        <label style="margin:0 0 0 auto;flex:none">Druh${volbaDruhu('id="op-druh"', druh)}</label></div>
      ${druh === 'zaznam' ? '' : `<div class="row"><label style="flex:2">Adresát${adresovana(druh) ? '' : ' (nepovinné)'}<input type="text" id="op-komu" value="${esc(kv('komu', prvni && prvni.smer === 'prijaty' ? prvni.kdo : z.adresat))}" list="dl-odesilatele"></label>
        <label>Způsob odeslání<select id="op-zpusob">${ZPUSOBY_DORUCENI.filter((x) => x !== 'e-podatelna').map((m) => `<option ${m === kv('zpusob', prvni?.zpusob || 'pošta') ? 'selected' : ''}>${m}</option>`).join('')}</select></label></div>`}
      <div class="row"><label style="flex:2">${druh === 'jiny' ? 'Nadpis' : 'Věc'}<input type="text" id="op-vec" value="${esc(kv('vec', z.vec))}"></label>
        <label>${druh === 'zaznam' ? 'Záznam pořídil' : 'Podepisuje'}${volbaPodepisujiciho('id="op-podepisuje"', kv('podepisuje', '') || db.posta.podepisuje || podepisujeDopis({}).id)}</label></div>
      <label>${druh === 'dopis' ? 'Text odpovědi' : 'Text'}<textarea id="op-text" style="min-height:180px" placeholder="${druh === 'zaznam' ? 'Dne … v … hod. se na obecní úřad dostavil(a) … a sdělil(a), že …' : 'Vážená paní, vážený pane,&#10;&#10;k Vašemu podání ze dne … sdělujeme, že …&#10;&#10;S pozdravem'}">${esc(kv('text', ''))}</textarea></label>
      <label>Přílohy (nepovinné, každá na samostatný řádek)<textarea id="op-prilohy" style="min-height:44px" placeholder="Bez vyplnění se počítají soubory přiložené k dokumentu.">${esc(kv('prilohy', ''))}</textarea></label>
      <label class="inline"><input type="checkbox" id="op-vyrizeno" ${kv('vyrizeno', !z.vyrizeno && druh !== 'zaznam') ? 'checked' : ''}> ${druh === 'dopis' ? 'Odpovědí' : 'Tímto dokumentem'} je věc vyřízena</label>
      ${!z.spisZnak ? `<label style="max-width:440px">Spisový znak pro vyřízení (navržený)<select id="op-znak"><option value="">— vyberte spisový znak —</option>${moznostiPlanuOptions(navrhSpisovehoZnaku(z)?.znak || '')}</select></label>` : ''}
      <p><button class="btn primary" data-act="spis-odpoved-ulozit">Uložit do spisu</button> <button class="btn" data-act="spis-odpovedet">Zrušit</button></p>
      <p class="muted">${smerPisemnosti(druh, kv('komu', 'x')) === 'odeslany' ? 'Dokument se uloží jako odeslaný, připraví se PDF s hlavičkou obce a otevře se průvodce vypravením podle zvoleného způsobu.' : 'Dokument se uloží do spisu jako interní záznam s číslem jednacím. PDF s hlavičkou obce uložíte do spisu tlačítkem u dokumentu.'}</p>
    </div>` : '';

  const protokol = [...(z.protokol || [])].reverse().map((p) => `<li><span class="muted">${new Date(p.cas).toLocaleString('cs-CZ', { day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>${esc(p.text)}</li>`).join('');

  return `
    <div class="between noprint"><button class="btn" data-act="posta-zpet">← Zpět</button>
      <span>${z.zruseno ? '' : '<button class="btn primary" data-act="spis-odpovedet">Odpovědět</button>'}
        <button class="btn" data-act="spis-obal">Obal spisu (tisk)</button>
        <button class="btn" data-act="spis-prehled">Spisový přehled (tisk)</button></span></div>
    <p class="eyebrow" style="margin-top:18px">Spis${z.demo ? ' · ukázka' : ''}${projektSpisu(z.id) ? ` · <a href="#" data-act="prj-otevrit" data-id="${projektSpisu(z.id).id}" data-pt="spisy">projekt ${esc(projektSpisu(z.id).nazev)}</a>` : ''}</p>
    <h1 style="margin-bottom:6px">Č. j. ${esc(cisloJednaci(z))} <span style="font-size:15px;letter-spacing:0;vertical-align:middle;margin-left:8px">${stavZaznamu(z)}</span></h1>
    <label style="margin:0 0 22px;max-width:900px">Věc<input type="text" data-path="${c}.vec" data-rr value="${esc(z.vec)}" style="font-size:16px;font-weight:600"></label>
    ${vCestaSpisu(z)}
    <div class="kal-wrap" style="grid-template-columns:minmax(0,1fr) 340px;margin-top:0">
      <div>
        <div class="card"><h2>Dokumenty ve spisu (${z.dokumenty.length})</h2>
          ${z.zruseno ? '' : `<div class="spis-pridat"><span>Napsat</span><button class="btn male" data-act="spis-novy-dok" data-druh="dopis">Dopis</button><button class="btn male" data-act="spis-novy-dok" data-druh="zaznam">Úřední záznam</button>
            <span>Zaevidovat</span><button class="btn male" data-act="dok-novy" data-smer="prijaty">Přijatý</button><button class="btn male" data-act="dok-novy" data-smer="odeslany">Odeslaný</button><button class="btn male" data-act="dok-novy" data-smer="vlastni">Interní</button></div>`}${odpoved}${dokumenty || '<p class="muted">Spis zatím neobsahuje žádný dokument.</p>'}</div>
      </div>
      <aside class="panel" style="position:static">
        <h2>Údaje spisu</h2>
        <div class="row" style="align-items:flex-end"><label>Číslo jednací: pořadí<input type="number" id="spis-poradi" min="1" step="1" value="${z.poradi}"></label>
          <label>rok<input type="number" id="spis-rok" min="1990" max="2100" step="1" value="${z.rok}"></label></div>
        <div class="row"><label>Založeno<input type="date" data-path="${c}.datum" data-rr value="${esc(z.datum)}"></label>
          <label>Lhůta k vyřízení<input type="date" data-path="${c}.lhuta" data-rr value="${esc(z.lhuta)}"></label></div>
        ${vPodaniSpisu(z, c)}
        ${z.smer === 'vlastni' ? '' : pole('odesilatel', 'Odesílatel (účastník)', 'list="dl-odesilatele"')}
        ${pole('vyrizuje', 'Vyřizuje', 'list="dl-osoby"')}
        <h2 style="margin-top:22px">Vyřízení</h2>
        <div class="row"><label>Způsob${vyber(`${c}.zpusobVyrizeni`, z.zpusobVyrizeni, ZPUSOBY_VYRIZENI, true)}</label>
          <label>Vyřízeno dne<input type="date" id="spis-vyrizeno" value="${esc(z.vyrizeno)}"></label></div>
        <h2 style="margin-top:22px">Uložení</h2>
        ${vyberZPlanu(z)}
        <div class="row">${pole('spisZnak', 'Spisový znak', 'list="dl-znaky"')}${pole('skart', 'Skart. znak a lhůta', 'placeholder="S/5"')}</div>
        ${vUlozeniSpisu(z, c)}
        <label>Poznámka<textarea data-path="${c}.poznamka" style="min-height:44px">${esc(z.poznamka)}</textarea></label>
        ${(() => {
          const casti = [];
          const vazbyZas = (db.zasedani || []).flatMap((zs) => (zs.body || []).map((b, bi) => ((b.spisy || []).includes(z.id) ? { zs, b, bi } : null)).filter(Boolean));
          if (vazbyZas.length) casti.push(`<h2 style="margin-top:22px">Zasedání zastupitelstva</h2><ul class="list">${vazbyZas.map((x) => `<li style="display:block"><a href="#" data-act="otevrit" data-id="${esc(x.zs.id)}" data-bod="${esc(x.b.id)}">Zasedání č. ${esc(x.zs.cislo)}/${rok(x.zs.datum)}</a> – bod ${x.bi + 1}${x.b.nazev ? `: ${esc(x.b.nazev)}` : ''}</li>`).join('')}</ul>`);
          const vazbyDeska = (db.deska?.zaznamy || []).filter((x) => x.spis === z.id);
          if (vazbyDeska.length) casti.push(`<h2 style="margin-top:22px">Úřední deska</h2><ul class="list">${vazbyDeska.map((x) => `<li style="display:block"><a href="#" data-act="deska-otevrit" data-id="${esc(x.id)}">${esc(deskaNazev(x))}</a>${x.sejmuto ? ` <span class="muted">(sejmuto ${fmt(x.sejmuto)})</span>` : ` <span class="muted">(vyvěšeno ${fmt(x.vyveseno)})</span>`}</li>`).join('')}</ul>`);
          const vazbySml = (db.smlouvy?.zaznamy || []).filter((x) => x.spis === z.id);
          if (vazbySml.length) casti.push(`<h2 style="margin-top:22px">Smlouvy a majetek</h2><ul class="list">${vazbySml.map((x) => `<li style="display:block"><a href="#" data-act="sml-otevrit" data-id="${esc(x.id)}">${esc(smlNazev(x))}</a></li>`).join('')}</ul>`);
          return casti.join('');
        })()}
        <h2 style="margin-top:22px">Jednací protokol</h2>
        <ul class="protokol">${protokol || '<li class="muted">Zatím bez záznamu.</li>'}</ul>
        ${vZruseniSpisu(z)}
      </aside>
    </div>
    <datalist id="dl-osoby">${db.zastupitele.map((x) => `<option value="${esc(x.jmeno)}">`).join('')}</datalist>
    <datalist id="dl-znaky">${[...new Set(db.posta.zaznamy.map((x) => x.spisZnak).filter(Boolean))].map((x) => `<option value="${esc(x)}">`).join('')}</datalist>
    <datalist id="dl-odesilatele">${[...new Set(db.posta.zaznamy.flatMap((x) => [x.odesilatel, ...x.dokumenty.map((d) => d.kdo)]).filter(Boolean))].map((x) => `<option value="${esc(x)}">`).join('')}</datalist>`;
}

// ---------- dokumenty k tisku ----------
// stejny podaci denik jako v tisku sanonu, aby v nem nebyly dve ruzne podoby
const dokumentDenik = (r) => htmlPodaciDenikSanonu(r);

function dokumentSpisPrehled(z) {
  return `<h1>Spis č. j. ${esc(cisloJednaci(z))}</h1>
    <p class="center">spisový přehled ke dni ${fmt(dnes())}</p>
    <p><b>Věc:</b> ${esc(z.vec)}<br><b>Založeno:</b> ${fmt(z.datum)}${z.smer === 'vlastni' ? '' : `<br><b>Odesílatel:</b> ${esc(z.odesilatel)}`}<br>
      <b>Vyřizuje:</b> ${esc(z.vyrizuje) || '—'}<br><b>Lhůta:</b> ${z.lhuta ? fmt(z.lhuta) : '—'}<br>
      <b>Vyřízeno:</b> ${z.vyrizeno ? fmt(z.vyrizeno) + (z.zpusobVyrizeni ? ', ' + esc(z.zpusobVyrizeni) : '') : 'dosud nevyřízeno'}<br>
      <b>Spisový znak:</b> ${esc(z.spisZnak) || '—'} &nbsp; <b>Skartační znak a lhůta:</b> ${esc(z.skart) || '—'}</p>
    <h2>Soupis dokumentů</h2>
    <table class="doc-table" border="1" cellspacing="0" cellpadding="4" width="100%"><tr><th>Číslo</th><th>Datum</th><th>Druh</th><th>Odesílatel / adresát</th><th>Popis</th><th>Soubory</th></tr>
      ${z.dokumenty.map((d) => `<tr><td>${esc(cisloDokumentu(z, d))}</td><td>${fmt(d.datum)}</td><td>${SMERY[d.smer]}${d.zpusob ? '<br>' + esc(d.zpusob) : ''}</td><td>${esc(d.kdo)}${d.cj ? '<br>č. j. ' + esc(d.cj) : ''}</td><td>${esc(d.popis)}</td><td>${(d.soubory || []).map(esc).join('<br>')}</td></tr>`).join('')}</table>
    <h2 class="kapitola" style="page-break-before:always">Jednací protokol</h2>
    <table class="doc-table" border="1" cellspacing="0" cellpadding="4" width="100%"><tr><th align="left">Kdy</th><th align="left">Úkon</th></tr>
      ${(z.protokol || []).map((p) => `<tr><td style="white-space:nowrap">${new Date(p.cas).toLocaleString('cs-CZ')}</td><td>${esc(p.text)}</td></tr>`).join('')}</table>`;
}

// dopis a ostatni pisemnosti spisu sestavuje posta-pisemnosti.js (spolecne s pisemnostmi bez c. j.)
const dokumentDopis = (z, d) => dokumentPisemnost(z, d);

// ---------- akce ----------
const otevrenySpis = () => spisPodleId(view.zid);
// rozepsana odpoved ve spisu: { z: id spisu, komu, zpusob, vec, podepisuje, text, vyrizeno }
let odpKoncept = null;
function odpZapamatuj() {
  const z = otevrenySpis();
  if (!z || !$('#op-text')) return;
  const h = (id, vychozi) => ($(id) ? $(id).value : vychozi);
  const drive = odpKoncept && odpKoncept.z === z.id ? odpKoncept : {};
  odpKoncept = { ...drive, z: z.id, druh: h('#op-druh', 'dopis'), komu: h('#op-komu', drive.komu), zpusob: h('#op-zpusob', drive.zpusob), vec: $('#op-vec').value, podepisuje: $('#op-podepisuje').value,
    text: $('#op-text').value, prilohy: h('#op-prilohy', ''), vyrizeno: $('#op-vyrizeno').checked };
}
for (const udalost of ['input', 'change']) document.addEventListener(udalost, (e) => { if (e.target.closest && e.target.closest('.odpoved')) odpZapamatuj(); }, true);
// zmena druhu pisemnosti meni pole formulare (uredni zaznam nema adresata); text zustava
document.addEventListener('change', (e) => { if (e.target.id === 'op-druh') { if (odpKoncept) delete odpKoncept.vyrizeno; render(); } });
const dokumentSpisu = (id) => otevrenySpis().dokumenty.find((d) => d.id === id);
// Pomocne funkce pro vice vazeb jedne zpravy na vice cisel jednacich (spisu) a bezpecne cteni po smazani dokumentu.
function dokExistuje(dokId) {
  if (!dokId) return false;
  return (db?.posta?.zaznamy || []).some((z) => (z.dokumenty || []).some((d) => d.id === dokId));
}
function vazbyZpravy(m) {
  if (!m) return [];
  const raw = [];
  if (Array.isArray(m.vazby)) {
    for (const v of m.vazby) if (v && v.zaznam) raw.push({ zaznam: v.zaznam, dokument: v.dokument || '' });
  } else if (m.zaznam || m.dokument) {
    raw.push({ zaznam: m.zaznam || '', dokument: m.dokument || '' });
  }
  const seen = new Set();
  return raw.filter((v) => {
    const k = `${v.zaznam}:${v.dokument}`;
    if (seen.has(k)) return false;
    seen.add(k);
    const spis = spisPodleId(v.zaznam);
    return !!(spis && !spis.zruseno && (!v.dokument || dokExistuje(v.dokument)));
  });
}
function pridejVazbuZpravy(m, zaznamId, dokId) {
  const exist = Array.isArray(m.vazby) ? [...m.vazby] : (m.zaznam || m.dokument ? [{ zaznam: m.zaznam, dokument: m.dokument }] : []);
  if (!exist.some((v) => v.zaznam === zaznamId && v.dokument === dokId)) exist.push({ zaznam: zaznamId, dokument: dokId });
  m.vazby = exist;
  m.stav = 'evidovano';
  m.zaznam = zaznamId;
  m.dokument = dokId;
}
function smazCteckaCacheProDok(dokId) {
  if (typeof cteckaCache === 'undefined') return;
  for (const k of [...cteckaCache.keys()]) {
    if (k.includes(`:${dokId}`) || k === `dok:${dokId}`) cteckaCache.delete(k);
  }
}
const pocetListuDok = (d, strankyMap) => {
  const rucne = Math.floor(+(d?.listu || 0));
  if (rucne > 0) return rucne;
  const mapa = strankyMap && +strankyMap[d?.id];
  if (mapa > 0) return Math.floor(mapa);
  return Math.max(1, Math.floor(+(d?.vytistenoStran || 0)) || 1);
};
// zpravy z e-mailu a datovky, ktere ukazovaly na smazany dokument (nebo cely spis), se bezpecne uvolni
function uvolniZpravy(idDokumentu, idSpisu = null) {
  if (idDokumentu) smazCteckaCacheProDok(idDokumentu);
  for (const k of KANALY_ZPRAV) {
    for (const m of db[k].zpravy) {
      const zmeneno = m.dokument === idDokumentu
        || (idSpisu && m.zaznam === idSpisu)
        || (Array.isArray(m.vazby) && m.vazby.some((v) => v.dokument === idDokumentu || (idSpisu && v.zaznam === idSpisu)));
      if (!zmeneno) continue;
      if (Array.isArray(m.vazby)) {
        m.vazby = m.vazby.filter((v) => v.dokument !== idDokumentu && (!idSpisu || v.zaznam !== idSpisu));
      } else {
        m.zaznam = null;
        m.dokument = null;
      }
      const zbylo = vazbyZpravy(m);
      if (zbylo.length) {
        m.zaznam = zbylo[0].zaznam;
        m.dokument = zbylo[0].dokument;
        m.stav = 'evidovano';
      } else {
        m.stav = 'nova';
        m.zaznam = null;
        m.dokument = null;
        delete m.vazby;
      }
      if (typeof cteckaCache !== 'undefined') {
        const idZpr = k === 'datovka' ? m.id : m.mid;
        for (const ck of [...cteckaCache.keys()]) if (ck.includes(`:${idZpr}:`)) cteckaCache.delete(ck);
      }
    }
  }
}

Object.assign(akce, {
  'posta-rok': (d) => { view.prok += +d.o; view.pLimit = 0; view.sLimit = 0; },
  'posta-filtr': (d) => { view.pf = d.f; view.pLimit = 0; },
  'posta-dalsi': () => { view.pLimit = (view.pLimit || SPISU_NAJEDNOU) + SPISU_NAJEDNOU; },
  'posta-106': () => { view.karta106 = !view.karta106; },
  'posta-otevrit': (d) => {
    const z = spisPodleId(d.id);
    // zpet se vraci presne tam, odkud se spis otevrel: vcetne filtru, hledani a mista v seznamu
    view = { tab: 'spisy', prok: z.rok, zid: z.id, zpetView: view.tab === 'spisy' && view.zid ? view.zpetView : view };
    return 'nahoru';
  },
  'posta-zpet': () => { const z = view.zpetView; view = z || { tab: 'spisy', prok: view.prok }; if (z) return 'zpet'; },
  // otevre formular; rozepsany zustava, dokud ho uzivatel nezrusi
  'posta-novy': (d) => {
    if (view.tab !== 'spisy' || view.pv && view.pv !== 'evidence' || view.zid) view = { tab: 'spisy', prok: view.tab === 'spisy' ? view.prok : undefined };
    novySpisKoncept ??= novySpisZaklad(d.smer === 'vlastni' ? 'vlastni' : 'doruceny');
    novySpisHlaska = '';
    setTimeout(() => $('#ns-vec')?.focus(), 0);
    return 'nahoru';
  },
  'spis-novy-smer': (d) => { novySpisKoncept.smer = d.s; novySpisKoncept.zpusob ||= 'pošta'; },
  'spis-novy-zrusit': () => { novySpisKoncept = null; novySpisHlaska = ''; },
  'spis-zalozit': (d) => {
    const n = novySpisKoncept, vlastni = n.smer === 'vlastni';
    if (!n.vec.trim()) { alert('Vyplňte, čeho se spis týká.'); $('#ns-vec').focus(); return false; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(n.datum)) { alert('Vyplňte datum.'); return false; }
    const vec = n.vec.trim(), kdo = n.kdo.trim(), cj = vlastni ? '' : n.cj.trim(), zpusob = vlastni ? '' : n.zpusob;
    const z = novySpis({ rok: +n.datum.slice(0, 4), datum: n.datum, smer: n.smer, zpusob, vec, vyrizuje: n.vyrizuje.trim(), cjOdesilatele: cj, ...(vlastni ? { adresat: kdo } : { odesilatel: kdo }) });
    // vlastni podnet zacina prazdny: prvnim dokumentem bude az to, co se v nem napise
    const dok = vlastni ? null : pridejDokument(z, { smer: 'prijaty', datum: n.datum, zpusob, kdo, cj, popis: vec });
    ulozit();
    if (n.sken) prilozSkenPoZalozeni(n.sken, z, dok);
    if (d.dalsi) {
      novySpisKoncept = { ...novySpisZaklad(n.smer), datum: n.datum, zpusob: n.zpusob, vyrizuje: n.vyrizuje };
      novySpisHlaska = `č. j. ${cisloJednaci(z)}: ${vec}`;
      view.prok = z.rok;
      setTimeout(() => $('#ns-vec')?.focus(), 0);
      return;
    }
    novySpisKoncept = null; novySpisHlaska = '';
    view = { tab: 'spisy', prok: z.rok, zid: z.id, ...(dok ? {} : { odp: true }) };
    return 'nahoru';
  },
  'posta-vyridit': () => {
    const z = otevrenySpis();
    if (!(z.spisZnak || '').trim()) { view.vyrizZnak = true; view.vyrizDatum = dnes(); return; }
    view.vyrizZnak = false;
    z.vyrizeno = dnes(); zapisProtokol(z, `Spis vyřízen${z.zpusobVyrizeni ? ' ' + z.zpusobVyrizeni : ''}`); ulozit();
  },
  'plan-pouzit-navrh': (d) => {
    const z = otevrenySpis();
    if (z && priradSpisovyZnak(z, d.znak)) { view.vyrizZnak = false; ulozit(); }
  },
  'plan-vyber-vyridit': () => {
    const z = otevrenySpis();
    const znak = ($('#vyr-znak')?.value || '').trim();
    if (!znak) { alert('Vyberte spisový znak ze spisového plánu.'); return false; }
    priradSpisovyZnak(z, znak);
    z.vyrizeno = view.vyrizDatum || dnes();
    view.vyrizZnak = false; view.vyrizDatum = '';
    zapisProtokol(z, `Spis vyřízen${z.zpusobVyrizeni ? ' ' + z.zpusobVyrizeni : ''}`);
    ulozit();
  },
  'vyr-znak-zrusit': () => { view.vyrizZnak = false; view.vyrizDatum = ''; },
  'posta-znovu': () => { const z = otevrenySpis(); z.vyrizeno = ''; zapisProtokol(z, 'Spis znovu otevřen'); ulozit(); },
  'posta-smazat': () => {
    const z = otevrenySpis();
    if (!spisJdeSmazat(z)) return false;
    if (!confirm(`Smazat celý spis č. j. ${cisloJednaci(z)}${z.dokumenty.length ? ` včetně ${kolik(z.dokumenty.length, 'dokumentu a jeho', 'dokumentů a jejich', 'dokumentů a jejich')} příloh` : ''}?${z.demo ? '' : ' Jeho číslo jednací dostane příští nový spis.'}`)) return false;
    for (const d of z.dokumenty) { fetch(prilohaUrl(d), { method: 'DELETE' }); uvolniZpravy(d.id, z.id); }
    uvolniZpravy(null, z.id);
    // vycisteni zpetnych odkazu v jinych modulech
    for (const s of (db.smlouvy?.zaznamy || [])) if (s.spis === z.id) s.spis = '';
    for (const dz of (db.deska?.zaznamy || [])) if (dz.spis === z.id) dz.spis = '';
    for (const pr of (db.projekty || [])) if (Array.isArray(pr.spisy)) pr.spisy = pr.spisy.filter((id) => id !== z.id);
    for (const zs of (db.zasedani || [])) for (const b of (zs.body || [])) if (Array.isArray(b.spisy)) b.spisy = b.spisy.filter((id) => id !== z.id);
    db.posta.zaznamy.splice(db.posta.zaznamy.indexOf(z), 1);
    view = { tab: 'spisy', prok: z.rok }; ulozit();
  },
  'dok-novy': (d) => { const z = otevrenySpis(); const dok = pridejDokument(z, { smer: d.smer, zpusob: d.smer === 'prijaty' ? 'pošta' : '' }); view.did = dok.id; view.odp = false; ulozit(); setTimeout(() => $('.dok.otevreny')?.scrollIntoView({ block: 'nearest' }), 0); },
  'dok-upravit': (d) => { view.did = view.did === d.d ? null : d.d; },
  'dok-smazat': (d) => {
    const z = otevrenySpis(), dok = dokumentSpisu(d.d);
    if (!confirm(`Smazat dokument ${cisloDokumentu(z, dok)}${dok.soubory?.length ? ` včetně ${kolik(dok.soubory.length, 'souboru', 'souborů', 'souborů')}` : ''}?`)) return false;
    fetch(prilohaUrl(dok), { method: 'DELETE' }); uvolniZpravy(dok.id);
    if (dok.vypraveno || dok.dopisPdf) z.posledniC = Math.max(+z.posledniC || 0, dok.c);
    if (view.vyp === dok.id) view.vyp = null;
    z.dokumenty.splice(z.dokumenty.indexOf(dok), 1);
    zapisProtokol(z, `Smazán dokument ${cisloDokumentu(z, dok)}`); ulozit();
  },
  'dok-soubor': (d) => {
    const dok = dokumentSpisu(d.d);
    fetch(`/api/priloha-otevrit?z=${encodeURIComponent(dok.id)}&n=${encodeURIComponent(dok.soubory[+d.i])}`, { method: 'POST' })
      .then((r) => { if (!r.ok) alert('Soubor se nepodařilo otevřít.'); });
    return false;
  },
  'dok-soubor-smazat': (d) => {
    const dok = dokumentSpisu(d.d), nazev = dok.soubory[+d.i];
    if (!confirm(`Smazat soubor „${nazev}“?`)) return false;
    fetch(prilohaUrl(dok, nazev), { method: 'DELETE' });
    dok.soubory.splice(+d.i, 1); ulozit();
  },
  // otevreni formulare: rozepsany text ve spisu zustava, jinak zacina cisty (odpoved = dopis)
  'spis-odpovedet': () => { view.odp = !view.odp; view.did = null; if (view.odp && odpKoncept && odpKoncept.z === view.zid && !odpKoncept.text) odpKoncept = null; },
  'spis-novy-dok': (d) => {
    const z = otevrenySpis();
    const drive = odpKoncept && odpKoncept.z === z.id && odpKoncept.text ? odpKoncept : { z: z.id };
    odpKoncept = { ...drive, druh: d.druh };
    delete odpKoncept.vyrizeno;
    view.odp = true; view.did = null;
  },
  'spis-odpoved-ulozit': () => {
    const z = otevrenySpis();
    const text = $('#op-text').value.trim();
    const druh = DRUHY_PISEMNOSTI[$('#op-druh') && $('#op-druh').value] ? $('#op-druh').value : 'dopis';
    if (!text) { alert(druh === 'dopis' ? 'Napište text odpovědi.' : 'Napište text dokumentu.'); return false; }
    // ID datove schranky a „K c. j.“ se berou z posledniho dokumentu od tehoz adresata, ne z prvniho dokumentu spisu:
    // ve spisu s vice ucastniky by odpoved jednomu jinak odesla do datove schranky jineho (odeslani nejde vzit zpet).
    const komu = $('#op-komu') ? $('#op-komu').value.trim() : '';
    if (adresovana(druh) && !komu) { alert('Vyplňte adresáta.'); return false; }
    const smer = smerPisemnosti(druh, komu);
    const vyrizeno = !!($('#op-vyrizeno') && $('#op-vyrizeno').checked);
    const novyZnak = vyrizeno && !(z.spisZnak || '').trim() ? ($('#op-znak')?.value || '').trim() : '';
    if (vyrizeno && !(z.spisZnak || '').trim() && !novyZnak) {
      alert('Před vyřízením spisu vyberte spisový znak.');
      return false;
    }
    const kdoTo = (s) => (adresaEmailu(s) || String(s || '')).trim().toLowerCase();
    const odNej = [...z.dokumenty].reverse().filter((x) => x.smer === 'prijaty' && kdoTo(x.kdo) && kdoTo(x.kdo) === kdoTo(komu));
    const odesilatelSpisu = !z.odesilatel || kdoTo(z.odesilatel) === kdoTo(komu);
    const dok = pridejDokument(z, { smer, zpusob: smer === 'odeslany' && $('#op-zpusob') ? $('#op-zpusob').value : '', kdo: komu, druhDok: druh, prilohy: $('#op-prilohy').value.trim(), cj: odNej.find((x) => x.cj)?.cj || (odesilatelSpisu ? z.cjOdesilatele || '' : ''), popis: $('#op-vec').value.trim() || z.vec, text, demo: z.demo,
      schranka: odNej.find((x) => x.schranka)?.schranka || '', podepisuje: $('#op-podepisuje').value, ...(odesilatelSpisu ? {} : { jinyAdresat: true }) });
    db.posta.podepisuje = dok.podepisuje; // priste nabidnout stejneho
    odpKoncept = null;
    if (vyrizeno) {
      if (novyZnak) priradSpisovyZnak(z, novyZnak);
      z.vyrizeno = dnes(); z.zpusobVyrizeni = 'dokumentem'; if (dok.kdo) z.adresat = dok.kdo;
      zapisProtokol(z, 'Spis vyřízen dokumentem');
    }
    view.odp = false; ulozit();
    // hned po ulozeni nabidnout vypraveni; interni zaznam se jen otevre
    if (smer === 'odeslany') setTimeout(() => { akce['vyp-otevrit']({ d: dok.id }); render(); }, 0);
    else view.did = dok.id;
  },
  'dok-dopis': (d) => {
    const z = otevrenySpis(), dok = dokumentSpisu(d.d);
    otevritDokument({ nazev: `${nazevSouboruPisemnosti(dok)}-${cisloDokumentu(z, dok).replace(/\//g, '-')}`, html: dokumentDopis(z, dok), deska: ['oznameni', 'vyzva'].includes(druhPisemnosti(dok)) });
    return 'nahoru';
  },
  'spis-prehled': () => {
    const z = otevrenySpis();
    otevritDokument({ nazev: `Spis-${cisloJednaci(z).replace(/\//g, '-')}`, html: dokumentSpisPrehled(z), pozn: 'Interní dokument s osobními údaji.' });
    return 'nahoru';
  },
  'posta-denik': () => {
    otevritDokument({ nazev: `Podaci-denik-${view.prok}`, html: dokumentDenik(view.prok), pozn: 'Interní dokument s osobními údaji.' });
    return 'nahoru';
  },
});

// Zaevidovani zpravy z e-mailu nebo datovky: do noveho spisu, nebo jako dalsi dokument existujiciho.
// uloz(idDokumentu) stahne zpravu a prilohy do slozky dokumentu a vrati { soubory }.
const evidujeSe = new Set();
async function zaevidovatZpravu({ kanal, ucet, m, spisId, zarazeni, uloz }) {
  // Stazeni zpravy chvili trva. Druhe kliknuti behem nej by stejnou zpravu zaevidovalo dvakrat.
  // Po dokonceni ale uzivatel muze ze stejne zpravy zalozit i dalsi cislo jednaci (napr. vice veci v jednom e-mailu).
  const seznam = () => db[kanal === 'datovka' ? 'datovka' : ucet || 'email'].zpravy;
  const stejna = (x) => (kanal === 'datovka' ? x.id === m.id : x.mid === m.mid);
  const klic = `${kanal}:${ucet || ''}:${kanal === 'datovka' ? m.id : m.mid}`;
  if (evidujeSe.has(klic)) return 'Tato zpráva se právě eviduje.';
  evidujeSe.add(klic);
  try { return await zaevidujZpravu({ kanal, ucet, m, spisId, zarazeni, uloz, najdi: () => seznam().find(stejna) || m }); } finally { evidujeSe.delete(klic); }
}
async function zaevidujZpravu({ kanal, ucet, m, spisId, zarazeni, uloz, najdi }) {
  const den = iso(new Date(m.datum));
  const zpusob = kanal === 'email' ? 'e-mail' : 'datová schránka';
  const pole = { id: uid(), smer: 'prijaty', datum: den, zpusob, kdo: m.od, cj: m.cj || '', popis: m.predmet, kanal, demo: !!m.demo, schranka: m.schranka || '' };
  if (ucet === 'email2') pole.ucet = ucet; // dokument z druhe schranky (odpoved presto odchazi z hlavni)
  const vysledek = await uloz(pole.id);
  pole.soubory = vysledek.soubory;
  if (vysledek.cekaZfo) pole.cekaZfo = { id: m.id, od: new Date().toISOString(), pokusy: 1, chyba: vysledek.upozorneni || '' };
  let z = spisId ? spisPodleId(spisId) : null;
  if (!z) {
    z = novySpis({ rok: +den.slice(0, 4), smer: 'doruceny', datum: den, zpusob, odesilatel: m.od, cjOdesilatele: m.cj || '', vec: zarazeni?.vec || m.predmet, demo: !!m.demo, poznamka: m.demo ? 'UKÁZKA – zkušební režim' : '' });
    // navrh zarazeni potvrzeny ve ctecce (posta-zarazeni.js)
    if (zarazeni?.druh) z.druh = zarazeni.druh;
    if (zarazeni?.lhuta) z.lhuta = zarazeni.lhuta;
    if (zarazeni?.znak) priradSpisovyZnak(z, zarazeni.znak);
  }
  const dok = pridejDokument(z, pole);
  if (vysledek.cekaZfo) zapisProtokol(z, `U dokumentu ${cisloDokumentu(z, dok)} chybí podepsaná zpráva (.zfo) kvůli chybě časového razítka ISDS (kód 0005); doplní se při dalším načtení datových zpráv.`);
  // zprava se hleda znovu: seznam zprav se behem stahovani mohl nacist znovu a puvodni objekt uz v datech neni
  const ted = najdi();
  pridejVazbuZpravy(ted, z.id, dok.id);
  if (ted !== m) pridejVazbuZpravy(m, z.id, dok.id);
  ulozit();
  return `Zaevidováno jako ${cisloDokumentu(z, dok)}. ${vysledek.upozorneni || ''}`;
}

// nabidka "Priradit k c. j." u zpravy: nejdriv spisy stejneho odesilatele
function volbaSpisu(akceZmeny, klic, od) {
  const adresa = adresaEmailu(od) || od;
  const spisy = db.posta.zaznamy.filter((z) => !z.zruseno).sort((a, b) => (b.rok - a.rok) || (b.poradi - a.poradi)).slice(0, 200);
  if (!spisy.length) return '';
  const stejny = (z) => adresa && z.dokumenty.some((d) => (d.kdo || '').includes(adresa));
  const moznost = (z) => `<option value="${z.id}">${esc(cisloJednaci(z))} · ${esc((z.vec || 'bez popisu').slice(0, 48))}</option>`;
  const blizke = spisy.filter(stejny), ostatni = spisy.filter((z) => !stejny(z));
  return `<select class="prirad" data-act-change="${akceZmeny}" data-klic="${esc(klic)}"><option value="">Přiřadit k č. j.…</option>
    ${blizke.length ? `<optgroup label="Stejný odesílatel">${blizke.map(moznost).join('')}</optgroup><optgroup label="Ostatní spisy">${ostatni.map(moznost).join('')}</optgroup>` : ostatni.map(moznost).join('')}</select>`;
}

// stav zpravy v zalozkach E-mail a Datovka (k = 'em' nebo 'ds')
function stavZpravy(m, k, klic, pracuje) {
  if (m.stav === 'evidovano') {
    const vazby = vazbyZpravy(m);
    const odkazy = vazby.map((v) => {
      const z = spisPodleId(v.zaznam);
      if (!z) return '';
      const d = z.dokumenty.find((x) => x.id === v.dokument);
      return `<a href="#" data-act="posta-otevrit" data-id="${z.id}">č. j. ${esc(d ? cisloDokumentu(z, d) : cisloJednaci(z))}</a>`;
    }).filter(Boolean);
    return `${odkazy.length ? `<span class="tag ok">v evidenci</span> ${odkazy.join(', ')}` : '<span class="muted">záznam zrušen nebo smazán</span>'}
      <button class="btn" data-act="${k}-evidovat" data-klic="${esc(klic)}" ${pracuje ? 'disabled' : ''} title="Založit z téže zprávy další nové číslo jednací">+ Další spis</button>
      ${volbaSpisu(`${k}-prirad`, klic, m.od)}`;
  }
  if (m.stav === 'preskoceno') return `<span class="muted">přeskočeno</span> <button class="link" data-act="${k}-vratit" data-klic="${esc(klic)}">vrátit</button>`;
  return `<button class="btn primary" data-act="${k}-evidovat" data-klic="${esc(klic)}" ${pracuje ? 'disabled' : ''}>Nový spis</button>
    ${volbaSpisu(`${k}-prirad`, klic, m.od)}`;
}

// nahrani souboru k dokumentu (pokud uzivatel vybere obrazky, otevre mini-pruvodce pro slouceni do PDF)
document.addEventListener('change', async (e) => {
  if (!e.target.classList || !e.target.classList.contains('dok-soubory')) return;
  const z = otevrenySpis(), dok = dokumentSpisu(e.target.dataset.d);
  if (!z || !dok) return;
  dok.soubory ??= [];
  const soubory = [...e.target.files];
  const obrazky = typeof SKEN_OBRAZEK_RE !== 'undefined' ? soubory.filter((f) => SKEN_OBRAZEK_RE.test(f.name) || /^image\/(jpeg|png|webp|bmp)/i.test(f.type)) : [];
  const ostatni = soubory.filter((f) => !obrazky.includes(f));
  for (const f of ostatni) {
    try {
      const r = await fetch(prilohaUrl(dok, f.name), { method: 'POST', body: f });
      if (!r.ok) throw new Error(await r.text());
      const nazev = (await r.json()).nazev;
      dok.soubory.push(nazev);
      zapisProtokol(z, `K dokumentu ${cisloDokumentu(z, dok)} přiložen soubor ${nazev}`);
    } catch (err) { alert(`Soubor ${f.name} se nepodařilo uložit: ${err.message}`); }
  }
  e.target.value = '';
  if (ostatni.length) ulozit();
  if (obrazky.length && typeof skenOtevriProSoubory === 'function') {
    skenOtevriProSoubory(dok.id, obrazky);
    return;
  }
  render();
});

// zmena cisla jednaciho a zacatku ciselne rady
document.addEventListener('change', (e) => {
  if (e.target.id === 'spis-poradi' || e.target.id === 'spis-rok') {
    const z = otevrenySpis();
    if (!z) return;
    const poradi = +$('#spis-poradi').value, rokSpisu = +$('#spis-rok').value;
    const vypravene = z.dokumenty.filter((d) => d.vypraveno || d.dopisPdf).length;
    const nove = cisloJednaci({ poradi, rok: rokSpisu });
    if ((poradi !== z.poradi || rokSpisu !== z.rok) && vypravene
      && !confirm(`Změnit číslo jednací z ${cisloJednaci(z)} na ${nove}?\n\nVe spisu ${vypravene === 1 ? 'je dokument, který už má' : 'jsou dokumenty, které už mají'} dopis v PDF nebo byl vypraven pod původním číslem. Už odeslané písemnosti se tím nezmění; PDF dopisu vytvořte znovu.`)) { render(); return; }
    const chyba = zmenCisloSpisu(z, poradi, rokSpisu);
    if (chyba) alert(chyba); else { view.prok = z.rok; ulozit(); }
    render();
  }
  if (e.target.id === 'spis-vyrizeno') {
    const z = otevrenySpis();
    if (!z) return;
    const val = e.target.value;
    if (val && !(z.spisZnak || '').trim()) {
      view.vyrizZnak = true; view.vyrizDatum = val; render(); return;
    }
    z.vyrizeno = val;
    if (val) zapisProtokol(z, `Spis vyřízen${z.zpusobVyrizeni ? ' ' + z.zpusobVyrizeni : ''}`);
    else zapisProtokol(z, 'Spis znovu otevřen');
    ulozit(); render();
  }
  if (e.target.id === 'posta-prvni') {
    const n = Math.floor(+e.target.value);
    (db.posta.prvniCislo ??= {})[view.prok] = n >= 1 ? n : 1;
    ulozit(); render();
  }
});

// hledani prekresli jen seznam, aby pri psani neutikal kurzor
document.addEventListener('input', (e) => {
  if (e.target.id !== 'posta-hledat') return;
  view.ph = e.target.value; view.pLimit = 0;
  hledejVPrilohach(view.ph);
  $('#posta-seznam').innerHTML = vSeznamSpisu();
});
document.addEventListener('toggle', (e) => { if (e.target.id === 'posta-cislovani') view.cislovani = e.target.open; }, true);
