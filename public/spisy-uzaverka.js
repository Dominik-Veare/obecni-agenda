// Zruseni spisu (misto smazani) a uzavreni roku v podacim deniku.
// z.zruseno = { den, duvod }: spis zustava v evidenci i v deniku preskrtnuty, cislo se znovu neprideli a nic se u nej nehlida.
// db.posta.uzaverky[rok] = { den, cislo, kdo }: na konci deniku je dolozka „Ukonceno dne … poradovym cislem …“
// (vyhlaska c. 259/2012 Sb. § 10 odst. 5) a nove spisy uz do roku nepribyvaji.
const uzaverkaRoku = (r) => (db.posta.uzaverky || {})[r] || null;
const letosniRok = () => +dnes().slice(0, 4);

// Rok, ve kterem dostane cislo novy spis: do uzavreneho roku se nepridava, pouzije se letosni.
const rokProSpis = (r) => (uzaverkaRoku(r) && r < letosniRok() ? letosniRok() : r);
// Letosni rok uzavreny 31. 12., a prece jeste neco prislo: uzaverka uz neplati, denik se musi ukoncit znovu.
function otevriProNovySpis(r) {
  if (!uzaverkaRoku(r)) return;
  delete db.posta.uzaverky[r];
  alert(`Rok ${r} byl uzavřený. Kvůli novému spisu se znovu otevřel, po zapsání ho uzavřete a podací deník vytiskněte znovu.`);
}
function napovedaNovehoSpisu() {
  const r = +(novySpisKoncept.datum || dnes()).slice(0, 4), cil = rokProSpis(r);
  return cil === r ? 'Číslo jednací se přidělí až založením.' : `Rok ${r} je uzavřený, spis proto dostane číslo v roce ${cil}. Datum doručení zůstane.`;
}

// ---------- zruseni ----------
// Smazat jde jen spis, po kterem nezustane stopa: posledni cislo roku, ktere jeste neni na papire.
function spisJdeSmazat(z) {
  if (z.demo) return true;
  const posledni = !db.posta.zaznamy.some((x) => x.rok === z.rok && x.poradi > z.poradi);
  return posledni && !uzaverkaRoku(z.rok) && !db.posta.sanonTisk?.[z.rok]?.denik?.radky?.[z.id] && !z.dokumenty.some((d) => d.vytisteno || d.vypraveno);
}
function vZruseniSpisu(z) {
  if (z.zruseno) return '';
  const smazat = spisJdeSmazat(z) ? ' <button class="link" data-act="posta-smazat">Smazat celý spis</button>' : '';
  if (view.rusi !== z.id) return `<p style="margin-top:18px"><button class="link" data-act="spis-rusit">Zrušit spis</button>${smazat}</p>`;
  return `<div class="hlaska ${objeveni('rusi', z.id)}" style="margin-top:18px"><b>Zrušit spis č. j. ${esc(cisloJednaci(z))}</b>
    <p class="muted" style="margin:4px 0 8px">Číslo zůstane v podacím deníku přeškrtnuté s datem a důvodem. Dokumenty se nesmažou.</p>
    <label>Důvod<input type="text" id="rusi-duvod" list="dl-duvody" placeholder="např. zapsáno omylem dvakrát"></label>
    <datalist id="dl-duvody"><option value="zapsáno omylem"><option value="zapsáno dvakrát"><option value="patří k jinému spisu"></datalist>
    <p style="margin:0"><button class="btn primary" data-act="spis-zrusit">Zrušit spis</button> <button class="link" data-act="spis-rusit-ne">Nechat být</button></p></div>`;
}
function vZrusenySpis(z) {
  const naPapire = z.dokumenty.filter((d) => d.vytisteno).length;
  return `<section class="hlaska" id="zruseny-spis" style="margin-bottom:20px"><b>Spis je zrušený od ${fmt(z.zruseno.den)}.</b> Důvod: ${esc(z.zruseno.duvod)}.
    <p class="muted" style="margin:4px 0 0">V podacím deníku zůstává přeškrtnutý, lhůty se u něj nehlídají a do šanonu se nedotiskuje.${naPapire ? ` V šanonu už ${tvar(naPapire, 'je', 'jsou', 'je')} ${kolik(naPapire, 'dokument', 'dokumenty', 'dokumentů')}: nechte ${naPapire === 1 ? 'ho' : 'je'} na místě a napište na ${naPapire === 1 ? 'něj' : 'ně'} „zrušeno“.` : ''}
      <button class="link" data-act="spis-obnovit">Obnovit spis</button></p></section>`;
}

// ---------- kontrola a uzavreni roku ----------
// cisla, ktera v rade roku chybi (smazane nebo preskocene spisy)
function mezeryRoku(r) {
  const jsou = new Set(db.posta.zaznamy.filter((z) => z.rok === r).map((z) => z.poradi)), out = [];
  for (let n = +(db.posta.prvniCislo || {})[r] || 1; n < Math.max(0, ...jsou); n++) if (!jsou.has(n)) out.push(n);
  return out;
}
const rozsahy = (cisla) => cisla.reduce((out, n) => { const p = out[out.length - 1]; if (p && p[1] === n - 1) p[1] = n; else out.push([n, n]); return out; }, []).map(([a, b]) => (a === b ? `${a}` : `${a} až ${b}`));
function kontrolyRoku(r) {
  const spisy = zaznamyRoku(r).filter((z) => !z.zruseno).reverse(), mezery = mezeryRoku(r);
  const cekajici = (z) => z.dokumenty.some((d) => d.smer === 'odeslany' && d.text !== undefined && !d.vypraveno);
  return [
    { nazev: 'Mezery v číselné řadě', dobre: 'Čísla jdou za sebou bez mezery.', pocet: mezery.length, text: `Chybí ${mezery.length === 1 ? 'číslo' : 'čísla'} ${rozsahy(mezery).join(', ')}. Zapíšou se do deníku jako zrušená, aby bylo jasné, že se nepoužila.`, akce: '<button class="btn male" data-act="rok-mezery">Zapsat jako nepoužitá</button>' },
    { nazev: 'Nevyřízené spisy', dobre: 'Všechny spisy jsou vyřízené.', spisy: spisy.filter((z) => !z.vyrizeno), text: 'Rok jde uzavřít i s nimi. Vyřízení se do deníku doplní později.' },
    { nazev: 'Spisy bez spisového znaku', dobre: 'Všechny spisy mají spisový znak.', spisy: spisy.filter((z) => !(z.spisZnak || '').trim()), text: 'Bez znaku se neví, kam spis uložit a kdy ho vyřadit.' },
    { nazev: 'Spisy bez věci nebo dokumentu', dobre: 'Všechny spisy mají věc i dokument.', spisy: spisy.filter((z) => !(z.vec || '').trim() || !z.dokumenty.length), text: 'Doplňte je, nebo spis zrušte.' },
    { nazev: 'Dopisy čekající na vypravení', dobre: 'Všechny napsané dopisy jsou vypravené.', spisy: spisy.filter(cekajici), text: 'Vypravte je, nebo zapište, kdy odešly.' },
    { nazev: 'Listy, které chybí v šanonu', dobre: 'Šanon odpovídá evidenci.', spisy: spisy.filter((z) => sanonChybiVeSpisu(z).length), text: 'Dotiskněte je a založte, nebo založte papírové originály.', akce: '<button class="btn male" data-act="posta-pohled" data-p="tisk">Tisk šanonu</button>' },
  ].map((k) => ({ ...k, pocet: k.pocet ?? k.spisy.length }));
}

const UZAVERKA_SPISU = 8;
function vUzaverka() {
  view.prok ??= letosniRok();
  const r = view.prok, u = uzaverkaRoku(r), spisy = zaznamyRoku(r), kontroly = spisy.length ? kontrolyRoku(r) : [];
  const zbyva = kontroly.filter((k) => k.pocet).length, posledni = spisy[0], lze = dnes() >= `${r}-12-31`;
  const radek = (k, i) => {
    const vse = view.uzVse === i, seznam = k.spisy || [];
    return `<li class="${k.pocet ? '' : 'ok'}"><i aria-hidden="true">${k.pocet ? k.pocet : '✓'}</i><div><b>${k.nazev}</b><p class="muted">${k.pocet ? k.text : k.dobre}</p>
      ${k.pocet && seznam.length ? `<p class="uz-spisy">${(vse ? seznam : seznam.slice(0, UZAVERKA_SPISU)).map((z) => `<a href="#" data-act="posta-otevrit" data-id="${z.id}" title="${esc(z.vec || 'bez popisu')}">${esc(cisloJednaci(z))}</a>`).join(' ')}${!vse && seznam.length > UZAVERKA_SPISU ? ` <button class="link" data-act="rok-vse" data-i="${i}">a dalších ${seznam.length - UZAVERKA_SPISU}</button>` : ''}</p>` : ''}</div>
      ${k.pocet && k.akce && !(u && i === 0) ? k.akce : ''}</li>`;
  };
  return `
    <div class="between">
      <div class="hd-levy"><h1>Uzavření roku</h1>${prepinacSpisu()}
        <span class="prepinac"><button type="button" data-act="posta-rok" data-o="-1">‹ ${r - 1}</button><button class="on" type="button" disabled>${r}</button><button type="button" data-act="posta-rok" data-o="1">${r + 1} ›</button></span></div>
    </div>
    ${!spisy.length ? `<div class="card" style="margin-top:22px"><p class="muted">V roce ${r} nejsou žádné spisy.</p></div>` : `
    <div class="card" style="margin-top:22px"><h2>Kontrola roku ${r}</h2>
      <p class="muted">${zbyva ? `${kolik(zbyva, 'věc', 'věci', 'věcí')} k dořešení. Rok jde uzavřít i tak, rozhodnutí je na vás.` : 'Všechno je v pořádku.'}</p>
      <ul class="uz-kontroly">${kontroly.map(radek).join('')}</ul></div>
    <div class="card" id="uzaverka">
      ${u ? `<h2>Podací deník ${r} je uzavřený</h2><p>Ukončeno dne <b>${fmt(u.den)}</b> pořadovým číslem <b>${u.cislo}</b>, ${esc(u.kdo)}. Nové spisy s datem v roce ${r} dostanou číslo v dalším roce.</p>
        <p><button class="btn primary" data-act="rok-tisk">Vytisknout deník s doložkou</button> <button class="link" data-act="rok-otevrit">Znovu otevřít rok</button></p>`
    : `<h2>Uzavřít podací deník ${r}</h2>
        <p>Na konec deníku přijde doložka „Ukončeno dne … pořadovým číslem <b>${posledni.poradi}</b>“ s místem pro podpis. Vytištěný deník podepište a založte dopředu do šanonu.</p>
        ${lze ? `<div class="row" style="max-width:620px;align-items:flex-end"><label>Ukončeno dne<input type="date" id="uz-den" value="${dnes()}" min="${r}-12-31"></label>
          <label style="flex:2">Kdo deník uzavírá<input type="text" id="uz-kdo" list="dl-uz-osoby" value="${esc(db.posta.uzaviraKdo || '')}" placeholder="jméno a příjmení"></label></div>
          <datalist id="dl-uz-osoby">${db.zastupitele.map((x) => `<option value="${esc(x.jmeno)}">`).join('')}</datalist>`
    : `<p class="hlaska">Rok ${r} půjde uzavřít od 31. 12. ${r}. Do té doby můžete dořešit, co chybí.</p>`}
        <p>${lze ? '<button class="btn primary" data-act="rok-uzavrit">Uzavřít a připravit k tisku</button> ' : ''}<button class="btn" data-act="rok-nahled">Náhled deníku s doložkou</button></p>`}
      <p class="muted">Doložku ukládá vyhláška č. 259/2012 Sb., § 10 odst. 5. Zda smí být podací deník z volných vytištěných listů, určuje vyhláška a váš spisový řád; ověřte to ve Státním okresním archivu${esc(okresObce())}.</p></div>`}`;
}

// dolozka na konci deniku; u = { den, cislo, kdo }, prazdne udaje se vyteckuji
function dolozkaUzaverky(r, u) {
  if (!u) return '';
  return `<div style="page-break-inside:avoid;break-inside:avoid;margin-top:18pt"><p style="margin:0 0 26pt"><b>Ukončeno dne ${u.den ? fmt(u.den) : '....................'} pořadovým číslem ${esc(u.cislo)}.</b></p>
    <p style="margin:0">.............................................................<br>${u.kdo ? `${esc(u.kdo)}, ` : ''}jméno, příjmení a podpis osoby, která deník uzavřela</p></div>`;
}

ZDROJE_PREHLEDU.push(() => {
  const den = dnes(), r = den.slice(5) === '12-31' ? letosniRok() : letosniRok() - 1;
  // pripomina se od Silvestra do konce brezna
  if ((den.slice(5) !== '12-31' && +den.slice(5, 7) > 3) || uzaverkaRoku(r) || !db.posta.zaznamy.some((z) => z.rok === r && !z.demo)) return [];
  return [[`Uzavřít podací deník za rok ${r}`, '<span class="tag warn">čeká</span>', { act: 'rok-ukaz', id: r }]];
});

Object.assign(akce, {
  'spis-rusit': () => { view.rusi = view.zid; setTimeout(() => $('#rusi-duvod')?.focus(), 0); },
  'spis-rusit-ne': () => { view.rusi = null; },
  'spis-zrusit': () => {
    const z = otevrenySpis(), duvod = $('#rusi-duvod').value.trim().replace(/\.+$/, '');
    if (!duvod) { alert('Napište důvod, bude v podacím deníku.'); $('#rusi-duvod').focus(); return false; }
    z.zruseno = { den: dnes(), duvod };
    zapisProtokol(z, `Spis zrušen: ${duvod}`);
    view.rusi = null; view.odp = false; view.did = null; view.vyp = null;
    ulozit(); return 'nahoru';
  },
  'spis-obnovit': () => {
    const z = otevrenySpis();
    delete z.zruseno;
    zapisProtokol(z, 'Zrušení spisu vzato zpět'); ulozit();
  },
  'rok-ukaz': (d) => { view = { tab: 'spisy', pv: 'uzaverka', prok: +d.id }; return 'nahoru'; },
  'rok-vse': (d) => { view.uzVse = +d.i; },
  'rok-mezery': () => {
    const r = view.prok, mezery = mezeryRoku(r);
    if (uzaverkaRoku(r) || !mezery.length || !confirm(`Zapsat do deníku ${r} ${mezery.length === 1 ? 'číslo' : 'čísla'} ${rozsahy(mezery).join(', ')} jako nepoužité a zrušené?`)) return false;
    const den = dnes() > `${r}-12-31` ? `${r}-12-31` : dnes();
    for (const poradi of mezery) {
      const z = novySpis({ rok: r, poradi, datum: den, smer: 'vlastni', vec: 'Nepoužité číslo', zruseno: { den: dnes(), duvod: 'číslo nebylo použito' } });
      zapisProtokol(z, 'Zapsáno při kontrole roku: číslo nebylo použito');
    }
    ulozit();
  },
  'rok-nahled': () => {
    const r = view.prok;
    otevritDokument({ nazev: `Podaci-denik-${r}-nahled`, html: htmlPodaciDenikSanonu(r, undefined, { den: '', cislo: zaznamyRoku(r)[0].poradi, kdo: '' }), pozn: 'Jen náhled, rok zatím není uzavřený. Interní dokument s osobními údaji.' });
    return 'nahoru';
  },
  'rok-uzavrit': () => {
    const r = view.prok, den = $('#uz-den').value, kdo = $('#uz-kdo').value.trim(), zbyva = kontrolyRoku(r).filter((k) => k.pocet);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(den) || den < `${r}-12-31`) { alert(`Deník se uzavírá po skončení roku, nejdřív 31. 12. ${r}.`); return false; }
    if (!kdo) { alert('Vyplňte, kdo deník uzavírá.'); $('#uz-kdo').focus(); return false; }
    if (zbyva.length && !confirm(`Uzavřít rok ${r}, i když zbývá dořešit:\n${zbyva.map((k) => `• ${k.nazev} (${k.pocet})`).join('\n')}`)) return false;
    (db.posta.uzaverky ??= {})[r] = { den, cislo: zaznamyRoku(r)[0].poradi, kdo };
    db.posta.uzaviraKdo = kdo;
    ulozit();
    akce['rok-tisk']();
    return false;
  },
  // denik i obsah se vymeni najednou, stejnou cestou jako bezny tisk do sanonu
  'rok-tisk': () => { spustitTiskSanonu(view.prok, { ids: new Set(), denik: true, obsah: true }); return false; },
  'rok-otevrit': () => {
    const r = view.prok;
    if (!confirm(`Znovu otevřít rok ${r}? Doložka v podacím deníku přestane platit a po novém uzavření ho bude potřeba vytisknout a podepsat znovu.`)) return false;
    delete db.posta.uzaverky[r]; ulozit();
  },
});
