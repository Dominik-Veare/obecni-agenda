// Rozpocet: schvaleny rozpocet roku v zakladnich cislech a evidence rozpoctovych opatreni (cislovani, kdo schvalil, zverejneni do 30 dnu).
// Pocita rozpocet po zmenach. Nenahrazuje ucetnictvi ani vykaz FIN: je to prehled pro vedeni obce a hlidani lhut.
// Castky jsou v Kc; zmena muze byt zaporna (snizeni), proto maji pole vlastni cteni cisla (data-castka).
DOPLNKY_DAT.push(() => { db.rozpocet ??= { roky: {}, opatreni: [] }; db.rozpocet.roky ??= {}; db.rozpocet.opatreni ??= []; });

const ROZ_ZVEREJNIT_DNU = 30;
const cisloCastky = (t) => { const n = castkaZTextu(t); return Number.isFinite(n) ? Math.round(n * 100) / 100 : null; };
const kcZmena = (n) => `${n > 0 ? '+' : ''}${kc(n)}`;
const rozOpatreni = (r) => db.rozpocet.opatreni.filter((o) => String(o.rok) === String(r)).sort((a, b) => (+a.cislo || 0) - (+b.cislo || 0));
const rozOpatreniPodleId = (id) => db.rozpocet.opatreni.find((o) => o.id === id);
const rozSoucet = (o) => ({ prijem: o.polozky.reduce((a, p) => a + (+p.prijem || 0), 0), vydaj: o.polozky.reduce((a, p) => a + (+p.vydaj || 0), 0), financovani: +o.financovani || 0 });
// objem opatreni pro porovnani s rozsahem sverenym starostovi: nejvetsi soucet zvyseni nebo snizeni (u presunu castka, ktera se presouva)
const rozObjem = (o) => Math.max(...['prijem', 'vydaj'].flatMap((k) => [1, -1].map((zn) => o.polozky.reduce((a, p) => a + Math.max(0, zn * (+p[k] || 0)), 0))), Math.abs(+o.financovani || 0));
const rozZverejnitDo = (o) => (o.datum && !o.zverejneno ? plusDny(o.datum, ROZ_ZVEREJNIT_DNU) : '');
const rozRokZverejnitDo = (rk) => (rk && rk.schvaleno && !rk.zverejneno ? plusDny(rk.schvaleno, ROZ_ZVEREJNIT_DNU) : '');
const rozNazev = (o) => `Rozpočtové opatření č. ${o.cislo}/${o.rok}`;
// schvaleny rozpocet + schvalena opatreni (bez data schvaleni se opatreni nezapocitava)
function rozPoZmenach(r) {
  const rk = db.rozpocet.roky[r] || {}, z = { prijem: 0, vydaj: 0, financovani: 0 };
  for (const o of rozOpatreni(r)) { if (!o.datum) continue; const s = rozSoucet(o); z.prijem += s.prijem; z.vydaj += s.vydaj; z.financovani += s.financovani; }
  return { zmeny: z, prijmy: (+rk.prijmy || 0) + z.prijem, vydaje: (+rk.vydaje || 0) + z.vydaj, financovani: (+rk.financovani || 0) + z.financovani };
}
const rozSedi = (a, b) => Math.abs(a - b) < 0.005;

const rozNajdiUsneseni = (id) => (id ? db.zasedani.flatMap((z) => usneseniZasedani(z)).find((x) => x.b.id === id) : null);

function rozHlidkyRoku(r) {
  const rk = db.rozpocet.roky[r], out = [];
  if (!rk) return out;
  if ((rk.prijmy !== null || rk.vydaje !== null) && !rozSedi((+rk.prijmy || 0) + (+rk.financovani || 0), +rk.vydaje || 0)) out.push([`Příjmy a financování se nerovnají výdajům (rozdíl ${kc(Math.round(((+rk.prijmy || 0) + (+rk.financovani || 0) - (+rk.vydaje || 0)) * 100) / 100)}). Zkontrolujte částky.`, false]);
  if (rozRokZverejnitDo(rk)) out.push([`Schválený rozpočet zveřejněte na webu do ${fmt(rozRokZverejnitDo(rk))} a na úřední desce oznamte, kde je zveřejněn (zákon č. 250/2000 Sb. § 11 odst. 4). Potom vyplňte datum zveřejnění.`, dniDo(rozRokZverejnitDo(rk)) < 0]);
  if (rk.usneseni) {
    const u = rozNajdiUsneseni(rk.usneseni);
    if (u && !schvaleno(u.b, u.z)) out.push([`Vybrané usnesení č. ${u.cislo}${u.z.datum ? ' ze dne ' + fmt(u.z.datum) : ''} nebylo přijato (NEPŘIJATO)! Zkontrolujte hlasování nebo vyberte platné schválené usnesení.`, true]);
  }
  return out;
}
function rozHlidky(o) {
  const out = [], s = rozSoucet(o), rk = db.rozpocet.roky[o.rok];
  if (o.polozky.length && !rozSedi(s.prijem + s.financovani, s.vydaj)) out.push([`Opatření není vyrovnané: změna příjmů a financování (${kcZmena(Math.round((s.prijem + s.financovani) * 100) / 100)}) se nerovná změně výdajů (${kcZmena(s.vydaj)}).`, false]);
  if (!o.datum) out.push(['Opatření zatím není schváleno. Výdaj, který rozpočet nekryje, nelze provést dřív, než je opatření schváleno (zákon č. 250/2000 Sb. § 16).', false]);
  if (rozZverejnitDo(o)) out.push([`Zveřejněte na webu do ${fmt(rozZverejnitDo(o))} a vyplňte datum zveřejnění (zákon č. 250/2000 Sb. § 16 odst. 5).`, dniDo(rozZverejnitDo(o)) < 0]);
  if (o.datum && o.zverejneno && o.zverejneno > plusDny(o.datum, ROZ_ZVEREJNIT_DNU)) out.push([`Zveřejněno ${fmt(o.zverejneno)}, po lhůtě 30 dnů od schválení (${fmt(plusDny(o.datum, ROZ_ZVEREJNIT_DNU))}).`, true]);
  if (o.schvalil === 'starosta') {
    const limit = rk && +rk.starostaLimit > 0 ? +rk.starostaLimit : 0, rozsah = rozObjem(o);
    if (!rk || (!limit && !rk.starostaRozsah)) out.push(['U roku není zapsáno, v jakém rozsahu smí opatření provádět starosta. Bez svěření zastupitelstvem opatření schvaluje zastupitelstvo (zákon o obcích § 102 odst. 2 písm. a); k ověření podle usnesení.', false]);
    else if (limit && rozsah > limit) out.push([`Opatření (${kc(rozsah)}) přesahuje rozsah svěřený starostovi (${kc(limit)}). Musí ho schválit zastupitelstvo; k ověření podle znění usnesení.`, true]);
  } else if (o.usneseni) {
    const u = rozNajdiUsneseni(o.usneseni);
    if (u && !schvaleno(u.b, u.z)) out.push([`Vybrané usnesení č. ${u.cislo}${u.z.datum ? ' ze dne ' + fmt(u.z.datum) : ''} nebylo přijato (NEPŘIJATO)! Zkontrolujte hlasování nebo vyberte platné schválené usnesení.`, true]);
  }
  return out;
}

ZDROJE_PREHLEDU.push(() => {
  const out = [];
  for (const o of db.rozpocet.opatreni) if (rozZverejnitDo(o)) out.push([`${rozNazev(o)}: zveřejnit na webu`, tagTermin(rozZverejnitDo(o)), { act: 'roz-otevrit', id: o.id }, rozZverejnitDo(o)]);
  for (const [r, rk] of Object.entries(db.rozpocet.roky)) if (rozRokZverejnitDo(rk)) out.push([`Schválený rozpočet ${r}: zveřejnit na webu`, tagTermin(rozRokZverejnitDo(rk)), { act: 'roz-rok', id: r }, rozRokZverejnitDo(rk)]);
  return out;
});
ZDROJE_KALENDARE.push((d) => [
  ...podleDne('kal-rozpocet-opatreni', d, () => db.rozpocet.opatreni.map((o) => [rozZverejnitDo(o), o])).map((o) => ({ typ: 'lhuta', key: 'ro:' + o.id, text: `Zveřejnit ${rozNazev(o).toLowerCase()}`,
    popis: 'Do 30 dnů od schválení na webu obce; na úřední desce oznámení, kde je zveřejněno (zákon č. 250/2000 Sb. § 16 odst. 5).', odkaz: { act: 'roz-otevrit', id: o.id, text: 'Otevřít opatření' } })),
  ...podleDne('kal-rozpocet-roky', d, () => Object.entries(db.rozpocet.roky).map(([r, rk]) => [rozRokZverejnitDo(rk), r])).map((r) => ({ typ: 'lhuta', key: 'rr:' + r, text: `Zveřejnit schválený rozpočet ${r}`,
    popis: 'Do 30 dnů od schválení (zákon č. 250/2000 Sb. § 11 odst. 4).', odkaz: { act: 'roz-rok', id: r, text: 'Otevřít rozpočet' } })),
]);

// ---------- obrazovka ----------
const rozCastkaText = (hodnota) => (hodnota === null || hodnota === undefined ? '' : (+hodnota).toLocaleString('cs-CZ', { maximumFractionDigits: 2 }).replace(/\u00a0/g, ' '));
const rozPole = (cesta, hodnota, popis, vice = '') => `<label>${popis}<input type="text" inputmode="decimal" id="c-${cesta.replace(/\./g, '-')}" data-castka="${cesta}" data-rr value="${rozCastkaText(hodnota)}" ${vice}></label>`;
const rozHlidkyHtml = (h) => (h.length ? `<ul class="hlidky">${h.map(([t, zle]) => `<li${zle ? ' class="zle"' : ''}>${esc(t)}</li>`).join('')}</ul>` : '');
const rozUsneseni = (vybrano) => [...db.zasedani].sort(poradiZasedani).reverse().flatMap((z) => usneseniZasedani(z).filter((u) => (hlasovalo(u.b) && schvaleno(u.b, u.z)) || (vybrano && u.b.id === vybrano)).reverse());
const rozVyberUsneseni = (cesta, vybrano, znacka) => `<select data-path="${cesta}" data-rr ${znacka}><option value="">—</option>${rozUsneseni(vybrano).map((u) => `<option value="${u.b.id}" ${u.b.id === vybrano ? 'selected' : ''}>č. ${esc(u.cislo)}${u.z.datum ? ', ' + fmt(u.z.datum) : ''}${!schvaleno(u.b, u.z) ? ' (NEPŘIJATO!)' : ''}: ${esc((u.b.navrh || '').replace(/\s+/g, ' ').slice(0, 70))}</option>`).join('')}</select>`;
const rozTextUsneseni = (id) => { const u = rozNajdiUsneseni(id); return u ? `usnesením č. ${u.cislo} ze dne ${fmt(u.z.datum)}` : ''; };

function vOpatreni(o) {
  const i = db.rozpocet.opatreni.indexOf(o), c = `rozpocet.opatreni.${i}`, otevrene = view.oid === o.id, s = rozSoucet(o), hlidky = rozHlidky(o);
  const stav = !o.datum ? '<span class="tag warn">návrh</span>' : rozZverejnitDo(o) ? tagTermin(rozZverejnitDo(o)).replace('">', '">zveřejnit ') : '<span class="tag ok">zveřejněno</span>';
  const hlava = `<div class="dok-hd"><b>${esc(rozNazev(o))}</b>${stav}
      <span class="muted">${esc([o.datum ? `schváleno ${fmt(o.datum)}` : '', o.schvalil === 'starosta' ? 'starosta' : 'zastupitelstvo', o.popis].filter(Boolean).join(' · '))}${o.polozky.length ? ` · příjmy ${kcZmena(s.prijem)}, výdaje ${kcZmena(s.vydaj)}` : ''}</span>
      <button class="link" data-act="roz-upravit" data-id="${o.id}" style="margin-left:auto">${otevrene ? 'zavřít' : 'upravit'}</button></div>${rozHlidkyHtml(hlidky)}`;
  if (!otevrene) return `<div class="dok" id="ro-${o.id}">${hlava}</div>`;
  return `<div class="dok otevreny ${objeveni('roz-otevrene', o.id)}" id="ro-${o.id}">${hlava}
    <div class="row"><label>Číslo<input type="number" min="1" max="999" data-path="${c}.cislo" data-rr value="${o.cislo ?? ''}"></label>
      <label>Schváleno dne<input type="date" data-path="${c}.datum" data-rr value="${esc(o.datum)}"></label>
      <label style="flex:2">Schválil<select data-path="${c}.schvalil" data-rr><option value="zastupitelstvo" ${o.schvalil !== 'starosta' ? 'selected' : ''}>zastupitelstvo</option><option value="starosta" ${o.schvalil === 'starosta' ? 'selected' : ''}>starosta v rozsahu svěřeném zastupitelstvem</option></select></label>
      <label>Zveřejněno na webu<input type="date" data-path="${c}.zverejneno" data-rr value="${esc(o.zverejneno)}"></label></div>
    <div class="row">${o.schvalil === 'starosta' ? `<label style="max-width:260px">Zastupitelstvo vzalo na vědomí dne<input type="date" data-path="${c}.naVedomi" value="${esc(o.naVedomi || '')}"></label>` : `<label style="flex:3">Usnesení zastupitelstva${rozVyberUsneseni(`${c}.usneseni`, o.usneseni, `data-roz-usneseni="${o.id}"`)}</label>`}
      <label style="flex:3">Důvod a popis<input type="text" data-path="${c}.popis" data-rr value="${esc(o.popis)}" placeholder="například přijatá dotace na opravu hřbitovní zdi"></label></div>
    <table style="margin-top:14px"><tr><th style="width:11%">Paragraf</th><th style="width:11%">Položka</th><th>Text</th><th style="width:17%">Příjmy ± Kč</th><th style="width:17%">Výdaje ± Kč</th><th></th></tr>
      ${o.polozky.map((p, pi) => `<tr><td><input type="text" data-path="${c}.polozky.${pi}.par" value="${esc(p.par)}" aria-label="Paragraf"></td>
        <td><input type="text" data-path="${c}.polozky.${pi}.pol" value="${esc(p.pol)}" aria-label="Položka"></td>
        <td><input type="text" data-path="${c}.polozky.${pi}.text" value="${esc(p.text)}" aria-label="Text"></td>
        <td>${rozPole(`${c}.polozky.${pi}.prijem`, p.prijem, '', 'aria-label="Změna příjmů"').replace(/<\/?label>/g, '')}</td>
        <td>${rozPole(`${c}.polozky.${pi}.vydaj`, p.vydaj, '', 'aria-label="Změna výdajů"').replace(/<\/?label>/g, '')}</td>
        <td><button class="link" data-act="roz-polozka-smazat" data-id="${o.id}" data-i="${pi}">smazat</button></td></tr>`).join('')}
      <tr><td colspan="3"><b>Celkem</b>${s.financovani ? ` <span class="muted">(financování ${kcZmena(s.financovani)})</span>` : ''}</td><td><b>${kcZmena(s.prijem)}</b></td><td><b>${kcZmena(s.vydaj)}</b></td><td></td></tr></table>
    <div class="row"><span style="flex:3;align-self:end"><button class="btn" data-act="roz-polozka" data-id="${o.id}">+ Položka</button></span>
      ${rozPole(`${c}.financovani`, o.financovani, 'Změna financování ± Kč (třída 8)', 'title="Například zapojení přebytku minulých let. Příjmy + financování = výdaje."')}</div>
    <label>Poznámka<textarea data-path="${c}.poznamka" style="min-height:44px">${esc(o.poznamka || '')}</textarea></label>
    <p class="dok-akce"><button class="btn" data-act="roz-dok" data-id="${o.id}">Rozpočtové opatření (tisk)</button>
      <button class="link" data-act="roz-smazat" data-id="${o.id}">Smazat záznam</button></p>
  </div>`;
}

POHLEDY.rozpocet = () => {
  view.rr ??= String(new Date().getFullYear());
  const r = String(view.rr), rk = db.rozpocet.roky[r], c = `rozpocet.roky.${r}`, opatreni = rozOpatreni(r), pz = rozPoZmenach(r);
  const oznameni = deskaPodleZdroje('rozpocet:' + r)[0];
  const radek = (nazev, schvaleny, zmena, po) => `<tr><td>${nazev}</td><td style="text-align:right">${kc(schvaleny)}</td><td style="text-align:right">${zmena ? kcZmena(zmena) : '—'}</td><td style="text-align:right"><b>${kc(po)}</b></td></tr>`;
  return `<div class="between"><h1>Rozpočet <span class="rok">${r}</span></h1>
      <span><span class="prepinac" style="margin-right:10px"><button data-act="roz-rok" data-r="${+r - 1}">‹ ${+r - 1}</button><button class="on">${r}</button><button data-act="roz-rok" data-r="${+r + 1}">${+r + 1} ›</button></span>
        <button class="btn" data-act="roz-prehled-dok">Přehled ${r} (tisk)</button>
        <button class="btn primary" data-act="roz-nove" style="margin-left:10px">+ Rozpočtové opatření</button></span></div>
    <div class="stats" style="margin-top:22px">
      <div><span>Příjmy po změnách</span><b>${kc(pz.prijmy)}</b><small>schváleno ${kc(+rk?.prijmy || 0)}</small></div>
      <div><span>Výdaje po změnách</span><b>${kc(pz.vydaje)}</b><small>schváleno ${kc(+rk?.vydaje || 0)}</small></div>
      <div><span>Rozpočtová opatření</span><b>${opatreni.length}</b><small>${kolik(opatreni.filter((o) => rozZverejnitDo(o)).length, 'čeká', 'čekají', 'čeká')} na zveřejnění</small></div>
    </div>
    <div class="card" id="karta-rozpocet"><h2>Schválený rozpočet</h2>
      ${rk ? `${rozHlidkyHtml(rozHlidkyRoku(r))}
        <div class="row">${rozPole(`${c}.prijmy`, rk.prijmy, 'Příjmy Kč')}${rozPole(`${c}.vydaje`, rk.vydaje, 'Výdaje Kč')}${rozPole(`${c}.financovani`, rk.financovani, 'Financování ± Kč (třída 8)', 'title="Kladné = zapojení přebytku minulých let nebo úvěr, záporné = splátky a ukládání přebytku."')}</div>
        <div class="row"><label>Schváleno dne<input type="date" data-path="${c}.schvaleno" data-rr value="${esc(rk.schvaleno)}"></label>
          <label style="flex:3">Usnesení zastupitelstva${rozVyberUsneseni(`${c}.usneseni`, rk.usneseni, `data-roz-rok-usneseni="${r}"`)}</label>
          <label>Zveřejněno na webu<input type="date" data-path="${c}.zverejneno" data-rr value="${esc(rk.zverejneno)}"></label></div>
        <div class="row" style="align-items:flex-end">${rozPole(`${c}.starostaLimit`, rk.starostaLimit, 'Starosta smí opatřením měnit nejvýše Kč')}
          <label style="flex:3">Rozsah svěřený starostovi (podle usnesení)<input type="text" data-path="${c}.starostaRozsah" data-rr value="${esc(rk.starostaRozsah)}" placeholder="například do 100 000 Kč na jedno opatření, přijaté dotace bez omezení"></label></div>
        <p class="dok-akce">${oznameni ? `<span>Oznámení na úřední desce od ${fmt(oznameni.vyveseno)}</span> <button class="btn" data-act="deska-otevrit" data-id="${oznameni.id}">Otevřít úřední desku</button>` : '<button class="btn" data-act="roz-oznameni">Zapsat oznámení na úřední desku dnes</button>'}</p>
        <p class="muted" style="margin:8px 0 0">Na úřední desce se oznamuje, kde jsou rozpočet a rozpočtová opatření zveřejněny a kde lze nahlédnout do listinné podoby. V praxi se používá jedno společné oznámení; k ověření podle metodiky Ministerstva financí.</p>
        <table style="margin-top:16px"><tr><th></th><th style="text-align:right">Schválený rozpočet</th><th style="text-align:right">Změny opatřeními</th><th style="text-align:right">Rozpočet po změnách</th></tr>
          ${radek('Příjmy', +rk.prijmy || 0, pz.zmeny.prijem, pz.prijmy)}${radek('Výdaje', +rk.vydaje || 0, pz.zmeny.vydaj, pz.vydaje)}${radek('Financování', +rk.financovani || 0, pz.zmeny.financovani, pz.financovani)}</table>`
    : `<p class="muted">Rozpočet na rok ${r} zatím není zapsán. Stačí základní čísla ze schváleného rozpočtu; podrobný rozpis vede účetnictví.</p>
        <p><button class="btn primary" data-act="roz-zalozit">Zapsat schválený rozpočet ${r}</button></p>`}
    </div>
    <div class="card"><h2>Rozpočtová opatření ${r}</h2>
      ${opatreni.length ? opatreni.map(vOpatreni).join('') : '<p class="muted">V tomto roce zatím žádné opatření.</p>'}</div>
    <p>${navodOdkaz('rozpoctova-opatreni', 'Právní opora: rozpočtová opatření')} ${navodOdkaz('rozpocet', 'Právní opora: rozpočet')}</p>
    <p class="muted">Přehled je pomocný a nenahrazuje účetnictví. Částky opatření zapisujte tak, jak je schválil příslušný orgán.</p>`;
};

// ---------- dokumenty k tisku ----------
function dokumentOpatreni(o) {
  const s = rozSoucet(o);
  const kdo = o.schvalil === 'starosta' ? `Schválil starosta obce v rozsahu svěřeném zastupitelstvem dne ${o.datum ? fmt(o.datum) : '........................'}${o.naVedomi ? `; zastupitelstvo vzalo opatření na vědomí dne ${fmt(o.naVedomi)}` : ''}.`
    : `Schválilo zastupitelstvo obce ${rozTextUsneseni(o.usneseni) || `dne ${o.datum ? fmt(o.datum) : '........................'}`}.`;
  const tabulka = `<table class="doc-table" border="1" cellspacing="0" cellpadding="5" width="100%">
      <tr><th width="11%">Paragraf</th><th width="11%">Položka</th><th>Text</th><th width="19%">Příjmy (Kč)</th><th width="19%">Výdaje (Kč)</th></tr>
      ${o.polozky.map((p) => `<tr><td align="center">${esc(p.par)}</td><td align="center">${esc(p.pol)}</td><td>${esc(p.text)}</td><td align="right">${p.prijem ? kcZmena(+p.prijem).replace(' Kč', '') : ''}</td><td align="right">${p.vydaj ? kcZmena(+p.vydaj).replace(' Kč', '') : ''}</td></tr>`).join('')}
      ${s.financovani ? `<tr><td align="center"></td><td align="center">8xxx</td><td>Financování</td><td align="right">${kcZmena(s.financovani).replace(' Kč', '')}</td><td></td></tr>` : ''}
      <tr><td colspan="3"><b>Celkem</b></td><td align="right"><b>${kcZmena(Math.round((s.prijem + s.financovani) * 100) / 100).replace(' Kč', '')}</b></td><td align="right"><b>${kcZmena(s.vydaj).replace(' Kč', '')}</b></td></tr>
    </table>`;
  return zeSablony('opatreni', { 'název': rozNazev(o), 'důvod': o.popis || null, tabulka: { html: tabulka }, 'kdo schválil': kdo, 'místo a datum': { text: vObciDne(o.datum ? fmt(o.datum) : undefined) }, 'zveřejněno': o.zverejneno ? fmt(o.zverejneno) : TECKY });
}
function dokumentPrehledRozpoctu(r) {
  const rk = db.rozpocet.roky[r] || {}, pz = rozPoZmenach(r), opatreni = rozOpatreni(r);
  const radek = (n, a, z, po) => `<tr><td>${n}</td><td align="right">${kc(a)}</td><td align="right">${z ? kcZmena(z) : '—'}</td><td align="right"><b>${kc(po)}</b></td></tr>`;
  return `<h1>Rozpočet obce a rozpočtová opatření ${r}</h1>
    <p class="center">stav ke dni ${fmt(dnes())}</p>
    <table class="doc-table" border="1" cellspacing="0" cellpadding="5" width="100%">
      <tr><th></th><th>Schválený rozpočet</th><th>Změny opatřeními</th><th>Rozpočet po změnách</th></tr>
      ${radek('Příjmy', +rk.prijmy || 0, pz.zmeny.prijem, pz.prijmy)}${radek('Výdaje', +rk.vydaje || 0, pz.zmeny.vydaj, pz.vydaje)}${radek('Financování', +rk.financovani || 0, pz.zmeny.financovani, pz.financovani)}</table>
    ${rk.schvaleno ? `<p>Rozpočet schválen ${rozTextUsneseni(rk.usneseni) || `dne ${fmt(rk.schvaleno)}`}${rk.zverejneno ? `, zveřejněn ${fmt(rk.zverejneno)}` : ''}.</p>` : ''}
    <h2>Rozpočtová opatření</h2>
    ${opatreni.length ? `<table class="doc-table" border="1" cellspacing="0" cellpadding="4" width="100%" style="font-size:9.5pt">
      <tr><th>Číslo</th><th>Schváleno</th><th>Schválil</th><th>Popis</th><th>Příjmy</th><th>Výdaje</th><th>Financování</th><th>Zveřejněno</th></tr>
      ${opatreni.map((o) => { const s = rozSoucet(o); return `<tr><td align="center">${o.cislo}/${o.rok}</td><td>${o.datum ? fmt(o.datum) : 'návrh'}</td><td>${o.schvalil === 'starosta' ? 'starosta' : 'zastupitelstvo'}</td><td>${esc(o.popis)}</td>
        <td align="right">${kcZmena(s.prijem)}</td><td align="right">${kcZmena(s.vydaj)}</td><td align="right">${s.financovani ? kcZmena(s.financovani) : ''}</td><td>${o.zverejneno ? fmt(o.zverejneno) : ''}</td></tr>`; }).join('')}</table>`
      : '<p>V tomto roce nebylo přijato žádné rozpočtové opatření.</p>'}`;
}

Object.assign(akce, {
  'roz-rok': (d) => { view = { tab: 'rozpocet', rr: String(d.r ?? d.id) }; },
  'roz-upravit': (d) => { view.oid = view.oid === d.id ? null : d.id; },
  'roz-otevrit': (d) => { const o = rozOpatreniPodleId(d.id); view = { tab: 'rozpocet', rr: String(o.rok), oid: o.id, cilKarta: 'ro-' + o.id }; },
  'roz-zalozit': () => {
    const predchozi = db.rozpocet.roky[String(+view.rr - 1)] || {};
    db.rozpocet.roky[view.rr] = { prijmy: null, vydaje: null, financovani: null, schvaleno: '', usneseni: '', zverejneno: '', starostaLimit: predchozi.starostaLimit ?? null, starostaRozsah: predchozi.starostaRozsah || '', poznamka: '' };
    ulozit();
  },
  'roz-oznameni': () => {
    const z = deskaVyvesit({ druh: 'rozpocet', nazev: `Oznámení o zveřejnění rozpočtu a rozpočtových opatření ${view.rr}`, zdroj: 'rozpocet:' + view.rr });
    ulozit();
    view = { tab: 'deska', dv: 'visi', did: z.id, cilKarta: 'ud-' + z.id };
  },
  'roz-nove': () => {
    const r = +view.rr, cislo = Math.max(0, ...rozOpatreni(r).map((o) => +o.cislo || 0)) + 1;
    const o = { id: uid(), rok: r, cislo, datum: '', schvalil: 'zastupitelstvo', usneseni: '', popis: '', polozky: [{ id: uid(), par: '', pol: '', text: '', prijem: null, vydaj: null }], financovani: null, zverejneno: '', naVedomi: '', poznamka: '' };
    db.rozpocet.opatreni.push(o); view.oid = o.id; view.cilKarta = 'ro-' + o.id; ulozit();
  },
  'roz-polozka': (d) => { rozOpatreniPodleId(d.id).polozky.push({ id: uid(), par: '', pol: '', text: '', prijem: null, vydaj: null }); ulozit(); },
  'roz-polozka-smazat': (d) => {
    const o = rozOpatreniPodleId(d.id), p = o.polozky[+d.i];
    if (!p) return false;
    // vyplneny radek se nemaze jednim kliknutim vedle
    if ((p.par || p.pol || p.text || p.prijem || p.vydaj) && !confirm(`Smazat položku „${[p.par, p.pol, p.text].filter(Boolean).join(' ') || 'bez popisu'}“ z rozpočtového opatření č. ${o.cislo}?`)) return false;
    o.polozky.splice(+d.i, 1); ulozit();
  },
  'roz-smazat': (d) => {
    const o = rozOpatreniPodleId(d.id);
    if (!confirm(`Smazat ${rozNazev(o).toLowerCase()}? Čísla ostatních opatření se nezmění.`)) return false;
    db.rozpocet.opatreni.splice(db.rozpocet.opatreni.indexOf(o), 1); view.oid = null; ulozit();
  },
  'roz-dok': (d) => { const o = rozOpatreniPodleId(d.id); otevritDokument({ nazev: `Rozpoctove-opatreni-${o.cislo}-${o.rok}`, sablona: 'opatreni', vytvor: () => dokumentOpatreni(o), deska: true }); return 'nahoru'; },
  'roz-prehled-dok': () => { otevritDokument({ nazev: `Rozpocet-${view.rr}`, html: dokumentPrehledRozpoctu(view.rr), sirka: true, pozn: 'Tiskne se na šířku.' }); return 'nahoru'; },
});
// castky: cislo i se zapornym znamenkem, mezerami a desetinnou carkou
document.addEventListener('input', (e) => {
  const cesta = e.target.dataset && e.target.dataset.castka;
  if (!cesta) return;
  const text = e.target.value.trim(), n = cisloCastky(text);
  // Prazdne pole castku vymaze. Text, ve kterem zadna cislice neni (rozepsane „-“, preklep), ulozenou castku nemeni:
  // drive ji bez upozorneni smazal.
  if (text !== '' && n === null) return;
  setPath(cesta, n);
  ulozit();
});
// Po opusteni pole castky v nem zustane to, co je opravdu ulozene, v jednotnem tvaru: text bez cislice se vrati
// na ulozenou castku (jinak by v poli zustal preklep, i kdyz se nic nezmenilo), „1250,5“ se prepise na „1 250,5“.
document.addEventListener('change', (e) => {
  const cesta = e.target.dataset && e.target.dataset.castka;
  if (cesta) e.target.value = rozCastkaText(getPath(cesta));
}, true);
// vyber usneseni doplni den schvaleni podle zasedani
document.addEventListener('change', (e) => {
  const ds = e.target.dataset || {};
  const zasedaniUsneseni = (id) => db.zasedani.find((x) => podbodyZasedani(x).some((p) => p.b.id === id));
  if (ds.rozUsneseni) { const o = rozOpatreniPodleId(ds.rozUsneseni), z = zasedaniUsneseni(o.usneseni); if (z?.datum && !o.datum) { o.datum = z.datum; ulozit(); } }
  if (ds.rozRokUsneseni) { const rk = db.rozpocet.roky[ds.rozRokUsneseni], z = zasedaniUsneseni(rk.usneseni); if (z?.datum && !rk.schvaleno) { rk.schvaleno = z.datum; ulozit(); } }
});
