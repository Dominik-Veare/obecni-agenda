// Naplni PRAZDNOU slozku vymyslenymi daty obce, aby slo aplikaci vyzkouset bez skutecnych udaju:
//   node zkousky/fiktivni-data.js <slozka dat> [<slozka skeneru>]
// Lide, firmy, castky i dokumenty jsou smyslene, data se pocitaji od dnesniho dne. Do slozky, ve ktere uz neco je,
// skript nic nezapise. Zaznamy zakladaji funkce samotne aplikace (v prohlizeci), takze maji vzdy jeji aktualni podobu.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { PDFDocument } = require('pdf-lib');
const { spustServer, vychozi, stranka, ulozeno, hlavni } = require('./spolecne');

const [cil, skener] = process.argv.slice(2).map((x) => path.resolve(x));
if (!cil) { console.error('Zadejte prázdnou složku pro data: node zkousky/fiktivni-data.js <složka dat> [<složka skeneru>]'); process.exit(3); }
for (const s of [cil, skener].filter(Boolean)) if (fs.existsSync(s) && fs.readdirSync(s).length) { console.error(`Složka ${s} není prázdná, nic se nezapsalo.`); process.exit(3); }

const LIDE = [['Karel Dubský', 'starosta'], ['Marie Lipová', 'místostarostka'], ['Tomáš Javor', 'předseda finančního výboru'], ['Eva Habrová', 'předsedkyně kontrolního výboru'], ['Pavel Buček', 'člen zastupitelstva'], ['Hana Jasanová', 'členka zastupitelstva'], ['Jiří Modřín', 'člen zastupitelstva']];

// Spisy: [den roku v procentech uplynule casti roku, zpusob doruceni ('' = vlastni podnet), od koho, vec, spisovy znak, skartace, dalsi]
// dalsi: pdf / word / sken = priloha [nazev, radky], odpoved = text dopisu, podano = druh podani, vyrizeno: false = v reseni,
//        papir: false = jeste neni v sanonu, bezZnaku, zruseno = duvod, mezera = pred spisem se vynecha cislo
const SPISY = [
  [1, 'datová schránka', 'Krajský úřad, odbor kontroly', 'Zpráva o výsledku přezkoumání hospodaření', '2.2', 'A/10', { pdf: ['Zprava-o-prezkoumani.pdf', ['Při přezkoumání hospodaření nebyly zjištěny závažné chyby a nedostatky.', 'Doporučení: doplnit inventurní soupis drobného majetku v hasičské zbrojnici.']] }],
  [4, 'pošta', 'Alois Vrba, Ukázková 12', 'Žádost o povolení kácení lípy u rybníka', '5.2', 'V/5', { podano: 'zadost', sken: ['zadost-kaceni.pdf', ['Vážený pane starosto,', 'žádám o povolení kácení vzrostlé lípy na pozemku', 'parc. č. 118/2 u rybníka. Strom je nakloněný', 'nad cestu a při větru z něj padají větve.', 'Obvod kmene ve výšce 130 cm: 142 cm.', 'Alois Vrba']], odpoved: 'Vážený pane Vrbo,\n\npo místním šetření obec povoluje kácení jedné lípy na pozemku parc. č. 118/2. Kácení proveďte v době vegetačního klidu a do konce příštího roku vysaďte náhradou jeden listnatý strom.' }],
  [7, 'e-mail', 'Svozová firma Zelený vůz', 'Harmonogram svozu odpadu', '5.1', 'S/5', { pdf: ['Harmonogram-svozu.pdf', ['Směsný odpad: každý sudý čtvrtek od 7 hodin.', 'Plasty: první pondělí v měsíci. Papír: třetí pondělí v měsíci.', 'Mobilní svoz nebezpečného odpadu: 17. dubna, stanoviště u hasičské zbrojnice.']] }],
  [10, '', '', 'Plán inventur majetku obce', '2.5', 'S/5', { zaznam: 'Inventarizační komise: Tomáš Javor, Hana Jasanová. Fyzická inventura proběhne do konce ledna.' }],
  [13, 'pošta', 'Božena Šípková, Ukázková 27', 'Stížnost na hluk ze zkušebny', '4.2', 'V/5', { podano: 'stiznost', sken: ['stiznost-hluk.pdf', ['Stížnost', 'Stěžuji si na hlasitou hudbu ze zkušebny', 'v bývalé škole. Kapela zkouší do půlnoci', 'každý pátek a sobotu. Prosím o nápravu.', 'Božena Šípková']], odpoved: 'Vážená paní Šípková,\n\nstížnost obec posoudila jako důvodnou. S kapelou jsme se dohodli, že zkoušky budou končit nejpozději ve 21 hodin. Pokud by se hluk opakoval, dejte nám prosím vědět.' }],
  [16, 'e-mail', 'Jan Ořech', 'Žádost o informace: náklady na zimní údržbu', '4.3', 'S/5', { podano: 'info106', odpoved: 'Vážený pane Ořechu,\n\nobec v loňském roce zaplatila za zimní údržbu místních komunikací 48 200 Kč. Práce zajišťovala firma Pluh a syn podle smlouvy zveřejněné na webu obce.' }],
  [20, 'datová schránka', 'Stavební úřad', 'Oznámení o zahájení řízení, novostavba garáže', '4.6', 'V/5', { pdf: ['Oznameni-rizeni.pdf', ['Stavební úřad oznamuje zahájení řízení o povolení záměru: novostavba garáže na pozemku parc. č. 84/1.', 'Účastníci mohou uplatnit námitky do 15 dnů od doručení.']], zpusob: 'vzetím na vědomí' }],
  [24, 'osobně', 'Jezdecký klub Podkova', 'Žádost o pronájem louky u potoka', '3.2', 'V/5', { word: ['Zadost-o-pronajem.docx', ['Žádost o pronájem pozemku', 'Jezdecký klub Podkova žádá o pronájem obecní louky parc. č. 212 pro pastvu koní.', 'Navrhujeme nájemné 6 000 Kč ročně na dobu pěti let. Ohradník postavíme na vlastní náklady.']], odpoved: 'Vážení,\n\nzáměr obce pronajmout pozemek parc. č. 212 byl zveřejněn na úřední desce. O nájmu rozhodne zastupitelstvo na nejbližším zasedání, o výsledku vás budeme informovat.' }],
  [27, 'e-mail', 'Reklamní studio Leták', 'Nabídka tisku kalendářů', '6.1', 'S/3', { zpusob: 'vzetím na vědomí' }],
  [30, 'e-mail', 'Reklamní studio Leták', 'Nabídka tisku kalendářů', '6.1', 'S/3', { zruseno: 'zapsáno dvakrát, platí předchozí číslo' }],
  [33, 'datová schránka', 'Hasičský záchranný sbor', 'Kontrola požární nádrže', '5.5', 'V/5', { pdf: ['Zaznam-o-kontrole.pdf', ['Požární nádrž je napuštěna na 90 % objemu.', 'Závada: chybí označení čerpacího stanoviště. Odstraňte do 60 dnů.']] }],
  [36, 'pošta', 'Spolek přátel hudby', 'Žádost o dotaci na letní slavnost', '5.6', 'V/5', { sken: ['zadost-dotace-spolek.pdf', ['Žádost o dotaci z rozpočtu obce', 'Spolek přátel hudby žádá o příspěvek', '15 000 Kč na uspořádání letní slavnosti.', 'Peníze použijeme na pronájem pódia', 'a honorář dechového orchestru.']], odpoved: 'Vážení,\n\nzastupitelstvo schválilo dotaci ve výši 12 000 Kč. Smlouvu najdete v příloze, podepsanou ji prosím vraťte na obecní úřad.' }],
  [40, 'e-podatelna', 'Lucie Trnková', 'Podnet: rozbitá lampa u zastávky', '5.3', 'S/5', { podano: 'podnet', zpusob: 'jinak' }],
  [44, '', '', 'Kontrola dětského hřiště', '3.6', 'S/5', { zaznam: 'Roční kontrola hřiště: houpačka má prasklé sedátko, ostatní prvky jsou bez závad. Sedátko objednáno.', mezera: true }],
  [47, 'datová schránka', 'Katastrální úřad', 'Vyrozumění o provedeném vkladu', '3.1', 'A/10', { pdf: ['Vyrozumeni-o-vkladu.pdf', ['Vklad vlastnického práva k pozemku parc. č. 305/4 ve prospěch obce byl proveden.']], zpusob: 'vzetím na vědomí' }],
  [51, 'e-mail', 'Pojišťovna Deštník', 'Dodatek k pojištění obecního majetku', '3.6', 'S/5', { pdf: ['Dodatek-pojisteni.pdf', ['Pojistná částka budovy obecního úřadu se zvyšuje na 9 500 000 Kč.', 'Roční pojistné po změně: 21 480 Kč.']] }],
  [55, 'pošta', 'Vodárenská společnost Pramen', 'Rozbor pitné vody z veřejné studny', '5.3', 'S/5', { sken: ['rozbor-vody.pdf', ['Protokol o rozboru vody', 'Odběrné místo: veřejná studna na návsi', 'Dusičnany: 38 mg/l, limit 50 mg/l', 'Koliformní bakterie: nenalezeny', 'Vzorek vyhovuje požadavkům vyhlášky.']], zpusob: 'záznamem na dokumentu' }],
  [60, 'osobně', 'Rodina Olšova', 'Přihláška k místnímu poplatku za odpad', '2.9', 'S/10', { zpusob: 'záznamem na dokumentu' }],
  [64, 'datová schránka', 'Policie ČR', 'Žádost o součinnost: záznam z kamery', '6.1', 'S/3', { odpoved: 'K žádosti sdělujeme, že obec v uvedené lokalitě kamerový systém neprovozuje a záznam nemá k dispozici.' }],
  [68, 'e-mail', 'Projektová kancelář Rýsovadlo', 'Nabídka projektu opravy chodníku', '3.5', 'V/10', { pdf: ['Nabidka-chodnik.pdf', ['Cena projektové dokumentace: 74 000 Kč bez DPH.', 'Termín dodání: 90 dnů od podpisu smlouvy.', 'Součástí je projednání se správcem silnice a správci sítí.']], projekt: true }],
  [72, 'e-mail', 'Stavby Cihlička', 'Nabídka na opravu chodníku', '3.4', 'S/10', { pdf: ['Cenova-nabidka-Cihlicka.pdf', ['Oprava chodníku v délce 140 m ze zámkové dlažby včetně obrubníků.', 'Cena celkem: 612 000 Kč včetně DPH. Záruka 60 měsíců.']], projekt: true, bezZnaku: true }],
  [76, 'pošta', 'Obyvatelé ulice Ke mlýnu', 'Petice za snížení rychlosti u školky', '4.2', 'V/5', { podano: 'petice', sken: ['petice-rychlost.pdf', ['PETICE', 'My, níže podepsaní občané, žádáme', 'o umístění zpomalovacího prahu a značky', 'zóna 30 v ulici Ke mlýnu u mateřské školky.', 'Počet podpisů: 34']], odpoved: 'Vážení občané,\n\nobec petici projednala. Požádali jsme silniční správní úřad o stanovení nejvyšší dovolené rychlosti 30 km/h a o vyjádření k umístění zpomalovacího prahu.' }],
  [80, 'datová schránka', 'Ministerstvo pro obce', 'Metodika k evidenci spisů', '6.2', 'A/10', { pdf: ['Metodika.pdf', ['Podací deník se na konci roku uzavírá záznamem o posledním pořadovém čísle.']], zpusob: 'vzetím na vědomí', bezZnaku: true }],
  [84, 'e-mail', 'Elektro Jiskra', 'Revizní zpráva elektroinstalace obecního úřadu', '3.6', 'S/5', { word: ['Revizni-zprava.docx', ['Zpráva o revizi elektrického zařízení', 'Zjištěné závady: chybí krytka zásuvky v archivu.', 'Zařízení je schopno bezpečného provozu. Další revize za pět let.']], papir: false }],
  [88, 'datová schránka', 'Krajský úřad, odbor dotací', 'Výzva k doplnění žádosti o dotaci', '2.8', 'V/10', { pdf: ['Vyzva-k-doplneni.pdf', ['Doplňte položkový rozpočet stavby a doklad o vlastnictví pozemku parc. č. 401/1.', 'Lhůta k doplnění: 30 dnů od doručení.']], vyrizeno: false, lhuta: 12, projekt: true, papir: false }],
  [91, 'pošta', 'Alois Vrba, Ukázková 12', 'Žádost o opravu cesty k zahradám', '5.3', 'S/5', { podano: 'podnet', vyrizeno: false, original: true }],
  [94, 'e-mail', 'Klára Březinová', 'Žádost o informace: odměny zastupitelů', '4.3', 'S/5', { podano: 'info106', vyrizeno: false, papir: false }],
  [96, '', '', 'Oznámení o přerušení dodávky vody', '5.3', 'S/5', { koncept: 'Vážení občané,\n\nve středu od 8 do 14 hodin nepoteče v horní části obce voda kvůli výměně šoupátka. Náhradní cisterna bude stát na návsi.', vyrizeno: false, papir: false }],
  [98, 'osobně', 'Včelaři Medník', 'Žádost o umístění úlů na obecním pozemku', '5.2', 'V/5', { vyrizeno: false, original: true, bezZnaku: true }],
];
const LONI = ['Rozpočet svazku obcí', 'Žádost o pokácení ovocných stromů', 'Pozvánka na školení účetních', 'Nabídka zimní údržby', 'Vyúčtování elektřiny', 'Žádost o užití znaku obce', 'Oznámení o kontrole komína', 'Dotazník statistického úřadu'];

// ---------- prilohy ----------
const bunkaHtml = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;');
async function pdfText(p, od, vec, radky) {
  await p.setContent(`<body style="font:13pt/1.6 Arial;margin:50px"><p><b>${bunkaHtml(od || 'Obec')}</b></p><h2>${bunkaHtml(vec)}</h2>${radky.map((r) => `<p>${bunkaHtml(r)}</p>`).join('')}<p style="margin-top:60px;color:#777;font-size:9pt">Smyšlený dokument pro vyzkoušení aplikace.</p>`);
  return p.pdf({ format: 'A4' });
}
// list, jaky vyjde ze skeneru: jen obrazek, lehce nakrivo
async function pdfSken(p, radky) {
  await p.setViewportSize({ width: 1000, height: 1414 });
  await p.setContent(`<body style="margin:0;background:#f6f4ee"><div style="padding:130px 100px;font:30px/1.9 Arial;color:#222;transform:rotate(.4deg)">${radky.map((r) => `<div>${bunkaHtml(r)}</div>`).join('')}<div style="margin-top:90px;font-size:18px;color:#666">Smyšlený dokument pro vyzkoušení aplikace</div></div>`);
  const pdf = await PDFDocument.create(), obr = await pdf.embedJpg(await p.screenshot({ type: 'jpeg', quality: 80 }));
  pdf.addPage([595, 842]).drawImage(obr, { x: 0, y: 0, width: 595, height: 842 });
  return Buffer.from(await pdf.save());
}
function docx(radky) {
  const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', O = 'http://schemas.openxmlformats.org';
  const soubory = [
    ['[Content_Types].xml', `${X}<Types xmlns="${O}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`],
    ['_rels/.rels', `${X}<Relationships xmlns="${O}/package/2006/relationships"><Relationship Id="rId1" Type="${O}/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`],
    ['word/document.xml', `${X}<w:document xmlns:w="${O}/wordprocessingml/2006/main"><w:body>${radky.map((r) => `<w:p><w:r><w:t>${bunkaHtml(r)}</w:t></w:r></w:p>`).join('')}</w:body></w:document>`],
  ];
  const casti = [], seznam = []; let od = 0;
  for (const [nazev, text] of soubory) {
    const n = Buffer.from(nazev), t = Buffer.from(text), h = Buffer.alloc(30), c = Buffer.alloc(46);
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x21, 12); h.writeUInt32LE(zlib.crc32(t), 14); h.writeUInt32LE(t.length, 18); h.writeUInt32LE(t.length, 22); h.writeUInt16LE(n.length, 26);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); h.copy(c, 6, 4, 30); c.writeUInt32LE(od, 42);
    casti.push(h, n, t); seznam.push(c, n); od += 30 + n.length + t.length;
  }
  const s = Buffer.concat(seznam), k = Buffer.alloc(22);
  k.writeUInt32LE(0x06054b50, 0); k.writeUInt16LE(soubory.length, 8); k.writeUInt16LE(soubory.length, 10); k.writeUInt32LE(s.length, 12); k.writeUInt32LE(od, 16);
  return Buffer.concat([...casti, s, k]);
}

// ---------- evidence (bezi v okne aplikace) ----------
function naplnSpisy({ SPISY, LONI }) {
  const r = letosniRok(), dni = Math.max(1, Math.round((datum(dnes()) - datum(`${r}-01-01`)) / 86400000)), prilohy = [];
  const cas = (d, h = 9) => new Date(`${d}T${String(h).padStart(2, '0')}:15:00`).toISOString();
  const max = (d) => (d > dnes() ? dnes() : d);
  // protokol dostane data spisu, ne dnesni
  const srovnejProtokol = (z, konec) => z.protokol.forEach((x, i) => { x.cas = cas(i === z.protokol.length - 1 && konec ? konec : z.datum, 9 + i); });
  LONI.forEach((vec, i) => {
    const d = `${r - 1}-${String(i + 2).padStart(2, '0')}-1${i}`;
    const z = novySpis({ rok: r - 1, datum: d, zpusob: 'e-mail', odesilatel: `Vymyšlený odesílatel ${i + 1}`, vec, spisZnak: '6.1', skart: 'S/3', vyrizeno: plusDny(d, 9), zpusobVyrizeni: 'vzetím na vědomí' });
    const dok = pridejDokument(z, { zpusob: 'e-mail', datum: d, kdo: z.odesilatel, popis: vec });
    sanonOznac(dok, 1); dok.vytisteno = plusDny(d, 9); srovnejProtokol(z, z.vyrizeno);
  });
  (db.posta.uzaverky ??= {})[r - 1] = { den: `${r - 1}-12-31`, cislo: LONI.length, kdo: db.zastupitele[1].jmeno };
  db.posta.uzaviraKdo = db.zastupitele[1].jmeno;
  const projektove = [];
  for (const [kdy, zpusob, kdo, vec, znak, skart, o] of SPISY) {
    const d = plusDny(`${r}-01-01`, Math.floor(dni * kdy / 100)), vlastni = !zpusob;
    const z = novySpis({ rok: r, poradi: dalsiPoradi(r) + (o.mezera ? 1 : 0), datum: d, smer: vlastni ? 'vlastni' : 'doruceny', zpusob, odesilatel: kdo, vec, spisZnak: o.bezZnaku ? '' : znak, skart: o.bezZnaku ? '' : skart, vyrizuje: db.zastupitele[1].jmeno, ...(o.podano ? { druh: o.podano } : {}) });
    const dok = vlastni ? null : pridejDokument(z, { zpusob, datum: d, kdo, popis: vec, cj: zpusob === 'datová schránka' ? `UK/${1000 + z.poradi * 37}/${r}` : '' });
    for (const typ of ['pdf', 'word', 'sken']) if (o[typ]) { dok.soubory.push(o[typ][0]); prilohy.push({ dok: dok.id, typ, nazev: o[typ][0], radky: o[typ][1], od: kdo, vec }); }
    if (o.zaznam) pridejDokument(z, { smer: 'vlastni', datum: d, popis: vec, druhDok: 'zaznam', text: o.zaznam });
    if (o.koncept) pridejDokument(z, { smer: 'odeslany', datum: d, popis: vec, kdo: 'občané obce', druhDok: 'oznameni', text: o.koncept });
    if (o.odpoved) {
      const den = max(plusDny(d, 11)), od = pridejDokument(z, { smer: 'odeslany', datum: den, kdo, popis: `Odpověď: ${vec}`, druhDok: 'dopis', text: o.odpoved });
      oznacVypraveno(z, od, { zpusob: zpusob === 'datová schránka' ? zpusob : zpusob === 'e-mail' ? 'e-mail' : 'pošta', komu: kdo }); od.vypraveno.datum = den;
    }
    if (o.podano) z.lhuta = lhutaPodani(z); else if (o.lhuta) z.lhuta = plusDny(dnes(), o.lhuta);
    if (o.zruseno) { z.zruseno = { den: max(plusDny(d, 1)), duvod: o.zruseno }; zapisProtokol(z, `Spis zrušen: ${o.zruseno}`); }
    else if (o.vyrizeno !== false) { z.vyrizeno = max(plusDny(d, 12)); z.zpusobVyrizeni = o.zpusob || (o.odpoved ? 'dokumentem' : 'vzetím na vědomí'); zapisProtokol(z, `Spis vyřízen ${z.zpusobVyrizeni}`); }
    if (o.papir !== false && !o.original) for (const x of z.dokumenty) { sanonOznac(x, 1); x.vytisteno = max(plusDny(d, 13)); }
    if (o.projekt) projektove.push(z.id);
    srovnejProtokol(z, z.vyrizeno || (z.zruseno && z.zruseno.den));
  }
  const pul = Math.floor(db.posta.zaznamy.filter((z) => z.rok === r).length / 2);
  db.posta.sanony.push({ id: uid(), rok: r - 1, nazev: 'Spisy', od: 1, do: LONI.length, misto: 'archiv, regál 1', sirka: 39 },
    { id: uid(), rok: r, nazev: 'Spisy 1. díl', od: 1, do: pul, misto: 'kancelář, skříň 2', sirka: 61 }, { id: uid(), rok: r, nazev: 'Spisy 2. díl', od: pul + 1, do: '', misto: 'kancelář, skříň 2', sirka: 61 });
  db.posta.kontakty.push(...[['Svozová firma Zelený vůz', 'dispecink@zelenyvuz.example'], ['Stavby Cihlička', 'nabidky@cihlicka.example'], ['Spolek přátel hudby', 'spolek@hudba.example']].map(([jmeno, email]) => ({ id: uid(), jmeno, email, schranka: '', poznamka: 'smyšlený kontakt' })));
  novaPisemnost({ druhDok: 'potvrzeni', datum: plusDny(dnes(), -9), kdo: 'Rodina Olšova', popis: 'Potvrzení o zaplacení poplatku za odpady', text: 'Obec potvrzuje, že poplatek za odpady byl za letošní rok zaplacen v plné výši.' });
  return { prilohy, projektove };
}

function naplnOstatni({ projektove }) {
  const r = letosniRok(), den = (n) => plusDny(dnes(), n), clen = db.zastupitele, obec = db.obec.nazev;
  const vRoce = (n) => (den(n) < `${r}-01-01` ? `${r}-01-0${1 + Math.abs(n) % 9}` : den(n));

  // zasedani: ctyri probehla, jedno pripravovane
  const U = (navrh, hlasy, ukol) => novyPodbod({ navrh: `Zastupitelstvo obce ${obec} ${navrh}`, ...(hlasy ? { pro: hlasy[0], proti: hlasy[1], zdrzel: hlasy[2] } : {}), ...(ukol ? { ukol: ukol[0], ukolKomu: ukol[1], ukolTermin: ukol[2], splneno: !!ukol[3] } : {}) });
  const zasedani = [
    [-290, [['Rozpočet obce', 'Předseda finančního výboru představil návrh rozpočtu. Dotaz padl na výdaje na opravu cest.', [U(`schvaluje rozpočet obce na rok ${r} s příjmy 4 200 000 Kč, výdaji 4 650 000 Kč a financováním 450 000 Kč z úspor.`, [7, 0, 0], ['Zveřejnit schválený rozpočet na webu a úřední desce', 'Marie Lipová', den(-270), true])]], ['Příspěvek spolkům', 'Spolek přátel hudby požádal o 15 000 Kč, finanční výbor doporučil nižší částku.', [U('schvaluje dotaci 12 000 Kč Spolku přátel hudby na letní slavnost.', [5, 1, 1])]]]],
    [-185, [['Závěrečný účet', 'Starosta seznámil přítomné se zprávou o přezkoumání hospodaření.', [U(`schvaluje závěrečný účet obce za rok ${r - 1} bez výhrad.`, [6, 0, 1])]], ['Pronájem louky u potoka', 'Záměr visel na úřední desce 16 dnů, přihlásil se jeden zájemce.', [U('schvaluje pronájem pozemku parc. č. 212 Jezdeckému klubu Podkova na pět let za 6 000 Kč ročně.', [7, 0, 0], ['Podepsat nájemní smlouvu', 'Karel Dubský', den(-170), true])]]]],
    [-90, [['Oprava chodníku', 'Přišly tři nabídky. Komise doporučila nabídku s nejnižší cenou.', [U('schvaluje záměr opravy chodníku v délce 140 m.', [7, 0, 0]), U('pověřuje starostu jednáním s vybraným dodavatelem.', [6, 0, 1], ['Připravit smlouvu o dílo na opravu chodníku', 'Karel Dubský', den(9)])]], ['Prodej staré sekačky', 'Část zastupitelů navrhla nechat sekačku jako záložní.', [U('schvaluje prodej sekačky za 8 000 Kč.', [2, 4, 1])]]]],
    [-16, [['Návrh rozpočtu na příští rok', 'Návrh visí na úřední desce, připomínky jdou podat do příštího zasedání.', [U(`bere na vědomí návrh rozpočtu na rok ${r + 1}.`, [7, 0, 0])]], ['Zpomalovací práh u školky', 'Petici podepsalo 34 občanů.', [U('souhlasí s umístěním zpomalovacího prahu v ulici Ke mlýnu.', [6, 0, 1], ['Požádat o stanovení dopravního značení', 'Marie Lipová', den(-2)])]]]],
    [13, [['Rozpočet obce', '', [U(`schvaluje rozpočet obce na rok ${r + 1}.`)]], ['Smlouva o dílo: oprava chodníku', '', [U('schvaluje smlouvu o dílo se Stavbami Cihlička za 612 000 Kč včetně DPH.')]], ['Různé', '', []]]],
  ];
  const zas = zasedani.map(([n, body], i) => {
    const z = noveZasedani(), probehlo = n < 0;
    z.cislo = i + 1; z.datum = den(n); z.probehlo = probehlo; z.zapisHotov = probehlo; z.zverejneno = n < -30; z.konec = probehlo ? '19:45' : '';
    z.zapisovatel = clen[1].id; z.overovatel1 = clen[4].id; z.overovatel2 = clen[5].id; z.vyhotoveno = probehlo ? den(n + 6 > 0 ? 0 : n + 6) : ''; z.hoste = probehlo ? '3 občané' : '';
    if (probehlo) { Object.assign(z.body[1].usneseni[0], { pro: 7, proti: 0, zdrzel: 0 }); z.body[2].rozprava = 'Úkoly z minulého zasedání jsou splněné nebo běží.'; z.body.at(-2).rozprava = 'Občané se ptali na termín svozu větví a na osvětlení u zastávky.'; }
    z.body.splice(3, 0, ...body.map(([nazev, rozprava, usneseni]) => ({ id: uid(), nazev, rozprava, usneseni, prilohy: [], spisy: [] })));
    return z;
  });

  // deska
  const D = (pole) => deskaVyvesit({ elektronicky: true, ...pole });
  D({ druh: 'zasedani', nazev: 'Informace o konání zasedání zastupitelstva č. 4', vyveseno: den(-25), sejmuto: den(-15), zdroj: `zasedani:${zas[3].id}` });
  D({ druh: 'rozpocet-navrh', nazev: `Návrh rozpočtu obce na rok ${r + 1}`, vyveseno: den(-18) });
  D({ druh: 'jiny-urad', nazev: 'Veřejná vyhláška: opatření obecné povahy, dopravní značení', puvodce: 'Městský úřad', cj: `MU/4471/${r}`, vyveseno: den(-17) });
  D({ druh: 'jiny-urad', nazev: 'Aukční vyhláška', puvodce: 'Katastrální úřad', cj: `KU/882/${r}`, vyveseno: den(-60), sejmuto: den(-43), vraceno: den(-42) });
  D({ druh: 'rozpocet', nazev: `Oznámení o zveřejnění rozpočtu ${r}`, vyveseno: vRoce(-280) });
  D({ druh: 'jine', nazev: 'Pozvánka na rozsvícení stromu', vyveseno: den(-5), do: den(4) });

  // majetek a smlouvy
  const M = (nazev, druh, parcela, vymera, vyuziti) => { const m = { id: uid(), nazev, druh, parcela, ku: obec, vymera, lv: '10001', vyuziti, poznamka: '' }; db.majetek.zaznamy.push(m); return m.id; };
  const louka = M('Louka u potoka', 'trvalý travní porost', '212', 8400, 'pastva koní'), skola = M('Bývalá škola', 'budova', 'st. 14', 420, 'klubovna a zkušebna');
  M('Obecní úřad', 'budova', 'st. 1', 260, 'úřad a knihovna'); M('Hasičská zbrojnice', 'budova', 'st. 22', 145, 'jednotka hasičů'); M('Náves', 'ostatní plocha', '401/1', 3100, 'veřejné prostranství'); M('Rybník', 'vodní plocha', '119', 5200, 'požární nádrž');
  const S = (cislo, pole) => { const s = { id: uid(), cislo, nazev: '', druh: 'sluzby', strana: '', predmet: '', majetek: '', spis: '', uzavreno: '', od: '', do: '', vypoved: null, obnova: false, castka: null, perioda: '', smer: 'vydaj', platba: '', zamerTreba: false, usneseni: '', schvaleno: '', dolozka: false, poznamka: '', ukonceno: '', ...pole }; db.smlouvy.zaznamy.push(s); return s; };
  const najem = S(`1/${r}`, { nazev: 'Nájem louky u potoka', druh: 'najem', strana: 'Jezdecký klub Podkova', predmet: 'pozemek parc. č. 212', majetek: louka, uzavreno: den(-170), od: den(-165), do: den(1660), castka: 6000, perioda: 'rocne', smer: 'prijem', platba: den(8), zamerTreba: true, schvaleno: den(-185), dolozka: true });
  D({ druh: 'zamer', nazev: 'Záměr pronajmout pozemek parc. č. 212', vyveseno: den(-205), sejmuto: den(-187), zdroj: `smlouva:${najem.id}` });
  S(`2/${r}`, { nazev: 'Svoz komunálního odpadu', strana: 'Svozová firma Zelený vůz', predmet: 'svoz směsného a tříděného odpadu', uzavreno: den(-300), od: den(-300), do: den(65), vypoved: 1, obnova: true, castka: 14200, perioda: 'mesicne', platba: den(6) });
  S(`3/${r}`, { nazev: 'Nájem klubovny', druh: 'najem', strana: 'Kapela Tři akordy', predmet: 'místnost v bývalé škole', majetek: skola, uzavreno: den(-120), od: den(-115), do: den(40), castka: 500, perioda: 'mesicne', smer: 'prijem', platba: den(-4), zamerTreba: true });
  S(`4/${r}`, { nazev: 'Dotace na letní slavnost', druh: 'dotace', strana: 'Spolek přátel hudby', predmet: 'letní slavnost', uzavreno: den(-240), od: den(-240), do: den(-60), castka: 12000, perioda: 'jednou', ukonceno: den(-60) });

  // rozpocet
  db.rozpocet.roky[r] = { prijmy: 4200000, vydaje: 4650000, financovani: 450000, schvaleno: zas[0].datum, usneseni: '', zverejneno: plusDny(zas[0].datum, 12), starostaLimit: 50000, starostaRozsah: 'přesuny mezi paragrafy a přijaté dotace', poznamka: '' };
  const P = (par, pol, text, prijem, vydaj) => ({ id: uid(), par, pol, text, prijem, vydaj });
  [[-150, 'zastupitelstvo', 'Dotace na vybavení hasičů', [P('', '4122', 'Dotace od kraje', 80000, null), P('5512', '5137', 'Vybavení jednotky', null, 80000)], true],
    [-75, 'starosta', 'Oprava sedátka na hřišti', [P('3745', '5171', 'Opravy a udržování', null, 9000), P('6171', '5169', 'Ostatní služby', null, -9000)], true],
    [-16, 'zastupitelstvo', 'Projekt opravy chodníku', [P('2219', '6121', 'Projektová dokumentace', null, 90000), P('2212', '5171', 'Opravy cest', null, -90000)], false]]
    .forEach(([n, schvalil, popis, polozky, hotovo], i) => db.rozpocet.opatreni.push({ id: uid(), rok: r, cislo: i + 1, datum: den(n), schvalil, usneseni: '', popis, polozky, financovani: null, zverejneno: hotovo ? den(n + 10) : '', naVedomi: '', poznamka: '' }));

  // poplatky
  db.obec.ucet = '19-2000145399/0800';
  const prijmeni = [['Vrba', 'Alois', 2], ['Šípková', 'Božena', 1], ['Ořech', 'Jan', 4], ['Trnková', 'Lucie', 3], ['Olša', 'Petr', 5], ['Březinová', 'Klára', 2], ['Smrček', 'Václav', 1], ['Borůvková', 'Alena', 3], ['Kaštan', 'Miroslav', 2], ['Malíková', 'Jitka', 4], ['Jeřáb', 'Stanislav', 2], ['Kopřivová', 'Dana', 1], ['Rákosník', 'Josef', 3], ['Pampelišková', 'Věra', 2], ['Hloh', 'František', 4], ['Rybízová', 'Irena', 2], ['Topol', 'Radek', 3], ['Černá', 'Zdeňka', 1], ['Mechura', 'Libor', 2], ['Slunečnicová', 'Tereza', 4]];
  prijmeni.forEach(([a, b, osob], i) => {
    const p = { id: uid(), jmeno: `${a} ${b}`, adresa: `${obec} ${12 + i * 5}`, typ: 'osoba', osob, mesice: i === 8 ? { [r]: 6 } : {}, osvobozen: i === 11, duvod: i === 11 ? 'pobyt v domově pro seniory' : '', psi: [1, 0, 2, 0, 1][i % 5], psiOsvobozen: false, poznamka: '' };
    db.poplatky.poplatnici.push(p);
    const pr = predpis(p, r), plati = (druh, castka, datumPl, zpusob) => castka > 0 && zapisPlatbu({ poplatnik: p.id, rok: r, druh, castka, datum: datumPl > dnes() ? dnes() : datumPl, zpusob });
    if (i % 7 === 6) return;                                        // nezaplatili nic
    plati('odpady', i % 5 === 3 ? Math.ceil(pr.odpady / 2) : pr.odpady, `${r}-03-${10 + i}`, i % 3 ? 'převodem' : 'hotově');
    if (i % 5 !== 4) plati('psi', pr.psi, `${r}-03-${10 + i}`, i % 3 ? 'převodem' : 'hotově');
  });
  for (let i = 0; i < 3; i++) db.poplatky.poplatnici.push({ id: uid(), jmeno: ['Chalupa u lesa, s. r. o.', 'Rekreační spolek Kapradí', 'Zahrádková Olga'][i], adresa: `${obec} č. ev. ${3 + i}`, typ: 'nemovitost', osob: 1, mesice: {}, osvobozen: false, duvod: '', psi: 0, psiOsvobozen: false, poznamka: 'rekreační objekt' });

  // odmeny: vyplaty do predminuleho mesice, za minuly zbyva zapsat
  clen.forEach((c, i) => { db.odmeny.clenove[c.id] = { mesicne: [14000, 9000, 1500, 1500, 600, 600, 600][i], od: `${r}-01-01`, prohlaseni: i === 0, sp: false, zp: true, zmeny: [] }; });
  const ted = +dnes().slice(5, 7);
  for (let m = 1; m <= ted - 2; m++) zapisVyplatyMesice(`${r}-${String(m).padStart(2, '0')}`, `${r}-${String(m + 1).padStart(2, '0')}-10`);

  // projekty
  const p = novyProjekt({ nazev: 'Oprava chodníku k zastávce', soucasti: ['chodnik', 'zastavka'], dotace: 'fov' });
  Object.assign(p, { popis: 'Výměna povrchu chodníku v délce 140 m a úprava nástupiště.', misto: `parc. č. 401/1, k. ú. ${obec}`, zalozeno: den(-110), spisy: projektove.map((id, i) => ({ id, druh: ['stavba', 'zakazka', 'dotace'][i] })) });
  Object.assign(p.dotace[0], { stav: 'podano', pozadovano: 200000, podano: den(-40) });
  for (const k of p.kroky) if (k.faze === 'zamer' || k.kod === 'poptavka') k.hotovo = den(-80);
  const dalsi = p.kroky.find((k) => k.kod === 'smlouva'); if (dalsi) dalsi.termin = den(20);
  p.rozpocet.push({ id: uid(), nazev: 'Stavební práce', plan: 612000, skutecnost: null, uzn: [p.dotace[0].id] }, { id: uid(), nazev: 'Projektová dokumentace', plan: 89540, skutecnost: 89540, uzn: [] });
  p.zapisky.push({ datum: den(-35), text: 'Schůzka na místě, dodavatel upozornil na kabel u zastávky.' });
  novyProjekt({ nazev: 'Volby prezidenta (ukázka harmonogramu)', soucasti: ['prezident'], typ: 'volby', den: den(100) });

  // kalendar, terminy, slavnostni listy
  const E = (typ, nazev, n, pole = {}) => db.udalosti.push({ id: uid(), typ, nazev, datum: den(n), cas: '', casDo: '', opakovani: '', do: '', popis: '', ...pole });
  E('svoz', 'Svoz směsného odpadu', -10, { opakovani: '2tydny' }); E('udalost', 'Setkání s občany v klubovně', 5, { cas: '17:00', casDo: '19:00' }); E('udalost', 'Revize hasicích přístrojů', 17, { cas: '9:00' });
  for (const t of db.terminy) if (t.datum && t.datum < den(-3)) t.hotovo = true;
  db.terminy.push({ id: uid(), nazev: 'Objednat posypovou sůl', datum: den(-1), popis: '', hotovo: false }, { id: uid(), nazev: 'Odevzdat hlášení o odpadech', datum: den(24), popis: '', hotovo: false });
  Object.assign(novySlavnostni('podekovani'), { komu: 'Václav Smrček', datum: den(-30) });
  Object.assign(novySlavnostni('vitani'), { komu: 'Anička Olšová', datum: den(-12) });
  ulozit(); render();
}

hlavni(async () => {
  const zaklad = vychozi();
  zaklad.obec.email = 'urad@ukazkova.example'; zaklad.obec.telefon = '000 000 000'; zaklad.obec.ds = 'ukazka1';
  zaklad.zastupitele = LIDE.map(([jmeno, funkce], i) => ({ id: `ukazka${i + 1}`, jmeno, funkce, email: `clen${i + 1}@ukazkova.example`, telefon: `000 000 00${i + 1}` }));
  fs.mkdirSync(cil, { recursive: true });
  fs.writeFileSync(path.join(cil, 'obec.json'), JSON.stringify(zaklad));
  await spustServer(cil, { AGENDA_SKRYTE: '1', AGENDA_TEXTY_ODKLAD: '600000' });
  const p = await stranka();
  const { prilohy, projektove } = await p.evaluate(naplnSpisy, { SPISY, LONI });
  await p.evaluate(naplnOstatni, { projektove });
  await ulozeno(p);

  const list = await p.context().newPage();
  for (const x of prilohy) {
    const slozka = path.join(cil, 'prilohy', x.dok);
    fs.mkdirSync(slozka, { recursive: true });
    fs.writeFileSync(path.join(slozka, x.nazev), x.typ === 'word' ? docx(x.radky) : x.typ === 'sken' ? await pdfSken(list, x.radky) : await pdfText(list, x.od, x.vec, x.radky));
  }
  // ukazkova posta: e-mail i datovka ve zkusebnim rezimu, nic se nikam neprihlasuje
  await p.evaluate(async () => { for (const k of ['email', 'datovka']) await prepnoutDemo(k, true); await nacistEmaily(30); await nacistDatovky(90); ulozit(); });
  await ulozeno(p);

  if (skener) {
    fs.mkdirSync(skener, { recursive: true });
    const cekajici = await p.evaluate(() => { const z = db.posta.zaznamy.find((x) => x.rok === letosniRok() && /opravu cesty/.test(x.vec)); return `${z.poradi}-${z.rok}`; });
    const skeny = [[`${cekajici} zadost cesta.pdf`, ['Žádost o opravu cesty', 'Žádám obec o vysypání štěrku na cestě', 'k zahradám. Po deštích je tam bláto', 'a nedá se projet s kolečkem.', 'Alois Vrba']],
      ['SKM_0231.pdf', ['Žádost o umístění úlů', 'Spolek Včelaři Medník žádá o souhlas', 's umístěním šesti úlů na obecním pozemku', 'za hasičskou zbrojnicí.']],
      ['SKM_0232.pdf', ['Oznámení o konání akce', 'Oznamujeme konání masopustního průvodu.', 'Sraz účastníků je v 10 hodin na návsi.']]];
    for (const [nazev, radky] of skeny) fs.writeFileSync(path.join(skener, nazev), await pdfSken(list, radky));
    await p.evaluate((s) => skenyNastav(s), skener);
  }
  const souhrn = await p.evaluate(() => `spisů ${db.posta.zaznamy.length}, zasedání ${db.zasedani.length}, poplatníků ${db.poplatky.poplatnici.length}, smluv ${db.smlouvy.zaznamy.length}, zpráv ${db.email.zpravy.length + db.datovka.zpravy.length}`);
  console.log(`Vymyšlená data jsou ve složce ${cil}: ${souhrn}, příloh ${prilohy.length}.`);
  if (p.chyby.length || p.dialogy.length) throw new Error(`Při plnění se objevila chyba: ${JSON.stringify([p.chyby, p.dialogy])}`);
});
