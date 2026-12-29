// Lhuty ve spisech podle druhu podani (zadost o informace, stiznost, petice, podnet obcana, zadost ve spravnim rizeni)
// a podklady pro vyrocni zpravu o poskytovani informaci podle zakona c. 106/1999 Sb.
// Lhuta se jen navrhuje: do spisu ji zapise uzivatel a muze ji zmenit. Zavazne je aktualni zneni predpisu.
const DRUHY_PODANI = {
  info106: { nazev: 'Žádost o informace (zákon č. 106/1999 Sb.)', dni: 15, predpis: 'zákon č. 106/1999 Sb. § 14 odst. 5 písm. d)',
    pozn: 'Informaci poskytněte do 15 dnů od přijetí žádosti nebo jejího doplnění. Ze závažných důvodů lze lhůtu prodloužit nejvýše o 10 dní (§ 14 odst. 7); žadatele o tom informujte ještě před uplynutím původní lhůty. Nesrozumitelnou žádost vraťte k upřesnění do 7 dnů; nevztahuje-li se k působnosti obce, do 7 dnů ji odložte. Pokud informaci neposkytnete, vydejte ve stejné lhůtě rozhodnutí o odmítnutí (§ 15).' },
  stiznost: { nazev: 'Stížnost (správní řád § 175)', dni: 60, predpis: 'správní řád § 175 odst. 5', pozn: 'Vyřiďte do 60 dnů ode dne doručení a stěžovatele v téže lhůtě vyrozumějte.' },
  petice: { nazev: 'Petice', dni: 30, predpis: 'zákon č. 85/1990 Sb. § 5 odst. 3', pozn: 'Obsah petice posuďte a do 30 dnů písemně odpovězte tomu, kdo ji podal: uveďte stanovisko a způsob vyřízení.' },
  podnet: { nazev: 'Návrh, připomínka nebo podnět občana', dni: 60, predpis: 'zákon o obcích § 16 odst. 2 písm. g)', pozn: 'Vyřiďte bezodkladně, nejdéle do 60 dnů; jde-li o působnost zastupitelstva, nejpozději do 90 dnů.' },
  zadost: { nazev: 'Žádost ve správním řízení', dni: 30, predpis: 'správní řád § 71', pozn: 'Rozhodnutí vydejte bez zbytečného odkladu, nejpozději do 30 dnů od zahájení řízení. V některých případech zákon lhůtu prodlužuje (ústní jednání, místní šetření, doručování veřejnou vyhláškou).' },
};
const VYSLEDKY_106 = { poskytnuto: 'informace poskytnuta', castecne: 'poskytnuta zčásti, zčásti odmítnuto', odmitnuto: 'žádost odmítnuta', odlozeno: 'žádost odložena' };

// konec lhuty, ktery vyjde na sobotu, nedeli nebo svatek, se posouva na nejblizsi pracovni den (spravni rad § 40 odst. 1 pism. c)
function posunNaPracovni(d) {
  let den = d;
  while ([0, 6].includes(datum(den).getDay()) || svatek(den)) den = plusDny(den, 1);
  return den;
}
const podaniOd = (z) => z.lhutaOd || z.dokumenty.find((d) => d.smer === 'prijaty')?.datum || z.datum;
function zakladniLhutaPodani(z) {
  const druh = DRUHY_PODANI[z.druh];
  if (!druh || !podaniOd(z)) return '';
  return posunNaPracovni(plusDny(podaniOd(z), druh.dni));
}
function lhutaPodani(z) {
  const zaklad = zakladniLhutaPodani(z);
  if (!zaklad) return '';
  if (z.druh === 'info106' && z.prodlouzeno) return posunNaPracovni(plusDny(zaklad, 10));
  return zaklad;
}
const zadosti106 = (r) => db.posta.zaznamy.filter((z) => z.druh === 'info106' && z.rok === r && !z.zruseno);
// datum poskytnuti informace: prednost ma datum vypraveni posledniho odeslaneho dokumentu ve spisu, jinak datum vyrizeni spisu
function datumPoskytnuti106(z) {
  const odeslane = (z.dokumenty || [])
    .filter((d) => d.smer === 'odeslany' && d.vypraveno?.datum)
    .map((d) => d.vypraveno.datum)
    .sort();
  return odeslane.length ? odeslane[odeslane.length - 1] : (z.vyrizeno || '');
}
// poskytnutou informaci je treba do 15 dnu zverejnit zpusobem umoznujicim dalkovy pristup (§ 5 odst. 3)
const zverejnitDo106 = (z) => {
  if (z.zruseno || z.druh !== 'info106' || !['poskytnuto', 'castecne'].includes(z.vysledek106) || z.zverejneno106) return '';
  const od = datumPoskytnuti106(z);
  return od ? posunNaPracovni(plusDny(od, 15)) : '';
};
function zprava106Zverejnena(r) {
  if (db.posta?.zprava106?.[r]?.zverejneno) return db.posta.zprava106[r].zverejneno;
  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const zDesky = (db.deska?.zaznamy || []).find((x) => x.vyveseno && /vyrocni[- ]zprav/.test(norm(x.nazev)) && norm(x.nazev).includes('106') && norm(x.nazev).includes(String(r)));
  return zDesky ? zDesky.vyveseno : '';
}

function hlidkyPodani(z) {
  const out = [], navrh = lhutaPodani(z), zaklad = zakladniLhutaPodani(z);
  if (!DRUHY_PODANI[z.druh]) return out;
  if (!z.vyrizeno && !z.lhuta) out.push(`Spis nemá lhůtu k vyřízení. Podle druhu podání vychází ${fmt(navrh)}.`);
  if (!z.vyrizeno && z.lhuta && navrh && z.lhuta > navrh) out.push(`Lhůta ve spisu (${fmt(z.lhuta)}) je delší, než vychází podle druhu podání (${fmt(navrh)}).`);
  if (z.druh === 'info106') {
    if (z.prodlouzeno && !z.vyrizeno && zaklad) out.push(`Původní 15denní lhůta je ${fmt(zaklad)}: nejpozději do tohoto dne informujte žadatele o prodloužení lhůty a jeho důvodech (§ 14 odst. 7).`);
    if (z.vyrizeno && !z.vysledek106) out.push('Doplňte, jak byla žádost vyřízena. Údaj jde do výroční zprávy.');
    if (z.vyrizeno && navrh && z.vyrizeno > navrh) out.push(`Vyřízeno ${fmt(z.vyrizeno)}, po lhůtě (${fmt(navrh)}).`);
    const zverDo = zverejnitDo106(z);
    if (zverDo) out.push(`Poskytnutou informaci zveřejněte na webu do ${fmt(zverDo)} (§ 5 odst. 3) a vyplňte datum zveřejnění.`);
    if (['odmitnuto', 'castecne'].includes(z.vysledek106) && !z.dokumenty.some((d) => d.smer === 'odeslany')) out.push('O odmítnutí se vydává rozhodnutí (§ 15). Ve spisu není žádný odeslaný dokument.');
  }
  return out;
}

// cast panelu „Udaje spisu“
function vPodaniSpisu(z, c) {
  const druh = DRUHY_PODANI[z.druh], zaklad = zakladniLhutaPodani(z), navrh = lhutaPodani(z), hlidky = hlidkyPodani(z);
  if (z.smer === 'vlastni' && !druh) return '';
  const surova = druh && podaniOd(z) ? plusDny(podaniOd(z), druh.dni) : '';
  const posunuto = druh && podaniOd(z) && (z.druh === 'info106' && z.prodlouzeno ? (zaklad !== surova || navrh !== plusDny(zaklad, 10)) : navrh !== surova);
  return `<label>Druh podání<select data-path="${c}.druh" data-rr data-podani="${z.id}"><option value="">běžné podání</option>${Object.entries(DRUHY_PODANI).map(([k, d]) => `<option value="${k}" ${k === z.druh ? 'selected' : ''}>${d.nazev}</option>`).join('')}</select></label>
    ${druh ? `<div class="podani">
      <p class="muted" style="margin:0 0 6px">${esc(druh.pozn)} <span class="predpis">${esc(druh.predpis)}</span></p>
      <div class="row"><label>Lhůta běží od<input type="date" data-path="${c}.lhutaOd" data-rr value="${esc(z.lhutaOd || '')}" title="Prázdné = den přijetí (${fmt(podaniOd(z))}). Vyplňte při doplnění žádosti."></label>
        ${z.druh === 'info106' ? `<label class="inline" style="flex:2;margin-bottom:8px"><input type="checkbox" data-path="${c}.prodlouzeno" data-rr ${z.prodlouzeno ? 'checked' : ''}> Lhůta prodloužena o 10 dní</label>` : ''}</div>
      <p style="margin:8px 0 0">Podle druhu podání vychází lhůta <b>${fmt(navrh)}</b>${z.druh === 'info106' && z.prodlouzeno && zaklad ? ` (původní 15denní lhůta: <b>${fmt(zaklad)}</b>, do níž je nutné oznámit prodloužení)` : ''}${posunuto ? ' (konec připadl na den pracovního klidu, platí nejbližší pracovní den)' : ''}.
        ${navrh && z.lhuta !== navrh ? `<button class="btn" data-act="podani-lhuta" style="margin-left:6px">Zapsat do spisu</button>` : ''}</p>
      ${z.druh === 'info106' ? `<div class="row"><label style="flex:2">Vyřízení žádosti<select data-path="${c}.vysledek106" data-rr><option value="">—</option>${Object.entries(VYSLEDKY_106).map(([k, n]) => `<option value="${k}" ${k === z.vysledek106 ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
          <label>Zveřejněno na webu<input type="date" data-path="${c}.zverejneno106" data-rr value="${esc(z.zverejneno106 || '')}"></label></div>
        <label class="inline"><input type="checkbox" data-path="${c}.odvolani106" data-rr ${z.odvolani106 ? 'checked' : ''}> Podáno odvolání</label>
        <label class="inline"><input type="checkbox" data-path="${c}.stiznost106" data-rr ${z.stiznost106 ? 'checked' : ''}> Podána stížnost podle § 16a</label>` : ''}
      ${hlidky.length ? `<ul class="hlidky">${hlidky.map((h) => `<li>${esc(h)}</li>`).join('')}</ul>` : ''}
    </div>` : ''}`;
}

// karta v evidenci: podklady pro vyrocni zpravu za zvoleny rok
function vZprava106(r) {
  db.posta.zprava106 ??= {};
  const z = zadosti106(r), t = db.posta.zprava106[r] || {};
  const otevrena = view.z106 === r;
  return `<div class="card" id="karta-106"><div class="between"><h2>Žádosti o informace ${r}</h2>
      <span><button class="btn" data-act="zprava106-texty">${otevrena ? 'Skrýt doplňující texty' : 'Doplňující texty'}</button> <button class="btn" data-act="zprava106">Výroční zpráva ${r} (tisk)</button></span></div>
    <p>Podáno <b>${z.length}</b>, odmítnuto zcela nebo zčásti <b>${z.filter((x) => ['odmitnuto', 'castecne'].includes(x.vysledek106)).length}</b>,
      odvolání <b>${z.filter((x) => x.odvolani106).length}</b>, stížností podle § 16a <b>${z.filter((x) => x.stiznost106).length}</b>${z.some((x) => !x.vyrizeno) ? `, nevyřízeno <b>${z.filter((x) => !x.vyrizeno).length}</b>` : ''}.
      <span class="muted">Počítají se spisy s druhem podání „Žádost o informace“ založené v roce ${r}.</span></p>
    ${otevrena ? `<label>Rozsudky soudů ve věci přezkoumání rozhodnutí o odmítnutí a výdaje na soudní řízení<textarea id="z106-rozsudky" data-z106="rozsudky" style="min-height:44px" placeholder="Žádný rozsudek nebyl vydán.">${esc(t.rozsudky || '')}</textarea></label>
      <label>Poskytnuté výhradní licence a odůvodnění jejich nezbytnosti<textarea data-z106="licence" style="min-height:44px" placeholder="Žádná výhradní licence nebyla poskytnuta.">${esc(t.licence || '')}</textarea></label>
      <label>Stížnosti podle § 16a: důvody podání a způsob vyřízení<textarea data-z106="stiznosti" style="min-height:44px" placeholder="${z.some((x) => x.stiznost106) ? 'Popište důvody a vyřízení každé stížnosti.' : 'Žádná stížnost nebyla podána.'}">${esc(t.stiznosti || '')}</textarea></label>
      <label>Další informace k uplatňování zákona<textarea data-z106="dalsi" style="min-height:44px" placeholder="Bez dalších informací.">${esc(t.dalsi || '')}</textarea></label>` : ''}
    <p class="muted">Zpráva za uplynulý rok se zveřejňuje do 1. března. ${zprava106Zverejnena(r) ? `Zveřejněno: <b>${fmt(zprava106Zverejnena(r))}</b>. ` : ''}${navodOdkaz('vyrocni-zprava-106', 'Právní opora')}</p>
    <div class="row" style="max-width:260px;margin-top:6px"><label>Zveřejněno dne (volitelné)<input type="date" data-z106="zverejneno" value="${esc(t.zverejneno || '')}"></label></div></div>`;
}
function dokumentZprava106(r) {
  const z = zadosti106(r), t = (db.posta.zprava106 || {})[r] || {};
  const pocet = (f) => z.filter(f).length;
  const stiznosti = pocet((x) => x.stiznost106);
  const tabulka = `<table class="doc-table" border="1" cellspacing="0" cellpadding="6" width="100%">
      <tr><td width="6%" align="center">a)</td><td>Počet podaných žádostí o informace</td><td width="14%" align="center"><b>${z.length}</b></td></tr>
      <tr><td align="center"></td><td>Počet vydaných rozhodnutí o odmítnutí žádosti</td><td align="center"><b>${pocet((x) => ['odmitnuto', 'castecne'].includes(x.vysledek106))}</b></td></tr>
      <tr><td align="center">b)</td><td>Počet podaných odvolání proti rozhodnutí</td><td align="center"><b>${pocet((x) => x.odvolani106)}</b></td></tr>
      <tr><td align="center">c)</td><td colspan="2">Opis podstatných částí každého rozsudku soudu ve věci přezkoumání zákonnosti rozhodnutí o odmítnutí žádosti a přehled výdajů vynaložených v souvislosti se soudními řízeními:<br>${esc(t.rozsudky || 'Žádný rozsudek nebyl vydán.')}</td></tr>
      <tr><td align="center">d)</td><td colspan="2">Výčet poskytnutých výhradních licencí včetně odůvodnění nezbytnosti poskytnutí výhradní licence:<br>${esc(t.licence || 'Žádná výhradní licence nebyla poskytnuta.')}</td></tr>
      <tr><td align="center">e)</td><td>Počet stížností podaných podle § 16a, důvody jejich podání a stručný popis způsobu jejich vyřízení:<br>${esc(t.stiznosti || (stiznosti ? '(Doplňte důvody podání a stručný popis způsobu vyřízení stížností podle § 18 odst. 1 písm. e).)' : 'Žádná stížnost nebyla podána.'))}</td><td align="center"><b>${stiznosti}</b></td></tr>
      <tr><td align="center">f)</td><td colspan="2">Další informace vztahující se k uplatňování zákona:<br>${esc(t.dalsi || 'Bez dalších informací.')}</td></tr>
    </table>`;
  return zeSablony('zprava106', { rok: r, tabulka: { html: tabulka } });
}

ZDROJE_PREHLEDU.push(() => {
  const out = [];
  for (const z of db.posta.zaznamy) {
    if (z.druh === 'info106' && z.prodlouzeno && nevyrizenySpis(z)) {
      const zaklad = zakladniLhutaPodani(z);
      if (zaklad && dniDo(zaklad) <= 7 && !z.dokumenty.some((d) => d.smer === 'odeslany' && d.vypraveno?.datum)) {
        out.push([`Oznámit žadateli prodloužení lhůty u č. j. ${cisloJednaci(z)} (§ 14 odst. 7)`, tagTermin(zaklad), { act: 'posta-otevrit', id: z.id }, zaklad]);
      }
    }
    const zverDo = zverejnitDo106(z);
    if (zverDo && dniDo(zverDo) <= 7) {
      out.push([`Zveřejnit na webu informaci poskytnutou pod č. j. ${cisloJednaci(z)}`, tagTermin(zverDo), { act: 'posta-otevrit', id: z.id }, zverDo]);
    }
  }
  const letos = +dnes().slice(0, 4), lonsky = letos - 1;
  if (!zprava106Zverejnena(lonsky)) {
    out.push([`Výroční zpráva o poskytování informací za rok ${lonsky} (z. č. 106/1999 Sb.) – zveřejnit do 1. března`, tagTermin(`${letos}-03-01`), { act: 'zprava106-ukaz', id: lonsky }, `${letos}-03-01`]);
  }
  return out;
});
ZDROJE_KALENDARE.push((d) => podleDne('kal-106', d, () => db.posta.zaznamy.map((z) => [zverejnitDo106(z), z])).map((z) => ({ typ: 'lhuta', key: 'i106:' + z.id,
  text: `Zveřejnit informaci poskytnutou pod č. j. ${cisloJednaci(z)}`, popis: 'Informace poskytnutá na žádost se do 15 dnů zveřejňuje způsobem umožňujícím dálkový přístup (zákon č. 106/1999 Sb. § 5 odst. 3).', odkaz: { act: 'posta-otevrit', id: z.id, text: 'Otevřít spis' } })));

Object.assign(akce, {
  'podani-lhuta': () => {
    const z = otevrenySpis(), navrh = lhutaPodani(z);
    if (!navrh) return false;
    z.lhuta = navrh;
    zapisProtokol(z, `Lhůta k vyřízení ${fmt(navrh)} (${DRUHY_PODANI[z.druh].nazev.toLowerCase()}, ${DRUHY_PODANI[z.druh].predpis})`);
    ulozit();
  },
  'zprava106-texty': () => { view.z106 = view.z106 === view.prok ? null : view.prok; },
  'zprava106-ukaz': (d) => { view = { tab: 'spisy', prok: +d.id, z106: +d.id }; return 'nahoru'; },
  zprava106: () => { const r = view.prok; otevritDokument({ nazev: `Vyrocni-zprava-106-${r}`, sablona: 'zprava106', vytvor: () => dokumentZprava106(r), deska: true }); return 'nahoru'; },
});
// zvoleni druhu podani: lhuta se zapise sama, kdyz spis zadnou nema
document.addEventListener('change', (e) => {
  const id = e.target.dataset && e.target.dataset.podani;
  if (!id) return;
  const z = spisPodleId(id), navrh = lhutaPodani(z);
  if (DRUHY_PODANI[z.druh] && navrh && !z.lhuta && !z.vyrizeno) { z.lhuta = navrh; zapisProtokol(z, `Lhůta k vyřízení ${fmt(navrh)} (${DRUHY_PODANI[z.druh].nazev.toLowerCase()}, ${DRUHY_PODANI[z.druh].predpis})`); }
  ulozit();
});
document.addEventListener('input', (e) => {
  const k = e.target.dataset && e.target.dataset.z106;
  if (!k) return;
  db.posta.zprava106 ??= {};
  (db.posta.zprava106[view.prok] ??= {})[k] = e.target.value;
  ulozit();
});
