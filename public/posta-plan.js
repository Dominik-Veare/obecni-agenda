// Spisovy a skartacni plan: znaky, skartacni znaky, lhuty a vysvetlivky, co kam zaradit.
// Jde o pracovni navrh pro malou obec. Zavazny je spisovy rad obce; plan lze v aplikaci upravit.
const SKART_ZNAKY = {
  A: 'archiv – po uplynutí lhůty se nabídne státnímu okresnímu archivu k trvalému uložení',
  S: 'stoupa – po uplynutí lhůty se ve skartačním řízení navrhne ke zničení',
  V: 'výběr – po uplynutí lhůty se posoudí a rozdělí na archiválie a dokumenty ke zničení',
};

// [znak, nazev, skartacni znak, lhuta v letech, vysvetlivka]
const VYCHOZI_PLAN = [
  ['1.1', 'Zápisy a usnesení zastupitelstva', 'A', 10, 'Zápisy ze zasedání, přijatá usnesení, prezenční listiny. Základní doklad o činnosti obce.'],
  ['1.2', 'Podklady a pozvánky k zasedáním', 'S', 5, 'Pozvánky, návrhy programu a pracovní podklady, které nejsou přílohou zápisu.'],
  ['1.3', 'Obecně závazné vyhlášky a nařízení', 'A', 10, 'Vyhlášky obce včetně podkladů a dokladu o vyhlášení. Lhůta běží od zrušení vyhlášky.'],
  ['1.4', 'Vnitřní předpisy a směrnice', 'A', 10, 'Jednací řád, spisový řád, směrnice k účetnictví, inventarizaci, zakázkám. Lhůta běží od zrušení předpisu.'],
  ['1.5', 'Výbory zastupitelstva', 'A', 10, 'Zápisy finančního a kontrolního výboru, zápisy o provedených kontrolách.'],
  ['1.6', 'Kronika obce', 'A', 10, 'Kronika a podklady k ní, fotodokumentace obce.'],
  ['1.7', 'Volby a referenda', 'S', 5, 'Organizace voleb v obci, jmenování komisí, výpisy ze seznamu voličů. Výsledky uchovává statistický úřad.'],
  ['1.8', 'Odměny a záležitosti členů zastupitelstva', 'S', 10, 'Rozhodnutí o odměnách, podklady ke střetu zájmů, rezignace a nástupy náhradníků.'],
  ['2.1', 'Rozpočet a rozpočtová opatření', 'A', 10, 'Schválený rozpočet, střednědobý výhled, rozpočtová opatření, pravidla provizoria.'],
  ['2.2', 'Závěrečný účet a přezkoumání hospodaření', 'A', 10, 'Závěrečný účet, zpráva o výsledku přezkoumání, opatření k nápravě.'],
  ['2.3', 'Účetní závěrka', 'A', 10, 'Roční účetní závěrka a protokol o jejím schválení. Zákon o účetnictví ukládá uchovat ji 10 let.'],
  ['2.4', 'Účetní doklady a účetní knihy', 'S', 5, 'Faktury, pokladní doklady, bankovní výpisy, deník, hlavní kniha. Zákon o účetnictví ukládá 5 let.'],
  ['2.5', 'Inventarizace majetku', 'S', 5, 'Plán inventur, inventurní soupisy, inventarizační zpráva.'],
  ['2.6', 'Mzdové listy', 'S', 30, 'Mzdové listy a evidence pro důchodové pojištění. Uchovávají se 30 let, u poživatelů starobního důchodu 10 let.'],
  ['2.7', 'Ostatní mzdová a personální agenda', 'S', 10, 'Dohody o provedení práce a pracovní činnosti, výplatní listiny, pracovní smlouvy po skončení poměru.'],
  ['2.8', 'Dotace', 'V', 10, 'Žádosti, rozhodnutí, smlouvy a vyúčtování dotací. Lhůta běží od konce udržitelnosti projektu; podmínky dotace mohou určit delší.'],
  ['2.9', 'Místní poplatky', 'S', 10, 'Ohlášení poplatníků, evidence plateb, platební výměry, upomínky (odpady, psi).'],
  ['3.1', 'Nabytí a převody nemovitostí', 'A', 10, 'Kupní, směnné a darovací smlouvy, věcná břemena, listy vlastnictví. Lhůta běží od pozbytí majetku.'],
  ['3.2', 'Nájemní a pachtovní smlouvy', 'V', 5, 'Pronájmy obecních pozemků, bytů a nebytových prostor. Lhůta běží od skončení smlouvy.'],
  ['3.3', 'Ostatní smlouvy', 'S', 10, 'Smlouvy na dodávky a služby (energie, svoz odpadu, údržba). Lhůta běží od skončení smlouvy.'],
  ['3.4', 'Veřejné zakázky', 'S', 10, 'Dokumentace zadávacích řízení a poptávek, nabídky, rozhodnutí o výběru.'],
  ['3.5', 'Investiční akce a projektová dokumentace', 'V', 10, 'Stavby a rekonstrukce obecního majetku, projekty, kolaudace, předávací protokoly.'],
  ['3.6', 'Správa a údržba majetku', 'S', 5, 'Opravy, revize, pojištění, provoz budov a techniky.'],
  ['4.1', 'Evidence obyvatel', 'V', 10, 'Hlášení trvalého pobytu, rušení údaje o pobytu, potvrzení. Lhůtu ověřte podle spisového řádu obce.'],
  ['4.2', 'Stížnosti, podněty a petice', 'V', 5, 'Podání občanů a jejich vyřízení.'],
  ['4.3', 'Žádosti o informace', 'S', 5, 'Žádosti podle zákona č. 106/1999 Sb., odpovědi, rozhodnutí o odmítnutí, výroční zprávy.'],
  ['4.4', 'Ověřování a Czech POINT', 'S', 10, 'Ověřovací knihy pro legalizaci a vidimaci, evidence výstupů Czech POINT.'],
  ['4.5', 'Úřední deska', 'S', 5, 'Evidence vyvěšených dokumentů, potvrzení o vyvěšení a sejmutí pro jiné úřady.'],
  ['4.6', 'Vyjádření a stanoviska obce', 'V', 5, 'Vyjádření ke stavebním a územním řízením, účast obce v řízeních jiných úřadů.'],
  ['4.7', 'Územní plán', 'A', 10, 'Územní plán obce, jeho změny a podklady k pořízení.'],
  ['5.1', 'Odpadové hospodářství', 'S', 5, 'Evidence a hlášení o odpadech, harmonogramy svozu, komunikace se svozovou firmou.'],
  ['5.2', 'Životní prostředí a zeleň', 'V', 5, 'Kácení dřevin, ochrana přírody, vodní hospodářství.'],
  ['5.3', 'Komunikace, osvětlení, vodovod a kanalizace', 'S', 5, 'Provoz a běžná údržba veřejné infrastruktury, zimní údržba, zvláštní užívání komunikací.'],
  ['5.4', 'Pohřebnictví', 'A', 10, 'Evidence hrobových míst a řád pohřebiště. Smlouvy o nájmu hrobového místa lze vyřadit 5 let po skončení.'],
  ['5.5', 'Požární ochrana a krizové řízení', 'V', 5, 'Jednotka dobrovolných hasičů, požární řád, povodňový a krizový plán.'],
  ['5.6', 'Kultura, spolky a akce obce', 'V', 5, 'Podpora spolků, obecní akce, knihovna, dary a jubilea.'],
  ['6.1', 'Běžná korespondence', 'S', 3, 'Pozvánky, nabídky, informativní sdělení a oběžníky bez dalšího významu.'],
  ['6.2', 'Spisová služba', 'A', 10, 'Podací deníky, spisový plán, skartační návrhy a protokoly.'],
  ['6.3', 'Vnější kontroly', 'V', 10, 'Protokoly z kontrol kraje, finančního úřadu, inspekcí a dalších orgánů.'],
  ['6.4', 'Bezpečnost práce a školení', 'S', 5, 'Školení, záznamy o úrazech, dokumentace BOZP.'],
].map(([znak, nazev, skart, lhuta, popis]) => ({ znak, nazev, skart, lhuta, popis }));

const SKUPINY_PLANU = { 1: 'Samospráva a řízení obce', 2: 'Hospodaření a finance', 3: 'Majetek a smlouvy', 4: 'Občané a správní agenda', 5: 'Životní prostředí a veřejné služby', 6: 'Ostatní' };
const polozkaPlanu = (znak) => db.posta.plan.find((p) => p.znak === znak);
// spis zalozeny z jine agendy obce (poplatky, inventarizace, vybory) rovnou s vecnou skupinou a skartacnim rezimem
function novyVlastniSpis(vec, znak, pole = {}) {
  const pl = polozkaPlanu(znak);
  return novySpis({ smer: 'vlastni', vec, spisZnak: pl ? pl.znak : '', skart: pl ? `${pl.skart}/${pl.lhuta}` : '', ...pole });
}
const serazenyPlan = () => db.posta.plan.map((p, i) => ({ p, i })).sort((a, b) => a.p.znak.localeCompare(b.p.znak, 'cs', { numeric: true }));

// Spisovy znak podle druhu podani a slov ve veci/dokumentech spisu; null, kdyz slova nic nerikaji.
function znakPodleSlov(z) {
  if (!z || !Array.isArray(db.posta.plan) || !db.posta.plan.length) return null;
  const najdi = (znak) => polozkaPlanu(znak);
  if (z.druh === 'info106' && najdi('4.3')) return najdi('4.3');
  if ((z.druh === 'stiznost' || z.druh === 'petice') && najdi('4.2')) return najdi('4.2');
  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const text = norm([z.vec, z.odesilatel, z.adresat, z.poznamka, ...(z.dokumenty || []).map((d) => `${d.popis || ''} ${d.kdo || ''}`)].join(' '));
  const pravidla = [
    ['4.3', /106\/1999|zadost o informac|poskytnuti informac/],
    ['4.2', /stiznost|petic|podnet obcan/],
    ['4.5', /uredni desk|vyvesen|sejmut|verejna vyhlask|drazebni vyhlask/],
    ['4.6', /stavebni|uzemni rizeni|stanovisk|vyjadreni obce|kolaudac/],
    ['4.1', /trvaly pobyt|ohlasovn|evidence obyvatel/],
    ['4.4', /czech\s*point|legalizac|vidimac|overovani/],
    ['2.1', /rozpoc|rozpoctov.*opatren|strednedoby vyhled/],
    ['2.2', /zaverecny ucet|prezkoumani hospodareni/],
    ['2.4', /faktur|ucetni doklad|vypis z uctu|uhrad/],
    ['2.8', /dotac|grant|vyuctovani dotac/],
    ['2.9', /poplat(ek|k|nik)|\bps[auy]\b/],
    ['3.1', /kupni smlouv|darovaci smlouv|smenna smlouv|vecne bremen|nemovitost|pozemk/],
    ['3.2', /najem|pacht|pronajem/],
    ['3.4', /verejna zakazk|zadavaci|poptavk/],
    ['3.3', /smlouv|dodatek|objednavk/],
    ['1.1', /zapis ze zasedani|usneseni zastupitelstv/],
    ['1.2', /pozvank.*zasedani|podklady.*zasedani/],
    ['1.3', /obecne zavazn.*vyhlask|narizeni obce/],
    ['1.7', /volb|referend|volebni/],
    ['1.8', /odmen.*zastupitel|stret zajm/],
    ['5.1', /odpad/],
    ['5.2', /kaceni drevin|zivotni prostredi|strom/],
    ['5.3', /komunikac|osvetleni|vodovod|kanalizac|silnic/],
    ['5.5', /hasic|pozarni|krizov|povodn/],
    ['6.3', /kontrol|inspekc|financni urad|kraj.*kontrol/],
  ];
  for (const [znak, re] of pravidla) {
    if (re.test(text) && najdi(znak)) return najdi(znak);
  }
  return null;
}
// totez, ale vzdy neco navrhne (bezna korespondence)
const navrhSpisovehoZnaku = (z) => (z && Array.isArray(db.posta.plan) && db.posta.plan.length ? znakPodleSlov(z) || polozkaPlanu('6.1') || db.posta.plan[0] : null);

function priradSpisovyZnak(z, znak) {
  const cisty = String(znak || '').trim();
  if (!cisty) return false;
  const p = polozkaPlanu(cisty);
  z.spisZnak = cisty;
  if (p) z.skart = `${p.skart}/${p.lhuta}`;
  zapisProtokol(z, `Zařazeno pod spisový znak ${z.spisZnak}${p ? ` (${p.nazev}, ${z.skart})` : ''}`);
  return true;
}

function moznostiPlanuOptions(vybrany) {
  const skupiny = {};
  for (const { p: x } of serazenyPlan()) (skupiny[SKUPINY_PLANU[x.znak.split('.')[0]] || 'Další'] ??= []).push(x);
  return Object.entries(skupiny).map(([s, pol]) => `<optgroup label="${esc(s)}">${pol.map((x) => `<option value="${esc(x.znak)}" ${x.znak === vybrany ? 'selected' : ''}>${esc(x.znak)} ${esc(x.nazev)} (${x.skart}/${x.lhuta})</option>`).join('')}</optgroup>`).join('');
}

const spoustecLhuty = (p) => {
  const m = p && /lhůta běží od\s+([^.;]+)/i.exec(p.popis || '');
  return m ? m[1].trim() : '';
};

// vyber znaku v detailu spisu a vysvetlivka k nemu
function vyberZPlanu(z) {
  const p = polozkaPlanu(z.spisZnak);
  const navrh = !z.spisZnak ? navrhSpisovehoZnaku(z) : null;
  let vyradit = '';
  const lhuta = +(String(z.skart || '').split('/')[1]);
  const spoustec = spoustecLhuty(p);
  if (spoustec) vyradit = ` Skartační lhůta neběží od vyřízení spisu, ale od ${esc(spoustec)}.`;
  else if (z.vyrizeno && lhuta) vyradit = ` Skartační lhůta uplyne koncem roku ${+z.vyrizeno.slice(0, 4) + lhuta}.`;
  return `<label>Zařadit podle spisového plánu<select data-act-change="plan-vyber">
      <option value="">${z.spisZnak && !p ? 'vlastní znak: ' + esc(z.spisZnak) : 'Vybrat…'}</option>
      ${moznostiPlanuOptions(z.spisZnak)}</select></label>
    ${navrh ? `<p class="muted" style="margin:6px 0 0">Návrh: <b>${esc(navrh.znak)} ${esc(navrh.nazev)}</b> (${navrh.skart}/${navrh.lhuta}) <button class="link" data-act="plan-pouzit-navrh" data-znak="${esc(navrh.znak)}">použít</button></p>` : ''}
    ${p ? `<p class="muted" style="margin:8px 0 0">${esc(p.popis)}<br><b>${p.skart}/${p.lhuta}</b>: ${SKART_ZNAKY[p.skart]}, lhůta ${kolik(+p.lhuta, 'rok', 'roky', 'let')}.${vyradit}</p>` : '<p class="muted" style="margin:8px 0 0">Výběrem se doplní spisový znak i skartační znak a lhůta.</p>'}`;
}

function vPlan() {
  const rows = serazenyPlan().map(({ p, i }) => `<tr>
    <td style="width:80px"><input type="text" data-path="posta.plan.${i}.znak" data-rr value="${esc(p.znak)}"></td>
    <td><input type="text" data-path="posta.plan.${i}.nazev" value="${esc(p.nazev)}" style="font-weight:600">
      <textarea data-path="posta.plan.${i}.popis" style="min-height:40px;margin-top:6px" placeholder="Vysvětlivka: co sem patří">${esc(p.popis)}</textarea></td>
    <td style="width:90px"><select data-path="posta.plan.${i}.skart">${Object.keys(SKART_ZNAKY).map((k) => `<option ${k === p.skart ? 'selected' : ''}>${k}</option>`).join('')}</select></td>
    <td style="width:90px"><input type="number" min="1" data-path="posta.plan.${i}.lhuta" value="${p.lhuta}"></td>
    <td><button class="link" data-act="plan-smazat" data-i="${i}">smazat</button></td></tr>`).join('');
  return `
    <div class="between">
      <div class="hd-levy"><h1>Spisy</h1>${prepinacSpisu()}<span class="rok-stitek" style="color:var(--red);font-size:18px;font-weight:500">spisový plán</span></div>
      <span class="hd-pravy"><button class="btn" data-act="plan-tisk">Tisk plánu</button><button class="btn primary" data-act="plan-pridat">+ Přidat znak</button></span>
    </div>
    <div class="card" style="margin-top:22px"><h2>Jak číst skartační znak a lhůtu</h2>
      <ul class="list">${Object.entries(SKART_ZNAKY).map(([k, v]) => `<li><span><b>${k}</b> – ${v}</span></li>`).join('')}
        <li><span>Číslo za lomítkem je lhůta v letech. Počítá se od 1. ledna roku následujícího po vyřízení a uzavření spisu, pokud u znaku není uvedeno jinak.</span></li></ul>
      <p class="muted">Plán je pracovní návrh pro malou obec. Závazný je spisový řád obce: pokud ho máte, přepište znaky a lhůty podle něj. Nic se nesmí zničit bez skartačního řízení a souhlasu Státního okresního archivu${esc(okresObce())}.</p>
    </div>
    <div class="card"><table><tr><th>Znak</th><th>Název a vysvětlivka</th><th>Skart. znak</th><th>Lhůta (roky)</th><th></th></tr>${rows}</table></div>`;
}

function dokumentPlan() {
  return `<h1>Spisový a skartační plán</h1><p class="center">stav ke dni ${fmt(dnes())}</p>
    <table class="doc-table" border="1" cellspacing="0" cellpadding="4" width="100%"><tr><th>Znak</th><th align="left">Název</th><th>Skart. znak / lhůta</th><th align="left">Co sem patří</th></tr>
    ${serazenyPlan().map(({ p }) => `<tr><td>${esc(p.znak)}</td><td>${esc(p.nazev)}</td><td align="center">${p.skart}/${p.lhuta}</td><td>${esc(p.popis)}</td></tr>`).join('')}</table>
    <p style="font-size:10pt">${Object.entries(SKART_ZNAKY).map(([k, v]) => `<b>${k}</b> – ${v}`).join('<br>')}</p>`;
}

Object.assign(akce, {
  // dalsi volne cislo ve skupine 7: o jedno vyssi nez nejvyssi pouzite (pocet znaku nestaci, po smazani by vznikl dvojity znak)
  'plan-pridat': () => { const cisla = db.posta.plan.map((p) => /^7\.(\d+)$/.exec(String(p.znak || '').trim())).filter(Boolean).map((m) => +m[1]); db.posta.plan.push({ znak: `7.${Math.max(0, ...cisla) + 1}`, nazev: '', skart: 'S', lhuta: 5, popis: '' }); ulozit(); },
  'plan-smazat': (d) => {
    const p = db.posta.plan[+d.i];
    if (!p) return false;
    const pocet = (db.posta.zaznamy || []).filter((z) => z.spisZnak === p.znak).length;
    const pozn = pocet ? `\n\nTento znak používá ${kolik(pocet, 'spis', 'spisy', 'spisů')}. Spisový znak u těchto spisů zůstane zachován jako vlastní znak.` : '';
    if (confirm(`Smazat znak ${p.znak} ${p.nazev}?${pozn}`)) { db.posta.plan.splice(+d.i, 1); ulozit(); }
  },
  'plan-tisk': () => { otevritDokument({ nazev: 'Spisovy-a-skartacni-plan', html: dokumentPlan() }); return 'nahoru'; },
});

document.addEventListener('change', (e) => {
  if (!e.target.dataset || e.target.dataset.actChange !== 'plan-vyber' || !e.target.value) return;
  const z = otevrenySpis(), p = polozkaPlanu(e.target.value);
  z.spisZnak = p.znak; z.skart = `${p.skart}/${p.lhuta}`;
  zapisProtokol(z, `Spis zařazen pod znak ${p.znak} ${p.nazev}, skartační režim ${p.skart}/${p.lhuta}`);
  ulozit(); render();
});
