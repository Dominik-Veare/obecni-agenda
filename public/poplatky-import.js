// Hromadne vlozeni poplatniku: text zkopirovany z tabulky, soubor CSV nebo tabulka Excel / LibreOffice.
// Sloupce se odhadnou a daji se rucne preradit; pred pridanim je videt nahled a duplicity se preskoci.
const IMP_SLOUPCE = { cele: 'Jméno a příjmení', jmeno: 'Jméno', prijmeni: 'Příjmení', adresa: 'Adresa', cp: 'Číslo popisné', typ: 'Typ (občan / chalupář)', psi: 'Počet psů', poznamka: 'Poznámka', nic: 'Přeskočit' };
const bezDiakritiky = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

// Normalizace adresy pro porovnani duplicit (napr. „Lhota č. p. 12“, „Lhota 12“ a „12“ -> „12“).
function normalizujAdresuImport(adresa) {
  let a = bezDiakritiky(adresa).replace(/\s+/g, ' ').trim();
  if (!a) return '';
  a = a.replace(/\bcislo\s+popisne\b/g, ' ').replace(/\bc\.?\s*p\.?(?![a-z])/g, ' ').replace(/\s+/g, ' ').trim();
  const obec = bezDiakritiky((db.obec && db.obec.nazev) || '');
  const jeEvid = /\bev\.?\s*c|\be\.\s*c|evid/.test(a);
  if (!jeEvid) {
    const slova = a.match(/[a-z]{2,}/g) || [];
    const jenObec = slova.every((s) => obec && obec.includes(s));
    if (jenObec) {
      const byt = a.match(/(\d+)\s*\/\s*(\d+)/);
      if (byt) return `${byt[1].replace(/^0+/, '') || '0'}/${byt[2].replace(/^0+/, '') || '0'}`;
      const cp = a.match(/\d+/);
      if (cp) return cp[0].replace(/^0+/, '') || '0';
    }
  }
  return a.replace(/\s*\/\s*/g, '/').replace(/\s+/g, ' ').trim();
}

// rozdeli text na radky a bunky; oddelovac: tabulator (kopie z Excelu), strednik nebo carka; uvozovky jako v CSV
function impBunky(text) {
  const radky = String(text || '').replace(/\r/g, '').split('\n').filter((r) => r.trim());
  if (!radky.length) return [];
  const pocet = (z) => radky.reduce((s, r) => s + r.split(z).length - 1, 0);
  const odd = pocet('\t') ? '\t' : pocet(';') >= radky.length * 0.6 ? ';' : pocet(',') >= radky.length * 0.9 ? ',' : null;
  return radky.map((r) => {
    if (!odd) return [r.trim()];
    const bunky = [];
    let b = '', uvozovky = false;
    for (let i = 0; i < r.length; i++) {
      const c = r[i];
      if (c === '"') { if (uvozovky && r[i + 1] === '"') { b += '"'; i++; } else uvozovky = !uvozovky; }
      else if (c === odd && !uvozovky) { bunky.push(b.trim()); b = ''; }
      else b += c;
    }
    bunky.push(b.trim());
    return bunky;
  });
}

function impTypSloupce(nazev) {
  const n = bezDiakritiky(nazev);
  if (n.includes('prijmeni') && n.includes('jmeno')) return 'cele';
  if (n.includes('prijmeni')) return 'prijmeni';
  if (n.includes('jmeno') || n === 'poplatnik' || n === 'obcan') return n.includes('jmeno') ? 'jmeno' : 'cele';
  if (/adres|bydlist|pobyt/.test(n)) return 'adresa';
  if (/popisn|^c\.? ?p\.?$|^cp$|cislo domu/.test(n)) return 'cp';
  if (/^(typ|druh)$|chalup|nemovitost|rekreac|trval/.test(n)) return 'typ';
  if (/^(pes|psi|psu)$|pocet psu|psu$/.test(n)) return 'psi';
  if (n.startsWith('pozn')) return 'poznamka';
  return null;
}

const impMaZahlavi = (bunky) => bunky.length > 1 && bunky[0].some((b) => impTypSloupce(b));

// odhad vyznamu sloupcu: podle zahlavi, jinak podle obsahu
function impOdhad(bunky, zahlavi) {
  const sloupcu = Math.max(...bunky.map((r) => r.length));
  if (zahlavi) {
    const m = bunky[0].map((b) => impTypSloupce(b) || 'nic');
    // samotne "jmeno" bez sloupce prijmeni znamena cele jmeno
    if (m.includes('jmeno') && !m.includes('prijmeni')) m[m.indexOf('jmeno')] = 'cele';
    return Array.from({ length: sloupcu }, (_, i) => m[i] || 'nic');
  }
  const data = bunky.slice(0, 30);
  const sloupec = (i) => data.map((r) => r[i] || '').filter(Boolean);
  const cisla = (i) => sloupec(i).length && sloupec(i).every((v) => /^\d{1,4}$/.test(v));
  const m = [];
  for (let i = 0; i < sloupcu; i++) {
    if (i === 0) m.push('cele');
    // cislo: male hodnoty vedle adresy jsou nejspis pocet psu, jinak cislo popisne
    else if (cisla(i)) m.push(m.includes('cp') || (m.includes('adresa') && Math.max(...sloupec(i).map(Number)) <= 5) ? 'psi' : 'cp');
    else if (!m.includes('adresa') && !m.includes('cp')) m.push('adresa');
    else if (!m.includes('poznamka')) m.push('poznamka');
    else m.push('nic');
  }
  return m;
}

// prevede vlozeny text na zaznamy poplatniku a oznaci duplicity
function impZaznamy() {
  const im = view.imp;
  const bunky = impBunky(im.text);
  if (!bunky.length) return { radky: [], sloupcu: 0, bunky };
  const sloupcu = Math.max(...bunky.map((r) => r.length));
  im.zahlavi ??= impMaZahlavi(bunky);
  if (!im.mapa || im.mapa.length !== sloupcu) im.mapa = impOdhad(bunky, im.zahlavi);
  const existujici = new Set(db.poplatky.poplatnici.map((p) => `${bezDiakritiky(p.jmeno)}|${normalizujAdresuImport(p.adresa)}`));
  const videne = new Set();
  const radky = bunky.slice(im.zahlavi ? 1 : 0).map((r, idx) => {
    const h = (typ) => im.mapa.map((m, i) => (m === typ ? r[i] || '' : '')).filter(Boolean).join(' ');
    const jmeno = h('cele') || [h('jmeno'), h('prijmeni')].filter(Boolean).join(' ');
    const cp = h('cp');
    const adresa = h('adresa') || (cp ? `${db.obec.nazev} ${cp}` : '');
    const typText = bezDiakritiky(h('typ'));
    const typZSloupce = /chalup|nemovit|rekreac|chata|objekt|bez\s*tp|neobydl|prazdn/.test(typText) ? 'nemovitost' : '';
    const typ = im.typy?.[idx] || typZSloupce || (im.vychoziTyp === 'nemovitost' ? 'nemovitost' : 'osoba');
    const klic = `${bezDiakritiky(jmeno)}|${normalizujAdresuImport(adresa)}`;
    const stav = !jmeno ? 'bez jména' : existujici.has(klic) ? 'už v evidenci' : videne.has(klic) ? 'dvakrát v seznamu' : '';
    videne.add(klic);
    return { idx, jmeno, adresa, typ, psi: Math.max(0, parseInt(h('psi'), 10) || 0), poznamka: h('poznamka'), stav };
  });
  return { radky, sloupcu, bunky };
}

// obsah souboru jako text: tabulky prevede sluzba aplikace, textove soubory se ctou primo
async function souborNaText(f) {
  if (/\.(xlsx|xls|ods)$/i.test(f.name)) {
    const r = await fetch(`/api/tabulka-na-csv?n=${encodeURIComponent(f.name)}`, { method: 'POST', body: f });
    if (!r.ok) throw new Error(await r.text());
    return r.text();
  }
  const buf = await f.arrayBuffer();
  let text = new TextDecoder('utf-8').decode(buf);
  // starsi exporty byvaji v kodovani Windows-1250
  if (text.includes('\ufffd')) text = new TextDecoder('windows-1250').decode(buf);
  return text.replace(/^\ufeff/, '');
}

function vImport() {
  const im = view.imp;
  const { radky, sloupcu, bunky } = impZaznamy();
  const nove = radky.filter((r) => !r.stav);
  const preskocene = radky.length - nove.length;
  const ukazka = bunky[im.zahlavi ? 1 : 0] || [];
  return `<div class="card import ${objeveni('pop-import')}"><div class="between"><h2>Vložit seznam poplatníků</h2><button class="link" data-act="imp-zavrit">zavřít</button></div>
    <p class="muted" style="margin-top:10px">Zkopírujte řádky z tabulky (Excel, LibreOffice) a vložte je sem, nebo napište jedno jméno na řádek. Jde načíst i soubor CSV, Excel nebo ODS.</p>
    <textarea id="imp-text" style="min-height:130px;font-family:Consolas,monospace;font-size:13px" placeholder="Jméno a příjmení&#9;Číslo popisné&#9;Počet psů&#10;Jan Novák&#9;12&#9;1&#10;Marie Nováková&#9;12&#9;0">${esc(im.text)}</textarea>
    <div class="row" style="align-items:center;margin-top:8px">
      <label style="flex:none;margin:0">Načíst ze souboru<input type="file" id="imp-soubor" accept=".csv,.txt,.xlsx,.xls,.ods" style="margin-top:4px"></label>
      ${bunky.length ? `<label class="inline" style="margin:0"><input type="checkbox" data-act-change="imp-zahlavi" ${im.zahlavi ? 'checked' : ''}> první řádek je záhlaví</label>` : ''}
      ${bunky.length ? `<label class="inline" style="margin:0"><input type="checkbox" data-act-change="imp-vychozi-typ" ${im.vychoziTyp === 'nemovitost' ? 'checked' : ''}> výchozí typ: chalupář / bez TP</label>` : ''}
      ${im.hlaska ? `<span class="muted">${esc(im.hlaska)}</span>` : ''}</div>
    ${sloupcu ? `
    <h2 style="margin-top:20px">Co je ve kterém sloupci</h2>
    <div class="row">${im.mapa.map((m, i) => `<label style="max-width:190px">${i + 1}. sloupec${ukazka[i] ? ` <span class="muted">(${esc(String(ukazka[i]).slice(0, 18))})</span>` : ''}<select data-act-change="imp-mapa" data-i="${i}">${Object.entries(IMP_SLOUPCE).map(([k, n]) => `<option value="${k}" ${k === m ? 'selected' : ''}>${n}</option>`).join('')}</select></label>`).join('')}</div>
    <h2 style="margin-top:20px">Náhled (${kolik(radky.length, 'řádek', 'řádky', 'řádků')})</h2>
    <table><tr><th>Jméno</th><th>Adresa</th><th>Typ</th><th class="num">Psů</th><th>Poznámka</th><th>Stav</th></tr>
      ${radky.slice(0, 8).map((r) => `<tr><td>${esc(r.jmeno) || '<span class="muted">—</span>'}</td><td>${esc(r.adresa)}</td><td><label class="inline" style="margin:0;white-space:nowrap"><input type="checkbox" data-act-change="imp-typ" data-i="${r.idx}" ${r.typ === 'nemovitost' ? 'checked' : ''}> chalupář</label></td><td class="num">${r.psi || '—'}</td><td>${esc(r.poznamka)}</td><td>${r.stav ? `<span class="tag warn">${r.stav}</span>` : '<span class="tag ok">přidá se</span>'}</td></tr>`).join('')}
      ${radky.length > 8 ? `<tr><td colspan="6" class="muted">… a ${tvar(radky.length - 8, 'další', 'další', 'dalších')} ${kolik(radky.length - 8, 'řádek', 'řádky', 'řádků')}</td></tr>` : ''}</table>
    <p style="margin-top:14px"><button class="btn primary" data-act="imp-pridat" ${nove.length ? '' : 'disabled'}>Přidat ${kolik(nove.length, 'poplatníka', 'poplatníky', 'poplatníků')}</button>
      ${preskocene ? `<span class="muted" style="margin-left:10px">${kolik(preskocene, 'řádek', 'řádky', 'řádků')} se přeskočí (bez jména nebo už v evidenci).</span>` : ''}</p>
    <p class="muted">Řádky označené jako <b>chalupář</b> se přidají jako nemovitosti bez trvalého pobytu (1× sazba); ostatní jako osoby přihlášené v obci. Osvobození a počet měsíců pak upravíte u jednotlivých poplatníků.</p>` : ''}
  </div>`;
}

Object.assign(akce, {
  'imp-otevrit': () => { view.imp = view.imp ? null : { text: '', typy: {}, vychoziTyp: 'osoba' }; view.vypis = null; },
  'imp-zavrit': () => { view.imp = null; },
  'imp-pridat': () => {
    const nove = impZaznamy().radky.filter((r) => !r.stav);
    for (const r of nove) db.poplatky.poplatnici.push({ id: uid(), jmeno: r.jmeno, adresa: r.adresa, typ: r.typ === 'nemovitost' ? 'nemovitost' : 'osoba', mesice: {}, osvobozen: false, duvod: '', psi: r.psi, psiOsvobozen: false, poznamka: r.poznamka, ...odRokuNoveho() });
    view.imp = null; view.impHotovo = `${tvar(nove.length, 'Přidán', 'Přidáni', 'Přidáno')} ${kolik(nove.length, 'poplatník', 'poplatníci', 'poplatníků')}.`;
    ulozit();
  },
});

// psani do pole neprekresluje stranku; nahled se prepocita po opusteni pole nebo vlozeni textu
document.addEventListener('input', (e) => { if (e.target.id === 'imp-text' && view.imp) view.imp.text = e.target.value; });
document.addEventListener('paste', (e) => { if (e.target.id === 'imp-text') setTimeout(() => { if (view.imp) { view.imp.text = $('#imp-text').value; view.imp.mapa = null; view.imp.zahlavi = undefined; view.imp.typy = {}; render(); } }, 0); });
document.addEventListener('change', async (e) => {
  const im = view.imp;
  if (!im) return;
  if (e.target.id === 'imp-text') { im.mapa = null; im.zahlavi = undefined; im.typy = {}; render(); }
  if (e.target.dataset && e.target.dataset.actChange === 'imp-zahlavi') { im.zahlavi = e.target.checked; im.mapa = null; im.typy = {}; render(); }
  if (e.target.dataset && e.target.dataset.actChange === 'imp-vychozi-typ') { im.vychoziTyp = e.target.checked ? 'nemovitost' : 'osoba'; render(); }
  if (e.target.dataset && e.target.dataset.actChange === 'imp-typ') { im.typy ??= {}; im.typy[+e.target.dataset.i] = e.target.checked ? 'nemovitost' : 'osoba'; render(); }
  if (e.target.dataset && e.target.dataset.actChange === 'imp-mapa') { im.mapa[+e.target.dataset.i] = e.target.value; render(); }
  if (e.target.id === 'imp-soubor' && e.target.files[0]) {
    const f = e.target.files[0];
    im.hlaska = 'Načítám soubor…'; render();
    try {
      im.text = await souborNaText(f);
      im.hlaska = `Načteno ze souboru ${f.name}.`;
    } catch (err) { im.hlaska = `Soubor se nepodařilo načíst: ${err.message}`; }
    im.mapa = null; im.zahlavi = undefined; im.typy = {}; render();
  }
});
