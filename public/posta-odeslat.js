// Odeslani e-mailu nebo datove zpravy primo z aplikace bez cisla jednaciho,
// s volitelnou moznosti zaradit zpravu po odeslani k existujicimu nebo novemu spisu (c. j.).
let odeslatKoncept = null;
let odeslatPracuje = false;
let odeslatHlaska = '';

function novyOdeslatKoncept() {
  return { id: uid(), kanal: 'email', ucet: hlavniEmail(), komu: '', kopie: '', schranka: '', predmet: '', text: '', html: '', kcj: '', soubory: [], zaradit: 'bez', spisId: '' };
}
const zajistiOdeslatKoncept = () => (odeslatKoncept ||= novyOdeslatKoncept());

function sejmiOdeslatKoncept() {
  const k = zajistiOdeslatKoncept();
  const v = (id) => { const el = document.getElementById(id); return el ? el.value : null; };
  for (const [pole, id] of [['ucet', 'od-ucet'], ['komu', 'od-komu'], ['kopie', 'od-kopie'], ['schranka', 'od-schranka'], ['predmet', 'od-predmet'], ['kcj', 'od-kcj'], ['zaradit', 'od-zaradit'], ['spisId', 'od-spis']]) {
    const h = v(id);
    if (h !== null) k[pole] = h;
  }
  const ed = document.getElementById('od-editor');
  if (ed) {
    k.html = ed.innerHTML;
    k.text = (ed.innerText || ed.textContent || '').replace(/\r\n/g, '\n');
  }
}

// Bezpecne sestaveni HTML verze e-mailu z obsahu editoru (odesila se spolecne s cistym textem).
function emailHtmlZEditoru(html) {
  const ciste = String(html || '').trim();
  if (!ciste || !/<(b|strong|i|em|u|ul|ol|li|a\s|br|div|p)/i.test(ciste)) return '';
  return `<div style="font-family:'Segoe UI',Calibri,Arial,sans-serif;font-size:14px;line-height:1.5;color:#1d1b19">${ciste}</div>`;
}

DOPLNKY_DAT.push(() => {
  db.posta ??= { zaznamy: [], zkratka: '', pisemnosti: [], odeslaneBezCj: [] };
  db.posta.odeslaneBezCj ??= [];
});

function vOdeslatZpravu() {
  const k = zajistiOdeslatKoncept();
  nactiEmailUcty();
  nactiDsNast();
  const ucty = EMAIL_UCTY.filter((u) => emailNast[u] && (emailNast[u].demo || (emailNast[u].smtpHost && emailNast[u].user && emailNast[u].maHeslo)));
  const emailPripraven = ucty.length > 0;
  const vybranyUcet = ucty.includes(k.ucet) ? k.ucet : (ucty[0] || hlavniEmail());
  k.ucet = vybranyUcet;
  const dsPripravena = !!(dsNast && (dsNast.demo || (dsNast.user && dsNast.maHeslo)));

  const prilohyHtml = k.soubory.length
    ? `<div class="dok-soubory-seznam" style="margin:8px 0">${k.soubory.map((n, i) => `<span>${esc(n)} <button class="link" data-act="od-soubor-smazat" data-i="${i}">odebrat</button></span>`).join('')}</div>`
    : '<p class="muted" style="margin:6px 0">Žádné přílohy.</p>';

  const historie = (db.posta.odeslaneBezCj || []).slice().reverse();
  const historieHtml = historie.length ? `
    <div class="card">
      <h2>Odeslané zprávy bez č. j. (${historie.length})</h2>
      <table>
        <tr><th>Datum</th><th>Kanál</th><th>Příjemce</th><th>Věc</th><th>Zařazení</th></tr>
        ${historie.map((x) => `<tr>
          <td>${fmt(x.datum)}</td>
          <td>${x.kanal === 'datovka' ? 'Datová schránka' : 'E-mail'}</td>
          <td>${esc(x.komu)}</td>
          <td><b>${esc(x.predmet || '(bez předmětu)')}</b>${x.soubory?.length ? `<br><span class="muted">${esc(x.soubory.join(', '))}</span>` : ''}${x.dsId ? `<br><span class="muted">ID DZ: ${esc(x.dsId)}</span>` : ''}</td>
          <td><select data-act-change="od-do-spisu" data-id="${x.id}" style="width:auto;max-width:240px;margin:0">
            <option value="">Zařadit k č. j.…</option>
            <option value="novy">Nový spis (přidělí se č. j.)</option>
            ${moznostiSpisu('', 36)}
          </select></td>
        </tr>`).join('')}
      </table>
    </div>` : '';

  const koncepty = db.posta.koncepty || [];
  const konceptyHtml = koncepty.length ? `
    <div class="card">
      <h2>Uložené koncepty (${koncepty.length})</h2>
      <table>
        <tr><th>Uloženo</th><th>Kanál</th><th>Příjemce</th><th>Předmět / věc</th><th></th></tr>
        ${koncepty.map((c, i) => `<tr>
          <td style="white-space:nowrap">${fmt(c.ulozeno || '')}</td>
          <td>${c.kanal === 'datovka' ? 'Datovka' : 'E-mail'}</td>
          <td>${esc(c.kanal === 'datovka' ? c.schranka : c.komu) || '<span class="muted">—</span>'}</td>
          <td><b>${esc(c.predmet || '(bez předmětu)')}</b>${c.soubory?.length ? `<br><span class="muted">${esc(c.soubory.join(', '))}</span>` : ''}</td>
          <td style="white-space:nowrap"><button class="btn" data-act="od-koncept-otevrit" data-i="${i}">Otevřít</button> <button class="link" data-act="od-koncept-smazat" data-i="${i}">smazat</button></td>
        </tr>`).join('')}
      </table>
    </div>` : '';

  const sablony = db.posta.sablony || [];
  return `
    ${datalistKontaktuHtml()}
    <div class="between">
      <h1>Pošta <span class="rok">nová zpráva</span></h1>
      <span>${prepinacPosty()}</span>
    </div>
    <p class="muted" style="margin:8px 0 22px;line-height:1.5">Odeslání e-mailu nebo datové zprávy bez čísla jednacího, případně s rovnou volbou zařazení ke spisu (č. j.).</p>

    <div class="card">
      <div class="between" style="margin-bottom:16px;flex-wrap:wrap;gap:10px">
        <div class="prepinac">
          <button type="button" class="${k.kanal === 'email' ? 'on' : ''}" data-act="od-kanal" data-k="email">E-mail</button>
          <button type="button" class="${k.kanal === 'datovka' ? 'on' : ''}" data-act="od-kanal" data-k="datovka">Datová schránka</button>
        </div>
        ${k.kanal === 'email' && sablony.length ? `<select data-act-change="od-sablona" style="width:auto;margin:0"><option value="">Vložit šablonu…</option>${sablony.map((s) => `<option value="${esc(s.id)}">${esc(s.nazev)}</option>`).join('')}</select>` : ''}
      </div>

      ${k.kanal === 'email' ? `
        ${ucty.length > 1 ? `<label style="max-width:320px">Odeslat ze schránky<select id="od-ucet">${ucty.map((u) => `<option value="${u}" ${u === vybranyUcet ? 'selected' : ''}>${esc(emailNast[u]?.odesilatel || emailNast[u]?.user || u)}</option>`).join('')}</select></label>` : ''}
        <div class="row">
          <label style="flex:2">Komu (e-mail, více adres oddělte čárkou)<input type="text" id="od-komu" list="posta-kontakty-email" value="${esc(k.komu)}" placeholder="např. novak@seznam.cz"></label>
          <label>Kopie (nepovinné)<input type="text" id="od-kopie" list="posta-kontakty-email" value="${esc(k.kopie)}"></label>
        </div>
        <label>Předmět<input type="text" id="od-predmet" value="${esc(k.predmet)}" placeholder="Předmět e-mailu"></label>
        <div class="od-editor-obal">
          <div class="od-editor-hd">
            <span class="od-editor-stit">Text e-mailu</span>
            <span class="od-lista" role="toolbar" aria-label="Formátování textu e-mailu">
              <button type="button" class="fmt" data-od-fmt="bold" title="Tučné (Ctrl+B)"><b>B</b></button>
              <button type="button" class="fmt" data-od-fmt="italic" title="Kurzíva (Ctrl+I)"><i>I</i></button>
              <button type="button" class="fmt" data-od-fmt="underline" title="Podtržené (Ctrl+U)"><u>U</u></button>
              <button type="button" class="fmt" data-od-fmt="insertUnorderedList" title="Odrážky">• odrážky</button>
              <button type="button" class="fmt" data-od-fmt="insertOrderedList" title="Číslovaný seznam">1. seznam</button>
              <button type="button" class="fmt" data-od-fmt="link" title="Vložit odkaz">Odkaz</button>
              <button type="button" class="fmt" data-od-fmt="removeFormat" title="Odebrat formátování">Vymazat styl</button>
            </span>
          </div>
          <div id="od-editor" class="od-editor" contenteditable="true" role="textbox" aria-multiline="true" aria-label="Text e-mailu" data-placeholder="Dobrý den,…">${k.html || esc(k.text).replace(/\n/g, '<br>')}</div>
        </div>
        ${!emailPripraven ? '<p class="muted">E-mailová schránka není v aplikaci připojená k odesílání (Pošta → Zprávy → Nastavení e-mailu).</p>' : ''}
        ${emailNast[vybranyUcet]?.demo ? '<p class="muted">Zkušební režim: e-mail se ve skutečnosti neodešle, jen se vyzkouší postup.</p>' : ''}
      ` : `
        <div class="row" style="align-items:flex-end">
          <label>ID datové schránky příjemce<input type="text" id="od-schranka" list="posta-kontakty-ds" value="${esc(k.schranka)}" maxlength="7" placeholder="7 znaků"></label>
          <p style="margin:0 0 8px"><button type="button" class="btn" data-act="ds-hledat-otevrit" ${!dsPripravena ? 'disabled' : ''}>Hledat schránku (ISDS)</button></p>
          <label style="flex:3">Věc<input type="text" id="od-predmet" value="${esc(k.predmet)}" maxlength="255" placeholder="Věc datové zprávy"></label>
          <label>K jejich č. j. (nepovinné)<input type="text" id="od-kcj" value="${esc(k.kcj)}" maxlength="50"></label>
        </div>
        ${view.dsHledatOtevreno ? `<div class="card import" id="ds-hledani-box" style="margin:10px 0">
          <div class="row" style="align-items:flex-end;margin:0">
            <label style="flex:3;margin:0">Vyhledat datovou schránku podle názvu, obce nebo IČO<input type="text" id="ds-hledat-q" value="${esc(view.dsHledatQ || '')}" placeholder="např. krajský úřad, název města nebo IČO…"></label>
            <button type="button" class="btn primary" data-act="ds-hledat-spustit">Hledat</button>
            <button type="button" class="btn" data-act="ds-hledat-otevrit">Zavřít</button>
          </div>
          ${view.dsHledatStav ? `<p class="muted" style="margin:8px 0 0">${esc(view.dsHledatStav)}</p>` : ''}
          ${Array.isArray(view.dsHledatVysledky) && view.dsHledatVysledky.length ? `<table style="margin-top:8px"><tr><th>ID</th><th>Název</th><th>Adresa</th><th></th></tr>${view.dsHledatVysledky.map((v, i) => `<tr>
            <td><b>${esc(v.id)}</b></td><td>${esc(v.nazev)}${v.ic ? `<br><span class="muted">IČO ${esc(v.ic)}</span>` : ''}</td><td>${esc(v.adresa)}</td>
            <td><button type="button" class="btn" data-act="ds-hledat-vybrat" data-i="${i}">Vybrat</button></td></tr>`).join('')}</table>` : ''}
        </div>` : ''}
        <p class="muted" style="margin:8px 0">Datová zpráva musí obsahovat alespoň jeden přiložený soubor (např. PDF).</p>
        ${!dsPripravena ? '<p class="muted">Datová schránka není v aplikaci přihlášená (Pošta → Zprávy → Nastavení datovky).</p>' : ''}
        ${dsNast?.demo ? '<p class="muted">Zkušební režim: datová zpráva se ve skutečnosti neodešle, jen se vyzkouší postup.</p>' : ''}
      `}

      <label style="max-width:440px">Přiložit soubory<input type="file" id="od-soubory" multiple style="margin-top:4px"></label>
      ${prilohyHtml}

      <div class="row" style="margin-top:14px;align-items:flex-end">
        <label style="max-width:300px">Zařazení do spisové evidence
          <select id="od-zaradit" data-act-change="od-zaradit-zmena">
            <option value="bez" ${k.zaradit === 'bez' ? 'selected' : ''}>Bez č. j. (jen odeslat)</option>
            <option value="existujici" ${k.zaradit === 'existujici' ? 'selected' : ''}>Zařadit k existujícímu č. j.</option>
            <option value="novy" ${k.zaradit === 'novy' ? 'selected' : ''}>Založit nový spis (přidělí se č. j.)</option>
          </select>
        </label>
        ${k.zaradit === 'existujici' ? `<label style="flex:2">Vyberte spis (č. j.)<select id="od-spis"><option value="">— vyberte spis —</option>${moznostiSpisu(k.spisId, 52)}</select></label>` : ''}
      </div>

      ${odeslatHlaska ? `<p class="hlaska" style="margin-top:12px">${esc(odeslatHlaska)}</p>` : ''}
      <p style="margin-top:16px">
        <button class="btn primary" data-act="od-odeslat" ${odeslatPracuje || (k.kanal === 'email' ? !emailPripraven : !dsPripravena) ? 'disabled' : ''}>
          ${k.kanal === 'email' ? 'Odeslat e-mail' : 'Odeslat datovou zprávu'}
        </button>
        <button class="btn" data-act="od-koncept-ulozit" ${odeslatPracuje ? 'disabled' : ''}>Uložit jako koncept</button>
        <button class="btn" data-act="od-vycistit" ${odeslatPracuje ? 'disabled' : ''}>Vymazat formulář</button>
      </p>
    </div>
    ${konceptyHtml}
    ${historieHtml}`;
}

function zaraditOdeslanouDoSpisu(zaznam, cil) {
  const den = zaznam.datum || dnes();
  let z = cil === 'novy' ? null : spisPodleId(cil);
  if (!z) {
    z = novySpis({
      rok: +den.slice(0, 4),
      smer: 'vlastni',
      datum: den,
      zpusob: zaznam.kanal === 'datovka' ? 'datová schránka' : 'e-mail',
      adresat: zaznam.komu,
      vec: zaznam.predmet || 'Odeslaná zpráva',
      poznamka: zaznam.dsId ? `Odeslaná datová zpráva ID ${zaznam.dsId}` : '',
    });
  }
  const d = pridejDokument(z, {
    id: zaznam.id,
    smer: 'odeslany',
    datum: den,
    zpusob: zaznam.kanal === 'datovka' ? 'datová schránka' : 'e-mail',
    kdo: zaznam.komu,
    cj: zaznam.kcj || '',
    popis: zaznam.predmet || '',
    soubory: [...(zaznam.soubory || [])],
    vypraveno: {
      kdy: zaznam.cas || new Date().toISOString(),
      zpusob: zaznam.kanal === 'datovka' ? 'datová schránka' : 'e-mail',
      kam: zaznam.komu,
      soubory: [...(zaznam.soubory || [])],
      ...(zaznam.dsId ? { id: zaznam.dsId } : {}),
    },
  });
  return { z, d };
}

Object.assign(akce, {
  'posta-poslat': () => {
    odeslatHlaska = '';
    const k = zajistiOdeslatKoncept();
    if (k.kanal === 'email' && !k.text && !k.html && podpisUctu(k.ucet || hlavniEmail())) {
      k.text = vlozPodpisDoTextu('', k.ucet || hlavniEmail());
      k.html = esc(k.text).replace(/\n/g, '<br>');
    }
    view = { tab: 'posta', pv: 'odeslat' };
    return 'nahoru';
  },
  'od-koncept-ulozit': () => {
    sejmiOdeslatKoncept();
    const k = zajistiOdeslatKoncept();
    const kopie = { ...k, soubory: [...(k.soubory || [])], ulozeno: dnes() };
    const idx = (db.posta.koncepty || []).findIndex((x) => x.id === k.id);
    if (idx >= 0) db.posta.koncepty[idx] = kopie; else db.posta.koncepty.unshift(kopie);
    odeslatKoncept = novyOdeslatKoncept();
    odeslatHlaska = 'Koncept byl uložen.';
    ulozit();
  },
  'od-koncept-otevrit': (d) => {
    const c = (db.posta.koncepty || [])[+d.i];
    if (!c) return false;
    odeslatKoncept = { ...novyOdeslatKoncept(), ...c, soubory: [...(c.soubory || [])] };
    odeslatHlaska = 'Koncept načten do formuláře.';
  },
  'od-koncept-smazat': (d) => {
    const c = (db.posta.koncepty || [])[+d.i];
    if (!c) return false;
    if (c.soubory?.length) fetch(prilohaUrl(c), { method: 'DELETE' });
    db.posta.koncepty.splice(+d.i, 1);
    ulozit();
  },
  'od-kanal': (d) => { sejmiOdeslatKoncept(); zajistiOdeslatKoncept().kanal = d.k; odeslatHlaska = ''; },
  'od-vycistit': () => {
    const k = zajistiOdeslatKoncept();
    if (k.soubory.length) fetch(prilohaUrl(k), { method: 'DELETE' });
    odeslatKoncept = novyOdeslatKoncept();
    odeslatHlaska = '';
  },
  'od-soubor-smazat': (d) => {
    sejmiOdeslatKoncept();
    const k = zajistiOdeslatKoncept(), nazev = k.soubory[+d.i];
    if (!nazev) return;
    fetch(prilohaUrl(k, nazev), { method: 'DELETE' });
    k.soubory.splice(+d.i, 1);
  },
  'od-odeslat': () => {
    sejmiOdeslatKoncept();
    const k = zajistiOdeslatKoncept();
    if (k.zaradit === 'existujici' && !k.spisId) { alert('Vyberte spis (č. j.), ke kterému chcete zprávu zařadit, nebo zvolte „Bez č. j.“.'); return false; }
    if (k.kanal === 'email') {
      const komu = seznamAdres(k.komu).join(', '), kopie = seznamAdres(k.kopie).join(', '), predmet = k.predmet.trim();
      if (!komu) { alert('Vyplňte e-mailovou adresu příjemce.'); return false; }
      const ucet = k.ucet || hlavniEmail();
      const odkud = emailNast[ucet] ? (emailNast[ucet].odesilatel || emailNast[ucet].user || '') : '';
      if (chybiZminenaPriloha(k.text, k.soubory.length) && !confirm('V textu e-mailu zmiňujete přílohu, ale žádný soubor není připojen.\n\nOpravdu chcete pokračovat v odeslání bez příloh?')) return false;
      if (!confirm(`Odeslat e-mail na adresu ${komu}${kopie ? ` (kopie: ${kopie})` : ''}${odkud ? ` ze schránky ${odkud}` : ''}?\n\nPředmět: ${predmet || '(bez předmětu)'}\nPřílohy: ${k.soubory.length ? k.soubory.join(', ') : 'žádné'}\n\nOdeslání nejde vzít zpět.`)) return false;
      odeslatPracuje = true; odeslatHlaska = 'Odesílám e-mail…'; render();
      api('/api/email/odeslat', { dok: k.id, soubory: k.soubory, komu, kopie, predmet, text: k.text, html: emailHtmlZEditoru(k.html), odJmeno: nazevObceCely(), ucet: ucetParam(ucet) })
        .then((r) => {
          if (r.ukazka) { odeslatHlaska = JEN_ZKOUSKA; return; }
          const zaznam = { id: k.id, datum: dnes(), cas: new Date().toISOString(), kanal: 'email', komu, kopie, predmet, soubory: [...k.soubory], kcj: '' };
          if (k.zaradit === 'bez') {
            db.posta.odeslaneBezCj.push(zaznam);
            odeslatHlaska = `E-mail odeslán na ${komu} (bez č. j.)${poznamkaKopie(r)}.`;
          } else {
            const { z, d } = zaraditOdeslanouDoSpisu(zaznam, k.zaradit === 'novy' ? 'novy' : k.spisId);
            odeslatHlaska = `E-mail odeslán na ${komu} a zařazen jako ${cisloDokumentu(z, d)}${poznamkaKopie(r)}.`;
          }
          odeslatKoncept = novyOdeslatKoncept();
          ulozit();
        })
        .catch((e) => { odeslatHlaska = `Chyba při odesílání: ${e.message}`; })
        .finally(() => { odeslatPracuje = false; render(); });
      return false;
    } else {
      const schranka = k.schranka.trim(), predmet = k.predmet.trim();
      if (!/^[a-z0-9]{7}$/i.test(schranka)) { alert('ID datové schránky adresáta musí mít přesně 7 znaků.'); return false; }
      if (!predmet) { alert('Vyplňte věc datové zprávy.'); return false; }
      if (!k.soubory.length) { alert('Datová zpráva musí obsahovat alespoň jednu přílohu (např. PDF).'); return false; }
      if (!confirm(`Odeslat datovou zprávu do schránky ${schranka}?\n\nVěc: ${predmet}\nSoubory: ${k.soubory.join(', ')}\n\nOdeslání nejde vzít zpět.`)) return false;
      odeslatPracuje = true; odeslatHlaska = 'Odesílám datovou zprávu…'; render();
      const cilSpis = k.zaradit === 'existujici' ? spisPodleId(k.spisId) : null;
      api('/api/datovka/odeslat', { dok: k.id, soubory: k.soubory, schranka, predmet, kCj: k.kcj.trim(), naseCj: cilSpis ? cisloJednaci(cilSpis) : '' })
        .then((r) => {
          if (r.ukazka) { odeslatHlaska = JEN_ZKOUSKA; return; }
          const zaznam = { id: k.id, datum: dnes(), cas: new Date().toISOString(), kanal: 'datovka', komu: schranka, predmet, soubory: [...k.soubory], kcj: k.kcj.trim(), dsId: r.id };
          if (k.zaradit === 'bez') {
            db.posta.odeslaneBezCj.push(zaznam);
            odeslatHlaska = `Datová zpráva odeslána do schránky ${schranka} (ID ${r.id}, bez č. j.).`;
          } else {
            const { z, d } = zaraditOdeslanouDoSpisu(zaznam, k.zaradit === 'novy' ? 'novy' : k.spisId);
            odeslatHlaska = `Datová zpráva odeslána (ID ${r.id}) a zařazena jako ${cisloDokumentu(z, d)}.`;
          }
          odeslatKoncept = novyOdeslatKoncept();
          ulozit();
        })
        .catch((e) => { odeslatHlaska = `Chyba při odesílání: ${e.message}`; })
        .finally(() => { odeslatPracuje = false; render(); });
      return false;
    }
  },
});

document.addEventListener('change', async (e) => {
  if (e.target.id === 'od-soubory' && e.target.files?.length) {
    sejmiOdeslatKoncept();
    const k = zajistiOdeslatKoncept();
    for (const f of e.target.files) {
      const r = await fetch(prilohaUrl(k, f.name), { method: 'POST', body: f });
      if (!r.ok) { alert(`Soubor ${f.name} se nepodařilo nahrát.`); continue; }
      const { nazev } = await r.json();
      if (!k.soubory.includes(nazev)) k.soubory.push(nazev);
    }
    render();
    return;
  }
  const a = e.target.dataset && e.target.dataset.actChange;
  if (a === 'od-zaradit-zmena') {
    sejmiOdeslatKoncept();
    render();
  } else if (a === 'od-sablona' && e.target.value) {
    const sab = (db.posta.sablony || []).find((s) => s.id === e.target.value);
    if (sab) {
      sejmiOdeslatKoncept();
      const k = zajistiOdeslatKoncept();
      if (!k.predmet.trim() && sab.predmet) k.predmet = sab.predmet;
      k.text = vlozPodpisDoTextu(sab.text, k.ucet || hlavniEmail());
      k.html = esc(k.text).replace(/\n/g, '<br>');
      render();
    }
  } else if (a === 'od-do-spisu' && e.target.value) {
    const idx = (db.posta.odeslaneBezCj || []).findIndex((x) => x.id === e.target.dataset.id);
    if (idx < 0) return;
    const zaznam = db.posta.odeslaneBezCj[idx];
    const cil = e.target.value;
    const { z, d } = zaraditOdeslanouDoSpisu(zaznam, cil);
    db.posta.odeslaneBezCj.splice(idx, 1);
    ulozit();
    odeslatHlaska = `Zpráva byla zařazena do spisu jako ${cisloDokumentu(z, d)}.`;
    render();
  }
});

// Nastrojova lista formatovani textu e-mailu (mousedown brani ztrate vyberu v editoru).
document.addEventListener('mousedown', (e) => {
  if (e.target.closest('[data-od-fmt]')) e.preventDefault();
});

document.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-od-fmt]');
  if (!btn) return;
  const ed = document.getElementById('od-editor');
  if (!ed) return;
  ed.focus();
  const cmd = btn.dataset.odFmt;
  if (cmd === 'link') {
    const url = prompt('Zadejte adresu odkazu (např. https://www.obec.cz):', 'https://');
    if (url && /^(https?:\/\/|mailto:)/i.test(url.trim())) document.execCommand('createLink', false, url.trim());
  } else {
    document.execCommand(cmd, false, null);
  }
  sejmiOdeslatKoncept();
});

document.addEventListener('input', (e) => {
  if (e.target && e.target.id === 'od-editor') sejmiOdeslatKoncept();
});

