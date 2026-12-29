// Vypraveni odeslaneho dokumentu: aplikace pripravi dopis v PDF a vse potrebne podle zpusobu odeslani,
// uzivatel zkontroluje a jednim potvrzenim odesle (e-mail, datova schranka) nebo oznaci jako vypravene (posta, osobne).
let vypPracuje = false;
let vypHlaska = '';
// Rozepsane udaje pruvodce (adresy, predmet, text, vyber priloh) preziji prekresleni stranky; plati pro jeden dokument,
// zpusob vypraveni a formu odpovedi: { d, zpusob, forma, komu, kopie, predmet, text, schranka, kcj, info, pril: { soubor: zaskrtnuto } }
let vypKoncept = null;
function vypZapamatuj() {
  const el = document.querySelector('.vyprava[data-d]');
  if (!el) return;
  const h = (id) => { const x = document.getElementById(id); return x ? x.value : undefined; };
  vypKoncept = { d: el.dataset.d, zpusob: el.dataset.zpusob, forma: el.dataset.forma, komu: h('vy-komu'), kopie: h('vy-kopie'), predmet: h('vy-predmet'), text: h('vy-text'), schranka: h('vy-schranka'), kcj: h('vy-kcj'), info: h('vy-info'),
    pril: Object.fromEntries([...el.querySelectorAll('.vy-pril')].map((x) => [x.value, x.checked])) };
}
for (const udalost of ['input', 'change']) document.addEventListener(udalost, (e) => { if (e.target.closest && e.target.closest('.vyprava') && e.target.type !== 'file') vypZapamatuj(); }, true);
// Zmena zpusobu vypraveni meni i dopis (zpusob je v nem uveden): nepodepsane PDF se vytvori znovu samo,
// podepsane zustane oznacene „neni aktualni“, protoze novym vytvorenim by podpis zanikl.
document.addEventListener('change', (e) => {
  if (!e.target.closest || !e.target.closest('.vyprava') || !/\.zpusob$/.test(e.target.dataset.path || '')) return;
  setTimeout(() => {
    const z = otevrenySpis(), d = z && z.dokumenty.find((x) => x.id === view.vyp);
    if (d && !d.vypraveno && d.text !== undefined && d.dopisPdf && !d.podpis && !pdfAktualni(z, d) && !vypPracuje) vypPrace('Připravuji dopis v PDF…', () => vypravaPdf(z, d));
  }, 0);
});

const nazevPdfDopisu = (z, d) => `${nazevSouboruPisemnosti(d)}-${cisloDokumentu(z, d).replace(/[^\w.-]+/g, '-')}.pdf`;
const vypravaStav = (d) => (d.vypraveno ? `<span class="tag ok">vypraveno ${fmt(d.vypraveno.datum)}</span>` : '<span class="tag warn">čeká na vypravení</span>');
const vypravaTlacitko = (d) => `<button class="btn ${d.vypraveno ? '' : 'primary'}" data-act="vyp-otevrit" data-d="${d.id}">${d.vypraveno ? 'Údaje o vypravení' : 'Vypravit'}</button>`;

// Napsany dopis, ktery jeste neodesel, je videt na prehledu: spis uz muze byt oznaceny jako vyrizeny (odpovedi),
// lhuta se tedy nehlida, a na samotne odeslani by se dalo zapomenout. Starsi nez 90 dni se nepripominaji.
ZDROJE_PREHLEDU.push(() => db.posta.zaznamy.filter((z) => !z.zruseno).flatMap((z) => z.dokumenty.filter((d) => d.smer === 'odeslany' && d.text !== undefined && !d.vypraveno && !d.demo && d.datum && dniDo(d.datum) >= -90)
  .map((d) => [`Odeslat dopis č. j. ${cisloDokumentu(z, d)}: ${d.popis || z.vec || 'bez popisu'}`, '<span class="tag warn">čeká na vypravení</span>', { act: 'posta-otevrit', id: z.id }])));

async function vypPrace(popis, prace) {
  vypPracuje = true; vypHlaska = popis; render();
  try { vypHlaska = (await prace()) || ''; } catch (e) { vypHlaska = e.message; }
  vypPracuje = false; render();
}

// vytvori nebo obnovi PDF dopisu a zaradi ho mezi soubory dokumentu
async function vypravaPdf(z, d) {
  const drive = d.dopisPdf;
  const r = await api('/api/dopis-pdf', { html: htmlProExport(dokumentDopis(z, d)), zapati: patickaText(), dok: d.id, nazev: nazevPdfDopisu(z, d) });
  if (!d.soubory.includes(r.nazev)) d.soubory.unshift(r.nazev);
  d.dopisPdf = r.nazev; d.dopisPdfV = 3;
  // Soubory s drivejsim znenim dopisu (podepsany soubor, PDF pod puvodnim cislem jednacim) ve spisu zustavaji,
  // ale mezi prilohami se uz samy nenabizeji k odeslani (d.stareDopisy).
  const stare = new Set(d.stareDopisy || []);
  if (drive && drive !== r.nazev && d.soubory.includes(drive)) stare.add(drive);
  // nove PDF je nepodepsane; drive prevzaty podepsany soubor uz k nemu nepatri
  if (d.podpis) { if (d.podpis.soubor !== r.nazev && d.soubory.includes(d.podpis.soubor)) stare.add(d.podpis.soubor); zapisProtokol(z, `Dopis ${cisloDokumentu(z, d)} byl vytvořen znovu, dřívější elektronický podpis už neplatí`); delete d.podpis; }
  stare.delete(r.nazev);
  if (stare.size) d.stareDopisy = [...stare]; else delete d.stareDopisy;
  // otisk az po zarazeni drivejsich zneni: ta se mezi prilohy dopisu nepocitaji
  d.dopisPdfZ = otiskDopisu3(z, d);
  ulozit();
}
// Otisk vseho, co je v dopisu napsano. Kdyz se cokoli z toho zmeni, PDF uz neni aktualni a pred odeslanim se vytvori znovu
// (jinak by odeslo s puvodnim cislem jednacim, adresatem nebo podpisem). Starsi PDF (bez d.dopisPdfV) maji kratsi otisk.
const otiskDopisu = (z, d) => [d.text, d.popis, d.kdo, d.datum, d.podepisuje || '', cisloDokumentu(z, d), d.zpusob || '', kCj(z, d), z.vyrizuje || '', podepisujeDopis(d).jmeno, podepisujeDopis(d).funkce, db.obec.nazev].join('|');
// od verze 3 (1.10) je v dokumentu i druh pisemnosti a prilohy (pocet v zahlavi, seznam na konci)
const otiskDopisu3 = (z, d) => [otiskDopisu(z, d), druhPisemnosti(d), seznamPriloh(d, z).join('\n')].join('|');
const otiskDopisuDrive = (d) => `${d.text}|${d.popis}|${d.kdo}|${d.datum}|${d.podepisuje || ''}`;
const pdfAktualni = (z, d) => !!d.dopisPdf && d.soubory.includes(d.dopisPdf) && d.dopisPdfZ === (d.dopisPdfV >= 3 ? otiskDopisu3(z, d) : d.dopisPdfV ? otiskDopisu(z, d) : otiskDopisuDrive(d));
// podepsany soubor plati jen k aktualnimu zneni dopisu
const podpisPlatny = (z, d) => !!d.podpis && d.soubory.includes(d.podpis.soubor) && pdfAktualni(z, d);
const souborDopisu = (z, d) => (podpisPlatny(z, d) ? d.podpis.soubor : d.dopisPdf);

async function overPodpis(z, d, soubor, volby = {}) {
  const r = await api(`/api/pdf-podpis?z=${encodeURIComponent(d.id)}&n=${encodeURIComponent(soubor)}`);
  if (!r.podpis) return false;
  if (volby.jenOverit) return r;
  d.podpis = { soubor, razitko: r.razitko, kdy: dnes(), kdo: podepisujeDopis(d).jmeno };
  zapisProtokol(z, `Dopis ${cisloDokumentu(z, d)} elektronicky podepsán (${soubor})${r.razitko ? ', s časovým razítkem' : ''}`);
  ulozit();
  return true;
}

let pdfProgram = null; // zjisteni, zda je v pocitaci Adobe Acrobat
function krokPodpis(z, d) {
  if (!pdfAktualni(z, d)) return '';
  if (!pdfProgram) { pdfProgram = {}; api('/api/pdf-program').then((p) => { pdfProgram = p; if (p.acrobat) render(); }).catch(() => {}); }
  const p = podpisPlatny(z, d) ? d.podpis : null;
  return `<div class="vyp-podpis"><b>Elektronický podpis:</b>
    ${p ? `<span class="tag ok">podepsáno</span> <a href="#" data-act="dok-soubor" data-d="${d.id}" data-i="${d.soubory.indexOf(p.soubor)}">${esc(p.soubor)}</a>${p.razitko ? ' <span class="tag ok">časové razítko</span>' : ' <span class="muted">bez časového razítka dokumentu</span>'}
        <button class="link" data-act="pod-zrusit" data-d="${d.id}">zrušit</button>
        <br><span class="muted">Odešle se podepsaný soubor. Aplikace pozná, že soubor podpis obsahuje, jeho platnost neověřuje.</span>`
      : `<span class="tag plain">nepodepsáno</span>
        <span class="muted">Podepisuje ${esc(podepisujeDopis(d).jmeno)}, ${esc(podepisujeDopis(d).funkce)}. Krok je nepovinný.</span>
        <p><a class="btn" href="/api/soubor?z=${encodeURIComponent(d.id)}&n=${encodeURIComponent(d.dopisPdf)}" download="${esc(d.dopisPdf)}">a) Uložit dopis jako…</a>
          ${pdfProgram && pdfProgram.acrobat ? `<button class="btn" data-act="pod-acrobat" data-d="${d.id}">Otevřít v Adobe Acrobatu</button>` : ''}</p>
        <label style="max-width:460px;margin-top:6px">b) Převzít podepsaný soubor<input type="file" class="pod-soubor" data-d="${d.id}" accept="application/pdf,.pdf" style="margin-top:4px"></label>
        <span class="muted">Dopis uložte, kam chcete, otevřete ho v Adobe Acrobatu nebo jiném podepisovacím programu, podepište certifikátem a podepsaný soubor tady převezměte.
          <button class="link" data-act="pod-otevrit" data-d="${d.id}">Otevřít ve výchozím programu</button>
          <button class="link" data-act="pod-zkontrolovat" data-d="${d.id}">Podepsal jsem přímo uložený soubor, zkontrolovat</button></span>`}</div>`;
}

function oznacVypraveno(z, d, udaje) {
  // kdo dopis podepsal, se zapise k dokumentu: pozdejsi zmena slozeni zastupitelstva uz vypraveny dopis nezmeni
  if (d.text !== undefined) { const p = podepisujeDopis(d); d.podepsal = { id: p.id || '', jmeno: p.jmeno || '', funkce: p.funkce || '' }; }
  d.vypraveno = { datum: dnes(), ...udaje };
  vypKoncept = null;
  zapisProtokol(z, `Dokument ${cisloDokumentu(z, d)} vypraven (${udaje.zpusob}${udaje.komu ? ' → ' + udaje.komu : ''})${udaje.info ? ', ' + udaje.info : ''}`);
  if (!z.adresat) z.adresat = d.kdo;
  ulozit();
}

function vVyprava(z, d, dc) {
  if (d.vypraveno) {
    const v = d.vypraveno;
    return `<div class="vyprava ${objeveni('vyprava', d.id)}"><h2>Vypravení</h2>
      <p>Vypraveno <b>${fmt(v.datum)}</b>, způsob: <b>${esc(v.zpusob)}</b>${v.komu ? `, adresát: ${esc(v.komu)}` : ''}${v.info ? `<br><span class="muted">${esc(v.info)}</span>` : ''}</p>
      ${vypHlaska ? `<p class="hlaska" id="vyp-po-odeslani">${esc(vypHlaska)}</p>` : ''}
      <p><button class="btn" data-act="vyp-otevrit" data-d="${d.id}">Zavřít</button> <button class="link" data-act="vyp-zrusit" data-d="${d.id}">Zrušit označení vypravení</button></p></div>`;
  }
  const zpusob = d.zpusob || (d.smer === 'odeslany' ? 'pošta' : 'e-mail');
  const maDopis = d.text !== undefined;
  // forma: 'dopis' = uredni dopis v priloze a v e-mailu jen kratky pruvodni text; 'text' = odpoved primo v e-mailu bez dopisu
  const forma = zpusob === 'e-mail' ? (maDopis ? (d.forma || 'dopis') : 'prilohy') : '';
  // rozepsane udaje plati jen pro stejny dokument a zpusob; text jen pro stejnou formu odpovedi
  const k = vypKoncept && vypKoncept.d === d.id && vypKoncept.zpusob === zpusob ? vypKoncept : {};
  const hod = (klic, vychozi) => (k[klic] !== undefined && (klic !== 'text' || k.forma === forma) ? k[klic] : vychozi);
  const dalsi = d.soubory.filter((n) => n !== d.dopisPdf && n !== d.podpis?.soubor);
  const stare = new Set(d.stareDopisy || []);
  const krok1 = maDopis
    ? `<p><b>1. Dopis v PDF:</b> ${pdfAktualni(z, d) ? `<a href="#" data-act="dok-soubor" data-d="${d.id}" data-i="${d.soubory.indexOf(d.dopisPdf)}">${esc(d.dopisPdf)}</a> <span class="tag ok">připraven</span>` : '<span class="tag warn">není aktuální</span>'}
        <button class="link" data-act="vyp-pdf" data-d="${d.id}">${pdfAktualni(z, d) ? 'vytvořit znovu' : 'vytvořit'}</button></p>`
    : '<p><b>1. Dokument:</b> odešlou se soubory přiložené k dokumentu.</p>';
  // soubor s drivejsim znenim dopisu se sam neodesila; uzivatel ho muze zaskrtnout
  const prilohy = dalsi.length ? `<p class="muted" style="margin:6px 0">Další přílohy: ${dalsi.map((n) => `<label class="inline" style="margin:0 12px 0 0"><input type="checkbox" class="vy-pril" value="${esc(n)}" ${(k.pril && n in k.pril ? k.pril[n] : !stare.has(n)) ? 'checked' : ''}> ${esc(n)}${stare.has(n) ? ' <span class="muted">(dřívější znění dopisu)</span>' : ''}</label>`).join('')}</p>` : '';
  const vyber = `<label style="max-width:240px">2. Způsob vypravení<select data-path="${dc}.zpusob" data-rr>${ZPUSOBY_DORUCENI.filter((x) => x !== 'e-podatelna').map((m) => `<option ${m === zpusob ? 'selected' : ''}>${m}</option>`).join('')}</select></label>`;
  const rucne = `<button class="btn" data-act="vyp-rucne" data-d="${d.id}">Označit jako vypravené ručně</button>`;
  let telo;

  if (zpusob === 'e-mail') {
    // odesila se vzdy z hlavni schranky, i kdyz zprava prisla do druhe
    const nacteno = nactiEmailUcty();
    const ucet = hlavniEmail();
    const en = nacteno ? emailNast[ucet] : null;
    const pripraveno = nacteno && emailMuzeOdeslat(ucet);
    const odkud = en ? (en.odesilatel || en.user || '') : '';
    const dveSchranky = nacteno && (emailNastaven('email2') || db.email2.zpravy.length > 0);
    const adresa = adresaEmailu(d.kdo);
    const pruvodni = `Dobrý den,\n\nv příloze Vám zasíláme ${maDopis ? `odpověď obce ${db.obec.nazev} ve věci „${d.popis}“` : `dokument ve věci „${d.popis}“`} (č. j. ${cisloDokumentu(z, d)}).\n\nS pozdravem\n${podepisujeDopis(d).jmeno}\n${podepisujeDopis(d).funkce} obce ${db.obec.nazev}`;
    const textEmailu = forma === 'text' ? d.text : pruvodni;
    telo = `<div class="row"><label style="flex:2">Komu (e-mail, více adres oddělte čárkou)<input type="text" id="vy-komu" value="${esc(hod('komu', adresa))}"></label>
        <label style="flex:2">Kopie (nepovinné)<input type="text" id="vy-kopie" value="${esc(hod('kopie', ''))}"></label></div>
      <label>Předmět<input type="text" id="vy-predmet" value="${esc(hod('predmet', `${d.popis} – č. j. ${cisloDokumentu(z, d)}`))}"></label>
      ${dveSchranky ? `<p class="muted" style="margin:0 0 8px">Odejde z hlavní schránky <b>${esc(nazevUctu(ucet))}</b>${odkud && odkud !== nazevUctu(ucet) ? ` (${esc(odkud)})` : ''}.</p>` : ''}
      ${maDopis ? `<label style="max-width:520px">Forma odpovědi<select data-path="${dc}.forma" data-rr>
          <option value="dopis" ${forma === 'dopis' ? 'selected' : ''}>Úřední dopis v příloze, v e-mailu jen krátký průvodní text</option>
          <option value="text" ${forma === 'text' ? 'selected' : ''}>Odpověď přímo v textu e-mailu, bez dopisu v příloze</option></select></label>` : ''}
      <label>${forma === 'text' ? 'Text e-mailu (odpověď)' : 'Průvodní text e-mailu'}
        <span class="noprint" style="float:right;font-weight:400;display:inline-flex;gap:8px;font-size:12.5px">
          <button type="button" class="link" data-act="vyp-sablona" data-s="odpoved" data-d="${d.id}">vložit: odpověď</button>
          <button type="button" class="link" data-act="vyp-sablona" data-s="smlouva" data-d="${d.id}">vložit: podepsaná smlouva / dokument</button>
        </span>
        <textarea id="vy-text" style="min-height:${forma === 'text' ? 180 : 130}px">${esc(hod('text', textEmailu))}</textarea></label>
      <p class="muted" style="margin:8px 0 0">${forma === 'dopis' ? `Přiloží se úřední dopis <b>${esc(souborDopisu(z, d) || nazevPdfDopisu(z, d))}</b>${podpisPlatny(z, d) ? ' s elektronickým podpisem' : ''}.` : forma === 'text' ? 'Dopis v PDF se nepřiloží, zůstane jen uložený ve spisu.' : ''}</p>
      ${prilohy}
      <label style="max-width:420px">Připojit další dokument<input type="file" class="dok-soubory" data-d="${d.id}" multiple style="margin-top:4px"></label>
      ${nacteno && !pripraveno ? '<p class="muted">Odchozí pošta není nastavená, proto zatím nejde odeslat přímo. Doplňte server odchozí pošty v připojení hlavní schránky (Zprávy → ozubené kolečko), nebo dopis odešlete ze svého poštovního programu.</p>' : ''}
      ${en && en.demo ? '<p class="muted">Zkušební režim: e-mail se ve skutečnosti neodešle, jen se vyzkouší celý postup.</p>' : ''}
      <p><button class="btn primary" data-act="vyp-email" data-d="${d.id}" ${vypPracuje || !pripraveno || (forma === 'dopis' && !pdfAktualni(z, d)) ? 'disabled' : ''}>3. Odeslat e-mail${forma === 'dopis' ? ' s dopisem' : ''}</button>
        <button class="btn" data-act="vyp-program" data-d="${d.id}">Otevřít v poštovním programu</button> ${rucne}</p>`;
  } else if (zpusob === 'datová schránka') {
    if (!dsNast) { api('/api/datovka/nastaveni').then((n) => { dsNast = n; render(); }).catch(() => { dsNast = {}; render(); }); }
    const pripraveno = dsNast && (dsNast.demo || (dsNast.user && dsNast.maHeslo));
    telo = `<div class="row"><label>ID schránky adresáta<input type="text" id="vy-schranka" value="${esc(hod('schranka', d.schranka || ''))}" maxlength="7" placeholder="7 znaků"></label>
        <label style="flex:3">Věc<input type="text" id="vy-predmet" value="${esc(hod('predmet', d.popis))}" maxlength="255"></label>
        <label>K jejich č. j.<input type="text" id="vy-kcj" value="${esc(hod('kcj', kCj(z, d)))}" maxlength="50"></label></div>
      <p class="muted" style="margin:8px 0">Adresát: ${esc(d.kdo) || 'neuveden'}. Naše číslo jednací ve zprávě: ${esc(cisloDokumentu(z, d))}. Datová zpráva nemá vlastní text, odešle se ${maDopis ? 'úřední dopis a zvolené přílohy' : 'dokument (zvolené přiložené soubory)'}.</p>
      ${prilohy}
      <label style="max-width:420px">Připojit další dokument<input type="file" class="dok-soubory" data-d="${d.id}" multiple style="margin-top:4px"></label>
      ${dsNast && !pripraveno ? '<p class="muted">Datová schránka není v aplikaci přihlášená (záložka Datovka → Přihlášení). Dopis v PDF můžete odeslat ručně na portálu a pak vypravení označit.</p>' : ''}
      ${dsNast && dsNast.demo ? '<p class="muted">Zkušební režim: datová zpráva se ve skutečnosti neodešle, jen se vyzkouší celý postup.</p>' : ''}
      <p><button class="btn primary" data-act="vyp-datovka" data-d="${d.id}" ${vypPracuje || !pripraveno || (maDopis && !pdfAktualni(z, d)) ? 'disabled' : ''}>3. Odeslat datovou zprávu</button> ${rucne}</p>`;
  } else {
    telo = `${prilohy ? prilohy.replace(/<input type="checkbox"[^>]*>/g, '') : ''}
      <label style="max-width:420px">${zpusob === 'pošta' ? 'Podací číslo zásilky (nepovinné)' : 'Poznámka k předání (nepovinné)'}<input type="text" id="vy-info" value="${esc(hod('info', ''))}" placeholder="${zpusob === 'pošta' ? 'např. RR123456789CZ' : 'např. převzal osobně dne…'}"></label>
      <p>${maDopis ? `<button class="btn" data-act="dok-dopis" data-d="${d.id}">3. Vytisknout dopis</button>` : ''}
        <button class="btn primary" data-act="vyp-rucne" data-d="${d.id}">${maDopis ? '4.' : '3.'} Označit jako vypravené</button></p>`;
  }
  return `<div class="vyprava ${objeveni('vyprava', d.id)}" data-d="${d.id}" data-zpusob="${esc(zpusob)}" data-forma="${forma}"><h2>Vypravení dokumentu ${esc(cisloDokumentu(z, d))}</h2>
    ${d.smer !== 'odeslany' ? `<p class="muted" style="margin:4px 0 8px">Poznámka: v evidenci zůstává původní druh dokumentu (<b>${esc(SMERY[d.smer] || d.smer)}</b>).</p>` : ''}
    ${krok1}${maDopis ? krokPodpis(z, d) : ''}${vyber}${telo}
    ${vypHlaska ? `<p class="hlaska">${esc(vypHlaska)}</p>` : ''}
    <p><button class="link" data-act="vyp-otevrit" data-d="${d.id}">zavřít průvodce</button></p></div>`;
}

// adresy z pole formulare: oddelene carkou, strednikem nebo novym radkem
const seznamAdres = (t) => String(t || '').split(/[;,\n]+/).map((a) => a.trim()).filter(Boolean);
const poznamkaKopie = (r) => (r.odeslanoDo ? `; kopie uložena do složky ${r.odeslanoDo}` : r.kopieChyba ? '; kopie do odeslané pošty se neuložila' : '');
const vybranePrilohy = (z, d) => [...(d.text !== undefined && d.dopisPdf && !(d.zpusob === 'e-mail' && d.forma === 'text') ? [souborDopisu(z, d)] : []), ...[...document.querySelectorAll('.vy-pril')].filter((x) => x.checked).map((x) => x.value)];
// zkusebni rezim schranky nesmi oznacit skutecny dokument za vypraveny: nic neodeslo
const JEN_ZKOUSKA = 'Schránka je ve zkušebním režimu, zpráva se ve skutečnosti neodeslala. Dokument proto zůstává nevypravený; zkušební režim vypnete v připojení schránky.';

Object.assign(akce, {
  'vyp-sablona': (x) => {
    const z = otevrenySpis(), d = dokumentSpisu(x.d);
    if (!z || !d) return false;
    const cj = cisloDokumentu(z, d);
    const vec = d.popis || z.vec || 'věc';
    const podpis = podepisujeDopis(d);
    const sablona = x.s === 'smlouva'
      ? `Dobrý den,\n\nv příloze Vám zasíláme podepsaný dokument / smlouvu ve věci „${vec}“ (č. j. ${cj}).\n\nS pozdravem\n${podpis.jmeno}\n${podpis.funkce} obce ${db.obec.nazev}`
      : `Dobrý den,\n\nv příloze Vám zasíláme odpověď obce ${db.obec.nazev} ve věci „${vec}“ (č. j. ${cj}).\n\nS pozdravem\n${podpis.jmeno}\n${podpis.funkce} obce ${db.obec.nazev}`;
    const ta = document.getElementById('vy-text');
    if (ta) { ta.value = sablona; ta.focus(); }
    vypZapamatuj();
    return false;
  },
  'vyp-otevrit': (x) => {
    const z = otevrenySpis(), d = dokumentSpisu(x.d);
    if (view.vyp === d.id) { view.vyp = null; vypHlaska = ''; return; }
    // puvodni druh dokumentu (prijaty / interni) se v evidenci neprepise
    view.vyp = d.id; view.did = null; vypHlaska = '';
    if (vypKoncept && vypKoncept.d !== d.id) vypKoncept = null;
    // podepsany dopis se sam znovu nevytvari (podpis by zanikl bez vedomi uzivatele): pruvodce ukaze „neni aktualni“
    if (!d.vypraveno && d.text !== undefined && !pdfAktualni(z, d) && !d.podpis) setTimeout(() => vypPrace('Připravuji dopis v PDF…', () => vypravaPdf(z, d)), 0);
  },
  'vyp-pdf': (x) => {
    const z = otevrenySpis(), d = dokumentSpisu(x.d);
    if (d.podpis && !confirm('Dopis je elektronicky podepsaný. Novým vytvořením PDF podpis zanikne a bude potřeba podepsat znovu. Pokračovat?')) return false;
    view.pdfDok = d.id;
    vypPrace(d.smer === 'odeslany' ? 'Připravuji dopis v PDF…' : 'Ukládám PDF do spisu…', async () => { await vypravaPdf(z, d); return d.smer === 'odeslany' ? '' : `PDF uloženo do spisu: ${d.dopisPdf}`; }); return false;
  },
  'pod-otevrit': (x) => { const d = dokumentSpisu(x.d); fetch(`/api/priloha-otevrit?z=${encodeURIComponent(d.id)}&n=${encodeURIComponent(d.dopisPdf)}`, { method: 'POST' }); vypHlaska = 'Dopis je otevřený v programu pro PDF. Po podepsání a uložení stiskněte „Podepsáno, zkontrolovat“.'; },
  'pod-acrobat': (x) => { const d = dokumentSpisu(x.d); fetch(`/api/priloha-otevrit?program=acrobat&z=${encodeURIComponent(d.id)}&n=${encodeURIComponent(d.dopisPdf)}`, { method: 'POST' }); vypHlaska = 'Dopis je otevřený v Adobe Acrobatu. Po podepsání ho uložte a převezměte podepsaný soubor, nebo při uložení přes původní soubor stiskněte „zkontrolovat“.'; },
  'pod-slozka': (x) => { const d = dokumentSpisu(x.d); fetch(`/api/priloha-otevrit?slozka=1&z=${encodeURIComponent(d.id)}&n=${encodeURIComponent(d.dopisPdf)}`, { method: 'POST' }); return false; },
  'pod-zkontrolovat': (x) => {
    const z = otevrenySpis(), d = dokumentSpisu(x.d);
    vypPrace('Kontroluji podpis…', async () => ((await overPodpis(z, d, d.dopisPdf)) ? '' : 'V souboru jsem elektronický podpis nenašel. Pokud jste podepsaný dopis uložili pod jiným názvem nebo jinam, převezměte ho polem níže.'));
    return false;
  },
  'pod-zrusit': (x) => { const z = otevrenySpis(), d = dokumentSpisu(x.d); delete d.podpis; zapisProtokol(z, `Zrušeno označení elektronického podpisu dopisu ${cisloDokumentu(z, d)}`); ulozit(); },
  'vyp-email': (x) => {
    const z = otevrenySpis(), d = dokumentSpisu(x.d);
    const komu = seznamAdres($('#vy-komu').value).join(', '), kopie = seznamAdres($('#vy-kopie').value).join(', '), predmet = $('#vy-predmet').value.trim(), text = $('#vy-text').value, soubory = vybranePrilohy(z, d);
    if (!komu) { alert('Vyplňte adresu příjemce.'); return false; }
    vypZapamatuj();
    const ucet = hlavniEmail();
    const odkud = emailNast[ucet] ? (emailNast[ucet].odesilatel || emailNast[ucet].user || '') : '';
    if (!confirm(`Odeslat e-mail na adresu ${komu}${kopie ? ` (kopie: ${kopie})` : ''}${odkud ? ` ze schránky ${odkud}` : ''}?\n\nPřílohy: ${soubory.length ? soubory.join(', ') : 'žádné'}\n\nOdeslání nejde vzít zpět.`)) return false;
    vypPrace('Odesílám e-mail…', async () => {
      const r = await api('/api/email/odeslat', { dok: d.id, soubory, komu, kopie, predmet, text, odJmeno: nazevObceCely(), ucet: ucetParam(ucet) });
      if (r.ukazka && !d.demo) return JEN_ZKOUSKA;
      // adresy, ktere server odmitl, e-mail nedostaly: do zaznamu o vypraveni jdou jen ty prijate
      const odm = (r.odmitnuti || []).map((a) => a.toLowerCase());
      const prijate = (seznam) => seznamAdres(seznam).filter((a) => !odm.includes(a.toLowerCase())).join(', ');
      const komuDoslo = prijate(komu), kopieDosla = prijate(kopie);
      oznacVypraveno(z, d, { zpusob: 'e-mail', komu: kopieDosla ? `${komuDoslo}; kopie: ${kopieDosla}` : komuDoslo, info: `${odkud ? 'ze schránky ' + odkud + '; ' : ''}${soubory.length ? 'přílohy: ' + soubory.join(', ') : 'bez příloh'}; ${r.ukazka ? 'zkušební režim, ve skutečnosti neodesláno' : 'ID zprávy ' + r.id}${odm.length ? `; server odmítl: ${r.odmitnuti.join(', ')}` : ''}${poznamkaKopie(r)}` });
      return [odm.length ? `Server odchozí pošty odmítl ${odm.length === 1 ? 'adresu' : 'adresy'} ${r.odmitnuti.join(', ')}. ${odm.length === 1 ? 'Na tuto adresu' : 'Na tyto adresy'} e-mail neodešel; ostatním příjemcům ano.` : '',
        r.kopieChyba ? `E-mail odešel, ale kopii se nepodařilo uložit do odeslané pošty: ${r.kopieChyba}` : ''].filter(Boolean).join(' ');
    });
    return false;
  },
  'vyp-datovka': (x) => {
    const z = otevrenySpis(), d = dokumentSpisu(x.d);
    const schranka = $('#vy-schranka').value.trim(), predmet = $('#vy-predmet').value.trim(), kJejichCj = $('#vy-kcj').value.trim(), soubory = vybranePrilohy(z, d);
    vypZapamatuj();
    // chyba se ukaze primo v pruvodci jeste pred dotazem na odeslani; rozepsana pole zustavaji
    if (!/^[a-z0-9]{7}$/i.test(schranka)) { vypHlaska = 'ID datové schránky adresáta má mít 7 znaků.'; return; }
    vypHlaska = '';
    if (!confirm(`Odeslat datovou zprávu do schránky ${schranka} (${d.kdo || 'adresát neuveden'}) s ${kolik(soubory.length, 'dokumentem', 'dokumenty', 'dokumenty')}?\n\n${soubory.join(', ')}\n\nZkontrolujte ID schránky: odeslání nejde vzít zpět.`)) return false;
    vypPrace('Odesílám datovou zprávu…', async () => {
      const r = await api('/api/datovka/odeslat', { dok: d.id, soubory, schranka, predmet, kCj: kJejichCj, naseCj: cisloDokumentu(z, d) });
      if (r.ukazka && !d.demo) return JEN_ZKOUSKA;
      d.schranka = schranka;
      oznacVypraveno(z, d, {
        zpusob: 'datová schránka',
        komu: `${d.kdo || ''} (${schranka})`.trim(),
        info: r.ukazka ? 'zkušební režim, ve skutečnosti neodesláno' : `ID datové zprávy ${r.id}`,
        dsId: r.ukazka ? '' : String(r.id || ''),
        soubory,
        kdy: new Date().toISOString(),
        kam: schranka,
      });
      return '';
    });
    return false;
  },
  // postovni program dostane to, co je v pruvodci prave ted (adresy, predmet, text); dlouhy text jde pres schranku
  'vyp-program': (x) => {
    const adresy = seznamAdres($('#vy-komu').value), kopie = seznamAdres($('#vy-kopie').value), predmet = $('#vy-predmet').value.trim(), text = $('#vy-text').value;
    if (!adresy.length) { alert('Vyplňte adresu příjemce.'); return false; }
    vypZapamatuj();
    const adresa = (telo) => `mailto:${adresy.join(',')}?subject=${encodeURIComponent(predmet)}${kopie.length ? `&cc=${encodeURIComponent(kopie.join(','))}` : ''}${telo ? `&body=${encodeURIComponent(telo)}` : ''}`;
    const pozn = ' Přílohy do e-mailu vložte ručně a po odeslání tady vypravení označte.';
    if (adresa(text).length <= ADRESA_NEJVYS) { window.open(adresa(text), '_blank', 'noopener'); vypHlaska = `E-mail je připravený v poštovním programu.${pozn}`; return; }
    const otevri = (zkopirovano) => {
      vypHlaska = (zkopirovano ? 'Text je na předání poštovnímu programu příliš dlouhý. Je zkopírovaný ve schránce: v otevřeném e-mailu ho vložte klávesami Ctrl+V.' : 'Text je na předání poštovnímu programu příliš dlouhý a zkopírovat se ho nepodařilo. Označte ho tady a zkopírujte ručně.') + pozn;
      window.open(adresa(''), '_blank', 'noopener'); render();
    };
    (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(() => otevri(true)).catch(() => otevri(false));
    return false;
  },
  'vyp-rucne': (x) => {
    const z = otevrenySpis(), d = dokumentSpisu(x.d);
    oznacVypraveno(z, d, { zpusob: d.zpusob || (d.smer === 'odeslany' ? 'pošta' : 'e-mail'), komu: d.kdo, info: ($('#vy-info') ? $('#vy-info').value.trim() : '') || 'vypraveno ručně' });
    vypHlaska = '';
  },
  'vyp-zrusit': (x) => {
    const z = otevrenySpis(), d = dokumentSpisu(x.d);
    if (!confirm('Zrušit označení vypravení? Pokud byla zpráva skutečně odeslána, tímto se neodvolá.')) return false;
    delete d.vypraveno; vypHlaska = ''; zapisProtokol(z, `Zrušeno označení vypravení dokumentu ${cisloDokumentu(z, d)}`); ulozit();
  },
});

// prevzeti podepsaneho PDF ulozeneho mimo slozku dokumentu
document.addEventListener('change', async (e) => {
  if (!e.target.classList || !e.target.classList.contains('pod-soubor') || !e.target.files[0]) return;
  const z = otevrenySpis(), d = dokumentSpisu(e.target.dataset.d), f = e.target.files[0];
  e.target.value = '';
  if (!z || !d) return;
  if (!d.dopisPdf) { vypHlaska = 'Dopis v PDF ještě není vytvořený.'; render(); return; }
  vypPrace('Přebírám podepsaný soubor…', async () => {
    const cil = /\.pdf$/i.test(d.dopisPdf) ? d.dopisPdf.replace(/\.pdf$/i, '-podepsany.pdf') : `${d.dopisPdf}-podepsany.pdf`;
    const docasny = cil.replace(/\.pdf$/i, '-tmp.pdf');
    let nazevTmp = '';
    try {
      const r = await fetch(prilohaUrl(d, docasny), { method: 'POST', body: f });
      if (!r.ok) throw new Error(await r.text());
      nazevTmp = (await r.json()).nazev;
      const info = await overPodpis(z, d, nazevTmp, { jenOverit: true });
      if (!info) {
        await fetch(prilohaUrl(d, nazevTmp), { method: 'DELETE' }).catch(() => {});
        nazevTmp = '';
        return `V souboru ${f.name} jsem elektronický podpis nenašel, nepřevzal jsem ho.`;
      }
      let finalni = nazevTmp;
      await fetch(prilohaUrl(d, cil), { method: 'DELETE' });
      const r2 = await fetch(prilohaUrl(d, cil), { method: 'POST', body: f });
      if (r2.ok) {
        finalni = (await r2.json()).nazev;
        await fetch(prilohaUrl(d, nazevTmp), { method: 'DELETE' }).catch(() => {});
      } else {
        d.soubory = d.soubory.filter((n) => n !== cil);
      }
      nazevTmp = '';
      d.podpis = { soubor: finalni, razitko: !!info.razitko, kdy: dnes(), kdo: podepisujeDopis(d).jmeno };
      zapisProtokol(z, `Dopis ${cisloDokumentu(z, d)} elektronicky podepsán (${finalni})${info.razitko ? ', s časovým razítkem' : ''}`);
      if (!d.soubory.includes(finalni)) d.soubory.push(finalni);
      ulozit();
      return '';
    } catch (err) {
      if (nazevTmp) await fetch(prilohaUrl(d, nazevTmp), { method: 'DELETE' }).catch(() => {});
      throw err;
    }
  });
});
