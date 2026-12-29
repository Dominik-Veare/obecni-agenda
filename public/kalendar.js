// Mesicni kalendar: zasedani, lhuty, terminy, ukoly, uredni dny, svozy a vlastni udalosti.
const MESICE = ['leden', 'únor', 'březen', 'duben', 'květen', 'červen', 'červenec', 'srpen', 'září', 'říjen', 'listopad', 'prosinec'];
const DNY_ZKR = ['Po', 'Út', 'St', 'Čt', 'Pá', 'So', 'Ne'];
const TYPY_UDALOSTI = { udalost: 'Událost', urad: 'Úřední den', svoz: 'Svoz odpadu' };
const OPAKOVANI = { '': 'Neopakuje se', tyden: 'Každý týden', '2tydny': 'Každých 14 dní', mesic: 'Každý měsíc', rok: 'Každý rok' };

// ---------- statni svatky ----------
const svatkyCache = {};
function svatky(y) {
  if (svatkyCache[y]) return svatkyCache[y];
  // vypocet Velikonocni nedele (Gaussuv algoritmus pro gregoriansky kalendar)
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31), den = ((h + l - 7 * m + 114) % 31) + 1;
  const nedele = `${y}-${pad(mes)}-${pad(den)}`;
  const s = {
    [`${y}-01-01`]: 'Nový rok', [plusDny(nedele, -2)]: 'Velký pátek', [plusDny(nedele, 1)]: 'Velikonoční pondělí',
    [`${y}-05-01`]: 'Svátek práce', [`${y}-05-08`]: 'Den vítězství', [`${y}-07-05`]: 'Cyril a Metoděj', [`${y}-07-06`]: 'Upálení Jana Husa',
    [`${y}-09-28`]: 'Den české státnosti', [`${y}-10-28`]: 'Vznik Československa', [`${y}-11-17`]: 'Den boje za svobodu a demokracii',
    [`${y}-12-24`]: 'Štědrý den', [`${y}-12-25`]: '1. svátek vánoční', [`${y}-12-26`]: '2. svátek vánoční',
  };
  return (svatkyCache[y] = s);
}
const svatek = (d) => svatky(+d.slice(0, 4))[d];

// ---------- co se v dany den deje ----------
function vyskyt(e, d) {
  // konec rady plati jen u opakovane udalosti a jen kdyz neni pred jejim zacatkem (jinak by udalost zmizela ze vsech dnu)
  const konec = e.opakovani && e.do && e.do >= e.datum ? e.do : '';
  if (!e.datum || d < e.datum || (konec && d > konec)) return false;
  if (d === e.datum) return true;
  const rozdil = Math.round((datum(d) - datum(e.datum)) / 86400000);
  if (e.opakovani === 'tyden') return rozdil % 7 === 0;
  if (e.opakovani === '2tydny') return rozdil % 14 === 0;
  if (e.opakovani === 'mesic') return d.slice(8) === e.datum.slice(8);
  if (e.opakovani === 'rok') return d.slice(5) === e.datum.slice(5);
  return false;
}

function polozkyDne(d) {
  const out = [];
  const sv = svatek(d);
  if (sv) out.push({ typ: 'svatek', key: 's:' + d, text: sv });
  // zasedani, jejich lhuty a ukoly z usneseni (dny se pocitaji jednou, ne znovu pro kazdy den mesice)
  const zeZasedani = podleDne('kal-zasedani', d, () => {
    const p = [];
    for (const z of db.zasedani) {
      if (!z.datum) continue;
      p.push([z.datum, { z, co: 'zasedani' }]);
      if (!z.probehlo) p.push([plusDny(z.datum, -8), { z, co: 'pozvanka' }]);
      if (z.probehlo && !z.zapisHotov) p.push([plusDny(z.datum, LHUTA_ZAPISU), { z, co: 'zapis' }]);
      for (const { b } of podbodyZasedani(z)) if (b.ukol?.trim() && b.ukolTermin && hlasovalo(b) && schvaleno(b, z)) p.push([b.ukolTermin, { z, co: 'ukol', b }]);
    }
    return p;
  });
  for (const { z, co, b } of zeZasedani) {
    if (co === 'zasedani') out.push({ typ: 'zasedani', key: 'z:' + z.id, text: `Zasedání zastupitelstva č. ${z.cislo}`, cas: z.cas, z });
    else if (co === 'pozvanka') { if (!deskaPodleZdroje('zasedani:' + z.id).length) out.push({ typ: 'lhuta', key: 'zp:' + z.id, text: `Vyvěsit pozvánku na zasedání č. ${z.cislo}`, popis: 'Informace o místě, době a programu musí být na úřední desce aspoň 7 dní před zasedáním.', z }); }
    else if (co === 'zapis') out.push({ typ: 'lhuta', key: 'zz:' + z.id, text: `Lhůta pro zápis ze zasedání č. ${z.cislo}`, popis: `Zápis je třeba pořídit do ${LHUTA_ZAPISU} dnů po skončení zasedání.`, z });
    else out.push({ typ: 'ukol', key: 'u:' + b.id, text: b.ukol, popis: `Úkol z usnesení č. ${cisloUsneseni(z, b)}${b.ukolKomu ? ' – ' + b.ukolKomu : ''}`, hotovo: b.splneno, z, b, cil: b.id });
  }
  for (const { t, i } of podleDne('kal-terminy', d, () => db.terminy.map((t, i) => [t.datum, { t, i }]))) out.push({ typ: 'termin', key: 't:' + t.id, text: t.nazev || 'Termín', popis: t.popis, hotovo: t.hotovo, i });
  const rokDne = +d.slice(0, 4), spl = [];
  // poplatek za odpady muze byt splatny az v nasledujicim roce
  for (const r of [rokDne - 1, rokDne]) if (vybiraSe('odpady', r)) {
    const t = terminyPoplatku(r, 'odpady');
    t.forEach((x, i) => { if (x === d) spl.push(`${t.length > 1 ? `${i + 1}. splátka poplatku` : 'poplatek'} za odpady${r < rokDne ? ` za rok ${r}` : ''}`); });
  }
  if (vybiraSe('psi', rokDne) && terminyPoplatku(rokDne, 'psi').includes(d)) spl.push('poplatek ze psů');
  for (const k of new Set(podleDne('kal-predpisy', d, () => db.poplatky.predpisy.map((x) => [x.splatnost, x.druh])))) spl.push(nazevPoplatku(k, rokDne).replace(/^místní /, ''));
  if (spl.length) out.push({ typ: 'lhuta', key: 'p:' + d, text: 'Splatnost: ' + spl.join(', '), popis: 'Podle obecně závazných vyhlášek obce.', poplatky: true });
  for (const z of podleDne('kal-posta', d, () => db.posta.zaznamy.filter(nevyrizenySpis).map((x) => [x.lhuta, x]))) {
    out.push({ typ: 'lhuta', key: 'c:' + z.id, text: `Vyřídit č. j. ${cisloJednaci(z)}: ${z.vec || 'bez popisu'}`, popis: z.smer === 'vlastni' ? 'Vlastní dokument' : `Doručeno ${fmt(z.datum)} od: ${z.odesilatel || 'neuvedeno'}`, posta: z.id });
  }
  for (const l of podleDne('kal-projekty', d, () => lhutyProjektu().map((x) => [x.datum, x]))) out.push({ typ: 'lhuta', key: `pr:${l.odkaz}:${l.text}`, text: l.text, hotovo: l.hotovo, projekt: l.odkaz });
  for (const zdroj of ZDROJE_KALENDARE) out.push(...zdroj(d));
  db.udalosti.forEach((e, i) => {
    if (!vyskyt(e, d)) return;
    if (e.typ === 'urad' && sv && e.opakovani) return; // ve svatek pravidelny uredni den odpada; jednorazove zapsany zustava
    out.push({ typ: e.typ || 'udalost', key: 'e:' + e.id, text: e.nazev || 'Událost', cas: e.cas, casDo: e.casDo, popis: e.popis, e, i });
  });
  const priorita = { svatek: 0, zasedani: 1, lhuta: 2, ukol: 3, termin: 4, urad: 5, svoz: 6, udalost: 7 };
  return out.sort((a, b) => (priorita[a.typ] ?? 9) - (priorita[b.typ] ?? 9) || (a.cas || '99').localeCompare(b.cas || '99'));
}

// ---------- obrazovka ----------
const prepinacKalendare = () => `<span class="prepinac">
  <button class="${view.kal !== 'seznam' ? 'on' : ''}" data-act="kal-rezim" data-r="mesic">Měsíc</button><button class="${view.kal === 'seznam' ? 'on' : ''}" data-act="kal-rezim" data-r="seznam">Seznam termínů</button></span>`;

function vKalendar() {
  view.mesic ??= dnes().slice(0, 7);
  if (view.kal === 'seznam') {
    return `<div class="between noprint">
      <div class="hd-levy"><h1>Termíny a povinnosti</h1>${prepinacKalendare()}</div>
      <span class="hd-pravy"><button class="btn primary" data-act="termin-pridat">+ Přidat termín</button></span></div>${vTerminy()}`;
  }
  view.den ??= dnes().startsWith(view.mesic) ? dnes() : view.mesic + '-01';
  const [y, m] = view.mesic.split('-').map(Number);
  const prvni = `${view.mesic}-01`;
  const posun = (datum(prvni).getDay() + 6) % 7; // pondeli = 0
  const dniVMesici = new Date(y, m, 0).getDate();
  const bunek = Math.ceil((posun + dniVMesici) / 7) * 7;

  let grid = DNY_ZKR.map((d) => `<div class="kal-hd">${d}</div>`).join('');
  for (let i = 0; i < bunek; i++) {
    const d = plusDny(prvni, i - posun);
    const pol = polozkyDne(d);
    const cls = ['den', d.startsWith(view.mesic) ? '' : 'mimo', d === dnes() ? 'dnes' : '', d === view.den ? 'vybrany' : '', i % 7 > 4 || svatek(d) ? 'volno' : ''].join(' ');
    const max = 3;
    grid += `<div class="${cls}" data-act="kal-den" data-den="${d}"><span class="cislo">${+d.slice(8)}</span>
      ${pol.slice(0, max).map((p) => `<button class="chip ${p.typ} ${p.hotovo ? 'hotovo' : ''}" data-act="kal-den" data-den="${d}" data-key="${esc(p.key)}" title="${esc(p.text)}">${p.cas ? `<i>${esc(p.cas)}</i> ` : ''}${esc(p.text)}</button>`).join('')}
      ${pol.length > max ? `<span class="vice">+ ${kolik(pol.length - max, 'další', 'další', 'dalších')}</span>` : ''}</div>`;
  }

  return `
    <div class="between noprint">
      <div class="hd-levy"><h1 class="kal-titul">${MESICE[m - 1]} <span>${y}</span></h1>${prepinacKalendare()}</div>
      <span class="hd-pravy"><button class="btn" data-act="kal-mesic" data-o="-1" title="Předchozí měsíc">‹</button>
        <button class="btn" data-act="kal-dnes">Dnes</button>
        <button class="btn" data-act="kal-mesic" data-o="1" title="Další měsíc">›</button>
        <button class="btn" data-act="kal-export" title="Soubor .ics pro Google Kalendář, Outlook nebo telefon">Export</button>
        <button class="btn" data-act="tisk">Tisk</button></span>
    </div>
    ${vKalendarExport()}
    <h1 class="kal-titul jen-tisk">${MESICE[m - 1]} <span>${y}</span></h1>
    <div class="kal-wrap">
      <div>
        <div class="kal ${objeveni('kal-mesic', view.mesic, view.mesic > (objeveneMinule.get('kal-mesic') || '') ? 'posun-vpred' : 'posun-zpet')}">${grid}</div>
        <p class="legenda"><span class="chip zasedani">Zasedání</span><span class="chip lhuta">Lhůty a termíny</span><span class="chip urad">Úřední den</span><span class="chip svoz">Svoz odpadu</span><span class="chip udalost">Událost</span></p>
      </div>
      <aside class="panel noprint ${objeveni('kal-den', view.den)}">${vDen(view.den)}</aside>
    </div>`;
}

function vDen(d) {
  const pol = polozkyDne(d);
  const nadpis = datum(d).toLocaleDateString('cs-CZ', { weekday: 'long', day: 'numeric', month: 'long' });
  const polozka = (p) => {
    const otevrena = p.key === view.key;
    let telo = '';
    if (p.typ === 'svatek') {
      const denTydne = datum(d).getDay();
      const maUredniDen = db.udalosti.some((e) => e.typ === 'urad' && e.opakovani && vyskyt(e, d) && datum(e.datum).getDay() === denTydne);
      telo = `<p class="muted">Státní svátek.${maUredniDen ? ' Úřední den odpadá.' : ''}</p>`;
    }
    else if (p.typ === 'termin' && otevrena) {
      const c = `terminy.${p.i}`;
      telo = `
        <label>Co je potřeba udělat<input type="text" data-path="${c}.nazev" value="${esc(db.terminy[p.i].nazev)}"></label>
        <label>Datum<input type="date" data-path="${c}.datum" data-rr value="${esc(db.terminy[p.i].datum)}"></label>
        <label>Poznámka<textarea data-path="${c}.popis">${esc(p.popis)}</textarea></label>
        <label>Právní opora${volbaNavodu(`${c}.navod`, db.terminy[p.i].navod).replace('style="flex:1;margin:0"', '')}</label>
        <label class="inline"><input type="checkbox" data-path="${c}.hotovo" data-rr ${p.hotovo ? 'checked' : ''}> Hotovo</label>
        ${terminDalsiRok(db.terminy[p.i]).replace('<br>', '')}
        <p>${navodOdkaz(db.terminy[p.i].navod, 'Otevřít právní oporu')}</p>
        <p><button class="btn" data-act="kal-rezim" data-r="seznam">Zobrazit v seznamu termínů</button> <button class="link" data-act="termin-smazat" data-i="${p.i}">Smazat</button></p>`;
    } else if (p.e && otevrena) {
      const c = `udalosti.${p.i}`;
      telo = `
        <label>Název<input type="text" data-path="${c}.nazev" value="${esc(p.e.nazev)}"></label>
        <label>Druh<select data-path="${c}.typ" data-rr>${Object.entries(TYPY_UDALOSTI).map(([k, n]) => `<option value="${k}" ${k === (p.e.typ || 'udalost') ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
        <div class="row"><label>${p.e.opakovani ? 'Poprvé' : 'Datum'}<input type="date" data-path="${c}.datum" data-rr data-povinne value="${esc(p.e.datum)}"></label></div>
        <div class="row"><label>Od<input type="time" data-path="${c}.cas" data-rr value="${esc(p.e.cas)}"></label><label>Do<input type="time" data-path="${c}.casDo" data-rr value="${esc(p.e.casDo)}"></label></div>
        <label>Opakování<select data-path="${c}.opakovani" data-rr>${Object.entries(OPAKOVANI).map(([k, n]) => `<option value="${k}" ${k === (p.e.opakovani || '') ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
        ${p.e.opakovani ? `<label>Opakovat do (nepovinné)<input type="date" data-path="${c}.do" data-rr value="${esc(p.e.do)}"></label>` : ''}
        <label>Poznámka<textarea data-path="${c}.popis">${esc(p.e.popis)}</textarea></label>
        <p><button class="link" data-act="kal-smazat" data-i="${p.i}">Smazat${p.e.opakovani ? ' celou řadu' : ''}</button></p>`;
    } else {
      telo = `${p.popis ? `<p class="muted">${esc(p.popis)}</p>` : ''}
        ${p.e?.opakovani ? `<p class="muted">${OPAKOVANI[p.e.opakovani]}</p>` : ''}
        ${p.typ === 'termin' ? `<label class="inline"><input type="checkbox" data-path="terminy.${p.i}.hotovo" data-rr ${p.hotovo ? 'checked' : ''}> Hotovo</label>` : ''}
        ${p.typ === 'ukol' && p.z && p.b ? (() => {
          const zi = db.zasedani.indexOf(p.z);
          const bi = p.z.body.findIndex((x) => x.usneseni.includes(p.b));
          const pi = bi >= 0 ? p.z.body[bi].usneseni.indexOf(p.b) : -1;
          return (zi >= 0 && bi >= 0 && pi >= 0) ? `<label class="inline"><input type="checkbox" data-path="zasedani.${zi}.body.${bi}.usneseni.${pi}.splneno" data-rr ${p.hotovo ? 'checked' : ''}> Splněno</label>` : '';
        })() : ''}
        ${p.typ === 'termin' ? terminDalsiRok(db.terminy[p.i]).replace('<br>', '') : ''}
        ${p.typ === 'zasedani' && p.z.misto ? `<p class="muted">${esc(p.z.misto)}</p>` : ''}
        ${p.z ? `<p><button class="btn" data-act="otevrit" data-id="${p.z.id}" ${p.cil ? `data-cil="${p.cil}"` : ''}>${p.cil ? 'Otevřít usnesení' : 'Otevřít zasedání'}</button> ${p.typ !== 'ukol' ? navodOdkaz('zasedani') : ''}</p>` : ''}
        ${p.typ === 'termin' && db.terminy[p.i].navod ? `<p>${navodOdkaz(db.terminy[p.i].navod, 'Právní opora: o co jde a jak na to')}</p>` : ''}
        ${p.poplatky ? '<p><button class="btn" data-tab="poplatky">Otevřít poplatky</button></p>' : ''}
        ${p.posta ? `<p><button class="btn" data-act="posta-otevrit" data-id="${p.posta}">Otevřít spis</button></p>` : ''}
        ${p.projekt ? `<p><button class="btn" data-act="prj-ukaz" data-id="${p.projekt}">Otevřít projekt</button></p>` : ''}
        ${p.odkaz ? `<p><button class="btn" data-act="${p.odkaz.act}" data-id="${esc(p.odkaz.id)}">${esc(p.odkaz.text)}</button></p>` : ''}
        ${p.e || p.typ === 'termin' ? `<p><button class="btn" data-act="kal-den" data-den="${d}" data-key="${esc(p.key)}">Upravit</button></p>` : ''}`;
    }
    const cas = p.cas ? `${esc(p.cas)}${p.casDo ? '–' + esc(p.casDo) : ''}` : '';
    return `<div class="polozka ${otevrena ? `otevrena ${objeveni('kal-polozka', p.key)}` : ''}"><div class="polozka-hd"><span class="chip ${p.typ}">${p.e ? TYPY_UDALOSTI[p.e.typ || 'udalost'] : { zasedani: 'Zasedání', lhuta: 'Lhůta', termin: 'Termín', ukol: 'Úkol', svatek: 'Svátek' }[p.typ]}</span>${cas ? `<span class="muted">${cas}</span>` : ''}</div>
      <b class="${p.hotovo ? 'skrt' : ''}">${esc(p.text)}</b>${telo}</div>`;
  };
  return `<h2>${esc(nadpis)}</h2>
    ${pol.length ? pol.map(polozka).join('') : '<p class="muted" style="margin:14px 0">Tento den nic není.</p>'}
    <p style="margin-top:16px"><button class="btn" data-act="kal-pridat">+ Událost</button> <button class="btn" data-act="kal-pridat-termin">+ Termín</button></p>`;
}

Object.assign(akce, {
  'kal-mesic': (d) => {
    const [y, m] = view.mesic.split('-').map(Number);
    const n = new Date(y, m - 1 + +d.o, 1);
    view.mesic = `${n.getFullYear()}-${pad(n.getMonth() + 1)}`;
    view.den = dnes().startsWith(view.mesic) ? dnes() : view.mesic + '-01';
    view.key = null;
  },
  'kal-dnes': () => { view.mesic = dnes().slice(0, 7); view.den = dnes(); view.key = null; },
  'kal-den': (d) => { view.den = d.den; view.key = d.key || null; if (!d.den.startsWith(view.mesic)) view.mesic = d.den.slice(0, 7); },
  'kal-rezim': (d) => { view.kal = d.r; },
  // ze seznamu terminu skoci na den v mesicnim kalendari
  'kal-ukaz': (d) => { const den = d.den || dnes(); view = { tab: 'kalendar', kal: 'mesic', mesic: den.slice(0, 7), den, key: d.key }; return 'nahoru'; },
  'kal-pridat-termin': () => {
    const t = { id: uid(), nazev: '', datum: view.den, popis: '', hotovo: false };
    db.terminy.push(t); view.key = 't:' + t.id; ulozit();
  },
  'kal-pridat': () => {
    const e = { id: uid(), typ: 'udalost', nazev: '', datum: view.den, cas: '', casDo: '', opakovani: '', do: '', popis: '' };
    db.udalosti.push(e); view.key = 'e:' + e.id; ulozit();
  },
  'kal-smazat': (d) => {
    const e = db.udalosti[+d.i];
    if (confirm(`Smazat „${e.nazev || 'událost'}“${e.opakovani ? ' včetně všech opakování' : ''}?`)) { db.udalosti.splice(+d.i, 1); view.key = null; ulozit(); }
  },
});
