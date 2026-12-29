// Mistni poplatky: predpisy, platby, doklady. Co urcuje vyhlaska obce (sazby, splatky, ulevy), je v poplatky-vyhlaska.js.
const kc = (n) => (n || 0).toLocaleString('cs-CZ') + ' Kč';
const denMesic = (md) => { const [m, d] = md.split('-'); return `${+d}. ${+m}.`; };

const osobPoplatnika = (p) => Math.max(1, Math.floor(+(p?.osob ?? 1)) || 1);

// Sazby i udaje poplatnika plati po rocich (poplatky-roky.js): kazdy vypocet proto bere sazbyPoplatku(r) a udajeRoku(p, r).
function predpis(p, r) {
  // dalsi poplatky se predepisuji jednotlive, plati i mimo roky, po ktere se poplatnikovi pocitaji odpady a psi
  const dalsi = {};
  for (const x of predpisyPoplatnika(p, r)) dalsi[x.druh] = (dalsi[x.druh] || 0) + (+x.castka || 0);
  const soucetDalsich = Object.values(dalsi).reduce((a, b) => a + b, 0);
  if (!platiVRoce(p, r)) return { odpady: 0, psi: 0, ...dalsi, celkem: soucetDalsich, osob: 0 };
  const n = sazbyPoplatku(r), u = udajeRoku(p, r);
  const mesicu = Math.min(12, Math.max(0, +(p.mesice?.[r] ?? 12) || 0));
  const osob = u.typ === 'nemovitost' ? 1 : osobPoplatnika(u);
  // § 10h zakona c. 565/1990 Sb.: snizeni o 1/12 za kazdy mesic bez poplatkove povinnosti; castka se nasobi poctem osob v nemovitosti
  const odpady = predpisOdpady(u, n.odpady, osob, mesicu), psi = predpisPsi(p, u, n.psi, r);
  return { odpady, psi, ...dalsi, celkem: odpady + psi + soucetDalsich, osob };
}
const platbyRoku = (p, r) => db.poplatky.platby.filter((x) => x.poplatnik === p.id && x.rok === r);
const zaplaceno = (p, r, druh) => platbyRoku(p, r).filter((x) => !druh || x.druh === druh).reduce((s, x) => s + (+x.castka || 0), 0);
const dluhDruhu = (p, r, druh) => Math.max(0, splatnoKeDni(p, r, druh) - zaplaceno(p, r, druh));
const poSplatnosti = (p, r) => KLICE_POPLATKU.reduce((a, druh) => a + dluhDruhu(p, r, druh), 0);
const maDokladOsvobozeni = (p, r, druh = 'odpady') => !!(druh === 'psi' ? p?.psiDokladOsvobozeni?.[r] : p?.dokladOsvobozeni?.[r]);
function stavPoplatnika(p, r) {
  const pr = predpis(p, r), zap = zaplaceno(p, r), u = udajeRoku(p, r);
  if (u.osvobozen && pr.odpady === 0 && !maDokladOsvobozeni(p, r)) {
    return pr.psi > zaplaceno(p, r, 'psi')
      ? '<span class="tag warn">chybí doklad · psi zbývají</span>'
      : '<span class="tag warn">osvobozen · chybí doklad</span>';
  }
  if (pr.celkem === 0) return u.osvobozen ? '<span class="tag ok">osvobozen (doloženo)</span>' : '<span class="tag plain">bez poplatku</span>';
  if (zap >= pr.celkem) return '<span class="tag ok">zaplaceno</span>';
  const dluh = poSplatnosti(p, r);
  if (dluh > 0) return `<span class="tag bad">po splatnosti ${kc(dluh)}</span>`;
  return zap > 0 ? '<span class="tag warn">částečně</span>' : '<span class="tag plain">čeká</span>';
}

function stavDruhu(p, r, druh) {
  const pr = predpis(p, r)[druh] || 0, zap = zaplaceno(p, r, druh), u = udajeRoku(p, r);
  if (druh === 'odpady' && u.osvobozen) {
    return maDokladOsvobozeni(p, r, 'odpady') ? '<span class="tag ok">osvobozen (doloženo)</span>' : '<span class="tag warn">osvobozen · chybí doklad</span>';
  }
  if (druh === 'psi' && u.psiOsvobozen) {
    return maDokladOsvobozeni(p, r, 'psi') ? '<span class="tag ok">osvobozen (doloženo)</span>' : '<span class="tag warn">osvobozen · chybí doklad</span>';
  }
  if (pr === 0) return '<span class="tag plain">bez poplatku</span>';
  if (zap >= pr) return '<span class="tag ok">zaplaceno</span>';
  const dluh = dluhDruhu(p, r, druh);
  if (dluh > 0) return `<span class="tag bad">po splatnosti ${kc(dluh)}</span>`;
  return zap > 0 ? '<span class="tag warn">částečně</span>' : '<span class="tag plain">čeká</span>';
}

// Ceska castka slovy pro prijmovy pokladni doklad (paragon), napr. 600 -> „sest set korun ceskych“.
function castkaSlovy(n) {
  const c = Math.floor(Math.abs(+n || 0));
  if (c === 0) return 'nula korun českých';
  const j = ['', 'jedna', 'dvě', 'tři', 'čtyři', 'pět', 'šest', 'sedm', 'osm', 'devět', 'deset', 'jedenáct', 'dvanáct', 'třináct', 'čtrnáct', 'patnáct', 'šestnáct', 'sedmnáct', 'osmnáct', 'devatenáct'];
  const d = ['', '', 'dvacet', 'třicet', 'čtyřicet', 'padesát', 'šedesát', 'sedmdesát', 'osmdesát', 'devadesát'];
  const s = ['', 'sto', 'dvě stě', 'tři sta', 'čtyři sta', 'pět set', 'šest set', 'sedm set', 'osm set', 'devět set'];
  const pod1000 = (x, muzsky) => {
    const out = [];
    if (x >= 100) { out.push(s[Math.floor(x / 100)]); x %= 100; }
    if (x >= 20) { out.push(d[Math.floor(x / 10)]); x %= 10; }
    if (x > 0) out.push(muzsky && x === 1 ? 'jeden' : muzsky && x === 2 ? 'dva' : j[x]);
    return out.join(' ');
  };
  const casti = [];
  const tis = Math.floor(c / 1000), zb = c % 1000;
  if (tis > 0) {
    if (tis === 1) casti.push('jeden tisíc');
    else if (tis >= 2 && tis <= 4) casti.push(`${pod1000(tis, true)} tisíce`);
    else casti.push(`${pod1000(tis, true)} tisíc`);
  }
  if (zb > 0) casti.push(pod1000(zb, false));
  const mena = c === 1 ? 'koruna česká' : c >= 2 && c <= 4 ? 'koruny české' : 'korun českých';
  return `${casti.join(' ')} ${mena}`;
}

function odpovidaHledaniPoplatnika(p, hledani) {
  if (!hledani) return true;
  const oz = typeof oznaceniNemovitosti === 'function' ? oznaceniNemovitosti(p) : '';
  const vs = typeof vsPoplatnika === 'function' ? vsPoplatnika(p) : '';
  return bezDiakritiky(`${p.jmeno || ''} ${p.adresa || ''} ${p.cp || ''} ${oz} ${vs} ${p.poznamka || ''}`).includes(hledani);
}

function vPoplatkyDokumenty(n) {
  return `<div class="card import ${objeveni('pop-dok-panel')}">
    <div class="between"><h2>Dokumenty k poplatkům</h2><button class="link" data-act="pop-panel" data-p="">zavřít</button></div>
    <label class="inline" style="margin-top:10px"><input type="checkbox" data-path="poplatky.oznameniQr" data-rr ${n.oznameniQr ? 'checked' : ''}> Do oznámení přidat QR kód pro platbu a informaci, ${vsDruh() === 'cp' ? 'že variabilním symbolem je číslo popisné domu' : 'jaký variabilní symbol použít'}</label>
    ${n.oznameniQr && !ibanUctu(ucetObce()) ? `<p class="hlaska" id="ozn-qr-chyba">${ucetObce() ? 'Číslo účtu obce není platné' : 'Číslo účtu obce není vyplněné'}, QR kód do oznámení nepůjde. Opravte ho v Sazbách a účtu nebo v Nastavení.</p>` : ''}
    <p style="margin-top:12px"><button class="btn" data-act="pop-dok" data-typ="oznameni">Oznámení pro občany na úřední desku</button>
      <button class="btn" data-act="pop-dok" data-typ="trideni">Kam s odpadem (pro web)</button>
      <button class="btn" data-act="pop-platebni" data-vse="1">Platební údaje s QR kódem pro dlužící domácnosti</button>
      <button class="btn" data-act="pop-upominka" data-vse="1">Upomínky / výzvy k úhradě</button>
      <button class="btn" data-act="pop-dok" data-typ="nedoplatky">Seznam nedoplatků</button>
      <button class="btn" data-act="pop-dok" data-typ="prehled">Přehled všech poplatníků</button>
      <button class="btn" data-act="pop-prohlaseni">Prohlášení o osvobození (platí jinde)</button></p>
  </div>`;
}

function vPoplatkySazby(jenPsi = false) {
  const r = view.rok;
  return `<div class="card import ${objeveni('pop-sazby-panel')}" id="pop-sazby">
    <div class="between"><h2>${jenPsi ? `Sazby poplatku ze psů, rok ${r}` : `Sazby, splatnost a účet obce, rok ${r}`}</h2><button class="link" data-act="pop-panel" data-p="">zavřít</button></div>
    <p class="muted" style="margin-top:6px">Vyplňte podle vyhlášky své obce. ${esc(platnostUseku(db.poplatky, r, 'historieSazeb'))} Dřívější roky se nezmění. Sazbu pro jiný rok zadáte po přepnutí roku nahoře.</p>
    ${db.poplatky.platby.some((x) => x.rok === r) ? `<p class="hlaska"><b>Za rok ${r} už jsou zapsané platby.</b> Nová sazba přepočítá i je. Pokud má platit až od roku ${r + 1}, přepněte nejdřív na rok ${r + 1}.</p>` : ''}
    ${jenPsi ? '' : vSazbyOdpady(r)}
    ${vSazbyPsi(r)}
    ${jenPsi ? '' : vSazbyDalsi()}
    <h3>Účet, portál a doklady</h3>
    <div class="row">
      <label>Číslo účtu obce<input type="text" data-path="obec.ucet" data-rr value="${esc(db.obec.ucet)}" placeholder="např. 123456789/0800"></label>
      <label style="max-width:260px">Poplatky se tu vedou od roku<input type="number" min="2000" max="2100" id="pop-od-roku" value="${db.poplatky.odRoku}"></label>
    </div>
    ${upozorneniUctu()}
    ${vNastaveniVs()}
    <div class="row">
      <label>Platební portál, název<input type="text" data-path="obec.platebniPortal.nazev" data-rr value="${esc(db.obec.platebniPortal.nazev)}" placeholder="např. Platební portál kraje"></label>
      <label>Platební portál, adresa stránky obce<input type="text" data-path="obec.platebniPortal.adresa" data-rr value="${esc(db.obec.platebniPortal.adresa)}" placeholder="https://"></label>
    </div>
    <label>Pokyny k platbě na portálu<textarea rows="3" data-path="obec.platebniPortal.pokyny" data-rr>${esc(db.obec.platebniPortal.pokyny)}</textarea></label>
    <p class="muted" style="margin-top:4px">Portál se uvádí v oznámení pro občany, v platebních údajích a v upomínkách. Bez adresy se neuvádí.</p>
    <div class="row" style="margin-top:8px;align-items:flex-end">
      <label style="max-width:260px">Poslední vydané č. dokladu v roce ${r}
        <input type="number" min="0" step="1" id="pop-posledni-doklad" value="${+(db.poplatky.posledniDoklad?.[String(r)] || 0)}">
      </label>
      <p style="margin:0 0 6px"><button type="button" class="btn" data-act="pop-srovnat-cisla">Srovnat číslování podle zapsaných plateb</button></p>
    </div>
    <p class="muted" style="margin-top:4px">Tentýž účet jako v Nastavení → Údaje obce. Nedoplatky se počítají až od roku ${db.poplatky.odRoku}.</p>
  </div>`;
}

// otevrena cast zalozky; kdo ji nevybral, zacne prvnim poplatkem, ktery obec vybira
function popModul() {
  if (['odpady', 'psi', 'dalsi', 'nedoplatky'].includes(view.popModul)) return view.popModul;
  const r = view.rok || letosPop();
  return !vybiraSe('odpady', r) ? (vybiraSe('psi', r) ? 'psi' : maDalsiPoplatky() ? 'dalsi' : 'odpady') : 'odpady';
}
function prepinacPopModulu() {
  const m = popModul(), r = view.rok || letosPop();
  return `<span class="prepinac">${[['odpady', 'Odpady', vybiraSe('odpady', r)], ['psi', 'Poplatek ze psů', vybiraSe('psi', r)], ['dalsi', 'Ostatní', maDalsiPoplatky()], ['nedoplatky', 'Nedoplatky', true]].filter(([k, , ma]) => ma || k === m)
    .map(([k, t]) => `<button type="button" class="${m === k ? 'on' : ''}" data-act="pop-modul" data-m="${k}">${t}</button>`).join('')}</span>`;
}

function vPoplatkyHlavicka(r, rezim = 'odpady') {
  const jePsi = rezim === 'psi';
  const aktivni = (p) => (view.popPanel === p ? ' aktivni' : '');
  return `<div class="between pop-hlavicka">
      <div class="hd-levy"><h1>Poplatky <span class="rok">${r}</span></h1>${prepinacPopModulu()}
        <span class="prepinac"><button type="button" data-act="pop-rok" data-o="-1">‹ ${r - 1}</button><button class="on" type="button" disabled>${r}</button><button type="button" data-act="pop-rok" data-o="1">${r + 1} ›</button></span></div>
      <span class="hd-pravy">
        <button type="button" class="btn${aktivni('sazby')}" data-act="pop-panel" data-p="sazby" aria-pressed="${view.popPanel === 'sazby'}">Sazby a účet</button>
        <button type="button" class="btn${aktivni('dokumenty')}" data-act="pop-panel" data-p="dokumenty" aria-pressed="${view.popPanel === 'dokumenty'}">Dokumenty</button>
        <button type="button" class="btn" data-act="vypis-otevrit">Výpis z banky</button>
        <button type="button" class="btn" data-act="imp-otevrit">Vložit seznam (ROB)</button>
        <button type="button" class="btn primary" data-act="${jePsi ? 'psi-pridat' : rezim === 'dalsi' ? 'pred-novy' : 'pop-pridat'}">${jePsi ? '+ Držitel psa' : rezim === 'dalsi' ? '+ Předepsat poplatek' : '+ Poplatník'}</button>
      </span>
    </div>`;
}

// kolik je z predpisu vybrano: castky a pruh
function ukazatelVybirani(pred, zap, popis, dluzi) {
  const zbyva = Math.max(0, pred - zap), pct = pred ? Math.min(100, Math.floor((zap / pred) * 100)) : 0;
  return `<section class="card pop-vybrano">
      <div class="between"><div><span>Vybráno</span><b>${kc(zap)}</b><small>${popis}</small></div>
        <div class="pop-zbyva"><span>Zbývá vybrat z ${kc(pred)}</span><b class="${zbyva ? '' : 'nula'}">${kc(zbyva)}</b><small>${dluzi}</small></div></div>
      <div class="pop-pruh" role="img" aria-label="Vybráno ${pct} % předpisu"><i style="width:${pct}%"></i></div>
    </section>`;
}

// platba primo v radku tabulky: tlacitko a po kliknuti formular pod radkem (view.popRadek = id:druh)
function akcePlatbyVRadku(p, r, druh) {
  if ((predpis(p, r)[druh] || 0) > zaplaceno(p, r, druh)) return `<button type="button" class="btn male" data-act="pop-radek" data-id="${p.id}" data-druh="${druh}" aria-expanded="${view.popRadek === `${p.id}:${druh}`}">Zapsat platbu</button>`;
  const posledni = platbyRoku(p, r).filter((x) => x.druh === druh).pop();
  return posledni ? `<button type="button" class="link" data-act="pop-potvrzeni" data-id="${posledni.id}">${posledni.zpusob === 'hotově' ? 'Paragon' : 'Potvrzení'}</button>` : '';
}
function formularPlatbyVRadku(p, r, druh, sloupcu) {
  const zbyva = predpis(p, r)[druh] - zaplaceno(p, r, druh);
  if (view.popRadek !== `${p.id}:${druh}` || zbyva <= 0) return '';
  return `<tr class="pop-radek-platba"><td colspan="${sloupcu}"><div class="${objeveni('pop-radek', view.popRadek)}">
      <label>Částka (Kč)<input type="number" min="1" id="pr-castka" value="${zbyva}"></label>
      <label>Datum<input type="date" id="pr-datum" value="${dnes()}"></label>
      <label>Způsob<select id="pr-zpusob"><option>hotově</option><option>převodem</option></select></label>
      <button type="button" class="btn primary" data-act="pop-radek-zapsat">Zapsat</button>
      <button type="button" class="btn" data-act="pop-radek-zapsat" data-paragon="1" title="Zapíše hotovostní platbu a rovnou otevře příjmový pokladní doklad k tisku">Zapsat a vytisknout paragon</button>
      <button type="button" class="link" data-act="pop-radek">zrušit</button></div></td></tr>`;
}

function vPoplatky() {
  const modul = popModul();
  if (modul === 'psi') return vPsi();
  if (modul === 'dalsi') return vDalsiPoplatky();
  if (modul === 'nedoplatky') return vNedoplatky();
  const n = db.poplatky;
  view.rok ??= new Date().getFullYear();
  const r = view.rok;
  const pohled = ['vse', 'obcane', 'chalupari', 'nemovitosti'].includes(view.popPohled) ? view.popPohled : 'vse';
  const filtrStav = ['vse', 'dluzi', 'zaplaceno', 'osvobozeno'].includes(view.popStav) ? view.popStav : 'vse';
  const hledani = bezDiakritiky(view.popHledat || '').trim();
  const vsichni = n.poplatnici.map((p, i) => ({ p, i })).filter(({ p }) => vEvidenciRoku(p, r) && (udajeRoku(p, r).typ !== 'zadny' || zaplaceno(p, r, 'odpady') > 0)).sort((a, b) => a.p.jmeno.localeCompare(b.p.jmeno, 'cs'));

  const odpovidaFiltru = (p) => {
    if (!odpovidaHledaniPoplatnika(p, hledani)) return false;
    const pr = predpis(p, r).odpady, z = zaplaceno(p, r, 'odpady');
    if (filtrStav === 'dluzi') return pr > z;
    if (filtrStav === 'zaplaceno') return pr > 0 && z >= pr;
    if (filtrStav === 'osvobozeno') return !!udajeRoku(p, r).osvobozen;
    return true;
  };

  const soucet = vsichni.reduce((s, { p }) => {
    const pr = predpis(p, r), zo = zaplaceno(p, r, 'odpady');
    if (udajeRoku(p, r).typ === 'nemovitost') {
      s.chalup += 1; s.predChal += pr.odpady; s.zapChal += zo; if (pr.odpady > zo) s.dluziChal += 1;
    } else {
      s.obcanu += 1; s.predObc += pr.odpady; s.zapObc += zo; if (pr.odpady > zo) s.dluziObc += 1;
    }
    s.predOdp += pr.odpady; s.zapOdp += zo; if (pr.odpady > zo) s.dluziOdp += 1;
    if (udajeRoku(p, r).osvobozen && !maDokladOsvobozeni(p, r)) s.chybiDoklad += 1;
    return s;
  }, { predOdp: 0, zapOdp: 0, dluziOdp: 0, obcanu: 0, predObc: 0, zapObc: 0, dluziObc: 0, chalup: 0, predChal: 0, zapChal: 0, dluziChal: 0, chybiDoklad: 0 });
  const vybrany = n.poplatnici.find((p) => p.id === view.pid);

  // Seskupeni podle nemovitosti / interniho bytu (19/1, 19/2 zvlast, ale obe s VS 19)
  const nemovitosti = (() => {
    const map = new Map();
    for (const { p } of vsichni) {
      if (!odpovidaHledaniPoplatnika(p, hledani)) continue;
      const vs = vsPoplatnika(p), ozn = oznaceniNemovitosti(p);
      const klic = ozn ? `ozn:${ozn}` : vs ? `vs:${vs}` : `adr:${bezDiakritiky(p.adresa || p.jmeno || p.id)}`;
      if (!map.has(klic)) map.set(klic, { vs, ozn, adresa: p.adresa || 'bez adresy', lide: [] });
      map.get(klic).lide.push(p);
    }
    return [...map.values()].sort((a, b) => {
      const na = parseInt(a.vs || '999999', 10), nb = parseInt(b.vs || '999999', 10);
      return na !== nb ? na - nb : (a.ozn || a.adresa).localeCompare(b.ozn || b.adresa, 'cs', { numeric: true });
    });
  })();

  let tabulkaHtml = '';
  if (pohled === 'nemovitosti') {
    const radky = nemovitosti.map((g) => {
      const odp = g.lide.reduce((s, p) => s + predpis(p, r).odpady, 0);
      const zap = g.lide.reduce((s, p) => s + zaplaceno(p, r, 'odpady'), 0);
      const zb = Math.max(0, odp - zap);
      const stav = odp === 0 ? '<span class="tag plain">bez poplatku</span>' : zap >= odp ? '<span class="tag ok">zaplaceno</span>' : zap > 0 ? '<span class="tag warn">částečně</span>' : '<span class="tag plain">čeká</span>';
      const vybr = g.lide.some((p) => p.id === view.pid);
      const titulek = g.ozn && g.vs && g.ozn !== g.vs ? `č. p. ${esc(g.ozn)} (VS ${esc(g.vs)})` : g.vs ? `č. p. / VS ${esc(g.vs)}` : esc(g.adresa);
      return `<tr class="click ${vybr ? 'vybrany' : ''}" data-act="pop-vybrat" data-id="${g.lide[0].id}">
        <td><b>${titulek}</b>${g.lide.length > 1 ? ` <span class="muted">· ${kolik(g.lide.length, 'plátce', 'plátci', 'plátců')}</span>` : ''}<br><span class="muted">${g.lide.map((p) => esc(p.jmeno || 'bez jména')).join(', ')}</span></td>
        <td class="num">${odp ? kc(odp) : '—'}</td><td class="num">${kc(zap)}</td><td class="num">${kc(zb)}</td><td>${stav}</td></tr>`;
    }).join('');
    tabulkaHtml = radky ? `<table><tr><th>Nemovitost / byt (VS)</th><th class="num">Odpady</th><th class="num">Zaplaceno</th><th class="num">Zbývá</th><th>Stav</th></tr>${radky}</table>` : '<p class="muted">Zatím nejsou evidovány žádné nemovitosti.</p>';
  } else {
    const seznam = vsichni.filter(({ p }) => (pohled === 'chalupari' ? udajeRoku(p, r).typ === 'nemovitost' : pohled === 'obcane' ? udajeRoku(p, r).typ !== 'nemovitost' : true) && odpovidaFiltru(p));
    const radky = seznam.map(({ p }) => {
      const prObj = predpis(p, r), u = udajeRoku(p, r), pr = prObj.odpady, z = zaplaceno(p, r, 'odpady'), vs = vsPoplatnika(p);
      return `<tr class="click ${p.id === view.pid ? 'vybrany' : ''}" data-act="pop-vybrat" data-id="${p.id}">
        <td>${esc(p.jmeno) || '<span class="muted">bez jména</span>'}<br><span class="muted">${esc(p.adresa)}${u.typ === 'nemovitost' ? ' · chalupář / bez TP' : prObj.osob > 1 ? ` · ${kolik(prObj.osob, 'osoba', 'osoby', 'osob')}` : ''}${u.osvobozen && u.duvod ? ` · ${esc(u.duvod)}` : ''}</span></td>
        <td>${vs ? esc(vs) : '—'}</td>
        <td class="num">${pr ? kc(pr) : '—'}</td><td class="num">${kc(z)}</td><td class="num">${kc(Math.max(0, pr - z))}</td><td>${stavDruhu(p, r, 'odpady')}</td><td class="num">${akcePlatbyVRadku(p, r, 'odpady')}</td></tr>${formularPlatbyVRadku(p, r, 'odpady', 7)}`;
    }).join('');
    tabulkaHtml = radky
      ? `<table><tr><th>Poplatník / majitel</th><th>VS</th><th class="num">Předpis</th><th class="num">Zaplaceno</th><th class="num">Zbývá</th><th>Stav</th><th></th></tr>${radky}</table>`
      : '<p class="muted">Zatím tu nikdo není. Přidejte poplatníka nebo vložte seznam z ROB tlačítkem nahoře.</p>';
  }

  const statPred = pohled === 'obcane' ? soucet.predObc : pohled === 'chalupari' ? soucet.predChal : soucet.predOdp;
  const statZap = pohled === 'obcane' ? soucet.zapObc : pohled === 'chalupari' ? soucet.zapChal : soucet.zapOdp;
  const statDluzi = pohled === 'obcane' ? soucet.dluziObc : pohled === 'chalupari' ? soucet.dluziChal : soucet.dluziOdp;
  const ozvStat = ozvPoplatku('odpady', r) ? ` · OZV č. ${esc(ozvPoplatku('odpady', r))}` : '';
  const statPopis = pohled === 'obcane' ? `${kolik(soucet.obcanu, 'občan', 'občané', 'občanů')}${ozvStat}`
    : pohled === 'chalupari' ? `${kolik(soucet.chalup, 'objekt', 'objekty', 'objektů')} bez trvalého pobytu${jeOdkladani(r) ? '' : ` · ${kc(sazbyPoplatku(r).odpady.sazba)}/rok`}`
    : pohled === 'nemovitosti' ? `${kolik(nemovitosti.length, 'nemovitost / byt', 'nemovitosti / byty', 'nemovitostí / bytů')}`
    : `${kolik(soucet.obcanu, 'občan', 'občané', 'občanů')} · ${kolik(soucet.chalup, 'chalupář', 'chalupáři', 'chalupářů')}${ozvStat}`;

  const pp = (k, t) => `<button type="button" class="${pohled === k ? 'on' : ''}" data-act="pop-pohled" data-p="${k}">${t}</button>`;
  const fs = (k, t) => `<button type="button" class="${filtrStav === k ? 'on' : ''}" data-act="pop-stav" data-s="${k}">${t}</button>`;

  return `
    ${vPoplatkyHlavicka(r, 'odpady')}
    ${vChybiVSazbach(r)}
    ${view.popPanel === 'sazby' ? vPoplatkySazby() : ''}
    ${view.popPanel === 'dokumenty' ? vPoplatkyDokumenty(n) : ''}
    ${view.imp ? vImport() : ''}
    ${view.vypis ? vVypis() : ''}
    ${view.vypisHotovo ? `<p class="hlaska" id="vyp-hotovo" style="margin-top:16px">${esc(view.vypisHotovo)}</p>` : ''}
    ${view.impHotovo ? `<p class="hlaska" style="margin-top:16px">${esc(view.impHotovo)}</p>` : ''}
    ${soucet.chybiDoklad ? `<p class="hlaska" style="margin-top:14px"><b>Osvobození bez dokladu:</b> ${kolik(soucet.chybiDoklad, 'osvobozený občan nemá', 'osvobození občané nemají', 'osvobozených občanů nemá')} pro rok ${r} doložené potvrzení / prohlášení.</p>` : ''}
    ${ukazatelVybirani(statPred, statZap, statPopis, `${kolik(statDluzi, 'poplatník nemá', 'poplatníci nemají', 'poplatníků nemá')} doplaceno`)}
    <div class="kal-wrap">
      <div>
        <div class="card">
          <div class="between" style="margin-bottom:10px">
            <span class="prepinac">${pp('vse', 'Vše')}${pp('obcane', `Občané (${soucet.obcanu})`)}${pp('chalupari', `Chalupáři (${soucet.chalup})`)}${pp('nemovitosti', 'Podle č. p. / bytů')}</span>
          </div>
          <div class="between" style="margin-bottom:12px">
            <span class="prepinac">${fs('vse', 'Všichni')}${fs('dluzi', 'Nezaplaceno')}${fs('zaplaceno', 'Zaplaceno')}${fs('osvobozeno', 'Osvobozeni')}</span>
            <input type="text" id="pop-hledat" value="${esc(view.popHledat || '')}" placeholder="Hledat jméno, č. p. nebo byt (19/1)…" style="width:240px;margin:0">
          </div>
          ${tabulkaHtml}
        </div>
      </div>
      <aside class="panel ${objeveni('pop-detail', view.pid || '')}">${vybrany ? vPoplatnik(vybrany, r, 'odpady') : '<h2>Detail</h2><p class="muted" style="margin:14px 0">Kliknutím na poplatníka zobrazíte jeho údaje, spoluobyvatele na stejném č. p. a platby.</p>'}</aside>
    </div>`;
}

// Samostatna zalozka Poplatek ze psu.
function vPsi() {
  const n = db.poplatky;
  view.rok ??= new Date().getFullYear();
  const r = view.rok;
  const filtrStav = ['vse', 'dluzi', 'zaplaceno', 'osvobozeno'].includes(view.psiStav) ? view.psiStav : 'vse';
  const hledani = bezDiakritiky(view.psiHledat || '').trim();
  const drzitele = n.poplatnici.filter((p) => (platiVRoce(p, r) && (+udajeRoku(p, r).psi || 0) > 0) || zaplaceno(p, r, 'psi') > 0 || p.id === view.pid)
    .sort((a, b) => a.jmeno.localeCompare(b.jmeno, 'cs'));

  const soucet = drzitele.reduce((s, p) => {
    const pr = predpis(p, r).psi, z = zaplaceno(p, r, 'psi');
    s.psu += platiVRoce(p, r) ? +udajeRoku(p, r).psi || 0 : 0; s.pred += pr; s.zap += z; if (pr > z) s.dluzi += 1;
    if (udajeRoku(p, r).psiOsvobozen && !maDokladOsvobozeni(p, r, 'psi')) s.chybiDoklad += 1;
    return s;
  }, { psu: 0, pred: 0, zap: 0, dluzi: 0, chybiDoklad: 0 });

  const filtrovani = drzitele.filter((p) => {
    if (!odpovidaHledaniPoplatnika(p, hledani)) return false;
    const pr = predpis(p, r).psi, z = zaplaceno(p, r, 'psi');
    if (filtrStav === 'dluzi') return pr > z;
    if (filtrStav === 'zaplaceno') return pr > 0 && z >= pr;
    if (filtrStav === 'osvobozeno') return !!udajeRoku(p, r).psiOsvobozen;
    return true;
  });

  const vybrany = n.poplatnici.find((p) => p.id === view.pid);
  const radky = filtrovani.map((p) => {
    const u = udajeRoku(p, r), pr = predpis(p, r).psi, z = zaplaceno(p, r, 'psi'), zb = Math.max(0, pr - z);
    return `<tr class="click ${p.id === view.pid ? 'vybrany' : ''}" data-act="pop-vybrat" data-id="${p.id}">
      <td>${esc(p.jmeno) || '<span class="muted">bez jména</span>'}<br><span class="muted">${esc(p.adresa)}${u.psiOsvobozen ? ' · osvobozen' : ''}</span></td>
      <td>${esc(vsPoplatnika(p)) || '—'}</td>
      <td class="num">${+u.psi || 0}</td>
      <td class="num">${pr ? kc(pr) : '—'}</td><td class="num">${kc(z)}</td><td class="num">${kc(zb)}</td><td>${stavDruhu(p, r, 'psi')}</td><td class="num">${akcePlatbyVRadku(p, r, 'psi')}</td></tr>${formularPlatbyVRadku(p, r, 'psi', 8)}`;
  }).join('');

  const fs = (k, t) => `<button type="button" class="${filtrStav === k ? 'on' : ''}" data-act="psi-stav" data-s="${k}">${t}</button>`;
  return `
    ${vPoplatkyHlavicka(r, 'psi')}
    ${vChybiVSazbach(r)}
    ${view.popPanel === 'sazby' ? vPoplatkySazby(true) : ''}
    ${view.popPanel === 'dokumenty' ? vPoplatkyDokumenty(n) : ''}
    ${view.imp ? vImport() : ''}
    ${view.vypis ? vVypis() : ''}
    ${view.vypisHotovo ? `<p class="hlaska" id="vyp-hotovo" style="margin-top:16px">${esc(view.vypisHotovo)}</p>` : ''}
    ${view.impHotovo ? `<p class="hlaska" style="margin-top:16px">${esc(view.impHotovo)}</p>` : ''}
    ${soucet.chybiDoklad ? `<p class="hlaska" style="margin-top:14px"><b>Osvobození bez dokladu:</b> ${kolik(soucet.chybiDoklad, 'osvobozený držitel nemá', 'osvobození držitelé nemají', 'osvobozených držitelů nemá')} pro rok ${r} doložené potvrzení / prohlášení.</p>` : ''}
    ${ukazatelVybirani(soucet.pred, soucet.zap, `${kolik(soucet.psu, 'pes', 'psi', 'psů')} · ${kolik(drzitele.length, 'držitel', 'držitelé', 'držitelů')}${ozvPoplatku('psi', r) ? ` · OZV č. ${esc(ozvPoplatku('psi', r))}` : ''}`, `${kolik(soucet.dluzi, 'držitel nemá', 'držitelé nemají', 'držitelů nemá')} doplaceno`)}
    <div class="kal-wrap">
      <div>
        <div class="card">
          <div class="between" style="margin-bottom:12px">
            <span class="prepinac">${fs('vse', 'Všichni')}${fs('dluzi', 'Nezaplaceno')}${fs('zaplaceno', 'Zaplaceno')}${fs('osvobozeno', 'Osvobozeni')}</span>
            <input type="text" id="psi-hledat" value="${esc(view.psiHledat || '')}" placeholder="Hledat držitele nebo č. p.…" style="width:220px;margin:0">
          </div>
          ${radky ? `<table><tr><th>Držitel psa</th><th>VS</th><th class="num">Psů</th><th class="num">Předpis</th><th class="num">Zaplaceno</th><th class="num">Zbývá</th><th>Stav</th><th></th></tr>${radky}</table>` : '<p class="muted">Zatím není zapsán žádný držitel psa. Přidejte držitele tlačítkem nahoře, nebo zadejte počet psů u poplatníka v Odpadech.</p>'}
        </div>
      </div>
      <aside class="panel ${objeveni('pop-detail', view.pid || '')}">${vybrany ? vPoplatnik(vybrany, r, 'psi') : '<h2>Detail držitele</h2><p class="muted" style="margin:14px 0">Kliknutím na držitele zobrazíte počet psů a platby.</p>'}</aside>
    </div>`;
}

function vPoplatnik(p, r, rezim = 'odpady') {
  const i = db.poplatky.poplatnici.indexOf(p);
  const c = `poplatky.poplatnici.${i}`;
  const u = udajeRoku(p, r), cr = cestaUdaju(p, r);
  const pr = predpis(p, r);
  const platby = platbyRoku(p, r);
  const druhy = druhyKZobrazeni([p], r), zbyva = Object.fromEntries(KLICE_POPLATKU.map((k) => [k, Math.max(0, (pr[k] || 0) - zaplaceno(p, r, k))]));
  const zbyvaCelkem = Object.values(zbyva).reduce((a, b) => a + b, 0);
  const jeDalsi = rezim === 'dalsi', bezOdpadu = u.typ === 'zadny', odkl = jeOdkladani(r);
  const maOdpady = vybiraSe('odpady', r), maPsy = vybiraSe('psi', r);
  const navrhDruh = rezim === 'psi' ? 'psi' : (jeDalsi && druhy.find((k) => DALSI_POPLATKY[k] && zbyva[k])) || druhy.find((k) => zbyva[k]) || druhy[0] || 'odpady';
  const volbyDruhu = (vybrany) => [...new Set([...druhy, vybrany])].map((k) => `<option value="${k}" ${k === vybrany ? 'selected' : ''}>${velke(nazevDruhu(k))}</option>`).join('');
  const spolubydlici = domacnost(p).filter((q) => q !== p);
  return `<h2>${rezim === 'psi' ? 'Držitel psa' : jeDalsi ? 'Poplatník' : 'Majitel nemovitosti / poplatník'}</h2>
    <label>Jméno a příjmení<input type="text" data-path="${c}.jmeno" data-rr value="${esc(p.jmeno)}"></label>
    <label>Adresa nemovitosti (č. p. nebo byt, např. 19/1)<input type="text" data-path="${c}.adresa" data-rr value="${esc(p.adresa)}"></label>
    <p class="muted" id="pop-platnost" style="margin:12px 0 0"><b>Údaje pro rok ${r}.</b> ${esc(platnostUseku(p, r))} Dřívější roky zůstanou, jak jsou.</p>
    ${maOdpady ? `<label>Typ nemovitosti / poplatku za odpady<select data-path="${cr}.typ" data-rr><option value="osoba" ${!['nemovitost', 'zadny'].includes(u.typ) ? 'selected' : ''}>Obydlená nemovitost${odkl ? '' : ' (počet přihlášených osob × sazba)'}</option><option value="nemovitost" ${u.typ === 'nemovitost' ? 'selected' : ''}>Nemovitost bez přihlášené osoby (chalupa / prázdný dům${odkl ? '' : ' – 1× sazba'})</option><option value="zadny" ${bezOdpadu ? 'selected' : ''}>Poplatek za odpady neplatí</option></select></label>
    ${bezOdpadu ? '' : `<div class="row">
      ${u.typ === 'nemovitost' ? '' : `<label>Počet osob v nemovitosti<input type="number" min="1" max="50" data-path="${cr}.osob" data-rr value="${osobPoplatnika(u)}"></label>`}
      ${odkl ? `<label title="Součet měsíčních základů všech osob podle vyhlášky">Základ za rok (${jednotkaOdpadu(r) === 'kg' ? 'kg' : 'litrů'})<input type="number" min="0" data-path="${cr}.zaklad" data-rr value="${+u.zaklad || 0}"></label>` : `<label>Měsíců v roce ${r}<input type="number" min="0" max="12" data-path="${c}.mesice.${r}" data-rr value="${p.mesice?.[r] ?? 12}"></label>`}
    </div>`}
    ${vUlevyPoplatnika(u, cr, r)}` : ''}
    <div class="row">
      <label>Platí od roku<input type="number" min="2000" max="2100" data-path="${c}.od" data-rr value="${p.od ?? ''}" placeholder="od začátku"></label>
      <label>Naposledy za rok<input type="number" min="2000" max="2100" data-path="${c}.do" data-rr value="${p.do ?? ''}" placeholder="trvá" title="Po odstěhování: poslední rok, za který se poplatek platí"></label>
    </div>
    ${maOdpady && !bezOdpadu ? `<label class="inline"><input type="checkbox" data-path="${cr}.osvobozen" data-rr ${u.osvobozen ? 'checked' : ''}> Osvobozen od poplatku za odpady (např. bydlí a platí jinde)</label>
    ${u.osvobozen ? `
      <label>Důvod osvobození<input type="text" data-path="${cr}.duvod" value="${esc(u.duvod)}" placeholder="např. platí poplatek za odpad v jiné obci"></label>
      <label class="inline"><input type="checkbox" data-act="pop-doklad-osv" data-id="${p.id}" ${maDokladOsvobozeni(p, r) ? 'checked' : ''}> Doklad / prohlášení pro rok ${r} doloženo</label>
      <p style="margin:6px 0 0"><button class="btn" data-act="pop-prohlaseni" data-id="${p.id}">Vytisknout prohlášení o osvobození</button></p>` : ''}` : ''}
    ${maPsy ? `<div class="row"><label>Počet psů<input type="number" min="0" data-path="${cr}.psi" data-rr value="${+u.psi || 0}"></label>
      ${+u.psi ? `<label title="Kolik měsíců v roce pes poplatku podléhal, i započatých">Psi, měsíců v roce ${r}<input type="number" min="0" max="12" data-path="${c}.psiMesice.${r}" data-rr value="${p.psiMesice?.[r] ?? 12}"></label>` : ''}
      <label class="inline" style="flex:2"><input type="checkbox" data-path="${cr}.psiOsvobozen" data-rr ${u.psiOsvobozen ? 'checked' : ''}> Psi osvobozeni</label></div>
    ${+u.psi ? vSkupinaPsu(u, cr, r) : ''}
    ${u.psiOsvobozen ? `
      <label>Důvod osvobození (psi)<input type="text" data-path="${cr}.psiDuvod" value="${esc(u.psiDuvod)}" placeholder="např. nevidomý / ZTP/P / útulek / TP jinde"></label>
      <label class="inline"><input type="checkbox" data-act="pop-doklad-osv" data-id="${p.id}" data-druh="psi" ${maDokladOsvobozeni(p, r, 'psi') ? 'checked' : ''}> Doklad / prohlášení (psi) pro rok ${r} doloženo</label>
      <p style="margin:6px 0 0"><button class="btn" data-act="pop-prohlaseni" data-id="${p.id}" data-druh="psi">Vytisknout prohlášení o osvobození (psi)</button></p>` : ''}` : ''}
    <label>Variabilní symbol pro platbu převodem<input type="text" inputmode="numeric" maxlength="10" data-path="${c}.vs" data-rr value="${esc(p.vs)}" placeholder="${esc(vsVychozi(p)) || 'není'}${vsVychozi(p) ? (vsDruh() === 'cp' ? ' (číslo z adresy)' : ' (číslo poplatníka)') : ''}"></label>
    ${spolubydlici.length ? `<p class="muted" id="pop-domacnost">Stejný symbol: ${spolubydlici.map((q) => esc(q.jmeno)).join(', ')}. Platba z výpisu se mezi ně rozdělí.</p>` : ''}
    <label>Poznámka<textarea data-path="${c}.poznamka">${esc(p.poznamka)}</textarea></label>

    ${vStarsiDluhy(p, r)}
    <h2 style="margin-top:24px">Platby za rok ${r}</h2>
    <p class="muted">Předpis ${kc(pr.celkem)} ${druhy.length ? `(${druhy.map((k) => `${nazevDruhu(k)} ${kc(pr[k] || 0)}`).join(', ')})` : ''}, zbývá ${kc(zbyvaCelkem)}.</p>
    ${platby.length ? `<ul class="list">${platby.map((x) => {
      const edit = view.popEditPlatba === x.id;
      if (edit) {
        return `<li style="display:block">
          <div class="row">
            <label>Číslo dokladu<input type="text" id="pe-cislo" value="${esc(x.cislo)}"></label>
            <label>Druh<select id="pe-druh">${volbyDruhu(druhPlatby(x))}</select></label>
          </div>
          <div class="row">
            <label>Částka (Kč)<input type="number" min="1" style="width:100%" id="pe-castka" value="${+x.castka || 0}"></label>
            <label>Datum<input type="date" id="pe-datum" value="${esc(x.datum)}"></label>
            <label>Způsob<select id="pe-zpusob"><option ${x.zpusob === 'hotově' ? 'selected' : ''}>hotově</option><option ${x.zpusob === 'převodem' ? 'selected' : ''}>převodem</option></select></label>
          </div>
          <p style="margin:8px 0 0"><button type="button" class="btn primary" data-act="pop-platba-ulozit" data-id="${x.id}">Uložit paragon</button> <button type="button" class="btn" data-act="pop-platba-upravit" data-id="">Zrušit</button></p>
        </li>`;
      }
      return `<li><span>${kc(+x.castka)} · ${nazevDruhu(druhPlatby(x))}<br><span class="muted">${fmt(x.datum)}, ${esc(x.zpusob)}, doklad ${esc(x.cislo)}</span>${x.poznamka ? `<br><span class="muted">${esc(x.poznamka)}</span>` : ''}</span>
        <span><button class="btn" data-act="pop-potvrzeni" data-id="${x.id}">${x.zpusob === 'hotově' ? 'Paragon' : 'Potvrzení'}</button> <button class="link" data-act="pop-platba-upravit" data-id="${x.id}">upravit</button> <button class="link" data-act="pop-platba-smazat" data-id="${x.id}">smazat</button></span></li>`;
    }).join('')}</ul>` : ''}
    ${zbyvaCelkem > 0 || !platby.length ? `
    <div class="row">
      <label>Druh<select id="pl-druh">${volbyDruhu(navrhDruh)}</select></label>
      <label>Částka (Kč)<input type="number" style="width:100%" id="pl-castka" value="${zbyva[navrhDruh]}"></label>
    </div>
    <div class="row">
      <label>Datum<input type="date" id="pl-datum" value="${dnes()}"></label>
      <label>Způsob<select id="pl-zpusob"><option>hotově</option><option>převodem</option></select></label>
    </div>
    <p><button class="btn primary" data-act="pop-platba">Zapsat platbu</button> <button class="btn" data-act="pop-platba-paragon" title="Zapíše hotovostní platbu a rovnou otevře příjmový pokladní doklad k tisku">Zapsat a vytisknout paragon</button></p>` : '<p><span class="tag ok">vše zaplaceno</span></p>'}
    <p><button class="btn" data-act="pop-platebni">Platební údaje s QR kódem</button>${zbyvaCelkem > 0 ? ` <button class="btn" data-act="pop-upominka" data-id="${p.id}">Upomínka / výzva k úhradě</button>` : ''}</p>
    <p style="margin-top:20px"><button class="link" data-act="pop-smazat">Odstranit poplatníka</button></p>`;
}

// ---------- dokumenty ----------
function tabulkaPoplatniku(r, jenDluznici) {
  const lide = [...db.poplatky.poplatnici].filter((p) => vEvidenciRoku(p, r)).sort((a, b) => a.jmeno.localeCompare(b.jmeno, 'cs')).filter((p) => !jenDluznici || predpis(p, r).celkem > zaplaceno(p, r));
  let sp = 0, sz = 0;
  const druhy = druhyKZobrazeni(lide, r);
  const rows = lide.map((p) => { const pr = predpis(p, r), z = zaplaceno(p, r); sp += pr.celkem; sz += z;
    return `<tr><td>${esc(p.jmeno)}</td><td>${esc(p.adresa)}</td>${druhy.map((k) => `<td align="right">${kc(pr[k] || 0)}</td>`).join('')}<td align="right">${kc(z)}</td><td align="right">${kc(Math.max(0, pr.celkem - z))}</td></tr>`; }).join('');
  return lide.length ? `<table class="doc-table" border="1" cellspacing="0" cellpadding="4" width="100%"><tr><th align="left">Poplatník</th><th align="left">Adresa</th>${druhy.map((k) => `<th>${velke(nazevDruhu(k))}</th>`).join('')}<th>Zaplaceno</th><th>Zbývá</th></tr>${rows}
    <tr><td colspan="${2 + druhy.length}"><b>Celkem</b></td><td align="right"><b>${kc(sz)}</b></td><td align="right"><b>${kc(Math.max(0, sp - sz))}</b></td></tr></table>` : '<p>Žádné záznamy.</p>';
}

function dokumentPoplatky(typ, r) {
  if (typ === 'trideni') return zeSablony('trideni');
  if (typ === 'oznameni') {
    const n = sazbyPoplatku(r), ucet = ucetObce(), t = terminyPoplatku(r, 'odpady').map(denRoku), odpady = vybiraSe('odpady', r), psi = vybiraSe('psi', r), odkl = jeOdkladani(r);
    const kdyz = (plati, hodnota = '') => (plati ? hodnota : null), ulevy = odkl ? [] : (n.odpady.ulevy || []).filter((u) => u.nazev.trim());
    const dny = [...new Set([odpady && ohlaseniDnu('odpady', r), psi && ohlaseniDnu('psi', r)].filter(Boolean))];
    // se zaskrtnutym oznameniQr a platnym uctem se tiskne QR platba (jen ucet a zprava; castka a variabilni symbol se lisi podle domu)
    const iban = db.poplatky.oznameniQr ? ibanUctu(ucet) : '';
    return zeSablony('oznameni', { rok: r, 'symbol slovy': vsSlovy(), 'symbol podrobně': vsSlovyDlouze(), 'jen číslo popisné': kdyz(vsDruh() === 'cp'), 'jen odpady': kdyz(odpady), 'jen za osobu': kdyz(odpady && !odkl), 'jen za množství': kdyz(odpady && odkl), 'název odpady': nadpisPoplatku('odpady', r), 'jednotka odpadu': jednotkaOdpadu(r) === 'kg' ? 'kilogram' : 'litr',
      'sazba odpady': kdyz(odpady, kc(n.odpady.sazba)), 'vyhláška odpady': n.odpady.ozv || TECKY, 'splatnost odpady': kdyz(odpady, { html: splatnostSlovy(r, 'odpady', { pred: 'nejpozději ', den: (x) => `<b>do ${x}</b>` }) }), 'splátka 1': kdyz(odpady, t[0]), 'splátka 2': kdyz(odpady, t.at(-1)),
      'úlevy odpady': kdyz(odpady && ulevy.length, ulevy.map((u) => `${u.nazev.trim()} (${popisUlevy(u)})`).join(', ')),
      'jen psi': kdyz(psi), 'sazba 1. pes': kdyz(psi, kc(n.psi.sazba1)), 'sazba další pes': kdyz(psi, kc(n.psi.sazba2)), 'vyhláška psi': n.psi.ozv || TECKY, 'splatnost psi': kdyz(psi, denRoku(terminyPoplatku(r, 'psi')[0])),
      'další sazby psi': kdyz(psi && n.psi.skupiny?.length, (n.psi.skupiny || []).map((x) => `${x.nazev.trim()} ${kc(+x.sazba1 || 0)} za prvního a ${kc(+x.sazba2 || 0)} za každého dalšího psa`).join('; ')),
      'další poplatky': Object.keys(DALSI_POPLATKY).filter((k) => vybiraSe(k)).map((k) => `${nazevPoplatku(k, r)}${db.poplatky.dalsi[k].ozv ? ` (obecně závazná vyhláška č. ${db.poplatky.dalsi[k].ozv})` : ''}`).join('; ') || null,
      'lhůta ohlášení': dny.length > 1 ? `${dny[0]} dnů u odpadů a ${dny[1]} dnů u psů` : `${dny[0] || 15} dnů`,
      'QR kód': iban ? { html: qrObrazek(spayd({ iban, zprava: `Poplatky ${r}` }), 140, 'QR platba na účet obce'), vedle: 30 } : null,
      'jen bez účtu': ucet ? null : '', 'jen bez QR': ucet && !iban ? '' : null, 'jen s QR': iban ? '' : null });
  }
  if (typ === 'nedoplatky') return `
    <h1>Nedoplatky místních poplatků za rok ${r}</h1>
    <p class="center">stav ke dni ${fmt(dnes())}</p>${tabulkaPoplatniku(r, true)}
    <p style="font-size:10pt"><i>Interní dokument. Obsahuje osobní údaje, nezveřejňuje se.</i></p>`;
  return `
    <h1>Přehled místních poplatků za rok ${r}</h1>
    <p class="center">stav ke dni ${fmt(dnes())}</p>${tabulkaPoplatniku(r, false)}
    <p style="font-size:10pt"><i>Interní dokument. Obsahuje osobní údaje, nezveřejňuje se.</i></p>`;
}

function dokumentPotvrzeni(x) {
  const p = db.poplatky.poplatnici.find((q) => q.id === x.poplatnik);
  const o = db.obec;
  const u = p && udajeRoku(p, x.rok), druh = druhPlatby(x);
  const osob = u && u.typ !== 'nemovitost' ? osobPoplatnika(u) : 1;
  const ucel = `${nazevPoplatku(druh, x.rok)} za rok ${x.rok}${druh === 'odpady' && osob > 1 ? ` (${kolik(osob, 'osoba', 'osoby', 'osob')})` : ''}${ozvVZavorce(druh, x.rok, p)}`;
  if (x.zpusob === 'hotově') {
    const dil = (oznaceni) => `<div class="paragon-dil">${zeSablony('paragon', {
      'hlavička dokladu': { html: `<div class="paragon-hd">
          <div><b>PŘÍJMOVÝ POKLADNÍ DOKLAD (PARAGON)</b><br>Obec ${esc(o.nazev)}${o.adresa ? ', ' + esc(o.adresa) : ''}${o.ic ? ', IČO: ' + esc(o.ic) : ''}</div>
          <div style="text-align:right"><b>č. ${esc(x.cislo)}</b><br><span style="font-size:9.5pt">${oznaceni}</span></div>
        </div>` },
      'plátce': `${p?.jmeno || ''}${p?.adresa ? ', ' + p.adresa : ''}${vsPoplatnika(p || {}) ? ` (VS${vsDruh() === 'cp' ? ' / č. p.' : ''} ${vsPoplatnika(p)})` : ''}`, 'účel': ucel, 'částka': kc(+x.castka), slovy: castkaSlovy(+x.castka), datum: fmt(x.datum) })}</div>`;
    return `${dil('Originál pro poplatníka')}<hr class="paragon-cara">${dil('Kopie pro pokladnu obce')}`;
  }
  return zeSablony('potvrzeni-uhrady', { 'číslo': x.cislo, 'plátce': [p?.jmeno, p?.adresa].filter(Boolean).join(', '), 'účel': ucel, 'částka': kc(+x.castka), slovy: castkaSlovy(+x.castka), 'způsob': x.zpusob, datum: fmt(x.datum) });
}

// Zapise platbu s cislem dokladu. Platba z vypisu z banky nese navic klic pohybu (vypis), aby se nezapsala dvakrat.
function zapisPlatbu({ poplatnik, rok, druh, castka, datum, zpusob, vypis, poznamka }) {
  const n = db.poplatky, rokDokladu = datum.slice(0, 4);
  // cislo dokladu navazuje na nejvyssi pouzite v danem roce; pocet plateb nestaci, po smazani platby by vzniklo cislo dvakrat
  // n.posledniDoklad[rok] drzi nejvyssi uz pridelene cislo: ani po smazani posledni platby se jeji cislo znovu neprideli
  // (doklad s nim uz mohl byt vytisten a predan)
  n.posledniDoklad ??= {};
  const poradi = Math.max(0, +n.posledniDoklad[rokDokladu] || 0, ...n.platby.map((x) => (x.cislo?.startsWith(rokDokladu + '/') ? parseInt(x.cislo.slice(rokDokladu.length + 1), 10) || 0 : 0))) + 1;
  n.posledniDoklad[rokDokladu] = poradi;
  const x = { id: uid(), poplatnik, rok, druh, castka, datum, zpusob, cislo: `${rokDokladu}/${String(poradi).padStart(3, '0')}` };
  if (vypis) x.vypis = vypis;
  if (poznamka) x.poznamka = poznamka;
  n.platby.push(x);
  return x;
}

// Upominka za jeden rok, nebo za vsechny roky s nedoplatkem po splatnosti (zalozka Nedoplatky).
function upominkaPoplatniku(p, roky) {
  const viceLet = roky.length > 1;
  const slovoRoku = `${viceLet ? 'roky' : 'rok'} ${roky.length > 1 ? `${roky.slice(0, -1).join(', ')} a ${roky.at(-1)}` : roky[0]}`;
  const radky = [];
  let zbyva = 0;
  for (const r of roky) {
    const pr = predpis(p, r);
    const radek = (druh, nazev, splatnost) => {
      const zap = zaplaceno(p, r, druh), zb = Math.max(0, (pr[druh] || 0) - zap);
      if (!zb) return;
      zbyva += zb;
      radky.push(`<tr><td>${nazev}${viceLet ? `, rok ${r}` : ''}${esc(ozvVZavorce(druh, r, p))}<br><span style="font-size:9.5pt">splatnost: ${splatnost}</span></td><td align="right">${kc(pr[druh])}</td><td align="right">${kc(zap)}</td><td align="right"><b>${kc(zb)}</b></td></tr>`);
    };
    for (const druh of KLICE_POPLATKU) radek(druh, nadpisPoplatku(druh, r), aSeznam([...new Set(terminyPoplatku(r, druh, p))].map(denRoku)));
  }
  const splatnoTed = roky.reduce((a, r) => a + poSplatnosti(p, r), 0);
  const vs = vsPoplatnika(p);
  const iban = ibanUctu(ucetObce());
  const zprava = `Poplatky ${roky.join(' ')} ${p.jmeno || ''}`.trim();
  const qr = iban && zbyva > 0 ? qrObrazek(spayd({ iban, castka: zbyva, vs, zprava }), 135, 'QR platba') : '';
  const tabulka = `<table class="doc-table" border="1" cellspacing="0" cellpadding="4" width="100%">
      <tr><th align="left">Druh poplatku</th><th>Předpis</th><th>Zaplaceno</th><th>Zbývá</th></tr>
      ${radky.join('') || '<tr><td colspan="4">Žádný evidovaný nedoplatek.</td></tr>'}
      <tr><td colspan="3"><b>Celkem k úhradě</b></td><td align="right"><b>${kc(zbyva)}</b></td></tr>
    </table>`;
  return zeSablony('upominka', { období: slovoRoku, poplatník: p.jmeno || TECKY_DLOUHE, adresa: p.adresa || TECKY_DLOUHE, 'variabilní symbol': vs || null, 'účet obce': ucetObce() || 'není vyplněn',
    'po splatnosti': splatnoTed > 0 ? kc(splatnoTed) : null, 'zbývá': kc(zbyva), 'zbývá před splatností': splatnoTed > 0 ? null : kc(zbyva), tabulka: { html: tabulka },
    'QR kód': qr ? { html: qr, vedle: 32 } : null, 'zpráva': zprava, 'jen když zbývá': zbyva > 0 ? '' : null, 'poučení': pouceniNezaplaceni(roky) });
}
const dokumentUpominky = (lide, roky) => lide.map((p, i) => (i ? '<p style="page-break-before:always;margin:0;font-size:2pt">&nbsp;</p>' : '') + upominkaPoplatniku(p, typeof roky === 'function' ? roky(p) : [roky])).join('');

function dokumentProhlaseniOsvobozeni(p, r, druh = 'odpady') {
  const psi = druh === 'psi', u = p ? udajeRoku(p, r) : {};
  const n = sazbyPoplatku(r)[druh], clanek = (t) => (String(t || '').trim() ? `${String(t).trim()} ` : '');
  return zeSablony(psi ? 'osvobozeni-psi' : 'osvobozeni-odpady', { rok: r, 'vyhláška': n.ozv || TECKY, 'článek osvobození': clanek(n.clOsvobozeni), 'článek ohlášení': clanek(n.clOhlaseni), 'lhůta ohlášení': `${ohlaseniDnu(druh, r)} dnů`, poplatku: nazevPoplatku(druh, r, 2),
    'jen za osobu': jeOdkladani(r) ? null : '', 'jen za množství': jeOdkladani(r) ? '' : null, poplatník: p?.jmeno || TECKY_DLOUHE, adresa: p?.adresa || TECKY_DLOUHE,
    'důvod': (psi ? u.psiDuvod : u.duvod) || TECKY_DLOUHE, 'místo a datum': { text: vObciDne(fmt(dnes())) } });
}

// zapise platbu z formulare s danou predponou poli (pl = panel poplatnika, pr = radek tabulky); bez platne castky vrati null
function platbaZFormulare(predpona, poplatnik, druh, zpusob) {
  const castka = Math.floor(+$(`#${predpona}-castka`).value);
  if (!(castka > 0)) { alert('Zadejte částku platby.'); return null; }
  return zapisPlatbu({ poplatnik, rok: view.rok, druh, castka, datum: $(`#${predpona}-datum`).value || dnes(), zpusob: zpusob || $(`#${predpona}-zpusob`).value });
}
const otevritParagon = (x) => otevritDokument({ nazev: `Paragon-${x.cislo.replace('/', '-')}`, sablona: 'paragon', vytvor: () => dokumentPotvrzeni(x), pozn: 'Příjmový pokladní doklad v hotovosti (originál pro poplatníka + kopie pro pokladnu obce).' });

Object.assign(akce, {
  'pop-rok': (d) => { view.rok += +d.o; },
  'pop-modul': (d) => { view.popModul = d.m; view.pid = null; view.popPanel = ''; view.vypis = null; view.imp = null; return 'nahoru'; },
  'pop-panel': (d) => { view.popPanel = view.popPanel === d.p ? '' : d.p; view.vypis = null; view.imp = null; },
  'pop-pohled': (d) => { view.popPohled = d.p; },
  'pop-stav': (d) => { view.popStav = d.s; },
  'psi-stav': (d) => { view.psiStav = d.s; },
  'psi-pridat': () => {
    const p = { id: uid(), jmeno: '', adresa: '', typ: 'osoba', osob: 1, mesice: {}, osvobozen: false, duvod: '', psi: 1, psiOsvobozen: false, poznamka: '', ...odRokuNoveho() };
    db.poplatky.poplatnici.push(p); view.pid = p.id; ulozit();
  },
  'pop-vybrat': (d) => { view.pid = d.id; },
  'pop-doklad-osv': (d) => {
    const p = db.poplatky.poplatnici.find((q) => q.id === d.id);
    if (!p) return;
    if (d.druh === 'psi') {
      p.psiDokladOsvobozeni ??= {};
      p.psiDokladOsvobozeni[view.rok] = !p.psiDokladOsvobozeni[view.rok];
    } else {
      p.dokladOsvobozeni ??= {};
      p.dokladOsvobozeni[view.rok] = !p.dokladOsvobozeni[view.rok];
    }
    ulozit();
  },
  'pop-prohlaseni': (d) => {
    const p = db.poplatky.poplatnici.find((q) => q.id === d.id);
    const r = view.rok, druh = d.druh === 'psi' ? 'psi' : (popModul() === 'psi' && !d.id ? 'psi' : 'odpady');
    otevritDokument({ nazev: `Prohlaseni-osvobozeni-${druh === 'psi' ? 'psi-' : ''}${view.rok}`, sablona: `osvobozeni-${druh}`, vytvor: () => dokumentProhlaseniOsvobozeni(p, r, druh), pozn: 'Formulář k podpisu občanem; po doložení dokladu zaškrtněte u poplatníka „Doklad doloženo“.' });
  },
  'pop-radek': (d) => { const klic = d.id && `${d.id}:${d.druh}`; view.popRadek = view.popRadek === klic ? undefined : klic; },
  'pop-radek-zapsat': (d) => {
    const [id, druh] = view.popRadek.split(':');
    const x = platbaZFormulare('pr', id, druh, d.paragon ? 'hotově' : '');
    if (!x) return false;
    delete view.popRadek; view.pid = id; ulozit();
    if (d.paragon) otevritParagon(x);
  },
  'pop-upominka': (d) => {
    const r = view.rok;
    const lide = d.vse
      ? [...db.poplatky.poplatnici].sort((a, b) => a.jmeno.localeCompare(b.jmeno, 'cs')).filter((q) => predpis(q, r).celkem > zaplaceno(q, r))
      : [db.poplatky.poplatnici.find((q) => q.id === (d.id || view.pid))].filter(Boolean);
    if (!lide.length) { alert(`Za rok ${r} nemá žádný poplatník nedoplatek.`); return false; }
    let vybrani = lide;
    if (d.vse) {
      const poSpl = lide.filter((q) => poSplatnosti(q, r) > 0);
      if (poSpl.length && poSpl.length < lide.length) {
        if (confirm(`Po splatnosti je ${kolik(poSpl.length, 'poplatník', 'poplatníci', 'poplatníků')}, celkem nedoplatek má ${kolik(lide.length, 'poplatník', 'poplatníci', 'poplatníků')}.\n\nVytisknout upomínky jen pro poplatníky po splatnosti?\n(OK = jen po splatnosti, Zrušit = všichni s nedoplatkem)`)) vybrani = poSpl;
      }
    }
    otevritDokument({
      nazev: d.vse ? `Upominky-${r}` : `Upominka-${r}-${vsPoplatnika(vybrani[0]) || 'poplatnik'}`,
      sablona: 'upominka', vytvor: () => dokumentUpominky(vybrani, r),
      pozn: 'Obsahuje osobní údaje, předává se jen poplatníkovi. Neformální výzva k úhradě – před případným vyměřením ověřte aktuální stav plateb a znění § 11 a § 11c zákona č. 565/1990 Sb. a daňového řádu.',
    });
  },
  'pop-pridat': () => {
    const p = { id: uid(), jmeno: '', adresa: '', typ: 'osoba', osob: 1, mesice: {}, osvobozen: false, duvod: '', psi: 0, psiOsvobozen: false, poznamka: '', ...odRokuNoveho() };
    db.poplatky.poplatnici.push(p); view.pid = p.id; ulozit();
  },
  'pop-smazat': () => {
    const n = db.poplatky, p = n.poplatnici.find((q) => q.id === view.pid);
    const pocet = n.platby.filter((x) => x.poplatnik === p.id).length;
    if (!confirm(`Odstranit poplatníka ${p.jmeno || 'bez jména'}${pocet ? ` včetně ${kolik(pocet, 'zapsané platby', 'zapsaných plateb', 'zapsaných plateb')}` : ''}?\n\nKdyž se jen odstěhoval, vyplňte místo toho „Naposledy za rok“. Platby i nedoplatky tak zůstanou.`)) return false;
    n.platby = n.platby.filter((x) => x.poplatnik !== p.id); n.vymery = n.vymery.filter((x) => x.poplatnik !== p.id); n.predpisy = n.predpisy.filter((x) => x.poplatnik !== p.id);
    n.poplatnici.splice(n.poplatnici.indexOf(p), 1); view.pid = null; ulozit();
  },
  'pop-platba': () => { if (!platbaZFormulare('pl', view.pid, $('#pl-druh').value)) return false; ulozit(); },
  'pop-platba-paragon': () => {
    const x = platbaZFormulare('pl', view.pid, $('#pl-druh').value, 'hotově');
    if (!x) return false;
    ulozit(); otevritParagon(x);
  },
  'pop-platba-upravit': (d) => { view.popEditPlatba = d.id || null; },
  'pop-platba-ulozit': (d) => {
    const n = db.poplatky, x = n.platby.find((q) => q.id === d.id);
    if (!x) return false;
    const cislo = ($('#pe-cislo')?.value || '').trim();
    const castka = Math.floor(+$('#pe-castka')?.value);
    const datum = $('#pe-datum')?.value || x.datum;
    const druh = $('#pe-druh')?.value || x.druh;
    const zpusob = $('#pe-zpusob')?.value || x.zpusob;
    if (!cislo) { alert('Zadejte číslo dokladu.'); return false; }
    if (!(castka > 0)) { alert('Zadejte částku platby.'); return false; }
    if (n.platby.some((q) => q !== x && q.cislo === cislo)) { alert(`Doklad s číslem ${cislo} už existuje.`); return false; }
    const staryRok = String(x.datum || '').slice(0, 4);
    const novyRok = String(datum || '').slice(0, 4);
    let rokPlatby = x.rok;
    if (/^\d{4}$/.test(novyRok) && staryRok !== novyRok) {
      const poznCislo = cislo.startsWith(staryRok + '/') ? `\nPozor: číslo dokladu stále začíná „${staryRok}/“ – zkontrolujte jeho řadu.` : '';
      if (String(x.rok) !== novyRok) {
        if (confirm(`Datum platby se přesouvá do roku ${novyRok} (dříve ${staryRok}).${poznCislo}\n\nZměnit i poplatkový rok platby ze ${x.rok} na ${novyRok}?\n(OK = přesunout do roku ${novyRok}, Zrušit = ponechat jako úhradu za rok ${x.rok})`)) {
          rokPlatby = +novyRok;
        }
      } else if (poznCislo) {
        alert(`Datum platby se přesouvá do roku ${novyRok} (dříve ${staryRok}).${poznCislo}`);
      }
    }
    Object.assign(x, { cislo, castka, datum, druh, zpusob, rok: rokPlatby });
    n.posledniDoklad ??= {};
    const mCislo = cislo.match(/^(\d{4})\/(\d+)$/);
    const rokyKUpdate = new Set([novyRok, staryRok, mCislo ? mCislo[1] : ''].filter((rk) => /^\d{4}$/.test(rk)));
    for (const rk of rokyKUpdate) {
      const maxCislo = Math.max(0, ...n.platby.map((q) => (q.cislo?.startsWith(rk + '/') ? parseInt(q.cislo.slice(rk.length + 1), 10) || 0 : 0)));
      if (maxCislo > (+n.posledniDoklad[rk] || 0)) n.posledniDoklad[rk] = maxCislo;
    }
    view.popEditPlatba = null;
    ulozit();
  },
  'pop-srovnat-cisla': () => {
    const n = db.poplatky, r = String(view.rok);
    n.posledniDoklad ??= {};
    const max = Math.max(0, ...n.platby.map((x) => (x.cislo?.startsWith(r + '/') ? parseInt(x.cislo.slice(r.length + 1), 10) || 0 : 0)));
    n.posledniDoklad[r] = max;
    ulozit();
  },
  'pop-platba-smazat': (d) => {
    const n = db.poplatky, x = n.platby.find((q) => q.id === d.id);
    if (confirm(`Smazat platbu ${kc(+x.castka)} ze dne ${fmt(x.datum)}?`)) { n.platby.splice(n.platby.indexOf(x), 1); ulozit(); }
  },
  'pop-potvrzeni': (d) => {
    const x = db.poplatky.platby.find((q) => q.id === d.id);
    otevritDokument({ nazev: `Potvrzeni-${x.cislo.replace('/', '-')}`, sablona: x.zpusob === 'hotově' ? 'paragon' : 'potvrzeni-uhrady', vytvor: () => dokumentPotvrzeni(x) });
  },
  'pop-dok': (d) => {
    const nazvy = { oznameni: 'Oznameni-poplatky', trideni: 'Kam-s-odpadem', nedoplatky: 'Nedoplatky', prehled: 'Prehled-poplatku' };
    const interni = d.typ === 'nedoplatky' || d.typ === 'prehled', r = view.rok;
    otevritDokument({ nazev: `${nazvy[d.typ]}-${view.rok}`, sablona: interni ? undefined : d.typ, vytvor: () => dokumentPoplatky(d.typ, r), deska: !interni, pozn: interni ? 'Interní dokument s osobními údaji. Na web ani úřední desku nepatří.' : '' });
  },
});

document.addEventListener('change', (e) => {
  if (e.target && e.target.id === 'pop-posledni-doklad') {
    const n = db.poplatky, r = String(view.rok);
    n.posledniDoklad ??= {};
    n.posledniDoklad[r] = Math.max(0, Math.floor(+e.target.value) || 0);
    ulozit();
    render();
  }
});

let popHledatCasovac = null;
function naplanujHledaniPoplatku() {
  clearTimeout(popHledatCasovac);
  popHledatCasovac = setTimeout(() => {
    popHledatCasovac = null;
    if (view.tab === 'poplatky' && !view.dokument) render();
  }, 150);
}
document.addEventListener('input', (e) => {
  if (e.target && e.target.id === 'pop-hledat') { view.popHledat = e.target.value; naplanujHledaniPoplatku(); }
  if (e.target && e.target.id === 'psi-hledat') { view.psiHledat = e.target.value; naplanujHledaniPoplatku(); }
});

// Enter v platbe primo v radku ji zapise
document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.closest?.('.pop-radek-platba') && e.target.matches('input')) { e.preventDefault(); $('button[data-act=pop-radek-zapsat]').click(); }
});
