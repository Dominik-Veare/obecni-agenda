// Nastroje posty: adresar kontaktu s naseptavacem, podpisy e-mailu, rychle sablony,
// trvale koncepty, kontrola zapomenute prilohy, odpoved/preposlani ze ctecky a pohled Odeslane.
const VYCHOZI_SABLONY_POSTY = [
  { id: 'sab-ucetni', nazev: 'Předání faktury účetní', predmet: 'Faktura k zaúčtování a úhradě', text: 'Dobrý den,\n\nv příloze zasíláme fakturu k zaúčtování a úhradě.\n\nS pozdravem' },
  { id: 'sab-prijeti', nazev: 'Potvrzení přijetí', predmet: 'Potvrzení přijetí zprávy', text: 'Dobrý den,\n\npotvrzujeme přijetí Vaší zprávy. Záležitost zpracujeme a ozveme se Vám.\n\nS pozdravem' },
  { id: 'sab-nabidka', nazev: 'Žádost o cenovou nabídku', predmet: 'Poptávka – cenová nabídka pro obec', text: 'Dobrý den,\n\nprosíme o zaslání orientační cenové nabídky na:\n- \n\nPředem děkujeme za odpověď.\n\nS pozdravem' },
];

DOPLNKY_DAT.push(() => {
  db.posta ??= { zaznamy: [], zkratka: '', pisemnosti: [], odeslaneBezCj: [] };
  db.posta.kontakty ??= [];
  db.posta.podpisy ??= {};
  if (!Array.isArray(db.posta.sablony)) db.posta.sablony = VYCHOZI_SABLONY_POSTY.map((s) => ({ ...s, predmet: s.id === 'sab-nabidka' ? `${s.predmet} ${db.obec.nazev}`.trim() : s.predmet }));
  db.posta.koncepty ??= [];
  db.posta.pravidla ??= [];
  db.posta.autoStahovani ??= 0;
  db.posta.dsAuto ??= false;   // datova schranka sama od sebe: prihlaseni ma ucinky doruceni, proto jen na vyslovne prani
  db.datovka ??= { zpravy: [], smazane: [] };
  db.datovka.odeslane ??= [];
});

// Sjednoceny adresar kontaktu: ulozene kontakty + zastupitele + firmy ze smluv + odesilatele z posty (bez duplicit)
function vsechnyKontaktyPosty() {
  return jednou('posta-kontakty', () => {
    const mapa = new Map();
    const pridej = (jmeno, email, schranka, zdroj, id = '') => {
      const em = adresaEmailu(email || '').toLowerCase();
      const ds = /^[a-z0-9]{7}$/i.test(String(schranka || '').trim()) ? String(schranka).trim().toLowerCase() : '';
      if (!em && !ds) return;
      const klic = em || `ds:${ds}`;
      const ex = mapa.get(klic);
      if (ex) {
        if (!ex.jmeno && jmeno) ex.jmeno = jmeno;
        if (!ex.schranka && ds) ex.schranka = ds;
        if (!ex.email && em) ex.email = em;
        return;
      }
      mapa.set(klic, { id, jmeno: String(jmeno || '').trim(), email: em, schranka: ds, zdroj });
    };
    for (const k of db.posta.kontakty || []) pridej(k.jmeno, k.email, k.schranka, 'uložený', k.id);
    for (const c of db.zastupitele || []) pridej(c.jmeno, c.email, '', 'zastupitel');
    for (const kl of ['email', 'email2']) {
      for (const m of (db[kl]?.zpravy || []).slice(-200)) pridej(jmenoOdesilatele(m.od), m.od, '', 'e-mail');
    }
    for (const m of (db.datovka?.zpravy || []).slice(-200)) pridej(m.od, '', m.schranka, 'datovka');
    for (const o of (db.posta.odeslaneBezCj || []).slice(-100)) {
      if (o.kanal === 'datovka') pridej('', '', o.komu, 'odeslaná');
      else pridej('', o.komu, '', 'odeslaná');
    }
    return [...mapa.values()].sort((a, b) => (a.jmeno || a.email || a.schranka).localeCompare(b.jmeno || b.email || b.schranka, 'cs'));
  });
}

function datalistKontaktuHtml() {
  const kontakty = vsechnyKontaktyPosty();
  const em = kontakty.filter((k) => k.email).map((k) => `<option value="${esc(k.email)}">${esc(k.jmeno ? `${k.jmeno} (${k.email})` : k.email)}</option>`).join('');
  const ds = kontakty.filter((k) => k.schranka).map((k) => `<option value="${esc(k.schranka)}">${esc(k.jmeno ? `${k.jmeno} (${k.schranka})` : k.schranka)}</option>`).join('');
  return `<datalist id="posta-kontakty-email">${em}</datalist><datalist id="posta-kontakty-ds">${ds}</datalist>`;
}

// Kontrola zapomenute prilohy v textu e-mailu
function chybiZminenaPriloha(text, pocetSouboru) {
  if (pocetSouboru > 0) return false;
  return /(?:^|[^\p{L}])(přílo[hz]\p{L}*|přiklád\p{L}*|přiložen\p{L}*|prilo[hz]\p{L}*|priklad\p{L}*)/iu.test(String(text || ''));
}

// Podpis pro dany e-mailovy ucet (nebo vychozi prvni)
const podpisUctu = (ucet) => String((db.posta.podpisy || {})[ucet] || '').trim();

function vlozPodpisDoTextu(text, ucet) {
  const pod = podpisUctu(ucet);
  if (!pod) return text;
  if (text && text.includes(pod)) return text;
  return text ? `${text.replace(/\s+$/, '')}\n\n${pod}` : `\n\n${pod}`;
}

// Odpoved nebo preposlani zpravy ze ctecky (bez nutnosti zakladat spis)
async function pripravOdpovedNeboPreposlani(klic, rezim) {
  const p = zpravaPodleKlice(klic);
  if (!p) return;
  const { k, m } = p;
  const jeDs = k === 'ds';
  const kanal = jeDs && rezim === 'odpovedet' ? 'datovka' : 'email';
  const ucet = jeDs ? hlavniEmail() : ucetPodleKodu(k);
  const koncept = novyOdeslatKoncept();
  koncept.kanal = kanal;
  koncept.ucet = ucet;
  const pred = String(m.predmet || '').trim();
  const prefix = rezim === 'preposlat' ? 'Fwd: ' : 'Re: ';
  koncept.predmet = pred.toLowerCase().startsWith(prefix.toLowerCase()) ? pred : `${prefix}${pred}`;

  if (kanal === 'datovka') {
    koncept.schranka = m.schranka || '';
    koncept.kcj = m.cj || '';
  } else {
    koncept.komu = rezim === 'odpovedet' && !jeDs ? (adresaEmailu(m.od) || m.od || '') : '';
  }

  // Ziskame obsah zpravy (z cache ctecky nebo ze serveru) pro citaci a pri preposlani i prilohy
  const cacheKlic = klicCtecky(jeDs ? 'datovka' : ucetPodleKodu(k), m);
  let dataZpravy = cteckaCache.get(cacheKlic)?.data || null;
  if (!dataZpravy) {
    try {
      const dokId = (typeof vazbyZpravy === 'function' ? vazbyZpravy(m).find((v) => v.dokument)?.dokument : m.dokument) || '';
      dataZpravy = dokId
        ? await api('/api/nahled-dok', { dok: dokId })
        : jeDs
          ? await api('/api/datovka/nahled', { id: m.id })
          : await api('/api/email/nahled', { uid: m.uid, mid: m.mid, ucet: ucetParam(ucetPodleKodu(k)) });
      if (dataZpravy && dataZpravy.chybiSlozka) {
        dataZpravy = jeDs
          ? await api('/api/datovka/nahled', { id: m.id })
          : await api('/api/email/nahled', { uid: m.uid, mid: m.mid, ucet: ucetParam(ucetPodleKodu(k)) });
      }
    } catch (e) { /* bez citace */ }
  }

  if (kanal === 'email') {
    const datumStr = m.datum ? fmt(iso(new Date(m.datum))) : '';
    const puvText = String(dataZpravy?.text || '').trim().slice(0, 4000);
    const hlavickaCit = rezim === 'preposlat'
      ? `---------- Přeposlaná zpráva ----------\nOd: ${m.od || ''}\nDatum: ${datumStr}\nPředmět: ${m.predmet || ''}`
      : `Dne ${datumStr} napsal(a) ${jmenoOdesilatele(m.od)}:`;
    const citace = puvText ? `${hlavickaCit}\n${puvText.split('\n').map((l) => `> ${l}`).join('\n')}` : hlavickaCit;
    const zaklad = vlozPodpisDoTextu('', ucet);
    koncept.text = `${zaklad ? zaklad + '\n\n' : '\n\n'}${citace}`;
    koncept.html = esc(koncept.text).replace(/\n/g, '<br>');
  }

  // Pri preposlani zkopirujeme prilohy zdrojove zpravy do konceptu
  if (rezim === 'preposlat' && dataZpravy && Array.isArray(dataZpravy.prilohy) && dataZpravy.prilohy.length && dataZpravy.slozka) {
    try {
      const nazvy = dataZpravy.prilohy.map((x) => x.nazev).filter((n) => !/\.(eml|zfo)$/i.test(n));
      if (nazvy.length) {
        const kop = await api('/api/priloha-kopirovat', { k: dataZpravy.k, zdroj: dataZpravy.slozka, cil: koncept.id, soubory: nazvy });
        if (Array.isArray(kop.soubory)) koncept.soubory = kop.soubory;
      }
    } catch (e) { /* prilohy nezkopirovany */ }
  }

  odeslatKoncept = koncept;
  odeslatHlaska = rezim === 'preposlat'
    ? `Připraveno k přeposlání${koncept.soubory.length ? ` (${kolik(koncept.soubory.length, 'příloha přiložena', 'přílohy přiloženy', 'příloh přiloženo')})` : ''}.`
    : 'Připravena odpověď na zprávu.';
  view = { tab: 'posta', pv: 'odeslat' };
  render();
  $('#scroll').scrollTop = 0;
}

// ---------- pohled Odeslane ----------
function vsechnyOdeslaneZpravy() {
  const out = [];
  for (const x of db.posta.odeslaneBezCj || []) {
    out.push({
      id: x.id, datum: x.datum || '', cas: x.cas || x.datum || '', kanal: x.kanal === 'datovka' ? 'ds' : 'em',
      komu: x.komu || '', predmet: x.predmet || '(bez předmětu)', soubory: x.soubory || [],
      dsId: x.dsId || '', stavDoruceni: x.stavDoruceni || '', doruceno: x.doruceno || '',
      zdroj: 'bez-cj', spisId: '', cj: '',
    });
  }
  for (const z of db.posta.zaznamy || []) {
    for (const d of z.dokumenty || []) {
      if (!d.vypraveno) continue;
      const v = d.vypraveno;
      const jeDs = /datov/i.test(v.zpusob || d.zpusob || '');
      const jeEm = /e-?mail/i.test(v.zpusob || d.zpusob || '');
      if (!jeDs && !jeEm) continue;
      out.push({
        id: d.id, datum: v.datum || (v.kdy ? v.kdy.slice(0, 10) : d.datum || ''), cas: v.kdy || v.datum || d.datum || '',
        kanal: jeDs ? 'ds' : 'em', komu: v.kam || v.komu || d.kdo || '', predmet: d.popis || z.vec || '(bez předmětu)',
        soubory: v.soubory || d.soubory || [], dsId: v.id || '', stavDoruceni: v.stavDoruceni || '', doruceno: v.doruceno || '',
        zdroj: 'spis', spisId: z.id, cj: cisloDokumentu(z, d),
      });
    }
  }
  for (const o of db.datovka?.odeslane || []) {
    if (out.some((x) => x.dsId && x.dsId === o.id)) {
      const ex = out.find((x) => x.dsId === o.id);
      if (ex && o.stavText && !ex.stavDoruceni) ex.stavDoruceni = o.stavText;
      if (ex && o.doruceno && !ex.doruceno) ex.doruceno = o.doruceno;
      continue;
    }
    out.push({
      id: o.id, datum: o.datum ? o.datum.slice(0, 10) : '', cas: o.datum || '', kanal: 'ds',
      komu: o.komu ? `${o.komu}${o.schranka ? ` (${o.schranka})` : ''}` : (o.schranka || ''),
      predmet: o.predmet || '(bez předmětu)', soubory: [], dsId: o.id,
      stavDoruceni: o.stavText || '', doruceno: o.doruceno || '', zdroj: 'isds', spisId: '', cj: '',
    });
  }
  return out.sort((a, b) => String(b.cas || b.datum).localeCompare(String(a.cas || a.datum)));
}

function vOdeslane() {
  view.odFiltr ??= 'vse';
  const vse = vsechnyOdeslaneZpravy();
  const filtrovane = vse.filter((x) => view.odFiltr === 'vse' || x.kanal === view.odFiltr);
  const f = (k, t) => `<button class="${view.odFiltr === k ? 'on' : ''}" data-act="odeslane-filtr" data-f="${k}">${t}</button>`;
  const radky = filtrovane.map((x) => {
    const stav = x.stavDoruceni
      ? `<span class="tag ${/doručen/i.test(x.stavDoruceni) ? 'ok' : 'plain'}">${esc(x.stavDoruceni)}</span>${x.doruceno ? `<br><span class="muted">${fmt(x.doruceno.slice(0, 10))}</span>` : ''}`
      : (x.dsId ? `<button class="link" data-act="ds-dorucenka" data-id="${esc(x.dsId)}" data-spis="${esc(x.spisId)}" data-dok="${esc(x.id)}">ověřit doručení</button>` : '<span class="muted">odesláno</span>');
    const spis = x.spisId
      ? `<a href="#" data-act="posta-otevrit" data-id="${x.spisId}">č. j. ${esc(x.cj)}</a>`
      : x.zdroj === 'bez-cj'
        ? `<select data-act-change="od-do-spisu" data-id="${x.id}" style="width:auto;max-width:200px;margin:0"><option value="">Zařadit k č. j.…</option><option value="novy">Nový spis</option>${moznostiSpisu('', 32)}</select>`
        : '<span class="muted">z portálu ISDS</span>';
    return `<tr>
      <td>${znackaKanalu(x.kanal)}</td>
      <td style="white-space:nowrap">${fmt(x.datum)}</td>
      <td>${esc(x.komu)}</td>
      <td><b>${esc(x.predmet)}</b>${x.soubory.length ? `<br><span class="muted">${esc(x.soubory.join(', '))}</span>` : ''}${x.dsId ? `<br><span class="muted">ID DZ: ${esc(x.dsId)}</span>` : ''}</td>
      <td>${stav}</td>
      <td>${spis}</td>
    </tr>`;
  }).join('');

  return `
    <div class="between"><h1>Pošta <span class="rok">odeslané</span></h1>${prepinacPosty()}</div>
    <div class="between" style="margin:22px 0 12px;flex-wrap:wrap;gap:10px">
      <span class="prepinac">${f('vse', `Vše (${vse.length})`)}${f('em', `E-mail (${vse.filter((x) => x.kanal === 'em').length})`)}${f('ds', `Datovka (${vse.filter((x) => x.kanal === 'ds').length})`)}</span>
      <span>${dsNastavena() ? `<button class="btn" data-act="ds-nacist-odeslane" ${dsPracuje ? 'disabled' : ''}>${dsPracuje ? 'Načítám…' : 'Načíst odeslané z datovky (90 dní)'}</button>` : ''}</span>
    </div>
    ${dsHlaska ? `<p class="hlaska">${esc(dsHlaska)}</p>` : ''}
    <div class="card">
      ${radky ? `<table id="odeslane-tab"><tr><th></th><th>Datum</th><th>Příjemce</th><th>Věc a přílohy</th><th>Doručení</th><th>Spis</th></tr>${radky}</table>`
        : '<p class="muted">Zatím zde nejsou žádné odeslané zprávy.</p>'}
    </div>`;
}

// ---------- pohled Adresar, podpisy, sablony a pravidla ----------
function vAdresar() {
  const kontakty = db.posta.kontakty || [];
  const sablony = db.posta.sablony || [];
  const pravidla = db.posta.pravidla || [];
  const ucty = EMAIL_UCTY.filter((kl) => kl === 'email' || emailNastaven(kl) || db[kl]?.zpravy?.length);

  const kontaktyRadky = kontakty.map((k, i) => `<tr>
    <td><input type="text" data-path="posta.kontakty.${i}.jmeno" value="${esc(k.jmeno)}" placeholder="Jméno / úřad"></td>
    <td><input type="text" data-path="posta.kontakty.${i}.email" value="${esc(k.email)}" placeholder="e-mail"></td>
    <td><input type="text" data-path="posta.kontakty.${i}.schranka" value="${esc(k.schranka)}" maxlength="7" style="width:95px" placeholder="ID DS"></td>
    <td><input type="text" data-path="posta.kontakty.${i}.poznamka" value="${esc(k.poznamka)}" placeholder="Poznámka"></td>
    <td style="white-space:nowrap">
      ${k.email ? `<button class="btn" data-act="adr-napsat" data-k="email" data-cil="${esc(k.email)}">E-mail</button>` : ''}
      ${k.schranka ? `<button class="btn" data-act="adr-napsat" data-k="datovka" data-cil="${esc(k.schranka)}">Datovka</button>` : ''}
      <button class="link" data-act="adr-smazat" data-i="${i}">smazat</button>
    </td></tr>`).join('');

  const sablonyRadky = sablony.map((s, i) => `<div class="bod" style="padding:12px 0">
    <div class="row" style="align-items:flex-end">
      <label>Název šablony<input type="text" data-path="posta.sablony.${i}.nazev" value="${esc(s.nazev)}"></label>
      <label style="flex:2">Předmět<input type="text" data-path="posta.sablony.${i}.predmet" value="${esc(s.predmet)}"></label>
      <button class="link" data-act="sab-smazat" data-i="${i}" style="margin-bottom:8px">smazat</button>
    </div>
    <label style="margin:6px 0 0">Text šablony<textarea data-path="posta.sablony.${i}.text" style="min-height:60px">${esc(s.text)}</textarea></label>
  </div>`).join('');

  const pravidlaRadky = pravidla.map((pr, i) => `<tr>
    <td><input type="text" data-path="posta.pravidla.${i}.vzorek" value="${esc(pr.vzorek)}" placeholder="např. newsletter@ nebo zpravodaj"></td>
    <td><select data-path="posta.pravidla.${i}.akce" style="width:auto;margin:0">
      <option value="preskocit" ${pr.akce === 'preskocit' ? 'selected' : ''}>automaticky přeskočit</option>
      <option value="kos" ${pr.akce === 'kos' ? 'selected' : ''}>přesunout do koše</option>
      <option value="hvezda" ${pr.akce === 'hvezda' ? 'selected' : ''}>označit hvězdičkou ★</option>
    </select></td>
    <td><button class="link" data-act="prav-smazat" data-i="${i}">smazat</button></td></tr>`).join('');

  return `
    <div class="between"><h1>Pošta <span class="rok">adresář a nastavení</span></h1>${prepinacPosty()}</div>

    <div class="card" id="adr-kontakty" style="margin-top:22px">
      <div class="between"><h2>Adresář kontaktů</h2><button class="btn primary" data-act="adr-pridat">+ Přidat kontakt</button></div>
      <p class="muted" style="margin:6px 0 12px">Uložené kontakty se spolu se zastupiteli a odesílateli z došlé pošty automaticky našeptávají v polích Komu a ID datové schránky.</p>
      ${kontaktyRadky ? `<table><tr><th>Jméno / organizace</th><th>E-mail</th><th>ID datovky</th><th>Poznámka</th><th></th></tr>${kontaktyRadky}</table>` : '<p class="muted">Zatím nejsou ručně uložené žádné kontakty (našeptávač ale už používá zastupitele a adresy z došlé pošty).</p>'}
    </div>

    <div class="card" id="adr-podpisy">
      <h2>Podpisy e-mailu a automatická kontrola pošty</h2>
      <div class="row" style="flex-wrap:wrap">
        ${ucty.map((kl) => `<label style="min-width:280px">Podpis účtu (${esc(nazevUctu(kl))})<textarea data-path="posta.podpisy.${kl}" style="min-height:70px" placeholder="S pozdravem\nJméno a příjmení\nstarosta obce">${esc((db.posta.podpisy || {})[kl] || '')}</textarea></label>`).join('')}
      </div>
      <div class="row" style="align-items:flex-end;margin-top:8px">
        <label style="max-width:300px">Automatická kontrola nové pošty na pozadí
          <select id="posta-auto-interval" data-act-change="posta-auto-zmena">
            ${[[0, 'Vypnuto (jen ručně tlačítkem)'], [5, 'Každých 5 minut'], [15, 'Každých 15 minut'], [30, 'Každých 30 minut'], [60, 'Každou hodinu']].map(([m, t]) => `<option value="${m}" ${+(db.posta.autoStahovani || 0) === m ? 'selected' : ''}>${t}</option>`).join('')}
          </select>
        </label>
        <p class="muted" style="margin:0 0 8px">Po spuštění a na pozadí se samy stahují jen e-maily.</p>
      </div>
      <label class="inline" style="margin-top:8px"><input type="checkbox" id="posta-ds-auto" data-act-change="posta-ds-auto" ${db.posta.dsAuto ? 'checked' : ''}> Přihlašovat se do datové schránky i bez stisku tlačítka (po spuštění aplikace a kvůli doplnění podepsaných zpráv)</label>
      <p class="muted" style="margin:4px 0 0">Pozor na účinky doručení: přihlášením oprávněné osoby jsou dodané zprávy doručené (§ 17 odst. 3 zákona č. 300/2008 Sb.) a od toho dne běží lhůty. Když volba není zapnutá, aplikace se do schránky přihlásí jen po vašem kliknutí. Bez přihlášení je zpráva doručená desátým dnem od dodání (§ 17 odst. 4).</p>
    </div>

    <div class="card" id="adr-sablony">
      <div class="between"><h2>Rychlé šablony e-mailů</h2><button class="btn" data-act="sab-pridat">+ Přidat šablonu</button></div>
      ${sablonyRadky || '<p class="muted">Žádné šablony.</p>'}
    </div>

    <div class="card" id="adr-pravidla">
      <div class="between"><h2>Pravidla třídění příchozí pošty</h2><button class="btn" data-act="prav-pridat">+ Přidat pravidlo</button></div>
      <p class="muted" style="margin:6px 0 12px">Při načtení nových zpráv se podle odesílatele nebo předmětu automaticky uplatní zvolená akce (např. zpravodaje rovnou přeskočit).</p>
      ${pravidlaRadky ? `<table><tr><th>Obsahuje v odesílateli nebo předmětu</th><th>Akce</th><th></th></tr>${pravidlaRadky}</table>` : '<p class="muted">Zatím žádná pravidla.</p>'}
      ${pravidla.length ? `<p style="margin-top:10px"><button class="btn" data-act="prav-pouzit">Uplatnit pravidla na stávající nové zprávy</button></p>` : ''}
    </div>`;
}

// Uplatni pravidla trideni na zpravy se stavem 'nova' (jen v aplikaci, ze schranky nic nemaze)
function uplatnitPravidlaPosty(zpravy) {
  const pravidla = (db.posta?.pravidla || []).filter((pr) => (pr.vzorek || '').trim());
  if (!pravidla.length) return 0;
  let n = 0;
  for (const m of zpravy || []) {
    if (m.stav !== 'nova' || m.kos) continue;
    const text = `${m.od || ''} ${m.predmet || ''}`.toLowerCase();
    for (const pr of pravidla) {
      if (!text.includes(pr.vzorek.trim().toLowerCase())) continue;
      if (pr.akce === 'preskocit') { m.stav = 'preskoceno'; n++; }
      else if (pr.akce === 'kos') { m.kos = true; n++; }
      else if (pr.akce === 'hvezda' && !m.hvezda) { m.hvezda = true; n++; }
      break;
    }
  }
  return n;
}

let aiShrnutiZprav = {}; // klic -> { stav, text }

function dalsiAkceCteckyHtml(klic, m) {
  const otevreno = view.zpDalsiMenu === klic;
  return `<span class="menu-wrap">
    <button class="btn" data-act="zp-dalsi-menu" data-klic="${esc(klic)}" aria-expanded="${otevreno}">Další ▾</button>
    ${otevreno ? `<div class="menu menu-levo ${objeveni('zp-dalsi-menu')}">
      ${m.uhrada ? '' : `<button data-act="uhrada-oznacit" data-klic="${esc(klic)}">Zařadit mezi faktury k úhradě</button>`}
      <button data-act="zp-na-desku" data-klic="${esc(klic)}">Vyvěsit na úřední desku</button>
      <button data-act="zp-do-kalendare" data-klic="${esc(klic)}">Přidat termín do kalendáře</button>
      <button data-act="zp-ai-shrnout" data-klic="${esc(klic)}" ${typeof aiNast !== 'undefined' && aiNast?.maKlic ? '' : 'title="Vyžaduje klíč k Google Gemini v Nastavení"'}>Shrnout zprávu s AI</button>
      <button data-act="prav-z-odesilatele" data-klic="${esc(klic)}">Pravidlo: odesílatele přeskočit</button>
      <hr>
      ${m.stav === 'nova' ? `<button data-act="${klic.slice(0, 2)}-preskocit" data-klic="${esc(klic.slice(3))}" title="Zpráva nepotřebuje číslo jednací">Přeskočit, nezakládat spis</button>` : ''}
      ${m.precteno ? `<button data-act="zp-neprectene" data-klic="${esc(klic)}">Označit jako nepřečtené</button>` : ''}
      <button data-act="zp-hvezda" data-klic="${esc(klic)}">${m.hvezda ? 'Odebrat hvězdičku' : 'Označit hvězdičkou'}</button>
    </div>` : ''}
  </span>`;
}

function aiShrnutiHtml(klic) {
  const s = aiShrnutiZprav[klic];
  if (!s) return '';
  return `<p class="hlaska" id="zp-ai-shrnuti" style="white-space:pre-wrap;margin-top:10px"><b>AI shrnutí:</b> ${esc(s.text)}${s.stav === 'pracuje' ? ` ${aiTlacitkoPrerusit(`zprava:${klic}`)}` : ''}</p>`;
}

// Z textu zpravy zjisti pripadne datum (D. M. RRRR) pro predvyplneni terminu
function datumZTextuZpravy(text) {
  const m = /\b(\d{1,2})\.\s*(\d{1,2})\.\s*(20\d{2})\b/.exec(String(text || ''));
  if (!m) return '';
  const den = `${m[3]}-${String(+m[2]).padStart(2, '0')}-${String(+m[1]).padStart(2, '0')}`;
  return den >= dnes() ? den : '';
}

Object.assign(akce, {
  'zp-dalsi-menu': (d) => { view.zpDalsiMenu = view.zpDalsiMenu === d.klic ? null : d.klic; },
  'zp-na-desku': (d) => {
    const p = zpravaPodleKlice(d.klic);
    if (!p) return false;
    view.zpDalsiMenu = null;
    const { k, m } = p;
    const druh = /vyhláš|oznámení|veřejn/i.test(m.predmet || '') ? 'vyhlaska' : 'jine';
    const zaznam = deskaVyvesit({
      nazev: m.predmet || 'Dokument z pošty',
      druh,
      puvodce: jmenoOdesilatele(m.od) || '',
      cj: m.cj || '',
      spis: m.zaznam || '',
      poznamka: `Z ${k === 'ds' ? `datové zprávy ID ${m.id}` : 'e-mailu'} (${jmenoOdesilatele(m.od)}).`,
    });
    ulozit();
    view = { tab: 'deska', deskaId: zaznam.id };
    return 'nahoru';
  },
  'zp-do-kalendare': (d) => {
    const p = zpravaPodleKlice(d.klic);
    if (!p) return false;
    view.zpDalsiMenu = null;
    const { k, m } = p;
    const cacheKlic = klicCtecky(k === 'ds' ? 'datovka' : ucetPodleKodu(k), m);
    const text = cteckaCache.get(cacheKlic)?.data?.text || '';
    const navrhData = datumZTextuZpravy(`${m.predmet || ''} ${text}`) || plusDny(dnes(), 7);
    db.terminy.push({
      id: uid(),
      nazev: m.predmet || 'Termín z pošty',
      datum: navrhData,
      popis: `Ze zprávy od ${jmenoOdesilatele(m.od)}${m.cj ? ` (č. j. ${m.cj})` : ''}.`,
      hotovo: false,
    });
    ulozit();
    view = { tab: 'kalendar', kv: 'terminy' };
    return 'nahoru';
  },
  'zp-ai-shrnout': (d) => {
    view.zpDalsiMenu = null;
    const p = zpravaPodleKlice(d.klic);
    if (!p) return false;
    if (typeof aiNast === 'undefined' || !aiNast?.maKlic) {
      alert('Nejdřív zadejte klíč k Google Gemini v Nastavení (AI asistent).');
      return false;
    }
    const { k, m } = p;
    const cacheKlic = klicCtecky(k === 'ds' ? 'datovka' : ucetPodleKodu(k), m);
    const text = String(cteckaCache.get(cacheKlic)?.data?.text || '').trim();
    if (!text) { alert('Zpráva nemá text k shrnutí (nebo se obsah ještě nenačetl).'); return false; }
    if (!confirm(`Odeslat tuto zprávu do Google Gemini?\n\nOdejde odesílatel, předmět a text zprávy${text.length > 12000 ? ' (prvních 12 000 znaků)' : ''}, včetně osobních údajů, které v ní jsou. Přílohy se neodesílají.`)) return false;
    aiShrnutiZprav[d.klic] = { stav: 'pracuje', text: 'AI připravuje shrnutí…' };
    render();
    const pokyny = 'Jsi asistent místostarosty malé české obce. Shrň tuto zprávu velmi stručně česky do 3 až 5 odrážek: 1) o co jde, 2) jaké jsou termíny nebo částky, 3) co by měla obec udělat. Odpověz JSON objektem {"shrnuti":"..."}';
    aiPozadavek(`zprava:${d.klic}`, '/api/ai/zapis', aiJson({ pokyny, zadani: `Předmět: ${m.predmet}\nOd: ${m.od}\n\n${text.slice(0, 12000)}` }), (r) => r.json())
      .then((v) => { aiShrnutiZprav[d.klic] = { stav: 'hotovo', text: String(v?.shrnuti || v?.text || 'Nepodařilo se shrnout.').trim() }; })
      .catch((e) => { if (e.preruseno) delete aiShrnutiZprav[d.klic]; else aiShrnutiZprav[d.klic] = { stav: 'chyba', text: `Chyba: ${e.message}` }; })
      .finally(() => render());
    return false;
  },
  'ds-hledat-otevrit': () => {
    sejmiOdeslatKoncept();
    view.dsHledatOtevreno = !view.dsHledatOtevreno;
    view.dsHledatStav = '';
  },
  'ds-hledat-spustit': () => {
    const q = ($('#ds-hledat-q')?.value || '').trim();
    view.dsHledatQ = q;
    if (q.length < 2) { view.dsHledatStav = 'Zadejte alespoň 2 znaky.'; return; }
    view.dsHledatStav = 'Vyhledávám v ISDS…';
    view.dsHledatVysledky = [];
    render();
    api('/api/datovka/hledat', { dotaz: q })
      .then((r) => {
        view.dsHledatVysledky = Array.isArray(r?.vysledky) ? r.vysledky : [];
        view.dsHledatStav = view.dsHledatVysledky.length ? `Nalezeno ${kolik(view.dsHledatVysledky.length, 'schránka', 'schránky', 'schránek')}.` : 'Žádná datová schránka nebyla nalezena.';
      })
      .catch((e) => { view.dsHledatStav = `Chyba: ${e.message}`; })
      .finally(() => render());
    return false;
  },
  'ds-hledat-vybrat': (d) => {
    const v = (view.dsHledatVysledky || [])[+d.i];
    if (!v) return false;
    sejmiOdeslatKoncept();
    const k = zajistiOdeslatKoncept();
    k.schranka = v.id;
    view.dsHledatOtevreno = false;
    // ulozime do adresare, pokud tam jeste neni
    if (!(db.posta.kontakty || []).some((x) => (x.schranka || '').toLowerCase() === v.id.toLowerCase())) {
      db.posta.kontakty.push({ id: uid(), jmeno: v.nazev, email: '', schranka: v.id, poznamka: v.adresa || '' });
      ulozit();
    }
  },
  'ds-nacist-odeslane': () => {
    dsPrace('Načítám odeslané datové zprávy…', async () => {
      const seznam = await api('/api/datovka/odeslane', { dni: 90 });
      db.datovka.odeslane ??= [];
      let nove = 0;
      for (const m of seznam) {
        const ex = db.datovka.odeslane.find((x) => x.id === m.id);
        if (ex) Object.assign(ex, m);
        else { db.datovka.odeslane.push(m); nove++; }
      }
      ulozit();
      return `Odeslané datovky: ve schránce ${kolik(seznam.length, 'zpráva', 'zprávy', 'zpráv')} za 90 dní, nových ${nove}.`;
    });
    return false;
  },
  'ds-dorucenka': (d) => {
    const dsId = d.id, spisId = d.spis, dokId = d.dok;
    dsPrace(`Ověřuji doručení DZ ${dsId}…`, async () => {
      const res = await api('/api/datovka/dorucenka', { id: dsId, zaznam: spisId ? dokId : '' });
      // zapiseme stav k zaznamu bez cj, do spisu i do odeslanych datovek
      const bez = (db.posta.odeslaneBezCj || []).find((x) => x.dsId === dsId);
      if (bez) { bez.stavDoruceni = res.stavText; bez.doruceno = res.doruceno || ''; }
      if (spisId) {
        const z = spisPodleId(spisId);
        const dok = z && z.dokumenty.find((x) => x.id === dokId);
        if (dok && dok.vypraveno) {
          dok.vypraveno.stavDoruceni = res.stavText;
          dok.vypraveno.doruceno = res.doruceno || '';
          if (res.soubor && !(dok.soubory || []).includes(res.soubor)) {
            (dok.soubory ??= []).push(res.soubor);
            zapisProtokol(z, `Stažena doručenka ${res.soubor} (${res.stavText})`);
          }
        }
      }
      const od = (db.datovka.odeslane || []).find((x) => x.id === dsId);
      if (od) { od.stavText = res.stavText; od.doruceno = res.doruceno || ''; }
      ulozit();
      return `Datová zpráva ${dsId}: ${res.stavText}${res.doruceno ? ` (${fmt(res.doruceno.slice(0, 10))})` : ''}${res.soubor ? `, doručenka uložena jako ${res.soubor}` : ''}.`;
    });
    return false;
  },
  'ds-zachranit-koncici': () => {
    const koncici = (db.datovka?.zpravy || []).filter((m) => m.stav === 'nova' && !m.kos && zbyvaDniDatovky(m) <= 14);
    if (!koncici.length) return false;
    if (!confirm(`Hromadně zaevidovat ${kolik(koncici.length, 'datovou zprávu', 'datové zprávy', 'datových zpráv')} před 90denním smazáním?\n\nKe každé se založí nový spis a uloží se přílohy i podepsané .zfo na disk.`)) return false;
    dsPrace(`Zálohuji a eviduji ${koncici.length} datovek…`, async () => {
      let hotovo = 0, chyb = 0;
      for (const m of koncici) {
        try {
          await zaevidujZpravu({
            kanal: 'datovka', m, spisId: null,
            najdi: () => db.datovka.zpravy.find((x) => x.id === m.id) || m,
            uloz: (dokId) => api('/api/datovka/ulozit', { id: m.id, zaznam: dokId }),
          });
          hotovo++;
        } catch (e) { chyb++; }
      }
      return `Záchrana datovek: zaevidováno ${hotovo}${chyb ? `, nepovedlo se ${chyb}` : ''}.`;
    });
    return false;
  },
  'odeslane-filtr': (d) => { view.odFiltr = d.f; },
  'zp-odpovedet': (d) => { pripravOdpovedNeboPreposlani(d.klic, 'odpovedet'); return false; },
  'zp-preposlat': (d) => { pripravOdpovedNeboPreposlani(d.klic, 'preposlat'); return false; },
  'zp-hvezda': (d) => { const p = zpravaPodleKlice(d.klic); if (p) { p.m.hvezda = !p.m.hvezda; ulozit(); } },
  'zp-neprectene': (d) => { const p = zpravaPodleKlice(d.klic); if (p) { p.m.precteno = false; ulozit(); } },
  'adr-pridat': () => { db.posta.kontakty.push({ id: uid(), jmeno: '', email: '', schranka: '', poznamka: '' }); ulozit(); },
  'adr-smazat': (d) => { db.posta.kontakty.splice(+d.i, 1); ulozit(); },
  'adr-napsat': (d) => {
    const k = novyOdeslatKoncept();
    k.kanal = d.k;
    if (d.k === 'datovka') k.schranka = d.cil; else { k.komu = d.cil; k.text = vlozPodpisDoTextu('', k.ucet); k.html = esc(k.text).replace(/\n/g, '<br>'); }
    odeslatKoncept = k; odeslatHlaska = '';
    view = { tab: 'posta', pv: 'odeslat' };
    return 'nahoru';
  },
  'sab-pridat': () => { db.posta.sablony.push({ id: uid(), nazev: 'Nová šablona', predmet: '', text: '' }); ulozit(); },
  'sab-smazat': (d) => { db.posta.sablony.splice(+d.i, 1); ulozit(); },
  'prav-pridat': () => { db.posta.pravidla.push({ id: uid(), vzorek: '', akce: 'preskocit' }); ulozit(); },
  'prav-smazat': (d) => { db.posta.pravidla.splice(+d.i, 1); ulozit(); },
  'prav-pouzit': () => {
    const vse = KANALY_ZPRAV.flatMap((kl) => db[kl]?.zpravy || []);
    const n = uplatnitPravidlaPosty(vse);
    if (n) ulozit();
    alert(n ? `Pravidla se uplatnila na ${kolik(n, 'zprávu', 'zprávy', 'zpráv')}.` : 'Žádná nová zpráva pravidlům neodpovídá.');
  },
  'prav-z-odesilatele': (d) => {
    const p = zpravaPodleKlice(d.klic);
    if (!p) return false;
    const vzorek = adresaEmailu(p.m.od) || jmenoOdesilatele(p.m.od);
    if (!vzorek || !confirm(`Přidat pravidlo: zprávy od „${vzorek}“ automaticky přeskočit?\n\nPravidlo lze kdykoliv smazat v Pošta → Adresář.`)) return false;
    db.posta.pravidla.push({ id: uid(), vzorek, akce: 'preskocit' });
    uplatnitPravidlaPosty(KANALY_ZPRAV.flatMap((kl) => db[kl]?.zpravy || []));
    ulozit();
  },
});

document.addEventListener('change', (e) => {
  if (e.target.dataset && e.target.dataset.actChange === 'posta-auto-zmena') {
    db.posta.autoStahovani = +e.target.value || 0;
    ulozit();
    if (typeof nastavAutoStahovaniPosty === 'function') nastavAutoStahovaniPosty();
  }
  if (e.target.id === 'posta-ds-auto') { db.posta.dsAuto = e.target.checked; ulozit(); }
});

// Automaticka kontrola e-mailu na pozadi (datovka se nestahuje na pozadi kvuli § 17 zak. c. 300/2008 Sb.)
let postaAutoTimer = null;
function nastavAutoStahovaniPosty() {
  if (postaAutoTimer) { clearInterval(postaAutoTimer); postaAutoTimer = null; }
  const min = +(db?.posta?.autoStahovani || 0);
  if (!min || min < 1) return;
  postaAutoTimer = setInterval(() => {
    if (typeof emailPracuje !== 'undefined' && emailPracuje) return;
    if (typeof nactiEmailUcty === 'function' && !nactiEmailUcty()) return;
    const ucty = EMAIL_UCTY.filter((kl) => emailNastaven(kl) && !emailNast[kl]?.demo);
    if (!ucty.length) return;
    nacistUcty(dniZprav(), ucty).then(() => { aktualizujOdznakPosty(); if (view.tab === 'posta') render(); }).catch(() => {});
  }, min * 60000);
}

// Odznak poctu novych nezaevidovanych zprav primo na zalozce Posta v levem panelu
function aktualizujOdznakPosty() {
  const btn = document.querySelector('#nav button[data-tab=posta]');
  if (!btn || !db) return;
  const pocet = KANALY_ZPRAV.reduce((s, kl) => s + (db[kl]?.zpravy || []).filter((m) => m.stav === 'nova' && !m.precteno && !m.kos).length, 0);
  let odznak = btn.querySelector('.nav-odznak');
  if (!pocet) { if (odznak) odznak.remove(); return; }
  if (!odznak) { odznak = document.createElement('span'); odznak.className = 'nav-odznak'; btn.appendChild(odznak); }
  odznak.textContent = pocet > 99 ? '99+' : String(pocet);
}

// Jednorazove automaticke stazeni posty po startu / nacteni dat z Disku: e-maily vzdy, datovky jen s volbou db.posta.dsAuto
// (i pouhe nacteni seznamu je prihlaseni do schranky a dodane zpravy se jim povazuji za dorucene)
let postaStartStazeno = false;
async function stahnoutPostuPoStartu() {
  if (postaStartStazeno || !db) return;
  postaStartStazeno = true;
  if (typeof nactiEmailUcty === 'function') nactiEmailUcty();
  if (typeof nactiDsNast === 'function') nactiDsNast();
  // pockej kratce na nacteni nastaveni kanalu ze serveru
  for (let i = 0; i < 15; i++) {
    const emOk = typeof emailNast === 'object' && EMAIL_UCTY.every((kl) => emailNast[kl]);
    const dsOk = typeof dsNast === 'object' && dsNast !== null;
    if (emOk && dsOk) break;
    await new Promise((r) => setTimeout(r, 150));
  }
  const dni = typeof dniZprav === 'function' ? dniZprav() : 7;
  const ucty = EMAIL_UCTY.filter((kl) => emailNastaven(kl) && !emailNast[kl]?.demo);
  const ulohy = [];
  if (ucty.length && typeof nacistUcty === 'function') {
    ulohy.push(nacistUcty(dni, ucty).catch(() => {}));
  }
  if (db.posta.dsAuto && typeof dsNastavena === 'function' && dsNastavena() && !dsNast?.demo && typeof nacistDatovky === 'function') {
    ulohy.push(nacistDatovky(Math.min(dni, 90)).catch(() => {}));
  }
  if (ulohy.length) {
    await Promise.all(ulohy);
    aktualizujOdznakPosty();
    if (view.tab === 'posta') render();
  }
}

function spustitPoNacteniPosty() {
  aktualizujOdznakPosty();
  nastavAutoStahovaniPosty();
  stahnoutPostuPoStartu();
}

PO_ZMENE.push(aktualizujOdznakPosty);

