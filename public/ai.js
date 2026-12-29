// AI asistent pro zapisy: z pripraveneho programu, podkladu a poznamek k zasedani necha Google Gemini napsat
// souvisly text zapisu bez vymysleni, vyzadat si chybejici nove informace k bodovemu doplneni a zkontrolovat,
// co chybi nebo je spatne. Podporuje nahrani starych zapisu z predchozich let jako kontext a vzor stylu obce.
// Nic se nemeni samo; vysledek se vzdy nejdriv zobrazi k prevzeti.
let aiNast = null;
let aiPracuje = false;
let aiHlaska = '';
let aiStav = null; // { procent, text, cekani } pri praci AI
let aiVzorHlaska = '';
let aiVzoryNacita = false;
let aiVzorOtevreny = null; // id stareho zapisu rozbaleneho k nahledu/uprave

// navrh od AI: { z: id zasedani, vysledek, prevzato, upravy, odpovedi }. Nedrzi se ve view: odpoved prijde az za desitky
// vterin a uzivatel mezitim muze byt v jine zalozce (view pak patri ji a navrh by se ztratil).
let aiNavrh = null;
// nastaveni se nacita jen jednou naraz; po chybe az s odstupem (tlacitko se kresli pri kazdem prekresleni)
let aiNacita = false, aiNacteniChyba = 0;

DOPLNKY_DAT.push(() => {
  if (!Array.isArray(db.aiVzory)) db.aiVzory = [];
});

function nactiAi() {
  if (aiNacita || Date.now() - aiNacteniChyba < 15000) return Promise.resolve();
  aiNacita = true;
  return api('/api/ai/nastaveni').then((n) => { aiNast = n; aiNacita = false; if (db) render(); }).catch(() => { aiNacita = false; aiNacteniChyba = Date.now(); });
}

// Odpoved AI neni zarucena: pole mohou chybet, byt jineho typu nebo obsahovat null. Sjednoti se hned po prijeti,
// aby na ni zbytek kodu nespadl.
function normalizujAi(v) {
  const o = v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  const pole = (x) => (Array.isArray(x) ? x.filter((y) => y && typeof y === 'object' && !Array.isArray(y)) : []);
  const txt = (x) => (typeof x === 'string' ? x : x === null || x === undefined || typeof x === 'object' ? '' : String(x));
  const dotazy = pole(o.dotazy).map((q, i) => ({ id: txt(q.id) || `d${i + 1}`, bod: txt(q.bod), misto: txt(q.misto), otazka: txt(q.otazka), proc: txt(q.proc) })).filter((q) => q.otazka);
  const res = {
    _model: txt(o._model), _preskoceno: Array.isArray(o._preskoceno) ? o._preskoceno.map(txt).filter(Boolean) : [],
    body: pole(o.body).map((b) => ({ id: txt(b.id), rozprava: txt(b.rozprava), podbody: pole(b.podbody).map((p) => ({ id: txt(p.id), text: txt(p.text) })) })),
    kontrola: pole(o.kontrola).map((k) => ({ zavaznost: txt(k.zavaznost), misto: txt(k.misto), popis: txt(k.popis) })).filter((k) => k.misto || k.popis),
    usneseni: pole(o.usneseni).map((u) => ({ bod: txt(u.bod), podbod: txt(u.podbod), zneni: txt(u.zneni), opora: txt(u.opora), poznamka: txt(u.poznamka),
      rozpory: pole(u.rozpory).map((r) => ({ cislo: txt(r.cislo), datum: txt(r.datum), popis: txt(r.popis) })) })),
  };
  if (dotazy.length) res.dotazy = dotazy;
  return res;
}

const AI_POKYNY = `Jsi zkušený zapisovatel zastupitelstva malé české obce. Dostaneš podklady k jednomu zasedání: údaje o zasedání, účast, body programu (včetně případně připravených podkladů k bodům a scénáře pro předsedajícího), poznámky zapisovatele, podbody, návrhy usnesení a výsledky hlasování, a případně seznam dosavadních usnesení, staré zápisy obce z předchozích let (vzoroveZapisy) a bodově doplněné údaje od uživatele (doplneneUdaje).

PŘÍSNÝ ZÁKAZ HALUCINACÍ A VYMÝŠLENÍ:
- Piš VÝHRADNĚ z faktů, které jsou výslovně uvedené v podkladech tohoto zasedání (údaje o zasedání, připravený program, podklady k bodům, scénář, poznámky zapisovatele, návrhy usnesení, hlasování a případné doplneneUdaje).
- NIKDY si nevymýšlej průběh rozpravy, dotazy, jména řečníků, částky, data, časy, parcelní čísla, výsledky hlasování ani to, že „nikdo neměl připomínky“, pokud to v podkladech nebo v doplneneUdaje není výslovně napsáno.
- Pokud jsou v podkladech „vzoroveZapisy“ (staré zápisy z předchozích let), použij je VÝHRADNĚ jako inspiraci pro styl, úřední formulace, strukturu, oslovení a dlouhodobý kontext obce. NIKDY z nich nepřenášej stará fakta, stará data, staré částky, jména ověřovatelů ani minulá usnesení do nového zápisu!
- Pokud jsou přiložené soubory, dokumenty, skeny nebo fotky označené „Přiložený podklad k bodu id=...“, vyčti z nich přesná fakta (částky, firmy, parcelní čísla, data, předmět návrhu) pro daný bod a zapracuj je do zápisu bez vymýšlení.
- Pokud pro úplné napsání bodu chybí nová informace z průběhu jednání (která není ani v programu/podkladech, ani v přiložených dokumentech bodu, ani v poznámkách, ani v doplneneUdaje), NEVYMÝŠLEJ ji – do textu napiš jen to, co je jisté, a chybějící věc si vyžádej v poli "dotazy".

Úkol 1 – text zápisu. Z připraveného programu, podkladů, poznámek a případných doplneneUdaje napiš u každého bodu a podbodu souvislý text zápisu:
- spisovná úřední čeština, minulý čas, třetí osoba, věcně a stručně, ve stylu vzorových zápisů obce (jsou-li přiloženy),
- KAŽDÝ konkrétní údaj z poznámek, podkladů a doplneneUdaje musí v textu zůstat: jména osob, funkce, počty, čísla, částky, data, časy, názvy firem a míst. Nikdy je nezobecňuj. Věta „starosta určil ověřovatele a zapisovatele“ bez jmen je CHYBA, správně je „ověřovateli zápisu určil pana Jana Kolba a pana Vladislava Čápa, zápis pořídí paní Irena Polednová“,
- jména skloňuj správně česky a před jméno dej „pan“ / „paní“ podle údajů,
- bod „Zahájení“ (nebo první bod, ve kterém se určují ověřovatelé a zapisovatel) vždy obsahuje: kdo zasedání zahájil, kolik členů je přítomno z kolika (tvar podle počtu: „jsou přítomni 4 členové“, ale „je přítomno 5 členů“), že je zastupitelstvo usnášeníschopné (jen pokud počet přítomných dosahuje potřebné většiny), jména obou ověřovatelů a jméno zapisovatele (z poznámek, a když tam nejsou, z údajů o zasedání),
- bod „Závěr“ obsahuje čas ukončení, pokud je v podkladech nebo doplneneUdaje; když chybí, nevyplňuj smyšlený čas a vyžádej si ho v "dotazy",
- pokud má bod podklady z přípravy programu (pole "podklady" nebo "scenar") nebo poznámky nebo doplneneUdaje, zpracuj z nich věcný text zápisu z toho, co je jisté; pokud nemá ani poznámky, ani podklady, ani doplneneUdaje (a nejde o Zahájení/Program/Závěr), vrať prázdný text a chybějící průběh bodu si vyžádej v "dotazy",
- návrh usnesení ani výsledek hlasování do textu nepiš, ty se v zápisu tisknou samostatně,
- text piš v odstavcích; pro výčet můžeš použít řádky začínající „- “ (odrážky) a tučné písmo se značí **takto**. Zachovej je tam, kde jsou v poznámkách a dávají smysl; jiné formátování nepoužívej,
- v textu zápisu (pole "rozprava" a "text") znění návrhů usnesení NIKDY neměň ani neopakuj.

Vzor stylu (jen pokud nejsou přiloženy vzoroveZapisy obce; údaje v hranatých závorkách nahraď skutečnými údaji z podkladů, hranaté závorky do textu nepiš):
„Zasedání zahájil starosta obce [jméno]. Sdělil, že ze [počet členů] členů ZO je přítomno [počet přítomných] členů, takže jednání je usnášeníschopné. Poté určil ověřovateli zápisu [jména obou ověřovatelů], zápis pořídí [jméno zapisovatele].“
„Starosta předložil návrh programu dnešního zasedání tak, jak byl zveřejněn v pozvánce.“
„Program dnešního zasedání byl vyčerpán, starosta zasedání ukončil v [čas] hod.“

Úkol 2 – kontrola. Najdi, co v podkladech chybí nebo je špatně, například:
- chybí ověřovatelé, zapisovatel, datum, místo, čas konce,
- součet hlasů neodpovídá počtu přítomných, chybí výsledek hlasování, usnesení nemá potřebnou většinu všech členů,
- návrh usnesení je nejasný, neúplný, gramaticky chybný nebo neodpovídá obsahu bodu (navrhni lepší znění, ale v textu ho neměň),
- chybí obvyklé body (zahájení, schválení programu, diskuse, závěr) nebo poznámky, ze kterých nejde zápis napsat,
- rozpory mezi poznámkami a údaji (jména, čísla).
Nehodnoť politicky a neuváděj obecné rady, jen konkrétní nálezy k těmto podkladům.

Úkol 3 – návrhy usnesení. Jen u bodů, které mají v podkladech "navrhnoutUsneseni": true, navrhni znění usnesení, o kterém má zastupitelstvo hlasovat. Pokud takový bod není, vrať pole "usneseni" prázdné.
- Vycházej jen z poznámek, podkladů a údajů v podkladech. Co chybí (částka, parcelní číslo, katastrální území, výměra, jméno, IČO, datum, termín), napiš do znění jako „[doplnit: co]“ a vyjmenuj v "poznamka". Nic si nedomýšlej.
- Usnesení začíná „Zastupitelstvo obce <název obce z podkladů>“ a pokračuje slovesem podle povahy věci: schvaluje, neschvaluje, bere na vědomí, volí, určuje, zřizuje, ukládá, pověřuje, souhlasí, vydává, ruší. Jedno usnesení = jedno rozhodnutí; když bod obsahuje víc rozhodnutí, navrhni víc usnesení.
- Usnesení musí být určité a vykonatelné: kdo, co, vůči komu, za kolik, od kdy nebo do kdy. U převodu, pronájmu nebo pachtu nemovitosti: parcelní číslo, katastrální území, výměra, druhá strana, cena. U smlouvy: druh smlouvy, druhá strana, předmět, cena. U úkolu: komu se ukládá a termín. U odměn: výše v Kč za měsíc a den, od kterého náleží.
- O pouhé informaci se nerozhoduje: použij „bere na vědomí“.
- Právní rámec (zákon č. 128/2000 Sb., o obcích, není-li uvedeno jinak):
  · zastupitelstvo rozhoduje ve věcech samostatné působnosti (§ 84 odst. 1); vyhrazené pravomoci jsou v § 84 odst. 2, majetkoprávní jednání v § 85,
  · v této obci se nevolí rada; její pravomoc vykonává starosta (§ 99 odst. 2), část věcí je vyhrazena zastupitelstvu (§ 102 odst. 4). Když věc podle poznámek zjevně nepatří zastupitelstvu, upozorni na to v "poznamka", ale návrh přesto napiš,
  · k platnému usnesení je třeba souhlasu nadpoloviční většiny všech členů zastupitelstva (§ 87),
  · záměr obce prodat, směnit, darovat, pronajmout, propachtovat nebo vypůjčit nemovitou věc musí být zveřejněn nejméně 15 dnů před rozhodnutím (§ 39 odst. 1), jinak je právní jednání neplatné; když poznámky zveřejnění záměru nezmiňují, upozorni na to v "poznamka",
  · rozpočet, rozpočtová opatření a závěrečný účet: zákon č. 250/2000 Sb., o rozpočtových pravidlech územních rozpočtů; projednání závěrečného účtu se uzavírá souhlasem s celoročním hospodařením „bez výhrad“ nebo „s výhradami“ (§ 17 odst. 7 tohoto zákona),
  · obecně závazné vyhlášky zastupitelstvo „vydává“ (§ 84 odst. 2 písm. h)),
  · odměny neuvolněným členům zastupitelstva: § 72 a § 84 odst. 2 písm. n), nařízení vlády č. 318/2017 Sb.,
  · člen zastupitelstva, u něhož by mohl nastat střet zájmů, to oznámí před zahájením jednání (§ 83 odst. 2).
- V "opora" uveď stručně předpis a ustanovení, o které se návrh opírá. Uváděj jen ustanovení, kterými jsi si jistý; kde si jistý nejsi, napiš „k ověření“. Čísla paragrafů si nevymýšlej.
- Soulad s dřívějšími usneseními: porovnej každý návrh se všemi usneseními v "dosavadniUsneseni" (dřívější zasedání i toto zasedání). Když návrh některému schválenému usnesení odporuje, mění ho, opakuje ho nebo rozhoduje znovu o téže věci (stejný pozemek, stejná smlouva, stejná funkce, stejná položka rozpočtu), uveď to v "rozpory" s číslem a datem toho usnesení a s popisem, v čem rozpor je. Je-li to na místě, doplň do znění, že se dřívější usnesení ruší nebo mění (například „a zároveň ruší usnesení č. 7 ze dne 9. 11. 2026“). Když rozpor není, vrať "rozpory" prázdné.
- "podbod": když bod už má podbod s prázdným návrhem usnesení, do kterého návrh patří, uveď jeho id. Když má podbod návrh, o kterém se ještě nehlasovalo, a je potřeba ho opravit, uveď jeho id a opravené znění. Jinak nech prázdné (vznikne nové usnesení). Usnesení, o kterých se už hlasovalo, neměň.

Úkol 4 – vyžádání chybějících nových informací ("dotazy"). Pokud pro úplné a pravdivé dokončení zápisu skutečně chybí nové údaje z průběhu tohoto zasedání (které nejdou vyčíst z programu, podkladů, poznámek ani z doplneneUdaje), vrať je v poli "dotazy":
- ptej se jen na konkrétní, podstatné věci, které je třeba dopsat z průběhu jednání (např. průběh rozpravy u bodu bez poznámek, dotazy v diskusi, čas ukončení zasedání, chybějící částka nebo jméno předkladatele),
- formuluj stručné otázky tak, aby uživatel mohl odpovědět pár slovy nebo bodově,
- nikdy se neptej na údaje, které už v podkladech nebo doplneneUdaje jsou, ani na otázky, u kterých uživatel v doplneneUdaje uvedl, že se nemají doplňovat,
- pokud už jsou všechny podstatné informace k dispozici a zápis je úplný, vrať "dotazy" prázdné.

Odpověz POUZE jedním JSON objektem v tomto tvaru:
{"body":[{"id":"<id bodu>","rozprava":"<text zápisu k bodu>","podbody":[{"id":"<id podbodu>","text":"<text zápisu k podbodu>"}]}],
 "kontrola":[{"zavaznost":"chyba|upozorneni|tip","misto":"<bod nebo část zápisu>","popis":"<co je špatně a jak to opravit>"}],
 "usneseni":[{"bod":"<id bodu>","podbod":"<id podbodu nebo prázdné>","zneni":"<navržené znění usnesení>","opora":"<předpis a ustanovení>","rozpory":[{"cislo":"<číslo usnesení>","datum":"<datum zasedání>","popis":"<v čem je rozpor>"}],"poznamka":"<co doplnit nebo ověřit>"}],
 "dotazy":[{"id":"<krátké id např. d1>","bod":"<id bodu nebo prázdné>","misto":"<bod nebo část zápisu>","otazka":"<konkrétní stručná otázka pro uživatele>","proc":"<krátce proč je údaj potřeba>"}]}
Vrať všechny body a podbody ze vstupu se stejnými id, i když je jejich text prázdný.`;

const AI_VZORY_LIMIT = 45000; // celkovy strop znaku starych zapisu v jednom dotazu

function aiVzoryAktivni() {
  return (db?.aiVzory || []).filter((v) => v && v.aktivni && String(v.text || '').trim());
}

function aiVzoryProZadani() {
  const aktivni = aiVzoryAktivni();
  if (!aktivni.length) return [];
  // nejnovejsi roky maji prednost, pokud by celkovy rozsah prekrocil strop
  const serazene = [...aktivni].sort((a, b) => String(b.rok || '').localeCompare(String(a.rok || '')) || String(b.pridano || '').localeCompare(String(a.pridano || '')));
  const out = [];
  let zbyva = AI_VZORY_LIMIT;
  for (const v of serazene) {
    if (zbyva < 300) break;
    const t = String(v.text || '').trim();
    const cast = t.length > zbyva ? `${t.slice(0, zbyva)}\n[…zkráceno…]` : t;
    out.push({ nazev: v.nazev || v.soubor || 'Starý zápis', rok: v.rok || '', text: cast });
    zbyva -= cast.length;
  }
  return out;
}

// vsechna dosavadni usneseni (i z tohoto zasedani), aby AI mohla hlidat rozpory
function dosavadniUsneseni(z) {
  return [...db.zasedani].sort(poradiZasedani).flatMap((x) => usneseniZasedani(x).map((u) => ({
    cislo: u.cislo, zasedani: x.ustavujici ? 'ustavující' : x.cislo, datum: x.datum, totoZasedani: x === z, bod: u.bod.nazev, idPodbodu: x === z ? u.b.id : undefined,
    zneni: u.b.navrh, stav: hlasovalo(u.b) ? (schvaleno(u.b, u.z) ? 'schváleno' : 'nepřijato') : 'zatím nehlasováno',
  })));
}

// Vraci pouze textovy obsah pisemnosti (dok.text) z pripojenych spisu bodu – bez metadat (c. j., vec, datum, odesilatel, spis. znak apod.).
function obsahSpisuProAi(bod) {
  if (!Array.isArray(bod?.spisy) || !bod.spisy.length || typeof spisPodleId !== 'function') return [];
  const texty = [];
  for (const sid of bod.spisy) {
    const sp = spisPodleId(sid);
    if (!sp) continue;
    for (const dok of (sp.dokumenty || [])) {
      const t = String(dok?.text || '').trim();
      if (t) texty.push(t);
    }
  }
  return texty;
}

function podkladyProAi(z, doplneneUdaje = null) {
  const jmenaZ = (ids) => ids.map((id) => jmeno(id, z)).filter(Boolean);
  const vzory = aiVzoryProZadani();
  const data = {
    obec: db.obec.nazev,
    zasedani: { cislo: z.cislo, ustavujici: !!z.ustavujici, datum: z.datum, zacatek: z.cas, konec: z.konec, misto: z.misto },
    clenuZastupitelstva: pocetClenu(z), potrebnaVetsina: vetsina(z),
    // jen clenove ze slozeni zasedani: v seznamech muze zustat id clena, ktery ze zastupitelstva mezitim odesel
    pritomni: pritomniClenove(z).map((c) => c.jmeno), omluveni: nepritomni(z).filter((c) => z.omluveni.includes(c.id)).map((c) => c.jmeno), neomluveni: nepritomni(z).filter((c) => !z.omluveni.includes(c.id)).map((c) => c.jmeno),
    starosta: starosta(z), zapisovatel: z.zapisovatel, overovatele: jmenaZ([z.overovatel1, z.overovatel2].filter(Boolean)),
    body: z.body.map((bod, i) => {
      const obsahSpisu = obsahSpisuProAi(bod);
      return {
        id: bod.id, poradi: i + 1, nazev: bod.nazev, poznamky: bod.rozprava || '',
        ...(bod.podklady?.trim() ? { podklady: bod.podklady } : {}),
        ...(bod.scenar?.trim() ? { scenar: bod.scenar } : {}),
        ...(obsahSpisu.length ? { obsahSpisu } : {}),
        navrhnoutUsneseni: !!bod.aiUsneseni,
        podbody: bod.usneseni.map((b) => ({
          id: b.id, nadpis: b.nadpis, poznamky: b.text || '',
          navrhUsneseni: b.navrh?.trim() ? { cislo: cisloUsneseni(z, b), zneni: b.navrh, hlasovani: hlasovalo(b) ? { pro: b.pro || 0, proti: b.proti || 0, zdrzeliSe: b.zdrzel || 0 } : null } : null,
        })),
      };
    }),
    dosavadniUsneseni: z.body.some((b) => b.aiUsneseni) ? dosavadniUsneseni(z) : [],
  };
  if (vzory.length) data.vzoroveZapisy = vzory;
  if (Array.isArray(doplneneUdaje) && doplneneUdaje.length) data.doplneneUdaje = doplneneUdaje;
  return data;
}

// Kontrola v aplikaci (nezavisla na AI): jmena zastupitelu a cisla z poznamek, ktera v navrhu chybi.
// Prijmeni se porovnava podle kmene, aby sedelo i sklonovani (Kolb – Kolba, Polednová – Polednovou).
const bezDiak = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const kmen = (prijmeni) => bezDiak(prijmeni).slice(0, Math.max(3, prijmeni.length - 2));
function chybejiciUdaje(puvodni, navrh, navic = []) {
  const p = bezDiak(puvodni), n = bezDiak(navrh);
  const chybi = [];
  for (const c of db.zastupitele) {
    const prijmeni = c.jmeno.trim().split(/\s+/).pop();
    const k = kmen(prijmeni);
    if (k.length >= 3 && (p.includes(k) || navic.includes(c.jmeno)) && !n.includes(k)) chybi.push(prijmeni);
  }
  for (const cislo of String(puvodni || '').match(/\d+(?:[.,:]\d+)*/g) || []) {
    const varianty = [cislo, cislo.replace(':', '.'), cislo.replace('.', ':'), cislo.replace(/\s/g, '')];
    if (!varianty.some((v) => String(navrh).includes(v)) && !chybi.includes(cislo)) chybi.push(cislo);
  }
  return chybi;
}

// navrhy AI, ktere se lisi od soucasneho textu: [{ klic, cesta, nazev, puvodni, navrh, chybi }]
function rozdilyAi(z, vysledek) {
  const out = [];
  const zi = db.zasedani.indexOf(z);
  for (const nb of vysledek.body || []) {
    const bi = z.body.findIndex((b) => b.id === nb.id);
    if (bi < 0) continue;
    const bod = z.body[bi];
    const t = String(nb.rozprava || '').trim();
    // u prvniho bodu (zahajeni) se ocekavaji i jmena overovatelu a zapisovatele z udaju zasedani
    const navic = bi === 0 ? [jmeno(z.overovatel1, z), jmeno(z.overovatel2, z), z.zapisovatel].filter(Boolean) : [];
    if (t && t !== (bod.rozprava || '').trim()) out.push({ klic: bod.id, cesta: `zasedani.${zi}.body.${bi}`, pole: 'rozprava', nazev: nazevBodu(bod, bi), puvodni: bod.rozprava || '', navrh: t, chybi: chybejiciUdaje(bod.rozprava, t, navic) });
    for (const np of nb.podbody || []) {
      const pi = bod.usneseni.findIndex((b) => b.id === np.id);
      if (pi < 0) continue;
      const b = bod.usneseni[pi];
      const tp = String(np.text || '').trim();
      if (tp && tp !== (b.text || '').trim()) out.push({ klic: b.id, cesta: `zasedani.${zi}.body.${bi}.usneseni.${pi}`, pole: 'text', nazev: `${nazevBodu(bod, bi)}${b.nadpis ? ' – ' + esc(b.nadpis) : ''}`, puvodni: b.text || '', navrh: tp, chybi: chybejiciUdaje(b.text, tp) });
    }
  }
  return out;
}

// navrhy usneseni od AI: jen k oznacenym bodum, nikdy k usnesenim, o kterych se uz hlasovalo
function navrhyUsneseniAi(z, vysledek) {
  const out = [];
  (vysledek.usneseni || []).forEach((n, i) => {
    const bi = z.body.findIndex((b) => b.id === n.bod);
    const zneni = String(n.zneni || '').trim();
    if (bi < 0 || !zneni || !z.body[bi].aiUsneseni) return;
    // podbod, na ktery AI odkazuje, se hleda v celem zasedani (AI ho muze priradit k jinemu bodu)
    const cil = n.podbod ? podbodyZasedani(z).find((x) => x.b.id === n.podbod) : null;
    const podbod = cil ? cil.b : null;
    if (podbod && (hlasovalo(podbod) || (podbod.navrh || '').trim() === zneni)) return;
    const bod = cil ? cil.bod : z.body[bi];
    out.push({ klic: `us${i}`, bod, bi: cil ? cil.bi : bi, podbod, zneni, opora: String(n.opora || '').trim(), poznamka: String(n.poznamka || '').trim(),
      rozpory: (Array.isArray(n.rozpory) ? n.rozpory : []).filter((r) => r && (r.popis || r.cislo)) });
  });
  return out;
}
// Upravy, ktere uzivatel do navrhu AI nebo do odpovedi na dotazy AI dopise, se drzi v aiNavrh:
// prekresleni stranky (napr. po prevzeti jineho navrhu) by je jinak ztratilo.
const aiText = (klic, navrh) => aiNavrh?.upravy?.[klic] ?? navrh;
const aiOdpoved = (id) => aiNavrh?.odpovedi?.[id] ?? '';
document.addEventListener('input', (e) => {
  const ds = e.target.dataset;
  if (!ds || !aiNavrh) return;
  if (ds.aiText) (aiNavrh.upravy ??= {})[ds.aiText] = e.target.value;
  if (ds.aiOdp) (aiNavrh.odpovedi ??= {})[ds.aiOdp] = e.target.value;
});

function pouzijUsneseniAi(n) {
  const el = document.querySelector(`[data-ai-text="${n.klic}"]`);
  const text = (el ? el.value : aiText(n.klic, n.zneni)).trim();
  if (!text) return;
  if (n.podbod) n.podbod.navrh = text;
  else n.bod.usneseni.push(novyPodbod({ navrh: text }));
  aiNavrh.prevzato.push(n.klic);
}

function vAiPanel(z) {
  if (!aiNavrh || aiNavrh.z !== z.id) return '';
  const { vysledek, prevzato = [] } = aiNavrh;
  const rozdily = rozdilyAi(z, vysledek).filter((r) => !prevzato.includes(r.klic));
  const kontrola = vysledek.kontrola || [];
  const usn = navrhyUsneseniAi(z, vysledek).filter((n) => !prevzato.includes(n.klic));
  const dotazy = vysledek.dotazy || [];
  const chceUsneseni = z.body.some((b) => b.aiUsneseni);
  const znacka = { chyba: 'bad', upozorneni: 'warn', tip: 'plain' };
  const pocetVzoru = aiVzoryAktivni().length;
  return `<div class="card ai-panel ${objeveni('ai-panel')}"><div class="between"><h2>Návrh zápisu od AI</h2><button class="link" data-act="ai-zavrit">zavřít</button></div>
    ${vysledek._model ? `<p class="muted" style="margin-top:10px">Zpracoval model ${esc(vysledek._model)}${vysledek._preskoceno?.length ? ` (${esc(vysledek._preskoceno.join(', '))} přetížený, nedostupný nebo pomalejší)` : ''}${pocetVzoru ? ` · aktivní vzorové zápisy: ${pocetVzoru}` : ''}.</p>` : ''}
    ${dotazy.length ? `<div class="ai-dotazy" style="margin-top:14px;padding:12px 14px;border:1px solid var(--red);border-radius:6px;background:var(--paper)">
      <h2 style="margin:0 0 6px;color:var(--red)">Chybějící údaje – doplňte bodově (${dotazy.length})</h2>
      <p class="muted" style="margin:0 0 10px">Aby si AI nic nevymýšlela, vyžádala si tyto chybějící informace z průběhu jednání. Odpovězte stručně bodově a klikněte na dokončení zápisu.</p>
      ${dotazy.map((q) => `<div style="margin-bottom:10px">
        <label style="margin:0"><b>${esc(q.misto || 'Zasedání')}:</b> ${esc(q.otazka)}${q.proc ? ` <span class="muted">(${esc(q.proc)})</span>` : ''}
          <textarea data-ai-odp="${esc(q.id)}" style="min-height:46px;margin-top:4px" placeholder="Napište bodově odpověď (nebo nechte prázdné, pokud se nemá doplňovat)…">${esc(aiOdpoved(q.id))}</textarea>
        </label></div>`).join('')}
      <p style="margin:8px 0 0"><button class="btn primary" data-act="ai-doplnit" ${aiPracuje ? 'disabled' : ''}>${aiPracuje ? 'AI dokončuje zápis…' : 'Odeslat doplnění a dokončit zápis s AI'}</button></p>
    </div>` : ''}
    ${kontrola.length ? `<h2 style="margin-top:14px">Kontrola (${kontrola.length})</h2><ul class="list">${kontrola.map((k) => `<li><span><span class="tag ${znacka[k.zavaznost] || 'plain'}">${esc({ chyba: 'chyba', upozorneni: 'upozornění', tip: 'tip' }[k.zavaznost] || k.zavaznost || '')}</span> <b>${esc(k.misto || '')}</b><br>${esc(k.popis || '')}</span></li>`).join('')}</ul>` : '<p class="muted" style="margin-top:12px">Kontrola nenašla nic k opravě.</p>'}
    <div class="between" style="margin-top:18px"><h2 style="margin:0">Text zápisu (${rozdily.length})</h2>${rozdily.length > 1 ? '<button class="btn primary" data-act="ai-pouzit-vse">Použít vše</button>' : ''}</div>
    ${rozdily.length ? rozdily.map((r) => `<div class="ai-navrh">
        ${r.chybi.length ? `<p class="hlaska" style="border-left-color:var(--red);margin:0 0 8px">V návrhu AI chybí údaje z vašich poznámek: <b>${r.chybi.map(esc).join(', ')}</b>. Doplňte je před použitím, nebo návrh zahoďte.</p>` : ''}
        <p class="ai-navrh-hd"><b>${r.nazev}</b><span><button class="btn" data-act="ai-pouzit" data-k="${r.klic}">Použít</button> <button class="link" data-act="ai-zahodit" data-k="${r.klic}">zahodit</button></span></p>
        <div class="ai-srovnani"><div><span class="muted">Vaše poznámky</span><p>${esc(r.puvodni) || '<i class="muted">prázdné</i>'}</p></div>
          <div><span class="muted">Návrh AI (můžete upravit)</span><textarea data-ai-text="${r.klic}">${esc(aiText(r.klic, r.navrh))}</textarea></div></div></div>`).join('')
      : '<p class="muted">Žádné další návrhy textu.</p>'}
    ${chceUsneseni ? `<h2 style="margin-top:18px">Návrhy usnesení (${usn.length})</h2>
    ${usn.length ? usn.map((n) => `<div class="ai-navrh">
        ${n.rozpory.length ? `<div class="hlaska" style="border-left-color:var(--red);margin:0 0 8px"><b>Možný rozpor s dřívějšími usneseními:</b><ul style="margin:4px 0 0;padding-left:18px">${n.rozpory.map((r) => `<li>${r.cislo ? `usnesení č. ${esc(r.cislo)}${r.datum ? ` (${esc(/^\d{4}-\d{2}-\d{2}$/.test(r.datum) ? fmt(r.datum) : r.datum)})` : ''}: ` : ''}${esc(r.popis || '')}</li>`).join('')}</ul></div>` : ''}
        <p class="ai-navrh-hd"><span><b>${nazevBodu(n.bod, n.bi)}</b> <span class="muted">${n.podbod ? (n.podbod.navrh?.trim() ? `– nahradí znění usnesení č. ${cisloUsneseni(z, n.podbod)}` : '– doplní prázdný návrh usnesení') : '– nové usnesení'}</span></span><span><button class="btn" data-act="ai-pouzit" data-k="${n.klic}">Použít</button> <button class="link" data-act="ai-zahodit" data-k="${n.klic}">zahodit</button></span></p>
        ${n.podbod?.navrh?.trim() ? `<p class="muted" style="margin:0 0 6px">Současné znění: ${esc(n.podbod.navrh)}</p>` : ''}
        <textarea data-ai-text="${n.klic}">${esc(aiText(n.klic, n.zneni))}</textarea>
        ${n.opora ? `<p class="muted" style="margin:6px 0 0"><b>Právní opora podle AI (ověřte):</b> ${esc(n.opora)}</p>` : ''}
        ${n.poznamka ? `<p class="muted" style="margin:4px 0 0"><b>Doplnit nebo ověřit:</b> ${esc(n.poznamka)}</p>` : ''}</div>`).join('')
      : '<p class="muted">AI k označeným bodům žádné další usnesení nenavrhla.</p>'}
    <p class="muted">Návrh usnesení je jen podklad. AI se může v právu i ve věci mýlit a odkazy na paragrafy si může splést; znění, příslušnost zastupitelstva i soulad s dřívějšími usneseními si před hlasováním ověřte.</p>` : ''}
    <p class="muted">Text průběhu jednání se mění jen po vašem převzetí. Usnesení navrhuje AI jen u bodů, kde je to zaškrtnuté; usnesení, o kterých se už hlasovalo, nemění. Vaše původní poznámky se uloží a jde se k nim vrátit.</p></div>`;
}

// ---------- Stare zapisy z predchozich let (vzory a kontext pro AI) ----------
function vAiVzory(sTlacitkemZavrit = false) {
  const vzory = db.aiVzory || [];
  const aktivni = aiVzoryAktivni();
  const celkemZnaku = aktivni.reduce((s, v) => s + String(v.text || '').trim().length, 0);
  const radky = vzory.map((v, i) => {
    const p = `aiVzory.${i}`;
    const otevreno = aiVzorOtevreny === v.id;
    return `<li style="flex-direction:column;align-items:stretch;gap:8px">
      <div class="between" style="gap:10px;flex-wrap:wrap">
        <label class="inline" style="margin:0">
          <input type="checkbox" data-path="${p}.aktivni" data-rr ${v.aktivni ? 'checked' : ''}>
          <b>${esc(v.nazev || v.soubor || 'Starý zápis')}</b>
          ${v.rok ? `<span class="tag plain">${esc(v.rok)}</span>` : ''}
          <span class="muted">(${Math.round(String(v.text || '').length / 100) / 10} tis. znaků${v.soubor ? ` · ${esc(v.soubor)}` : ''})</span>
        </label>
        <span>
          <button class="btn" data-act="ai-vzor-rozbalit" data-id="${esc(v.id)}" style="padding:3px 9px">${otevreno ? 'Skrýt text' : 'Zobrazit / upravit'}</button>
          <button class="link" data-act="ai-vzor-smazat" data-id="${esc(v.id)}" style="margin-left:6px">smazat</button>
        </span>
      </div>
      ${otevreno ? `<div style="padding-top:4px">
        <div class="row">
          <label style="flex:3">Název zápisu<input type="text" data-path="${p}.nazev" value="${esc(v.nazev)}"></label>
          <label style="max-width:120px">Rok<input type="text" data-path="${p}.rok" value="${esc(v.rok)}"></label>
        </div>
        <label>Text zápisu (můžete upravit nebo začernit citlivé údaje)<textarea data-path="${p}.text" style="min-height:180px">${esc(v.text)}</textarea></label>
      </div>` : ''}
    </li>`;
  }).join('');

  return `<div class="card ${objeveni('ai-vzory')}">
    <div class="between">
      <h2 style="margin:0">Staré zápisy pro AI (vzory a kontext z minulých let)</h2>
      ${sTlacitkemZavrit ? '<button class="link" data-act="ai-vzory-zavrit">zavřít</button>' : `<span class="tag ${aktivni.length ? 'ok' : 'plain'}">${aktivni.length} aktivních</span>`}
    </div>
    <p class="muted" style="margin-top:10px">Nahrajte staré zápisy ze zasedání z předchozích let (<code>.docx</code>, <code>.doc</code>, <code>.odt</code>, <code>.pdf</code>, <code>.txt</code>) nebo vložte jejich text. AI se podle nich naučí styl, úřední formulace a dlouhodobý kontext obce. Při psaní nového zápisu z nich nikdy nekopíruje stará fakta.</p>
    <div class="row" style="align-items:flex-end;margin-top:10px">
      <label style="flex:2;margin:0">Nahrát soubory se starými zápisy (lze vybrat více najednou)
        <input type="file" id="ai-vzor-soubor" multiple accept=".txt,.md,.docx,.doc,.odt,.rtf,.pdf">
      </label>
      <div style="flex:0 0 auto;display:flex;gap:8px;align-items:center">
        <button class="btn primary" data-act="ai-vzor-nahrat" ${aiPracuje ? 'disabled' : ''}>${aiPracuje ? 'Načítám…' : 'Nahrát vybrané soubory'}</button>
        ${aiVzoryNacita ? aiTlacitkoPrerusit('vzory') : ''}
        <button class="btn" data-act="ai-vzor-rucne-prep">${view.aiVzorRucne ? 'Skrýt ruční vložení' : '+ Vložit text ručně'}</button>
      </div>
    </div>
    ${view.aiVzorRucne ? `<div style="margin-top:12px;padding:12px;border:1px solid var(--line);border-radius:6px">
      <div class="row">
        <label style="flex:3">Název (např. Zápis č. 4/2024)<input type="text" id="ai-vzor-nazev" placeholder="Zápis č. …"></label>
        <label style="max-width:120px">Rok<input type="text" id="ai-vzor-rok" value="${new Date().getFullYear() - 1}"></label>
      </div>
      <label>Text starého zápisu<textarea id="ai-vzor-text" style="min-height:120px" placeholder="Vložte zkopírovaný text starého zápisu…"></textarea></label>
      <p style="margin:8px 0 0"><button class="btn primary" data-act="ai-vzor-pridat">Uložit starý zápis</button></p>
    </div>` : ''}
    ${aiVzorHlaska ? `<p class="hlaska" style="margin-top:10px">${esc(aiVzorHlaska)}</p>` : ''}
    ${vzory.length ? `<ul class="list" style="margin-top:14px">${radky}</ul>
      <p class="muted" style="margin-top:10px">Aktivní pro AI: <b>${aktivni.length}</b> z ${vzory.length} (${Math.round(celkemZnaku / 100) / 10} tis. znaků${celkemZnaku > AI_VZORY_LIMIT ? `, do jednoho dotazu se posílá nejvýš ${Math.round(AI_VZORY_LIMIT / 1000)} tis. znaků nejnovějších zápisů` : ''}).</p>`
      : '<p class="muted" style="margin-top:12px">Zatím nejsou nahrané žádné staré zápisy.</p>'}
  </div>`;
}

// prevzeti jednoho navrhu: puvodni poznamky se odlozi do pole *Poznamky
function pouzijAi(z, r) {
  const cil = getPath(r.cesta);
  const el = document.querySelector(`[data-ai-text="${r.klic}"]`);
  const text = (el ? el.value : aiText(r.klic, r.navrh)).trim();
  const zaloha = r.pole === 'rozprava' ? 'rozpravaPoznamky' : 'textPoznamky';
  if (cil[zaloha] === undefined) cil[zaloha] = cil[r.pole] || '';
  cil[r.pole] = text;
  aiNavrh.prevzato.push(r.klic);
}

function aiTlacitko() {
  if (!aiNast) { nactiAi(); return ''; }
  return `<button class="btn" data-act="ai-zapis" ${aiPracuje ? 'disabled' : ''} title="${aiNast.maKlic ? 'Dopsat text zápisu z programu a poznámek bez vymýšlení a zkontrolovat ho' : 'Nejdřív zadejte klíč k Google Gemini v záložce Nastavení'}">${aiPracuje ? 'AI pracuje…' : 'Dopsat zápis s AI'}</button>`;
}

function vAiNastaveni() {
  if (!aiNast) { nactiAi(); return ''; }
  return `<div class="card"><div class="between"><h2>AI asistent pro zápisy (Google Gemini)</h2>${aiNast.maKlic ? '<span class="tag ok">klíč je zadaný</span>' : '<span class="tag plain">vypnuto</span>'}</div>
    <p class="muted" style="margin-top:12px">Z připraveného programu, podkladů a bodových poznámek k zasedání napíše souvislý text zápisu bez vymýšlení, vyžádá si chybějící údaje k bodovému doplnění a zkontroluje, co chybí. U bodů, kde to zaškrtnete, navrhne znění usnesení a porovná ho s dřívějšími usneseními. Hotový zápis umí zkontrolovat a upozornit na problémy, aniž by do něj zasahoval. Klíč získáte v Google AI Studio (aistudio.google.com).</p>
    <div class="row"><label style="flex:3">Klíč k API${aiNast.maKlic ? ' (prázdné = beze změny)' : ''}<input type="password" id="ai-klic" autocomplete="off"></label>
      <label>Model<select id="ai-model">${[['auto', 'Automaticky (doporučeno)'], ...[...new Set([...(aiNast.modely || []), ...(aiNast.model !== 'auto' ? [aiNast.model] : [])])].map((m) => [m, m])].map(([h, n]) => `<option value="${esc(h)}" ${h === aiNast.model ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label></div>
    <p class="muted" style="margin-top:6px">Automaticky: nejdřív ${esc((aiNast.modely || [])[0] || '')}, který nejlépe zvládá úřední češtinu a právní úvahu. Když je přetížený nebo nedostupný, aplikace hned přejde na další model v řadě a přetížený pět minut přeskakuje. Když model dlouho neodpovídá, zeptá se současně i dalšího a použije odpověď, která přijde dřív.</p>
    <p><button class="btn" data-act="ai-ulozit">Uložit</button> ${aiNast.maKlic ? '<button class="link" data-act="ai-smazat-klic">smazat klíč</button>' : ''}</p>
    ${aiHlaska ? `<p class="hlaska">${esc(aiHlaska)}</p>` : ''}
    <p class="muted">Do Googlu se posílají podklady k zasedání včetně jmen zastupitelů, všeho, co napíšete do poznámek, a aktivních starých zápisů. Pro úřední data používejte klíč z projektu s aktivním fakturačním účtem: u placeného přístupu Google podle svých podmínek data nepoužívá ke zlepšování svých služeb. ${aiNast.sifrovani ? 'Klíč se uloží zašifrovaně pod vaším účtem Windows.' : ''}</p></div>
    ${vAiVzory(false)}`;
}

function aiPrilohyZasedani(z) {
  const out = [];
  for (const [i, bod] of (z.body || []).entries()) {
    const bodNazev = bod.nazev || `Bod ${i + 1}`;
    for (const nazev of (bod.prilohy || [])) {
      out.push({ bodId: bod.id, bodNazev, nazev });
    }
    if (Array.isArray(bod.spisy) && bod.spisy.length && typeof spisPodleId === 'function') {
      for (const sid of bod.spisy) {
        const sp = spisPodleId(sid);
        if (!sp) continue;
        for (const dok of (sp.dokumenty || [])) {
          const soubory = Array.isArray(dok?.soubory) ? dok.soubory : [];
          const maEml = soubory.includes('zprava.eml');
          const maText = !!String(dok?.text || '').trim();
          const dopisyPdf = new Set([dok.dopisPdf, dok.podpis?.soubor, ...(dok.stareDopisy || [])].filter(Boolean));
          for (const nazev of soubory) {
            if (maEml && nazev === 'zprava.txt') continue;
            if (maText && dopisyPdf.has(nazev)) continue;
            out.push({ bodId: bod.id, slozkaId: dok.id, bodNazev, nazev });
          }
        }
      }
    }
  }
  return out;
}

// rozbehnute dotazy na AI podle klice („zapis“, „scenar“, „vzory“…); tlacitko Prerusit zrusi ten se stejnym klicem
const aiBezici = new Map();

const aiTlacitkoPrerusit = (klic) => `<button class="btn male" type="button" data-act="ai-prerusit" data-k="${esc(klic)}">Přerušit</button>`;

function vAiProgress(stav, zalozniText = '', klic = 'zapis') {
  const s = stav || (zalozniText ? { procent: 10, text: zalozniText, cekani: false } : null);
  if (!s) return '';
  const pct = aiProcenta(s);
  return `<div class="ai-progress${s.cekani ? ' cekani' : ''}" data-ai-prubeh="${esc(klic)}">
    <div class="ai-progress-hd"><span role="status" aria-live="polite">${esc(s.text || 'AI pracuje…')}</span><b>${pct} %</b>${aiTlacitkoPrerusit(klic)}</div>
    <div class="ai-progress-track"><div class="ai-progress-bar" style="width:${pct}%"></div></div>
  </div>`;
}
const aiProcenta = (s) => Math.max(4, Math.min(100, Math.round(+s.procent || 0)));

// Prubeh chodi i nekolikrat za vterinu: meni se jen ukazatel, ne cela stranka (jinak by se tlacitko Prerusit vymenilo pod rukou)
function aiUkazPrubeh(klic, s) {
  for (const el of document.querySelectorAll('[data-ai-prubeh]')) {
    if (el.dataset.aiPrubeh !== klic) continue;
    const pct = aiProcenta(s);
    el.classList.toggle('cekani', !!s.cekani);
    el.querySelector('.ai-progress-hd span').textContent = s.text || 'AI pracuje…';
    el.querySelector('.ai-progress-hd b').textContent = `${pct} %`;
    el.querySelector('.ai-progress-bar').style.width = `${pct}%`;
  }
}

// Pozadavek na AI, ktery jde prerusit. Po preruseni skonci chybou s preruseno: true; sluzba podle zavreneho spojeni ukonci i dotaz u Googlu.
async function aiPozadavek(klic, adresa, volby, zpracuj) {
  const rizeni = new AbortController();
  aiBezici.set(klic, rizeni);
  try {
    const r = await fetch(adresa, { method: 'POST', ...volby, signal: rizeni.signal });
    if (!r.ok) throw new Error((await r.text()) || `Chyba ${r.status}`);
    return await zpracuj(r);
  } catch (e) {
    if (rizeni.signal.aborted) throw Object.assign(new Error('Práce AI byla přerušena, nic se nezměnilo.'), { preruseno: true });
    throw e;
  } finally { if (aiBezici.get(klic) === rizeni) aiBezici.delete(klic); }
}
const aiJson = (telo) => ({ headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(telo) });

function aiVolatStream(telo, onStav, klic = 'zapis') {
  return aiPozadavek(klic, '/api/ai/zapis?stream=1', aiJson(telo), async (r) => {
    const ct = r.headers.get('content-type') || '';
    if (!r.body || !ct.includes('ndjson')) return r.json();
    const ctenar = r.body.getReader();
    const dekoder = new TextDecoder('utf-8');
    let buffer = '';
    let vysledek = null;
    const radek = (t) => {
      if (!t.trim()) return;
      const obj = JSON.parse(t);
      if (obj.stav) { if (typeof onStav === 'function') onStav(obj.stav); aiUkazPrubeh(klic, obj.stav); }
      if (obj.chyba) throw new Error(obj.chyba);
      if (obj.vysledek !== undefined) vysledek = obj.vysledek;
    };
    while (true) {
      const { done, value } = await ctenar.read();
      if (done) break;
      buffer += dekoder.decode(value, { stream: true });
      const radky = buffer.split('\n');
      buffer = radky.pop();
      radky.forEach(radek);
    }
    radek(buffer);
    if (!vysledek) throw new Error('AI nevrátila žádný výsledek.');
    return vysledek;
  });
}

async function aiPrace(popis, prace) {
  aiPracuje = true; aiHlaska = popis; aiStav = { procent: 5, text: popis, cekani: false }; render();
  try { aiHlaska = (await prace()) || ''; } catch (e) { aiHlaska = e.message; }
  aiPracuje = false; aiStav = null; render();
}

async function aiExtrahujSoubor(soubor) {
  const buf = await soubor.arrayBuffer();
  return aiPozadavek('vzory', `/api/ai/extrahovat?n=${encodeURIComponent(soubor.name)}`,
    { headers: { 'Content-Type': 'application/octet-stream' }, body: buf }, (r) => r.json());
}

Object.assign(akce, {
  // stranku prekresli az konec prerusene prace
  'ai-prerusit': (d) => { aiBezici.get(d.k)?.abort(); return false; },
  'ai-vzory-otevrit': () => { view.aiVzory = !view.aiVzory; aiVzorHlaska = ''; },
  'ai-vzory-zavrit': () => { delete view.aiVzory; aiVzorHlaska = ''; },
  'ai-vzor-rucne-prep': () => { view.aiVzorRucne = !view.aiVzorRucne; },
  'ai-vzor-rozbalit': (d) => { aiVzorOtevreny = aiVzorOtevreny === d.id ? null : d.id; },
  'ai-vzor-smazat': (d) => {
    const i = (db.aiVzory || []).findIndex((v) => v.id === d.id);
    if (i < 0 || !confirm(`Smazat starý zápis „${db.aiVzory[i].nazev || db.aiVzory[i].soubor}“ ze vzorů pro AI?`)) return false;
    db.aiVzory.splice(i, 1);
    if (aiVzorOtevreny === d.id) aiVzorOtevreny = null;
    ulozit();
  },
  'ai-vzor-pridat': () => {
    const nazev = ($('#ai-vzor-nazev')?.value || '').trim();
    const rokV = ($('#ai-vzor-rok')?.value || '').trim();
    const text = ($('#ai-vzor-text')?.value || '').trim();
    if (!text) { alert('Vložte text starého zápisu.'); return false; }
    db.aiVzory.unshift({ id: uid(), nazev: nazev || `Zápis ${rokV || ''}`.trim(), rok: rokV, soubor: '', text: text.slice(0, 60000), aktivni: true, pridano: dnes() });
    delete view.aiVzorRucne;
    aiVzorHlaska = 'Starý zápis byl uložen a je aktivní pro AI.';
    ulozit();
  },
  'ai-vzor-nahrat': () => {
    const inp = $('#ai-vzor-soubor');
    const soubory = inp?.files ? [...inp.files] : [];
    if (!soubory.length) { alert('Nejdřív vyberte alespoň jeden soubor se starým zápisem.'); return false; }
    const maPdf = soubory.some((s) => /\.pdf$/i.test(s.name));
    if (maPdf && aiNast?.maKlic && !confirm('Pokud vybrané PDF nepůjde přečíst místně (např. sken), pošle se k přepisu do Google Gemini. Pokračovat?')) return false;
    aiPracuje = aiVzoryNacita = true; aiVzorHlaska = `Načítám ${kolik(soubory.length, 'soubor', 'soubory', 'souborů')}…`; render();
    (async () => {
      let pridano = 0, preruseno = false;
      const chyby = [];
      for (const s of soubory) {
        try {
          const v = await aiExtrahujSoubor(s);
          const text = String(v.text || '').trim();
          if (!text) { chyby.push(`${s.name}: prázdný text`); continue; }
          const rMatch = s.name.match(/(?:^|\D)(20\d{2})(?:\D|$)/);
          const nazevBez = s.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
          db.aiVzory.unshift({
            id: uid(), nazev: nazevBez || s.name, rok: rMatch ? rMatch[1] : '', soubor: s.name,
            text: text.slice(0, 60000), aktivni: true, pridano: dnes(),
          });
          pridano += 1;
        } catch (e) {
          if (e.preruseno) { preruseno = true; break; }
          chyby.push(`${s.name}: ${e.message}`);
        }
      }
      if (pridano) ulozit();
      aiVzorHlaska = [
        preruseno ? 'Načítání bylo přerušeno.' : '',
        pridano ? `Nahráno ${kolik(pridano, 'starý zápis', 'staré zápisy', 'starých zápisů')}.` : '',
        chyby.length ? `Chyby: ${chyby.join(' | ')}` : '',
      ].filter(Boolean).join(' ');
    })().finally(() => { aiPracuje = aiVzoryNacita = false; render(); });
    return false;
  },
  'ai-zapis': () => {
    const z = aktualni();
    if (!aiNast?.maKlic) { alert('Nejdřív zadejte klíč k Google Gemini v záložce Nastavení (AI asistent pro zápisy).'); return false; }
    const pocetVzoru = aiVzoryAktivni().length;
    const prilohy = aiPrilohyZasedani(z);
    if (!confirm(`Odeslat podklady k zasedání č. ${z.cislo} do Google Gemini?\n\nOdejdou údaje o zasedání, jména zastupitelů, program, podklady a všechny poznámky k bodům${prilohy.length ? `, ${kolik(prilohy.length, 'přiložený podklad bodu', 'přiložené podklady bodů', 'přiložených podkladů bodů')}` : ''}${z.body.some((b) => Array.isArray(b.spisy) && b.spisy.length) ? ', obsah spisů připojených k bodům (odesílatelé, předměty a texty dokumentů)' : ''}${z.body.some((b) => b.aiUsneseni) ? ', a kvůli kontrole rozporů také znění všech dosavadních usnesení' : ''}${pocetVzoru ? `, plus ${kolik(pocetVzoru, 'starý zápis', 'staré zápisy', 'starých zápisů')} jako vzor stylu a kontext` : ''}.`)) return false;
    aiPrace('AI píše zápis z programu a poznámek a kontroluje chybějící údaje…', async () => {
      const vysledek = await aiVolatStream(
        { pokyny: AI_POKYNY, zadani: JSON.stringify(podkladyProAi(z), null, 1), prilohy },
        (s) => { aiStav = s; aiHlaska = s.text; },
      );
      aiNavrh = { z: z.id, vysledek: normalizujAi(vysledek), prevzato: [], odpovedi: {} };
      return '';
    });
    return false;
  },
  'ai-doplnit': () => {
    const z = aktualni();
    if (!aiNavrh || aiNavrh.z !== z.id) return false;
    if (!aiNast?.maKlic) { alert('Nejdřív zadejte klíč k Google Gemini v záložce Nastavení.'); return false; }
    const dotazy = aiNavrh.vysledek.dotazy || [];
    const doplneneUdaje = dotazy.map((q) => {
      const el = document.querySelector(`[data-ai-odp="${q.id}"]`);
      const odp = (el ? el.value : aiOdpoved(q.id)).trim();
      return { id: q.id, bod: q.bod, misto: q.misto, otazka: q.otazka, odpoved: odp || 'Uživatel nevyplnil (nedoplňovat ani nevymýšlet).' };
    });
    if (!doplneneUdaje.some((d) => d.odpoved && !d.odpoved.startsWith('Uživatel nevyplnil'))) {
      if (!confirm('Nevyplnili jste žádnou odpověď. Chcete přesto požádat AI o dokončení zápisu bez těchto údajů?')) return false;
    }
    const prilohy = aiPrilohyZasedani(z);
    aiPrace('AI zapracovává doplněné údaje a dokončuje zápis…', async () => {
      const vysledek = await aiVolatStream(
        { pokyny: AI_POKYNY, zadani: JSON.stringify(podkladyProAi(z, doplneneUdaje), null, 1), prilohy },
        (s) => { aiStav = s; aiHlaska = s.text; },
      );
      aiNavrh = { z: z.id, vysledek: normalizujAi(vysledek), prevzato: [], odpovedi: {} };
      return '';
    });
    return false;
  },
  'ai-zavrit': () => { aiNavrh = null; aiHlaska = ''; },
  'ai-pouzit': (d) => {
    const z = aktualni();
    if (!aiNavrh || aiNavrh.z !== z.id) return false;
    const n = navrhyUsneseniAi(z, aiNavrh.vysledek).find((x) => x.klic === d.k);
    if (n) { pouzijUsneseniAi(n); ulozit(); return; }
    const r = rozdilyAi(z, aiNavrh.vysledek).find((x) => x.klic === d.k);
    if (r) { pouzijAi(z, r); ulozit(); }
  },
  'ai-zahodit': (d) => { if (!aiNavrh) return false; aiNavrh.prevzato.push(d.k); },
  'ai-pouzit-vse': () => { const z = aktualni(); if (!aiNavrh || aiNavrh.z !== z.id) return false; for (const r of rozdilyAi(z, aiNavrh.vysledek).filter((x) => !aiNavrh.prevzato.includes(x.klic))) pouzijAi(z, r); ulozit(); },
  'ai-vratit': (d) => {
    const cil = getPath(d.cesta), pole = d.pole, zaloha = pole === 'rozprava' ? 'rozpravaPoznamky' : 'textPoznamky';
    if (cil[zaloha] === undefined || !confirm('Vrátit původní poznámky místo textu od AI?')) return false;
    cil[pole] = cil[zaloha]; delete cil[zaloha]; ulozit();
  },
  'ai-ulozit': () => {
    const data = { model: $('#ai-model').value, klic: $('#ai-klic').value };
    aiPrace('Ukládám…', async () => { aiNast = await api('/api/ai/nastaveni', data); return aiNast.maKlic ? 'Uloženo.' : 'Uloženo. Bez klíče je AI asistent vypnutý.'; });
    return false;
  },
  'ai-smazat-klic': () => {
    if (!confirm('Smazat uložený klíč k Google Gemini?')) return false;
    aiPrace('', async () => { aiNast = await api('/api/ai/nastaveni', { model: aiNast.model, smazatKlic: true }); return 'Klíč smazán.'; });
    return false;
  },
});

PO_SPUSTENI.push(nactiAi);
