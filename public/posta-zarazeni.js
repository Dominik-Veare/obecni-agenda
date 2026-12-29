// Navrh zarazeni nove zpravy: spis, kam nejspis patri, nebo novy spis s vyplnenou veci, spisovym znakem, druhem podani a lhutou.
// Pocita se jen z evidence a z obsahu, ktery uz je nacteny ve ctecce: nic se nestahuje a nic neodchazi ven.
// Do evidence se zapise az po potvrzeni tlacitkem.
const zarUpravy = new Map(); // klic zpravy -> co v navrhu zmenil uzivatel (vec, znak, druh, lhuta, novy, upravit)
const BEZNA_SLOVA = new Set(['zadost', 'oznameni', 'sdeleni', 'vyzva', 'priloha', 'zaslani', 'obec', 'obce', 'obci', 'dobry', 'prosba', 'odpoved']);
const PREDPONA_ODPOVEDI = /^\s*(?:(?:re|odp|aw)\s*(?:\[\d+\])?\s*:\s*)/i;
const PREDPONY_PREDMETU = /^\s*(?:(?:re|odp|aw|fwd?|předáno|přeposláno)\s*(?:\[\d+\])?\s*:\s*)+/i;

const holyPredmet = (s) => String(s || '').replace(PREDPONY_PREDMETU, '').trim();
const porovnatelny = (s) => bezDiakritiky(holyPredmet(s)).replace(/[^a-z0-9]+/g, ' ').trim();
const stejneCislo = (a, b) => { const c = (s) => bezDiakritiky(s).replace(/\s+/g, ''); return c(a).length >= 4 && c(a) === c(b); };
const koreny = (s) => new Set(porovnatelny(s).split(' ').filter((x) => x.length >= 4 && !/\d/.test(x) && !BEZNA_SLOVA.has(x)).map((x) => x.slice(0, 6)));
function podobnostVeci(a, b) {
  const x = koreny(a), y = koreny(b), spolecne = [...x].filter((k) => y.has(k)).length;
  return { spolecne, mira: x.size + y.size ? (2 * spolecne) / (x.size + y.size) : 0 };
}

// text zpravy, jen kdyz uz je nacteny ve ctecce
const textyZprav = new WeakMap();
function nactenyText(m, kl) {
  const d = cteckaCache.get(klicCtecky(kl, m))?.data;
  if (!d) return { text: '', naseCj: '' };
  if (!textyZprav.has(d)) {
    const text = d.text || String(d.html || '').replace(/<(style|script)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ');
    textyZprav.set(d, { text: text.slice(0, 100000), naseCj: d.obalka?.naseCj || '' });
  }
  return textyZprav.get(d);
}

// shoda odesilatele: ID datove schranky, e-mailova adresa, nebo cele jmeno
function stejnyUcastnik(m, z) {
  const adresa = adresaEmailu(m.od).toLowerCase(), jmeno = bezDiakritiky(m.od).trim();
  const shoda = (kdo, schranka) => (m.schranka && schranka === m.schranka) || (adresa ? adresaEmailu(kdo).toLowerCase() === adresa : !!jmeno && bezDiakritiky(kdo).trim() === jmeno);
  return shoda(z.odesilatel) || z.dokumenty.some((d) => shoda(d.kdo, d.schranka));
}

// nase c. j. v textu; bez zkratky obce jen s uvozenim „c. j.“ a jen u ucastnika spisu, jinak by se chytala cizi cisla
function spisPodleCisla(spisy, text, m, jenNase) {
  const najdi = (poradi, rok) => spisy.find((z) => z.poradi === +poradi && z.rok === +rok);
  if (db.posta.zkratka) {
    const zkratka = db.posta.zkratka.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    for (const x of text.matchAll(new RegExp(`(?<![\\p{L}\\d])${zkratka}\\s?[-–]\\s?(\\d{1,5})/(\\d{4})(?![\\d/])`, 'giu'))) { const z = najdi(x[1], x[2]); if (z) return z; }
  }
  for (const x of text.matchAll(jenNase ? /^\s*(\d{1,5})\/(\d{4})(?![\d/])/g : /č\.?\s?j\.?:?\s*(\d{1,5})\/(\d{4})(?![\d/])/gi)) { const z = najdi(x[1], x[2]); if (z && (jenNase || stejnyUcastnik(m, z))) return z; }
  return null;
}

// existujici spis, kam zprava patri: { z, proc } nebo null
function spisProZpravu(m, kl, spisy) {
  const { text, naseCj } = nactenyText(m, kl);
  const kde = [[m.predmet || '', 'v předmětu je číslo jednací tohoto spisu'], [naseCj, 'odesílatel uvedl naše číslo jednací', true], [text, 'v textu zprávy je číslo jednací tohoto spisu']];
  for (const [t, proc, jenNase] of kde) { const z = t && spisPodleCisla(spisy, t, m, jenNase); if (z) return { z, proc }; }
  const odNej = spisy.filter((z) => stejnyUcastnik(m, z));
  if (m.cj) { const z = odNej.find((x) => stejneCislo(x.cjOdesilatele, m.cj) || x.dokumenty.some((d) => stejneCislo(d.cj, m.cj))); if (z) return { z, proc: `stejný odesílatel a stejné jejich č. j. ${m.cj}` }; }
  // spisova znacka odesilatele se pri zaevidovani datove zpravy uklada do poznamky spisu
  if (m.znacka) { const z = odNej.find((x) => (x.poznamka || '').split(';').some((p) => stejneCislo(p.split('sp. zn. odesílatele ')[1], m.znacka))); if (z) return { z, proc: `stejný odesílatel a stejná spisová značka ${m.znacka}` }; }
  // Stejny predmet: odpoved patri k otevrenemu spisu kdykoli, zprava bez „Re:“ jen brzy po posledni (jinak by se spojily napr. mesicni faktury).
  const vec = porovnatelny(m.predmet);
  if (vec.length < 4) return null;
  const odpoved = PREDPONA_ODPOVEDI.test(m.predmet), den = iso(new Date(m.datum));
  const z = odNej.find((x) => nevyrizenySpis(x) && [x.vec, ...x.dokumenty.map((d) => d.popis)].some((p) => porovnatelny(p) === vec)
    && (odpoved || x.dokumenty.some((d) => d.datum && Math.abs(datum(d.datum) - datum(den)) <= 14 * 86400000)));
  return z ? { z, proc: odpoved ? 'odpověď téhož odesílatele ve stejné věci' : 'stejný odesílatel a stejná věc v posledních dnech' } : null;
}

// Druh podani jen z jasneho zacatku predmetu. Odpoved ani zprava o cizi stiznosti podanim neni.
function druhPodaniZPredmetu(m) {
  if (PREDPONA_ODPOVEDI.test(m.predmet || '')) return '';
  const p = porovnatelny(m.predmet);
  if (/zadost/.test(p) && /106 1999|o (poskytnuti )?informac/.test(p)) return 'info106';
  if (/^(podani |podavam )?stiznost/.test(p)) return 'stiznost';
  if (/^petice/.test(p)) return 'petice';
  if (/^(podnet|pripominka)/.test(p)) return 'podnet';
  return /^zadost o (vydani )?povoleni/.test(p) ? 'zadost' : '';
}

// spisovy znak: nejdriv podle druhu podani, pak podle podobneho drivejsiho spisu, podle slov a nakonec podle zvyku u odesilatele
function znakProZpravu(m, spisy, druh, vec) {
  const zPlanu = druh && druh !== 'zadost' && druh !== 'podnet' && znakPodleSlov({ druh, vec: '' });
  if (zPlanu) return { znak: zPlanu.znak, proc: 'podle druhu podání' };
  const zarazene = spisy.filter((z) => polozkaPlanu(z.spisZnak));
  let nej = null;
  for (const z of zarazene) {
    const p = podobnostVeci(vec, z.vec), od = stejnyUcastnik(m, z);
    if (!(od ? p.mira >= 0.4 : p.mira >= 0.6 && p.spolecne >= 2)) continue;
    const body = p.mira + (od ? 1 : 0);
    if (!nej || body > nej.body) nej = { z, body };
  }
  if (nej) return { znak: nej.z.spisZnak, proc: `jako podobný spis č. j. ${cisloJednaci(nej.z)}` };
  const slova = znakPodleSlov({ vec });
  if (slova) return { znak: slova.znak, proc: 'podle slov v předmětu' };
  const pocty = {}, odNej = zarazene.filter((z) => stejnyUcastnik(m, z));
  for (const z of odNej) pocty[z.spisZnak] = (pocty[z.spisZnak] || 0) + 1;
  const [znak, n] = Object.entries(pocty).sort((a, b) => b[1] - a[1])[0] || [];
  return znak && n > odNej.length / 2 ? { znak, proc: 'jako dřívější spisy tohoto odesílatele' } : { znak: '', proc: '' };
}

const lhutaProDruh = (druh, den) => (DRUHY_PODANI[druh] ? posunNaPracovni(plusDny(den, DRUHY_PODANI[druh].dni)) : '');

// klic = "em:<id>" / "e2:<id>" / "ds:<id>"
function navrhZarazeni(m, klic) {
  const kl = klic.startsWith('ds:') ? 'datovka' : ucetPodleKodu(klic.slice(0, 2)), u = zarUpravy.get(klic) || {};
  // nejnovejsi spisy prvni; ostra zprava se nikdy nenabizi k ukazkovemu spisu, ten se s koncem zkusebniho rezimu smaze
  const spisy = db.posta.zaznamy.filter((z) => !z.zruseno && (m.demo || !z.demo)).sort((a, b) => (b.rok - a.rok) || (b.poradi - a.poradi));
  const nalezeny = spisProZpravu(m, kl, spisy);
  const uzavreny = nalezeny && uzaverkaRoku(nalezeny.z.rok);
  if (nalezeny && !uzavreny && !u.novy) return { spis: nalezeny.z, proc: nalezeny.proc };
  const den = iso(new Date(m.datum));
  const vec = u.vec ?? (holyPredmet(m.predmet) || 'bez předmětu'), druh = u.druh ?? druhPodaniZPredmetu(m);
  const { znak, proc } = nalezeny && polozkaPlanu(nalezeny.z.spisZnak) ? { znak: nalezeny.z.spisZnak, proc: `jako spis č. j. ${cisloJednaci(nalezeny.z)}` } : znakProZpravu(m, spisy, druh, holyPredmet(m.predmet));
  return { spis: null, nalezeny: nalezeny?.z, uzavreny, vec, druh, znak: u.znak ?? znak, procZnak: u.znak == null ? proc : '', lhuta: u.lhuta ?? lhutaProDruh(druh, den), upravit: !!u.upravit };
}

// potvrzeny navrh pro zalozeni spisu; u uz zaevidovane zpravy (tlacitko Dalsi spis) se navrh neukazuje, a tedy ani nepouzije
function zarazeniProNovySpis(m, klic) {
  if (m.stav !== 'nova' || m.kos) return null;
  const n = navrhZarazeni(m, klic);
  return n.spis ? null : { vec: n.vec.trim() || m.predmet, druh: n.druh, znak: n.znak, lhuta: n.lhuta };
}

function vZarazeni(m, k, id, pracuje) {
  if (m.stav !== 'nova' || m.kos) return '';
  const klic = `${k}:${id}`, n = navrhZarazeni(m, klic), zakaz = pracuje ? 'disabled' : '';
  const vyber = volbaSpisu(`${k}-prirad`, id, m.od);
  if (n.spis) {
    return `<section class="zarazeni" aria-label="Návrh zařazení"><p class="zar-hlava"><b>Návrh: patří do spisu č. j. ${esc(cisloJednaci(n.spis))}.</b> ${esc(n.spis.vec || 'bez popisu')}</p>
      <p class="muted">Proč: ${esc(n.proc)}.${n.spis.vyrizeno ? ` Spis je už vyřízený (${fmt(n.spis.vyrizeno)}).` : ''} <a href="#" data-act="posta-otevrit" data-id="${n.spis.id}">Otevřít spis</a></p>
      <div class="zar-akce"><button class="btn primary" data-act="zar-priradit" data-klic="${esc(klic)}" data-spis="${n.spis.id}" ${zakaz}>Přiřadit k č. j. ${esc(cisloJednaci(n.spis))}</button>
        <button class="btn" data-act="zar-novy" data-klic="${esc(klic)}">Raději nový spis</button>${vyber}</div></section>`;
  }
  const rok = rokProSpis(+iso(new Date(m.datum)).slice(0, 4)), pl = polozkaPlanu(n.znak);
  const pole = n.upravit
    ? `<div class="zar-pole"><label>Věc<input type="text" id="zar-vec" data-zar="vec" value="${esc(n.vec)}"></label>
        <label>Spisový znak<select id="zar-znak" data-zar="znak"><option value="">doplním později</option>${moznostiPlanuOptions(n.znak)}</select></label>
        <div class="row"><label style="flex:2">Druh podání<select id="zar-druh" data-zar="druh"><option value="">běžné podání</option>${Object.entries(DRUHY_PODANI).map(([x, d]) => `<option value="${x}" ${x === n.druh ? 'selected' : ''}>${d.nazev}</option>`).join('')}</select></label>
          <label>Lhůta k vyřízení<input type="date" id="zar-lhuta" data-zar="lhuta" value="${esc(n.lhuta)}"></label></div></div>`
    : `<dl class="zar-udaje"><dt>Věc</dt><dd>${esc(n.vec)}</dd>
        <dt>Znak</dt><dd>${pl ? `${esc(pl.znak)} ${esc(pl.nazev)}${n.procZnak ? ` <span class="muted">${esc(n.procZnak)}</span>` : ''}` : '<span class="muted">nepoznáno, doplníte ho ve spisu</span>'}</dd>
        <dt>Lhůta</dt><dd>${n.lhuta ? `${fmt(n.lhuta)}${n.lhuta < dnes() ? ' <span class="tag bad">po lhůtě</span>' : ''}` : '<span class="muted">žádná</span>'}${DRUHY_PODANI[n.druh] ? ` <span class="muted">${esc(DRUHY_PODANI[n.druh].nazev)}</span>` : ''}</dd></dl>`;
  return `<section class="zarazeni" aria-label="Návrh zařazení" data-klic="${esc(klic)}"><p class="zar-hlava"><b>Návrh: nový spis č. j. ${esc(cisloJednaci({ poradi: dalsiPoradi(rok), rok }))}</b></p>
    ${n.nalezeny ? `<p class="muted">Navazuje na č. j. ${esc(cisloJednaci(n.nalezeny))}${n.uzavreny ? `, rok ${n.nalezeny.rok} je ale uzavřený` : ''}.</p>` : ''}${pole}
    <div class="zar-akce"><button class="btn primary" data-act="${k}-evidovat" data-klic="${esc(id)}" ${zakaz}>Založit spis</button>
      ${n.nalezeny && !n.uzavreny ? `<button class="btn" data-act="zar-zpet" data-klic="${esc(klic)}">Zpět k č. j. ${esc(cisloJednaci(n.nalezeny))}</button>` : ''}
      <button class="btn" data-act="zar-upravit" data-klic="${esc(klic)}" aria-expanded="${n.upravit}">${n.upravit ? 'Hotovo' : 'Upravit'}</button>${vyber}</div></section>`;
}

const upravZarazeni = (klic, zmena) => zarUpravy.set(klic, { ...zarUpravy.get(klic), ...zmena });
Object.assign(akce, {
  'zar-priradit': (d) => {
    const id = d.klic.slice(3);
    if (d.klic.startsWith('ds:')) dsEvidovat(id, d.spis); else emailEvidovat(id, d.spis, ucetPodleKodu(d.klic.slice(0, 2)));
    return false;
  },
  'zar-novy': (d) => { upravZarazeni(d.klic, { novy: true }); },
  'zar-zpet': (d) => { upravZarazeni(d.klic, { novy: false }); },
  'zar-upravit': (d) => { upravZarazeni(d.klic, { upravit: !zarUpravy.get(d.klic)?.upravit }); },
});
for (const udalost of ['input', 'change']) document.addEventListener(udalost, (e) => {
  const pole = e.target.dataset?.zar, klic = pole && e.target.closest('.zarazeni')?.dataset.klic;
  if (!klic) return;
  upravZarazeni(klic, { [pole]: e.target.value });
  // jiny druh podani znamena jinou lhutu i navrh znaku
  if (udalost === 'change' && pole === 'druh') { const u = zarUpravy.get(klic); delete u.lhuta; render(); }
});
