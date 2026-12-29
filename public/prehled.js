// Prehled: jeden seznam toho, co je potreba udelat, serazeny podle nalehavosti, a vedle nej karty (pristi zasedani,
// nova posta, nejblizsi dny, rychle akce, poznamka). Moduly pridavaji polozky pres ZDROJE_PREHLEDU.

// skupiny seznamu: [klic, nadpis]; „cekaji“ jsou veci bez data, ktere jde vyresit hned
const SKUPINY_PREHLEDU = [['po', 'Po termínu'], ['brzy', 'Do dvou týdnů'], ['cekaji', 'Bez termínu'], ['pozdeji', 'Později']];
const PREHLED_POZDEJI = 6;   // ve vsech polozkach se z pozdejsich ukaze jen zacatek, zbytek na klik
const skupinaPodleDne = (den) => (!den ? 'cekaji' : dniDo(den) < 0 ? 'po' : dniDo(den) <= 14 ? 'brzy' : 'pozdeji');

// upozorneni jadra a modulu: [text, znacka, odkaz, den]; den chybi u veci, ktere termin nemaji
function upozorneniPrehledu() {
  const planovana = db.zasedani.filter((z) => !z.probehlo).sort((a, b) => (a.datum || '9999').localeCompare(b.datum || '9999'));
  const probehla = db.zasedani.filter((z) => z.probehlo && z.datum).sort((a, b) => b.datum.localeCompare(a.datum));
  const out = [];
  const pridej = (text, znacka, odkaz, den) => out.push([text, znacka, odkaz, den]);

  for (const z of planovana) {
    if (!z.datum) { pridej(`Zasedání č. ${z.cislo} nemá datum`, '', z.id); continue; }
    if (dniDo(z.datum) < 0) { pridej(`Zasedání č. ${z.cislo} dne ${fmt(z.datum)} už proběhlo – označit a pořídit zápis`, tagTermin(z.datum), z.id, z.datum); continue; }
    // pozvanka zapsana na uredni desce uz nehori; pozde vyvesena ano
    const pozvanka = deskaPodleZdroje('zasedani:' + z.id)[0], doKdy = plusDny(z.datum, -8);
    if (!pozvanka) pridej(`Zasedání č. ${z.cislo} dne ${fmt(z.datum)}: vyvěsit pozvánku nejpozději ${fmt(doKdy)} (7 celých dnů předem)`, tagTermin(doKdy), z.id, doKdy);
    else if (pozvanka.vyveseno > doKdy) pridej(`Zasedání č. ${z.cislo} dne ${fmt(z.datum)}: pozvánka byla vyvěšena až ${fmt(pozvanka.vyveseno)}, později než 7 dní předem`, '<span class="tag bad">pozdě</span>', z.id, doKdy);
    if (dniDo(z.datum) <= 7 && !(z.rozeslano && z.rozeslano.length)) pridej(`Zasedání č. ${z.cislo} dne ${fmt(z.datum)}: pozvánka zatím nebyla rozeslána zastupitelům`, '<span class="tag warn">rozeslat</span>', z.id, z.datum);
  }
  for (const z of probehla) {
    const doKdy = plusDny(z.datum, LHUTA_ZAPISU);
    if (!z.zapisHotov) pridej(`Zápis ze zasedání č. ${z.cislo} pořídit a podepsat do ${fmt(doKdy)}`, tagTermin(doKdy), z.id, doKdy);
    else if (!z.zverejneno) pridej(`Zápis ze zasedání č. ${z.cislo} ještě není zveřejněn na webu`, '<span class="tag warn">čeká</span>', z.id);
  }
  if (probehla[0]) {
    const limit = plusMesice(probehla[0].datum, 3);
    if (!planovana.some((z) => z.datum && z.datum <= limit)) pridej(`Další zasedání musí být nejpozději ${fmt(limit)} (aspoň jednou za 3 měsíce)`, tagTermin(limit), null, limit);
  } else if (!planovana.length) pridej('Zatím tu není žádné zasedání. Založte první v záložce Zasedání.', '', null);

  const zalUp = zalohaUpozorneni();
  if (zalUp) pridej(zalUp[0], zalUp[1], { act: 'zal-otevrit', id: 'zalohy' });
  out.push(...sdilUpozorneni());
  // po obnove ze zalohy nebo prenosu na jiny pocitac: pripojeni je nastavene, ale heslo v tomto pocitaci chybi
  if (nactiEmailUcty() && nactiDsNast()) for (const [kl, nazev] of kanalyBezHesla()) pridej(`${nazev}: v tomto počítači chybí heslo, zprávy nejde načíst`, '<span class="tag warn">zadat heslo</span>', { act: 'heslo-zadat', id: kl });
  const vadne = poskozeneZnaky();
  if (vadne.length) pridej(`V datech ${tvar(vadne.length, 'je', 'jsou', 'je')} ${kolik(vadne.length, 'text', 'texty', 'textů')} s poškozeným znakem (�). Zkontrolovat a opravit`, '<span class="tag warn">opravit</span>', { act: 'znaky-otevrit', id: 'znaky' });
  for (const p of db.posta.zaznamy) if (nevyrizenySpis(p) && p.lhuta && dniDo(p.lhuta) <= 7) pridej(`Vyřídit č. j. ${cisloJednaci(p)}: ${p.vec || 'bez popisu'}`, tagTermin(p.lhuta), { act: 'posta-otevrit', id: p.id }, p.lhuta);
  for (const l of lhutyProjektu()) if (!l.hotovo && dniDo(l.datum) <= 14) pridej(l.text, tagTermin(l.datum), { act: 'prj-ukaz', id: l.odkaz }, l.datum);
  for (const zdroj of ZDROJE_PREHLEDU) out.push(...zdroj());
  return out;
}

// Polozky seznamu: { skupina, den, html, popis, znacka, path (zaskrtnuti), klic, hotovo }. Co uzivatel prave odskrtl, zustava
// videt, dokud se Prehled neotevre znovu od zacatku: preskrtnute, aby slo omyl vratit a rocni termin rovnou zalozit na dalsi rok.
function polozkyPrehledu(nast) {
  const hotove = new Set(view.prHotove || []), vidi = (k) => !nast.skryte.includes(k);
  const dni = +nast.terminyDni || 60, out = [];
  if (vidi('hori')) for (const [t, znacka, odkaz, den] of upozorneniPrehledu()) {
    out.push({ den, znacka, html: odkaz ? `<a href="#" data-act="${odkaz.act || 'otevrit'}" data-id="${esc(odkaz.id ?? odkaz)}">${esc(t)}</a>` : esc(t) });
  }
  if (vidi('terminy')) db.terminy.forEach((t, i) => {
    const klic = 't:' + t.id;
    if (!t.datum || dniDo(t.datum) > dni || (t.hotovo && !hotove.has(klic))) return;
    out.push({ den: t.datum, klic, hotovo: !!t.hotovo, path: `terminy.${i}.hotovo`, znacka: tagTermin(t.datum, t.hotovo), co: t.nazev,
      html: `<a href="#" data-act="kal-ukaz" data-den="${t.datum}" data-key="${klic}">${esc(t.nazev || 'Termín')}</a>`,
      popis: `${fmt(t.datum)}${NAVODY[t.navod] ? ` · <a href="#" data-act="navod" data-k="${t.navod}">právní opora</a>` : ''}${terminDalsiRok(t)}` });
  });
  if (vidi('ukoly')) for (const u of vsechnaUsneseni()) {
    const klic = 'u:' + u.b.id;
    if (!u.b.ukol?.trim() || (u.b.splneno && !hotove.has(klic)) || !hlasovalo(u.b) || !schvaleno(u.b, u.z)) continue;
    out.push({ den: u.b.ukolTermin, klic, hotovo: !!u.b.splneno, path: `zasedani.${db.zasedani.indexOf(u.z)}.body.${u.bi}.usneseni.${u.pi}.splneno`, znacka: tagTermin(u.b.ukolTermin, u.b.splneno), co: u.b.ukol,
      html: esc(u.b.ukol), popis: `Úkol z <a href="#" data-act="otevrit" data-id="${u.z.id}" data-cil="${u.b.id}">usnesení č. ${u.cislo}</a>${u.b.ukolKomu ? ', ' + esc(u.b.ukolKomu) : ''}` });
  }
  for (const p of out) p.skupina = skupinaPodleDne(p.den);
  return out.map((p, i) => [p, i]).sort(([a, i], [b, j]) => (a.den || '').localeCompare(b.den || '') || i - j).map(([p]) => p);
}

function vSeznamPrehledu(polozky) {
  const pocet = (k) => polozky.filter((p) => p.skupina === k && !p.hotovo).length;
  const filtr = SKUPINY_PREHLEDU.some(([k]) => k === view.prFiltr) ? view.prFiltr : '';
  const cip = (k, nazev, n) => `<button type="button" class="cip ${filtr === k ? 'on' : ''}" data-act="prehled-filtr" data-k="${k}" aria-pressed="${filtr === k}">${nazev}${n === undefined ? '' : ` ${n}`}</button>`;
  const radek = (p) => `<li class="${p.hotovo ? 'hotovo' : ''}">${p.path ? `<input type="checkbox" data-path="${p.path}" data-rr data-pr-klic="${esc(p.klic)}" ${p.hotovo ? 'checked' : ''} aria-label="Hotovo: ${esc(p.co)}" title="Označit jako hotové">` : '<i aria-hidden="true"></i>'}
      <span class="pr-text">${p.html}${p.popis ? `<br><span class="muted">${p.popis}</span>` : ''}</span>${p.znacka}</li>`;
  const skupiny = SKUPINY_PREHLEDU.filter(([k]) => (!filtr || filtr === k) && polozky.some((p) => p.skupina === k)).map(([k, nazev]) => {
    const vse = polozky.filter((p) => p.skupina === k), videt = !filtr && k === 'pozdeji' ? vse.slice(0, PREHLED_POZDEJI) : vse;
    return `<h3 class="pr-${k}">${nazev}</h3><ul class="list pr-seznam">${videt.map(radek).join('')}</ul>${videt.length < vse.length ? `<button class="link" data-act="prehled-filtr" data-k="${k}">Zobrazit všech ${vse.length}</button>` : ''}`;
  }).join('');
  return `<section class="card pr-prace"><div class="between"><h2>Co je potřeba udělat</h2>
      <div class="cipy">${cip('', 'Vše')}${SKUPINY_PREHLEDU.filter(([k]) => pocet(k) || filtr === k).map(([k, nazev]) => cip(k, nazev, pocet(k))).join('')}</div></div>
    ${skupiny || `<p class="muted">${filtr ? 'V tomto výběru nic není.' : 'Nic nehoří a žádný termín se neblíží.'}</p>`}</section>`;
}

// kroky zasedani od programu po zverejneni; pouziva i detail zasedani: [nazev, hotovo, co je na rade]
const krokyZasedani = (z) => [
  ['Program', z.body.length > 0, 'sestavit program'],
  ['Pozvánka na desce', deskaPodleZdroje('zasedani:' + z.id).length > 0, `vyvěsit pozvánku${z.datum ? ` do ${fmt(plusDny(z.datum, -8))}` : ''}`],
  ['Rozesláno zastupitelům', !!(z.rozeslano && z.rozeslano.length), 'rozeslat pozvánku zastupitelům'],
  ['Proběhlo', !!z.probehlo, 'zasedání'],
  ['Zápis podepsán', !!z.zapisHotov, `podepsat zápis${z.datum ? ` do ${fmt(plusDny(z.datum, LHUTA_ZAPISU))}` : ''}`],
  ['Zveřejněno', !!z.zverejneno, 'zveřejnit zápis na webu'],
];

const KARTY_PREHLEDU = {
  statistiky: () => {
    const z = db.zasedani.filter((x) => !x.probehlo && x.datum && dniDo(x.datum) >= 0).sort((a, b) => a.datum.localeCompare(b.datum))[0];
    if (!z) return `<h2>Příští zasedání</h2><p class="muted">Není naplánované.</p><button class="btn" data-act="nove-zasedani">+ Nové zasedání</button>`;
    const za = dniDo(z.datum), kroky = krokyZasedani(z), dalsi = kroky.find(([, hotovo]) => !hotovo);
    const den = datum(z.datum).toLocaleDateString('cs-CZ', { weekday: 'long', day: 'numeric', month: 'long' });
    return `<div class="between"><h2>Příští zasedání</h2><span class="tag ${za <= 7 ? 'warn' : 'plain'}">${za === 0 ? 'dnes' : za === 1 ? 'zítra' : `za ${kolik(za, 'den', 'dny', 'dní')}`}</span></div>
      <p class="pr-datum">${esc(den)}</p><p class="muted">${esc([z.cas, z.misto, `zasedání č. ${z.cislo}`].filter(Boolean).join(', '))}</p>
      <div class="pr-kroky" role="img" aria-label="Hotovo ${kroky.filter(([, h]) => h).length} ze ${kroky.length} kroků">${kroky.map(([nazev, hotovo]) => `<i class="${hotovo ? 'ok' : ''}" title="${nazev}${hotovo ? ': hotovo' : ''}"></i>`).join('')}</div>
      <p>${dalsi ? `Na řadě: ${dalsi[2]}.` : 'Všechno je hotové.'}</p><button class="btn" data-act="otevrit" data-id="${z.id}">Otevřít zasedání</button>`;
  },
  posta: () => {
    if (jeZalozkaSkryta('posta')) return '';
    const nove = Object.entries(KANAL_KODU).flatMap(([k, kanal]) => db[kanal].zpravy.filter((m) => m.stav === 'nova' && !m.precteno && !m.kos).map((m) => ({ k, m, klic: `${k}:${k === 'ds' ? m.id : m.mid}`, cas: Date.parse(m.datum) || 0 }))).sort((a, b) => b.cas - a.cas);
    return `<div class="between"><h2>Nová pošta</h2>${nove.length ? `<button class="link" data-tab="posta">všechny (${nove.length})</button>` : ''}</div>
      ${nove.length ? `<ul class="pr-radky">${nove.slice(0, 4).map(({ k, m, klic }) => `<li><button type="button" data-act="uhrada-zprava" data-klic="${esc(klic)}">${znackaKanalu(k)}<span><b>${esc(jmenoOdesilatele(m.od))}</b><span class="muted">${esc(m.predmet)}</span></span></button></li>`).join('')}</ul>` : '<p class="muted">Žádná nepřečtená zpráva.</p>'}`;
  },
  tyden: () => {
    if (jeZalozkaSkryta('kalendar')) return '';
    const dny = Array.from({ length: 7 }, (_, i) => plusDny(dnes(), i)).map((d) => [d, polozkyDne(d).filter((p) => !p.hotovo)]).filter(([, p]) => p.length);
    const popis = (d) => (d === dnes() ? 'dnes' : d === plusDny(dnes(), 1) ? 'zítra' : `${datum(d).toLocaleDateString('cs-CZ', { weekday: 'short' })} ${+d.slice(8)}. ${+d.slice(5, 7)}.`);
    return `<h2>Nejbližších 7 dní</h2>${dny.length ? `<ul class="pr-radky pr-dny">${dny.map(([d, p]) => `<li><button type="button" data-act="kal-ukaz" data-den="${d}"><b>${popis(d)}</b><span>${p.slice(0, 2).map((x) => `<span title="${esc(x.text)}">${x.cas ? esc(x.cas) + ' ' : ''}${esc(x.text)}</span>`).join('')}${p.length > 2 ? `<span class="muted">a ještě ${p.length - 2}</span>` : ''}</span></button></li>`).join('')}</ul>` : '<p class="muted">V kalendáři nic není.</p>'}`;
  },
  rychle: () => {
    const tlacitka = [
      ['zasedani', '<button class="btn" data-act="nove-zasedani">+ Nové zasedání</button>'],
      ['posta', '<button class="btn" data-act="posta-poslat">+ Odeslat zprávu</button>'],
      ['ukony', '<button class="btn" data-act="ukon-vyber" data-u="legalizace">Další úkony (přepážka)</button>'],
      ['odmeny', '<button class="btn" data-tab="odmeny">Odměny zastupitelstva</button>'],
      ['deska', '<button class="btn" data-tab="deska">Úřední deska</button>'],
    ].filter(([k]) => !jeZalozkaSkryta(k));
    return tlacitka.length ? `<h2>Rychlé akce</h2><div class="rychle-akce">${tlacitka.map(([, t]) => t).join('')}</div>` : '';
  },
  poznamka: (nast) => `<h2>Vlastní poznámka</h2>
    <textarea data-path="nastaveni.prehled.poznamka" aria-label="Vlastní poznámka" placeholder="Prostor pro vlastní rychlé poznámky, kontakty nebo připomínky…" style="min-height:84px">${esc(nast.poznamka || '')}</textarea>`,
};

function vUpravaPrehledu(nast) {
  const volba = (k) => `<label class="inline" style="margin:0;flex:1"><input type="checkbox" data-act="prehled-sekce-videt" data-k="${k}" ${nast.skryte.includes(k) ? '' : 'checked'}> ${esc(NAZVY_PREHLED_SEKCE[k] || k)}</label>`;
  const karty = nast.sekce.filter((k) => KARTY_PREHLEDU[k]);
  const sipka = (k, s, nejde) => `<button class="btn" data-act="prehled-sekce-posun" data-k="${k}" data-s="${s}" ${nejde ? 'disabled' : ''} aria-label="${s < 0 ? 'Posunout nahoru' : 'Posunout dolů'}" style="padding:3px 9px">${s < 0 ? '↑' : '↓'}</button>`;
  return `<div class="prehled-editor ${objeveni('prehled-editor')}">
    <div class="between"><h2>Přizpůsobení přehledu</h2>
      <span><button class="link" data-act="prehled-obnovit">Obnovit výchozí</button> <button class="btn" data-act="prehled-upravit" style="margin-left:8px">Hotovo</button></span></div>
    <div class="grid"><div><p class="muted">Co patří do seznamu „Co je potřeba udělat“</p>
      <ul class="list">${SEKCE_SEZNAMU_PREHLEDU.map((k) => `<li>${volba(k)}</li>`).join('')}</ul>
      <label style="max-width:260px">Zobrazovat blízké termíny na
        <select data-path="nastaveni.prehled.terminyDni" data-rr>${[30, 60, 90, 180].map((n) => `<option value="${n}" ${n === (+nast.terminyDni || 60) ? 'selected' : ''}>${n} dnů dopředu</option>`).join('')}</select></label></div>
    <div><p class="muted">Karty vedle seznamu</p>
      <ul class="list">${karty.map((k, i) => `<li>${volba(k)}<span>${sipka(k, -1, i === 0)} ${sipka(k, 1, i === karty.length - 1)}</span></li>`).join('')}</ul></div></div></div>`;
}

function vPrehled() {
  const nast = db.nastaveni?.prehled || { sekce: VYCHOZI_PREHLED_SEKCE, skryte: [], terminyDni: 60, poznamka: '' };
  const polozky = polozkyPrehledu(nast), seznam = SEKCE_SEZNAMU_PREHLEDU.some((k) => !nast.skryte.includes(k));
  const pocet = (k) => polozky.filter((p) => p.skupina === k && !p.hotovo).length, po = pocet('po'), brzy = pocet('brzy');
  const veta = [po && `${po} ${tvar(po, 'věc je', 'věci jsou', 'věcí je')} po termínu`, brzy && `${brzy} ${tvar(brzy, 'věc má', 'věci mají', 'věcí má')} termín do dvou týdnů`].filter(Boolean).join(', ');
  const karty = nast.sekce.filter((k) => KARTY_PREHLEDU[k] && !nast.skryte.includes(k)).map((k) => [k, KARTY_PREHLEDU[k](nast)]).filter(([, html]) => html);
  return `<div class="between pr-hlava"><div><h1>${esc(datum(dnes()).toLocaleDateString('cs-CZ', { weekday: 'long', day: 'numeric', month: 'long' }))}</h1>
      ${seznam ? `<p>${veta ? `${veta}.` : 'Nic nespěchá.'}</p>` : ''}</div>
      <button class="btn noprint" data-act="prehled-upravit">${view.prehledUprava ? 'Hotovo' : 'Upravit přehled'}</button></div>
    ${view.prehledUprava ? vUpravaPrehledu(nast) : ''}
    <div class="pr-plocha ${seznam && karty.length ? '' : 'jeden'}">${seznam ? vSeznamPrehledu(polozky) : ''}
      ${karty.length ? `<div class="pr-karty">${karty.map(([k, html]) => `<section class="card pr-k-${k}">${html}</section>`).join('')}</div>` : ''}</div>`;
}

Object.assign(akce, {
  'prehled-filtr': (d) => { view.prFiltr = d.k; },
  'prehled-upravit': () => { view.prehledUprava = !view.prehledUprava; },
  'prehled-sekce-videt': (d) => {
    const s = db.nastaveni.prehled.skryte, i = s.indexOf(d.k);
    if (i >= 0) s.splice(i, 1); else s.push(d.k);
    ulozit();
  },
  // karta se vymeni se sousedni kartou; casti seznamu, ktere poradi nemaji, se preskoci
  'prehled-sekce-posun': (d) => {
    const s = db.nastaveni.prehled.sekce, karty = s.filter((k) => KARTY_PREHLEDU[k]);
    const soused = karty[karty.indexOf(d.k) + (+d.s)];
    if (!karty.includes(d.k) || !soused) return false;
    const i = s.indexOf(d.k), j = s.indexOf(soused);
    [s[i], s[j]] = [s[j], s[i]];
    ulozit();
  },
  'prehled-obnovit': () => {
    Object.assign(db.nastaveni.prehled, { sekce: [...VYCHOZI_PREHLED_SEKCE], skryte: [], terminyDni: 60 });
    ulozit();
  },
});

// drive nez zmenu ulozi spolecny posluchac: odskrtnuta polozka zustane do odchodu ze stranky videt
document.addEventListener('change', (e) => {
  const klic = e.target.dataset?.prKlic;
  if (klic) view.prHotove = [...new Set([...(view.prHotove || []), klic])];
}, true);
