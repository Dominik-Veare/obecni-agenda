// Pisemnosti psane v aplikaci: dopis, vyzva, oznameni, uredni zaznam, potvrzeni, jiny dokument. Vsechny maji jednotnou
// hlavicku obce a povinne udaje: oznaceni puvodce (hlavicka), cislo jednaci (je-li), datum, kdo vyrizuje, pocet priloh, podpis.
// Ve spisu je pisemnost dokumentem spisu (d.text, d.druhDok) a nese cislo jednaci. Bez spisu je v db.posta.pisemnosti
// a cast s cislem jednacim se v ni vubec nezobrazuje; pozdeji jde zaradit do spisu (dostane cislo dokumentu spisu).
// Pole pisemnosti i dokumentu: druhDok, popis (vec), text, kdo (adresat), datum, podepisuje, prilohy (radky), cj (K c. j.).
const DRUHY_PISEMNOSTI = { dopis: 'Dopis', vyzva: 'Výzva', oznameni: 'Oznámení', zaznam: 'Úřední záznam', potvrzeni: 'Potvrzení', jiny: 'Jiný dokument' };
const druhPisemnosti = (d) => (DRUHY_PISEMNOSTI[d.druhDok] ? d.druhDok : 'dopis');
// dopis a vyzva maji blok adresata a odesilaji se; uredni zaznam je vzdy interni
const adresovana = (druh) => druh === 'dopis' || druh === 'vyzva';
// druh dokumentu ve spisu podle druhu pisemnosti: zaznam a pisemnost bez adresata jsou interni, ostatni se vypravuji
const smerPisemnosti = (druh, kdo) => (druh === 'zaznam' ? 'vlastni' : adresovana(druh) || String(kdo || '').trim() ? 'odeslany' : 'vlastni');
const volbaDruhu = (atributy, vybrany) => `<select ${atributy}>${Object.entries(DRUHY_PISEMNOSTI).map(([k, n]) => `<option value="${k}" ${k === vybrany ? 'selected' : ''}>${n}</option>`).join('')}</select>`;

DOPLNKY_DAT.push(() => { db.posta.pisemnosti ??= []; });

// ---------- prilohy ----------
// Prilohy vypsane rucne (kazda na radku) maji prednost; jinak se pocitaji soubory prilozene k dokumentu krome samotneho
// dopisu v PDF (i podepsaneho a drivejsiho zneni). Soubor dopisu pod novym nazvem (zmena c. j.) se taky nepocita.
const radkyPriloh = (d) => String(d.prilohy || '').split('\n').map((x) => x.trim()).filter(Boolean);
function souboryPriloh(d, z) {
  const dopisy = new Set([d.dopisPdf, d.podpis && d.podpis.soubor, ...(d.stareDopisy || []), z ? nazevPdfDopisu(z, d) : ''].filter(Boolean));
  return (d.soubory || []).filter((n) => !dopisy.has(n));
}
const seznamPriloh = (d, z) => (radkyPriloh(d).length ? radkyPriloh(d) : souboryPriloh(d, z));
const pocetPriloh = (d, z) => seznamPriloh(d, z).length;

// ---------- dokument ----------
function dokumentPisemnost(z, d) {
  const o = db.obec, druh = druhPisemnosti(d), p = podepisujeDopis(d);
  const prilohy = seznamPriloh(d, z);
  const kcj = z ? kCj(z, d) : String(d.cj || '').trim();
  const vyrizuje = (z && z.vyrizuje) || p.jmeno;
  const udaje = [
    z ? ['Č. j.', cisloDokumentu(z, d)] : null,
    kcj ? ['K č. j.', kcj] : null,
    ['Vyřizuje', vyrizuje],
    ['Datum', fmt(d.datum)],
    prilohy.length ? ['Počet příloh', String(prilohy.length)] : null,
  ].filter(Boolean);
  const radkyUdaju = (pole) => pole.map(([k, v]) => `<b>${k}:</b> ${esc(v)}`).join('<br>');
  const podpis = `<div class="podpisy"><span></span><div>${esc(p.jmeno)}<br>${esc(p.funkce)} obce ${esc(o.nazev)}</div></div>`;
  const seznam = prilohy.length ? `<p style="margin-top:24pt;margin-bottom:2pt"><b>Přílohy:</b></p><ol class="prilohy" style="margin-top:0;padding-left:18pt">${prilohy.map((x) => `<li>${esc(x)}</li>`).join('')}</ol>` : '';

  if (adresovana(druh)) {
    const jmeno = (d.kdo || '').replace(/<.*?>/, '').trim();
    return `<table width="100%" cellspacing="0" cellpadding="0"><tr>
      <td width="55%" style="vertical-align:top"><p style="margin:0">${radkyUdaju(udaje)}</p></td>
      <td width="45%" style="vertical-align:top"><p style="margin:0">${esc(jmeno).replace(/\n/g, '<br>')}${adresaEmailu(d.kdo) ? '<br>' + esc(adresaEmailu(d.kdo)) : ''}${d.zpusob ? `<br><i>${esc(d.zpusob)}</i>` : ''}</p></td>
    </tr></table>
    ${druh === 'vyzva' ? '<p style="margin-top:24pt;margin-bottom:0;font-size:13pt;letter-spacing:.06em"><b>VÝZVA</b></p>' : ''}
    <h2 style="margin-top:${druh === 'vyzva' ? 4 : 28}pt">${esc(d.popis)}</h2>
    ${odstavce(d.text)}
    ${podpis}${seznam}`;
  }

  const nadpis = druh === 'jiny' ? (d.popis || 'Dokument') : DRUHY_PISEMNOSTI[druh];
  const vec = druh === 'jiny' ? '' : d.popis;
  const adresat = String(d.kdo || '').replace(/<.*?>/, '').trim();
  const radky = [
    ...udaje.filter(([k]) => k !== 'Vyřizuje'),
    vec ? ['Věc', vec] : null,
    adresat ? ['Adresát', adresat.replace(/\s*\n\s*/g, ', ')] : null,
    [druh === 'zaznam' ? 'Záznam pořídil' : 'Vyřizuje', `${p.jmeno}${p.funkce ? ', ' + p.funkce : ''}`],
  ].filter(Boolean);
  return `<h1>${esc(nadpis)}</h1>
    <table width="100%" cellspacing="0" cellpadding="0" class="zapis-ucast" style="margin-top:10pt">${radky.map(([k, v]) => `<tr><td width="22%" style="vertical-align:top;padding:2pt 0"><b>${k}:</b></td><td style="padding:2pt 0">${esc(v)}</td></tr>`).join('')}</table>
    <div style="margin-top:14pt">${odstavce(d.text)}</div>
    <p style="margin-top:28pt">${vObciDne(fmt(d.datum))}</p>
    ${podpis}${seznam}`;
}
const nazevSouboruPisemnosti = (d) => ({ dopis: 'Dopis', vyzva: 'Vyzva', oznameni: 'Oznameni', zaznam: 'Zaznam', potvrzeni: 'Potvrzeni', jiny: 'Dokument' }[druhPisemnosti(d)]);

// ---------- pisemnosti bez cisla jednaciho ----------
const pisemnostPodleId = (id) => db.posta.pisemnosti.find((x) => x.id === id);
function novaPisemnost(pole = {}) {
  const x = { id: uid(), druhDok: 'dopis', datum: dnes(), kdo: '', popis: '', text: '', prilohy: '', cj: '', podepisuje: db.posta.podepisuje || podepisujeDopis({}).id || '', ...pole };
  db.posta.pisemnosti.unshift(x);
  return x;
}
const PISEMNOSTI_NAJEDNOU = 40;

function vPisemnosti() {
  const vse = [...db.posta.pisemnosti].sort((a, b) => (b.datum || '').localeCompare(a.datum || ''));
  const limit = view.pisLimit || PISEMNOSTI_NAJEDNOU;
  const radky = vse.slice(0, limit).map((x) => {
    const i = db.posta.pisemnosti.indexOf(x), c = `posta.pisemnosti.${i}`, otevrena = view.pisId === x.id, druh = druhPisemnosti(x);
    return `<div class="dok ${otevrena ? `otevreny ${objeveni('pis-otevrena', x.id)}` : ''}" id="pis-${x.id}">
      <div class="dok-hd"><span class="chip ${druh === 'zaznam' ? 'udalost' : 'urad'}">${DRUHY_PISEMNOSTI[druh]}</span><b>${esc(x.popis) || '<span class="muted">bez věci</span>'}</b>
        <span class="muted">${fmt(x.datum)}${x.kdo ? ' · ' + esc(x.kdo) : ''} · bez č. j.</span>
        <button class="link" data-act="pis-upravit" data-id="${x.id}" style="margin-left:auto">${otevrena ? 'zavřít' : 'upravit'}</button></div>
      ${otevrena ? `
      <div class="row"><label>Druh${volbaDruhu(`data-path="${c}.druhDok" data-rr`, druh)}</label>
        <label>Datum<input type="date" data-path="${c}.datum" data-rr data-povinne value="${esc(x.datum)}"></label>
        <label style="flex:2">Podepisuje${volbaPodepisujiciho(`data-path="${c}.podepisuje" data-rr`, podepisujeDopis(x).id)}</label></div>
      ${druh === 'zaznam' ? '' : `<div class="row"><label style="flex:2">Adresát${adresovana(druh) ? '' : ' (nepovinné)'}<textarea data-path="${c}.kdo" data-rr style="min-height:44px" placeholder="Jméno a adresa, každý údaj na nový řádek">${esc(x.kdo)}</textarea></label>
        ${adresovana(druh) ? `<label>K jejich č. j. (nepovinné)<input type="text" data-path="${c}.cj" data-rr value="${esc(x.cj)}"></label>` : ''}</div>`}
      <label>${druh === 'jiny' ? 'Nadpis' : 'Věc'}<input type="text" data-path="${c}.popis" data-rr value="${esc(x.popis)}"></label>
      <label>Text<textarea data-path="${c}.text" style="min-height:180px">${esc(x.text)}</textarea></label>
      <label>Přílohy (každá na samostatný řádek; počet se uvede v záhlaví)<textarea data-path="${c}.prilohy" data-rr style="min-height:44px">${esc(x.prilohy)}</textarea></label>` : (x.text ? `<p class="dok-popis">${esc(x.text.slice(0, 160))}${x.text.length > 160 ? '…' : ''}</p>` : '')}
      <p class="dok-akce"><button class="btn primary" data-act="pis-zobrazit" data-id="${x.id}">Zobrazit dokument</button>
        <select data-act-change="pis-do-spisu" data-id="${x.id}" style="width:auto;max-width:300px;margin:0"><option value="">Zařadit do spisu…</option><option value="novy">Nový spis (přidělí se č. j.)</option>${moznostiSpisu('', 40)}</select>
        ${otevrena ? `<button class="link" data-act="pis-smazat" data-id="${x.id}">Smazat</button>` : ''}</p>
    </div>`;
  }).join('');
  return `
    <div class="between">
      <div class="hd-levy"><h1>Spisy</h1>${prepinacSpisu()}<span class="rok-stitek" style="color:var(--red);font-size:18px;font-weight:500">písemnosti</span></div>
      <span class="hd-pravy"><button class="btn primary" data-act="pis-nova">+ Nová písemnost</button></span>
    </div>
    <p class="muted" style="margin-top:14px">Dopis, oznámení, výzva, úřední záznam nebo jiný dokument v podobě obecních dokumentů, bez čísla jednacího. Část s číslem jednacím se v dokumentu nezobrazí. Když písemnost později zařadíte do spisu, dostane číslo dokumentu spisu a dál se s ní pracuje tam (vypravení, PDF ve spisu).</p>
    <div class="card">${radky || '<p class="muted">Zatím tu žádná písemnost není. Novou založíte tlačítkem nahoře.</p>'}
      ${vse.length > limit ? `<p><button class="btn" data-act="pis-dalsi">Zobrazit další (${vse.length - limit})</button></p>` : ''}</div>
    ${vSlavnostni()}`;
}

// zaradi pisemnost do spisu jako jeho dokument; v seznamu pisemnosti bez c. j. uz nezustava
function pisemnostDoSpisu(x, z) {
  const druh = druhPisemnosti(x);
  const dok = pridejDokument(z, { smer: smerPisemnosti(druh, x.kdo), datum: x.datum || dnes(), zpusob: '', kdo: x.kdo, cj: x.cj || '', popis: x.popis, text: x.text,
    druhDok: druh, prilohy: x.prilohy || '', podepisuje: x.podepisuje });
  zapisProtokol(z, `Do spisu zařazena písemnost vytvořená bez č. j. (${DRUHY_PISEMNOSTI[druh].toLowerCase()} ze dne ${fmt(x.datum)})`);
  db.posta.pisemnosti.splice(db.posta.pisemnosti.indexOf(x), 1);
  return dok;
}

Object.assign(akce, {
  'pis-nova': () => { const x = novaPisemnost(); view.pisId = x.id; view.cilKarta = 'pis-' + x.id; ulozit(); },
  'pis-upravit': (d) => { view.pisId = view.pisId === d.id ? null : d.id; },
  'pis-dalsi': () => { view.pisLimit = (view.pisLimit || PISEMNOSTI_NAJEDNOU) + PISEMNOSTI_NAJEDNOU * 2; },
  'pis-smazat': (d) => {
    const x = pisemnostPodleId(d.id);
    if (!confirm(`Smazat písemnost „${x.popis || DRUHY_PISEMNOSTI[druhPisemnosti(x)]}“?`)) return false;
    db.posta.pisemnosti.splice(db.posta.pisemnosti.indexOf(x), 1); view.pisId = null; ulozit();
  },
  'pis-zobrazit': (d) => {
    const x = pisemnostPodleId(d.id), druh = druhPisemnosti(x);
    otevritDokument({ nazev: `${nazevSouboruPisemnosti(x)}-${(x.datum || dnes())}`, html: dokumentPisemnost(null, x), deska: druh === 'oznameni' || druh === 'vyzva' });
    return 'nahoru';
  },
});

document.addEventListener('change', (e) => {
  if (!e.target.dataset || e.target.dataset.actChange !== 'pis-do-spisu' || !e.target.value) return;
  const x = pisemnostPodleId(e.target.dataset.id);
  if (!x) return;
  const novy = e.target.value === 'novy';
  const z = novy ? null : spisPodleId(e.target.value);
  if (!novy && !z) return;
  const rokNovy = new Date().getFullYear();
  const varovaniVyrizeny = z && z.vyrizeno ? `\n\nPozor: spis č. j. ${cisloJednaci(z)} je už vyřízený (${fmt(z.vyrizeno)}).` : '';
  if (!confirm(novy ? `Založit pro písemnost nový spis? Dostane číslo jednací ${cisloJednaci({ poradi: dalsiPoradi(rokNovy), rok: rokNovy })}. Původní datum písemnosti (${fmt(x.datum || dnes())}) zůstane zachováno u dokumentu.`
    : `Zařadit písemnost do spisu č. j. ${cisloJednaci(z)}? Dostane číslo dokumentu spisu a ze seznamu písemností bez č. j. zmizí.${varovaniVyrizeny}`)) { e.target.value = ''; return; }
  const spis = z || novySpis({ rok: rokNovy, smer: 'vlastni', datum: dnes(), vec: x.popis, adresat: adresovana(druhPisemnosti(x)) ? x.kdo : '',
    poznamka: x.datum && x.datum.slice(0, 4) !== String(rokNovy) ? `Zařazeno ze seznamu písemností bez č. j. (původní datum: ${fmt(x.datum)}).` : '' });
  const dok = pisemnostDoSpisu(x, spis);
  view = { tab: 'spisy', prok: spis.rok, zid: spis.id, did: dok.id };
  ulozit(); render();
  $('#scroll').scrollTop = 0;
});

ZDROJE_HLEDANI.push(() => db.posta.pisemnosti.map((x) => ({ oblast: 'Pošta a spisy', text: `${DRUHY_PISEMNOSTI[druhPisemnosti(x)]} bez č. j.: ${x.popis || 'bez věci'}`, popis: [fmt(x.datum), x.kdo].filter(Boolean).join(' · '),
  dalsi: x.text, odkaz: { act: 'pis-ukaz', id: x.id } })));
akce['pis-ukaz'] = (d) => { view = { tab: 'spisy', pv: 'pisemnosti', pisId: d.id, cilKarta: 'pis-' + d.id }; };
