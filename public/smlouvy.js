// Smlouvy a majetek: evidence smluv obce (najmy, pachty, vypujcky, prevody, dila, dotace) a nemovitosti, kterych se tykaji.
// Hlida konec smlouvy, vypoved, platby, zamer podle § 39 zakona o obcich a dolozku podle § 41.
// Evidence je pomocna; rozhodujici jsou podepsane listiny a zapisy v katastru nemovitosti.
// „zamer“ = u tohoto druhu obec zpravidla naklada se svou nemovitou veci, zamer se predvyplni jako potrebny (uzivatel ho muze vypnout).
const DRUHY_SMLUV = {
  najem: { nazev: 'Nájem', zamer: true, sloveso: 'pronajmout' },
  pacht: { nazev: 'Pacht', zamer: true, sloveso: 'propachtovat' },
  vypujcka: { nazev: 'Výpůjčka', zamer: true, sloveso: 'vypůjčit' },
  kupni: { nazev: 'Kupní smlouva', zamer: true, sloveso: 'prodat', pozn: 'O nabytí a převodu hmotných nemovitých věcí rozhoduje zastupitelstvo (zákon o obcích § 85 písm. a). Cena nižší než obvyklá musí být zdůvodněna, jinak je právní jednání neplatné (§ 39 odst. 2).' },
  smena: { nazev: 'Směnná smlouva', zamer: true, sloveso: 'směnit', pozn: 'O převodu hmotných nemovitých věcí rozhoduje zastupitelstvo (zákon o obcích § 85 písm. a).' },
  darovaci: { nazev: 'Darovací smlouva', zamer: true, sloveso: 'darovat', pozn: 'O převodu hmotných nemovitých věcí rozhoduje zastupitelstvo (zákon o obcích § 85 písm. a).' },
  'pravo-stavby': { nazev: 'Právo stavby', zamer: true, sloveso: 'zřídit právo stavby k pozemku' },
  bremeno: { nazev: 'Věcné břemeno (služebnost)', zamer: false, pozn: 'Zřízení věcného břemene § 39 odst. 1 mezi záměry nevyjmenovává. K ověření: kdo o zřízení rozhoduje podle usnesení zastupitelstva.' },
  dilo: { nazev: 'Smlouva o dílo', zamer: false, pozn: 'U zakázek dodržte pravidla obce pro zakázky malého rozsahu.' },
  sluzby: { nazev: 'Služby a dodávky', zamer: false },
  dotace: { nazev: 'Veřejnoprávní smlouva o dotaci (obec poskytuje)', zamer: false, pozn: 'Smlouvu nad 50 000 Kč zveřejněte na úřední desce způsobem umožňujícím dálkový přístup do 30 dnů od uzavření, nejméně na 3 roky (zákon č. 250/2000 Sb. § 10d).' },
  jina: { nazev: 'Jiná smlouva', zamer: false },
};
const PERIODY_SMLUV = { '': ['bez plateb', 0], rocne: ['ročně', 12], pololetne: ['pololetně', 6], ctvrtletne: ['čtvrtletně', 3], mesicne: ['měsíčně', 1], jednou: ['jednorázově', 0] };
const SML_KONEC_DNU = 90;      // jak dlouho predem upozornit na konec smlouvy
const SML_PLATBA_DNU = 14;     // jak dlouho predem upozornit na platbu

DOPLNKY_DAT.push(() => { db.smlouvy ??= { zaznamy: [] }; db.majetek ??= { zaznamy: [] }; });

const smlouva = (id) => db.smlouvy.zaznamy.find((s) => s.id === id);
const majetekPodleId = (id) => db.majetek.zaznamy.find((m) => m.id === id);
const smlNazev = (s) => s.nazev || [DRUHY_SMLUV[s.druh]?.nazev, s.strana].filter(Boolean).join(' – ') || 'smlouva bez názvu';
const smlZamer = (s) => deskaPodleZdroje('smlouva:' + s.id)[0];
const smlZverejneni = (s) => deskaPodleZdroje('smlouva-vp:' + s.id)[0];
const smlRozhodnuto = (s) => s.schvaleno || s.uzavreno || '';
// den, do kdy je treba smlouvu vypovedet, aby se sama neprodlouzila
const smlVypovedDo = (s) => (s.do && s.obnova && +s.vypoved > 0 ? plusMesice(s.do, -s.vypoved) : '');
const smlZverejnitDo = (s) => (s.druh === 'dotace' && +s.castka > 50000 && s.uzavreno && !smlZverejneni(s) ? plusDny(s.uzavreno, 30) : '');
const majetekPopis = (m) => [m.nazev, m.parcela && `parc. č. ${m.parcela}`, m.ku && `k. ú. ${m.ku}`, +m.vymera > 0 && `${(+m.vymera).toLocaleString('cs-CZ')} m²`].filter(Boolean).join(', ');
const smlPredmet = (s) => [s.predmet, s.majetek && majetekPodleId(s.majetek) && majetekPopis(majetekPodleId(s.majetek))].filter(Boolean).join(' – ');

function smlStav(s) {
  if (s.ukonceno) return '<span class="tag plain">ukončena</span>';
  if (!s.uzavreno) return '<span class="tag warn">v přípravě</span>';
  if (!s.do) return '<span class="tag ok">na dobu neurčitou</span>';
  const d = dniDo(s.do);
  if (d < 0) return '<span class="tag bad">doba uplynula</span>';
  return d <= SML_KONEC_DNU ? `<span class="tag warn">končí za ${d} d</span>` : `<span class="tag ok">do ${fmt(s.do)}</span>`;
}

const SML_PREVODY = ['kupni', 'smena', 'darovaci'];
const smlNajdiUsneseni = (id) => (id ? db.zasedani.flatMap((z) => usneseniZasedani(z)).find((x) => x.b.id === id) : null);

// na co si dat pozor u jedne smlouvy: [text, zavazne]
function smlHlidky(s) {
  const out = [];
  if (s.ukonceno) return out;
  const zamer = smlZamer(s), rozhodnuto = smlRozhodnuto(s);
  if (s.zamerTreba) {
    if (!zamer) out.push(rozhodnuto
      ? ['V evidenci úřední desky chybí záměr. Bez zveřejnění záměru nejméně 15 dnů před rozhodnutím je právní jednání neplatné (zákon o obcích § 39 odst. 1). Pokud záměr vyvěšen byl, zapište ho na úřední desku s tehdejším datem.', true]
      : ['Před rozhodnutím zveřejněte záměr na úřední desce nejméně na 15 dnů (zákon o obcích § 39 odst. 1).', false]);
    else {
      if (zamer.vyveseno && zamer.sejmuto && zamer.sejmuto < zamer.vyveseno) out.push([`U záměru na úřední desce je datum sejmutí (${fmt(zamer.sejmuto)}) dřív než datum vyvěšení (${fmt(zamer.vyveseno)}). Opravte data na úřední desce.`, true]);
      else if (deskaKratce(zamer) || (zamer.vyveseno && zamer.sejmuto && zamer.sejmuto < plusDny(zamer.vyveseno, 16))) out.push([`Záměr byl sejmut předčasně (vyvěšen ${fmt(zamer.vyveseno)}, sejmut ${fmt(zamer.sejmuto)}, nejkratší doba je 15 celých dnů). Hrozí neplatnost právního jednání (§ 39 odst. 1).`, true]);
      if (!zamer.elektronicky) out.push(['Záměr na úřední desce není označen jako zveřejněný i elektronicky (způsobem umožňujícím dálkový přístup). Bez souběžného zveřejnění na obou deskách lhůta neběží a hrozí neplatnost (§ 39 odst. 1).', true]);
      if (rozhodnuto && deskaNejdrive(zamer) && rozhodnuto < deskaNejdrive(zamer)) out.push([`Rozhodnuto ${fmt(rozhodnuto)}, dřív než záměr visel 15 dnů (vyvěšen ${fmt(zamer.vyveseno)}, rozhodnout šlo nejdříve ${fmt(deskaNejdrive(zamer))}). Hrozí neplatnost právního jednání (§ 39 odst. 1).`, true]);
      else if (!rozhodnuto && !zamer.sejmuto && deskaNejdrive(zamer)) out.push([`Záměr visí od ${fmt(zamer.vyveseno)}. Rozhodnout lze nejdříve ${fmt(deskaNejdrive(zamer))}.`, false]);
    }
  }
  if (SML_PREVODY.includes(s.druh) && !s.usneseni) out.push(['U převodu nemovité věci chybí vybrané usnesení zastupitelstva. O nabytí a převodu hmotných nemovitých věcí rozhoduje zastupitelstvo (zákon č. 128/2000 Sb. § 85 písm. a).', !!rozhodnuto]);
  if (s.usneseni) {
    const u = smlNajdiUsneseni(s.usneseni);
    if (u && !schvaleno(u.b, u.z)) out.push([`Vybrané usnesení č. ${u.cislo}${u.z.datum ? ' ze dne ' + fmt(u.z.datum) : ''} nebylo přijato (NEPŘIJATO)! Zkontrolujte hlasování nebo vyberte platné schválené usnesení.`, true]);
  }
  if (s.uzavreno && !s.dolozka && (s.zamerTreba || s.usneseni)) out.push(['Listina má být opatřena doložkou, že byly splněny podmínky zveřejnění a schválení (zákon o obcích § 41).', false]);
  if (smlZverejnitDo(s)) out.push([`Veřejnoprávní smlouvu nad 50 000 Kč zveřejněte na úřední desce do ${fmt(smlZverejnitDo(s))}, nejméně na 3 roky (zákon č. 250/2000 Sb. § 10d).`, dniDo(smlZverejnitDo(s)) < 0]);
  if (s.do && dniDo(s.do) < 0) out.push([`Doba smlouvy uplynula ${fmt(s.do)}. Označte smlouvu jako ukončenou, nebo zapište nové datum podle dodatku.`, true]);
  else if (s.do && dniDo(s.do) <= SML_KONEC_DNU) out.push([`Smlouva končí ${fmt(s.do)}. Rozhodněte včas, zda bude pokračovat${s.zamerTreba ? '; nová smlouva potřebuje nový záměr' : ''}.`, false]);
  const vypoved = smlVypovedDo(s);
  if (vypoved && dniDo(vypoved) <= SML_KONEC_DNU && dniDo(s.do) >= 0) out.push([`Smlouva se sama prodlužuje. Nemá-li pokračovat, je třeba ji vypovědět nejpozději ${fmt(vypoved)}.`, dniDo(vypoved) < 0]);
  if (s.platba && dniDo(s.platba) <= SML_PLATBA_DNU) out.push([`${s.smer === 'vydaj' ? 'Obec má zaplatit' : 'Obec má dostat'} ${kc(+s.castka)} do ${fmt(s.platba)}.`, dniDo(s.platba) < 0]);
  return out;
}

ZDROJE_PREHLEDU.push(() => {
  const out = [];
  for (const s of db.smlouvy.zaznamy) {
    if (s.ukonceno) continue;
    const kam = { act: 'sml-otevrit', id: s.id }, n = smlNazev(s);
    if (s.do && dniDo(s.do) <= SML_KONEC_DNU) out.push([`Smlouva „${n}“ končí ${fmt(s.do)}`, tagTermin(s.do), kam, s.do]);
    const vypoved = smlVypovedDo(s);
    if (vypoved && dniDo(vypoved) <= 30 && dniDo(s.do) >= 0) out.push([`Smlouva „${n}“: poslední den pro výpověď`, tagTermin(vypoved), kam, vypoved]);
    if (s.platba && dniDo(s.platba) <= SML_PLATBA_DNU) out.push([`Smlouva „${n}“: ${s.smer === 'vydaj' ? 'zaplatit' : 'přijmout'} ${kc(+s.castka)}`, tagTermin(s.platba), kam, s.platba]);
    if (smlZverejnitDo(s)) out.push([`Smlouvu „${n}“ zveřejnit na úřední desce`, tagTermin(smlZverejnitDo(s)), kam, smlZverejnitDo(s)]);
    if (s.zamerTreba && !smlZamer(s) && smlRozhodnuto(s)) out.push([`Smlouva „${n}“: chybí záměr na úřední desce`, '<span class="tag bad">§ 39</span>', kam]);
  }
  return out;
});
ZDROJE_KALENDARE.push((d) => podleDne('kal-smlouvy', d, () => {
  const p = [];
  for (const s of db.smlouvy.zaznamy) {
    if (s.ukonceno) continue;
    p.push([s.do, { s, co: 'konec' }], [smlVypovedDo(s), { s, co: 'vypoved' }], [s.platba, { s, co: 'platba' }], [smlZverejnitDo(s), { s, co: 'vp' }]);
  }
  return p;
}).map(({ s, co }) => {
  const odkaz = { act: 'sml-otevrit', id: s.id, text: 'Otevřít smlouvu' }, n = smlNazev(s);
  if (co === 'konec') return { typ: 'lhuta', key: 'sml-konec:' + s.id, text: `Končí smlouva „${n}“`, popis: s.strana ? `Druhá strana: ${s.strana}.` : '', odkaz };
  if (co === 'vypoved') return { typ: 'lhuta', key: 'sml-vypoved:' + s.id, text: `Poslední den pro výpověď smlouvy „${n}“`, popis: `Smlouva se jinak sama prodlouží; končí ${fmt(s.do)}, výpovědní doba ${kolik(+s.vypoved, 'měsíc', 'měsíce', 'měsíců')}.`, odkaz };
  if (co === 'platba') return { typ: 'lhuta', key: 'sml-platba:' + s.id, text: `${s.smer === 'vydaj' ? 'Zaplatit' : 'Přijmout'} ${kc(+s.castka)}: „${n}“`, popis: 'Splatnost podle smlouvy.', odkaz };
  return { typ: 'lhuta', key: 'sml-vp:' + s.id, text: `Zveřejnit smlouvu „${n}“ na úřední desce`, popis: 'Veřejnoprávní smlouva nad 50 000 Kč: do 30 dnů od uzavření (zákon č. 250/2000 Sb. § 10d).', odkaz };
}));

// ---------- obrazovka ----------
function vSmlouva(s) {
  const i = db.smlouvy.zaznamy.indexOf(s), c = `smlouvy.zaznamy.${i}`, otevrena = view.sid === s.id, druh = DRUHY_SMLUV[s.druh] || DRUHY_SMLUV.jina;
  const hlidky = smlHlidky(s), zamer = smlZamer(s), zverejneni = smlZverejneni(s);
  if (!otevrena) return `<div class="dok" id="sml-${s.id}"><div class="dok-hd"><b>${esc(smlNazev(s))}</b>${smlStav(s)}
      <span class="muted">${esc([s.cislo, druh.nazev, s.strana, s.castka ? `${kc(+s.castka)} ${PERIODY_SMLUV[s.perioda || '']?.[0] || ''}` : ''].filter(Boolean).join(' · '))}</span>
      <button class="link" data-act="sml-upravit" data-id="${s.id}" style="margin-left:auto">upravit</button></div>
    ${hlidky.length ? `<ul class="hlidky">${hlidky.map(([t, zle]) => `<li${zle ? ' class="zle"' : ''}>${esc(t)}</li>`).join('')}</ul>` : ''}</div>`;
  const usneseni = [...db.zasedani].sort(poradiZasedani).reverse().flatMap((z) => usneseniZasedani(z).filter((u) => (hlasovalo(u.b) && schvaleno(u.b, u.z)) || (s.usneseni && u.b.id === s.usneseni)).reverse());
  return `<div class="dok otevreny ${objeveni('sml-otevrena', s.id)}" id="sml-${s.id}">
    <div class="dok-hd"><b>${esc(smlNazev(s))}</b>${smlStav(s)}<button class="link" data-act="sml-upravit" data-id="${s.id}" style="margin-left:auto">zavřít</button></div>
    ${hlidky.length ? `<ul class="hlidky">${hlidky.map(([t, zle]) => `<li${zle ? ' class="zle"' : ''}>${esc(t)}</li>`).join('')}</ul>` : ''}
    <div class="row"><label style="flex:3">Název<input type="text" data-path="${c}.nazev" data-rr value="${esc(s.nazev)}" placeholder="${esc(smlNazev({ ...s, nazev: '' }))}"></label>
      <label style="flex:2">Druh<select data-path="${c}.druh" data-rr data-sml-druh="${s.id}">${Object.entries(DRUHY_SMLUV).map(([k, d]) => `<option value="${k}" ${k === s.druh ? 'selected' : ''}>${d.nazev}</option>`).join('')}</select></label>
      <label>Evidenční číslo<input type="text" data-path="${c}.cislo" value="${esc(s.cislo)}"></label></div>
    ${druh.pozn ? `<p class="muted" style="margin:8px 0 0">${esc(druh.pozn)}</p>` : ''}
    <div class="row"><label style="flex:2">Druhá strana<input type="text" data-path="${c}.strana" data-rr value="${esc(s.strana)}" list="dl-strany"></label>
      <label style="flex:3">Předmět<input type="text" data-path="${c}.predmet" value="${esc(s.predmet)}" placeholder="co se pronajímá, kupuje, dodává…"></label></div>
    <div class="row"><label style="flex:3">Nemovitost z evidence majetku<select data-path="${c}.majetek" data-rr><option value="">—</option>${db.majetek.zaznamy.map((m) => `<option value="${m.id}" ${m.id === s.majetek ? 'selected' : ''}>${esc(majetekPopis(m) || 'bez názvu')}</option>`).join('')}</select></label>
      <label style="flex:2">Spis obce<select data-path="${c}.spis" data-rr><option value="">—</option>${moznostiSpisu(s.spis, 40)}</select></label></div>

    <h3>Doba</h3>
    <div class="row"><label>Uzavřena dne<input type="date" data-path="${c}.uzavreno" data-rr value="${esc(s.uzavreno)}"></label>
      <label>Účinná od<input type="date" data-path="${c}.od" value="${esc(s.od)}"></label>
      <label>Platí do<input type="date" data-path="${c}.do" data-rr value="${esc(s.do)}" title="Prázdné = doba neurčitá"></label>
      <label>Výpovědní doba (měsíců)<input type="number" min="0" max="120" data-path="${c}.vypoved" data-rr value="${s.vypoved ?? ''}"></label></div>
    ${s.do ? `<label class="inline"><input type="checkbox" data-path="${c}.obnova" data-rr ${s.obnova ? 'checked' : ''}> Smlouva se sama prodlužuje, pokud ji nikdo nevypoví</label>` : '<p class="muted" style="margin:8px 0 0">Bez data konce se smlouva vede jako uzavřená na dobu neurčitou.</p>'}

    <h3>Peníze</h3>
    <div class="row"><label>Částka Kč<input type="number" min="0" step="0.01" data-path="${c}.castka" data-rr value="${s.castka ?? ''}" class="siroke"></label>
      <label>Platí se<select data-path="${c}.perioda" data-rr>${Object.entries(PERIODY_SMLUV).map(([k, [n]]) => `<option value="${k}" ${k === (s.perioda || '') ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      <label>Kdo platí<select data-path="${c}.smer" data-rr><option value="prijem" ${s.smer !== 'vydaj' ? 'selected' : ''}>druhá strana obci</option><option value="vydaj" ${s.smer === 'vydaj' ? 'selected' : ''}>obec druhé straně</option></select></label>
      <label>Nejbližší splatnost<input type="date" data-path="${c}.platba" data-rr value="${esc(s.platba)}"></label></div>
    ${s.platba ? `<p class="dok-akce"><button class="btn" data-act="sml-zaplaceno" data-id="${s.id}">${s.smer === 'vydaj' ? 'Zaplaceno' : 'Přijato'}${PERIODY_SMLUV[s.perioda || '']?.[1] ? ', posunout na další splatnost' : ''}</button></p>` : ''}
    ${(s.historiePlateb || []).length ? `<p class="muted" style="margin:6px 0 0;font-size:12.5px"><b>Poslední zaznamenané platby:</b> ${[...s.historiePlateb].slice(-5).reverse().map((hp) => `${fmt(hp.datum)} (${hp.castka ? kc(hp.castka) : '—'}${hp.splatnost ? `, spl. ${fmt(hp.splatnost)}` : ''})`).join(' · ')}</p>` : ''}

    <h3>Rozhodnutí a zveřejnění</h3>
    <label class="inline"><input type="checkbox" data-path="${c}.zamerTreba" data-rr ${s.zamerTreba ? 'checked' : ''}> Obec nakládá se svou nemovitou věcí: záměr musí viset 15 dnů před rozhodnutím <span class="predpis">zákon o obcích § 39</span></label>
    ${s.zamerTreba ? `<p class="muted" style="margin:6px 0 0">Záměr není potřeba u pronájmu bytů a hrobových míst, u nájmu, pachtu a výpůjčky kratších než 30 dnů a u přenechání právnické osobě zřízené nebo ovládané obcí (§ 39 odst. 3). Nemovitost se v záměru označuje údaji z katastru.</p>
      <p class="dok-akce">${zamer ? `<span>Záměr na úřední desce od ${fmt(zamer.vyveseno)}${zamer.sejmuto ? `, sejmut ${fmt(zamer.sejmuto)}` : ''}</span> <button class="btn" data-act="deska-otevrit" data-id="${zamer.id}">Otevřít úřední desku</button>` : `<button class="btn primary" data-act="sml-zamer-vyvesit" data-id="${s.id}">Zapsat vyvěšení záměru dnes</button>`}
        <button class="btn" data-act="sml-zamer-dok" data-id="${s.id}">Text záměru (tisk)</button></p>` : ''}
    <div class="row"><label style="flex:3">Usnesení zastupitelstva<select data-path="${c}.usneseni" data-rr data-sml-usneseni="${s.id}"><option value="">—</option>${usneseni.map((u) => `<option value="${u.b.id}" ${u.b.id === s.usneseni ? 'selected' : ''}>č. ${esc(u.cislo)}${u.z.datum ? ', ' + fmt(u.z.datum) : ''}${!schvaleno(u.b, u.z) ? ' (NEPŘIJATO!)' : ''}: ${esc((u.b.navrh || '').replace(/\s+/g, ' ').slice(0, 70))}</option>`).join('')}</select></label>
      <label>Rozhodnuto dne<input type="date" data-path="${c}.schvaleno" data-rr value="${esc(s.schvaleno)}"></label></div>
    <p class="muted" style="margin:8px 0 0">O nájmu, pachtu a výpůjčce rozhoduje v obci bez rady starosta, pokud si rozhodování nevyhradilo zastupitelstvo (zákon o obcích § 99 odst. 2 a § 102). K ověření podle usnesení zastupitelstva.</p>
    <label class="inline"><input type="checkbox" data-path="${c}.dolozka" data-rr ${s.dolozka ? 'checked' : ''}> Listina má doložku o splnění podmínek <span class="predpis">zákon o obcích § 41</span></label>
    ${s.druh === 'dotace' ? `<p class="dok-akce">${zverejneni ? `<span>Na úřední desce od ${fmt(zverejneni.vyveseno)}</span> <button class="btn" data-act="deska-otevrit" data-id="${zverejneni.id}">Otevřít úřední desku</button>` : `<button class="btn" data-act="sml-vp-vyvesit" data-id="${s.id}">Zapsat zveřejnění smlouvy na úřední desce dnes</button>`}</p>` : ''}
    <label>Poznámka<textarea data-path="${c}.poznamka" style="min-height:44px">${esc(s.poznamka)}</textarea></label>
    <div class="row"><label style="max-width:220px">Ukončena dne<input type="date" data-path="${c}.ukonceno" data-rr value="${esc(s.ukonceno)}"></label></div>
    <p class="dok-akce"><button class="btn" data-act="sml-dolozka-dok" data-id="${s.id}">Doložka podle § 41 (tisk)</button>
      ${s.spis && spisPodleId(s.spis) ? `<button class="btn" data-act="posta-otevrit" data-id="${s.spis}">Otevřít spis</button>` : ''}
      <button class="link" data-act="sml-smazat" data-id="${s.id}">Smazat záznam</button></p>
  </div>`;
}

function vMajetek() {
  const vse = db.majetek.zaznamy;
  const radek = (m) => {
    const i = vse.indexOf(m), c = `majetek.zaznamy.${i}`, otevreny = view.mid === m.id;
    const smlouvy = db.smlouvy.zaznamy.filter((s) => s.majetek === m.id && !s.ukonceno);
    return `<div class="dok ${otevreny ? `otevreny ${objeveni('maj-otevreny', m.id)}` : ''}" id="maj-${m.id}">
      <div class="dok-hd"><b>${esc(m.nazev || 'nemovitost bez názvu')}</b>${smlouvy.length ? `<span class="tag ok">${kolik(smlouvy.length, 'smlouva', 'smlouvy', 'smluv')}</span>` : ''}
        <span class="muted">${esc(majetekPopis({ ...m, nazev: '' }))}${m.vyuziti ? ' · ' + esc(m.vyuziti) : ''}</span>
        <button class="link" data-act="maj-upravit" data-id="${m.id}" style="margin-left:auto">${otevreny ? 'zavřít' : 'upravit'}</button></div>
      ${otevreny ? `<div class="row"><label style="flex:3">Název<input type="text" data-path="${c}.nazev" data-rr value="${esc(m.nazev)}" placeholder="například Louka za hřištěm"></label>
          <label style="flex:2">Druh<input type="text" data-path="${c}.druh" value="${esc(m.druh)}" list="dl-druhy-majetku" placeholder="druh pozemku nebo stavba"></label></div>
        <div class="row"><label>Parcelní číslo<input type="text" data-path="${c}.parcela" data-rr value="${esc(m.parcela)}"></label>
          <label style="flex:2">Katastrální území<input type="text" data-path="${c}.ku" data-rr value="${esc(m.ku)}"></label>
          <label>Výměra m²<input type="number" min="0" data-path="${c}.vymera" data-rr value="${m.vymera ?? ''}" class="siroke"></label>
          <label>List vlastnictví<input type="text" data-path="${c}.lv" value="${esc(m.lv)}"></label></div>
        <label>Využití<input type="text" data-path="${c}.vyuziti" data-rr value="${esc(m.vyuziti)}" placeholder="například pronajato jako zahrada, obecní les, hřiště"></label>
        <label>Poznámka<textarea data-path="${c}.poznamka" style="min-height:44px">${esc(m.poznamka)}</textarea></label>
        ${smlouvy.length ? `<p style="margin:10px 0 0">Platné smlouvy: ${smlouvy.map((s) => `<a href="#" data-act="sml-otevrit" data-id="${s.id}">${esc(smlNazev(s))}</a>`).join(', ')}</p>` : ''}
        <p class="dok-akce"><button class="btn" data-act="sml-nova" data-m="${m.id}">+ Smlouva k této nemovitosti</button>
          <button class="link" data-act="maj-smazat" data-id="${m.id}">Smazat záznam</button></p>` : ''}
    </div>`;
  };
  return `<div class="card ${objeveni('sml-pohled', view.sv)}">${vse.length ? vse.map(radek).join('') : '<p class="muted">Zatím žádná nemovitost. Zapište pozemky a stavby, které obec pronajímá, propachtovává nebo se kterými chce nakládat; údaje opište z katastru nemovitostí.</p>'}</div>
    <p class="muted">Seznam slouží smlouvám a záměrům. Úplnou evidenci majetku vede účetnictví a inventarizace.</p>
    <datalist id="dl-druhy-majetku">${['orná půda', 'trvalý travní porost', 'zahrada', 'lesní pozemek', 'ostatní plocha', 'zastavěná plocha a nádvoří', 'vodní plocha', 'budova', 'byt', 'nebytový prostor'].map((x) => `<option value="${x}">`).join('')}</datalist>`;
}

POHLEDY.smlouvy = () => {
  view.sv ??= 'platne';
  const vse = db.smlouvy.zaznamy;
  const razeni = (a, b) => (a.do || '9999').localeCompare(b.do || '9999') || smlNazev(a).localeCompare(smlNazev(b), 'cs');
  const platne = vse.filter((s) => !s.ukonceno).sort(razeni);
  const ukoncene = vse.filter((s) => s.ukonceno).sort((a, b) => b.ukonceno.localeCompare(a.ukonceno));
  const seznam = view.sv === 'platne' ? [...platne] : [...ukoncene];
  // prave upravovana smlouva zustane na miste, i kdyz zmenou data presla do druheho seznamu
  if (view.sv !== 'majetek' && view.sid && smlouva(view.sid) && !seznam.includes(smlouva(view.sid))) seznam.unshift(smlouva(view.sid));
  const rocne = (smer) => platne.filter((s) => s.uzavreno && (smer === 'vydaj') === (s.smer === 'vydaj')).reduce((a, s) => a + (+s.castka || 0) * (PERIODY_SMLUV[s.perioda || '']?.[1] ? 12 / PERIODY_SMLUV[s.perioda][1] : 0), 0);
  const t = (k, n) => `<button class="${view.sv === k ? 'on' : ''}" data-act="sml-pohled" data-p="${k}">${n}</button>`;
  return `<div class="between"><h1>Smlouvy a majetek</h1>
      <span><button class="btn" data-act="sml-prehled-dok">Přehled smluv (tisk)</button>
        ${view.sv === 'majetek' ? '<button class="btn primary" data-act="maj-novy" style="margin-left:10px">+ Nemovitost</button>' : '<button class="btn primary" data-act="sml-nova" style="margin-left:10px">+ Smlouva</button>'}</span></div>
    <div class="stats" style="margin-top:22px">
      <div><span>Platné smlouvy</span><b>${platne.length}</b><small>${kolik(platne.filter((s) => !s.uzavreno).length, 'v přípravě', 'v přípravě', 'v přípravě')}</small></div>
      <div><span>Končí do ${SML_KONEC_DNU} dnů</span><b>${platne.filter((s) => s.do && dniDo(s.do) <= SML_KONEC_DNU).length}</b><small>včetně smluv po době</small></div>
      <div><span>Opakované platby ročně</span><b>${kc(rocne('prijem'))}</b><small>příjem obce, výdaj ${kc(rocne('vydaj'))}</small></div>
    </div>
    <div class="between" style="margin-bottom:10px"><span class="prepinac">${t('platne', `Platné (${platne.length})`)}${t('ukoncene', `Ukončené (${ukoncene.length})`)}${t('majetek', `Majetek (${db.majetek.zaznamy.length})`)}</span></div>
    ${view.sv === 'majetek' ? vMajetek() : `<div class="card ${objeveni('sml-pohled', view.sv)}">${seznam.length ? seznam.map(vSmlouva).join('') : `<p class="muted">${view.sv === 'platne' ? 'Zatím žádná smlouva. Zapište nájmy, pachty, výpůjčky a další smlouvy, u kterých je potřeba hlídat konec, platby nebo záměr.' : 'Žádná ukončená smlouva.'}</p>`}</div>`}
    <p>${navodOdkaz('majetek-smlouvy', 'Právní opora: nakládání s majetkem obce')}</p>
    <p class="muted">Evidence je pomocná. Rozhodují podepsané listiny; obce bez rozšířené působnosti smlouvy v registru smluv neuveřejňují (zákon č. 340/2015 Sb. § 3 odst. 2 písm. k).</p>
    <datalist id="dl-strany">${[...new Set(vse.map((s) => s.strana).filter(Boolean))].map((x) => `<option value="${esc(x)}">`).join('')}</datalist>`;
};

// ---------- dokumenty k tisku ----------
function dokumentZamer(s) {
  const druh = DRUHY_SMLUV[s.druh] || DRUHY_SMLUV.jina, m = s.majetek && majetekPodleId(s.majetek), zamer = smlZamer(s);
  const nemovitost = m ? [m.druh ? `${m.druh}` : 'nemovitou věc', m.parcela && `parc. č. ${m.parcela}`, m.ku && `v katastrálním území ${m.ku}`, +m.vymera > 0 && `o výměře ${(+m.vymera).toLocaleString('cs-CZ')} m²`, m.lv && `zapsanou na listu vlastnictví č. ${m.lv}`].filter(Boolean).join(' ') : '........................................................';
  return zeSablony('zamer', { 'co obec zamýšlí': druh.sloveso || 'naložit s nemovitou věcí', nemovitost, předmět: s.predmet || null, doba: s.od || s.do ? `${s.od ? `od ${fmt(s.od)} ` : ''}${s.do ? `do ${fmt(s.do)}` : 'na dobu neurčitou'}` : null,
    'e-mailem': db.obec.email ? ` nebo e-mailem na ${db.obec.email}` : '', 'místo a datum': { text: vObciDne(zamer?.vyveseno ? fmt(zamer.vyveseno) : undefined) },
    'vyvěšeno': zamer?.vyveseno ? fmt(zamer.vyveseno) : TECKY, sejmuto: zamer?.sejmuto ? fmt(zamer.sejmuto) : TECKY });
}
function dokumentDolozka(s) {
  const zamer = smlZamer(s);
  const u = s.usneseni && db.zasedani.flatMap((z) => usneseniZasedani(z)).find((x) => x.b.id === s.usneseni);
  return zeSablony('dolozka', { smlouva: smlNazev(s), 'druhá strana': s.strana ? ` (druhá strana: ${s.strana})` : '',
    'záměr zveřejněn': !s.zamerTreba ? null : zamer ? `od ${fmt(zamer.vyveseno)} do ${zamer.sejmuto ? fmt(zamer.sejmuto) : TECKY}` : `od ${TECKY} do ${TECKY}`,
    'schváleno': u ? `usnesením zastupitelstva obce č. ${u.cislo} ze dne ${fmt(u.z.datum)}` : s.schvaleno ? `dne ${fmt(s.schvaleno)}` : TECKY_DLOUHE });
}
function dokumentPrehledSmluv() {
  const platne = db.smlouvy.zaznamy.filter((s) => !s.ukonceno).sort((a, b) => smlNazev(a).localeCompare(smlNazev(b), 'cs'));
  return `<h1>Přehled platných smluv</h1>
    <p class="center">stav ke dni ${fmt(dnes())}</p>
    ${platne.length ? `<table class="doc-table" border="1" cellspacing="0" cellpadding="3" width="100%" style="font-size:9pt">
      <tr><th>Č.</th><th>Smlouva</th><th>Druhá strana</th><th>Předmět</th><th>Uzavřena</th><th>Platí do</th><th>Částka</th><th>Schváleno</th></tr>
      ${platne.map((s) => `<tr><td>${esc(s.cislo)}</td><td>${esc(smlNazev(s))}</td><td>${esc(s.strana)}</td><td>${esc(smlPredmet(s))}</td>
        <td>${s.uzavreno ? fmt(s.uzavreno) : 'v přípravě'}</td><td>${s.do ? fmt(s.do) : 'neurčitá'}</td>
        <td align="right">${s.castka ? `${kc(+s.castka)} ${PERIODY_SMLUV[s.perioda || '']?.[0] || ''}` : ''}</td><td>${s.schvaleno ? fmt(s.schvaleno) : ''}</td></tr>`).join('')}</table>`
      : '<p>V evidenci není žádná platná smlouva.</p>'}`;
}

Object.assign(akce, {
  'sml-pohled': (d) => { view.sv = d.p; view.sid = null; view.mid = null; },
  'sml-upravit': (d) => { view.sid = view.sid === d.id ? null : d.id; },
  // z Prehledu, kalendare a evidence majetku
  'sml-otevrit': (d) => { const s = smlouva(d.id); view = { tab: 'smlouvy', sv: s && s.ukonceno ? 'ukoncene' : 'platne', sid: d.id, cilKarta: 'sml-' + d.id }; },
  'sml-nova': (d) => {
    // evidencni cislo navazuje na nejvyssi pouzite v roce (pocet smluv nestaci: po smazani by vzniklo cislo dvakrat)
    const r = new Date().getFullYear();
    const n = Math.max(0, ...db.smlouvy.zaznamy.map((s) => new RegExp(`^(\\d+)/${r}$`).exec(String(s.cislo || '').trim())).filter(Boolean).map((m) => +m[1])) + 1;
    const s = { id: uid(), cislo: `${n}/${r}`, nazev: '', druh: 'najem', strana: '', predmet: '', majetek: d.m || '', spis: '', uzavreno: '', od: '', do: '', vypoved: null, obnova: false,
      castka: null, perioda: '', smer: 'prijem', platba: '', zamerTreba: true, usneseni: '', schvaleno: '', dolozka: false, poznamka: '', ukonceno: '' };
    db.smlouvy.zaznamy.push(s);
    view = { tab: 'smlouvy', sv: 'platne', sid: s.id, cilKarta: 'sml-' + s.id };
    ulozit();
  },
  'sml-smazat': (d) => {
    const s = smlouva(d.id);
    if (!confirm(`Smazat záznam o smlouvě „${smlNazev(s)}“? Záznamy na úřední desce zůstanou.`)) return false;
    db.smlouvy.zaznamy.splice(db.smlouvy.zaznamy.indexOf(s), 1); view.sid = null; ulozit();
  },
  // po zaplaceni se splatnost posune o obdobi; u jednorazove platby se vymaze
  'sml-zaplaceno': (d) => {
    const s = smlouva(d.id), mesice = PERIODY_SMLUV[s.perioda || '']?.[1] || 0;
    const puvodni = s.platba;
    if (!confirm(`Zaznamenat ${s.smer === 'vydaj' ? 'zaplacení' : 'přijetí'} platby ${s.castka ? kc(s.castka) + ' ' : ''}(splatnost ${fmt(puvodni)})?`)) return false;
    s.historiePlateb ??= [];
    s.historiePlateb.push({ datum: dnes(), splatnost: puvodni, castka: +s.castka || 0 });
    const posledniDen = (iso) => new Date(+iso.slice(0, 4), +iso.slice(5, 7), 0).getDate();
    // Den splatnosti se pamatuje (s.platbaDen): splatnost 31. se v kratsim mesici posune na jeho konec a dalsi mesic se
    // vraci na 31., ne na 28. Plati jen dokud splatnost zustava na konci mesice; rucne zmeneny den ma prednost.
    const den = +s.platba.slice(8, 10), drive = +s.platbaDen || 0;
    const chteny = den === posledniDen(s.platba) && drive > den ? drive : den;
    let dalsi = mesice ? plusMesice(s.platba, mesice) : '';
    if (dalsi) dalsi = `${dalsi.slice(0, 8)}${pad(Math.min(chteny, posledniDen(dalsi)))}`;
    // smlouva, ktera se sama prodluzuje, plati i po datu konce: splatnost se nemaze
    s.platba = dalsi && (!s.do || dalsi <= s.do || s.obnova) ? dalsi : '';
    if (s.platba) s.platbaDen = chteny; else delete s.platbaDen;
    ulozit();
  },
  'sml-zamer-vyvesit': (d) => {
    const s = smlouva(d.id), druh = DRUHY_SMLUV[s.druh] || DRUHY_SMLUV.jina;
    deskaVyvesit({ druh: 'zamer', nazev: `Záměr ${druh.sloveso || 'nakládat s nemovitou věcí'}: ${smlPredmet(s) || smlNazev(s)}`.slice(0, 160), zdroj: 'smlouva:' + s.id, spis: s.spis || '' });
    ulozit();
  },
  'sml-vp-vyvesit': (d) => {
    const s = smlouva(d.id);
    deskaVyvesit({ druh: 'vp-smlouva', nazev: `Veřejnoprávní smlouva o dotaci: ${s.strana || smlNazev(s)}`, zdroj: 'smlouva-vp:' + s.id, spis: s.spis || '', vyveseno: dnes() });
    ulozit();
  },
  'sml-zamer-dok': (d) => { otevritDokument({ nazev: `Zamer-${dnes()}`, sablona: 'zamer', vytvor: () => dokumentZamer(smlouva(d.id)), deska: true, pozn: 'Doplňte lhůtu pro nabídky. Nemovitost musí být označena údaji z katastru platnými ke dni zveřejnění.' }); return 'nahoru'; },
  'sml-dolozka-dok': (d) => { otevritDokument({ nazev: `Dolozka-${dnes()}`, sablona: 'dolozka', vytvor: () => dokumentDolozka(smlouva(d.id)), pozn: 'Doložku lze vytisknout zvlášť a připojit k listině, nebo její text převzít přímo do smlouvy.' }); return 'nahoru'; },
  'sml-prehled-dok': () => { otevritDokument({ nazev: `Prehled-smluv-${dnes()}`, html: dokumentPrehledSmluv(), sirka: true, pozn: 'Tiskne se na šířku.' }); return 'nahoru'; },
  'maj-upravit': (d) => { view.mid = view.mid === d.id ? null : d.id; },
  'maj-novy': () => {
    const m = { id: uid(), nazev: '', druh: '', parcela: '', ku: db.majetek.zaznamy.at(-1)?.ku || '', vymera: null, lv: db.majetek.zaznamy.at(-1)?.lv || '', vyuziti: '', poznamka: '' };
    db.majetek.zaznamy.push(m); view.sv = 'majetek'; view.mid = m.id; view.cilKarta = 'maj-' + m.id; ulozit();
  },
  'maj-smazat': (d) => {
    const m = majetekPodleId(d.id), n = db.smlouvy.zaznamy.filter((s) => s.majetek === m.id).length;
    if (!confirm(`Smazat nemovitost „${m.nazev || 'bez názvu'}“ z evidence?${n ? ` Je uvedena u ${kolik(n, 'smlouvy', 'smluv', 'smluv')}; ve smlouvách zůstane jen text předmětu.` : ''}`)) return false;
    for (const s of db.smlouvy.zaznamy) if (s.majetek === m.id) s.majetek = '';
    db.majetek.zaznamy.splice(db.majetek.zaznamy.indexOf(m), 1); view.mid = null; ulozit();
  },
});
document.addEventListener('change', (e) => {
  const ds = e.target.dataset || {};
  // zmena druhu predvyplni, zda je potreba zamer
  if (ds.smlDruh) { const s = smlouva(ds.smlDruh); s.zamerTreba = !!(DRUHY_SMLUV[s.druh] || {}).zamer; ulozit(); }
  // vyber usneseni doplni den rozhodnuti podle zasedani
  if (ds.smlUsneseni) {
    const s = smlouva(ds.smlUsneseni), z = db.zasedani.find((x) => podbodyZasedani(x).some((p) => p.b.id === s.usneseni));
    if (z?.datum) { s.schvaleno = z.datum; ulozit(); }
  }
});
