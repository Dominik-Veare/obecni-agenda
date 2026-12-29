// Mini-pruvodce „Skeny / fotky -> jedno PDF“ pro kazdy dokument ve spisu (prijaty, odeslany, interni, uredni zaznam, dopis).
// Umoznuje vybrat vice obrazku (JPEG, PNG, WEBP, BMP), zmenit poradi listu, otocit o 90 stupnu, priblizit si kazdy list,
// dat vyslednemu souboru nazev a sloucit je primo do vicestrankoveho A4 PDF ulozeneho v dokumentu.
let skenStav = null; // { dokId, nazev, listy: [{ id, file, url, nazev, rotace }], zvetsenyId, pracuje, chyba }
const SKEN_OBRAZEK_RE = /\.(jpe?g|png|webp|bmp)$/i;

function skenVychoziNazev(z, dok) {
  const zaklad = String(dok.popis || z.vec || 'sken').toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32) || 'sken';
  const cj = `${z.poradi}-${z.rok}-${dok.c}`;
  return `${cj}-${zaklad}.pdf`;
}

function skenUvolni() {
  if (skenStav) {
    for (const l of skenStav.listy || []) {
      try { URL.revokeObjectURL(l.url); } catch (e) { /* nic */ }
    }
  }
  skenStav = null;
}

function skenOtevriProSoubory(dokId, soubory) {
  const z = otevrenySpis();
  const dok = z && z.dokumenty.find((x) => x.id === dokId);
  if (!dok) return;
  const obr = [...soubory].filter((f) => SKEN_OBRAZEK_RE.test(f.name) || /^image\/(jpeg|png|webp|bmp)/i.test(f.type));
  if (!obr.length) return;
  if (!skenStav || skenStav.dokId !== dokId) {
    skenUvolni();
    skenStav = {
      dokId,
      nazev: skenVychoziNazev(z, dok),
      listy: [],
      zvetsenyId: null,
      pracuje: false,
      chyba: '',
    };
  }
  for (const file of obr) {
    skenStav.listy.push({
      id: uid(),
      file,
      url: URL.createObjectURL(file),
      nazev: file.name,
      rotace: 0,
    });
  }
  render();
}

function skenPrectiNazevZDom() {
  const inp = document.getElementById('sken-nazev');
  if (inp && skenStav) skenStav.nazev = inp.value;
}

// Precte EXIF Orientation tag (0x0112) z JPEG; vraci 1, kdyz chybi nebo nejde o JPEG
function exifOrientace(ab) {
  const v = new DataView(ab);
  if (v.byteLength < 4 || v.getUint16(0, false) !== 0xFFD8) return 1;
  let off = 2;
  while (off + 4 <= v.byteLength) {
    const marker = v.getUint16(off, false);
    off += 2;
    if (marker === 0xFFD9 || marker === 0xFFDA) break;
    const delka = v.getUint16(off, false);
    if (delka < 2 || off + delka > v.byteLength) break;
    if (marker === 0xFFE1 && delka >= 16) {
      if (v.getUint32(off + 2, false) === 0x45786966 && v.getUint16(off + 6, false) === 0x0000) {
        const tiff = off + 8;
        const endian = v.getUint16(tiff, false);
        const le = endian === 0x4949;
        if (!le && endian !== 0x4D4D) return 1;
        if (v.getUint16(tiff + 2, le) !== 0x002A) return 1;
        const ifd0 = tiff + v.getUint32(tiff + 4, le);
        if (ifd0 + 2 > off + delka) return 1;
        const pocet = v.getUint16(ifd0, le);
        for (let i = 0; i < pocet; i++) {
          const ent = ifd0 + 2 + i * 12;
          if (ent + 12 > off + delka) break;
          if (v.getUint16(ent, le) === 0x0112) {
            const hodnota = v.getUint16(ent + 8, le);
            return hodnota >= 1 && hodnota <= 8 ? hodnota : 1;
          }
        }
        return 1;
      }
    }
    off += delka;
  }
  return 1;
}

// Vykresli obrazek na <canvas> se spravnou orientaci (Chromium pri vykresleni respektuje EXIF orientaci) a rucni rotaci
function skenOtocenyCanvas(list) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const rot = ((list.rotace % 360) + 360) % 360;
      const otoceno = rot === 90 || rot === 270;
      const canvas = document.createElement('canvas');
      canvas.width = otoceno ? img.naturalHeight : img.naturalWidth;
      canvas.height = otoceno ? img.naturalWidth : img.naturalHeight;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.rotate((rot * Math.PI) / 180);
      ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
      resolve(canvas);
    };
    img.onerror = () => reject(new Error(`Obrázek ${list.nazev} se nepodařilo načíst.`));
    img.src = list.url;
  });
}

async function skenNaCanvasBlob(list) {
  const canvas = await skenOtocenyCanvas(list);
  const jePng = /\.png$/i.test(list.nazev) || /^image\/png$/i.test(list.file.type);
  const jeWebp = /\.webp$/i.test(list.nazev) || /^image\/webp$/i.test(list.file.type);
  const mime = jePng ? 'image/png' : jeWebp ? 'image/webp' : 'image/jpeg';
  const blob = await new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error(`Obrázek ${list.nazev} se nepodařilo otočit.`))), mime, 0.92);
  });
  let nazev = list.nazev;
  if (mime === 'image/jpeg' && !/\.(jpe?g)$/i.test(nazev)) nazev = nazev.replace(/\.[^.]+$/, '') + '.jpg';
  return { blob, nazev };
}

// Pripravi obrazek k vlozeni do pdf-lib: u WEBP/BMP, pri rucnim otoceni nebo pri EXIF orientaci prevede pres <canvas> na JPEG
async function skenNaBase64(list) {
  const jeJpeg = /\.(jpe?g)$/i.test(list.nazev) || /^image\/jpeg$/i.test(list.file.type);
  const jePng = /\.png$/i.test(list.nazev) || /^image\/png$/i.test(list.file.type);
  let ab = null;
  let maExifOtoceni = false;
  if (jeJpeg || jePng) {
    ab = await list.file.arrayBuffer();
    if (jeJpeg && exifOrientace(ab) !== 1) maExifOtoceni = true;
  }
  const potrebujeCanvas = list.rotace % 360 !== 0 || maExifOtoceni || (!jeJpeg && !jePng);
  if (!potrebujeCanvas) {
    const bytes = new Uint8Array(ab);
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) {
      bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    }
    return {
      nazev: list.nazev,
      mime: jePng ? 'image/png' : 'image/jpeg',
      dataBase64: btoa(bin),
    };
  }
  const canvas = await skenOtocenyCanvas(list);
  const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
  return {
    nazev: list.nazev,
    mime: 'image/jpeg',
    dataBase64: dataUrl.split(',')[1] || '',
  };
}

function vSkenPruvodce(dokId) {
  if (!skenStav || skenStav.dokId !== dokId) return '';
  const zvetseny = skenStav.zvetsenyId ? skenStav.listy.find((l) => l.id === skenStav.zvetsenyId) : null;
  return `<div class="sken-pruvodce ${objeveni('sken-pruvodce', dokId)}">
    <div class="between" style="flex-wrap:wrap;gap:8px">
      <h3 style="margin:0;font-size:15px">Mini-průvodce: skeny / obrázky → jedno PDF (${skenStav.listy.length} ${kolik(skenStav.listy.length, 'list', 'listy', 'listů').replace(/^\d+\s*/, '')})</h3>
      <button type="button" class="link" data-act="sken-zavrit">zavřít</button>
    </div>
    <p class="muted" style="margin:6px 0 10px">Seřaďte naskenované listy do správného pořadí, případně je otočte nebo přibližte pro kontrolu čitelnosti, a sloučením uložte jedno čisté vícestránkové PDF.</p>
    <div class="row" style="align-items:flex-end;margin-bottom:12px">
      <label style="flex:2;margin:0">Název výsledného PDF souboru
        <input type="text" id="sken-nazev" value="${esc(skenStav.nazev)}" placeholder="např. 10-2026-2-smlouva.pdf">
      </label>
      <label class="btn" style="margin:0;flex:0 0 auto;cursor:pointer">+ Přidat další listy<input type="file" class="sken-pridat-input" data-d="${esc(dokId)}" multiple accept=".jpg,.jpeg,.png,.webp,.bmp,image/*" style="display:none"></label>
    </div>
    <div class="sken-mrizka">
      ${skenStav.listy.map((l, idx) => `<div class="sken-karta">
        <div class="sken-nahled" data-act="sken-zvetsit" data-id="${esc(l.id)}" title="Klikněte pro přiblížení">
          <img src="${l.url}" alt="${esc(l.nazev)}" style="transform:rotate(${l.rotace}deg)">
        </div>
        <div class="sken-popis"><b>${idx + 1}. list</b> <span class="muted" title="${esc(l.nazev)}">${esc(l.nazev)}</span></div>
        <div class="sken-ovladani">
          <button type="button" class="btn" data-act="sken-posun" data-i="${idx}" data-s="-1" ${idx === 0 ? 'disabled' : ''} title="Posunout dopředu">←</button>
          <button type="button" class="btn" data-act="sken-posun" data-i="${idx}" data-s="1" ${idx === skenStav.listy.length - 1 ? 'disabled' : ''} title="Posunout dozadu">→</button>
          <button type="button" class="btn" data-act="sken-otocit" data-id="${esc(l.id)}" title="Otočit o 90°">↻</button>
          <button type="button" class="btn" data-act="sken-zvetsit" data-id="${esc(l.id)}" title="Přiblížit list">🔍</button>
          <button type="button" class="link" data-act="sken-odebrat" data-id="${esc(l.id)}" title="Odebrat list" style="margin-left:auto">×</button>
        </div>
      </div>`).join('')}
    </div>
    ${skenStav.chyba ? `<p class="hlaska" style="margin-top:10px">${esc(skenStav.chyba)}</p>` : ''}
    <div class="sken-akce">
      <button type="button" class="btn primary" data-act="sken-vytvorit" ${skenStav.pracuje || !skenStav.listy.length ? 'disabled' : ''}>${skenStav.pracuje ? 'Skládám PDF…' : `Vytvořit PDF (${skenStav.listy.length}) a uložit do dokumentu`}</button>
      <button type="button" class="btn" data-act="sken-ulozit-zvlast" ${skenStav.pracuje || !skenStav.listy.length ? 'disabled' : ''}>Uložit jako jednotlivé obrázky</button>
      <button type="button" class="link" data-act="sken-zavrit" ${skenStav.pracuje ? 'disabled' : ''}>zrušit</button>
    </div>
    ${zvetseny ? `<div class="sken-lupa" data-act="sken-lupa-zavrit">
      <div class="sken-lupa-box" onclick="event.stopPropagation()">
        <div class="between" style="margin-bottom:8px">
          <b>${skenStav.listy.indexOf(zvetseny) + 1}. list · ${esc(zvetseny.nazev)}</b>
          <span><button type="button" class="btn" data-act="sken-otocit" data-id="${esc(zvetseny.id)}">↻ Otočit o 90°</button> <button type="button" class="btn" data-act="sken-lupa-zavrit">Zavřít</button></span>
        </div>
        <div class="sken-lupa-obr"><img src="${zvetseny.url}" alt="${esc(zvetseny.nazev)}" style="transform:rotate(${zvetseny.rotace}deg)"></div>
      </div>
    </div>` : ''}
  </div>`;
}

Object.assign(akce, {
  'sken-zavrit': () => { skenUvolni(); },
  'sken-lupa-zavrit': () => { if (skenStav) skenStav.zvetsenyId = null; },
  'sken-zvetsit': (d) => {
    skenPrectiNazevZDom();
    if (skenStav) skenStav.zvetsenyId = skenStav.zvetsenyId === d.id ? null : d.id;
  },
  'sken-otocit': (d) => {
    skenPrectiNazevZDom();
    const l = skenStav && skenStav.listy.find((x) => x.id === d.id);
    if (l) l.rotace = (l.rotace + 90) % 360;
  },
  'sken-posun': (d) => {
    skenPrectiNazevZDom();
    if (!skenStav) return false;
    const i = +d.i, j = i + +d.s;
    if (j < 0 || j >= skenStav.listy.length) return false;
    const tmp = skenStav.listy[i];
    skenStav.listy[i] = skenStav.listy[j];
    skenStav.listy[j] = tmp;
  },
  'sken-odebrat': (d) => {
    skenPrectiNazevZDom();
    if (!skenStav) return false;
    const idx = skenStav.listy.findIndex((x) => x.id === d.id);
    if (idx < 0) return false;
    try { URL.revokeObjectURL(skenStav.listy[idx].url); } catch (e) { /* nic */ }
    skenStav.listy.splice(idx, 1);
    if (skenStav.zvetsenyId === d.id) skenStav.zvetsenyId = null;
    if (!skenStav.listy.length) skenUvolni();
  },
  'sken-vytvorit': async () => {
    if (!skenStav || !skenStav.listy.length || skenStav.pracuje) return false;
    skenPrectiNazevZDom();
    const z = otevrenySpis(), dok = dokumentSpisu(skenStav.dokId);
    if (!z || !dok) { skenUvolni(); return; }
    skenStav.pracuje = true; skenStav.chyba = ''; render();
    try {
      const obrazky = [];
      for (const l of skenStav.listy) obrazky.push(await skenNaBase64(l));
      const r = await fetch('/api/obrazky-do-pdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dokId: dok.id, nazev: skenStav.nazev || 'sken.pdf', obrazky }),
      });
      if (!r.ok) throw new Error(await r.text());
      const vys = await r.json();
      dok.soubory ??= [];
      dok.soubory.push(vys.nazev);
      if (!dok.listu) {
        dok.listu = vys.stran;
      } else if (+dok.listu < vys.stran && confirm(`Počet listů u dokumentu je nastaven na ${dok.listu}, nové PDF má ale ${kolik(vys.stran, 'list', 'listy', 'listů')}. Aktualizovat počet listů na ${vys.stran}?`)) {
        dok.listu = vys.stran;
      }
      zapisProtokol(z, `K dokumentu ${cisloDokumentu(z, dok)} vytvořeno PDF ze skenů: ${vys.nazev} (${kolik(vys.stran, 'list', 'listy', 'listů')})`);
      skenUvolni();
      ulozit();
      render();
    } catch (e) {
      if (skenStav) { skenStav.pracuje = false; skenStav.chyba = e.message; }
      render();
    }
    return false;
  },
  'sken-ulozit-zvlast': async () => {
    if (!skenStav || !skenStav.listy.length || skenStav.pracuje) return false;
    const z = otevrenySpis(), dok = dokumentSpisu(skenStav.dokId);
    if (!z || !dok) { skenUvolni(); return; }
    skenStav.pracuje = true; skenStav.chyba = ''; render();
    try {
      dok.soubory ??= [];
      for (const l of skenStav.listy) {
        const otoceny = l.rotace % 360 !== 0 ? await skenNaCanvasBlob(l) : null;
        const r = await fetch(prilohaUrl(dok, otoceny ? otoceny.nazev : l.nazev), { method: 'POST', body: otoceny ? otoceny.blob : l.file });
        if (!r.ok) throw new Error(await r.text());
        const nazev = (await r.json()).nazev;
        dok.soubory.push(nazev);
        zapisProtokol(z, `K dokumentu ${cisloDokumentu(z, dok)} přiložen soubor ${nazev}`);
      }
      skenUvolni();
      ulozit();
      render();
    } catch (e) {
      if (skenStav) { skenStav.pracuje = false; skenStav.chyba = e.message; }
      render();
    }
    return false;
  },
});

document.addEventListener('change', (e) => {
  if (!e.target.classList) return;
  if (e.target.classList.contains('sken-pridat-input')) {
    skenPrectiNazevZDom();
    if (e.target.files?.length) skenOtevriProSoubory(e.target.dataset.d, e.target.files);
    e.target.value = '';
    return;
  }
  if (e.target.classList.contains('dok-sken-input')) {
    if (e.target.files?.length) skenOtevriProSoubory(e.target.dataset.d, e.target.files);
    e.target.value = '';
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && skenStav && skenStav.zvetsenyId) {
    e.preventDefault();
    skenPrectiNazevZDom();
    skenStav.zvetsenyId = null;
    render();
  }
});
