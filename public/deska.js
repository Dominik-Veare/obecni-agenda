// Uredni deska: evidence vyvesenych dokumentu, hlidani nejkratsi doby vyveseni, sejmuti, vraceni potvrzeni puvodci.
// Evidence je pomocna; rozhodujici je skutecne vyveseni na fyzicke i elektronicke uredni desce.
// Doby vyveseni jsou predvyplnene podle predpisu uvedeneho u druhu a jdou u kazdeho dokumentu zmenit.
const DRUHY_DESKY = {
  zasedani: { nazev: 'Informace o zasedání zastupitelstva', dni: 7, predpis: 'zákon o obcích § 93 odst. 1', pozn: 'Musí viset aspoň 7 dní před zasedáním; sejměte ji až po zasedání.' },
  zamer: { nazev: 'Záměr obce nakládat s nemovitou věcí', dni: 15, predpis: 'zákon o obcích § 39 odst. 1', pozn: 'Nejméně 15 dnů před rozhodnutím o prodeji, směně, darování, pronájmu, pachtu nebo výpůjčce. Bez zveřejnění je právní jednání neplatné.' },
  'rozpocet-navrh': { nazev: 'Návrh rozpočtu', dni: 15, predpis: 'zákon č. 250/2000 Sb. § 11 odst. 3', pozn: 'Nejméně 15 dnů přede dnem zahájení projednávání v zastupitelstvu, a to až do projednání. Na desce stačí užší rozsah, úplné znění na webu.' },
  rozpocet: { nazev: 'Oznámení o zveřejnění schváleného rozpočtu', dni: null, predpis: 'zákon č. 250/2000 Sb. § 11 odst. 4', pozn: 'Do 30 dnů od schválení. Oznámení visí až do schválení rozpočtu na další rok.' },
  'vyhled-navrh': { nazev: 'Návrh střednědobého výhledu rozpočtu', dni: 15, predpis: 'zákon č. 250/2000 Sb. § 3 odst. 3', pozn: 'Nejméně 15 dnů přede dnem zahájení projednávání.' },
  vyhled: { nazev: 'Oznámení o zveřejnění střednědobého výhledu rozpočtu', dni: null, predpis: 'zákon č. 250/2000 Sb. § 3 odst. 4', pozn: 'Do 30 dnů od schválení, až do schválení nového výhledu.' },
  opatreni: { nazev: 'Oznámení o zveřejnění rozpočtového opatření', dni: null, predpis: 'zákon č. 250/2000 Sb. § 16 odst. 5', pozn: 'Do 30 dnů od schválení. Oznámení visí až do schválení rozpočtu na další rok.' },
  'zu-navrh': { nazev: 'Návrh závěrečného účtu', dni: 15, predpis: 'zákon č. 250/2000 Sb. § 17 odst. 6', pozn: 'Nejméně 15 dnů přede dnem zahájení projednávání, včetně zprávy o výsledku přezkoumání hospodaření.' },
  zu: { nazev: 'Oznámení o zveřejnění závěrečného účtu', dni: null, predpis: 'zákon č. 250/2000 Sb. § 17 odst. 8', pozn: 'Do 30 dnů od schválení, až do schválení závěrečného účtu za další rok.' },
  vyhlaska: { nazev: 'Oznámení o vyhlášení právního předpisu obce', dni: 15, predpis: 'zákon o obcích § 12 a zákon č. 35/2021 Sb.', pozn: 'Vyhláška se vyhlašuje ve Sbírce právních předpisů územních samosprávných celků; na desce visí oznámení o vyhlášení aspoň 15 dnů. K ověření: přesné ustanovení v aktuálním znění.' },
  'verejna-vyhlaska': { nazev: 'Veřejná vyhláška (doručování)', dni: 15, predpis: 'správní řád § 25', pozn: 'Patnáctým dnem po vyvěšení se písemnost považuje za doručenou.' },
  'jiny-urad': { nazev: 'Písemnost jiného úřadu', dni: 15, predpis: 'správní řád § 26', pozn: 'Dobu vyvěšení určuje úřad, který o vyvěšení žádá (často 15 nebo 30 dnů). Po sejmutí se zpravidla vrací s potvrzením.', vratit: true },
  'vp-smlouva': { nazev: 'Veřejnoprávní smlouva o dotaci', dni: 1095, predpis: 'zákon č. 250/2000 Sb. § 10d', pozn: 'Smlouvy nad 50 000 Kč a jejich dodatky: do 30 dnů od uzavření, nejméně na 3 roky. Zveřejňuje se způsobem umožňujícím dálkový přístup.' },
  volby: { nazev: 'Oznámení k volbám', dni: 15, predpis: 'zákon č. 88/2024 Sb., o správě voleb', pozn: 'K ověření: lhůtu určuje harmonogram úkolů a lhůt Ministerstva vnitra pro dané volby.' },
  jine: { nazev: 'Jiný dokument', dni: null, predpis: '', pozn: '' },
};

const deskaZaznam = (id) => db.deska.zaznamy.find((z) => z.id === id);
const deskaVisi = (z) => !!z.vyveseno && !z.sejmuto;
const deskaZasedani = (z) => (z.druh === 'zasedani' && z.zdroj ? db.zasedani.find((x) => `zasedani:${x.id}` === z.zdroj) : null);
// Nejkratsi doba se pocita v celych dnech: den vyveseni ani den sejmuti se nezapocitava, proto „+ 1“.
// Pozvanka na zasedani ma viset az do zasedani: sejmout ji jde nejdriv den po nem, i kdyz 7 dni uplynulo driv.
function deskaNejdrive(z) {
  const podleDnu = z.vyveseno && +z.dni > 0 ? plusDny(z.vyveseno, +z.dni + 1) : '';
  const zas = deskaZasedani(z);
  const poZasedani = z.vyveseno && zas && zas.datum ? plusDny(zas.datum, 1) : '';
  return poZasedani > podleDnu ? poZasedani : podleDnu;
}
const deskaPlan = (z) => z.do || deskaNejdrive(z);
const deskaObratneData = (z) => !!(z.sejmuto && z.vyveseno && z.sejmuto < z.vyveseno);
const deskaCelychDnu = (z) => (z.vyveseno && z.sejmuto ? Math.round((datum(z.sejmuto) - datum(z.vyveseno)) / 86400000) - 1 : null);
const deskaKratce = (z) => +z.dni > 0 && deskaCelychDnu(z) !== null && deskaCelychDnu(z) < +z.dni;
const deskaPodleZdroje = (zdroj) => db.deska.zaznamy.filter((z) => z.zdroj === zdroj);
const deskaNazev = (z) => z.nazev || DRUHY_DESKY[z.druh]?.nazev || 'dokument bez názvu';

DOPLNKY_DAT.push(() => { db.deska ??= { zaznamy: [] }; });

// zalozi zaznam o vyveseni; pouzivaji i dalsi casti aplikace (zasedani, smlouvy, rozpocet)
function deskaVyvesit(pole = {}) {
  const druh = DRUHY_DESKY[pole.druh] ? pole.druh : 'jine';
  const z = { id: uid(), nazev: '', druh, puvodce: '', cj: '', vyveseno: dnes(), dni: DRUHY_DESKY[druh].dni, do: '', sejmuto: '', elektronicky: false,
    vratit: !!DRUHY_DESKY[druh].vratit, vraceno: '', spis: '', zdroj: '', poznamka: '', ...pole, druh };
  db.deska.zaznamy.push(z);
  return z;
}

function deskaStav(z) {
  if (deskaObratneData(z)) return '<span class="tag bad">chyba v datech</span>';
  if (z.sejmuto) return deskaKratce(z) ? '<span class="tag bad">sejmuto předčasně</span>' : '<span class="tag ok">sejmuto</span>';
  if (!z.vyveseno) return '<span class="tag plain">nevyvěšeno</span>';
  const plan = deskaPlan(z);
  if (!plan) return '<span class="tag plain">visí do odvolání</span>';
  const d = dniDo(plan);
  return d <= 0 ? '<span class="tag warn">lze sejmout</span>' : `<span class="tag plain">sejmout za ${d} d</span>`;
}

// na co si dat pozor u jednoho dokumentu
function deskaHlidky(z) {
  const out = [];
  if (deskaVisi(z) && !z.elektronicky) out.push('Není označeno zveřejnění na elektronické úřední desce. Bez souběžného zveřejnění na obou deskách lhůta neběží.');
  if (deskaObratneData(z)) out.push(`Datum sejmutí (${fmt(z.sejmuto)}) je dřív než datum vyvěšení (${fmt(z.vyveseno)}). Opravte data.`);
  else if (deskaKratce(z)) out.push(`Dokument visel jen ${kolik(Math.max(0, deskaCelychDnu(z)), 'celý den', 'celé dny', 'celých dnů')}, nejkratší doba je ${z.dni}. Ověřte, zda nebude potřeba vyvěšení opakovat.`);
  if (z.do && deskaNejdrive(z) && z.do < deskaNejdrive(z) && !z.sejmuto) out.push(`Plánované sejmutí je dřív, než uplyne nejkratší doba vyvěšení (nejdříve ${fmt(deskaNejdrive(z))}).`);
  if (z.druh === 'zasedani' && z.zdroj) {
    const zas = deskaZasedani(z);
    if (zas?.datum && z.vyveseno && z.vyveseno > plusDny(zas.datum, -8)) out.push(`Pozvánka byla vyvěšena později než 7 dní před zasedáním (${fmt(zas.datum)}).`);
    if (zas?.datum && z.sejmuto && z.sejmuto < zas.datum) out.push(`Pozvánka byla sejmuta před zasedáním (${fmt(zas.datum)}). Informace o zasedání má viset až do jeho konání; k ověření.`);
  }
  if (z.sejmuto && z.vratit && !z.vraceno) out.push('Původce žádá vrácení s potvrzením o vyvěšení a sejmutí. Po odeslání vyplňte datum vrácení.');
  return out;
}

ZDROJE_PREHLEDU.push(() => {
  const out = [];
  for (const z of db.deska.zaznamy) {
    const kam = { act: 'deska-otevrit', id: z.id };
    if (deskaVisi(z) && deskaPlan(z) && dniDo(deskaPlan(z)) <= 2) out.push([`Úřední deska: sejmout „${deskaNazev(z)}“ (visí od ${fmt(z.vyveseno)})`, deskaStav(z), kam, deskaPlan(z)]);
    if (z.sejmuto && z.vratit && !z.vraceno) out.push([`Úřední deska: vrátit původci potvrzení o vyvěšení „${deskaNazev(z)}“`, '<span class="tag warn">vrátit</span>', kam]);
  }
  return out;
});
ZDROJE_KALENDARE.push((d) => podleDne('kal-deska', d, () => db.deska.zaznamy.filter(deskaVisi).map((z) => [deskaPlan(z), z])).map((z) => ({ typ: 'lhuta', key: 'ud:' + z.id,
  text: `Úřední deska: lze sejmout „${deskaNazev(z)}“`, popis: `Vyvěšeno ${fmt(z.vyveseno)}${+z.dni > 0 ? `, nejkratší doba ${z.dni} dnů` : ''}.`, odkaz: { act: 'deska-otevrit', id: z.id, text: 'Otevřít úřední desku' } })));

// radek v detailu zasedani: je pozvanka zapsana / vyvesena na uredni desce?
function deskaPozvankaRadek(z) {
  const zaznam = deskaPodleZdroje('zasedani:' + z.id)[0];
  if (zaznam) {
    const hlidky = deskaHlidky(zaznam);
    const lzeSejmout = !zaznam.sejmuto && deskaPlan(zaznam) && dniDo(deskaPlan(zaznam)) <= 0;
    const odkazy = [];
    if (zaznam.web?.verejnaUrl) odkazy.push(`<a href="${esc(zaznam.web.verejnaUrl)}" target="_blank" rel="noopener">otevřít na webu</a>`);
    else if (!z.probehlo && maWebDesku()) odkazy.push(`<a href="#" data-act="deska-pozvanka-web" data-z="${z.id}">vyvěsit pozvánku na web</a>`);
    if (lzeSejmout) odkazy.push(`<a href="#" data-act="deska-sejmout" data-id="${zaznam.id}">sejmout dnes</a>`);
    odkazy.push(`<a href="#" data-act="deska-otevrit" data-id="${zaznam.id}">úřední deska</a>`);
    return `<p class="muted noprint">Pozvánka na úřední desce od ${fmt(zaznam.vyveseno)}${zaznam.web ? ' (i na webu)' : ''}${zaznam.sejmuto ? `, sejmuta ${fmt(zaznam.sejmuto)}` : ''} · ${odkazy.join(' · ')}</p>
      ${hlidky.length ? `<ul class="hlidky noprint" style="margin-top:6px">${hlidky.map((h) => `<li>${esc(h)}</li>`).join('')}</ul>` : ''}`;
  }
  if (z.probehlo || !z.datum) return '';
  return `<p class="muted noprint">Pozvánka musí viset aspoň 7 dní před zasedáním · ${maWebDesku() ? `<a href="#" data-act="deska-pozvanka-web" data-z="${z.id}">otevřít pozvánku a vyvěsit na web</a> · ` : ''}<a href="#" data-act="deska-pozvanka" data-z="${z.id}">zapsat vyvěšení na úřední desku</a></p>`;
}

// ---------- obrazovka ----------
POHLEDY.deska = () => {
  view.dv ??= 'visi';
  const vse = db.deska.zaznamy;
  const visi = vse.filter((z) => !z.sejmuto).sort((a, b) => (deskaPlan(a) || '9999').localeCompare(deskaPlan(b) || '9999'));
  const roky = [...new Set(vse.filter((z) => z.sejmuto).map((z) => z.sejmuto.slice(0, 4)))].sort().reverse();
  view.drok = roky.includes(view.drok) ? view.drok : roky[0];
  const sejmute = vse.filter((z) => z.sejmuto && z.sejmuto.startsWith(view.drok || 'x')).sort((a, b) => b.sejmuto.localeCompare(a.sejmuto));
  const seznam = view.dv === 'visi' ? [...visi] : [...sejmute];
  // prave upravovany zaznam zustane na miste, i kdyz zmenou data presel do druheho seznamu
  if (view.did && deskaZaznam(view.did) && !seznam.includes(deskaZaznam(view.did))) seznam.unshift(deskaZaznam(view.did));
  const radek = (z) => {
    const i = vse.indexOf(z), c = `deska.zaznamy.${i}`, otevreny = view.did === z.id, druh = DRUHY_DESKY[z.druh] || DRUHY_DESKY.jine, hlidky = deskaHlidky(z);
    return `<div class="dok ${otevreny ? `otevreny ${objeveni('deska-otevreny', z.id)}` : ''}" id="ud-${z.id}">
      <div class="dok-hd"><b>${esc(deskaNazev(z))}</b>${deskaStav(z)}
        <span class="muted">${esc(druh.nazev)}${z.puvodce ? ' · ' + esc(z.puvodce) : ''}${z.vyveseno ? ` · vyvěšeno ${fmt(z.vyveseno)}` : ''}${z.sejmuto ? ` · sejmuto ${fmt(z.sejmuto)}` : deskaPlan(z) ? ` · lze sejmout od ${fmt(deskaPlan(z))}` : ''}</span>
        <button class="link" data-act="deska-upravit" data-id="${z.id}" style="margin-left:auto">${otevreny ? 'zavřít' : 'upravit'}</button></div>
      ${hlidky.length ? `<ul class="hlidky">${hlidky.map((h) => `<li>${esc(h)}</li>`).join('')}</ul>` : ''}
      ${otevreny ? `
        <div class="row"><label style="flex:3">Název dokumentu<input type="text" data-path="${c}.nazev" data-rr value="${esc(z.nazev)}" placeholder="${esc(druh.nazev)}"></label>
          <label style="flex:2">Druh<select data-path="${c}.druh" data-rr data-deska-druh="${z.id}">${Object.entries(DRUHY_DESKY).map(([k, d]) => `<option value="${k}" ${k === z.druh ? 'selected' : ''}>${d.nazev}</option>`).join('')}</select></label></div>
        ${druh.pozn || druh.predpis ? `<p class="muted" style="margin:8px 0 0">${esc(druh.pozn)}${druh.predpis ? ` <span class="predpis">${esc(druh.predpis)}</span>` : ''}</p>` : ''}
        ${z.druh === 'zasedani' ? `<label style="max-width:420px">Zasedání<select data-path="${c}.zdroj" data-rr><option value="">—</option>${serazenaZasedani().map((x) => `<option value="zasedani:${x.id}" ${z.zdroj === 'zasedani:' + x.id ? 'selected' : ''}>č. ${esc(x.cislo)}${x.datum ? ', ' + fmt(x.datum) : ''}</option>`).join('')}</select></label>` : ''}
        <div class="row"><label style="flex:2">Původce (prázdné = obec)<input type="text" data-path="${c}.puvodce" data-rr value="${esc(z.puvodce)}" list="dl-puvodci"></label>
          <label>Číslo jednací původce<input type="text" data-path="${c}.cj" value="${esc(z.cj)}"></label>
          <label style="flex:2">Spis obce<select data-path="${c}.spis" data-rr><option value="">—</option>${moznostiSpisu(z.spis)}</select></label></div>
        <div class="row"><label>Vyvěšeno<input type="date" data-path="${c}.vyveseno" data-rr value="${esc(z.vyveseno)}"></label>
          <label>Nejkratší doba (dnů)<input type="number" min="0" max="3650" data-path="${c}.dni" data-rr value="${z.dni ?? ''}" placeholder="bez lhůty"></label>
          <label>Plánované sejmutí<input type="date" data-path="${c}.do" data-rr value="${esc(z.do)}" title="Prázdné = nejdříve možný den"></label>
          <label>Sejmuto<input type="date" data-path="${c}.sejmuto" data-rr value="${esc(z.sejmuto)}"></label></div>
        <p class="muted" style="margin:8px 0 0">${deskaNejdrive(z) ? `Nejdříve lze sejmout ${fmt(deskaNejdrive(z))}: den vyvěšení ani den sejmutí se do doby nepočítá.` : 'Bez nejkratší doby: dokument visí do odvolání nebo do události uvedené v předpisu.'}</p>
        <label class="inline"><input type="checkbox" data-path="${c}.elektronicky" data-rr ${z.elektronicky ? 'checked' : ''}> Zveřejněno i na elektronické úřední desce (web obce)</label>
        <label class="inline"><input type="checkbox" data-path="${c}.vratit" data-rr ${z.vratit ? 'checked' : ''}> Původce žádá vrácení s potvrzením</label>
        ${z.vratit ? `<label style="max-width:220px">Potvrzení vráceno dne<input type="date" data-path="${c}.vraceno" data-rr value="${esc(z.vraceno)}"></label>` : ''}
        <label>Poznámka<textarea data-path="${c}.poznamka" style="min-height:44px">${esc(z.poznamka)}</textarea></label>
        ${typeof vDeskaWebStavZaznamu === 'function' ? vDeskaWebStavZaznamu(z) : ''}
        <p class="dok-akce">${z.sejmuto ? '' : `<button class="btn primary" data-act="deska-sejmout" data-id="${z.id}">Sejmuto dnes</button>`}
          ${maWebDesku() ? `<button class="btn" data-act="wd-otevrit" data-id="${z.id}">${z.web ? 'Vyvěsit na web znovu' : 'Vyvěsit na web'}</button>` : ''}
          <button class="btn" data-act="deska-dolozka" data-id="${z.id}">Záznam o vyvěšení (tisk)</button>
          ${z.spis && spisPodleId(z.spis) ? `<button class="btn" data-act="posta-otevrit" data-id="${z.spis}">Otevřít spis</button>` : ''}
          <button class="link" data-act="deska-smazat" data-id="${z.id}">Smazat záznam</button></p>
        ${typeof vDeskaWebFormular === 'function' ? vDeskaWebFormular(z) : ''}` : ''}
    </div>`;
  };
  const t = (k, n) => `<button class="${view.dv === k ? 'on' : ''}" data-act="deska-pohled" data-p="${k}">${n}</button>`;
  return `<div class="between"><h1>Úřední deska</h1>
      <span>${maWebDesku() ? '<button class="btn" data-act="wd-panel">Web obce</button>' : ''}
        <button class="btn" data-act="deska-evidence" style="margin-left:8px">Evidence ${view.dv === 'sejmute' && view.drok ? view.drok : new Date().getFullYear()} (tisk)</button>
        <button class="btn primary" data-act="deska-novy" style="margin-left:8px">+ Vyvěsit dokument</button></span></div>
    ${view.deskaWeb && typeof vDeskaWebNastaveni === 'function' ? vDeskaWebNastaveni() : ''}
    <div class="stats" style="margin-top:22px">
      <div><span>Právě vyvěšeno</span><b>${visi.length}</b><small>dokumentů na desce</small></div>
      <div><span>Lze sejmout</span><b>${visi.filter((z) => deskaPlan(z) && dniDo(deskaPlan(z)) <= 0).length}</b><small>uplynula nejkratší doba</small></div>
      <div><span>Vrátit původci</span><b>${vse.filter((z) => z.sejmuto && z.vratit && !z.vraceno).length}</b><small>čeká potvrzení o vyvěšení</small></div>
    </div>
    <div class="between" style="margin-bottom:10px"><span class="prepinac">${t('visi', `Vyvěšeno (${visi.length})`)}${t('sejmute', 'Sejmuto')}</span>
      ${view.dv === 'sejmute' && roky.length ? `<span class="prepinac">${roky.map((r) => `<button class="${r === view.drok ? 'on' : ''}" data-act="deska-rok" data-r="${r}">${r}</button>`).join('')}</span>` : ''}</div>
    <div class="card ${objeveni('deska-pohled', `${view.dv}:${view.drok || ''}`)}">${seznam.length ? seznam.map(radek).join('') : `<p class="muted">${view.dv === 'visi' ? 'Na desce teď podle evidence nic nevisí. Dokument zapíšete tlačítkem Vyvěsit dokument.' : 'Zatím žádný sejmutý dokument.'}</p>`}</div>
    <p>${navodOdkaz('uredni-deska', 'Právní opora: úřední deska')}</p>
    <p class="muted">Evidence je pomocná. Rozhoduje skutečné vyvěšení na fyzické i elektronické úřední desce; dokument po sejmutí založte s vyznačenými daty.</p>
    <datalist id="dl-puvodci">${[...new Set(vse.map((z) => z.puvodce).filter(Boolean))].map((x) => `<option value="${esc(x)}">`).join('')}</datalist>`;
};

// ---------- dokumenty k tisku ----------
function dokumentDeskaZaznam(z) {
  const spis = z.spis && spisPodleId(z.spis);
  return zeSablony('deska-zaznam', { dokument: deskaNazev(z), 'původce': z.puvodce || `Obec ${db.obec.nazev}`, 'č. j. původce': z.cj || null, 'č. j. obce': spis ? cisloJednaci(spis) : null,
    'vyvěšeno': z.vyveseno ? fmt(z.vyveseno) : TECKY, elektronicky: z.elektronicky ? `ano, ve stejný den${db.obec.web ? ` (${db.obec.web})` : ''}` : 'ne', sejmuto: z.sejmuto ? fmt(z.sejmuto) : TECKY,
    'a zveřejněn': z.elektronicky ? ' a současně zveřejněn způsobem umožňujícím dálkový přístup' : '', 'místo a datum': { text: vObciDne(z.sejmuto ? fmt(z.sejmuto) : undefined) } });
}
function dokumentDeskaEvidence(rokEvidence) {
  const r = String(rokEvidence);
  // vse, co v danem roce na desce viselo: i dokument vyveseny driv a sejmuty pozdeji (nebo dosud visici)
  const zaznamy = db.deska.zaznamy.filter((z) => z.vyveseno && z.vyveseno <= `${r}-12-31` && (!z.sejmuto || z.sejmuto >= `${r}-01-01`)).sort((a, b) => (a.vyveseno || '').localeCompare(b.vyveseno || ''));
  return `<h1>Evidence úřední desky ${r}</h1>
    <p class="center">stav ke dni ${fmt(dnes())}</p>
    ${zaznamy.length ? `<table class="doc-table" border="1" cellspacing="0" cellpadding="3" width="100%" style="font-size:9pt">
      <tr><th>Poř.</th><th>Dokument</th><th>Původce</th><th>Č. j.</th><th>Vyvěšeno</th><th>Sejmuto</th><th>Elektronicky</th><th>Poznámka</th></tr>
      ${zaznamy.map((z, i) => `<tr><td align="center">${i + 1}</td><td>${esc(deskaNazev(z))}</td><td>${z.puvodce ? esc(z.puvodce) : 'obec'}</td>
        <td>${esc([z.cj, z.spis && spisPodleId(z.spis) ? cisloJednaci(spisPodleId(z.spis)) : ''].filter(Boolean).join(' / '))}</td>
        <td>${z.vyveseno ? fmt(z.vyveseno) : ''}</td><td>${z.sejmuto ? fmt(z.sejmuto) : ''}</td><td align="center">${z.elektronicky ? 'ano' : 'ne'}</td><td>${esc(z.poznamka)}</td></tr>`).join('')}</table>`
      : '<p>V tomto roce nejsou žádné záznamy.</p>'}`;
}

Object.assign(akce, {
  'deska-pohled': (d) => { view.dv = d.p; view.did = null; },
  'deska-rok': (d) => { view.drok = d.r; },
  'deska-upravit': (d) => { view.did = view.did === d.id ? null : d.id; },
  // z Prehledu, kalendare a jinych casti aplikace
  'deska-otevrit': (d) => {
    const z = deskaZaznam(d.id);
    view = { tab: 'deska', dv: z && z.sejmuto ? 'sejmute' : 'visi', drok: z && z.sejmuto ? z.sejmuto.slice(0, 4) : undefined, did: d.id, cilKarta: 'ud-' + d.id };
  },
  'deska-novy': () => { const z = deskaVyvesit(); view.dv = 'visi'; view.did = z.id; view.cilKarta = 'ud-' + z.id; ulozit(); },
  // pozvanka na zasedani: vyveseno dnes, sejmout den po zasedani
  'deska-pozvanka': (d) => {
    const zas = db.zasedani.find((x) => x.id === d.z);
    const z = deskaVyvesit({ druh: 'zasedani', nazev: `Pozvánka na ${zas.ustavujici ? 'ustavující' : zas.cislo + '.'} zasedání zastupitelstva ${fmt(zas.datum)}`, zdroj: 'zasedani:' + zas.id, do: plusDny(zas.datum, 1) });
    ulozit();
    view = { tab: 'deska', dv: 'visi', did: z.id, cilKarta: 'ud-' + z.id };
  },
  // pozvanka na zasedani: otevrit nahled pozvanky (s predvyplnenou verzi v. r.) a rovnou panel vyveseni na web
  'deska-pozvanka-web': (d) => {
    const zas = db.zasedani.find((x) => x.id === d.z);
    if (!zas) return false;
    const dok = { nazev: `${NAZVY.pozvanka}-${zas.cislo}-${rok(zas.datum)}`, sablona: 'pozvanka', vytvor: () => dokument(zas, 'pozvanka'), zasedaniId: zas.id, typ: 'pozvanka', deska: true, vr: true, vrDatum: dnes(), pozn: '' };
    otevritDokument(dok);
    if (typeof wdOtevritDokKoncept === 'function') wdOtevritDokKoncept(dok);
    return 'nahoru';
  },
  'deska-sejmout': (d) => {
    const z = deskaZaznam(d.id);
    if (!z) return false;
    const ted = dnes();
    const nejdrive = deskaNejdrive(z);
    const webPozn = z.web ? '\n\nUpozornění: dokument je zveřejněný i na webu obce — v aplikaci se sejme jen evidence, na webu obce zůstává viset a je třeba ho tam také sejmout.' : '';
    if (z.vyveseno && ted < z.vyveseno) {
      if (!confirm(`Datum sejmutí (${fmt(ted)}) je dřív než datum vyvěšení (${fmt(z.vyveseno)}). Opravdu chcete záznam sejmout dnes?${webPozn}`)) return false;
    } else if (nejdrive && ted < nejdrive) {
      const viselo = z.vyveseno ? Math.max(0, Math.round((datum(ted) - datum(z.vyveseno)) / 86400000) - 1) : 0;
      const zas = z.druh === 'zasedani' ? deskaZasedani(z) : null;
      const zasedaniInfo = zas?.datum && ted <= zas.datum ? ` Pozvánka má viset až do zasedání (${fmt(zas.datum)}).` : '';
      const dobaInfo = +z.dni > 0 ? `, nejkratší zákonná doba je ${kolik(+z.dni, 'den', 'dny', 'dnů')}` : '';
      if (!confirm(`Dokument „${deskaNazev(z)}“ visel zatím jen ${kolik(viselo, 'celý den', 'celé dny', 'celých dnů')}${dobaInfo} (nejdříve lze sejmout ${fmt(nejdrive)}).${zasedaniInfo}\n\nOpravdu ho chcete sejmout předčasně?${webPozn}`)) return false;
    } else if (z.web) {
      if (!confirm(`Dokument „${deskaNazev(z)}“ je zveřejněný i na webu obce.\n\nV aplikaci se zapíše sejmutí dne ${fmt(ted)}, ale na webu obce zůstává viset a je třeba ho tam také sejmout.\n\nPokračovat?`)) return false;
    }
    z.sejmuto = ted;
    ulozit();
  },
  'deska-smazat': (d) => {
    const z = deskaZaznam(d.id);
    if (!confirm(`Smazat záznam o vyvěšení „${deskaNazev(z)}“?`)) return false;
    db.deska.zaznamy.splice(db.deska.zaznamy.indexOf(z), 1); view.did = null; ulozit();
  },
  'deska-dolozka': (d) => { const z = deskaZaznam(d.id); otevritDokument({ nazev: `Uredni-deska-${(z.vyveseno || dnes())}`, sablona: 'deska-zaznam', vytvor: () => dokumentDeskaZaznam(z) }); return 'nahoru'; },
  'deska-evidence': () => {
    const r = view.dv === 'sejmute' && view.drok ? view.drok : new Date().getFullYear();
    otevritDokument({ nazev: `Evidence-uredni-desky-${r}`, html: dokumentDeskaEvidence(r), sirka: true, pozn: 'Tiskne se na šířku.' });
    return 'nahoru';
  },
});
// zmena druhu predvyplni nejkratsi dobu a vraceni potvrzeni podle noveho druhu
document.addEventListener('change', (e) => {
  const id = e.target.dataset && e.target.dataset.deskaDruh;
  if (!id) return;
  const z = deskaZaznam(id), druh = DRUHY_DESKY[z.druh] || DRUHY_DESKY.jine;
  z.dni = druh.dni; z.vratit = !!druh.vratit;
  if (z.druh !== 'zasedani' && (z.zdroj || '').startsWith('zasedani:')) z.zdroj = '';
  ulozit(); render();
});
