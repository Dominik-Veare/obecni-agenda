// Detail zasedani: sest kroku jako navigace (kazdy ma jen svoje dokumenty a udaje), vlevo body programu, vpravo vybrany bod.
// Stav obrazovky: view.zasKrok (otevreny krok), view.bodId (vybrany bod), view.zasUdaje (upravit cislo, datum, misto).
const NAZVY_KROKU_ZASEDANI = ['Program', 'Pozvánka', 'Rozeslání', 'Jednání', 'Zápis', 'Zveřejnění'];

// krok, ktery je u zasedani prave na rade
function vychoziKrokZasedani(z) {
  if (z.probehlo) return z.zapisHotov && !z.zverejneno ? 5 : 4;
  if (z.datum && dniDo(z.datum) <= 0) return 3;
  const i = krokyZasedani(z).findIndex(([, hotovo]) => !hotovo);
  return i < 0 ? 3 : i;
}

function stavKrokuZasedani(z, i) {
  const deska = deskaPodleZdroje('zasedani:' + z.id)[0];
  const doDne = (posun) => (z.datum ? `do ${kratkyDen(plusDny(z.datum, posun))}` : 'zatím ne');
  if (i === 0) return kolik(z.body.length, 'bod', 'body', 'bodů');
  if (i === 1) return deska ? (deska.vyveseno ? `vyvěšená ${kratkyDen(deska.vyveseno)}` : 'na úřední desce') : z.probehlo ? 'není na desce' : doDne(-8);
  if (i === 2) { const r = posledniRozeslani(z); return !r ? 'neodesláno' : r.datum ? `odesláno ${kratkyDen(r.datum)}` : 'odesláno'; }
  if (i === 3) return z.probehlo ? `přítomno ${pritomniClenove(z).length} ${zCisla(pocetClenu(z))}` : z.datum ? kratkyDen(z.datum) : 'bez data';
  if (i === 4) return z.zapisHotov ? 'podepsaný' : doDne(LHUTA_ZAPISU);
  return z.zverejneno ? 'zveřejněno' : z.zapisHotov ? 'zbývá zveřejnit' : 'po podpisu zápisu';
}
const kratkyDen = (d) => `${+d.slice(8, 10)}. ${+d.slice(5, 7)}.`;

// znacka u bodu v levem seznamu: jak dopadlo hlasovani
function znackaBodu(z, bod) {
  const usn = bod.usneseni.filter((b) => b.navrh?.trim());
  if (!usn.length) return '';
  if (usn.some((b) => !hlasovalo(b))) return z.probehlo ? '<span class="tag warn">chybí hlasy</span>' : `<span class="tag plain">${kolik(usn.length, 'návrh', 'návrhy', 'návrhů')}</span>`;
  return usn.every((b) => schvaleno(b, z)) ? '<span class="tag ok">schváleno</span>' : '<span class="tag bad">nepřijato</span>';
}

function vUdajeZasedani(z, p) {
  return `<div class="card noprint ${objeveni('zas-udaje')}" id="zas-udaje">
      <div class="row">
        <label>Číslo<input type="text" data-path="${p}.cislo" data-rr value="${esc(z.cislo)}"></label>
        <label>Datum<input type="date" data-path="${p}.datum" data-rr value="${esc(z.datum)}"></label>
        <label>Začátek<input type="time" data-path="${p}.cas" value="${esc(z.cas)}"></label>
        <label>Konec<input type="time" data-path="${p}.konec" value="${esc(z.konec)}"></label>
        <label style="flex:3">Místo<input type="text" data-path="${p}.misto" value="${esc(z.misto)}"></label>
      </div>
      <label class="inline"><input type="checkbox" data-path="${p}.ustavujici" data-rr ${z.ustavujici ? 'checked' : ''}> Ustavující zasedání (číslování usnesení začíná znovu od 1)</label>
    </div>`;
}

function vUcastZasedani(z, p) {
  const usnasenischopne = pritomniClenove(z).length >= vetsina(z);
  return `<div>${slozeni(z).map((c) => `<label class="inline"><input type="checkbox" data-toggle="${p}.pritomni" value="${c.id}" ${z.pritomni.includes(c.id) ? 'checked' : ''}> ${esc(c.jmeno)}</label>`).join('')}</div>
      ${nepritomni(z).length ? `<p><span class="muted">Nepřítomní, zaškrtněte omluvené:</span><br>${nepritomni(z).map((c) => `<label class="inline"><input type="checkbox" data-toggle="${p}.omluveni" value="${c.id}" ${z.omluveni.includes(c.id) ? 'checked' : ''}> ${esc(c.jmeno)} omluven/a</label>`).join('')}</p>` : ''}
      <p class="muted">Přítomno ${pritomniClenove(z).length} ${zCisla(pocetClenu(z))} členů. ${usnasenischopne ? 'Zastupitelstvo je usnášeníschopné.' : '<span class="tag bad">není usnášeníschopné</span>'} K přijetí usnesení je potřeba aspoň ${vetsina(z)} hlasů pro.</p>
      ${slozeniRadek(z)}
      <label>Poznámka k občanům a hostům (do zápisu se nepíše, tam je „dle prezenční listiny“)<input type="text" data-path="${p}.hoste" value="${esc(z.hoste)}"></label>`;
}

function vPodpisyZasedani(z, p) {
  const volba = (path, val) => `<select data-path="${path}"><option value="">—</option>${slozeni(z).map((c) => `<option value="${c.id}" ${c.id === val ? 'selected' : ''}>${esc(c.jmeno)}</option>`).join('')}</select>`;
  const varovani = [];
  if (z.overovatel1 && z.overovatel1 === z.overovatel2) varovani.push('1. a 2. ověřovatel nemůže být tatáž osoba.');
  if (z.overovatel1 && !z.pritomni.includes(z.overovatel1)) varovani.push(`1. ověřovatel (${jmeno(z.overovatel1, z)}) není označen jako přítomný.`);
  if (z.overovatel2 && !z.pritomni.includes(z.overovatel2)) varovani.push(`2. ověřovatel (${jmeno(z.overovatel2, z)}) není označen jako přítomný.`);
  return `<div class="row">
        <label>Zapisovatel<input type="text" data-path="${p}.zapisovatel" list="dl-zastupitele-zas" value="${esc(z.zapisovatel)}"></label>
        <label>1. ověřovatel${volba(`${p}.overovatel1`, z.overovatel1)}</label>
        <label>2. ověřovatel${volba(`${p}.overovatel2`, z.overovatel2)}</label>
        <label>Zápis vyhotoven<input type="date" data-path="${p}.vyhotoveno" value="${esc(z.vyhotoveno)}"></label>
      </div>
      <datalist id="dl-zastupitele-zas">${slozeni(z).map((c) => `<option value="${esc(c.jmeno)}">`).join('')}</datalist>
      ${varovani.length ? `<p><span class="tag warn">${esc(varovani.join(' '))}</span></p>` : ''}
      <details ${z.soubory.length ? 'open' : ''}><summary>Podepsané dokumenty${z.soubory.length ? ` (${z.soubory.length})` : ''}</summary>
      ${z.soubory.length ? `<ul class="list">${z.soubory.map((n, i) => `<li><a href="#" data-act="zas-soubor" data-i="${i}">${esc(n)}</a><button class="link" data-act="zas-soubor-smazat" data-i="${i}">smazat</button></li>`).join('')}</ul>` : '<p class="muted">Zatím nic. Přiložte sken podepsané prezenční listiny a podepsaného zápisu.</p>'}
      <label style="max-width:460px">Přiložit sken<input type="file" class="zas-soubory" multiple style="margin-top:4px"></label></details>`;
}

// obsah otevreneho kroku: [nadpis a veta, tlacitka, dalsi obsah]
function obsahKroku(z, i, p) {
  const dok = (typ, text, hlavni) => `<button class="btn${hlavni ? ' primary' : ''}" data-act="dokument" data-typ="${typ}">${text}</button>`;
  const hotovo = (pole, text) => `<label class="inline zas-hotovo"><input type="checkbox" data-path="${p}.${pole}" data-rr ${z[pole] ? 'checked' : ''}> ${text}</label>`;
  if (i === 0) return ['Body se upravují níže. Pro přidávání a přesouvání více bodů najednou otevřete celý program.',
    '<button class="btn" data-act="program-otevrit" title="Přidání, odebrání a posouvání bodů, podbodů a usnesení">Upravit celý program</button>', ''];
  if (i === 1) return [z.datum ? `Vyvěsit nejpozději ${fmt(plusDny(z.datum, -8))}, aspoň 7 dní před zasedáním.` : 'Nejdřív doplňte datum zasedání.',
    dok('pozvanka', 'Otevřít pozvánku', true), deskaPozvankaRadek(z)];
  if (i === 2) {
    const posledni = posledniRozeslani(z), zAplikace = z.rozeslano?.some((r) => !r.mimo);
    return [`<label class="inline zas-hotovo"><input type="checkbox" id="roz-mimo" ${rozeslanoMimo(z) ? 'checked' : ''}> Rozesláno mimo aplikaci</label>
        <p class="muted" style="margin:4px 0 0">${posledni && !posledni.mimo ? `Naposledy ${fmt(posledni.datum)}: ${esc(posledni.komu.join(', '))}.` : posledni ? 'Pozvánku jste předali jinak než z aplikace.' : 'Pozvánku rozešlete odsud e-mailem nebo SMS. Pokud už odešla jinak, zaškrtněte to.'}</p>`,
      `<button class="btn${view.rozeslat || posledni ? '' : ' primary'}" data-act="rozeslat-otevrit">${view.rozeslat ? 'Zavřít rozeslání' : zAplikace ? 'Rozeslat znovu' : 'Rozeslat zastupitelům'}</button>`, vRozeslanoMimo(z, p)];
  }
  if (i === 3) return [hotovo('probehlo', 'Zasedání proběhlo'),
    `<button class="btn" data-act="scenar-otevrit" title="Podklad pro předsedajícího: co k bodům říct, rozprava, návrhy usnesení a hlasování">Scénář pro starostu</button>${dok('listina', 'Prezenční listina')}`, vUcastZasedani(z, p)];
  if (i === 4) return [`${hotovo('zapisHotov', 'Zápis je podepsán')}${z.datum && !z.zapisHotov ? ` <span class="muted">Pořídit do ${fmt(plusDny(z.datum, LHUTA_ZAPISU))}.</span>` : ''}`,
    `${aiTlacitko()}${aiKontrolaTlacitko(z)}${dok('usneseni', 'Výpis usnesení')}${dok('zapis', 'Zápis', true)}`, vPodpisyZasedani(z, p)];
  return [hotovo('zverejneno', 'Zveřejněno na webu'), `${dok('usneseni-web', 'Usnesení pro web')}${dok('zapis-web', 'Zápis pro web', true)}`, ''];
}

function vBodZasedani(z, p, bi) {
  const bod = z.body[bi], bp = `${p}.body.${bi}`, pritomno = pritomniClenove(z).length;
  const podbody = bod.usneseni.map((b, pi) => {
    const pp = `${bp}.usneseni.${pi}`;
    const maNavrh = !!b.navrh?.trim();
    const ukazUsn = maNavrh || view.otevreneUsn === b.id;
    return `
    <div class="podbod" id="u-${b.id}">
      <div class="bod-head"><span class="podbod-c">${bi + 1}.${pi + 1}</span><span class="tag ${maNavrh ? 'ok' : 'plain'}" style="white-space:nowrap">${maNavrh ? `usnesení č. ${cisloUsneseni(z, b)}` : 'podbod'}</span><input type="text" data-path="${pp}.nadpis" value="${esc(b.nadpis)}" placeholder="${ukazUsn ? 'Podnadpis usnesení (nepovinné), např. Volba starosty' : 'Název podbodu'}">
        <button class="btn" data-act="pod-nahoru" data-i="${bi}" data-j="${pi}" title="Posunout nahoru">↑</button>
        <button class="btn" data-act="pod-dolu" data-i="${bi}" data-j="${pi}" title="Posunout dolů">↓</button>
        <button class="link" data-act="pod-smazat" data-i="${bi}" data-j="${pi}">smazat</button></div>
      <label>Text (nepovinné) ${b.textPoznamky !== undefined ? `<button class="link" data-act="ai-vratit" data-cesta="${pp}" data-pole="text">vrátit moje poznámky</button>` : ''}${fmtLista(`${pp}.text`)}<textarea data-path="${pp}.text" data-fmt style="min-height:44px">${esc(b.text)}</textarea></label>
      ${ukazUsn ? `<label>Návrh usnesení ${maNavrh ? `č. ${cisloUsneseni(z, b)}` : '(nechte prázdné, pokud se nehlasuje)'}<textarea data-path="${pp}.navrh" data-rr>${esc(b.navrh)}</textarea></label>` : `<p class="noprint" style="margin:6px 0 0"><button class="link" data-act="pod-na-usneseni" data-i="${bi}" data-j="${pi}">+ Přidat návrh usnesení k tomuto podbodu</button></p>`}
      ${maNavrh ? `
      <div class="hlasovani">
        <label>Pro<input type="number" min="0" data-path="${pp}.pro" data-rr value="${b.pro ?? ''}"></label>
        <label>Proti<input type="number" min="0" data-path="${pp}.proti" data-rr value="${b.proti ?? ''}"></label>
        <label>Zdržel se<input type="number" min="0" data-path="${pp}.zdrzel" data-rr value="${b.zdrzel ?? ''}"></label>
        <button class="btn" data-act="vsichni-pro" data-i="${bi}" data-j="${pi}">Všichni přítomní pro</button>
        ${hlasovalo(b) ? (schvaleno(b, z) ? '<span class="tag ok">schváleno</span>' : '<span class="tag bad">nepřijato</span>') : '<span class="tag plain">nehlasováno</span>'}
        ${hlasovalo(b) && (b.pro || 0) + (b.proti || 0) + (b.zdrzel || 0) !== pritomno ? `<span class="tag warn">součet hlasů nesedí na ${kolik(pritomno, 'přítomného', 'přítomné', 'přítomných')}</span>` : ''}
      </div>
      <div class="row" style="margin-top:10px;align-items:flex-end">
        <label style="flex:3">Úkol z usnesení (nepovinné)<input type="text" data-path="${pp}.ukol" value="${esc(b.ukol)}"></label>
        <label>Kdo<input type="text" data-path="${pp}.ukolKomu" value="${esc(b.ukolKomu)}"></label>
        <label>Termín<input type="date" data-path="${pp}.ukolTermin" value="${esc(b.ukolTermin)}"></label>
        ${b.ukol?.trim() ? `<label class="inline" style="margin:0 0 9px;white-space:nowrap"><input type="checkbox" data-path="${pp}.splneno" data-rr ${b.splneno ? 'checked' : ''}> Splněno</label>` : ''}
      </div>` : ''}
    </div>`;
  }).join('');
  return `
  <section class="card bod" id="zas-bod">
    <div class="bod-head"><b>${bi + 1}.</b><input type="text" data-path="${bp}.nazev" value="${esc(bod.nazev)}" placeholder="Název bodu programu">
      <button class="btn" data-act="bod-nahoru" data-i="${bi}" title="Posunout nahoru">↑</button>
      <button class="btn" data-act="bod-dolu" data-i="${bi}" title="Posunout dolů">↓</button>
      <button class="link" data-act="bod-smazat" data-i="${bi}">smazat</button></div>
    <label>Průběh projednání bodu ${bod.rozpravaPoznamky !== undefined ? `<button class="link" data-act="ai-vratit" data-cesta="${bp}" data-pole="rozprava">vrátit moje poznámky</button>` : '<span class="muted">(stačí body, AI je může dopsat do vět)</span>'}${fmtLista(`${bp}.rozprava`)}<textarea data-path="${bp}.rozprava" data-fmt>${esc(bod.rozprava)}</textarea></label>
    <label class="inline" style="margin-top:6px" title="Při „Dopsat zápis s AI“ navrhne AI k tomuto bodu znění usnesení a porovná ho s dřívějšími usneseními."><input type="checkbox" data-path="${bp}.aiUsneseni" ${bod.aiUsneseni ? 'checked' : ''}> AI navrhne usnesení k tomuto bodu</label>
    ${podbody}
    <p class="noprint bod-pridat"><button class="btn" data-act="pod-pridat" data-i="${bi}">+ Podbod</button>
      <button class="btn" data-act="usn-pridat" data-i="${bi}" style="margin-left:6px">+ Usnesení</button>
      ${jeKontrolaUsneseni(bod) && !z.probehlo ? `<button class="btn" data-act="bod-ukoly" data-i="${bi}" title="Do průběhu bodu doplní úkoly z dřívějších usnesení, které ještě nejsou splněné">Doplnit otevřené úkoly (${otevreneUkoly(z).length})</button>` : ''}</p>
    ${(() => {
      const spisyBodu = typeof spisPodleId === 'function' ? (bod.spisy || []).map((sid) => spisPodleId(sid)).filter(Boolean) : [];
      const pocetPodkladu = (bod.prilohy || []).length + spisyBodu.length;
      return `<div class="bod-prilohy-blok noprint">
      <div class="between" style="flex-wrap:wrap;gap:6px">
        <span class="muted" style="font-size:13px"><b>Podklady k bodu</b> (dokumenty, skeny, fotky a související č. j.${pocetPodkladu ? ` · ${pocetPodkladu}` : ''})</span>
        <span style="display:inline-flex;gap:6px;align-items:center;flex-wrap:wrap">
          ${typeof moznostiSpisu === 'function' ? `<select class="bod-spis-select" data-i="${bi}" style="width:auto;max-width:260px;margin:0;padding:3px 8px;font-size:12.5px" aria-label="Připojit související číslo jednací"><option value="">+ Připojit č. j.…</option>${moznostiSpisu('', 42)}</select>` : ''}
          <label class="btn" style="margin:0;padding:3px 9px;font-size:12.5px;cursor:pointer">+ Přidat soubor<input type="file" class="bod-prilohy" data-i="${bi}" multiple accept=".png,.jpg,.jpeg,.gif,.webp,.pdf,.docx,.doc,.odt,.rtf,.txt,.md" style="display:none"></label>
        </span>
      </div>
      ${spisyBodu.length ? `<div class="bod-spisy-seznam" style="margin-top:6px;display:flex;flex-wrap:wrap;gap:6px 10px">${spisyBodu.map((sp) => `<span class="tag plain" style="display:inline-flex;align-items:center;gap:5px;font-size:12.5px"><a href="#" data-act="posta-otevrit" data-id="${esc(sp.id)}" style="text-decoration:none;color:inherit"><b>č. j. ${esc(cisloJednaci(sp))}</b>${sp.vec ? ` · ${esc(sp.vec.slice(0, 42))}` : ''}</a><button type="button" class="link" data-act="bod-spis-odebrat" data-i="${bi}" data-sp="${esc(sp.id)}" title="Odebrat vazbu na spis" style="padding:0 2px">×</button></span>`).join('')}</div>` : ''}
      ${(bod.prilohy || []).length ? `<div class="dok-soubory-seznam" style="margin-top:6px;display:flex;flex-wrap:wrap;gap:6px 12px">${bod.prilohy.map((n, pi) => `<span style="display:inline-flex;align-items:center;gap:4px;font-size:13px"><a href="#" data-act="bod-priloha" data-i="${bi}" data-p="${pi}">${esc(n)}</a><button type="button" class="link" data-act="bod-priloha-smazat" data-i="${bi}" data-p="${pi}" title="Smazat podklad" style="padding:0 2px">×</button></span>`).join('')}</div>` : ''}
    </div>`;
    })()}
  </section>`;
}

function vZasedaniDetail(z) {
  if (view.scenar) return vScenar(z);
  if (view.program) return vProgramEditor(z);
  const p = `zasedani.${db.zasedani.indexOf(z)}`;
  view.zasKrok ??= vychoziKrokZasedani(z);
  const krok = view.zasKrok, kroky = krokyZasedani(z);
  // skok na usneseni (hledani, kalendar, prehled usneseni) otevre jeho bod
  if (view.cil) { const b = z.body.find((x) => x.usneseni.some((u) => u.id === view.cil)); if (b) view.bodId = b.id; }
  const vybrany = Math.max(0, z.body.findIndex((b) => b.id === view.bodId));
  const [veta, tlacitka, obsah] = obsahKroku(z, krok, p);
  const kdy = z.datum ? datum(z.datum).toLocaleDateString('cs-CZ', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : 'datum zatím není';
  if (!z.datum) view.zasUdaje = true;   // po doplneni data zustane formular otevreny na cas a misto
  const udaje = view.zasUdaje;

  return `
    <p class="noprint zas-zpet"><button class="link" data-act="zpet">← Všechna zasedání</button></p>
    <div class="between"><div><h1>Zasedání č. ${esc(z.cislo)}/${rok(z.datum)}</h1>
      <p class="zas-kdy">${esc([kdy, z.cas, z.misto].filter(Boolean).join(', '))}${z.ustavujici ? ' <span class="tag plain">ustavující</span>' : ''}</p></div>
      <span class="noprint zas-akce">${navodOdkaz('zasedani', 'Právní opora')} ${z.datum ? `<button class="btn" data-act="zas-udaje" aria-expanded="${!!udaje}">${udaje ? 'Hotovo' : 'Upravit údaje'}</button>` : ''}</span></div>
    ${udaje ? vUdajeZasedani(z, p) : ''}
    <nav class="zas-kroky noprint" aria-label="Kroky zasedání">${NAZVY_KROKU_ZASEDANI.map((nazev, i) => `<button type="button" class="${i === krok ? 'on' : ''}${kroky[i][1] ? ' ok' : ''}" data-act="zas-krok" data-i="${i}" ${i === krok ? 'aria-current="step"' : ''}><b>${kroky[i][1] ? '<i aria-hidden="true">✓</i>' : ''}${nazev}</b><span>${stavKrokuZasedani(z, i)}</span></button>`).join('')}</nav>
    <section class="zas-krok" id="zas-krok"><div class="zas-krok-hlava"><div>${veta}</div><span class="noprint">${tlacitka}</span></div>${obsah ? `<div class="zas-krok-obsah">${obsah}</div>` : ''}</section>
    ${aiPracuje && view.tab === 'zasedani' ? vAiProgress(aiStav, aiHlaska) : (aiHlaska && view.tab === 'zasedani' ? `<p class="hlaska" style="margin-top:12px">${esc(aiHlaska)}</p>` : '')}
    ${vAiPanel(z)}
    ${krok === 4 ? vAiKontrola(z) : ''}
    ${view.rozeslat && krok === 2 ? vSmsRozeslani(z) + vRozeslani(z) : ''}
    <div class="zas-plocha">
      <section class="card zas-body"><h2>Body programu</h2>
        ${z.body.length ? `<ol>${z.body.map((b, i) => `<li><button type="button" class="${i === vybrany ? 'on' : ''}" data-act="zas-bod" data-id="${esc(b.id)}" ${i === vybrany ? 'aria-current="true"' : ''}><span>${i + 1}</span><b>${esc(b.nazev) || '<span class="muted">bez názvu</span>'}</b>${znackaBodu(z, b)}</button></li>`).join('')}</ol>` : '<p class="muted">Program je prázdný.</p>'}
        <button class="btn" data-act="bod-pridat">+ Přidat bod</button></section>
      ${z.body.length ? vBodZasedani(z, p, vybrany) : ''}
    </div>
    <p class="noprint"><button class="link" data-act="zasedani-smazat">Smazat celé zasedání</button></p>`;
}

Object.assign(akce, {
  'zas-krok': (d) => { view.zasKrok = +d.i; },
  'zas-bod': (d) => { view.bodId = d.id; },
  'zas-udaje': () => { view.zasUdaje = !view.zasUdaje; },
});
