// Sanony a misto ulozeni: ktera cisla jednaci jsou v kterem sanonu a kde stoji, stitek na hrbet, obal spisu.
// db.posta.sanony = [{ id, rok, nazev, od, do, misto, sirka }]; prazdne „do“ = zatim otevreny sanon.
// z.ulozeno = vyjimka u jednoho spisu (kdyz neni v sanonu podle cisla).
DOPLNKY_DAT.push(() => { db.posta.sanony ??= []; });
const SIRKY_STITKU = { 61: 'široký šanon (8 cm)', 39: 'úzký šanon (5 cm)' };
const VYSKA_STITKU = 190;
const sanonyRoku = (r) => db.posta.sanony.filter((s) => s.rok === r).sort((a, b) => (+a.od || 1) - (+b.od || 1));
const sanonSpisu = (z) => sanonyRoku(z.rok).filter((s) => z.poradi >= (+s.od || 1) && (!+s.do || z.poradi <= +s.do)).pop() || null;
const popisSanonu = (s) => [s.nazev || `Spisy ${s.rok}`, s.misto].filter(Boolean).join(', ');
const ulozeniSpisu = (z) => (z.ulozeno || '').trim() || (sanonSpisu(z) ? popisSanonu(sanonSpisu(z)) : '');
const cislaSanonu = (s) => {
  const konec = +s.do || (sanonyRoku(s.rok).pop() === s ? Math.max(0, ...db.posta.zaznamy.filter((z) => z.rok === s.rok).map((z) => z.poradi)) : 0);
  return { od: +s.od || 1, do: uzaverkaRoku(s.rok) || +s.do ? konec : 0 };
};

// karta v Tisku sanonu
function vSanony(r) {
  const radky = sanonyRoku(r).map((s) => {
    const c = `posta.sanony.${db.posta.sanony.indexOf(s)}`;
    return `<tr><td><input type="text" data-path="${c}.nazev" data-rr aria-label="Název šanonu" value="${esc(s.nazev)}"></td>
      <td class="sanon-cisla"><input type="number" min="1" data-path="${c}.od" data-rr aria-label="Od čísla" value="${esc(s.od)}"> až <input type="number" min="1" data-path="${c}.do" data-rr aria-label="Do čísla" value="${esc(s.do)}" placeholder="dál"></td>
      <td><input type="text" data-path="${c}.misto" data-rr aria-label="Kde stojí" value="${esc(s.misto)}" list="dl-mista" placeholder="např. kancelář, skříň 2"></td>
      <td><select data-path="${c}.sirka" data-rr aria-label="Šířka hřbetu">${Object.entries(SIRKY_STITKU).map(([k, n]) => `<option value="${k}" ${+s.sirka === +k ? 'selected' : ''}>${n}</option>`).join('')}</select></td>
      <td class="nowrap"><button class="btn male" data-act="sanon-stitek" data-id="${s.id}">Štítek</button> <button class="link" data-act="sanon-smazat" data-id="${s.id}">smazat</button></td></tr>`;
  }).join('');
  const pocet = sanonyRoku(r).length;
  return `<div class="card" id="sanony"><div class="between"><h2>Šanony roku ${r}</h2><span>${pocet > 1 ? '<button class="btn" data-act="sanon-stitek">Všechny štítky</button> ' : ''}<button class="btn" data-act="sanon-pridat">+ Přidat šanon</button></span></div>
    ${radky ? `<table class="sanony-tab"><tr><th>Název</th><th>Čísla jednací</th><th>Kde stojí</th><th>Hřbet</th><th></th></tr>${radky}</table>` : '<p class="muted">Zapište, ve kterém šanonu a kde spisy leží. Údaj pak bude u každého spisu a na jeho obalu a vytisknete z něj štítek na hřbet.</p>'}
    <datalist id="dl-mista">${[...new Set(db.posta.sanony.map((s) => s.misto).filter(Boolean))].map((m) => `<option value="${esc(m)}">`).join('')}</datalist></div>`;
}
// radek v panelu spisu, oddil Ulozeni
function vUlozeniSpisu(z, c) {
  const s = sanonSpisu(z);
  return `<p style="margin:10px 0 0">Šanon: ${s ? `<b>${esc(popisSanonu(s))}</b>` : `<span class="muted">není zapsaný,</span> <button class="link" data-act="sanony-ukaz" data-r="${z.rok}">zapsat šanony roku ${z.rok}</button>`}</p>
    <label>Uloženo jinde (nepovinné)<input type="text" data-path="${c}.ulozeno" data-rr value="${esc(z.ulozeno || '')}" placeholder="když spis není v tomto šanonu"></label>`;
}

function dokumentObal(z) {
  const radek = (popis, h) => `<tr><td width="34%"><b>${popis}</b></td><td>${h || '&nbsp;'}</td></tr>`;
  const listu = z.dokumenty.reduce((n, d) => n + pocetListuDok(d), 0);
  return `<p class="center" style="margin:0;font-size:12pt;letter-spacing:.2em">SPIS</p>
    <h1 style="font-size:30pt;margin:2pt 0 6pt">${esc(cisloJednaci(z))}</h1>
    <p class="center" style="font-size:16pt;margin:0 0 16pt"><b>${esc(z.vec || 'bez popisu')}</b></p>
    ${z.zruseno ? `<p class="center"><b>ZRUŠENO ${fmt(z.zruseno.den)}: ${esc(z.zruseno.duvod)}</b></p>` : ''}
    <table class="doc-table" border="1" cellspacing="0" cellpadding="6" width="100%" style="font-size:11.5pt">
      ${radek(z.smer === 'vlastni' ? 'Koho se týká' : 'Odesílatel', esc(z.smer === 'vlastni' ? z.adresat : z.odesilatel))}
      ${radek('Založeno', fmt(z.datum))}
      ${radek('Vyřízeno', z.vyrizeno ? `${fmt(z.vyrizeno)}${z.zpusobVyrizeni ? `, ${esc(z.zpusobVyrizeni)}` : ''}` : '')}
      ${radek('Vyřizuje', esc(z.vyrizuje))}
      ${radek('Spisový znak', esc([z.spisZnak, polozkaPlanu(z.spisZnak)?.nazev].filter(Boolean).join(' ')))}
      ${radek('Skartační znak a lhůta', esc(z.skart))}
      ${radek('Dokumentů / listů', `${z.dokumenty.length} / ${listu}`)}
      ${radek('Uloženo', esc(ulozeniSpisu(z)))}
    </table>
    ${z.dokumenty.length ? `<h2 style="margin-top:16pt">Obsah spisu</h2><table class="doc-table" border="1" cellspacing="0" cellpadding="4" width="100%" style="font-size:9.5pt"><tr><th align="left">Číslo</th><th align="left">Datum</th><th align="left">Dokument</th><th>Listů</th></tr>
      ${[...z.dokumenty].sort((a, b) => a.c - b.c).map((d) => `<tr><td style="white-space:nowrap">${esc(cisloDokumentu(z, d))}</td><td style="white-space:nowrap">${fmt(d.datum)}</td><td>${esc([d.popis || z.vec, d.kdo].filter(Boolean).join(', '))}</td><td align="center">${pocetListuDok(d)}</td></tr>`).join('')}</table>` : ''}`;
}

// Stitky maji skutecnou velikost; na jeden list A4 se jich vejde vic vedle sebe.
function dokumentStitky(sanony) {
  const listy = [];
  for (const s of sanony) {
    const sirka = SIRKY_STITKU[s.sirka] ? +s.sirka : 61, l = listy[listy.length - 1];
    if (l && l.sirka + sirka <= 190) { l.sirka += sirka; l.stitky.push([s, sirka]); } else listy.push({ sirka, stitky: [[s, sirka]] });
  }
  const stitek = ([s, sirka]) => {
    const uzky = sirka < 50, c = cislaSanonu(s);
    return `<div class="stitek" style="width:${sirka}mm"><img src="znak.png" alt="" style="height:${uzky ? 20 : 26}mm">
      <p style="font-size:${uzky ? 10 : 13}pt;margin:3mm 0 0">${esc(nazevObceCely())}</p>
      <p style="font-size:${uzky ? 13 : 18}pt;font-weight:700;margin:12mm 0 0">${esc(s.nazev || 'Spisy')}</p>
      <p style="font-size:${uzky ? 34 : 50}pt;font-weight:700;line-height:1;margin:5mm 0 0">${s.rok}</p>
      <p style="font-size:${uzky ? 10 : 12}pt;margin:14mm 0 0">č. j.</p>
      <p style="font-size:${uzky ? 16 : 24}pt;font-weight:700;margin:0">${c.od} až ${c.do || '.........'}</p>
      <p style="font-size:${uzky ? 9 : 11}pt;margin:auto 0 0">${esc(s.misto)}</p></div>`;
  };
  return listy.map((l, i) => `<div class="slav-list" style="${i < listy.length - 1 ? 'page-break-after:always;break-after:page' : ''}"><style>
      .slav-list{box-sizing:border-box;width:210mm;height:296.5mm;padding:15mm 10mm;background:#fff;color:#000;font-family:"Segoe UI",Arial,sans-serif;display:flex;align-items:flex-start;overflow:hidden}
      .stitek{box-sizing:border-box;height:${VYSKA_STITKU}mm;padding:6mm 2mm;border:.3mm dashed #888;margin-left:-.3mm;display:flex;flex-direction:column;align-items:center;text-align:center;overflow-wrap:anywhere;overflow:hidden}
      .stitek p{max-width:100%}
    </style>${l.stitky.map(stitek).join('')}</div>`).join('');
}

Object.assign(akce, {
  'sanon-pridat': () => {
    const r = view.prok, jiz = sanonyRoku(r), posledni = jiz[jiz.length - 1];
    // dalsi sanon navazuje: predchozi konci poslednim cislem, ktere uz existuje
    const od = posledni ? (+posledni.do ? +posledni.do + 1 : Math.max(dalsiPoradi(r), (+posledni.od || 1) + 1)) : 1;
    if (posledni && !+posledni.do) posledni.do = od - 1;
    db.posta.sanony.push({ id: uid(), rok: r, nazev: posledni ? `Spisy ${jiz.length + 1}. díl` : 'Spisy', od, do: '', misto: posledni?.misto || '', sirka: posledni?.sirka || 61 });
    ulozit();
  },
  'sanon-smazat': (d) => {
    const s = db.posta.sanony.find((x) => x.id === d.id);
    if (!s || !confirm(`Smazat záznam o šanonu „${s.nazev || 'bez názvu'}“? Spisů se to netýká.`)) return false;
    db.posta.sanony.splice(db.posta.sanony.indexOf(s), 1); ulozit();
  },
  'sanon-stitek': (d) => {
    const sanony = d.id ? db.posta.sanony.filter((s) => s.id === d.id) : sanonyRoku(view.prok);
    otevritDokument({ nazev: `Stitky-sanonu-${sanony[0].rok}`, html: dokumentStitky(sanony), slavnostni: true });
    return 'nahoru';
  },
  'sanony-ukaz': (d) => { view = { tab: 'spisy', pv: 'tisk', prok: +d.r }; setTimeout(() => $('#sanony')?.scrollIntoView({ block: 'center' }), 0); },
  'spis-obal': () => {
    const z = otevrenySpis();
    otevritDokument({ nazev: `Obal-spisu-${cisloJednaci(z).replace(/\//g, '-')}`, html: dokumentObal(z), pozn: 'Interní dokument s osobními údaji.' });
    return 'nahoru';
  },
});
