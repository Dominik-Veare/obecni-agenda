// Hledani pres celou aplikaci. Pole je v levem panelu; vysledky se ukazuji misto obsahu zalozky.
// Dalsi modul se prihlasi do ZDROJE_HLEDANI funkci vracejici polozky { oblast, text, popis, dalsi, odkaz: { act, ... } }:
// text a popis se ukazuji, dalsi se jen prohledava; odkaz je akce, ktera polozku otevre.
const ZDROJE_HLEDANI = [];
const HLEDANI_NEJVIC = 12;   // polozek jedne oblasti, nez se zbytek sbali

const kratce = (t, n = 140) => { const s = String(t || '').replace(/\s+/g, ' ').trim(); return s.length > n ? `${s.slice(0, n)}…` : s; };

ZDROJE_HLEDANI.push(() => db.zasedani.map((z) => ({ oblast: 'Zasedání', text: `Zasedání č. ${z.cislo}/${rok(z.datum)}`, popis: [fmt(z.datum), z.misto, z.body.map((b) => b.nazev).join(', ')].filter(Boolean).join(' · '),
  dalsi: z.body.map((b) => `${b.rozprava || ''} ${b.podklady || ''}`).join(' '), odkaz: { act: 'otevrit', id: z.id } })));
ZDROJE_HLEDANI.push(() => vsechnaUsneseni().map((u) => ({ oblast: 'Usnesení a úkoly', text: `Usnesení č. ${u.cislo} (${fmt(u.z.datum)})`, popis: [u.b.navrh, u.b.ukol ? `Úkol: ${u.b.ukol}${u.b.ukolKomu ? `, ${u.b.ukolKomu}` : ''}` : ''].filter(Boolean).join(' · '),
  dalsi: `${u.b.nadpis || ''} ${u.b.text || ''}`, odkaz: { act: 'otevrit', id: u.z.id, cil: u.b.id } })));
ZDROJE_HLEDANI.push(() => db.terminy.map((t) => ({ oblast: 'Termíny a kalendář', text: t.nazev || 'Termín', popis: [fmt(t.datum), t.hotovo ? 'hotovo' : '', t.popis].filter(Boolean).join(' · '),
  odkaz: t.datum ? { act: 'kal-ukaz', den: t.datum, key: 't:' + t.id } : { act: 'kal-rezim', tab: 'kalendar', r: 'seznam' } })));
ZDROJE_HLEDANI.push(() => db.udalosti.map((e) => ({ oblast: 'Termíny a kalendář', text: e.nazev || 'Událost', popis: [fmt(e.datum), e.popis].filter(Boolean).join(' · '), odkaz: { act: 'kal-ukaz', den: e.datum || dnes(), key: 'e:' + e.id } })));
ZDROJE_HLEDANI.push(() => db.poplatky.poplatnici.map((p) => ({ oblast: 'Poplatníci', text: p.jmeno || 'bez jména', popis: [p.adresa, p.poznamka].filter(Boolean).join(' · '), dalsi: `vs ${vsPoplatnika(p)}`, odkaz: { act: 'pop-vybrat', tab: 'poplatky', id: p.id } })));
ZDROJE_HLEDANI.push(() => db.posta.zaznamy.map((z) => ({ oblast: 'Spisy', text: `č. j. ${cisloJednaci(z)}: ${z.vec || 'bez popisu'}`, popis: [fmt(z.datum), z.odesilatel || z.adresat, z.zruseno ? 'zrušeno' : z.vyrizeno ? 'vyřízeno' : ''].filter(Boolean).join(' · '), spis: z,
  dalsi: `${z.poznamka || ''} ${z.cjOdesilatele || ''} ${z.dokumenty.map((d) => `${d.popis || ''} ${d.kdo || ''} ${d.text || ''} ${(d.soubory || []).join(' ')}`).join(' ')}`, odkaz: { act: 'posta-otevrit', id: z.id } })));
ZDROJE_HLEDANI.push(() => db.deska.zaznamy.map((z) => ({ oblast: 'Úřední deska', text: deskaNazev(z), popis: [z.vyveseno ? `vyvěšeno ${fmt(z.vyveseno)}` : '', z.sejmuto ? `sejmuto ${fmt(z.sejmuto)}` : '', z.poznamka].filter(Boolean).join(' · '), odkaz: { act: 'deska-otevrit', id: z.id } })));
ZDROJE_HLEDANI.push(() => db.smlouvy.zaznamy.map((s) => ({ oblast: 'Smlouvy a majetek', text: `Smlouva ${s.cislo || ''}: ${smlNazev(s)}`.replace(' :', ':'), popis: [s.strana, s.predmet, s.ukonceno ? 'ukončená' : ''].filter(Boolean).join(' · '), dalsi: s.poznamka, odkaz: { act: 'sml-otevrit', id: s.id } })));
ZDROJE_HLEDANI.push(() => db.majetek.zaznamy.map((m) => ({ oblast: 'Smlouvy a majetek', text: `Majetek: ${m.nazev || m.druh || 'bez názvu'}`, popis: [m.parcela ? `parc. č. ${m.parcela}` : '', m.ku ? `k. ú. ${m.ku}` : '', m.vyuziti].filter(Boolean).join(' · '), dalsi: `${m.poznamka || ''} ${m.lv || ''}`,
  odkaz: { act: 'hledani-majetek', id: m.id } })));
ZDROJE_HLEDANI.push(() => db.rozpocet.opatreni.map((o) => ({ oblast: 'Rozpočet', text: rozNazev(o), popis: o.popis, dalsi: (o.polozky || []).map((x) => `${x.pol || ''} ${x.text || ''}`).join(' '), odkaz: { act: 'roz-otevrit', id: o.id } })));
ZDROJE_HLEDANI.push(() => db.projekty.map((p) => ({ oblast: 'Projekty', text: p.nazev || 'Projekt', popis: [p.misto, p.popis].filter(Boolean).join(' · '), dalsi: (p.zapisky || []).map((x) => x.text || '').join(' '), odkaz: { act: 'prj-otevrit', id: p.id } })));
ZDROJE_HLEDANI.push(() => Object.keys(NAVODY).map((k) => [k, navodUpraveny(k)]).map(([k, n]) => ({ oblast: 'Právní opora', text: n.nazev, popis: n.oCoJde, dalsi: Object.values(n).flat(Infinity).filter((x) => typeof x === 'string').join(' '), odkaz: { act: 'navod', k } })));
ZDROJE_HLEDANI.push(() => (db.zastupitele || []).map((c) => ({ oblast: 'Zastupitelstvo', text: c.jmeno || 'bez jména', popis: [c.funkce, c.email, c.telefon].filter(Boolean).join(' · '), dalsi: `${c.email || ''} ${c.telefon || ''}`, odkaz: { act: 'nast-zastupitelstvo' } })));

function hledej(dotaz) {
  const slova = bezDiakritiky(dotaz).split(/\s+/).filter(Boolean);
  if (!slova.length) return [];
  const nalezene = [];
  for (const zdroj of ZDROJE_HLEDANI) {
    let polozky = [];
    try { polozky = zdroj(); } catch (e) { /* zdroj bez dat (starsi data) hledani nezastavi */ }
    for (const p of polozky) {
      const kde = bezDiakritiky(`${p.text} ${p.popis || ''} ${p.dalsi || ''}`);
      if (slova.every((s, i) => kde.includes(s) || (p.spis && slovoVPriloze(p.spis, i, dotaz)))) {
        const { spis, ...polozka } = p;
        nalezene.push(spis ? { ...polozka, ukazka: ukazkaZPriloh(spis, dotaz, kde, slova) } : p);
      }
    }
  }
  return nalezene;
}

// nalezena slova se v textu zvyrazni (porovnava se bez diakritiky a velikosti pismen)
function zvyrazni(text, dotaz) {
  const t = String(text || '');
  // jednotlive znaky se porovnavaji po jednom, aby pozice v textu sedely
  const plochy = [...t].map((c) => (c.trim() ? c.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase() : ' ')).join('');
  const useky = [];
  for (const s of bezDiakritiky(dotaz).split(/\s+/).filter(Boolean)) for (let i = plochy.indexOf(s); i >= 0; i = plochy.indexOf(s, i + s.length)) useky.push([i, i + s.length]);
  if (!useky.length || plochy.length !== t.length) return esc(t);
  useky.sort((a, b) => a[0] - b[0]);
  let html = '', od = 0;
  for (const [a, b] of useky) { if (a < od) continue; html += `${esc(t.slice(od, a))}<mark>${esc(t.slice(a, b))}</mark>`; od = b; }
  return html + esc(t.slice(od));
}

function vHledani() {
  const dotaz = view.hledat.trim();
  const nalezene = hledej(dotaz);
  const oblasti = [...new Set(nalezene.map((p) => p.oblast))];
  const karty = oblasti.map((o) => {
    const vse = nalezene.filter((p) => p.oblast === o), cele = view.hledatVse === o, ukazat = cele ? vse : vse.slice(0, HLEDANI_NEJVIC);
    return `<div class="card"><h2>${esc(o)} <span class="muted">(${vse.length})</span></h2><ul class="list hledani">${ukazat.map((p) => `<li><span><a href="#" data-act="hledani-jdi" data-cil="${esc(JSON.stringify(p.odkaz))}">${zvyrazni(kratce(p.text, 110), dotaz)}</a>
      ${p.popis ? `<br><span class="muted">${zvyrazni(kratce(p.popis), dotaz)}</span>` : ''}${p.ukazka || ''}</span></li>`).join('')}</ul>
      ${vse.length > ukazat.length ? `<p style="margin:10px 0 0"><button class="link" data-act="hledani-vse" data-o="${esc(o)}">zobrazit všech ${vse.length}</button></p>` : ''}</div>`;
  }).join('');
  return `<div class="between"><h1>Hledání <span class="rok">${esc(kratce(dotaz, 40))}</span></h1><button class="btn" data-act="hledani-zavrit">Zavřít hledání</button></div>
    ${dotaz.length < 2 ? '<p class="muted" style="margin-top:18px">Napište aspoň dva znaky.</p>' : karty || '<p class="muted" style="margin-top:18px" id="hledani-nic">Nic nenalezeno. Hledá se v zasedáních, usneseních, zastupitelstvu, termínech, poplatnících, spisech, slavnostních listech, úřední desce, smlouvách, rozpočtu, odměnách, projektech a právní opoře; na diakritice a velikosti písmen nezáleží.</p>'}`;
}

Object.assign(akce, {
  'hledani-jdi': (d) => {
    const { act, tab, ...udaje } = JSON.parse(d.cil);
    // akce, ktere jen neco oznaci (poplatnik), potrebuji nejdriv prepnout zalozku
    view = tab ? { tab } : { tab: view.tab };
    const vysledek = akce[act](udaje);
    // polozka, ke ktere se stranka sama posune (usneseni, karta smlouvy), si posun urci sama
    return vysledek === undefined && !view.cil && !view.cilKarta ? 'nahoru' : vysledek;
  },
  'hledani-majetek': (d) => { view = { tab: 'smlouvy', sv: 'majetek', mid: d.id, cilKarta: 'maj-' + d.id }; },
  'nast-zastupitelstvo': () => { view = { tab: 'obec', nastSekce: 'obec' }; },
  'hledani-vse': (d) => { view.hledatVse = d.o; },
  'hledani-zavrit': () => { delete view.hledat; delete view.hledatVse; setTimeout(hledaniVratStranku, 0); },
});
// Stranka, ze ktere hledani zacalo, se po jeho zavreni vrati tam, kde byla (posun, rozepsana pole bez vazby na data).
let hledaniPred = null;
function hledaniVratStranku() {
  if (hledaniPred && !view.hledat && !view.dokument && hledaniPred.tab === view.tab) { vratPole(hledaniPred.pole); $('#scroll').scrollTop = hledaniPred.posun; }
  hledaniPred = null;
}

// psani do pole hleda hned; Esc hledani zavre, Ctrl+K do pole skoci
document.addEventListener('input', (e) => { if (e.target.id === 'hledat' && db) { if (!view.hledat && !view.dokument && e.target.value) hledaniPred = snimekPohledu(); view.hledat = e.target.value; delete view.hledatVse; delete view.dokument; hledejVPrilohach(e.target.value); render(); $('#scroll').scrollTop = 0; } });
document.addEventListener('keydown', (e) => {
  const pole = $('#hledat');
  if (e.key === 'Escape' && (document.activeElement === pole || view.hledat) && db) { delete view.hledat; pole.blur(); render(); hledaniVratStranku(); }
  else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); pole.focus(); pole.select(); }
});
