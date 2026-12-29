// Platby prevodem: variabilni symbol, QR platba (format SPAYD) a nacteni vypisu z banky se sparovanim plateb.
// Variabilni symbol je spolecny pro domacnost: vychozi je cislo z adresy (cislo popisne), jde prepsat u poplatnika.
// Platba z vypisu se rozdeli mezi poplatniky se stejnym symbolem; nic se nezapise bez potvrzeni uzivatelem.
const vsCisty = (t) => String(t || '').replace(/\D/g, '').replace(/^0+/, '').slice(0, 10);
const vsOdvozenyDrive = (p) => (String(p.adresa || '').match(/\d+/) || [''])[0].replace(/^0+/, '').slice(0, 10);
// Oznaceni nemovitosti z adresy v obci (napr. „Lhota 19/1“ -> „19/1“, „Lhota 12“ -> „12“).
function oznaceniNemovitosti(p) {
  if (!p || p.typ === 'nemovitost') return '';
  const a = bezDiakritiky(p.adresa || '');
  const byt = a.match(/(\d+)\s*\/\s*(\d+)/);
  if (byt) return `${byt[1].replace(/^0+/, '') || '0'}/${byt[2].replace(/^0+/, '') || '0'}`;
  const cp = a.match(/\d+/);
  return cp ? cp[0].replace(/^0+/, '') : '';
}
// Vychozi symbol je vzdy cislo popisne z adresy v obci („12“, „č. p. 12“, „Lhota 19/1“ -> VS 19).
// Rozliseni bytu (19/1, 19/2...) je jen interni pro evidenci; pro platby je VS vzdy cislo popisne pred lomitkem.
// Neodvozuje se z adresy mimo obec, z evidencniho cisla ani u vlastnika nemovitosti bez prihlasene osoby.
function vsOdvozeny(p) {
  if (p.typ === 'nemovitost') return '';
  const a = bezDiakritiky(p.adresa || '');
  if (/\bev\.?\s*c|\be\.\s*c|evid/.test(a)) return '';
  const obec = bezDiakritiky((db.obec && db.obec.nazev) || '');
  const slova = a.replace(/\bcislo popisne|\bc\.?\s*p\.?(?![a-z])/g, ' ').match(/[a-z]{2,}/g) || [];
  if (slova.some((s) => !obec.includes(s))) return '';
  return (a.match(/\d+/) || [''])[0].replace(/^0+/, '').slice(0, 10);
}
// Jednorazovy prevod na prisnejsi odvozovani: komu by se odvozeny symbol timto zmenil a nikdo na jine adrese ho nema,
// tomu se dosavadni symbol zapise, aby dal platily uz rozdane platebni udaje. Kde dosud stejne cislo spojovalo
// ruzne adresy, zustane symbol jen te v obci; druhemu poplatnikovi je potreba symbol zadat.
DOPLNKY_DAT.push(() => {
  const n = db.poplatky;
  if (!n || !Array.isArray(n.poplatnici) || n.vsPravidlo >= 2) return;
  const adresa = (q) => bezDiakritiky(q.adresa || '').replace(/\s+/g, ' ');
  for (const p of n.poplatnici) {
    const drive = vsCisty(p.vs) ? '' : vsOdvozenyDrive(p);
    if (!drive || drive === vsOdvozeny(p)) continue;
    if (!n.poplatnici.some((q) => q !== p && adresa(q) !== adresa(p) && (vsCisty(q.vs) || vsOdvozenyDrive(q)) === drive)) p.vs = drive;
  }
  n.vsPravidlo = 2;
});
// Ucet obce je od verze 1.10 v udajich obce (db.obec.ucet). Drive byl jen u poplatku: prevezme se odtud a kvuli
// starsim verzim aplikace (prace na vice pocitacich) se do db.poplatky.ucet dal zapisuje stejna hodnota.
DOPLNKY_DAT.push(() => { if (db.obec.ucet === undefined) db.obec.ucet = (db.poplatky && db.poplatky.ucet) || ''; });
PO_ZMENE.push(() => { if (db && db.obec && db.poplatky && db.poplatky.ucet !== (db.obec.ucet || '')) db.poplatky.ucet = db.obec.ucet || ''; });
// Platebni portal (db.obec.platebniPortal): nazev, adresa a pokyny si vyplni kazda obec sama, bez adresy se v dokumentech neuvadi.
// Portal z mistniho profilu se predvyplni jednou; co uzivatel zmeni nebo smaze, zustane.
DOPLNKY_DAT.push(() => {
  if (db.obec.platebniPortal) return;
  db.obec.platebniPortal = { nazev: '', adresa: '', pokyny: '', ...(maProfil() ? PROFIL.platebniPortal : {}) };
});
// Udaje portalu pro texty dokumentu (sablony-dokumentu.js); bez vyplnene adresy null, radky o portalu se vynechaji.
function platebniPortal() {
  const x = db.obec.platebniPortal || {}, t = (k) => String(x[k] || '').trim();
  return t('adresa') ? { nazev: t('nazev'), adresa: t('adresa'), pokyny: t('pokyny').replace(/\n+/g, ' ') } : null;
}
const ucetObce = () => String(db.obec.ucet || '').trim();
const upozorneniUctu = (id = 'ucet-chyba') => (ucetObce() && !ibanUctu(ucetObce()) ? `<p class="hlaska" id="${id}">Číslo účtu není platné (čeká se tvar předčíslí-číslo/kód banky nebo IBAN). QR platbu z něj nejde vytvořit.</p>` : '');
// Vychozi symbol si voli obec (db.poplatky.vsDruh): cislo popisne (chybi = tohle), vlastni cislo poplatnika pridelene
// aplikaci ('cislo', p.vsCislo), nebo jen rucne zapsany ('rucne'). Symbol zapsany u poplatnika (p.vs) ma vzdy prednost.
const VS_DRUHY = { cp: 'číslo popisné domu', cislo: 'číslo poplatníka, které přidělí aplikace', rucne: 'jen symbol zapsaný u poplatníka' };
const vsDruh = () => (Object.hasOwn(VS_DRUHY, db.poplatky.vsDruh || '') ? db.poplatky.vsDruh : 'cp');
const vsVychozi = (p) => ({ cp: vsOdvozeny, cislo: (q) => vsCisty(q.vsCislo), rucne: () => '' })[vsDruh()](p);
const vsPoplatnika = (p) => vsCisty(p.vs) || vsVychozi(p);
// pridelene cislo se nemeni ani po prejmenovani a po smazani poplatnika se nepouzije znovu
function pridelCislaPoplatniku() {
  const n = db.poplatky;
  if (vsDruh() !== 'cislo') return;
  const obsazene = new Set(n.poplatnici.flatMap((p) => [vsCisty(p.vs), vsCisty(p.vsCislo)]).filter(Boolean));
  for (const p of n.poplatnici) {
    if (p.vsCislo) continue;
    let c;
    do {
      n.vsPosledni = (+n.vsPosledni || 0) + 1;
      c = vsCisty(`${vsCisty(n.vsPredcisli).slice(0, 5)}${String(n.vsPosledni).padStart(4, '0')}`);
    } while (obsazene.has(c));
    p.vsCislo = c; obsazene.add(c);
  }
}
PO_ZMENE.push(() => { if (db && db.poplatky) pridelCislaPoplatniku(); });
// jak se symbol popisuje obcanum v dokumentech
const vsSlovy = () => (vsDruh() === 'cp' ? 'číslo popisné' : 'symbol, který vám sdělil obecní úřad');
const vsSlovyDlouze = () => (vsDruh() === 'cp' ? 'číslo popisné domu, za který poplatek platíte' : 'symbol, který vám sdělil obecní úřad (je v platebních údajích)');
function vNastaveniVs() {
  const d = vsDruh();
  return `<div class="row" id="pop-vs"><label>Výchozí variabilní symbol<select data-path="poplatky.vsDruh" data-rr>${Object.entries(VS_DRUHY).map(([k, t]) => `<option value="${k}" ${k === d ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
      ${d === 'cislo' ? `<label>Začátek čísla (nepovinný)<input type="text" inputmode="numeric" maxlength="5" data-path="poplatky.vsPredcisli" data-rr value="${esc(db.poplatky.vsPredcisli)}" placeholder="např. 1340"></label>` : ''}</div>
    <p class="muted" style="margin-top:4px">${{ cp: 'U bytového domu 19/1, 19/2… je symbol 19, rozlišení bytu je jen pro evidenci.', cislo: 'Každý poplatník dostane vlastní číslo, které se už nemění. Změna začátku platí jen pro nově přidané.', rucne: 'Kdo symbol zapsaný nemá, tomu se platba z výpisu sama nepřiřadí.' }[d]} Symbol zapsaný přímo u poplatníka má vždy přednost. Když volbu změníte, platby s dřívějším symbolem se už samy nepřiřadí.</p>`;
}
function domacnost(p) {
  const vs = vsPoplatnika(p);
  return vs ? db.poplatky.poplatnici.filter((q) => vsPoplatnika(q) === vs) : [p];
}
// vsechny domacnosti (skupiny se stejnym symbolem), razene podle prvniho jmena
function domacnosti() {
  const videne = new Set(), vysledek = [];
  for (const p of [...db.poplatky.poplatnici].sort((a, b) => a.jmeno.localeCompare(b.jmeno, 'cs'))) {
    if (videne.has(p.id)) continue;
    const lide = domacnost(p);
    lide.forEach((q) => videne.add(q.id));
    vysledek.push(lide);
  }
  return vysledek;
}

// Ceske cislo uctu (predcisli-cislo/kod banky) nebo IBAN prevede na IBAN; neplatne cislo vrati ''.
const mod97 = (s) => Number(BigInt(s) % 97n);
function ibanUctu(ucet) {
  const s = String(ucet || '').replace(/\s/g, '').toUpperCase();
  if (/^CZ\d{22}$/.test(s)) return mod97(s.slice(4) + '1235' + s.slice(2, 4)) === 1 ? s : '';
  const m = s.match(/^(?:(\d{1,6})-)?(\d{2,10})\/(\d{4})$/);
  if (!m) return '';
  // kontrola cisla uctu podle vyhlasky o platebnim styku: vazeny soucet cislic delitelny 11
  const vahy = [6, 3, 7, 9, 10, 5, 8, 4, 2, 1];
  const plati = (c) => [...c.padStart(10, '0')].reduce((a, z, i) => a + z * vahy[i], 0) % 11 === 0;
  if (!plati(m[2]) || (m[1] && !plati(m[1]))) return '';
  const bban = m[3] + (m[1] || '').padStart(6, '0') + m[2].padStart(10, '0');
  return 'CZ' + String(98 - mod97(bban + '123500')).padStart(2, '0') + bban;
}
// retezec QR platby podle standardu Ceske bankovni asociace (Short Payment Descriptor)
function spayd({ iban, castka, vs, zprava }) {
  const cisty = (t) => bezDiakritiky(t).toUpperCase().replace(/[^A-Z0-9 .,/-]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
  return ['SPD*1.0', `ACC:${iban}`, castka > 0 ? `AM:${(+castka).toFixed(2)}` : '', 'CC:CZK', zprava ? `MSG:${cisty(zprava)}` : '', vs ? `X-VS:${vs}` : ''].filter(Boolean).join('*');
}

// ---------- platebni udaje s QR kodem ----------
function platebniUdaje(lide, r) {
  const iban = ibanUctu(ucetObce()), vs = vsPoplatnika(lide[0]);
  let pred = 0, zap = 0;
  const druhy = druhyKZobrazeni(lide, r), soucty = {};
  const rows = lide.map((p) => { const pr = predpis(p, r), z = zaplaceno(p, r); pred += pr.celkem; zap += z; for (const k of druhy) soucty[k] = (soucty[k] || 0) + (pr[k] || 0);
    return `<tr><td>${esc(p.jmeno)}</td>${druhy.map((k) => `<td align="right">${kc(pr[k] || 0)}</td>`).join('')}<td align="right">${kc(z)}</td><td align="right">${kc(Math.max(0, pr.celkem - z))}</td></tr>`; }).join('');
  const zbyva = Math.max(0, pred - zap);
  const zprava = `Poplatky ${r} ${lide[0].jmeno}`;
  const terminyDalsich = (k) => aSeznam([...new Set(lide.flatMap((p) => terminyPoplatku(r, k, p)))].sort().map((d) => `do ${denRoku(d)}`));
  const splatnost = druhy.filter((k) => soucty[k]).map((k) => (k === 'odpady' ? `poplatek za odpady ${splatnostSlovy(r, 'odpady')}` : k === 'psi' ? `poplatek ze psů ${splatnostSlovy(r, 'psi')}` : `${nazevPoplatku(k, r).replace(/^místní /, '')} ${terminyDalsich(k)}`)).join(', ');
  const qr = iban && zbyva > 0 ? qrObrazek(spayd({ iban, castka: zbyva, vs, zprava }), 150, 'QR platba') : '';
  const tabulka = `<table class="doc-table" border="1" cellspacing="0" cellpadding="4" width="100%"><tr><th align="left">Poplatník</th>${druhy.map((k) => `<th>${velke(nazevDruhu(k))}</th>`).join('')}<th>Zaplaceno</th><th>Zbývá</th></tr>${rows}
      <tr><td colspan="${2 + druhy.length}"><b>Zbývá zaplatit</b></td><td align="right"><b>${kc(zbyva)}</b></td></tr></table>`;
  const jen = (plati) => (plati ? '' : null);
  return zeSablony('platebni', { rok: r, 'Poplatník/Poplatníci': lide.length > 1 ? 'Poplatníci' : 'Poplatník', poplatníci: lide.map((p) => p.jmeno).join(', '), adresa: lide[0].adresa, tabulka: { html: tabulka }, splatnost: splatnost || null,
    'účet obce': ucetObce() || 'není vyplněné', 'QR kód': qr ? { html: qr, vedle: 35 } : null, 'variabilní symbol': vs || '—', 'částka': kc(zbyva), 'zpráva': zprava,
    'jen když zbývá': jen(zbyva > 0), 'jen když je zaplaceno': jen(!(zbyva > 0)), 'jen s QR': jen(qr), 'věta o splátkách': soucty.odpady && terminyPoplatku(r, 'odpady').length > 1 ? ' Poplatek za odpady lze zaplatit i po splátkách, částku pak v aplikaci upravte.' : '',
    'důvod bez QR': qr || !(zbyva > 0) ? null : ucetObce() ? 'Číslo účtu obce není platné, QR platbu nejde vytvořit.' : 'Číslo účtu obce není vyplněné, QR platbu nejde vytvořit.' });
}
// vice domacnosti za sebou, kazda na vlastni strance
const dokumentPlatebniUdaje = (skupiny, r) => skupiny.map((lide, i) => (i ? '<p style="page-break-before:always;margin:0;font-size:2pt">&nbsp;</p>' : '') + platebniUdaje(lide, r)).join('');

// ---------- vypis z banky ----------
const VYP_SLOUPCE = { datum: 'Datum', castka: 'Částka', vs: 'Variabilní symbol', zprava: 'Zpráva', protiucet: 'Protiúčet, název', id: 'Číslo pohybu', nic: 'Přeskočit' };
function vypTypSloupce(nazev) {
  const n = bezDiakritiky(nazev);
  if (/^vs$|variabil/.test(n)) return 'vs';
  if (/^id$|id (pohybu|transakce|operace)|cislo (pohybu|transakce)|identifikace transakce/.test(n)) return 'id';
  if (/^datum|^date|zauctovan|^den /.test(n)) return 'datum';
  if (/^(castka|objem|amount|suma)/.test(n) && !/mena|poplat/.test(n)) return 'castka';
  if (/zprava|message|poznamka|popis|reference platce/.test(n)) return 'zprava';
  if (/protiuc|protistran|nazev uctu|jmeno|platce|odesilatel/.test(n)) return 'protiucet';
  return null;
}
const vypCastka = (t) => castkaZTextu(t);
function vypDatum(t) {
  const s = String(t || '').trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  m = s.match(/^(\d{1,2})[./]\s*(\d{1,2})[./]\s*(\d{4})/);
  return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : '';
}

// Jednotne parovani prichozich bankovnich pohybu podle variabilniho symbolu (= cislo popisne v obci).
// Pouziva se pro rucni vypis (CSV/Excel z Ceske sporitelny / jine banky) i pro budouci online napojeni na bankovni API.
// Vstup pohyby: [{ datum: 'YYYY-MM-DD', castka: number, vs: string, text: string, id?: string }]
function sparujPrichoziPohyby(pohyby, r, { rucne = {}, vyber = {} } = {}) {
  const zapsane = new Set(db.poplatky.platby.map((x) => x.vypis).filter(Boolean));
  const zapsanychVolne = {}, poctyVolne = {};
  for (const k of zapsane) { const v = String(k).split('|').slice(0, 3).join('|'); zapsanychVolne[v] = (zapsanychVolne[v] || 0) + 1; }
  const podleVs = new Map();
  for (const p of db.poplatky.poplatnici) {
    const vs = vsPoplatnika(p);
    if (vs) podleVs.set(vs, [...(podleVs.get(vs) || []), p]);
  }
  const najdiPodleVs = (vs) => (vs && podleVs.get(vs)) || null;
  const prideleno = {};
  const zbyva = (p, druh) => Math.max(0, (predpis(p, r)[druh] || 0) - zaplaceno(p, r, druh) - (prideleno[p.id + druh] || 0));
  // kdyz z jednoho c. p. plati vic lidi zvlast, uprednostni se poplatnik, jehoz byt nebo jmeno/prijmeni je v textu platby
  const klicBytu = (p) => oznaceniNemovitosti(p) || bezDiakritiky(p.adresa || '');
  const shodaBytu = (p, t) => {
    const oz = oznaceniNemovitosti(p);
    if (!oz || !oz.includes('/') || !t) return false;
    return new RegExp(`(^|\\D)${oz.replace('/', '\\s*\\/\\s*')}(\\D|$)`).test(t);
  };
  const shodaJmena = (p, t) => {
    if (!t) return 0;
    const slova = bezDiakritiky(p.jmeno || '').split(/\s+/).filter((s) => s.length >= 3);
    return slova.reduce((b, s) => b + (t.includes(s) ? 1 : 0), 0);
  };
  const seradProPlatbu = (lide, text) => {
    if (lide.length <= 1 || !text) return lide;
    const t = bezDiakritiky(text);
    const skore = (p) => (shodaBytu(p, t) ? 10 : 0) + shodaJmena(p, t);
    return [...lide].sort((a, b) => skore(b) - skore(a));
  };
  const jeViceBytuNejednoznacne = (lide, text) => {
    const byty = new Set(lide.map(klicBytu).filter(Boolean));
    if (byty.size <= 1) return false;
    const t = bezDiakritiky(text || '');
    if (!t) return true;
    const shodneByty = new Set(lide.filter((p) => shodaBytu(p, t)).map(klicBytu));
    if (shodneByty.size === 1) return false;
    const maxJmeno = Math.max(0, ...lide.map((p) => shodaJmena(p, t)));
    if (maxJmeno > 0) {
      const bytyJmen = new Set(lide.filter((p) => shodaJmena(p, t) === maxJmeno).map(klicBytu));
      if (bytyJmen.size === 1) return false;
    }
    return true;
  };
  const pocty = {};
  const radky = [];
  for (const m of pohyby || []) {
    const datum = vypDatum(m.datum), castka = typeof m.castka === 'number' ? m.castka : vypCastka(m.castka);
    if (!datum || Number.isNaN(castka) || castka <= 0) continue;
    const vs = vsCisty(m.vs), text = String(m.text || '').trim();
    const zaklad = `${datum}|${castka}|${vs}|${m.id || bezDiakritiky(text)}`;
    pocty[zaklad] = (pocty[zaklad] || 0) + 1;
    const k = `${zaklad}|${pocty[zaklad]}`;
    const volne = `${datum}|${castka}|${vs}`;
    poctyVolne[volne] = (poctyVolne[volne] || 0) + 1;
    const radek = { k, datum, castka, vs, text, rozdeleni: [], zbytek: 0, jinyRok: datum.slice(0, 4) !== String(r) };
    radky.push(radek);
    if (zapsane.has(k) || poctyVolne[volne] <= (zapsanychVolne[volne] || 0)) { radek.stav = 'zapsano'; continue; }
    const rucnePop = db.poplatky.poplatnici.find((p) => p.id === rucne[k]);
    const nalezeni = najdiPodleVs(vs);
    const lide = nalezeni || (rucnePop ? domacnost(rucnePop) : null);
    radek.rucne = !nalezeni;
    if (!lide) { radek.stav = 'nenalezen'; continue; }
    radek.vybrano = vyber[k] ?? !radek.jinyRok;
    let zb = castka;
    const plan = [];
    for (const p of seradProPlatbu(lide, text)) for (const druh of KLICE_POPLATKU) {
      const cast = Math.min(zb, zbyva(p, druh));
      if (cast > 0) { plan.push({ p, druh, castka: cast }); zb -= cast; }
    }
    radek.rozdeleni = plan; radek.zbytek = zb;
    radek.viceBytuVarovani = jeViceBytuNejednoznacne(lide, text);
    radek.stav = plan.length ? 'ok' : 'preplatek';
    if (radek.vybrano) for (const c of plan) prideleno[c.p.id + c.druh] = (prideleno[c.p.id + c.druh] || 0) + c.castka;
  }
  return radky;
}

function zapisSparovanePlatby(radky, r) {
  let plateb = 0, celkem = 0, preplatku = 0;
  for (const x of radky) {
    if (x.zbytek > 0 && x.rozdeleni.length) preplatku += x.zbytek;
    x.rozdeleni.forEach((c, idx) => {
      const poznamka = x.zbytek > 0 && idx === x.rozdeleni.length - 1 ? `Přeplatek ${kc(x.zbytek)}` : '';
      zapisPlatbu({ poplatnik: c.p.id, rok: r, druh: c.druh, castka: c.castka, datum: x.datum, zpusob: 'převodem', vypis: x.k, poznamka });
      plateb++; celkem += c.castka;
    });
  }
  return { plateb, celkem, preplatku };
}

const jeCeskaSporitelna = () => /\/0800\s*$/.test(ucetObce()) || /^CZ\d{2}0800/.test(ucetObce().replace(/\s/g, '').toUpperCase());
window.poplatkyOnline = { sparuj: sparujPrichoziPohyby, zapis: zapisSparovanePlatby, jeCeskaSporitelna };

// Prevede vlozeny vypis na pohyby a navrhne, komu se ktera prichozi platba zapise.
function vypRadky() {
  const im = view.vypis, r = view.rok;
  const bunky = impBunky(im.text);
  if (!bunky.length) return { radky: [], sloupcu: 0, ukazka: [], vydaju: 0, necitelnych: 0 };
  const sloupcu = Math.max(...bunky.map((x) => x.length));
  // banky pred zahlavi pisou nekolik radku o uctu; zahlavi je prvni radek se sloupcem data i castky
  const zahlavi = bunky.slice(0, 40).findIndex((x) => { const t = x.map(vypTypSloupce); return t.includes('datum') && t.includes('castka'); });
  if (!im.mapa || im.mapa.length !== sloupcu) {
    const jednou = new Set();
    im.mapa = Array.from({ length: sloupcu }, (_, i) => {
      const t = (zahlavi >= 0 && vypTypSloupce(bunky[zahlavi][i])) || 'nic';
      if (['datum', 'castka', 'vs', 'id'].includes(t)) { if (jednou.has(t)) return 'nic'; jednou.add(t); }
      return t;
    });
  }
  let vydaju = 0, necitelnych = 0;
  const pohyby = [];
  for (const x of bunky.slice(zahlavi + 1)) {
    const h = (typ) => im.mapa.map((m, i) => (m === typ ? x[i] || '' : '')).filter(Boolean).join(' ');
    const datum = vypDatum(h('datum')), castka = vypCastka(h('castka'));
    if (!datum || Number.isNaN(castka)) { necitelnych++; continue; }
    if (castka <= 0) { vydaju++; continue; }
    pohyby.push({ datum, castka, vs: h('vs'), id: h('id'), text: [h('protiucet'), h('zprava')].filter(Boolean).join(' · ') });
  }
  const radky = sparujPrichoziPohyby(pohyby, r, { rucne: im.rucne, vyber: im.vyber });
  return { radky, sloupcu, ukazka: bunky[zahlavi + 1] || [], vydaju, necitelnych };
}

function vVypis() {
  const im = view.vypis, r = view.rok;
  const { radky, sloupcu, ukazka, vydaju, necitelnych } = vypRadky();
  const kZapsani = radky.filter((x) => x.stav === 'ok' && x.vybrano);
  const lide = [...db.poplatky.poplatnici].sort((a, b) => a.jmeno.localeCompare(b.jmeno, 'cs'));
  const chybi = sloupcu && !(im.mapa.includes('datum') && im.mapa.includes('castka'));
  const prirazeni = (x) => {
    if (x.stav === 'zapsano') return '<span class="tag plain">už zapsáno</span>';
    const vyber = x.rucne ? `<select data-act-change="vyp-rucne" data-k="${esc(x.k)}" data-rr style="max-width:220px"><option value="">${x.vs ? 'symbol nikomu nepatří' : 'bez symbolu'} – vybrat poplatníka</option>${lide.map((p) => `<option value="${p.id}" ${im.rucne[x.k] === p.id ? 'selected' : ''}>${esc(p.jmeno)} (${esc(p.adresa)})</option>`).join('')}</select>` : '';
    if (x.stav === 'nenalezen') return vyber;
    const casti = x.rozdeleni.map((c) => `${esc(c.p.jmeno)}: ${nazevDruhu(c.druh)} ${kc(c.castka)}`).join('<br>');
    const varovaniByty = x.viceBytuVarovani ? `${casti ? '<br>' : ''}<span class="tag warn">Více bytů pod stejným VS – zkontrolujte přiřazení</span>` : '';
    const preplatekHtml = x.zbytek > 0 ? `${casti || varovaniByty ? '<br>' : ''}<span class="tag warn">${x.rozdeleni.length ? 'přeplatek' : `za rok ${r} už je zaplaceno,`} ${kc(x.zbytek)} se nezapíše</span>` : '';
    return `${vyber ? vyber + '<br>' : ''}${casti}${varovaniByty}${preplatekHtml}`;
  };
  const celkemPreplatku = kZapsani.reduce((s, x) => s + (x.zbytek || 0), 0);
  const pocetPlnychPreplatku = radky.filter((x) => x.stav === 'preplatek').length;
  return `<div class="card import ${objeveni('pop-vypis')}"><div class="between"><h2>Výpis z banky – platby za rok ${r}</h2><button class="link" data-act="vypis-zavrit">zavřít</button></div>
    <p class="hlaska" style="margin-top:10px"><b>Napojení na banku${jeCeskaSporitelna() ? ' (Česká spořitelna /0800)' : ''}:</b> příchozí platby se párují automaticky podle <b>variabilního symbolu${vsDruh() === 'cp' ? ' = čísla popisného</b> nemovitosti v obci' : '</b>'}. Aktuálně lze načítat výpisy CSV / Excel (např. z George / Business24); párovací rozhraní je připravené i pro budoucí přímé online stahování pohybů přes bankovní API.</p>
    <p class="muted" style="margin-top:6px">Načtěte výpis z internetového bankovnictví ve formátu CSV (nebo tabulku Excel), případně řádky zkopírujte a vložte sem. Příchozí platby se zapíšou až po vašem potvrzení. Výpis zůstává jen v tomto počítači.</p>
    <textarea id="vyp-text" data-rr style="min-height:100px;font-family:Consolas,monospace;font-size:13px" placeholder="Datum;Částka;Variabilní symbol;Název protiúčtu;Zpráva pro příjemce&#10;15.03.2026;1200,00;12;Jan Novák;poplatky">${esc(im.text)}</textarea>
    <div class="row" style="align-items:center;margin-top:8px">
      <label style="flex:none;margin:0">Načíst ze souboru<input type="file" id="vyp-soubor" accept=".csv,.txt,.xlsx,.xls,.ods" style="margin-top:4px"></label>
      ${im.hlaska ? `<span class="muted">${esc(im.hlaska)}</span>` : ''}</div>
    ${sloupcu ? `
    <h2 style="margin-top:20px">Co je ve kterém sloupci</h2>
    <div class="row" style="flex-wrap:wrap">${im.mapa.map((m, i) => `<label style="max-width:170px">${i + 1}. sloupec${ukazka[i] ? ` <span class="muted">(${esc(String(ukazka[i]).slice(0, 14))})</span>` : ''}<select data-act-change="vyp-mapa" data-i="${i}" data-rr>${Object.entries(VYP_SLOUPCE).map(([k, v]) => `<option value="${k}" ${m === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>`).join('')}</div>
    ${chybi ? '<p class="hlaska">Výpis se nepodařilo rozpoznat. Vyberte, ve kterém sloupci je datum a ve kterém částka.</p>' : `
    <h2 style="margin-top:20px">Příchozí platby (${radky.length})</h2>
    ${radky.length ? `<div style="max-height:420px;overflow:auto"><table id="vyp-tabulka"><tr><th></th><th>Datum</th><th class="num">Částka</th><th>VS</th><th>Od koho, zpráva</th><th>Zapíše se</th></tr>
      ${radky.map((x) => `<tr><td>${x.stav === 'ok' ? `<input type="checkbox" data-act-change="vyp-vyber" data-k="${esc(x.k)}" data-rr ${x.vybrano ? 'checked' : ''} aria-label="Zapsat platbu">` : ''}</td>
        <td>${fmt(x.datum)}${x.jinyRok && x.stav !== 'zapsano' ? ` <span class="tag warn" title="Datum platby je z jiného roku, než za který ji zapisujete">rok ${esc(x.datum.slice(0, 4))}</span>` : ''}</td><td class="num">${kc(x.castka)}</td><td>${esc(x.vs) || '—'}</td><td>${esc(x.text.slice(0, 90))}</td><td>${prirazeni(x)}</td></tr>`).join('')}</table></div>` : '<p class="muted">Ve výpisu nejsou žádné příchozí platby.</p>'}
    <p style="margin-top:14px"><button class="btn primary" data-act="vypis-zapsat" ${kZapsani.length ? '' : 'disabled'}>Zapsat ${kolik(kZapsani.length, 'platbu', 'platby', 'plateb')} (${kc(kZapsani.reduce((s, x) => s + x.castka - x.zbytek, 0))})</button>
      <span class="muted" style="margin-left:10px">${[vydaju ? `${kolik(vydaju, 'výdaj přeskočen', 'výdaje přeskočeny', 'výdajů přeskočeno')}` : '', necitelnych ? `${kolik(necitelnych, 'řádek', 'řádky', 'řádků')} bez data nebo částky` : '', celkemPreplatku > 0 ? `přeplatky ${kc(celkemPreplatku)} (zapíšou se do poznámky)` : '', pocetPlnychPreplatku ? `${kolik(pocetPlnychPreplatku, 'již zaplacená platba', 'již zaplacené platby', 'již zaplacených plateb')}` : ''].filter(Boolean).join(', ')}</span></p>
    <p class="muted">Platba se rozdělí mezi poplatníky se stejným variabilním symbolem, nejdřív na odpady, pak na psy. ${vsDruh() === 'cp' ? 'Výchozí symbol je číslo popisné z adresy v obci' : `Výchozí symbol: ${VS_DRUHY[vsDruh()]}`}, u poplatníka ho jde změnit. Stejný pohyb se podruhé nezapíše. Platby s datem z jiného roku než ${r} nejsou zaškrtnuté; zaškrtněte je, jen pokud patří k roku ${r}.</p>`}` : ''}
  </div>`;
}

Object.assign(akce, {
  'vypis-otevrit': () => { view.vypis = view.vypis ? null : { text: '', rucne: {}, vyber: {} }; view.imp = null; view.popPanel = ''; view.vypisHotovo = ''; },
  'vypis-zavrit': () => { view.vypis = null; },
  'vypis-zapsat': () => {
    const radky = vypRadky().radky.filter((x) => x.stav === 'ok' && x.vybrano);
    const { plateb, celkem, preplatku } = zapisSparovanePlatby(radky, view.rok);
    view.vypis = null;
    view.vypisHotovo = `Z výpisu ${tvar(plateb, 'zapsána', 'zapsány', 'zapsáno')} ${kolik(plateb, 'platba', 'platby', 'plateb')} za rok ${view.rok}, celkem ${kc(celkem)}.${preplatku > 0 ? ` Přeplatek ${kc(preplatku)} uložen do poznámky platby.` : ''}`;
    ulozit();
  },
  'pop-platebni': (d) => {
    const p = db.poplatky.poplatnici.find((q) => q.id === view.pid);
    const skupiny = d.vse ? domacnosti().filter((lide) => lide.some((q) => predpis(q, view.rok).celkem > zaplaceno(q, view.rok))) : [domacnost(p)];
    if (!skupiny.length) { alert(`Za rok ${view.rok} nikdo nic nedluží.`); return false; }
    otevritDokument({ nazev: d.vse ? `Platebni-udaje-${view.rok}` : `Platebni-udaje-${view.rok}-${vsPoplatnika(p) || 'poplatnik'}`, sablona: 'platebni', vytvor: ((r) => () => dokumentPlatebniUdaje(skupiny, r))(view.rok), pozn: 'Obsahuje osobní údaje, předává se jen poplatníkovi. Na web ani úřední desku nepatří.' });
  },
});

document.addEventListener('input', (e) => { if (e.target.id === 'vyp-text' && view.vypis) view.vypis.text = e.target.value; });
document.addEventListener('paste', (e) => { if (e.target.id === 'vyp-text') setTimeout(() => { if (view.vypis) { view.vypis.text = $('#vyp-text').value; view.vypis.mapa = null; render(); } }, 0); });
// zmeny ve formulari vypisu; prekresleni zaridi spolecna obsluha poli s data-rr
document.addEventListener('change', async (e) => {
  const im = view.vypis, d = e.target.dataset;
  if (!im || !d) return;
  if (e.target.id === 'vyp-text') { im.text = e.target.value; im.mapa = null; }
  if (d.actChange === 'vyp-mapa') im.mapa[+d.i] = e.target.value;
  if (d.actChange === 'vyp-vyber') im.vyber[d.k] = e.target.checked;
  if (d.actChange === 'vyp-rucne') im.rucne[d.k] = e.target.value;
  if (e.target.id === 'vyp-soubor' && e.target.files[0]) {
    const f = e.target.files[0];
    im.hlaska = 'Načítám soubor…'; render();
    try { im.text = await souborNaText(f); im.hlaska = `Načteno ze souboru ${f.name}.`; } catch (err) { im.hlaska = `Soubor se nepodařilo načíst: ${err.message}`; }
    im.mapa = null; render();
  }
}, true);
