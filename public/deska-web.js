// Propojeni Uredni desky s webem obce (Galileo CMS): prihlaseni v okne aplikace a vyveseni dokumentu na pozadi.
// Koncept prave rozpracovaneho vyveseni se drzi mimo view (wdKoncept), aby prezil kliky i preneseni stavu.
let wdStav = null;
let wdHlaska = '';
let wdZprava = '';
let wdPracuje = false;
let wdPrihlasuje = false;
let wdKoncept = null; // { id, kategorie, nazev, vyveseno, sejmuto, zodpovida, cj, spis, titulka, presun, text, spisPrilohy: Set, noveSoubory: [{ nazev, dataBase64, velikost }] }

// Kategorie desky zna az web obce (nactou se po prihlaseni). Do te doby plati ty z mistniho profilu.

const wdPrekresli = () => { if (db && (view.tab === 'deska' || view.dokument)) render(); };
const nactiWebDeska = () => api('/api/webdeska/stav').then((s) => { wdStav = s; wdPrekresli(); }).catch(() => {});
// Napojeni je jen na web v systemu Galileo. Obci se nenabizi, dokud ho nema nastavene nebo v mistnim profilu.
const maWebDesku = () => (maProfil() && !!PROFIL.webKategorie) || !!wdStav?.url;
PO_SPUSTENI.push(nactiWebDeska);
const wdPrihlaseno = () => !!(wdStav && wdStav.prihlaseno && !wdStav.vyvoj && !wdStav.jinaSlozkaDat);
const wdKategorie = () => (wdStav && wdStav.kategorie && wdStav.kategorie.length ? wdStav.kategorie : (maProfil() && PROFIL.webKategorie) || []);

function wdOdhadKategorie(z) {
  const kat = wdKategorie();
  const najdi = (re, id) => kat.find((k) => re.test(k.label))?.value || kat.find((k) => k.value === id)?.value || '';
  if (z.druh === 'vyhlaska') return najdi(/^vyhlášky$/i, '1');
  if (['rozpocet', 'rozpocet-navrh', 'vyhled', 'vyhled-navrh', 'opatreni', 'zu', 'zu-navrh'].includes(z.druh)) return najdi(/rozpočet/i, '4');
  return najdi(/ostatní/i, '3') || kat[0]?.value || '';
}

function wdSouborySpisu(z) {
  if (!z.spis) return [];
  const s = spisPodleId(z.spis);
  if (!s || !Array.isArray(s.dokumenty)) return [];
  const out = [];
  for (const d of s.dokumenty) {
    for (const soubor of d.soubory || []) out.push({ klic: `${d.id}/${soubor}`, dok: d.id, soubor, nazev: soubor, popis: cisloDokumentu(s, d) });
  }
  return out;
}

function wdOtevritKoncept(z) {
  const spis = z.spis ? spisPodleId(z.spis) : null;
  const presuny = (wdStav && wdStav.presuny) || [];
  const vychoziPresun = z.druh === 'vyhlaska' ? (presuny.find((p) => /obecně závazné vyhlášky/i.test(p.label))?.value || '') : '';
  const soubory = wdSouborySpisu(z);
  wdHlaska = '';
  wdKoncept = {
    id: z.id,
    kategorie: wdOdhadKategorie(z),
    nazev: deskaNazev(z),
    vyveseno: z.vyveseno || dnes(),
    sejmuto: deskaPlan(z) || '',
    zodpovida: db.obec.nazev ? nazevObceCely() : '',
    cj: z.cj || (spis ? cisloJednaci(spis) : ''),
    spis: spis ? cisloJednaci(spis) : '',
    titulka: true,
    presun: vychoziPresun,
    text: '',
    spisPrilohy: new Set(soubory.filter((x) => /\.pdf$/i.test(x.nazev)).map((x) => x.klic)),
    noveSoubory: [],
  };
  if (!wdStav) nactiWebDeska();
}

function wdNactiPoleZDom() {
  if (!wdKoncept) return;
  const el = (id) => document.getElementById(id);
  if (el('wd-kat')) wdKoncept.kategorie = el('wd-kat').value;
  if (el('wd-nazev')) wdKoncept.nazev = el('wd-nazev').value;
  if (el('wd-vyveseno')) wdKoncept.vyveseno = el('wd-vyveseno').value;
  if (el('wd-sejmuto')) wdKoncept.sejmuto = el('wd-sejmuto').value;
  if (el('wd-zodpovida')) wdKoncept.zodpovida = el('wd-zodpovida').value;
  if (el('wd-cj')) wdKoncept.cj = el('wd-cj').value;
  if (el('wd-spis')) wdKoncept.spis = el('wd-spis').value;
  if (el('wd-titulka')) wdKoncept.titulka = el('wd-titulka').checked;
  if (el('wd-presun')) wdKoncept.presun = el('wd-presun').value;
  if (el('wd-text')) wdKoncept.text = el('wd-text').value;
}

function vDeskaWebNastaveni() {
  if (!wdStav) { nactiWebDeska(); return '<div class="card"><p class="muted">Načítám stav napojení na web obce…</p></div>'; }
  const s = wdStav;
  const hlaska = wdHlaska && !wdKoncept ? `<p class="hlaska" id="wd-hlaska">${esc(wdHlaska)}</p>` : '';
  const zprava = wdZprava && !wdKoncept ? `<p class="hlaska" id="wd-zprava">${esc(wdZprava)}</p>` : '';
  if (s.vyvoj) {
    return `<div class="card import ${objeveni('deska-web', 'panel')}"><div class="between"><h2>Napojení na web obce</h2><button class="link" data-act="wd-panel">zavřít</button></div>
      <p class="muted" style="margin-top:6px">Vývojová verze se k ostrému webu obce nepřipojuje, aby se zkušební data nedostala na veřejnou úřední desku.</p></div>`;
  }
  const p = s.posledni;
  const kdy = p ? new Date(p.cas).toLocaleString('cs-CZ', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
  let stavTag = '<span class="tag plain" id="wd-stav">nepřihlášeno</span>';
  if (s.prihlaseno && s.jinaSlozkaDat) stavTag = '<span class="tag warn" id="wd-stav">pozastaveno</span>';
  else if (s.prihlaseno) stavTag = '<span class="tag ok" id="wd-stav">přihlášeno</span>';

  return `<div class="card import ${objeveni('deska-web', 'panel')}">
    <div class="between"><h2>Napojení na web obce ${stavTag}</h2><button class="link" data-act="wd-panel">zavřít</button></div>
    ${s.prihlaseno && s.jinaSlozkaDat
      ? '<p style="margin-top:6px">Tato složka dat je kopie jiné složky. Aby se odsud omylem nezveřejňovala stará data, přihlaste se k webu znovu.</p>'
      : `<p class="muted" style="margin-top:6px">Po přihlášení můžete dokumenty z úřední desky posílat přímo na web obce včetně PDF příloh. Přihlášení proběhne jednou v okně webu (kvůli ochraně reCAPTCHA), další odesílání už běží na pozadí.</p>`}
    ${p ? `<p class="muted">Naposledy vyvěšeno ${esc(kdy)}: „${esc(p.nazev)}“${p.priloh ? ` (${kolik(p.priloh, 'příloha', 'přílohy', 'příloh')})` : ''} · <a href="${esc(p.verejnaUrl)}" target="_blank" rel="noopener">otevřít web</a></p>` : ''}
    ${zprava}${hlaska}
    <p>
      <button class="btn ${wdPrihlaseno() ? '' : 'primary'}" data-act="wd-prihlasit" ${wdPrihlasuje || wdPracuje ? 'disabled' : ''}>${wdPrihlasuje ? 'Čekám na přihlášení…' : wdPrihlaseno() ? 'Přihlásit znovu' : 'Přihlásit k webu'}</button>
      ${wdPrihlaseno() ? `<button class="btn" data-act="wd-overit" ${wdPracuje ? 'disabled' : ''}>Ověřit připojení</button>` : ''}
      ${s.prihlaseno ? `<button class="btn" data-act="wd-odhlasit" ${wdPracuje ? 'disabled' : ''}>Odhlásit</button>` : ''}
    </p>
    <details style="margin-top:10px" ${s.url ? '' : 'open'}><summary class="muted">Adresa webu (${esc(s.url || 'nevyplněná')}${esc(s.cestaDesky)})</summary>
      <div class="row" style="margin-top:8px">
        <label style="flex:2">Adresa webu<input type="text" id="wd-url" value="${esc(s.url || webObceUrl())}" placeholder="https://www.obec.cz"></label>
        <label style="flex:2">Cesta úřední desky v administraci<input type="text" id="wd-cesta" value="${esc(s.cestaDesky)}" placeholder="/admin/content/urad/uredni-deska"></label>
      </div>
      <p><button class="btn" data-act="wd-nastav">Uložit adresu</button></p>
    </details>
  </div>`;
}

function vDeskaWebStavZaznamu(z) {
  if (!z.web) return '';
  return `<p class="muted" style="margin:8px 0 0">Na webu vyvěšeno ${fmt(z.web.datum)}${z.web.priloh ? ` (${kolik(z.web.priloh, 'příloha', 'přílohy', 'příloh')})` : ''}
    ${z.web.verejnaUrl ? ` · <a href="${esc(z.web.verejnaUrl)}" target="_blank" rel="noopener">otevřít na webu</a>` : ''}
    ${z.web.adminUrl ? ` · <a href="${esc(z.web.adminUrl)}" target="_blank" rel="noopener">upravit v administraci</a>` : ''}</p>`;
}

function vDeskaWebFormular(z) {
  if (!wdKoncept || wdKoncept.id !== z.id) return '';
  if (!wdStav) { nactiWebDeska(); return '<div class="card import"><p class="muted">Načítám stav napojení na web…</p></div>'; }
  const k = wdKoncept;
  const s = wdStav;
  const kat = wdKategorie();
  const presuny = s.presuny || [];
  const spisSoubory = wdSouborySpisu(z);
  const hlaska = wdHlaska ? `<p class="hlaska" id="wd-chyba">${esc(wdHlaska)}</p>` : '';

  if (s.vyvoj) {
    return `<div class="card import" id="wd-form"><p class="muted">Vývojová verze na ostrý web obce neodesílá.</p>
      <p><button class="btn" data-act="wd-zavrit">Zavřít</button></p></div>`;
  }

  return `<div class="card import ${objeveni('wd-form', z.id)}" id="wd-form" style="margin-top:12px">
    <div class="between"><h2>Vyvěsit na web obce</h2><button class="link" data-act="wd-zavrit">zavřít</button></div>
    ${!wdPrihlaseno() ? `<p class="hlaska" style="margin-top:8px">K webu obce teď nejste přihlášení. Nejprve se přihlaste — rozpracovaný formulář zůstane vyplněný.
      <button class="btn primary" data-act="wd-prihlasit" style="margin-left:8px" ${wdPrihlasuje ? 'disabled' : ''}>${wdPrihlasuje ? 'Čekám na přihlášení…' : 'Přihlásit k webu'}</button></p>` : ''}
    ${hlaska}
    <div class="row" style="margin-top:8px">
      <label style="flex:2">Kategorie na webu<select id="wd-kat">${kat.map((x) => `<option value="${esc(x.value)}" ${x.value === k.kategorie ? 'selected' : ''}>${esc(x.label)}</option>`).join('')}</select></label>
      <label style="flex:3">Název na webu<input type="text" id="wd-nazev" value="${esc(k.nazev)}"></label>
    </div>
    <div class="row">
      <label>Datum vyvěšení<input type="date" id="wd-vyveseno" value="${esc(k.vyveseno)}"></label>
      <label>Datum sejmutí<input type="date" id="wd-sejmuto" value="${esc(k.sejmuto)}"></label>
      <label>Zodpovídá<input type="text" id="wd-zodpovida" value="${esc(k.zodpovida)}"></label>
    </div>
    <div class="row">
      <label>Číslo jednací<input type="text" id="wd-cj" value="${esc(k.cj)}"></label>
      <label>Spisová značka<input type="text" id="wd-spis" value="${esc(k.spis)}"></label>
      ${presuny.length ? `<label style="flex:2">Po sejmutí přesunout do<select id="wd-presun"><option value="">— nepřesouvat —</option>${presuny.map((p) => `<option value="${esc(p.value)}" ${p.value === k.presun ? 'selected' : ''}>${esc(p.skupina ? p.skupina + ' – ' : '')}${esc(p.label)}</option>`).join('')}</select></label>` : ''}
    </div>
    <label class="inline"><input type="checkbox" id="wd-titulka" ${k.titulka ? 'checked' : ''}> Zobrazit jako novinku na titulní stránce webu</label>
    <label>Doprovodný text (nepovinný)<textarea id="wd-text" style="min-height:46px" placeholder="Stručný text nad odkazy na PDF…">${esc(k.text)}</textarea></label>
    ${spisSoubory.length ? `<div style="margin-top:8px"><span class="muted">Přílohy z navázaného spisu:</span>
      ${spisSoubory.map((f) => `<label class="inline"><input type="checkbox" data-wd-spis-soubor="${esc(f.klic)}" ${k.spisPrilohy.has(f.klic) ? 'checked' : ''}> ${esc(f.nazev)} <span class="muted">(${esc(f.popis)})</span></label>`).join('')}
    </div>` : ''}
    <div style="margin-top:8px">
      <label>Přidat PDF z počítače<input type="file" id="wd-soubor" accept=".pdf,application/pdf" multiple></label>
      ${k.noveSoubory.length ? `<ul style="margin:6px 0 0;padding-left:18px">${k.noveSoubory.map((f, i) => `<li>${esc(f.nazev)} <span class="muted">(${Math.max(1, Math.round(f.velikost / 1024))} kB)</span> <button class="link" data-act="wd-odebrat-soubor" data-i="${i}">odebrat</button></li>`).join('')}</ul>` : ''}
    </div>
    <p class="dok-akce">
      <button class="btn primary" data-act="wd-odeslat" data-id="${z.id}" ${wdPracuje || !wdPrihlaseno() ? 'disabled' : ''}>${wdPracuje ? 'Nahrávám a vyvěšuji…' : 'Odeslat na web'}</button>
      <button class="btn" data-act="wd-zavrit" ${wdPracuje ? 'disabled' : ''}>Zrušit</button>
    </p>
  </div>`;
}

// v evidenci desky maji usneseni stejny zdroj jako drive, kdy verze pro web nebyla
const wdDruhDokumentu = (typ) => (typ === 'usneseni-web' ? 'usneseni' : typ);
function wdOtevritDokKoncept(d) {
  const zas = db.zasedani.find((x) => x.id === d.zasedaniId);
  if (!zas) return;
  const zdroj = d.typ === 'pozvanka' ? 'zasedani:' + zas.id : `zasedani:${zas.id}:${wdDruhDokumentu(d.typ)}`;
  const exist = deskaPodleZdroje(zdroj)[0];
  const kat = wdKategorie();
  const najdi = (re, id) => kat.find((k) => re.test(k.label))?.value || kat.find((k) => k.value === id)?.value || '';
  const nazev = d.typ === 'pozvanka'
    ? `Pozvánka na ${zas.ustavujici ? 'ustavující' : zas.cislo + '.'} zasedání zastupitelstva ${fmt(zas.datum)}`
    : d.typ === 'usneseni-web'
      ? `Usnesení z ${nazevZasedani(zas)} zastupitelstva ${fmt(zas.datum)}`
      : `Zápis z ${nazevZasedani(zas)} zastupitelstva ${fmt(zas.datum)}`;
  const kategorie = d.typ === 'usneseni-web' ? najdi(/^usnesení$/i, '2') : najdi(/ostatní/i, '3') || kat[0]?.value || '';
  const vyveseno = exist?.vyveseno || dnes();
  const sejmuto = d.typ === 'pozvanka' ? (exist?.do || (zas.datum ? plusDny(zas.datum, 1) : '')) : (exist?.do || plusDny(vyveseno, 16));
  wdHlaska = '';
  wdZprava = '';
  wdKoncept = {
    rezim: 'dokument',
    id: `${zas.id}:${d.typ}`,
    zasedaniId: zas.id,
    typ: d.typ,
    kategorie,
    nazev: exist?.nazev || nazev,
    vyveseno,
    sejmuto,
    zodpovida: db.obec.nazev ? nazevObceCely() : '',
    cj: exist?.cj || '',
    spis: '',
    titulka: true,
    presun: '',
    text: '',
    spisPrilohy: new Set(),
    noveSoubory: [],
  };
  if (!wdStav) nactiWebDeska();
}

function vDeskaWebDokFormular(d) {
  const zas = db.zasedani.find((x) => x.id === d.zasedaniId);
  if (!zas) return '';
  const zdroj = d.typ === 'pozvanka' ? 'zasedani:' + zas.id : `zasedani:${zas.id}:${wdDruhDokumentu(d.typ)}`;
  const exist = deskaPodleZdroje(zdroj)[0];
  const otevreny = wdKoncept && wdKoncept.rezim === 'dokument' && wdKoncept.id === `${zas.id}:${d.typ}`;
  const zprava = wdZprava && !otevreny ? `<p class="hlaska noprint" id="wd-dok-zprava">${esc(wdZprava)}${exist?.web?.verejnaUrl ? ` · <a href="${esc(exist.web.verejnaUrl)}" target="_blank" rel="noopener">otevřít na webu</a>` : ''}${exist?.web?.adminUrl ? ` · <a href="${esc(exist.web.adminUrl)}" target="_blank" rel="noopener">upravit v administraci</a>` : ''}</p>` : '';
  if (!otevreny) return zprava;
  if (!wdStav) { nactiWebDeska(); return '<div class="card import noprint"><p class="muted">Načítám stav napojení na web…</p></div>'; }
  const k = wdKoncept;
  const s = wdStav;
  const kat = wdKategorie();
  const hlaska = wdHlaska ? `<p class="hlaska" id="wd-chyba">${esc(wdHlaska)}</p>` : '';
  if (s.vyvoj) {
    return `<div class="card import noprint" id="wd-form"><p class="muted">Vývojová verze na ostrý web obce neodesílá.</p>
      <p><button class="btn" data-act="wd-zavrit">Zavřít</button></p></div>`;
  }
  const pdfNazev = `${d.nazev}${d.vr ? '-uredni-deska' : ''}.pdf`;
  return `<div class="card import noprint ${objeveni('wd-form', k.id)}" id="wd-form" style="margin-bottom:16px">
    <div class="between"><h2>${d.typ === 'pozvanka' ? 'Vyvěsit pozvánku na úřední desku (web)' : 'Vyvěsit dokument na web obce'}</h2><button class="link" data-act="wd-zavrit">zavřít</button></div>
    ${!wdPrihlaseno() ? `<p class="hlaska" style="margin-top:8px">K webu obce teď nejste přihlášení. Nejprve se přihlaste — rozpracovaný formulář zůstane vyplněný.
      <button class="btn primary" data-act="wd-prihlasit" style="margin-left:8px" ${wdPrihlasuje ? 'disabled' : ''}>${wdPrihlasuje ? 'Čekám na přihlášení…' : 'Přihlásit k webu'}</button></p>` : ''}
    ${hlaska}
    <p class="muted" style="margin-top:6px">Aplikace automaticky vytvoří PDF z aktuálního náhledu níže (<b>${esc(pdfNazev)}</b>), nahraje ho na web a ${d.typ === 'pozvanka' ? 'zapíše vyvěšení do evidence úřední desky, do pozvánky i do závěru zápisu' : 'zapíše zveřejnění do evidence úřední desky'}.</p>
    <div class="row" style="margin-top:8px">
      <label style="flex:2">Kategorie na webu<select id="wd-kat">${kat.map((x) => `<option value="${esc(x.value)}" ${x.value === k.kategorie ? 'selected' : ''}>${esc(x.label)}</option>`).join('')}</select></label>
      <label style="flex:3">Název na webu<input type="text" id="wd-nazev" value="${esc(k.nazev)}"></label>
    </div>
    <div class="row">
      <label>Datum vyvěšení<input type="date" id="wd-vyveseno" value="${esc(k.vyveseno)}"></label>
      <label>Datum sejmutí<input type="date" id="wd-sejmuto" value="${esc(k.sejmuto)}"></label>
      <label>Zodpovídá<input type="text" id="wd-zodpovida" value="${esc(k.zodpovida)}"></label>
    </div>
    <label class="inline"><input type="checkbox" id="wd-titulka" ${k.titulka ? 'checked' : ''}> Zobrazit jako novinku na titulní stránce webu</label>
    <label>Doprovodný text (nepovinný)<textarea id="wd-text" style="min-height:42px" placeholder="Stručný text nad odkazem na PDF…">${esc(k.text)}</textarea></label>
    <div style="margin-top:8px">
      <label>Přidat další PDF přílohu z počítače (nepovinné)<input type="file" id="wd-soubor" accept=".pdf,application/pdf" multiple></label>
      ${k.noveSoubory.length ? `<ul style="margin:6px 0 0;padding-left:18px">${k.noveSoubory.map((f, i) => `<li>${esc(f.nazev)} <span class="muted">(${Math.max(1, Math.round(f.velikost / 1024))} kB)</span> <button class="link" data-act="wd-odebrat-soubor" data-i="${i}">odebrat</button></li>`).join('')}</ul>` : ''}
    </div>
    <p class="dok-akce">
      <button class="btn primary" data-act="wd-dok-odeslat" ${wdPracuje || !wdPrihlaseno() ? 'disabled' : ''}>${wdPracuje ? 'Vytvářím PDF a vyvěšuji…' : 'Vyvěsit na web'}</button>
      <button class="btn" data-act="wd-zavrit" ${wdPracuje ? 'disabled' : ''}>Zrušit</button>
    </p>
  </div>`;
}

function wdBlobNaBase64(blob) {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => { const s = String(fr.result || ''); const i = s.indexOf(','); resolve(i >= 0 ? s.slice(i + 1) : ''); };
    fr.onerror = () => reject(new Error('PDF se nepodařilo připravit k odeslání.'));
    fr.readAsDataURL(blob);
  });
}

Object.assign(akce, {
  'wd-dok-otevrit': () => {
    const d = view.dokument;
    if (!d || !d.zasedaniId) return false;
    if (wdKoncept && wdKoncept.rezim === 'dokument' && wdKoncept.id === `${d.zasedaniId}:${d.typ}`) { wdKoncept = null; wdHlaska = ''; return; }
    wdOtevritDokKoncept(d);
  },
  'wd-dok-odeslat': () => {
    const d = view.dokument;
    if (!d || !d.zasedaniId || !wdKoncept || wdPracuje) return false;
    if (jeProWeb(d.typ) && !webOvereno(d)) return false;
    const zas = db.zasedani.find((x) => x.id === d.zasedaniId);
    if (!zas) return false;
    wdNactiPoleZDom();
    const k = wdKoncept;
    wdPracuje = true; wdHlaska = ''; render();
    let html = htmlDokumentu(d);
    if (d.typ === 'pozvanka' && k.vyveseno) {
      html = html.replace(/(Vyvěšeno na úřední desce[^:]*:\s*)\.{6,}/, `$1${fmt(k.vyveseno)}`);
    }
    const pdfNazev = `${d.nazev}${d.vr ? '-uredni-deska' : ''}.pdf`;
    fetch('/api/dokument-pdf', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ html: htmlProExport(html), zapati: patickaText(), sirka: !!d.sirka }),
    })
      .then((r) => (r.ok ? r.blob() : r.text().then((t) => { throw new Error(t); })))
      .then((blob) => wdBlobNaBase64(blob))
      .then((dataBase64) => {
        const prilohy = [{ nazev: pdfNazev, dataBase64 }, ...k.noveSoubory.map((f) => ({ nazev: f.nazev, dataBase64: f.dataBase64 }))];
        return api('/api/webdeska/vyvesit', {
          kategorie: k.kategorie,
          nazev: k.nazev,
          vyveseno: k.vyveseno,
          sejmuto: k.sejmuto,
          zodpovida: k.zodpovida,
          cj: k.cj,
          spis: k.spis,
          titulka: k.titulka,
          presun: k.presun,
          text: k.text,
          prilohy,
        });
      })
      .then((v) => {
        wdPracuje = false;
        wdStav = v.stav || wdStav;
        const zdroj = d.typ === 'pozvanka' ? 'zasedani:' + zas.id : `zasedani:${zas.id}:${wdDruhDokumentu(d.typ)}`;
        let z = deskaPodleZdroje(zdroj)[0];
        if (!z) {
          z = deskaVyvesit({
            druh: d.typ === 'pozvanka' ? 'zasedani' : 'jine',
            nazev: k.nazev,
            zdroj,
            vyveseno: k.vyveseno,
            do: k.sejmuto || (d.typ === 'pozvanka' && zas.datum ? plusDny(zas.datum, 1) : ''),
            elektronicky: true,
          });
        } else {
          z.nazev = k.nazev;
          z.vyveseno = k.vyveseno;
          if (k.sejmuto) z.do = k.sejmuto;
          z.elektronicky = true;
        }
        z.web = { id: v.webId || '', adminUrl: v.adminUrl || '', verejnaUrl: v.verejnaUrl || '', datum: dnes(), kategorie: k.kategorie, priloh: v.priloh || 1 };
        if (d.typ === 'zapis-web') zas.zverejneno = true;
        d.html = dokument(zas, d.typ);
        wdKoncept = null;
        wdHlaska = '';
        wdZprava = `Dokument „${k.nazev}“ byl vyvěšen na web a zapsán do evidence úřední desky.`;
        ulozit();
        render();
      })
      .catch((e) => {
        wdPracuje = false;
        wdHlaska = e.message;
        nactiWebDeska();
        render();
      });
    return false;
  },
  'wd-panel': () => { view.deskaWeb = !view.deskaWeb; if (view.deskaWeb && !wdStav) nactiWebDeska(); },
  'wd-otevrit': (d) => {
    const z = deskaZaznam(d.id);
    if (!z) return;
    if (wdKoncept && wdKoncept.id === z.id) { wdKoncept = null; wdHlaska = ''; return; }
    wdOtevritKoncept(z);
  },
  'wd-zavrit': () => { wdKoncept = null; wdHlaska = ''; },
  'wd-nastav': () => {
    wdHlaska = '';
    api('/api/webdeska/nastav', { url: $('#wd-url')?.value, cestaDesky: $('#wd-cesta')?.value })
      .then((s) => { wdStav = s; wdHlaska = ''; render(); })
      .catch((e) => { wdHlaska = e.message; render(); });
    return false;
  },
  'wd-prihlasit': () => {
    wdNactiPoleZDom();
    wdPrihlasuje = true; wdHlaska = ''; render();
    api('/api/webdeska/prihlasit', {})
      .then((v) => {
        wdPrihlasuje = false;
        wdStav = v.stav || wdStav;
        if (v.chyba) wdHlaska = v.chyba;
        else if (v.zruseno) wdHlaska = 'Přihlášení bylo zrušeno.';
        else wdHlaska = '';
        render();
      })
      .catch((e) => { wdPrihlasuje = false; wdHlaska = e.message; render(); });
    return false;
  },
  'wd-overit': () => {
    wdPracuje = true; wdHlaska = ''; wdZprava = ''; render();
    api('/api/webdeska/overit', {})
      .then((s) => { wdPracuje = false; wdStav = s; wdHlaska = ''; wdZprava = 'Připojení k webu obce je v pořádku.'; render(); })
      .catch((e) => { wdPracuje = false; wdHlaska = e.message; nactiWebDeska(); render(); });
    return false;
  },
  'wd-odhlasit': () => {
    wdPracuje = true; wdHlaska = ''; render();
    api('/api/webdeska/odhlasit', {})
      .then((s) => { wdPracuje = false; wdStav = s; render(); })
      .catch((e) => { wdPracuje = false; wdHlaska = e.message; render(); });
    return false;
  },
  'wd-odebrat-soubor': (d) => {
    wdNactiPoleZDom();
    if (wdKoncept) wdKoncept.noveSoubory.splice(+d.i, 1);
  },
  'wd-odeslat': (d) => {
    const z = deskaZaznam(d.id);
    if (!z || !wdKoncept || wdPracuje) return false;
    wdNactiPoleZDom();
    const k = wdKoncept;
    const spisSoubory = wdSouborySpisu(z).filter((f) => k.spisPrilohy.has(f.klic)).map((f) => ({ dok: f.dok, soubor: f.soubor, nazev: f.nazev }));
    const prilohy = [...spisSoubory, ...k.noveSoubory.map((f) => ({ nazev: f.nazev, dataBase64: f.dataBase64 }))];
    wdPracuje = true; wdHlaska = ''; render();
    api('/api/webdeska/vyvesit', {
      kategorie: k.kategorie,
      nazev: k.nazev,
      vyveseno: k.vyveseno,
      sejmuto: k.sejmuto,
      zodpovida: k.zodpovida,
      cj: k.cj,
      spis: k.spis,
      titulka: k.titulka,
      presun: k.presun,
      text: k.text,
      prilohy,
    }).then((v) => {
      wdPracuje = false;
      wdStav = v.stav || wdStav;
      z.web = { id: v.webId || '', adminUrl: v.adminUrl || '', verejnaUrl: v.verejnaUrl || '', datum: dnes(), kategorie: k.kategorie, priloh: v.priloh || 0 };
      z.elektronicky = true;
      wdKoncept = null;
      wdHlaska = '';
      wdZprava = `Dokument „${k.nazev}“ byl vyvěšen na web obce.`;
      ulozit();
      render();
    }).catch((e) => {
      wdPracuje = false;
      wdHlaska = e.message;
      nactiWebDeska();
      render();
    });
    return false;
  },
});

// Vyber PDF z pocitace a prepinani priloh ze spisu udrzuje koncept bez ztraty napsanych poli
document.addEventListener('change', (e) => {
  if (!wdKoncept) return;
  if (e.target.dataset && e.target.dataset.wdSpisSoubor) {
    wdNactiPoleZDom();
    const klic = e.target.dataset.wdSpisSoubor;
    if (e.target.checked) wdKoncept.spisPrilohy.add(klic);
    else wdKoncept.spisPrilohy.delete(klic);
    return;
  }
  if (e.target.id === 'wd-soubor' && e.target.files && e.target.files.length) {
    wdNactiPoleZDom();
    const soubory = [...e.target.files];
    Promise.all(soubory.map((f) => new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => {
        const s = String(fr.result || '');
        const carka = s.indexOf(',');
        resolve({ nazev: f.name, dataBase64: carka >= 0 ? s.slice(carka + 1) : '', velikost: f.size });
      };
      fr.onerror = () => reject(new Error(`Soubor ${f.name} se nepodařilo načíst.`));
      fr.readAsDataURL(f);
    }))).then((nove) => {
      if (!wdKoncept) return;
      wdKoncept.noveSoubory.push(...nove);
      render();
    }).catch((err) => { wdHlaska = err.message; render(); });
  }
});
