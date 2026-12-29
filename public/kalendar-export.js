// Export kalendare do souboru .ics (iCalendar), ktery jde nahrat do Google Kalendare, Outlooku nebo telefonu.
// Je to jednorazovy export, ne synchronizace: po zmenach v aplikaci se soubor vytvori a nahraje znovu.
// Udalosti maji stale oznaceni (UID), takze opakovany import do stejneho kalendare polozky aktualizuje misto zdvojeni.
const ICS_TZ = `BEGIN:VTIMEZONE\r\nTZID:Europe/Prague\r\nBEGIN:DAYLIGHT\r\nTZOFFSETFROM:+0100\r\nTZOFFSETTO:+0200\r\nTZNAME:CEST\r\nDTSTART:19700329T020000\r\nRRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU\r\nEND:DAYLIGHT\r\nBEGIN:STANDARD\r\nTZOFFSETFROM:+0200\r\nTZOFFSETTO:+0100\r\nTZNAME:CET\r\nDTSTART:19701025T030000\r\nRRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU\r\nEND:STANDARD\r\nEND:VTIMEZONE`;
const icsText = (t) => String(t || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
const icsDen = (d) => d.replace(/-/g, '');
const icsCas = (d, cas) => `${icsDen(d)}T${cas.replace(':', '')}00`;
// radek nejvys 75 bajtu, pokracovani zacina mezerou (RFC 5545)
function icsRadek(r) {
  const out = [];
  let kus = '', bajtu = 0;
  for (const znak of r) {
    const n = new TextEncoder().encode(znak).length;
    if (bajtu + n > (out.length ? 74 : 75)) { out.push(kus); kus = ''; bajtu = 0; }
    kus += znak; bajtu += n;
  }
  out.push(kus);
  return out.join('\r\n ');
}
const ICS_OPAKOVANI = { tyden: 'FREQ=WEEKLY', '2tydny': 'FREQ=WEEKLY;INTERVAL=2', mesic: 'FREQ=MONTHLY', rok: 'FREQ=YEARLY' };

// Polozky kalendare k prenosu ven (soubor .ics i Google Kalendar): jednorazove polozky v obdobi od–do,
// opakovane udalosti jako jedna polozka s pravidlem opakovani. { uid, den, cas, konec | denDo, text, popis, pravidlo, vyjimky }
function kalendarPolozky(od, doDne) { return sPameti(() => polozkyObdobi(od, doDne)); }
function polozkyObdobi(od, doDne) {
  const out = [];
  const pridej = ({ uid, den, cas, casDo, text, popis, pravidlo, vyjimky }) => {
    const p = { uid, den, text: text || 'Událost' };
    // bez konce se pocita hodina; udalost zacinajici po 23. hodine konci s koncem dne (pres pulnoc se neprenasi)
    if (cas) { const h = +cas.slice(0, 2); p.cas = cas; p.konec = /^\d{2}:\d{2}$/.test(casDo || '') && casDo > cas ? casDo : h < 23 ? `${pad(h + 1)}:${cas.slice(3, 5)}` : '23:59'; } else p.denDo = plusDny(den, 1);
    if (popis) p.popis = popis;
    if (pravidlo) { p.pravidlo = pravidlo; if (vyjimky.length) p.vyjimky = vyjimky; }
    out.push(p);
  };
  // opakovane i jednorazove udalosti z kalendare (uredni hodiny, svozy, vlastni udalosti)
  for (const e of db.udalosti) {
    if (!e.datum) continue;
    const konecRady = e.do || '';
    if (e.opakovani ? (konecRady && konecRady < od) || e.datum > doDne : e.datum < od || e.datum > doDne) continue;
    const cas = /^\d{2}:\d{2}$/.test(e.cas || '') ? e.cas : '';
    let pravidlo = ICS_OPAKOVANI[e.opakovani] || '';
    // konec rady: u celodenni udalosti den, u udalosti s casem okamzik ve svetovem case (konec dne)
    if (pravidlo && konecRady) pravidlo += cas ? `;UNTIL=${icsDen(konecRady)}T225959Z` : `;UNTIL=${icsDen(konecRady)}`;
    // Uredni den ve svatek odpada. Vyjimky se pocitaji od zacatku rady (nejvys tri roky zpet), ne od zacatku obdobi:
    // jinak by se s kazdym novym mesicem v kalendari zpetne objevily uredni hodiny o uz probehlych svatcich.
    const vyjimky = [];
    if (pravidlo && e.typ === 'urad') {
      const prvni = e.datum > plusDny(od, -1100) ? e.datum : plusDny(od, -1100), posledni = konecRady && konecRady < doDne ? konecRady : doDne;
      for (let r = +prvni.slice(0, 4); r <= +posledni.slice(0, 4); r++) for (const d of Object.keys(svatky(r)).sort()) if (d >= prvni && d <= posledni && vyskyt(e, d)) vyjimky.push(d);
    }
    pridej({ uid: `e-${e.id}`, den: e.datum, cas, casDo: e.casDo, text: e.nazev, popis: e.popis, pravidlo, vyjimky });
  }
  // vse ostatni (zasedani, terminy, lhuty, ukoly, splatnosti) den po dni; svatky a udalosti z rady vyse se vynechaji
  const jednotlive = [];
  const kolikrat = new Map();
  for (let d = od; d <= doDne; d = plusDny(d, 1)) {
    for (const p of polozkyDne(d)) {
      if (p.typ === 'svatek' || p.e) continue;
      jednotlive.push([p, d]);
      kolikrat.set(p.key, (kolikrat.get(p.key) || 0) + 1);
    }
  }
  // Oznaceni polozky (UID) je jeji klic bez data: kdyz se termin posune, v kalendari se posune taky a nezustane tam
  // i na puvodnim dni (pri opakovanem importu souboru .ics by jinak pribyval). Jen polozka, ktera je v obdobi
  // ve vice dnech pod stejnym klicem, ma v oznaceni i den.
  for (const [p, d] of jednotlive) {
    pridej({ uid: (kolikrat.get(p.key) === 1 ? `${p.key}` : `${p.key}-${d}`).replace(/[^\w.-]/g, '_'), den: d, cas: /^\d{2}:\d{2}$/.test(p.cas || '') ? p.cas : '', casDo: p.casDo, text: `${p.hotovo ? '✓ ' : ''}${p.text}`, popis: p.popis });
  }
  return out;
}

function kalendarIcs(od, doDne) {
  const razitko = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const udalosti = kalendarPolozky(od, doDne).map((p) => {
    // zakonceni UID se nesmi menit: kalendar podle nej pozna drive vlozene udalosti
    const r = ['BEGIN:VEVENT', `UID:${p.uid}@${PROFIL.uid || 'obecni-agenda'}`, `DTSTAMP:${razitko}`];
    if (p.cas) r.push(`DTSTART;TZID=Europe/Prague:${icsCas(p.den, p.cas)}`, `DTEND;TZID=Europe/Prague:${icsCas(p.den, p.konec)}`);
    else r.push(`DTSTART;VALUE=DATE:${icsDen(p.den)}`, `DTEND;VALUE=DATE:${icsDen(p.denDo)}`);
    if (p.pravidlo) r.push(`RRULE:${p.pravidlo}`);
    for (const v of p.vyjimky || []) r.push(p.cas ? `EXDATE;TZID=Europe/Prague:${icsCas(v, p.cas)}` : `EXDATE;VALUE=DATE:${icsDen(v)}`);
    r.push(`SUMMARY:${icsText(p.text)}`);
    if (p.popis) r.push(`DESCRIPTION:${icsText(p.popis)}`);
    r.push('END:VEVENT');
    return r.map(icsRadek).join('\r\n');
  });
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Obecni agenda//CS', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    icsRadek(`X-WR-CALNAME:${icsText(nazevObceCely())}`), 'X-WR-TIMEZONE:Europe/Prague', ICS_TZ, ...udalosti, 'END:VCALENDAR'].join('\r\n') + '\r\n';
}

// obdobi exportu: od zacatku minuleho mesice na 18 mesicu dopredu
function obdobiExportu() {
  const ted = new Date();
  return [iso(new Date(ted.getFullYear(), ted.getMonth() - 1, 1)), iso(new Date(ted.getFullYear(), ted.getMonth() + 18, 0))];
}

Object.assign(akce, {
  'kal-export': () => { view.kalExport = !view.kalExport; },
  'kal-export-stahnout': () => {
    const [od, doDne] = obdobiExportu();
    const text = kalendarIcs(od, doDne);
    ulozitSoubor(new Blob([text], { type: 'text/calendar;charset=utf-8' }), `Kalendar-${db.obec.nazev || 'obec'}-${dnes()}.ics`);
    return false;
  },
});

function vKalendarExport() {
  if (!view.kalExport) return '';
  const [od, doDne] = obdobiExportu();
  return `<div class="card noprint ${objeveni('kal-export')}" id="kal-export"><div class="between"><h2>Google Kalendář a export</h2><button class="link" data-act="kal-export">zavřít</button></div>
    ${vGoogleKalendar()}
    <h3 style="margin-top:22px">Soubor .ics (jednorázově)</h3>
    <p style="margin-top:6px">Soubor se zasedáními, termíny, lhůtami, úkoly, splatnostmi a událostmi od ${fmt(od)} do ${fmt(doDne)} pro Outlook, telefon nebo ruční import do Google Kalendáře (Nastavení → Import a export). Po změnách v aplikaci je potřeba export zopakovat.</p>
    <p><button class="btn" data-act="kal-export-stahnout">Stáhnout soubor .ics</button></p></div>`;
}
