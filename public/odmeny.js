// Odmeny clenu zastupitelstva: orientacni statistika a vyhled na zbytek roku i pristi rok,
// mesicni odmeny s moznosti zmeny od data ucinnosti (pomerovy dopocet od 1. do posledniho dne v mesici),
// nacteni sazeb z usneseni zasedani a evidence vyplat. Rozhoduje mzdove ucetnictvi obce.
// Data: db.odmeny = { usneseni, clenove: { id: { mesicne, od, prohlaseni, sp, zp, zmeny: [{ id, od, mesicne, poznamka }] } },
//   sazby: { rok: {...} }, vyplaty: [{ id, clen, jmeno, funkce, mesic: 'RRRR-MM', vyplaceno, hruba, prohlaseni, sp, zp, sazby, poznamka }] }.
const ODM_VYCHOZI_SAZBY = { spZam: 7.1, zpZam: 4.5, spObec: 24.8, zpObec: 9, dan: 15, sleva: 2570, limit: 4500 };
// Rozhodny prijem podle roku: hranice ucasti na nemocenskem pojisteni a zaroven pro srazkovou dan.
// 2025 a 2026: 4 500 Kc; od 1. 1. 2027: 5 000 Kc (sdeleni MPSV c. 186/2026 Sb.). Dalsi zmenu staci pripsat sem.
const ODM_LIMITY = [[0, 4000], [2025, 4500], [2027, 5000]];
const limitRoku = (r) => ODM_LIMITY.filter(([od]) => +r >= od).pop()[1];
const ODM_POLE_SAZEB = [
  ['spZam', 'Sociální pojištění, člen (%)', 'důchodové 6,5 % a nemocenské 0,6 %'],
  ['zpZam', 'Zdravotní pojištění, člen (%)', 'třetina z 13,5 %'],
  ['spObec', 'Sociální pojištění, obec (%)', ''],
  ['zpObec', 'Zdravotní pojištění, obec (%)', 'dvě třetiny z 13,5 %'],
  ['dan', 'Daň z příjmů (%)', 'záloha i srážková daň'],
  ['sleva', 'Sleva na poplatníka měsíčně (Kč)', 'jen s podepsaným prohlášením'],
  ['limit', 'Hranice pro srážkovou daň (Kč)', 'odměna pod hranicí bez prohlášení'],
];
const ODM_NAJEDNOU = 60;

const mesicTed = () => dnes().slice(0, 7);
const mesicPlus = (m, n) => plusMesice(`${m}-01`, n).slice(0, 7);
const fmtMesic = (m) => { const [r, mm] = String(m || '').split('-'); return r && mm ? `${+mm}/${r}` : '—'; };
const NAZVY_MESICU = ['leden', 'únor', 'březen', 'duben', 'květen', 'červen', 'červenec', 'srpen', 'září', 'říjen', 'listopad', 'prosinec'];
const mesicSlovy = (m) => { const [r, mm] = String(m || '').split('-'); return r && mm ? `${NAZVY_MESICU[+mm - 1]} ${r}` : '—'; };
const dnyVMesici = (m) => { const [r, mm] = String(m || '').split('-').map(Number); return r && mm ? new Date(r, mm, 0).getDate() : 30; };
const kcOdm = (n) => `${Math.round(n).toLocaleString('cs-CZ')} Kč`;

// sazby roku: zapsane, jinak z nejblizsiho drivejsiho roku, jinak vychozi. Rozhodny prijem se z drivejsiho
// roku neprebira, kdyz se mezitim zmenil predpisem (jinak by se pro rok 2027 pouzila hranice z roku 2026).
function sazbyRoku(r) {
  const s = db.odmeny.sazby;
  const zaklad = { ...ODM_VYCHOZI_SAZBY, limit: limitRoku(r) };
  if (s[r]) return { ...zaklad, ...s[r] };
  const drivejsi = Object.keys(s).filter((k) => +k < +r).sort((a, b) => b - a)[0];
  if (!drivejsi) return zaklad;
  return { ...zaklad, ...s[drivejsi], ...(limitRoku(drivejsi) !== limitRoku(r) ? { limit: limitRoku(r) } : {}) };
}

// nastaveni clena: podle § 5 pism. a) bod 10 zakona c. 187/2006 Sb. jsou i neuvolneni clenove ucastni SP od rozhodneho prijmu (viz ODM_LIMITY)
function nastaveniClena(id) {
  const c = db.odmeny.clenove[id] || {};
  return { mesicne: 0, od: '', prohlaseni: false, sp: false, zp: true, zmeny: [], ...c, zmeny: Array.isArray(c.zmeny) ? c.zmeny : [] };
}

// Mesicni sazba clena platna k urcitemu kalendarnimu dni RRRR-MM-DD (zohlednuje zakladni datum ucinnosti i historii zmen).
function sazbaClenaVDen(nast, den) {
  const body = [];
  if (+nast.mesicne > 0 || !nast.od) body.push({ od: /^\d{4}-\d{2}-\d{2}$/.test(nast.od || '') ? nast.od : '', mesicne: Math.max(0, +nast.mesicne || 0), por: 0 });
  (nast.zmeny || []).forEach((z, idx) => {
    if (/^\d{4}-\d{2}-\d{2}$/.test(z.od || '')) body.push({ od: z.od, mesicne: Math.max(0, +z.mesicne || 0), por: idx + 1 });
  });
  body.sort((a, b) => a.od.localeCompare(b.od) || a.por - b.por);
  let platna = 0;
  for (const b of body) {
    if (!b.od || b.od <= den) platna = b.mesicne;
  }
  return platna;
}

// Pomerovy vypocet hrube odmeny clena za mesic RRRR-MM (od 1. do posledniho dne v mesici).
function vypocetHrubeMesice(nast, mesic) {
  const pocetDnu = dnyVMesici(mesic);
  const useky = [];
  let soucet = 0;
  for (let d = 1; d <= pocetDnu; d++) {
    const den = `${mesic}-${String(d).padStart(2, '0')}`;
    const sazba = sazbaClenaVDen(nast, den);
    soucet += sazba;
    const posl = useky[useky.length - 1];
    if (posl && posl.sazba === sazba) posl.do = d;
    else useky.push({ od: d, do: d, sazba });
  }
  if (useky.length <= 1) {
    return { hruba: Math.round(useky[0]?.sazba || 0), pomerny: false, rozpad: '', useky };
  }
  const mm = +mesic.slice(5, 7);
  const rozpad = useky
    .filter((u) => u.sazba > 0)
    .map((u) => `${u.od}.–${u.do}. ${mm}. (${u.do - u.od + 1}/${pocetDnu} dnů): ${kcOdm(u.sazba)}`)
    .join('; ');
  return { hruba: Math.round(soucet / pocetDnu), pomerny: true, rozpad, useky };
}

// Vypocet jedne mesicni odmeny. Zaokrouhleni: pojistne na cele Kc nahoru; zdravotni se pocita z uhrnu 13,5 %
// a clen plati jeho tretinu; zaklad zalohy se nad 100 Kc zaokrouhli na stokoruny nahoru (§ 38h zakona o danich z prijmu),
// srazkova dan se pocita ze zakladu zaokrouhleneho na Kc dolu a zaokrouhluje se dolu (§ 36 odst. 3).
function vypocetOdmeny(hruba, nast, sazby) {
  const h = Math.max(0, Math.round(+hruba || 0));
  if (!h) return { hruba: 0, spZam: 0, zpZam: 0, dan: 0, danDruh: 'záloha', cista: 0, spObec: 0, zpObec: 0, naklad: 0 };
  const proc = (z, p) => (z * (+p || 0)) / 100;
  // SP se odvadi, pokud je clen ucasten (zaškrtnuto sp = napr. uvolneny) nebo pokud odmena dosahuje rozhodneho prijmu ZMR (sazby.limit)
  const rozhodny = +sazby.limit || 0;
  const platiSp = !!nast.sp || (rozhodny > 0 && h >= rozhodny);
  const spZam = platiSp ? Math.ceil(proc(h, sazby.spZam)) : 0;
  const spObec = platiSp ? Math.ceil(proc(h, sazby.spObec)) : 0;
  let zpZam = 0, zpObec = 0;
  if (nast.zp) {
    const uhrn = Math.ceil(proc(h, (+sazby.zpZam || 0) + (+sazby.zpObec || 0)));
    const podil = (+sazby.zpZam || 0) / (((+sazby.zpZam || 0) + (+sazby.zpObec || 0)) || 1);
    zpZam = Math.ceil(uhrn * podil - 1e-9); zpObec = uhrn - zpZam;
  }
  let dan = 0, danDruh = 'záloha';
  if (!nast.prohlaseni && h < (+sazby.limit || 0)) { dan = Math.floor(proc(h, sazby.dan)); danDruh = 'srážková daň'; }
  else {
    const zaklad = h > 100 ? Math.ceil(h / 100) * 100 : h;
    dan = Math.max(0, Math.ceil(proc(zaklad, sazby.dan)) - (nast.prohlaseni ? +sazby.sleva || 0 : 0));
  }
  const cista = h - spZam - zpZam - dan;
  return { hruba: h, spZam, zpZam, dan, danDruh, cista, spObec, zpObec, naklad: h + spObec + zpObec };
}

const vypocetVyplaty = (v) => vypocetOdmeny(v.hruba, v, { ...ODM_VYCHOZI_SAZBY, ...(v.sazby || sazbyRoku(v.mesic.slice(0, 4))) });
const vyplatyObdobi = (od, po) => db.odmeny.vyplaty.filter((v) => v.mesic >= od && v.mesic <= po).sort((a, b) => a.mesic.localeCompare(b.mesic) || a.jmeno.localeCompare(b.jmeno, 'cs'));
const prazdnySoucetOdm = () => ({ hruba: 0, spZam: 0, zpZam: 0, dan: 0, cista: 0, spObec: 0, zpObec: 0, naklad: 0 });
function prictiOdm(cil, x) { for (const k of Object.keys(cil)) cil[k] += x[k] || 0; return cil; }
function soucetVyplat(seznam) {
  const s = prazdnySoucetOdm();
  for (const v of seznam) prictiOdm(s, vypocetVyplaty(v));
  return s;
}
const maJakoukolivOdmenu = (id) => {
  const n = nastaveniClena(id);
  return (+n.mesicne > 0) || (n.zmeny || []).some((z) => +z.mesicne > 0);
};
const clenoveSOdmenou = () => db.zastupitele.filter((c) => maJakoukolivOdmenu(c.id));

// ---------- nacteni odmen z usneseni zasedani ----------
function parsujCastkuOdm(s) {
  const c = Number(String(s || '').replace(/[^\d]/g, ''));
  return Number.isFinite(c) && c > 0 ? c : 0;
}

// Najde v zasedani usneseni o odmenach s ciselnymi castkami a vrati navrh mesicnich odmen pro jednotlive cleny.
function odmenyZeZasedani(z) {
  if (!z || !Array.isArray(z.body)) return null;
  let textUsn = '';
  for (const bod of z.body) {
    for (const u of bod.usneseni || []) {
      const t = `${u.navrh || ''} ${u.text || ''}`;
      if (/odměn/i.test(t) && /\d[\d\s\u00a0]*\s*Kč/i.test(t)) { textUsn = t; break; }
    }
    if (textUsn) break;
  }
  if (!textUsn) return null;

  const najdi = (re) => { const m = re.exec(textUsn); return m ? parsujCastkuOdm(m[1]) : 0; };
  const sazby = {
    starosta: najdi(/(?:^|[^\p{L}])starost\p{L}*\s*[:–-]?\s*(\d[\d\s\u00a0]*)\s*Kč/iu),
    mistostarosta: najdi(/místostarost\p{L}*\s*[:–-]?\s*(\d[\d\s\u00a0]*)\s*Kč/iu),
    predsedaVyboru: najdi(/předsed\p{L}*\s+výbor\p{L}*\s*[:–-]?\s*(\d[\d\s\u00a0]*)\s*Kč/iu),
    clenVyboru: najdi(/člen\p{L}*\s+výbor\p{L}*\s*[:–-]?\s*(\d[\d\s\u00a0]*)\s*Kč/iu),
    clenZast: najdi(/člen\p{L}*\s+zastupitelstv\p{L}*\s*[:–-]?\s*(\d[\d\s\u00a0]*)\s*Kč/iu),
  };
  if (!Object.values(sazby).some((v) => v > 0)) return null;

  let ucinnost = /^\d{4}-\d{2}-\d{2}$/.test(z.datum || '') ? z.datum : '';
  const mOd = /s\s+účinností\s+od\s+(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})/i.exec(textUsn);
  if (mOd) ucinnost = `${mOd[3]}-${String(+mOd[2]).padStart(2, '0')}-${String(+mOd[1]).padStart(2, '0')}`;

  const soubeh = /souběh/i.test(textUsn) ? 2 : 1;
  // Z ostatnich usneseni zasedani zjistime, kdo byl zvolen predsedou nebo clenem vyboru
  const vseUsn = z.body.flatMap((b) => (b.usneseni || []).map((u) => `${b.nazev || ''} ${u.navrh || ''} ${u.text || ''}`));
  const clenove = {};
  for (const c of db.zastupitele || []) {
    const f = String(c.funkce || '').toLowerCase();
    const prijmeni = String(c.jmeno || '').trim().split(/\s+/).pop() || '';
    const castky = [];
    if (/místostarost/.test(f) && sazby.mistostarosta) castky.push(sazby.mistostarosta);
    else if (/starost/.test(f) && sazby.starosta) castky.push(sazby.starosta);
    if (/předsed\S*\s+\S*výbor/.test(f) && sazby.predsedaVyboru) castky.push(sazby.predsedaVyboru);
    else if (/člen\S*\s+\S*výbor/.test(f) && sazby.clenVyboru) castky.push(sazby.clenVyboru);
    else if (prijmeni.length >= 3) {
      let jePreds = false, jeClen = false;
      const rePrijmeni = new RegExp(`(?<![\\p{L}\\d])${prijmeni.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\d])`, 'iu');
      for (const t of vseUsn) {
        const match = rePrijmeni.exec(t);
        if (!match) continue;
        const idx = match.index;
        const pred = t.slice(0, idx);
        const posPreds = Math.max(-1, ...[...pred.matchAll(/předsed\S*\s+(?:\S+\s+)?výbor\S*/gi)].map((m) => m.index));
        const posClen = Math.max(-1, ...[...pred.matchAll(/člen\S*\s+(?:\S+\s+)?výbor\S*/gi)].map((m) => m.index));
        if (posPreds > posClen && posPreds >= 0) jePreds = true;
        else if (posClen > posPreds && posClen >= 0) jeClen = true;
      }
      if (jePreds && sazby.predsedaVyboru) castky.push(sazby.predsedaVyboru);
      if (jeClen && sazby.clenVyboru) castky.push(sazby.clenVyboru);
    }
    if (!castky.length && sazby.clenZast) castky.push(sazby.clenZast);
    const suma = castky.sort((a, b) => b - a).slice(0, soubeh).reduce((a, b) => a + b, 0);
    if (suma > 0) clenove[c.id] = suma;
  }
  const nazev = `${z.ustavujici ? 'ustavující' : (z.cislo ? `${z.cislo}.` : '')} zasedání${z.datum ? ` ze dne ${fmt(z.datum)}` : ''}`.trim();
  const popisUsn = `${nazev}${ucinnost ? `, s účinností od ${fmt(ucinnost)}` : ''}`;
  return { z, ucinnost, sazby, clenove, popisUsn, nazev };
}

function aplikujOdmenyZeZasedani(navrh, jakoZmenu) {
  if (!navrh) return 0;
  let pocet = 0;
  for (const [id, castka] of Object.entries(navrh.clenove)) {
    db.odmeny.clenove[id] ??= { mesicne: 0, od: '', prohlaseni: false, sp: false, zp: true, zmeny: [] };
    const c = db.odmeny.clenove[id];
    c.zmeny ??= [];
    if (jakoZmenu && navrh.ucinnost && (+c.mesicne > 0 || c.zmeny.length)) {
      const ex = c.zmeny.find((x) => x.od === navrh.ucinnost);
      if (ex) { ex.mesicne = castka; ex.poznamka = navrh.nazev; }
      else c.zmeny.push({ id: uid(), od: navrh.ucinnost, mesicne: castka, poznamka: navrh.nazev });
      c.zmeny.sort((a, b) => a.od.localeCompare(b.od));
    } else {
      c.mesicne = castka;
      if (navrh.ucinnost) c.od = navrh.ucinnost;
    }
    pocet++;
  }
  if (!jakoZmenu || !db.odmeny.usneseni) db.odmeny.usneseni = navrh.popisUsn;
  db.odmeny.doplnenoZeZasedani = navrh.z.id;
  return pocet;
}

DOPLNKY_DAT.push(() => {
  db.odmeny ??= { usneseni: '', clenove: {}, sazby: {}, vyplaty: [] };
  db.odmeny.clenove ??= {}; db.odmeny.sazby ??= {}; db.odmeny.vyplaty ??= [];
  // Radek sazeb pro rok 2027 a dalsi, ktery zalozila starsi verze pouhym otevrenim roku, prevzal hranici z roku 2026.
  // Opravi se jednou; co uzivatel zapise potom, zustava.
  if (!db.odmeny.limit2027) {
    for (const [r, s] of Object.entries(db.odmeny.sazby)) if (+r >= 2027 && +s.limit === 4500) s.limit = limitRoku(r);
    db.odmeny.limit2027 = true;
  }
  for (const id of Object.keys(db.odmeny.clenove)) {
    db.odmeny.clenove[id].od ??= '';
    db.odmeny.clenove[id].zmeny ??= [];
  }
  // Pokud zatim nejsou zadne odmeny nastaveny ani vyplaceny, doplnime je jednou z prvniho zasedani s usnesenim o odmenach
  const zadneNastavene = !Object.values(db.odmeny.clenove).some((c) => (+c.mesicne > 0) || (c.zmeny && c.zmeny.length));
  if (zadneNastavene && !db.odmeny.vyplaty.length && !db.odmeny.doplnenoZeZasedani && Array.isArray(db.zasedani) && db.zasedani.length) {
    const serazena = [...db.zasedani].sort(poradiZasedani);
    for (const z of serazena) {
      const navrh = odmenyZeZasedani(z);
      if (navrh && Object.keys(navrh.clenove).length) {
        aplikujOdmenyZeZasedani(navrh, false);
        break;
      }
    }
  }
});

// ---------- statistika a predpocet roku (skutecnost + predpocet zbytku roku / pristiho roku) ----------
function statistikaRoku(rok) {
  const sazby = sazbyRoku(rok);
  const mesice = [];
  const celkem = prazdnySoucetOdm();
  const vyplaceno = prazdnySoucetOdm();
  const predpocet = prazdnySoucetOdm();
  const podleClena = new Map();
  let pocetVyplacenychMesicu = 0;
  let pocetPredpoctuMesicu = 0;

  for (const c of db.zastupitele || []) {
    podleClena.set(c.id, { id: c.id, jmeno: c.jmeno, funkce: c.funkce, celkem: prazdnySoucetOdm(), mesicu: 0 });
  }

  for (let m = 1; m <= 12; m++) {
    const mesic = `${rok}-${String(m).padStart(2, '0')}`;
    const zapsane = db.odmeny.vyplaty.filter((v) => v.mesic === mesic);
    const soucetMes = prazdnySoucetOdm();
    let pomerny = false;
    let zdroj = 'predpocet';

    const zapsaneIds = new Set(zapsane.map((v) => v.clen));
    if (zapsane.length) {
      zdroj = 'vyplaceno';
      pocetVyplacenychMesicu++;
      for (const v of zapsane) {
        const x = vypocetVyplaty(v);
        prictiOdm(soucetMes, x);
        prictiOdm(vyplaceno, x);
        if (!podleClena.has(v.clen)) podleClena.set(v.clen, { id: v.clen, jmeno: v.jmeno, funkce: v.funkce, celkem: prazdnySoucetOdm(), mesicu: 0 });
        const pc = podleClena.get(v.clen);
        prictiOdm(pc.celkem, x);
        if (x.hruba > 0) pc.mesicu++;
        if (v.poznamka && /poměrn/i.test(v.poznamka)) pomerny = true;
      }
      // u castecne zapsaneho mesice dopocitej predpocet pro zbyvajici aktivni cleny
      for (const c of db.zastupitele || []) {
        if (zapsaneIds.has(c.id)) continue;
        const nast = nastaveniClena(c.id);
        const hm = vypocetHrubeMesice(nast, mesic);
        if (hm.pomerny && hm.hruba > 0) pomerny = true;
        if (!hm.hruba) continue;
        const x = vypocetOdmeny(hm.hruba, nast, sazby);
        prictiOdm(soucetMes, x);
        prictiOdm(predpocet, x);
        const pc = podleClena.get(c.id);
        prictiOdm(pc.celkem, x);
        pc.mesicu++;
      }
    } else {
      let maNejake = false;
      for (const c of db.zastupitele || []) {
        const nast = nastaveniClena(c.id);
        const hm = vypocetHrubeMesice(nast, mesic);
        if (hm.pomerny && hm.hruba > 0) pomerny = true;
        if (!hm.hruba) continue;
        maNejake = true;
        const x = vypocetOdmeny(hm.hruba, nast, sazby);
        prictiOdm(soucetMes, x);
        prictiOdm(predpocet, x);
        const pc = podleClena.get(c.id);
        prictiOdm(pc.celkem, x);
        pc.mesicu++;
      }
      if (maNejake) pocetPredpoctuMesicu++;
    }
    prictiOdm(celkem, soucetMes);
    mesice.push({ mesic, zdroj, pomerny, soucet: soucetMes, pocetVyplat: zapsane.length });
  }

  return {
    rok, mesice, celkem, vyplaceno, predpocet,
    pocetVyplacenychMesicu, pocetPredpoctuMesicu,
    podleClena: [...podleClena.values()].filter((x) => x.celkem.hruba > 0),
  };
}

// zapise vyplaty za mesic vsem clenum s odmenou v danem mesici (pomerove od 1. do posledniho dne); kdo uz vyplatu ma, se preskoci.
function zapisVyplatyMesice(mesic, vyplaceno) {
  let n = 0;
  for (const c of db.zastupitele || []) {
    if (db.odmeny.vyplaty.some((v) => v.clen === c.id && v.mesic === mesic)) continue;
    const nast = nastaveniClena(c.id);
    const hm = vypocetHrubeMesice(nast, mesic);
    if (!hm.hruba) continue;
    db.odmeny.vyplaty.push({
      id: uid(), clen: c.id, jmeno: c.jmeno, funkce: c.funkce, mesic, vyplaceno,
      hruba: hm.hruba, prohlaseni: !!nast.prohlaseni, sp: !!nast.sp, zp: !!nast.zp,
      sazby: sazbyRoku(mesic.slice(0, 4)), poznamka: hm.pomerny ? `Poměrná odměna: ${hm.rozpad}` : '',
    });
    n++;
  }
  return n;
}

// pripominka na prehledu: odmeny se vyplaceji za uplynuly mesic; kdyz za nej zadna vyplata zapsana neni, pripomene se
ZDROJE_PREHLEDU.push(() => {
  if (!db.odmeny || !clenoveSOdmenou().length) return [];
  const minuly = mesicPlus(mesicTed(), -1);
  if (db.odmeny.vyplaty.some((v) => v.mesic === minuly)) return [];
  const maMinuly = db.zastupitele.some((c) => vypocetHrubeMesice(nastaveniClena(c.id), minuly).hruba > 0);
  if (!maMinuly) return [];
  return [[`Odměny zastupitelstva za ${mesicSlovy(minuly)}: zapsat výplatu`, '<span class="tag plain">odměny</span>', { act: 'odm-ukaz', id: minuly }]];
});

// ---------- obrazovka ----------
POHLEDY.odmeny = () => {
  view.odmRok ??= new Date().getFullYear();
  view.odmStatTab ??= 'rok';
  const r = view.odmRok;
  db.odmeny.sazby[r] ??= { ...sazbyRoku(r) };
  const od = view.odmOd || `${r}-01`, po = view.odmDo || `${r}-12`;
  const vyplaty = vyplatyObdobi(od, po), s = soucetVyplat(vyplaty), sazby = sazbyRoku(r);
  const stat = statistikaRoku(r);
  const statPristi = statistikaRoku(r + 1);
  const zasedaniSOdmenami = (db.zasedani || []).map(odmenyZeZasedani).filter(Boolean);

  const clenove = db.zastupitele.map((c) => {
    db.odmeny.clenove[c.id] ??= { mesicne: 0, od: '', prohlaseni: false, sp: false, zp: true, zmeny: [] };
    const n = nastaveniClena(c.id);
    const denReferencni = `${r}` === dnes().slice(0, 4) ? dnes() : `${r}-01-01`;
    const maPravidlo = (+n.mesicne > 0) || (n.zmeny || []).length > 0 || !!n.od;
    const sazbaZobrazeni = maPravidlo ? sazbaClenaVDen(n, denReferencni) : (+n.mesicne || 0);
    const x = vypocetOdmeny(sazbaZobrazeni, n, sazby), cc = `odmeny.clenove.${c.id}`;
    const zmenyHtml = (n.zmeny || []).length ? `<div style="margin-top:6px;font-size:12.5px">${[...n.zmeny].sort((a, b) => a.od.localeCompare(b.od)).map((zm) =>
      `<div style="margin-top:3px"><span class="tag plain">od ${fmt(zm.od)}</span> <b>${kcOdm(zm.mesicne)}</b>/měs.${zm.poznamka ? ` <span class="muted">· ${esc(zm.poznamka)}</span>` : ''} <button class="link" data-act="odm-zmena-smazat" data-c="${esc(c.id)}" data-id="${esc(zm.id)}">smazat</button></div>`).join('')}</div>` : '';
    const formZmena = view.odmZmenaClen === c.id ? `<tr class="subrow"><td colspan="8" style="background:var(--bg-soft,transparent);padding:10px 12px">
      <div class="row" style="align-items:flex-end;margin:0">
        <label style="max-width:170px;margin:0">Účinnost od dne<input type="date" id="odm-zm-od" value="${esc(dnes())}" style="width:100%"></label>
        <label style="max-width:180px;margin:0">Nová měsíční odměna (Kč)<input type="number" id="odm-zm-castka" min="0" step="1" value="${n.mesicne || 0}" style="width:100%"></label>
        <label style="margin:0">Poznámka (nepovinné)<input type="text" id="odm-zm-pozn" placeholder="např. usnesení č. 15" style="width:100%"></label>
        <span style="white-space:nowrap"><button class="btn primary" data-act="odm-zmena-ulozit" data-c="${esc(c.id)}">Uložit změnu</button> <button class="btn" data-act="odm-zmena-zrusit">Zrušit</button></span>
      </div></td></tr>` : '';
    const autoSp = (+sazby.limit || 0) > 0 && sazbaZobrazeni >= (+sazby.limit || 0);
    const lisiSeSazba = maPravidlo && sazbaZobrazeni !== (+n.mesicne || 0);
    return `<tr>
      <td>${esc(c.jmeno) || '<span class="muted">bez jména</span>'}<br><span class="muted">${esc(c.funkce)}</span>${zmenyHtml}</td>
      <td><input type="number" min="0" step="1" data-path="${cc}.mesicne" data-rr value="${n.mesicne || 0}" style="width:105px" aria-label="Měsíční odměna ${esc(c.jmeno)}">${lisiSeSazba ? `<br><span class="muted" style="font-size:11.5px">platná: ${kcOdm(sazbaZobrazeni)}</span>` : ''}</td>
      <td><input type="date" data-path="${cc}.od" data-rr value="${esc(n.od || '')}" style="width:138px" aria-label="Účinnost od ${esc(c.jmeno)}" title="Od kterého dne tato odměna náleží (nepovinné; při prázdném platí celý měsíc)"></td>
      <td><input type="checkbox" data-path="${cc}.prohlaseni" data-rr ${n.prohlaseni ? 'checked' : ''} aria-label="Podepsané prohlášení"></td>
      <td><input type="checkbox" data-path="${cc}.sp" data-rr ${n.sp || autoSp ? 'checked' : ''} ${autoSp ? 'disabled title="Sociální pojištění se počítá automaticky od rozhodného příjmu ' + kcOdm(sazby.limit) + ' (§ 5 písm. a) bod 10 z. č. 187/2006 Sb.)."' : ''} aria-label="Sociální pojištění">${autoSp ? '<br><span class="muted" style="font-size:11px">auto</span>' : ''}</td>
      <td><input type="checkbox" data-path="${cc}.zp" data-rr ${n.zp ? 'checked' : ''} aria-label="Zdravotní pojištění"></td>
      <td class="num">${sazbaZobrazeni ? kcOdm(x.cista) : '—'}</td>
      <td class="num">${sazbaZobrazeni ? kcOdm(x.naklad) : '—'}<br><button class="link" data-act="odm-zmena-otevrit" data-c="${esc(c.id)}">+ změna od data</button></td>
    </tr>${formZmena}`;
  }).join('');

  // Tabulka statistiky podle aktivniho prepinace
  const tabulkaMesicu = (st) => `<table>
    <tr><th>Měsíc</th><th>Stav</th><th class="num">Hrubá</th><th class="num">Pojistné + daň (člen)</th><th class="num">Čistá</th><th class="num">Pojistné obce</th><th class="num">Náklad obce</th></tr>
    ${st.mesice.map((m) => `<tr${m.soucet.hruba === 0 ? ' style="opacity:.55"' : ''}>
      <td><b>${mesicSlovy(m.mesic)}</b></td>
      <td>${m.zdroj === 'vyplaceno' ? '<span class="tag ok">vyplaceno</span>' : (m.soucet.hruba > 0 ? '<span class="tag plain">předpočet</span>' : '<span class="muted">—</span>')}${m.pomerny ? ' <span class="tag warn" title="V tomto měsíci se mění výše odměny, počítáno poměrově po dnech">poměrně</span>' : ''}</td>
      <td class="num">${kcOdm(m.soucet.hruba)}</td>
      <td class="num">${kcOdm(m.soucet.spZam + m.soucet.zpZam + m.soucet.dan)}</td>
      <td class="num"><b>${kcOdm(m.soucet.cista)}</b></td>
      <td class="num">${kcOdm(m.soucet.spObec + m.soucet.zpObec)}</td>
      <td class="num"><b>${kcOdm(m.soucet.naklad)}</b></td>
    </tr>`).join('')}
    <tr><td colspan="2"><b>Celkem za rok ${st.rok}</b></td><td class="num"><b>${kcOdm(st.celkem.hruba)}</b></td><td class="num"><b>${kcOdm(st.celkem.spZam + st.celkem.zpZam + st.celkem.dan)}</b></td><td class="num"><b>${kcOdm(st.celkem.cista)}</b></td><td class="num"><b>${kcOdm(st.celkem.spObec + st.celkem.zpObec)}</b></td><td class="num"><b>${kcOdm(st.celkem.naklad)}</b></td></tr>
  </table>`;

  const tabulkaClenuStat = () => {
    const mapa = new Map();
    const vseIds = new Set([
      ...(db.zastupitele || []).map((c) => c.id),
      ...stat.podleClena.map((x) => x.id),
      ...statPristi.podleClena.map((x) => x.id),
    ]);
    for (const id of vseIds) {
      const a = stat.podleClena.find((x) => x.id === id);
      const b = statPristi.podleClena.find((x) => x.id === id);
      if (!a && !b) continue;
      const c = (db.zastupitele || []).find((x) => x.id === id);
      mapa.set(id, {
        jmeno: c?.jmeno || a?.jmeno || b?.jmeno || 'bývalý člen',
        funkce: c?.funkce || a?.funkce || b?.funkce || '',
        a: a?.celkem || prazdnySoucetOdm(),
        b: b?.celkem || prazdnySoucetOdm(),
      });
    }
    const radkyStat = [...mapa.values()].map((x) => `<tr>
      <td><b>${esc(x.jmeno)}</b><br><span class="muted">${esc(x.funkce)}</span></td>
      <td class="num">${kcOdm(x.a.hruba)}</td><td class="num">${kcOdm(x.a.cista)}</td><td class="num"><b>${kcOdm(x.a.naklad)}</b></td>
      <td class="num">${kcOdm(x.b.hruba)}</td><td class="num">${kcOdm(x.b.cista)}</td><td class="num"><b>${kcOdm(x.b.naklad)}</b></td>
    </tr>`).join('');
    return radkyStat ? `<table>
      <tr><th>Člen</th><th class="num">Hrubá ${r}</th><th class="num">Čistá ${r}</th><th class="num">Náklad obce ${r}</th><th class="num">Hrubá ${r + 1}</th><th class="num">Čistá ${r + 1}</th><th class="num">Náklad obce ${r + 1}</th></tr>
      ${radkyStat}
      <tr><td><b>Celkem</b></td><td class="num"><b>${kcOdm(stat.celkem.hruba)}</b></td><td class="num"><b>${kcOdm(stat.celkem.cista)}</b></td><td class="num"><b>${kcOdm(stat.celkem.naklad)}</b></td>
        <td class="num"><b>${kcOdm(statPristi.celkem.hruba)}</b></td><td class="num"><b>${kcOdm(statPristi.celkem.cista)}</b></td><td class="num"><b>${kcOdm(statPristi.celkem.naklad)}</b></td></tr>
    </table>` : '<p class="muted">Zatím nejsou nastavené žádné odměny.</p>';
  };

  const statObsah = view.odmStatTab === 'pristi' ? tabulkaMesicu(statPristi) : view.odmStatTab === 'clenove' ? tabulkaClenuStat() : tabulkaMesicu(stat);
  const stBtn = (k, t) => `<button class="${view.odmStatTab === k ? 'on' : ''}" data-act="odm-stat-tab" data-t="${k}">${t}</button>`;

  const limit = view.odmLimit || ODM_NAJEDNOU;
  const radky = vyplaty.slice(0, limit).map((v) => {
    const x = vypocetVyplaty(v), i = db.odmeny.vyplaty.indexOf(v), vc = `odmeny.vyplaty.${i}`;
    return `<tr><td>${fmtMesic(v.mesic)}</td><td>${esc(v.jmeno)}<br><span class="muted">${[v.prohlaseni ? 'prohlášení' : '', v.sp ? 'soc.' : '', v.zp ? 'zdrav.' : ''].filter(Boolean).join(', ') || 'bez odvodů'}${v.poznamka ? ' · ' + esc(v.poznamka) : ''}</span></td>
      <td class="num"><input type="number" min="0" step="1" data-path="${vc}.hruba" data-rr value="${v.hruba}" style="width:96px;text-align:right" aria-label="Hrubá odměna"></td>
      <td class="num">${kcOdm(x.spZam + x.zpZam)}</td><td class="num">${kcOdm(x.dan)}<br><span class="muted">${x.danDruh}</span></td><td class="num"><b>${kcOdm(x.cista)}</b></td>
      <td class="num">${kcOdm(x.spObec + x.zpObec)}</td><td class="num">${kcOdm(x.naklad)}</td>
      <td><input type="date" data-path="${vc}.vyplaceno" value="${esc(v.vyplaceno)}" style="width:140px" aria-label="Vyplaceno dne"></td>
      <td><button class="link" data-act="odm-smazat" data-id="${v.id}">smazat</button></td></tr>`;
  }).join('');

  const navrhZas = view.odmNavrh ? (() => {
    const nv = view.odmNavrh;
    const radkyNavrh = (db.zastupitele || []).filter((c) => nv.clenove[c.id] > 0).map((c) =>
      `<tr><td><b>${esc(c.jmeno)}</b> <span class="muted">(${esc(c.funkce)})</span></td><td class="num"><b>${kcOdm(nv.clenove[c.id])}</b>/měs.</td></tr>`).join('');
    return `<div class="hlaska" id="odm-navrh-panel" style="margin:12px 0">
      <b>Náhled odměn načtených z ${esc(nv.nazev)}${nv.ucinnost ? ` (účinnost od ${fmt(nv.ucinnost)})` : ''}</b>
      <table style="margin:8px 0">${radkyNavrh || '<tr><td class="muted">Žádné částky</td></tr>'}</table>
      <p style="margin:8px 0 0;display:flex;gap:8px;flex-wrap:wrap">
        ${nv.ucinnost ? `<button class="btn primary" data-act="odm-navrh-pouzij" data-rezim="zmena">Přidat jako změnu od ${fmt(nv.ucinnost)}</button>` : ''}
        <button class="btn${nv.ucinnost ? '' : ' primary'}" data-act="odm-navrh-pouzij" data-rezim="prepsat">Přepsat základní odměny</button>
        <button class="btn" data-act="odm-navrh-zrusit">Zrušit</button>
      </p>
    </div>`;
  })() : '';

  return `<div class="between"><h1>Odměny zastupitelstva <span class="rok">${r}</span></h1>
      <span><span class="prepinac" style="margin-right:10px"><button data-act="odm-rok" data-o="-1">‹ ${r - 1}</button><button class="on">${r}</button><button data-act="odm-rok" data-o="1">${r + 1} ›</button></span>
        <button class="btn" data-act="odm-csv" title="Stáhnout přehled výplat za zvolené období jako CSV pro účetní">Export CSV</button>
        <button class="btn" data-act="odm-dok">Přehled za období (tisk)</button></span></div>
    <div class="stats" style="margin-top:22px">
      <div><span>Rok ${r} celkem (statistika)</span><b>${kcOdm(stat.celkem.hruba)}</b><small>náklad obce ${kcOdm(stat.celkem.naklad)} · ${stat.pocetVyplacenychMesicu} vypl. + ${stat.pocetPredpoctuMesicu} předp. měs.</small></div>
      <div><span>Vyplaceno (${fmtMesic(od)}–${fmtMesic(po)})</span><b>${kcOdm(s.hruba)}</b><small>náklad obce ${kcOdm(s.naklad)}, ${kolik(vyplaty.length, 'výplata', 'výplaty', 'výplat')}</small></div>
      <div><span>Výhled na rok ${r + 1}</span><b>${kcOdm(statPristi.celkem.hruba)}</b><small>náklad obce ${kcOdm(statPristi.celkem.naklad)} (celých 12 měsíců)</small></div>
    </div>

    <div class="card" id="odm-zapis"><h2>Zapsat výplatu</h2>
      <div class="row" style="align-items:flex-end"><label style="max-width:200px">Za měsíc<input type="month" id="odm-mesic" style="width:100%" value="${esc(view.odmMesic || mesicPlus(mesicTed(), -1))}"></label>
        <label style="max-width:200px">Vyplaceno dne<input type="date" id="odm-datum" style="width:100%" value="${esc(view.odmDatum || dnes())}"></label>
        <p style="margin:0 0 8px"><button class="btn primary" data-act="odm-zapsat">Zapsat výplaty za měsíc</button></p></div>
      ${view.odmHlaska ? `<p class="hlaska" id="odm-hlaska">${esc(view.odmHlaska)}</p>` : ''}
      <p class="muted">Zapíše se odměna každému členovi podle platných sazeb v daném měsíci (včetně poměrového výpočtu při změně v průběhu měsíce); kdo už výplatu za ten měsíc má, se přeskočí.</p>
    </div>

    <div class="card" id="odm-vyplaty"><div class="between" style="flex-wrap:wrap;gap:10px"><h2>Vyplacené odměny</h2>
      <span style="display:inline-flex;align-items:center;gap:12px"><label style="margin:0;display:inline-flex;align-items:center;gap:6px">Od<input type="month" id="odm-od" value="${esc(od)}" style="margin:0"></label><label style="margin:0;display:inline-flex;align-items:center;gap:6px">Do<input type="month" id="odm-do" value="${esc(po)}" style="margin:0"></label></span></div>
      ${radky ? `<table><tr><th>Měsíc</th><th>Člen</th><th class="num">Hrubá</th><th class="num">Pojistné člena</th><th class="num">Daň</th><th class="num">Vyplaceno čistého</th><th class="num">Pojistné obce</th><th class="num">Náklad obce</th><th>Vyplaceno dne</th><th></th></tr>${radky}
        <tr><td colspan="2"><b>Celkem</b></td><td class="num"><b>${kcOdm(s.hruba)}</b></td><td class="num"><b>${kcOdm(s.spZam + s.zpZam)}</b></td><td class="num"><b>${kcOdm(s.dan)}</b></td><td class="num"><b>${kcOdm(s.cista)}</b></td><td class="num"><b>${kcOdm(s.spObec + s.zpObec)}</b></td><td class="num"><b>${kcOdm(s.naklad)}</b></td><td colspan="2"></td></tr></table>
        ${vyplaty.length > limit ? `<p><button class="btn" data-act="odm-dalsi">Zobrazit další (${vyplaty.length - limit})</button></p>` : ''}`
      : '<p class="muted">V tomto období nejsou zapsané žádné výplaty.</p>'}
    </div>

    <div class="card" id="odm-clenove">
      <div class="between" style="flex-wrap:wrap;gap:10px">
        <h2>Měsíční odměny a změny od data účinnosti</h2>
        ${zasedaniSOdmenami.length ? `<span>${zasedaniSOdmenami.map((n) => `<button class="btn" data-act="odm-ze-zasedani" data-z="${esc(n.z.id)}" title="Načte částky a účinnost z usnesení">${esc(`Načíst z ${n.nazev}`)}</button>`).join(' ')}</span>` : ''}
      </div>
      ${navrhZas}
      <label>Usnesení, kterým zastupitelstvo odměny stanovilo<input type="text" data-path="odmeny.usneseni" value="${esc(db.odmeny.usneseni)}" placeholder="např. usnesení č. 7 z ustavujícího zasedání 9. 11. 2026, s účinností od 9. 11. 2026"></label>
      <table><tr><th>Člen</th><th>Odměna měsíčně (Kč)</th><th>Účinnost od</th><th title="Podepsané prohlášení poplatníka k dani (sleva na poplatníka)">Prohlášení</th><th title="Sociální pojištění">Soc. poj.</th><th title="Zdravotní pojištění">Zdrav. poj.</th><th class="num">Čistá měsíčně</th><th class="num">Náklad obce</th></tr>${clenove}</table>
      <p class="muted">Změna od konkrétního dne v měsíci se automaticky dopočítá poměrově podle počtu kalendářních dnů měsíce (od 1. do posledního dne). Výši odměn neuvolněným členům stanoví zastupitelstvo do výše podle nařízení vlády č. 318/2017 Sb. (zákon o obcích § 72 a § 77).</p>
    </div>

    <div class="card" id="odm-statistika">
      <div class="between" style="flex-wrap:wrap;gap:10px">
        <h2>Statistika a předpočet (${r} a ${r + 1})</h2>
        <span class="prepinac">${stBtn('rok', `Měsíce ${r}`)}${stBtn('pristi', `Výhled ${r + 1}`)}${stBtn('clenove', `Podle členů (${r} / ${r + 1})`)}</span>
      </div>
      <p class="muted" style="margin:6px 0 12px">Orientační přehled za měsíce od 1. do posledního dne v měsíci. Zapsané výplaty se berou jako skutečnost, zbývající měsíce roku ${r} i celý rok ${r + 1} se předpočítávají podle aktuálních odměn a naplánovaných změn od data účinnosti (včetně poměrového výpočtu po dnech).</p>
      ${statObsah}
    </div>

    <div class="card" id="odm-sazby"><h2>Sazby pro rok ${r}</h2>
      <div class="row" style="flex-wrap:wrap">${ODM_POLE_SAZEB.map(([k, n, pozn]) => `<label style="min-width:180px">${n}<input type="number" min="0" step="${['sleva', 'limit'].includes(k) ? 1 : 0.1}" data-path="odmeny.sazby.${r}.${k}" data-rr value="${db.odmeny.sazby[r][k] ?? ''}" ${pozn ? `title="${esc(pozn)}"` : ''}></label>`).join('')}</div>
      <p class="muted">Předvyplněné sazby vycházejí ze stavu roku 2026, od roku 2027 je upravená hranice 5 000 Kč. Slevu na poplatníka a procenta pojistného pro rok 2027 je potřeba ověřit, stejně tak v každém dalším roce. Už zapsané výplaty si nesou sazby z doby zápisu.</p>
    </div>

    <div class="card"><h2>Jak se počítá</h2>
      <ul class="hlidky" style="margin:0">
        <li>Odměna člena zastupitelstva je příjem ze závislé činnosti (zákon č. 586/1992 Sb., § 6). S podepsaným prohlášením se sráží záloha 15 % snížená o slevu na poplatníka; bez prohlášení se z odměny pod hranicí sráží konečná srážková daň 15 %, z vyšší odměny záloha bez slevy. Hranici a její navázání na rozhodný příjem je třeba ověřit.</li>
        <li>Odměna se počítá za kalendářní měsíc (od 1. do posledního dne v měsíci). Při změně odměny nebo vzniku nároku v průběhu měsíce se hrubá odměna dopočítá poměrově podle počtu dnů platnosti jednotlivých sazeb.</li>
        <li>Zdravotní pojištění se z odměny odvádí (13,5 %, člen hradí třetinu). Zda obec doplácí pojistné do minimálního vyměřovacího základu, závisí na tom, jak je člen pojištěn jinde: k ověření u zdravotní pojišťovny nebo účetní.</li>
        <li>Sociální pojištění: podle § 5 písm. a) bod 10 zákona č. 187/2006 Sb. jsou i neuvolnění členové zastupitelstva účastni nemocenského a důchodového pojištění, pokud jejich měsíční odměna dosáhne rozhodného příjmu (do konce roku 2024 4 000 Kč, v letech 2025 a 2026 4 500 Kč, od 1. 1. 2027 5 000 Kč podle sdělení MPSV č. 186/2026 Sb.). U odměny pod touto hranicí se SP neodvádí (není-li u člena výslovně zaškrtnuto).</li>
      </ul>
      <p class="muted" style="margin-top:10px">Výpočet je orientační a slouží ke kontrole, statistice a plánování. Rozhodující je mzdové účetnictví obce.</p>
    </div>`;
};

// ---------- dokument k tisku ----------
function dokumentOdmeny(od, po) {
  const vyplaty = vyplatyObdobi(od, po), s = soucetVyplat(vyplaty);
  const radek = (bunky, tucne) => `<tr>${bunky.map((x, i) => `<td${i > 1 ? ' align="right"' : ''}>${tucne ? `<b>${x}</b>` : x}</td>`).join('')}</tr>`;
  const castky = (x) => [kcOdm(x.hruba), kcOdm(x.spZam + x.zpZam), kcOdm(x.dan), kcOdm(x.cista), kcOdm(x.spObec + x.zpObec), kcOdm(x.naklad)];
  const podleClena = new Map();
  for (const v of vyplaty) podleClena.set(v.clen, [...(podleClena.get(v.clen) || []), v]);
  return `<h1>Přehled vyplacených odměn členům zastupitelstva</h1>
    <p class="center">za období ${mesicSlovy(od)} až ${mesicSlovy(po)}, stav ke dni ${fmt(dnes())}</p>
    ${db.odmeny.usneseni ? `<p>Odměny stanovilo zastupitelstvo: ${esc(db.odmeny.usneseni)}</p>` : ''}
    <h2>Souhrn podle členů</h2>
    <table class="doc-table" border="1" cellspacing="0" cellpadding="4" width="100%"><tr><th align="left">Člen</th><th align="left">Výplat</th><th>Hrubá odměna</th><th>Pojistné člena</th><th>Daň</th><th>Čistá</th><th>Pojistné obce</th><th>Náklad obce</th></tr>
      ${[...podleClena.values()].map((seznam) => radek([`${esc(seznam[0].jmeno)}<br><span style="font-size:9pt">${esc(seznam[0].funkce)}</span>`, String(seznam.length), ...castky(soucetVyplat(seznam))])).join('')}
      ${radek(['Celkem', String(vyplaty.length), ...castky(s)], true)}</table>
    <h2 class="kapitola" style="page-break-before:always">Jednotlivé výplaty</h2>
    ${vyplaty.length ? `<table class="doc-table" border="1" cellspacing="0" cellpadding="3" width="100%" style="font-size:9pt"><tr><th align="left">Měsíc</th><th align="left">Člen</th><th>Hrubá</th><th>Pojistné člena</th><th>Daň</th><th>Čistá</th><th>Pojistné obce</th><th>Náklad obce</th></tr>
      ${vyplaty.map((v) => { const x = vypocetVyplaty(v); return radek([fmtMesic(v.mesic), `${esc(v.jmeno)}${v.vyplaceno ? `<br>vypl. ${fmt(v.vyplaceno)}` : ''}`, kcOdm(x.hruba), kcOdm(x.spZam + x.zpZam), `${kcOdm(x.dan)}<br>${x.danDruh}`, kcOdm(x.cista), kcOdm(x.spObec + x.zpObec), kcOdm(x.naklad)]); }).join('')}</table>` : '<p>V tomto období nejsou zapsané žádné výplaty.</p>'}
    <p style="font-size:9.5pt;margin-top:14pt">Pojistné člena = sociální a zdravotní pojištění sražené z odměny; pojistné obce = pojistné placené obcí jako plátcem. Výpočet je orientační, rozhodující je mzdové účetnictví obce.</p>
    <p style="font-size:10pt"><i>Interní dokument. Obsahuje osobní údaje, nezveřejňuje se.</i></p>`;
}

Object.assign(akce, {
  'odm-rok': (d) => { view.odmRok += +d.o; view.odmOd = null; view.odmDo = null; view.odmLimit = null; view.odmHlaska = ''; },
  'odm-stat-tab': (d) => { view.odmStatTab = d.t; },
  'odm-dalsi': () => { view.odmLimit = (view.odmLimit || ODM_NAJEDNOU) + ODM_NAJEDNOU * 2; },
  'odm-ukaz': (d) => { view = { tab: 'odmeny', odmRok: +d.id.slice(0, 4), odmMesic: d.id, cilKarta: 'odm-zapis' }; },
  'odm-zmena-otevrit': (d) => { view.odmZmenaClen = view.odmZmenaClen === d.c ? null : d.c; },
  'odm-zmena-zrusit': () => { view.odmZmenaClen = null; },
  'odm-zmena-ulozit': (d) => {
    const od = ($('#odm-zm-od')?.value || '').trim();
    const castka = Math.max(0, Math.round(+$('#odm-zm-castka')?.value || 0));
    const pozn = ($('#odm-zm-pozn')?.value || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(od)) { alert('Zadejte platné datum účinnosti změny.'); return false; }
    db.odmeny.clenove[d.c] ??= { mesicne: 0, od: '', prohlaseni: false, sp: false, zp: true, zmeny: [] };
    const c = db.odmeny.clenove[d.c];
    c.zmeny ??= [];
    const ex = c.zmeny.find((x) => x.od === od);
    if (ex) { ex.mesicne = castka; ex.poznamka = pozn; }
    else c.zmeny.push({ id: uid(), od, mesicne: castka, poznamka: pozn });
    c.zmeny.sort((a, b) => a.od.localeCompare(b.od));
    view.odmZmenaClen = null;
    ulozit();
  },
  'odm-zmena-smazat': (d) => {
    const c = db.odmeny.clenove[d.c];
    if (!c || !Array.isArray(c.zmeny)) return false;
    const i = c.zmeny.findIndex((x) => x.id === d.id);
    if (i < 0) return false;
    const zm = c.zmeny[i];
    if (!confirm(`Smazat změnu odměny od ${fmt(zm.od)} (${kcOdm(zm.mesicne)}/měs.)?`)) return false;
    c.zmeny.splice(i, 1);
    ulozit();
  },
  'odm-ze-zasedani': (d) => {
    const z = (db.zasedani || []).find((x) => x.id === d.z);
    const navrh = odmenyZeZasedani(z);
    if (!navrh) { alert('V tomto zasedání se nepodařilo najít částky odměn.'); return false; }
    view.odmNavrh = navrh;
  },
  'odm-navrh-pouzij': (d) => {
    const navrh = view.odmNavrh;
    if (!navrh) return false;
    const jakoZmenu = d.rezim === 'zmena' && !!navrh.ucinnost;
    const n = aplikujOdmenyZeZasedani(navrh, jakoZmenu);
    view.odmNavrh = null;
    view.odmHlaska = `Načteny odměny z ${navrh.nazev} pro ${kolik(n, 'člena', 'členy', 'členů')}${navrh.ucinnost ? ` (účinnost od ${fmt(navrh.ucinnost)})` : ''}.`;
    ulozit();
  },
  'odm-navrh-zrusit': () => { view.odmNavrh = null; },
  'odm-csv': () => {
    const r = view.odmRok, od = view.odmOd || `${r}-01`, po = view.odmDo || `${r}-12`;
    const vyplaty = vyplatyObdobi(od, po);
    if (!vyplaty.length) { alert('V tomto období nejsou zapsané žádné výplaty k exportu.'); return false; }
    const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const radky = [
      ['Měsíc', 'Člen', 'Funkce', 'Hrubá', 'SP člen', 'ZP člen', 'Daň', 'Čistá', 'SP obec', 'ZP obec', 'Náklad obce', 'Vyplaceno dne'].map(q).join(';'),
      ...vyplaty.map((v) => [v.mesic, v.jmeno, v.funkce, v.hruba, v.spZam, v.zpZam, v.dan, v.cista, v.spObec, v.zpObec, v.naklad, v.datum || ''].map(q).join(';')),
    ];
    ulozitSoubor(new Blob(['\ufeff' + radky.join('\r\n')], { type: 'text/csv;charset=utf-8' }), `Odmeny-${od}-az-${po}.csv`);
    return false;
  },
  'odm-zapsat': () => {
    const mesic = $('#odm-mesic').value, datum = $('#odm-datum').value;
    if (!/^\d{4}-\d{2}$/.test(mesic)) { alert('Vyberte měsíc, za který se odměny vyplácejí.'); return false; }
    if (!clenoveSOdmenou().length) { alert('Nikdo nemá vyplněnou měsíční odměnu. Vyplňte ji v tabulce Měsíční odměny.'); return false; }
    const n = zapisVyplatyMesice(mesic, datum || dnes());
    view.odmMesic = mesic;
    view.odmHlaska = n ? `Za ${mesicSlovy(mesic)} ${tvar(n, 'zapsána', 'zapsány', 'zapsáno')} ${kolik(n, 'výplata', 'výplaty', 'výplat')}.` : `Za ${mesicSlovy(mesic)} už mají výplatu zapsanou všichni členové s odměnou (nebo v tomto měsíci ještě odměna nenáleží).`;
    if (n) ulozit();
  },
  'odm-smazat': (d) => {
    const v = db.odmeny.vyplaty.find((x) => x.id === d.id);
    if (!confirm(`Smazat výplatu odměny ${v.jmeno} za ${mesicSlovy(v.mesic)}?`)) return false;
    db.odmeny.vyplaty.splice(db.odmeny.vyplaty.indexOf(v), 1); ulozit();
  },
  'odm-dok': () => {
    const r = view.odmRok, od = view.odmOd || `${r}-01`, po = view.odmDo || `${r}-12`;
    otevritDokument({ nazev: `Odmeny-zastupitelstva-${od}-az-${po}`, html: dokumentOdmeny(od, po), pozn: 'Interní dokument s osobními údaji. Na web ani úřední desku nepatří.' });
    return 'nahoru';
  },
});

document.addEventListener('change', (e) => {
  if (e.target.id === 'odm-od' || e.target.id === 'odm-do') {
    const od = $('#odm-od').value, po = $('#odm-do').value;
    if (/^\d{4}-\d{2}$/.test(od)) view.odmOd = od;
    if (/^\d{4}-\d{2}$/.test(po)) view.odmDo = po;
    render();
  }
  if (e.target.id === 'odm-mesic') view.odmMesic = e.target.value;
  if (e.target.id === 'odm-datum') view.odmDatum = e.target.value;
});

ZDROJE_HLEDANI.push(() => {
  if (!db.odmeny) return [];
  const out = [{ oblast: 'Odměny zastupitelstva', text: 'Odměny zastupitelstva', popis: db.odmeny.usneseni || 'statistika, výhled, měsíční odměny, výplaty', dalsi: 'odmena odmeny vyplata dan pojistne statistika', odkaz: { act: 'odm-ukaz', id: mesicPlus(mesicTed(), -1) } }];
  for (const c of db.zastupitele || []) {
    const n = db.odmeny.clenove?.[c.id];
    if (n && (+n.mesicne > 0 || (n.zmeny || []).length)) {
      out.push({ oblast: 'Odměny zastupitelstva', text: `${c.jmeno} – odměna`, popis: `${kcOdm(n.mesicne || 0)}/měs. · ${c.funkce || ''}`, dalsi: `${c.jmeno} ${c.funkce || ''} odmena`, odkaz: { act: 'odm-ukaz', id: mesicPlus(mesicTed(), -1) } });
    }
  }
  return out;
});
