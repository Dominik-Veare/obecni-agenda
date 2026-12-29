// Faktury a jine zpravy k uhrade: zprava (e-mail i datova) se ve ctecce oznaci „K úhradě“ a objevi se v prehledu
// Posta a spisy → K úhradě, kde se doplni castka a splatnost a po zaplaceni oznaci jako vyrizena.
// Je to pomocny prehled, ne ucetni evidence. Nove pole zpravy: uhrada { castka, splatnost, vs, poznamka, vyreseno }.
// seznam se pri jednom vykresleni sestavi jen jednou (pta se na nej prehled, kalendar i prepinac v zahlavi posty)
const uhradyVse = () => jednou('uhrady', () => {
  const out = [];
  for (const kl of KANALY_ZPRAV) db[kl].zpravy.forEach((m, i) => { if (m.uhrada) out.push({ kl, i, m, k: kl === 'datovka' ? 'ds' : kodUctu(kl), klic: kl === 'datovka' ? m.id : m.mid }); });
  return out;
});
const uhradyOtevrene = () => uhradyVse().filter((p) => !p.m.uhrada.vyreseno);
const uhradaPoSplatnosti = (m) => !m.uhrada.vyreseno && m.uhrada.splatnost && dniDo(m.uhrada.splatnost) < 0;
// castka se pise jako text (1 250,50 i 1.250,50), aby sly zadat halere
const castkaUhrady = (u) => { const n = castkaZTextu(u.castka); return Number.isFinite(n) ? n : 0; };
const kcUhrady = (n) => `${n.toLocaleString('cs-CZ', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })} Kč`;

// tlacitko ve ctecce zpravy a stitek v seznamu zprav
const uhradaTlacitko = (k, klic, m) => (m.uhrada
  ? `<button class="btn" data-act="uhrady-otevrit" title="Otevřít přehled faktur k úhradě">${m.uhrada.vyreseno ? 'Uhrazeno' : 'V přehledu k úhradě'}</button>`
  : '');   // zarazeni mezi faktury je v nabidce Dalsi
const uhradaStitek = (m) => (m.uhrada ? (m.uhrada.vyreseno ? ' <span class="tag ok">uhrazeno</span>' : ` <span class="tag ${uhradaPoSplatnosti(m) ? 'bad' : 'warn'}">k úhradě</span>`) : '');

// Pokusi se z textu a predmetu zpravy vycist zakladni udaje faktury (castka, splatnost, VS, ucet)
function vytahniUdajeFaktury(text, predmet) {
  const vse = `${predmet || ''}\n${text || ''}`;
  let castka = '', splatnost = '', vs = '', ucet = '';
  const mCastka = /(?:celkem(?:\s+k\s+[uú]hrad[eě])?|k\s+[uú]hrad[eě]|[cč][aá]stka|cena\s+celkem)\s*[:–-]?\s*([\d\s\u00a0]+(?:[.,]\d{1,2})?)\s*(?:K[cč]|CZK)/i.exec(vse)
    || /([\d\s\u00a0]{2,}(?:[.,]\d{1,2})?)\s*(?:K[cč]|CZK)/i.exec(vse);
  if (mCastka) castka = mCastka[1].replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
  const mSpl = /(?:splatnost\w*|datum\s+splatnosti|uhradit\s+do)\s*[:–-]?\s*(\d{1,2})\.\s*(\d{1,2})\.\s*(20\d{2})/i.exec(vse);
  if (mSpl) splatnost = `${mSpl[3]}-${String(+mSpl[2]).padStart(2, '0')}-${String(+mSpl[1]).padStart(2, '0')}`;
  const mVs = /(?:variabiln[ií]\s+symbol|var\.?\s*symbol|VS)\s*[:–-]?\s*(\d{3,10})/i.exec(vse);
  if (mVs) vs = mVs[1];
  const mUcet = /\b((?:\d{1,6}-)?\d{2,10}\/\d{4}|CZ\d{22})\b/i.exec(vse);
  if (mUcet && typeof ibanUctu === 'function' && ibanUctu(mUcet[1])) ucet = mUcet[1];
  return { castka, splatnost, vs, ucet };
}

function vUhrady() {
  view.uhFiltr ??= 'otevrene';
  const vse = uhradyVse();
  const filtr = { otevrene: (p) => !p.m.uhrada.vyreseno, vyresene: (p) => !!p.m.uhrada.vyreseno, vse: () => true }[view.uhFiltr];
  // nevyresene podle splatnosti (bez splatnosti nakonec), vyresene od nejnovejsich
  const radit = (a, b) => (!!a.m.uhrada.vyreseno - !!b.m.uhrada.vyreseno) || (a.m.uhrada.vyreseno ? b.m.uhrada.vyreseno.localeCompare(a.m.uhrada.vyreseno) : (a.m.uhrada.splatnost || '9999').localeCompare(b.m.uhrada.splatnost || '9999'));
  const otevrene = vse.filter((p) => !p.m.uhrada.vyreseno);
  const f = (k, n) => `<button class="${view.uhFiltr === k ? 'on' : ''}" data-act="uhrady-filtr" data-f="${k}">${n}</button>`;
  const radky = vse.filter(filtr).sort(radit).map((p) => {
    const u = p.m.uhrada, c = `${p.kl}.zpravy.${p.i}.uhrada`;
    const stav = u.vyreseno ? `<span class="tag ok">vyřešeno ${fmt(u.vyreseno)}</span>` : u.splatnost ? tagTermin(u.splatnost) : '<span class="tag plain">bez splatnosti</span>';
    const klic = `${p.k}:${p.klic}`;
    const iban = u.ucet && typeof ibanUctu === 'function' ? ibanUctu(u.ucet) : '';
    const ukazQr = view.uhQr === klic && iban;
    const qrHtml = ukazQr ? `<tr class="subrow"><td colspan="7" style="padding:12px 16px">
      <div class="row" style="align-items:center;gap:18px;margin:0">
        ${qrObrazek(spayd({ iban, castka: castkaUhrady(u), vs: u.vs || '', zprava: u.poznamka || p.m.predmet || '' }), 150, 'QR platba')}
        <div><b>QR platba (SPAYD)</b><br><span class="muted">Účet: ${esc(u.ucet)} (${esc(iban)})</span>${castkaUhrady(u) ? `<br>Částka: <b>${kcUhrady(castkaUhrady(u))}</b>` : ''}${u.vs ? `<br>Variabilní symbol: <b>${esc(u.vs)}</b>` : ''}<br><span class="muted">Naskenujte v mobilním bankovnictví; údaje před odesláním vždy zkontrolujte.</span></div>
      </div></td></tr>` : '';
    return `<tr class="${u.vyreseno ? 'uh-hotovo' : ''}" data-uhrada="${p.k}:${esc(p.klic)}">
      <td>${znackaKanalu(p.k)}</td>
      <td><b>${esc(p.m.predmet)}</b><br><span class="muted">${esc(jmenoOdesilatele(p.m.od))} · přijato ${fmt(iso(new Date(p.m.datum)))}</span>
        <div class="row" style="margin:6px 0 0;gap:6px;flex-wrap:wrap">
          <input type="text" data-path="${c}.poznamka" value="${esc(u.poznamka)}" placeholder="Poznámka (např. číslo faktury)" style="margin:0;flex:2;min-width:150px" aria-label="Poznámka k úhradě">
          <input type="text" data-path="${c}.ucet" data-rr value="${esc(u.ucet || '')}" placeholder="Účet příjemce (pro QR)" style="margin:0;flex:1.2;min-width:195px" aria-label="Účet příjemce">
        </div></td>
      <td><input type="text" inputmode="decimal" data-path="${c}.castka" data-rr value="${esc(u.castka)}" style="width:105px" aria-label="Částka v Kč"></td>
      <td><input type="date" data-path="${c}.splatnost" data-rr value="${esc(u.splatnost)}" style="width:132px" aria-label="Splatnost"></td>
      <td><input type="text" data-path="${c}.vs" value="${esc(u.vs)}" style="width:98px" aria-label="Variabilní symbol"></td>
      <td>${stav}</td>
      <td><div style="display:flex;flex-wrap:wrap;gap:4px;align-items:center">${u.vyreseno ? `<button class="btn" data-act="uhrada-vratit" data-klic="${p.k}:${esc(p.klic)}">Vrátit</button>` : `<button class="btn primary" data-act="uhrada-vyresit" data-klic="${p.k}:${esc(p.klic)}">Vyřešeno</button>`}
        ${iban ? `<button class="btn" data-act="uhrada-qr" data-klic="${esc(klic)}">${ukazQr ? 'Skrýt QR' : 'QR'}</button>` : ''}
        <button class="btn" data-act="uhrada-zprava" data-klic="${p.k}:${esc(p.klic)}">Zpráva</button>
        <button class="link" data-act="uhrada-odebrat" data-klic="${p.k}:${esc(p.klic)}">odebrat</button></div></td></tr>${qrHtml}`;
  }).join('');
  return `
    <div class="between"><h1>Pošta <span class="rok">k úhradě</span></h1>${prepinacPosty()}</div>
    <div class="stats" style="margin-top:22px">
      <div><span>K úhradě</span><b>${otevrene.length}</b><small>${kcUhrady(otevrene.reduce((s, p) => s + castkaUhrady(p.m.uhrada), 0))} celkem</small></div>
      <div><span>Po splatnosti</span><b>${otevrene.filter((p) => uhradaPoSplatnosti(p.m)).length}</b><small>nevyřešené po datu splatnosti</small></div>
      <div><span>Vyřešeno</span><b>${vse.length - otevrene.length}</b><small>označeno jako zaplacené</small></div>
    </div>
    <div class="between" style="margin-bottom:10px"><span class="prepinac">${f('otevrene', 'K úhradě')}${f('vyresene', 'Vyřešené')}${f('vse', 'Vše')}</span></div>
    <div class="card ${objeveni('uhrady-filtr', view.uhFiltr)}">${radky ? `<table id="uhrady-tab"><tr><th></th><th>Zpráva</th><th>Částka (Kč)</th><th>Splatnost</th><th>Var. symbol</th><th>Stav</th><th></th></tr>${radky}</table>`
      : `<p class="muted">${vse.length ? 'V tomto výběru nic není.' : 'Zatím tu nic není. Otevřete zprávu s fakturou v záložce Zprávy a stiskněte „K úhradě“.'}</p>`}</div>
    <p class="muted">Pomocný přehled toho, co je potřeba zaplatit. Nenahrazuje účetnictví ani knihu došlých faktur. Odebráním se zpráva jen vyřadí z přehledu, ve Zprávách zůstává.</p>`;
}

Object.assign(akce, {
  'uhrady-otevrit': () => { view = { tab: 'posta', pv: 'uhrady' }; return 'nahoru'; },
  'uhrady-filtr': (d) => { view.uhFiltr = d.f; },
  'uhrada-oznacit': (d) => {
    const p = zpravaPodleKlice(d.klic);
    if (p && !p.m.uhrada) {
      const cacheKlic = klicCtecky(p.k === 'ds' ? 'datovka' : ucetPodleKodu(p.k), p.m);
      const text = cteckaCache.get(cacheKlic)?.data?.text || '';
      const ud = vytahniUdajeFaktury(text, p.m.predmet);
      p.m.uhrada = { castka: ud.castka, splatnost: ud.splatnost, vs: ud.vs, ucet: ud.ucet, poznamka: '', vyreseno: '' };
      ulozit();
    }
  },
  'uhrada-qr': (d) => { view.uhQr = view.uhQr === d.klic ? null : d.klic; },
  'uhrada-vyresit': (d) => { const p = zpravaPodleKlice(d.klic); if (p?.m.uhrada) { p.m.uhrada.vyreseno = dnes(); ulozit(); } },
  'uhrada-vratit': (d) => { const p = zpravaPodleKlice(d.klic); if (p?.m.uhrada) { p.m.uhrada.vyreseno = ''; ulozit(); } },
  'uhrada-odebrat': (d) => {
    const p = zpravaPodleKlice(d.klic);
    if (!p?.m.uhrada || !confirm(`Odebrat „${p.m.predmet}“ z přehledu k úhradě?\n\nZadaná částka, splatnost a poznámka se smažou. Zpráva ve Zprávách zůstane.`)) return false;
    delete p.m.uhrada; ulozit();
  },
  'uhrada-zprava': (d) => { const p = zpravaPodleKlice(d.klic); if (p) { const k = kanalyZprav(); k[KANAL_KODU[p.k]] = true; view = { tab: 'posta', pv: 'zpravy', zpr: d.klic, zpKos: !!p.m.kos }; } return 'nahoru'; },
});

// splatnost nevyresene faktury je videt v kalendari
ZDROJE_KALENDARE.push((d) => podleDne('kal-uhrady', d, () => uhradyOtevrene().map((p) => [p.m.uhrada.splatnost, p])).map((p) => ({ typ: 'lhuta', key: `uh:${p.k}:${p.klic}`,
  text: `Uhradit: ${p.m.predmet}`, popis: `${jmenoOdesilatele(p.m.od)}${castkaUhrady(p.m.uhrada) ? `, ${kcUhrady(castkaUhrady(p.m.uhrada))}` : ''}`, odkaz: { act: 'uhrady-otevrit', id: '', text: 'Otevřít faktury k úhradě' } })));

// faktury po splatnosti a splatne do tri dnu jsou videt na prehledu
ZDROJE_PREHLEDU.push(() => uhradyOtevrene().filter((p) => p.m.uhrada.splatnost && dniDo(p.m.uhrada.splatnost) <= 3)
  .map((p) => [`K úhradě: ${p.m.predmet}${castkaUhrady(p.m.uhrada) ? ` (${kcUhrady(castkaUhrady(p.m.uhrada))})` : ''}`, tagTermin(p.m.uhrada.splatnost), { act: 'uhrady-otevrit', id: '' }, p.m.uhrada.splatnost]));
