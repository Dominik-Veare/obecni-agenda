// Zasedani: rozeslani pozvanky a podkladu zastupitelum e-mailem, bod „Kontrola plneni usneseni“ z otevrenych ukolu
// a slozeni zastupitelstva ulozene u probehleho zasedani. Nova pole: clen.email, z.clenove, z.rozeslano.
// Zaznam v z.rozeslano s mimo: true zaskrtl uzivatel sam (pozvanka odesla jinak nez z aplikace); prijemce aplikace nezna, komu je prazdne.
DOPLNKY_DAT.push(() => {
  ulozSlozeniZasedani();
  for (const z of db.zasedani) z.rozeslano ??= [];
});

// ---------- slozeni zastupitelstva u zasedani ----------
function slozeniRadek(z) {
  if (!z.clenove) return '';
  const stejne = JSON.stringify(z.clenove) === JSON.stringify(kopieSlozeni());
  return `<p class="muted noprint" id="zas-slozeni">Složení zastupitelstva (${kolik(z.clenove.length, 'člen', 'členové', 'členů')}) je uložené u tohoto zasedání a pozdější změny v záložce Nastavení ho nemění.
    ${stejne ? '' : '<button class="link" data-act="zas-slozeni-prevzit">převzít současné složení</button>'}</p>`;
}

// ---------- kontrola plneni usneseni ----------
const jeKontrolaUsneseni = (bod) => /kontrola (plneni )?usneseni/.test(bezDiakritiky(bod.nazev));
// nesplnene ukoly ze schvalenych usneseni drivejsich zasedani
function otevreneUkoly(pro) {
  return vsechnaUsneseni().filter((u) => u.z !== pro && u.b.ukol?.trim() && !u.b.splneno && hlasovalo(u.b) && schvaleno(u.b, u.z))
    .sort((a, b) => poradiZasedani(a.z, b.z) || (a.bi - b.bi) || (a.pi - b.pi));
}
const radekUkolu = (u) => `- Usnesení č. ${u.cislo} z ${fmt(u.z.datum)}: ${u.b.ukol.trim()}${u.b.ukolKomu ? `, odpovídá ${u.b.ukolKomu.trim()}` : ''}${u.b.ukolTermin ? `, termín ${fmt(u.b.ukolTermin)}` : ''} – stav: `;
const textOtevrenychUkolu = (pro) => otevreneUkoly(pro).map(radekUkolu).join('\n');

// ---------- rozeslano mimo aplikaci ----------
const rozeslanoMimo = (z) => (z.rozeslano || []).find((r) => r.mimo);
// posledni rozeslani podle dne; zaznam bez data (uzivatel ho nezna) jen kdyz jiny neni
const posledniRozeslani = (z) => [...(z.rozeslano || [])].sort((a, b) => (a.datum || '').localeCompare(b.datum || '')).pop();
function vRozeslanoMimo(z, p) {
  const r = rozeslanoMimo(z);
  if (!r) return '';
  const rp = `${p}.rozeslano.${z.rozeslano.indexOf(r)}`;
  return `<div class="row" id="roz-mimo-udaje">
        <label>Kdy<input type="date" data-path="${rp}.datum" data-rr value="${esc(r.datum)}"></label>
        <label style="flex:3">Jak a komu (nepovinné)<input type="text" data-path="${rp}.info" value="${esc(r.info)}" placeholder="např. osobně všem, telefonicky, ze soukromého e-mailu"></label>
      </div>`;
}
document.addEventListener('change', (e) => {
  if (e.target.id !== 'roz-mimo') return;
  const z = aktualni();
  if (!z) return;
  const r = rozeslanoMimo(z);
  if (e.target.checked && !r) {
    // u zasedani, ktere uz bylo, dnesek jako den rozeslani nedava smysl: datum doplni uzivatel
    (z.rozeslano ??= []).push({ datum: z.probehlo || (z.datum && z.datum < dnes()) ? '' : dnes(), cas: '', komu: [], prilohy: [], info: '', mimo: true });
  } else if (!e.target.checked && r) {
    if (r.info?.trim() && !confirm(`Zrušit označení, že pozvánka odešla mimo aplikaci?\n\nSmaže se i poznámka „${r.info.trim()}“.`)) { e.target.checked = true; return; }
    z.rozeslano = z.rozeslano.filter((x) => x !== r);
  }
  ulozit(); render();
});

// ---------- rozeslani zastupitelum ----------
let rozHlaska = '', rozPracuje = false;
// rozepsany formular (prijemci, prilohy, texty) prezije prekresleni stranky; plati pro jedno zasedani
let rozStav = null;
function rozZapamatuj(z) {
  if (!$('#rozeslani')) return;
  const zaskrtnute = (trida) => Object.fromEntries([...document.querySelectorAll(trida)].map((x) => [x.value, x.checked]));
  rozStav = { z: z.id, komu: zaskrtnute('.roz-komu'), pril: zaskrtnute('.roz-pril'), pdf: $('#roz-pdf').checked, predmet: $('#roz-predmet').value, text: $('#roz-text').value };
}
// i psani se pamatuje hned: prekresleni na pozadi (dobehle ulozeni, nactena posta) jinak vratilo text pred posledni upravou
for (const udalost of ['change', 'input']) document.addEventListener(udalost, (e) => { if (e.target.closest && e.target.closest('#rozeslani') && e.target.type !== 'file' && aktualni()) rozZapamatuj(aktualni()); }, true);
const ADRESA_NEJVYS = 1900;
const platnyEmail = (a) => /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(String(a || '').trim());
const nazevPdfPozvanky = (z) => `Pozvanka-zasedani-${String(z.cislo).replace(/[^\w-]/g, '_')}-${rok(z.datum)}.pdf`;
function textRozeslani(z) {
  const o = db.obec;
  const podklady = z.body.map((b, i) => (b.podklady?.trim() ? `${nazevBoduText(b, i)}\n${b.podklady.trim()}` : '')).filter(Boolean);
  return `Vážení členové zastupitelstva,\n\nzvu Vás na ${z.ustavujici ? 'ustavující' : `${z.cislo}.`} zasedání Zastupitelstva obce ${o.nazev}, které se koná ${fmt(z.datum)}${z.cas ? ` od ${z.cas} hodin` : ''}${z.misto ? `, ${z.misto}` : ''}.\n\nNavržený program:\n${z.body.map((b, i) => nazevBoduText(b, i)).join('\n')}`
    + `${podklady.length ? `\n\nPodklady k bodům:\n\n${podklady.join('\n\n')}` : ''}\n\nS pozdravem\n${starosta()}\nstarosta obce ${o.nazev}`;
}
const nazevBoduText = (bod, i) => `${vlastniCislo(bod, i) ? '' : `${i + 1}. `}${bod.nazev}`;

function vRozeslani(z) {
  z.rozeslano ??= [];
  const nacteno = nactiEmailUcty();
  const ucet = hlavniEmail();
  const en = nacteno ? emailNast[ucet] : null;
  const pripraveno = nacteno && emailMuzeOdeslat(ucet);
  const sAdresou = db.zastupitele.filter((c) => platnyEmail(c.email)), bez = db.zastupitele.filter((c) => !platnyEmail(c.email));
  const predmet = `Pozvánka na ${z.ustavujici ? 'ustavující' : `${z.cislo}.`} zasedání Zastupitelstva obce ${db.obec.nazev}${z.datum ? ` dne ${fmt(z.datum)}` : ''}`;
  const st = rozStav && rozStav.z === z.id ? rozStav : { komu: {}, pril: {}, pdf: true, predmet, text: textRozeslani(z) };
  const varovani = [];
  if (!z.datum) {
    varovani.push('Zasedání zatím nemá vyplněné datum konání — zkontrolujte ho před odesláním.');
  } else if (typeof deskaPodleZdroje === 'function') {
    const deskaZaznam = deskaPodleZdroje('zasedani:' + z.id)[0];
    if (!deskaZaznam || !deskaZaznam.vyveseno) {
      varovani.push('Pozvánka zatím není zapsaná na úřední desce. Informace o zasedání musí viset nejméně 7 dnů předem (§ 93 odst. 1 zákona o obcích).');
    } else if (deskaZaznam.vyveseno > plusDny(z.datum, -8)) {
      varovani.push(`Pozvánka byla na úřední desce vyvěšena až ${fmt(deskaZaznam.vyveseno)}, což je méně než 7 celých dnů před zasedáním (${fmt(z.datum)}).`);
    }
  }
  const prilohyBodu = z.body.map((b, bi) => ({ b, bi, soubory: Array.isArray(b.prilohy) ? b.prilohy : [] })).filter((x) => x.soubory.length);
  const prilohyBoduHtml = prilohyBodu.length
    ? `<div style="margin:10px 0 6px"><p class="muted" style="margin:0 0 4px"><b>Přílohy z jednotlivých bodů programu</b> <span style="font-size:12px">(server odesílá přílohy jen ze složky zasedání — tlačítko zkopíruje soubor mezi přílohy zasedání a zaškrtne ho k odeslání)</span></p>
      ${prilohyBodu.map(({ b, bi, soubory }) => `<div style="margin:4px 0"><span class="muted">${nazevBoduText(b, bi)}:</span> ${soubory.map((n, pi) => (z.soubory.includes(n)
        ? `<span class="muted" style="margin-right:10px">${esc(n)} <i>(již v přílohách zasedání)</i></span>`
        : `<button type="button" class="link" data-act="roz-pridat-z-bodu" data-bi="${bi}" data-pi="${pi}" style="margin-right:10px">+ ${esc(n)}</button>`)).join('')}</div>`).join('')}</div>`
    : '';
  return `<div class="card noprint ${objeveni('rozeslani')}" id="rozeslani"><div class="between"><h2>Rozeslat pozvánku a podklady zastupitelům</h2><button class="link" data-act="rozeslat-otevrit">zavřít</button></div>
    ${varovani.length ? `<ul class="hlidky" id="roz-varovani" style="margin:8px 0 12px">${varovani.map((w) => `<li>${esc(w)}</li>`).join('')}</ul>` : ''}
    ${z.rozeslano.length ? `<ul class="list" id="roz-historie">${z.rozeslano.map((r) => r.mimo ? `<li><span>Rozesláno mimo aplikaci${r.datum ? ` ${fmt(r.datum)}` : ''}${r.info?.trim() ? `: ${esc(r.info.trim())}` : ''}</span></li>` : `<li><span>Rozesláno ${fmt(r.datum)}${r.cas ? ` v ${esc(r.cas)}` : ''}: ${esc(r.komu.join(', '))}<br><span class="muted">${r.prilohy.length ? `přílohy: ${esc(r.prilohy.join(', '))}` : 'bez příloh'}${r.info ? `; ${esc(r.info)}` : ''}</span></span></li>`).join('')}</ul>` : ''}
    <p style="margin:12px 0 4px"><b>Příjemci</b></p>
    <div>${sAdresou.map((c) => `<label class="inline"><input type="checkbox" class="roz-komu" value="${c.id}" ${st.komu[c.id] === false ? '' : 'checked'}> ${esc(c.jmeno)} <span class="muted">${esc(c.email.trim())}</span></label>`).join('') || '<span class="muted">Žádný zastupitel nemá vyplněný e-mail.</span>'}</div>
    ${bez.length ? `<p class="muted" id="roz-bez">Bez e-mailu: ${bez.map((c) => esc(c.jmeno)).join(', ')}. Adresy doplníte v záložce Nastavení; těmto členům pozvánku předejte jinak.</p>` : ''}
    <label>Předmět<input type="text" id="roz-predmet" value="${esc(st.predmet)}"></label>
    <label>Text e-mailu<textarea id="roz-text" style="min-height:220px">${esc(st.text)}</textarea></label>
    <p style="margin:12px 0 4px"><b>Přílohy</b></p>
    <div><label class="inline"><input type="checkbox" id="roz-pdf" ${st.pdf ? 'checked' : ''}> Pozvánka v PDF</label>
      ${z.soubory.map((n) => `<label class="inline"><input type="checkbox" class="roz-pril" value="${esc(n)}" ${st.pril[n] ? 'checked' : ''}> ${esc(n)}</label>`).join('')}</div>
    ${prilohyBoduHtml}
    <label style="max-width:460px">Přiložit další podklad<input type="file" class="zas-soubory" multiple style="margin-top:4px"></label>
    ${nacteno && !pripraveno ? `<p class="muted">Odchozí pošta není v aplikaci nastavená (Pošta → Zprávy → ozubené kolečko). Pozvánku můžete poslat ze svého poštovního programu.</p>` : ''}
    ${en && en.demo ? '<p class="muted">Zkušební režim: e-mail se ve skutečnosti neodešle, jen se vyzkouší celý postup.</p>' : ''}
    <p><button class="btn primary" data-act="rozeslat-odeslat" ${rozPracuje || !pripraveno || !sAdresou.length ? 'disabled' : ''}>Odeslat e-mail zastupitelům</button>
      ${sAdresou.length ? '<button class="btn" data-act="rozeslat-program">Otevřít v poštovním programu</button>' : ''}</p>
    ${rozHlaska ? `<p class="hlaska" id="roz-hlaska">${esc(rozHlaska)}</p>` : ''}
    <p class="muted">E-mail odejde z hlavní schránky obce až po potvrzení. Pozvánka zastupitelům nenahrazuje vyvěšení na úřední desce (§ 93 odst. 1 zákona o obcích).</p>
  </div>`;
}

Object.assign(akce, {
  'zas-slozeni-prevzit': () => {
    const z = aktualni();
    if (!confirm(`Přepsat složení zastupitelstva uložené u zasedání č. ${z.cislo} současným složením ze záložky Nastavení?\n\nZmění se jména a počet členů v zápisu, prezenční listině a potřebná většina.`)) return false;
    z.clenove = kopieSlozeni(); ulozit();
  },
  'bod-ukoly': (d) => {
    const z = aktualni(), bod = z.body[+d.i];
    const radky = otevreneUkoly(z).map(radekUkolu).filter((r) => !(bod.rozprava || '').includes(r.replace(/ – stav: $/, '')));
    if (!radky.length) { alert(otevreneUkoly(z).length ? 'Všechny otevřené úkoly už v bodu jsou.' : 'Žádný otevřený úkol z dřívějších usnesení není.'); return false; }
    bod.rozprava = [(bod.rozprava || '').trimEnd(), ...radky].filter(Boolean).join('\n'); ulozit();
  },
  'rozeslat-otevrit': () => {
    const z = aktualni();
    if (view.rozeslat && z && rozStav && rozStav.z === z.id && rozStav.text !== textRozeslani(z)) {
      if (!confirm('Zavřít rozesílání a zahodit ruční úpravy textu e-mailu?')) return false;
    }
    view.rozeslat = !view.rozeslat; rozHlaska = ''; rozStav = null;
  },
  'roz-pridat-z-bodu': (d) => {
    const z = aktualni();
    const bod = z && z.body[+d.bi];
    const nazev = bod && bod.prilohy && bod.prilohy[+d.pi];
    if (!z || !bod || !nazev) return false;
    rozZapamatuj(z);
    rozHlaska = `Kopíruji „${nazev}“ do příloh zasedání…`;
    render();
    (async () => {
      try {
        const res = await fetch(prilohaUrl(bod, nazev));
        if (!res.ok) throw new Error(await res.text());
        const blob = await res.blob();
        const up = await fetch(prilohaUrl(z, nazev), { method: 'POST', body: blob });
        if (!up.ok) throw new Error(await up.text());
        const ulozeny = (await up.json()).nazev;
        if (!z.soubory.includes(ulozeny)) z.soubory.push(ulozeny);
        if (rozStav && rozStav.z === z.id) rozStav.pril[ulozeny] = true;
        rozHlaska = `Příloha „${ulozeny}“ byla přidána k e-mailu.`;
        ulozit();
      } catch (e) { rozHlaska = `Přílohu se nepodařilo přidat: ${e.message}`; }
      render();
    })();
    return false;
  },
  // postovni program dostane to, co je ve formulari prave ted (vybrane prijemce, upraveny predmet a text), ne puvodni navrh
  'rozeslat-program': () => {
    const z = aktualni();
    rozZapamatuj(z);
    const adresy = [...document.querySelectorAll('.roz-komu')].filter((x) => x.checked).map((x) => clen(x.value)).filter(Boolean).map((c) => c.email.trim());
    if (!adresy.length) { alert('Vyberte aspoň jednoho příjemce.'); return false; }
    const predmet = $('#roz-predmet').value.trim(), text = $('#roz-text').value;
    const adresa = (telo) => `mailto:${adresy.join(',')}?subject=${encodeURIComponent(predmet)}${telo ? `&body=${encodeURIComponent(telo)}` : ''}`;
    // Windows preda programu jen adresu do zhruba 2000 znaku; delsi text proto jde pres schranku
    if (adresa(text).length <= ADRESA_NEJVYS) { rozHlaska = ''; window.open(adresa(text), '_blank', 'noopener'); return; }
    const otevri = (zkopirovano) => {
      rozHlaska = zkopirovano ? 'Text je na předání poštovnímu programu příliš dlouhý. Je zkopírovaný ve schránce: v otevřeném e-mailu ho vložte klávesami Ctrl+V.'
        : 'Text je na předání poštovnímu programu příliš dlouhý a zkopírovat se ho nepodařilo. Označte ho tady, zkopírujte a vložte do otevřeného e-mailu.';
      window.open(adresa(''), '_blank', 'noopener'); render();
    };
    (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(() => otevri(true)).catch(() => otevri(false));
    return false;
  },
  'rozeslat-odeslat': () => {
    const z = aktualni();
    rozZapamatuj(z);
    const lide = [...document.querySelectorAll('.roz-komu')].filter((x) => x.checked).map((x) => clen(x.value)).filter(Boolean);
    const predmet = $('#roz-predmet').value.trim(), text = $('#roz-text').value, sPdf = $('#roz-pdf').checked;
    const soubory = [...document.querySelectorAll('.roz-pril')].filter((x) => x.checked).map((x) => x.value);
    if (!lide.length) { alert('Vyberte aspoň jednoho příjemce.'); return false; }
    const ucet = hlavniEmail();
    const odkud = emailNast[ucet] ? (emailNast[ucet].odesilatel || emailNast[ucet].user || '') : '';
    const prilohy = [...(sPdf ? [nazevPdfPozvanky(z)] : []), ...soubory];
    if (!confirm(`Odeslat e-mail ${kolik(lide.length, 'zastupiteli', 'zastupitelům', 'zastupitelům')}${odkud ? ` ze schránky ${odkud}` : ''}?\n\n${lide.map((c) => `${c.jmeno} <${c.email.trim()}>`).join('\n')}\n\nPřílohy: ${prilohy.length ? prilohy.join(', ') : 'žádné'}\n\nOdeslání nejde vzít zpět.`)) return false;
    rozPracuje = true; rozHlaska = 'Odesílám e-mail…';
    (async () => {
      try {
        if (sPdf) {
          rozHlaska = 'Připravuji pozvánku v PDF…'; render();
          try { await api('/api/dopis-pdf', { html: htmlProExport(dokument(z, 'pozvanka')), zapati: patickaText(), dok: z.id, nazev: nazevPdfPozvanky(z) }); }
          catch (e) { throw new Error(`Pozvánku v PDF se nepodařilo vytvořit (${e.message}). Nic se neodeslalo; odškrtněte ji a přiložte pozvánku jako soubor.`); }
          if (!z.soubory.includes(nazevPdfPozvanky(z))) z.soubory.push(nazevPdfPozvanky(z));
        }
        const r = await api('/api/email/odeslat', { dok: z.id, soubory: prilohy, komu: lide.map((c) => c.email.trim()).join(', '), predmet, text, odJmeno: nazevObceCely(), ucet: ucetParam(ucet) });
        // adresy, ktere server odchozi posty odmitl: tem e-mail neodesel a mezi obeslane se nezapisi
        const odm = (r.odmitnuti || []).map((a) => a.toLowerCase());
        const doslo = lide.filter((c) => !odm.includes(c.email.trim().toLowerCase()));
        const ted = new Date();
        if (doslo.length) (z.rozeslano ??= []).push({ datum: dnes(), cas: `${pad(ted.getHours())}:${pad(ted.getMinutes())}`, komu: doslo.map((c) => c.jmeno), prilohy, info: `${r.ukazka ? 'zkušební režim, ve skutečnosti neodesláno' : `ID zprávy ${r.id}`}${poznamkaKopie(r)}` });
        const odmitnuto = odm.length ? ` Server odchozí pošty odmítl ${odm.length === 1 ? 'adresu' : 'adresy'} ${r.odmitnuti.join(', ')}; ${odm.length === 1 ? 'na tuto adresu' : 'na tyto adresy'} e-mail neodešel.` : '';
        rozHlaska = (r.kopieChyba ? `E-mail odešel, ale kopii se nepodařilo uložit do odeslané pošty: ${r.kopieChyba}` : `E-mail ${r.ukazka ? 'by odešel' : 'odešel'} ${kolik(doslo.length, 'zastupiteli', 'zastupitelům', 'zastupitelům')}.`) + odmitnuto;
        ulozit();
      } catch (e) { rozHlaska = e.message; }
      rozPracuje = false; render();
    })();
  },
});
