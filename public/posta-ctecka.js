// Ctecka zprav: obsah e-mailu (i ve formatu HTML s vlozenymi obrazky), udaje datove zpravy a prilohy s nahledem.
// Pouziva se v zalozkach E-mail a Datovka i u dokumentu ve spisu.
const cteckaCache = new Map(); // klic -> { stav: 'nacitam' | 'hotovo' | 'chyba', data, chyba }
// V pameti zustava jen poslednich par prectenych zprav (telo e-mailu s vlozenymi obrazky ma i nekolik MB);
// starsi se pri dalsim otevreni nacte znovu.
const CTECKA_NEJVIC = 30;
const cekajiciPrecteni = new Set();

function cacheKlicZpravy(p) {
  if (!p || typeof klicCtecky !== 'function') return '';
  return klicCtecky(p.k === 'ds' ? 'datovka' : ucetPodleKodu(p.k), p.m);
}
function oznacOtevrenouPrectenou(klic) {
  if (!view.zpr) return;
  const p = zpravaPodleKlice(view.zpr);
  if (p && !p.m.precteno && cacheKlicZpravy(p) === klic) {
    p.m.precteno = true;
    ulozit();
  }
}

function nactiObsah(klic, loader) {
  const mam = cteckaCache.get(klic);
  if (mam) {
    // naposledy ctena zprava se presune na konec, aby z pameti vypadla az posledni
    if (mam.stav !== 'nacitam') { cteckaCache.delete(klic); cteckaCache.set(klic, mam); }
    return mam;
  }
  const z = { stav: 'nacitam' };
  cteckaCache.set(klic, z);
  for (const [k, v] of cteckaCache) {
    if (cteckaCache.size <= CTECKA_NEJVIC) break;
    if (v.stav !== 'nacitam') cteckaCache.delete(k);
  }
  loader()
    .then((d) => {
      z.stav = 'hotovo';
      z.data = d;
      if (cekajiciPrecteni.delete(klic)) oznacOtevrenouPrectenou(klic);
      render();
    })
    .catch((e) => {
      z.stav = 'chyba';
      z.chyba = e.message;
      cekajiciPrecteni.delete(klic);
      render();
    });
  return z;
}

const velikostSouboru = (b) => (b >= 1048576 ? (b / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(b / 1024)) + ' kB');
const pripona = (n) => (/\.([a-z0-9]+)$/i.exec(n) || ['', ''])[1].toLowerCase();
const druhSouboru = (n) => (['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp'].includes(pripona(n)) ? 'obrazek' : pripona(n) === 'pdf' ? 'pdf' : pripona(n) === 'txt' ? 'text' : 'jiny');
const urlSouboru = (d, n) => `/api/soubor?k=${d.k}&z=${encodeURIComponent(d.slozka)}&n=${encodeURIComponent(n)}`;
const jmenoOdesilatele = (s) => (String(s || '').replace(/<.*?>/, '').replace(/"/g, '').trim() || s || '');

// HTML e-mailu se vykresli v uzavrenem ramu: bez skriptu, bez formularu a bez nacitani cehokoli z internetu.
// Ram ma stejny puvod jako aplikace jen proto, aby aplikace mohla zachytit kliknuti na odkaz (odkazyVRamu):
// odkaz se v ramu nikdy neotevre, po potvrzeni adresy se otevre v beznem prohlizeci. Skripty zustavaji vypnute.
function ramEmailu(html) {
  const dokument = `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; font-src data:">
    <style>body{font-family:"Segoe UI",Arial,sans-serif;font-size:14px;line-height:1.5;margin:14px;color:#222;overflow-wrap:anywhere}img{max-width:100%;height:auto}table{max-width:100%}</style>${html}`;
  return `<iframe class="ct-ram" sandbox="allow-same-origin" srcdoc="${esc(dokument)}"></iframe>`;
}

// Webova nebo e-mailova adresa ze zpravy se otevre v prohlizeci az po potvrzeni, s vypsanym serverem.
function otevritOdkazZeZpravy(cil) {
  if (!/^(https?:\/\/|mailto:)/i.test(cil)) return;
  let server = '';
  try { server = new URL(cil).hostname; } catch (err) { return; }
  const adresa = cil.length > 300 ? `${cil.slice(0, 300)}…` : cil;
  const dotaz = /^mailto:/i.test(cil) ? `Napsat e-mail na adresu z této zprávy?\n\n${adresa.replace(/^mailto:/i, '')}`
    : `Otevřít odkaz ze zprávy v prohlížeči?\n\nServer: ${server}\n\n${adresa}\n\nOtevírejte jen odkazy, u kterých odesílatele znáte a adresa serveru odpovídá tomu, co čekáte.`;
  if (confirm(dotaz)) window.open(cil, '_blank', 'noopener');
}
// Text zpravy bez formatovani: webove a e-mailove adresy se zmeni na odkazy (otevrou se az po potvrzeni).
// Vysledek pro naposledy zobrazeny text se pamatuje, pri prekresleni stranky se nepocita znovu.
const odkazyPamet = { text: null, html: '' };
function textSOdkazy(text) {
  if (odkazyPamet.text === text) return odkazyPamet.html;
  // E-mailova adresa zacina na hranici slova a jeji cast pred zavinacem ma nejvys 64 znaku. Bez toho se dlouhy souvisly
  // blok znaku (priloha vlozena do textu zpravy) prohledaval od kazdeho znaku znovu a ctecka na nem zamrzla.
  const vzor = /https?:\/\/[^\s<>"']+|www\.[^\s<>"'@]+\.[^\s<>"'@]+|(?<![\w.+-])[\w.+-]{1,64}@[\w-]+(?:\.[\w-]+)+/gi;
  let html = '', od = 0, m;
  while ((m = vzor.exec(text))) {
    let kus = m[0];
    // interpunkce a zavorka za adresou k ni nepatri
    for (;;) {
      const bez = kus.replace(/[.,;:!?…]+$/, '');
      const dal = /[)\]}]$/.test(bez) && !/[([{]/.test(bez) ? bez.slice(0, -1) : bez;
      if (dal === kus) break;
      kus = dal;
    }
    if (!kus) continue;
    const cil = /^https?:/i.test(kus) ? kus : kus.includes('@') && !/^www\./i.test(kus) ? `mailto:${kus}` : `https://${kus}`;
    html += `${esc(text.slice(od, m.index))}<a class="ct-odkaz" data-act="ct-odkaz" data-cil="${esc(cil)}">${esc(kus)}</a>`;
    od = m.index + kus.length;
    vzor.lastIndex = od;
  }
  odkazyPamet.text = text; odkazyPamet.html = html + esc(text.slice(od));
  return odkazyPamet.html;
}

// Kliknuti na odkaz ve zprave: ram se nikam nepresmeruje. Webova nebo e-mailova adresa se po potvrzeni otevre v prohlizeci.
function odkazyVRamu(ram) {
  let dok = null;
  try { dok = ram.contentDocument; } catch (e) { /* ram bez pristupu: odkazy zustanou neaktivni */ }
  if (!dok || dok.odkazyOsetreny) return;
  dok.odkazyOsetreny = true;
  const naKlik = (e) => {
    // prostredni tlacitko by odkaz otevrelo v novem okne bez dotazu; prave tlacitko nic neotevira
    if (e.type === 'auxclick' && e.button !== 1) return;
    const a = e.target.closest ? e.target.closest('a, area') : null;
    if (!a) return;
    e.preventDefault();
    const cil = (a.getAttribute('href') || a.getAttribute('xlink:href') || '').trim();
    if (cil.startsWith('#')) {
      // skok na misto uvnitr zpravy se provede rucne: zakladem adres v ramu je adresa aplikace,
      // bezny skok by proto misto posunu nacetl do ramu aplikaci
      let id = cil.slice(1);
      try { id = decodeURIComponent(id); } catch (err) { /* nechat, jak je */ }
      const misto = id && (dok.getElementById(id) || dok.getElementsByName(id)[0]);
      if (misto) misto.scrollIntoView();
      return;
    }
    otevritOdkazZeZpravy(cil);
  };
  dok.addEventListener('click', naKlik);
  dok.addEventListener('auxclick', naKlik);
}
// udalost load z ramu neprobublava, zachyti se cestou dolu
document.addEventListener('load', (e) => { if (e.target.classList && e.target.classList.contains('ct-ram')) odkazyVRamu(e.target); }, true);

// nastaveni: { klic, nadpis, radky: [[popis, hodnota]], radkyZDat(d), akceHtml, loader, bezTela }
function vCtecka(n) {
  const o = nactiObsah(n.klic, n.loader);
  const d = o.data;
  const radky = [...(n.radky || []), ...(d && n.radkyZDat ? n.radkyZDat(d) : [])].filter((r) => r[1]);
  const hlava = `${n.nadpis ? `<h2 class="ct-nadpis">${esc(n.nadpis)}</h2>` : ''}
    ${radky.length ? `<dl class="ct-hlava">${radky.map(([a, b]) => `<dt>${a}</dt><dd>${esc(b)}</dd>`).join('')}</dl>` : ''}${n.akceHtml || ''}`;
  if (o.stav === 'nacitam') return `<div class="ctecka">${hlava}<p class="muted">Načítám obsah…</p></div>`;
  if (o.stav === 'chyba') return `<div class="ctecka">${hlava}<p class="hlaska">${esc(o.chyba)}</p><p><button class="btn" data-act="ct-znovu" data-klic="${esc(n.klic)}">Zkusit znovu</button></p></div>`;

  const vzdalene = d.html && /<img[^>]+src\s*=\s*["']?https?:/i.test(d.html);
  const telo = d.html ? ramEmailu(d.html) + (vzdalene ? '<p class="muted">Obrázky načítané z internetu jsou z bezpečnostních důvodů vypnuté. Obrázky vložené přímo ve zprávě se zobrazují.</p>' : '')
      + (/<a\s[^>]*href/i.test(d.html) ? '<p class="muted">Odkazy ze zprávy se otevírají v prohlížeči až po potvrzení adresy.</p>' : '')
    : d.text ? `<pre class="ct-text">${textSOdkazy(d.text)}</pre>${/https?:\/\/|www\.|@/i.test(d.text) && textSOdkazy(d.text).includes('ct-odkaz') ? '<p class="muted">Odkazy ze zprávy se otevírají v prohlížeči až po potvrzení adresy.</p>' : ''}` : (n.bezTela ? `<p class="muted">${n.bezTela}</p>` : '');
  const prilohy = (d.prilohy || []).map((p) => {
    const druh = druhSouboru(p.nazev), vybrany = view.ctSoubor === p.nazev && view.ctKlic === n.klic;
    return `<div class="ct-pr ${vybrany ? 'vybrany' : ''}">
      ${druh === 'obrazek' ? `<img src="${urlSouboru(d, p.nazev)}" alt="" data-act="ct-nahled" data-klic="${esc(n.klic)}" data-n="${esc(p.nazev)}">` : `<span class="ct-ikona ${druh}" ${druh !== 'jiny' ? `data-act="ct-nahled" data-klic="${esc(n.klic)}" data-n="${esc(p.nazev)}"` : ''}>${esc(pripona(p.nazev).toUpperCase() || '?')}</span>`}
      <div><b title="${esc(p.nazev)}">${esc(p.nazev)}</b><span class="muted">${velikostSouboru(p.velikost)}</span>
        <span>${druh !== 'jiny' ? `<button class="link" data-act="ct-nahled" data-klic="${esc(n.klic)}" data-n="${esc(p.nazev)}">${vybrany ? 'skrýt' : 'náhled'}</button>` : ''}
          <button class="link" data-act="ct-otevrit" data-k="${d.k}" data-z="${esc(d.slozka)}" data-n="${esc(p.nazev)}">otevřít</button></span></div></div>`;
  }).join('');
  const soubor = view.ctKlic === n.klic && (d.prilohy || []).find((p) => p.nazev === view.ctSoubor);
  const nahled = soubor ? (druhSouboru(soubor.nazev) === 'obrazek' ? `<img class="ct-velky" src="${urlSouboru(d, soubor.nazev)}" alt="${esc(soubor.nazev)}">` : `<iframe class="ct-dok" src="${urlSouboru(d, soubor.nazev)}" title="${esc(soubor.nazev)}"></iframe>`) : '';

  return `<div class="ctecka">${hlava}<div class="${objeveni(`ct:${n.klic}`)}">${telo}
    ${prilohy ? `<h2 style="margin-top:20px">Přílohy (${d.prilohy.length})</h2><div class="ct-prilohy">${prilohy}</div>${nahled}` : ''}</div></div>`;
}

// radek v seznamu zprav (k = 'em' e-mail, 'ds' datova zprava)
function radekZpravy(m, k, klic, vybrana, podtitul, oznacena) {
  const z = m.zaznam && spisPodleId(m.zaznam);
  const d = z && z.dokumenty.find((x) => x.id === m.dokument);
  const vazby = typeof vazbyZpravy === 'function' ? vazbyZpravy(m) : [];
  const stav = m.stav === 'evidovano'
    ? (vazby.length
      ? vazby.map((v) => { const zv = spisPodleId(v.zaznam); const dv = zv && zv.dokumenty.find((x) => x.id === v.dokument); return zv ? `<span class="tag ok">č. j. ${esc(dv ? cisloDokumentu(zv, dv) : cisloJednaci(zv))}</span>` : ''; }).filter(Boolean).join(' ')
      || '<span class="tag plain">záznam smazán</span>'
      : (z ? `<span class="tag ok">č. j. ${esc(d ? cisloDokumentu(z, d) : cisloJednaci(z))}</span>` : '<span class="tag plain">záznam smazán</span>'))
    : m.stav === 'preskoceno' ? '<span class="tag plain">přeskočeno</span>'
    : m.precteno ? '<span class="muted">přečteno</span>'
    : '<span class="tag bad">nová</span>';
  const neprectena = !m.precteno && m.stav === 'nova';
  const prectena = !!m.precteno && m.stav === 'nova';
  return `<div class="zp ${k} ${vybrana ? 'vybrana' : ''} ${m.stav}${neprectena ? ' neprectena' : ''}${prectena ? ' prectena' : ''}${m.hvezda ? ' hvezda' : ''}" data-act="zprava-otevrit" data-k="${k}" data-klic="${esc(klic)}">
    <div class="zp-l">${znackaKanalu(k)}<input type="checkbox" class="zp-vyber" data-klic="${k}:${esc(klic)}" ${oznacena ? 'checked' : ''} aria-label="Označit zprávu"></div>
    <div class="zp-obsah"><div class="zp-1"><span class="zp-od">${esc(jmenoOdesilatele(m.od))}</span><span class="muted">${podtitul || ''}</span></div>
      <b>${esc(m.predmet)}</b>
      <div class="zp-1"><span>${stav}${uhradaStitek(m)}</span><button type="button" class="zp-hvezda${m.hvezda ? ' on' : ''}" data-hvezda="${k}:${esc(klic)}" title="${m.hvezda ? 'Odebrat hvězdičku' : 'Označit hvězdičkou'}" aria-label="Hvězdička">${m.hvezda ? '★' : '☆'}</button></div></div></div>`;
}

Object.assign(akce, {
  'zprava-otevrit': (d) => {
    const klic = `${d.k}:${d.klic}`;
    view.zpr = klic; view.ctSoubor = null;
    const p = zpravaPodleKlice(klic);
    if (p && !p.m.precteno) {
      const ck = cacheKlicZpravy(p);
      const stav = ck ? cteckaCache.get(ck)?.stav : null;
      if (stav === 'hotovo') { p.m.precteno = true; ulozit(); }
      else if (ck && stav !== 'chyba') cekajiciPrecteni.add(ck);
    }
  },
  'ct-nahled': (d) => {
    const stejny = view.ctSoubor === d.n && view.ctKlic === d.klic;
    view.ctSoubor = stejny ? null : d.n; view.ctKlic = d.klic;
  },
  'ct-otevrit': (d) => {
    fetch(`/api/priloha-otevrit?k=${d.k}&z=${encodeURIComponent(d.z)}&n=${encodeURIComponent(d.n)}`, { method: 'POST' }).then((r) => { if (!r.ok) alert('Soubor se nepodařilo otevřít.'); });
    return false;
  },
  'ct-odkaz': (d) => { otevritOdkazZeZpravy(d.cil); return false; },
  'ct-znovu': (d) => {
    cteckaCache.delete(d.klic);
    if (view.zpr) {
      const p = zpravaPodleKlice(view.zpr);
      if (p && !p.m.precteno && cacheKlicZpravy(p) === d.klic) cekajiciPrecteni.add(d.klic);
    }
  },
  'dok-obsah': (d) => { view.cte = view.cte === d.d ? null : d.d; view.ctSoubor = null; },
});
