// Texty tistenych dokumentu, ktere si uzivatel upravuje v aplikaci (oznameni, vyzvy, vzory rozhodnuti, formulare, postupy).
// Kazdy dokument s pevnym textem ma sablonu v SABLONY_DOKUMENTU: vychozi text a popis udaju, ktere do nej aplikace doplnuje.
// Upraveny text je v db.sablonyDokumentu[klic] = { text, vychozi, kdy }; vychozi = vychozi text v dobe upravy, podle nej
// aplikace pozna, ze se vychozi zneni v nove verzi zmenilo. Bez upravy plati vychozi text.
// Modul, ktery dokument sklada, jen spocita udaje a zavola zeSablony(klic, udaje). Nove dokumenty s pevnym textem dal stejne.
//
// Zapis textu: prazdny radek = novy odstavec; # nadpis, ## podnadpis, > podtitul (sedy radek pod nadpisem), ~ drobne pismo, - odrazka, **tucne**,
// | bunka | bunka | = radek tabulky, [mezera] = svisla mezera, [přes celou šířku] = konec textu vedle QR kodu, [podpisy] jmeno | funkce || jmeno | funkce = mista pro podpis.
// Udaj {nazev}: null = radek se cely vynecha (podminene vety), { html } = hotovy blok (tabulka, QR kod), jinak text.
// Blok s vedle: sirka v % stoji vpravo a text az do dalsiho nadpisu nebo [přes celou šířku] tece vlevo od nej.
const TECKY = '........................', TECKY_DLOUHE = '..............................................................';
const SPOLECNE_UDAJE = {
  obec: 'název obce', 'celý název obce': 'název i s druhem, například „Obec Lhota“ nebo „Městys Lhota“', 'adresa úřadu': 'adresa obecního úřadu', 'IČ': 'IČ obce', kontakt: 'e-mail a telefon obce', web: 'web obce', 'účet obce': 'číslo účtu obce',
  'platební portál': 'název a adresa platebního portálu ze Sazeb a účtu; bez adresy se řádek vynechá', 'pokyny portálu': 'pokyny k platbě na portálu; bez nich se řádek vynechá',
  starosta: 'jméno starosty', 'místo a datum': 'V … dne … (podle dokumentu datum, nebo tečky k doplnění)', dnes: 'dnešní datum',
};
const spolecneUdaje = () => {
  const o = db.obec, portal = platebniPortal();
  return { obec: o.nazev, 'celý název obce': nazevObceCely(), 'adresa úřadu': o.adresa || '', 'IČ': o.ic || TECKY, kontakt: [o.email, o.telefon && `tel. ${o.telefon}`].filter(Boolean).join(', ') || null, web: o.web || null, 'účet obce': ucetObce() || TECKY,
    'platební portál': portal && [portal.nazev, portal.adresa].filter(Boolean).join(', '), 'pokyny portálu': portal && (portal.pokyny || null),
    starosta: starosta(), 'místo a datum': { text: vObciDne() }, dnes: fmt(dnes()) };
};

const PODPIS_STAROSTY = '[mezera]\n{místo a datum}\n\n[podpisy] {starosta} | starosta obce';
const UKAZKA_TABULKY = { html: '<table class="doc-table" border="1" cellspacing="0" cellpadding="4" width="100%"><tr><td>(tabulka, kterou doplní aplikace)</td></tr></table>' };
const UKAZKA_QR = { html: '<div style="border:1px dashed #888;width:120px;height:120px;margin-left:auto;text-align:center;line-height:120px">QR kód</div>', vedle: 30 };

// udaje: { nazev: [popis pro uzivatele, ukazka do nahledu] }
const SABLONY_DOKUMENTU = {
  oznameni: { nazev: 'Oznámení o místních poplatcích', skupina: 'Poplatky',
    udaje: { rok: ['rok, na který se poplatky platí', '2027'], 'sazba odpady': ['sazba za odpady', '600 Kč'], 'vyhláška odpady': ['číslo vyhlášky', '2/2021'], 'splatnost odpady': ['splátky a jejich termíny slovy', { html: 've dvou stejných splátkách, a to nejpozději <b>do 31. března 2027</b> a <b>do 30. června 2027</b>' }], 'splátka 1': ['první splátka', '31. března 2027'], 'splátka 2': ['poslední splátka', '30. června 2027'],
      'název odpady': ['název poplatku podle druhu', 'Poplatek za obecní systém odpadového hospodářství'], 'jednotka odpadu': ['litr nebo kilogram, u poplatku podle množství', 'litr'], 'úlevy odpady': ['úlevy zadané v Sazbách a účtu; bez nich se řádek vynechá', 'děti do 6 let (osvobození)'],
      'jen odpady': ['řádek se vytiskne, jen když obec poplatek za odpady vybírá', ''], 'jen za osobu': ['jen u poplatku za obecní systém (za osobu)', ''], 'jen za množství': ['jen u poplatku za odkládání odpadu (podle množství)', null],
      'sazba 1. pes': ['sazba za jednoho psa', '70 Kč'], 'sazba další pes': ['sazba za druhého a dalšího psa', '100 Kč'], 'vyhláška psi': ['číslo vyhlášky', '3/2019'], 'splatnost psi': ['splatnost poplatku ze psů', '31. března 2027'], 'další sazby psi': ['jiné sazby pro některé držitele; bez nich se řádek vynechá', 'držitel nad 65 let 50 Kč za prvního a 70 Kč za každého dalšího psa'], 'jen psi': ['řádek se vytiskne, jen když obec poplatek ze psů vybírá', ''],
      'další poplatky': ['další místní poplatky zapnuté v Sazbách a účtu; bez nich se řádek vynechá', null], 'lhůta ohlášení': ['do kdy ohlásit změnu', '15 dnů'],
      'QR kód': ['QR platba na účet obce, když je v Sazbách a účtu zapnutá', UKAZKA_QR], 'symbol slovy': ['co je variabilním symbolem, podle Sazeb a účtu', 'číslo popisné'], 'symbol podrobně': ['totéž podrobněji', 'číslo popisné domu, za který poplatek platíte'], 'jen číslo popisné': ['řádek se vytiskne, jen když je variabilním symbolem číslo popisné', ''],
      'jen bez účtu': ['řádek se vytiskne, jen když obec nemá vyplněný účet', null], 'jen bez QR': ['řádek se vytiskne, jen když se QR kód netiskne', null], 'jen s QR': ['řádek se vytiskne, jen když se QR kód tiskne', ''] },
    text: `# Místní poplatky na rok {rok}

Obecní úřad {obec} jako správce místních poplatků připomíná občanům a vlastníkům nemovitostí splatnost místních poplatků na rok {rok}.

{jen odpady}## {název odpady}

{jen za osobu}Sazba poplatku činí **{sazba odpady}** za kalendářní rok. Poplatek platí každá fyzická osoba přihlášená v obci a dále vlastník bytu, rodinného domu nebo stavby pro rodinnou rekreaci na území obce, ve které není přihlášena žádná fyzická osoba (obecně závazná vyhláška č. {vyhláška odpady}).

{jen za množství}Sazba poplatku činí **{sazba odpady}** za {jednotka odpadu} odpadu. Poplatek se platí za odkládání směsného komunálního odpadu z bytů, rodinných domů a staveb pro rodinnou rekreaci. Poplatníkem je osoba, která má v nemovitosti bydliště, a kde ho nikdo nemá, vlastník nemovitosti. Obci poplatek odvádí společenství vlastníků jednotek, a kde není, vlastník nemovitosti (obecně závazná vyhláška č. {vyhláška odpady}).

Úlevy a osvobození podle vyhlášky: {úlevy odpady}.

{jen odpady}Poplatek je splatný {splatnost odpady}.

{jen psi}## Poplatek ze psů

{jen psi}Sazba poplatku činí **{sazba 1. pes}** za jednoho psa a **{sazba další pes}** za druhého a každého dalšího psa téhož držitele. Poplatek se platí ze psů starších 3 měsíců a je splatný nejpozději **do {splatnost psi}** (obecně závazná vyhláška č. {vyhláška psi}).

Jiné sazby: {další sazby psi}.

Obec vybírá také: {další poplatky}.

## Jak zaplatit

**Přes internet:** {platební portál}
{pokyny portálu}

{jen bez účtu}Hotově na obecním úřadě v úředních hodinách.

{jen bez QR}Hotově na obecním úřadě v úředních hodinách nebo převodem na účet obce č. **{účet obce}**. Jako variabilní symbol uveďte {symbol slovy} a do zprávy pro příjemce jméno poplatníka. Platební údaje s QR kódem vám obecní úřad na požádání vystaví.

{jen s QR}Hotově na obecním úřadě v úředních hodinách, nebo převodem na účet obce:

{QR kód}

{jen s QR}**Číslo účtu:** {účet obce}
{jen s QR}**Variabilní symbol:** {symbol podrobně}
{jen s QR}**Zpráva pro příjemce:** jméno poplatníka (případně všech, za které platíte)

{jen s QR}{jen číslo popisné}**Variabilním symbolem je vždy číslo popisné domu, za který se poplatek hradí** (například za dům č. p. 12 je variabilní symbol 12). Za více osob z jednoho domu lze zaplatit jednou platbou.

{jen s QR}QR kód načtěte v bankovní aplikaci: vyplní se číslo účtu obce, variabilní symbol a částku doplňte sami.

[přes celou šířku]

Vznik, změnu nebo zánik poplatkové povinnosti a nárok na osvobození je poplatník povinen ohlásit obecnímu úřadu do {lhůta ohlášení}.

Kontakt: {kontakt}

${PODPIS_STAROSTY}` },

  trideni: { nazev: 'Kam s odpadem', skupina: 'Poplatky', udaje: {},
    text: `# Kam s odpadem v obci {obec}

Přehled podle obecně závazné vyhlášky o stanovení obecního systému odpadového hospodářství.

## Tříděný odpad

Sběrné nádoby na tříděný odpad jsou umístěny na stanovištích určených obcí.

- Papír – modrá nádoba
- Plasty včetně PET lahví – žlutá nádoba
- Sklo – zelená nádoba
- Biologický odpad – hnědá nádoba
- Kovy – šedá nádoba nebo nádoba s nápisem KOVY
- Jedlé oleje a tuky – nádoba s nápisem TUKY, OLEJE

Do nádob patří jen ten druh odpadu, pro který jsou určeny. Objem odpadu před odložením co nejvíce zmenšete a nádoby plňte tak, aby šly zavřít.

## Směsný komunální odpad

Odkládá se do popelnic. Odpadkové koše na veřejných prostranstvích slouží jen pro drobný odpad.

## Nebezpečný odpad

Svoz probíhá na předem vyhlášených přechodných stanovištích. Termíny obec oznamuje na úřední desce a na webu.

## Objemný odpad

Odpad, který se nevejde do nádob (koberce, matrace, nábytek), se sváží na předem vyhlášených přechodných stanovištích. Termín obec oznamuje stejným způsobem.` },

  platebni: { nazev: 'Platební údaje s QR kódem', skupina: 'Poplatky',
    udaje: { rok: ['rok poplatku', '2027'], 'Poplatník/Poplatníci': ['slovo podle počtu lidí', 'Poplatník'], poplatníci: ['jména', 'Jan Novák'], adresa: ['adresa nemovitosti', 'Dolní 12'], tabulka: ['přehled předpisů a plateb', UKAZKA_TABULKY], splatnost: ['splatnosti; bez poplatku se řádek vynechá', 'poplatek za odpady ve dvou stejných splátkách do 31. března 2027 a do 30. června 2027'],
      'QR kód': ['QR platba s částkou a symbolem', UKAZKA_QR], 'variabilní symbol': ['variabilní symbol', '12'], 'částka': ['kolik zbývá zaplatit', '600 Kč'], 'zpráva': ['zpráva pro příjemce', 'Poplatky 2027 Jan Novák'], 'jen když zbývá': ['řádek se vytiskne, jen když není zaplaceno', ''], 'jen s QR': ['řádek se vytiskne, jen když jde vytvořit QR kód', ''], 'důvod bez QR': ['proč QR kód chybí; jinak se řádek vynechá', null], 'jen když je zaplaceno': ['řádek se vytiskne, jen když nic nezbývá', null], 'věta o splátkách': ['věta o placení po splátkách, když je vyhláška dovoluje', ' Poplatek za odpady lze zaplatit i po splátkách, částku pak v aplikaci upravte.'] },
    text: `# Místní poplatky na rok {rok}

> platební údaje

**{Poplatník/Poplatníci}:** {poplatníci}
**Adresa:** {adresa}

{tabulka}

Splatnost: {splatnost}.

{jen když je zaplaceno}**Vše je zaplaceno. Děkujeme.**

{jen když zbývá}## Platba převodem

{QR kód}

{jen když zbývá}**Číslo účtu:** {účet obce}
{jen když zbývá}**Variabilní symbol:** {variabilní symbol}
{jen když zbývá}**Částka:** {částka}
{jen když zbývá}**Zpráva pro příjemce:** {zpráva}

{jen s QR}QR kód načtěte v bankovní aplikaci, údaje platby se vyplní samy.{věta o splátkách}

~ {důvod bez QR}

[přes celou šířku]

{jen když zbývá}**Přes internet:** {platební portál}
{jen když zbývá}{pokyny portálu}

Hotově lze zaplatit na obecním úřadě v úředních hodinách. Kontakt: {kontakt}

~ Přehled je informativní, není platebním výměrem.` },

  upominka: { nazev: 'Upomínka – výzva k úhradě', skupina: 'Poplatky',
    udaje: { období: ['rok nebo roky', 'rok 2026'], poplatník: ['jméno', 'Jan Novák'], adresa: ['adresa', 'Dolní 12'], 'variabilní symbol': ['variabilní symbol; bez něj se řádek vynechá', '12'], 'po splatnosti': ['nedoplatek po splatnosti; když není, řádek se vynechá', '600 Kč'], 'zbývá': ['celkem zbývá zaplatit', '600 Kč'], 'zbývá před splatností': ['totéž, ale jen když ještě nic není po splatnosti; jinak se řádek vynechá', null], tabulka: ['přehled nedoplatků', UKAZKA_TABULKY],
      'QR kód': ['QR platba', UKAZKA_QR], 'zpráva': ['zpráva pro příjemce', 'Poplatky 2026 Jan Novák'], 'jen když zbývá': ['řádek se vytiskne, jen když je co platit', ''], 'poučení': ['co hrozí po nezaplacení, podle roku poplatku a platného zákona', 'Nebude-li poplatek zaplacen, obecní úřad jej vyměří platebním výměrem (…).'] },
    text: `# Upomínka – výzva k úhradě místního poplatku

> za {období} · neformální upozornění před vyměřením

**Adresát / poplatník:** {poplatník}
**Adresa:** {adresa}
**Variabilní symbol:** {variabilní symbol}

Vážený poplatníku,

obecní úřad {obec} jako správce místních poplatků si Vás dovoluje upozornit, že podle naší evidence dosud nebyl v řádném termínu splatnosti uhrazen nedoplatek ve výši **{po splatnosti}** (celkový neuhrazený předpis za {období} činí **{zbývá}**):
obecní úřad {obec} jako správce místních poplatků si Vás dovoluje upozornit, že podle naší evidence zbývá uhradit místní poplatek za {období} v celkové výši **{zbývá před splatností}**:

{tabulka}

**Prosíme o úhradu nedoplatku nejpozději do 15 dnů ode dne doručení této výzvy**, nebo o doložení důvodu případného osvobození od poplatku.

{jen když zbývá}## Možnosti úhrady

{QR kód}

{jen když zbývá}**Převodem na účet obce:** {účet obce}
{jen když zbývá}**Variabilní symbol:** {variabilní symbol}
{jen když zbývá}**Částka:** {zbývá}
{jen když zbývá}**Zpráva pro příjemce:** {zpráva}

{jen když zbývá}Hotově lze poplatek uhradit na obecním úřadě {obec} v úředních hodinách.

[přes celou šířku]

{jen když zbývá}**Přes internet:** {platební portál}
{jen když zbývá}{pokyny portálu}

## Upozornění na další postup

Pokud jste platbu již odeslal(a), považujte prosím tuto výzvu za bezpředmětnou a o úhradě nás informujte, abychom mohli platbu správně spárovat.
Kontakt: {kontakt}

~ {poučení}

~ Tento dokument je neformální upomínkou / výzvou k úhradě; není platebním výměrem ani exekučním titulem podle daňového řádu.

${PODPIS_STAROSTY}` },

  vymer: { nazev: 'Platební výměr', skupina: 'Poplatky', pozor: 'Jde o vzor rozhodnutí podle daňového řádu. Výroky, odůvodnění a poučení musí v textu zůstat.',
    udaje: { 'č. j.': ['číslo jednací', '15/2027'], rok: ['rok poplatku', '2026'], poplatek: ['název poplatku', 'místní poplatek ze psů'], poplatku: ['název poplatku ve 2. pádu', 'místního poplatku ze psů'], poplatník: ['jméno', 'Jan Novák'], adresa: ['adresa', 'Dolní 12'], 'vyhláška': ['číslo vyhlášky', '3/2019'],
      'znění zákona': ['pro poplatky do roku 2023 doplní starší znění', ''], 'odstavec § 11': ['odst. 2, u poplatků do roku 2023 odst. 1', 'odst. 2'], 'číslo výroku I': ['„I. “, když má výměr i zvýšení', 'I. '], nezaplaceno: ['vyměřená částka', '70 Kč'], 'zvýšení od 2024': ['částka zvýšení; jinak se řádek vynechá', '70 Kč'], 'zvýšení do 2023': ['částka zvýšení podle starších pravidel; jinak se řádek vynechá', null], celkem: ['celkem k úhradě', '140 Kč'], 'variabilní symbol': ['variabilní symbol', '12'],
      předpis: ['poplatek za celý rok', '70 Kč'], splatnost: ['původní splatnost', 'do 31. března 2026'], 'ke dni': ['den, ke kterému se nedoplatek počítal', '1. 6. 2026'], uhrazeno: ['kolik bylo zaplaceno', '0 Kč'], 'důvody zvýšení': ['odůvodnění napsané u výměru', 'Poplatník byl upomenut a nezaplatil.'] },
    text: `Obecní úřad {obec}, {adresa úřadu}, správce místních poplatků
**Č. j.:** {č. j.}

# Platební výměr

> na {poplatek} za rok {rok}

**Příjemce rozhodnutí (poplatník):** {poplatník}
**Datum narození:** ........................
**Adresa:** {adresa}

Obecní úřad {obec} jako příslušný správce poplatku podle § 15 odst. 1 zákona č. 565/1990 Sb., o místních poplatcích{znění zákona} (dále jen „zákon“), a podle zákona č. 280/2009 Sb., daňový řád, ve věci {poplatku} rozhodl takto:

{číslo výroku I}Podle § 11 {odstavec § 11} zákona, § 139 a § 147 daňového řádu a obecně závazné vyhlášky obce č. {vyhláška} se poplatníkovi **vyměřuje {poplatek} za rok {rok}** v nezaplacené výši **{nezaplaceno}**.

II. Podle § 11c zákona se poplatek uvedený ve výroku I. **zvyšuje o {zvýšení od 2024}**.
II. Podle § 11 odst. 3 zákona se včas nezaplacený poplatek uvedený ve výroku I. **zvyšuje o {zvýšení do 2023}**.

Celkem k úhradě: **{celkem}**. Částka je splatná **v náhradní lhůtě 30 dnů ode dne oznámení** tohoto platebního výměru na účet obce č. **{účet obce}**, variabilní symbol **{variabilní symbol}**, nebo v hotovosti na obecním úřadě v úředních hodinách.

## Odůvodnění

Poplatková povinnost vznikla podle obecně závazné vyhlášky obce č. {vyhláška}. Poplatek za rok {rok} činí {předpis} a byl splatný {splatnost}. Na poplatek bylo ke dni {ke dni} uhrazeno {uhrazeno}, nezaplaceno zůstalo {nezaplaceno}. Poplatek nebyl zaplacen včas nebo ve správné výši, proto jej správce poplatku vyměřil tímto platebním výměrem.

{důvody zvýšení}

## Poučení

Proti tomuto rozhodnutí se lze odvolat ve lhůtě 30 dnů ode dne jeho doručení, a to podáním učiněným u obecního úřadu, který rozhodnutí vydal (§ 109 daňového řádu). Odvolání nemá odkladný účinek. Nebude-li částka v náhradní lhůtě zaplacena, bude vymáhána.

[mezera]
{místo a datum}

[podpisy] otisk úředního razítka || ........................................ | jméno, funkce a podpis oprávněné úřední osoby` },

  'osvobozeni-odpady': { nazev: 'Ohlášení osvobození – odpady', skupina: 'Poplatky',
    udaje: { 'článek osvobození': ['článek vyhlášky o osvobození ze Sazeb a účtu', 'čl. 6 '], 'článek ohlášení': ['články o ohlášení a zániku nároku', 'čl. 3 '], poplatku: ['název poplatku ve 2. pádu', 'místního poplatku za obecní systém odpadového hospodářství'], 'lhůta ohlášení': ['do kdy ohlásit změnu', '15 dnů'], 'jen za osobu': ['jen u poplatku za obecní systém', ''], 'jen za množství': ['jen u poplatku za odkládání odpadu', null],
      rok: ['rok', '2027'], 'vyhláška': ['číslo vyhlášky', '2/2021'], poplatník: ['jméno, nebo tečky', 'Jan Novák'], adresa: ['adresa, nebo tečky', 'Dolní 12'], 'důvod': ['důvod zapsaný u poplatníka, nebo tečky', TECKY] },
    text: `# Ohlášení osvobození od místního poplatku za odpady

{jen za osobu}> za rok {rok} ({článek osvobození}OZV č. {vyhláška} a § 10g zákona č. 565/1990 Sb.)
{jen za množství}> za rok {rok} ({článek osvobození}OZV č. {vyhláška})

[mezera]
**Poplatník:** {poplatník}
**Adresa trvalého pobytu v obci:** {adresa}
**Datum narození:** ........................................

## Prohlášení poplatníka

Prohlašuji, že v kalendářním roce **{rok}** jsem osvobozen(a) od {poplatku} v obci {obec} z důvodu:

{jen za osobu}[ ] jsem poplatníkem poplatku za odkládání komunálního odpadu z nemovité věci v jiné obci a mám v této jiné obci bydliště (adresa: .......................................................................................)
{jen za osobu}[ ] jiný zákonný důvod podle § 10g zákona č. 565/1990 Sb. ({důvod})
{jen za množství}[ ] důvod podle vyhlášky obce ({důvod})

K tomuto ohlášení přikládám doklad potvrzující nárok na osvobození (např. potvrzení o úhradě poplatku v jiné obci / nájemní smlouvu / potvrzení zařízení). Beru na vědomí, že podle {článek ohlášení}OZV č. {vyhláška} jsem povinen(a) ohlásit změnu do {lhůta ohlášení}; při nesplnění ohlašovací povinnosti nárok na osvobození zaniká.

[mezera]
{místo a datum}

[podpisy] podpis poplatníka || za obec {obec} převzal` },

  'osvobozeni-psi': { nazev: 'Ohlášení osvobození – psi', skupina: 'Poplatky',
    udaje: { rok: ['rok', '2027'], 'lhůta ohlášení': ['do kdy ohlásit změnu', '15 dnů'], 'vyhláška': ['číslo vyhlášky', '3/2019'], poplatník: ['jméno, nebo tečky', 'Jan Novák'], adresa: ['adresa, nebo tečky', 'Dolní 12'], 'důvod': ['důvod zapsaný u poplatníka, nebo tečky', TECKY] },
    text: `# Ohlášení osvobození od místního poplatku ze psů

> za rok {rok} (OZV č. {vyhláška} a § 2 zákona č. 565/1990 Sb.)

[mezera]
**Držitel psa / poplatník:** {poplatník}
**Adresa trvalého pobytu / sídla:** {adresa}
**Datum narození:** ........................................

## Prohlášení poplatníka

Prohlašuji, že v kalendářním roce **{rok}** jsem osvobozen(a) od místního poplatku ze psů v obci {obec} z důvodu:

[ ] osoba nevidomá, osoba závislá na pomoci jiné osoby, držitel průkazu ZTP nebo ZTP/P
[ ] osoba provozující útulek pro zvířata / osoba se zákonným důvodem osvobození ({důvod})

K tomuto ohlášení přikládám doklad potvrzující nárok na osvobození (potvrzení o trvalém pobytu, průkaz ZTP/ZTP/P nebo jiný doklad). Beru na vědomí povinnost ohlásit změnu do {lhůta ohlášení}.

[mezera]
{místo a datum}

[podpisy] podpis držitele psa || za obec {obec} převzal` },

  paragon: { nazev: 'Příjmový pokladní doklad (paragon)', skupina: 'Poplatky',
    udaje: { 'hlavička dokladu': ['název dokladu, obec a číslo', { html: '<p><b>PŘÍJMOVÝ POKLADNÍ DOKLAD (PARAGON)</b></p>' }], 'plátce': ['jméno a adresa', 'Jan Novák, Dolní 12'], 'účel': ['za co je platba', 'místní poplatek ze psů za rok 2027'], 'částka': ['částka', '70 Kč'], slovy: ['částka slovy', 'sedmdesát korun českých'], datum: ['den platby', '15. 3. 2027'] },
    text: `{hlavička dokladu}

| **Přijato od** | {plátce} |
| **Účel platby** | {účel} |
| **Částka** | **{částka}** ({slovy}) |
| **Datum a způsob** | {datum} · hotově do pokladny obce |

[podpisy] podpis plátce || za obec {obec} přijal` },

  'potvrzeni-uhrady': { nazev: 'Potvrzení o úhradě poplatku', skupina: 'Poplatky',
    udaje: { 'číslo': ['číslo dokladu', '2027/001'], 'plátce': ['jméno a adresa', 'Jan Novák, Dolní 12'], 'účel': ['za co je platba', 'místní poplatek ze psů za rok 2027'], 'částka': ['částka', '70 Kč'], slovy: ['částka slovy', 'sedmdesát korun českých'], 'způsob': ['způsob úhrady', 'převodem'], datum: ['den platby', '15. 3. 2027'] },
    text: `# Potvrzení o úhradě místního poplatku

> č. {číslo}

[mezera]
**Přijato od:** {plátce}
**Účel:** {účel}
**Částka:** {částka} ({slovy})
**Způsob úhrady:** {způsob}
**Datum úhrady:** {datum}

[podpisy] za obec {obec} přijal` },

  pozvanka: { nazev: 'Pozvánka na zasedání', skupina: 'Zasedání a úřední deska', pozor: 'Místo, doba a navržený program jsou povinné údaje (§ 93 odst. 1 zákona o obcích).',
    udaje: { 'pořadí': ['číslo zasedání, nebo „ustavujícího“', '5.'], místo: ['místo konání', 'Obecní úřad'], doba: ['datum a čas', '15. 3. 2027 od 18:00 hodin'], program: ['body programu', { html: '<ul class="program"><li>1. Zahájení</li><li>2. …</li></ul>' }], 'i elektronicky': ['doplní „ i elektronicky“ podle úřední desky', ' i elektronicky'], 'vyvěšeno': ['den vyvěšení, nebo tečky', TECKY], sejmuto: ['den sejmutí, nebo tečky', TECKY] },
    text: `# Oznámení o konání zasedání Zastupitelstva obce {obec}

V souladu s § 93 odst. 1 zákona č. 128/2000 Sb., o obcích, informujeme o konání {pořadí} zasedání Zastupitelstva obce {obec}.

**Místo konání:** {místo}
**Doba konání:** {doba}

## Navržený program

{program}

Zasedání je veřejné.

${PODPIS_STAROSTY}

[mezera]
Vyvěšeno na úřední desce{i elektronicky} dne: {vyvěšeno}
Sejmuto dne: {sejmuto}` },

  listina: { nazev: 'Prezenční listina', skupina: 'Zasedání a úřední deska',
    udaje: { 'zasedání': ['které zasedání (2. pád)', '5. zasedání'], 'kdy a kde': ['datum, čas a místo', '15. 3. 2027 od 18.00 hod., Obecní úřad'], 'tabulka členů': ['jména členů a místo na podpis', UKAZKA_TABULKY], 'tabulka hostů': ['prázdné řádky pro občany', UKAZKA_TABULKY] },
    text: `# Prezenční listina

> {zasedání} Zastupitelstva obce {obec}
> konaného dne {kdy a kde}

## Členové zastupitelstva

{tabulka členů}

## Občané a hosté

{tabulka hostů}` },

  'deska-zaznam': { nazev: 'Záznam o vyvěšení na úřední desce', skupina: 'Zasedání a úřední deska',
    udaje: { dokument: ['název dokumentu', 'Záměr obce pronajmout pozemek'], 'původce': ['kdo dokument vydal', 'Obec'], 'č. j. původce': ['bez čísla se řádek vynechá', null], 'č. j. obce': ['bez spisu se řádek vynechá', '15/2027'], 'vyvěšeno': ['den, nebo tečky', '1. 3. 2027'], elektronicky: ['ano, ve stejný den / ne', 'ano, ve stejný den'], sejmuto: ['den, nebo tečky', '17. 3. 2027'], 'a zveřejněn': ['doplní větu o dálkovém přístupu', ' a současně zveřejněn způsobem umožňujícím dálkový přístup'] },
    text: `# Záznam o vyvěšení na úřední desce

| **Dokument** | {dokument} |
| **Původce** | {původce} |
| **Číslo jednací původce** | {č. j. původce} |
| **Číslo jednací obce** | {č. j. obce} |
| **Vyvěšeno na úřední desce dne** | {vyvěšeno} |
| **Zveřejněno způsobem umožňujícím dálkový přístup** | {elektronicky} |
| **Sejmuto dne** | {sejmuto} |

Potvrzujeme, že dokument byl po uvedenou dobu vyvěšen na úřední desce Obecního úřadu {obec}{a zveřejněn}.

{místo a datum}

[podpisy] {starosta} | starosta obce {obec}` },

  zamer: { nazev: 'Záměr obce (§ 39)', skupina: 'Smlouvy a rozpočet',
    udaje: { 'co obec zamýšlí': ['podle druhu smlouvy', 'pronajmout nemovitou věc'], nemovitost: ['údaje z evidence majetku, nebo tečky', 'pozemek parc. č. 123/4'], předmět: ['předmět smlouvy; prázdný se vynechá', 'louka k sečení'], doba: ['předpokládaná doba; bez údajů se řádek vynechá', 'od 1. 4. 2027 na dobu neurčitou'], 'e-mailem': ['doplní e-mail obce', ' nebo e-mailem na urad@obec.cz'], 'vyvěšeno': ['den, nebo tečky', TECKY], sejmuto: ['den, nebo tečky', TECKY] },
    text: `# Záměr obce

{celý název obce} zveřejňuje podle § 39 odst. 1 zákona č. 128/2000 Sb., o obcích (obecní zřízení), ve znění pozdějších předpisů, záměr **{co obec zamýšlí}**:

**{nemovitost}**
{předmět}

Předpokládaná doba: {doba}.

Zájemci se mohou k záměru vyjádřit a předložit své nabídky písemně na adresu obecního úřadu{e-mailem}, a to do ........................ .

Obec si vyhrazuje právo záměr změnit nebo od něj odstoupit.

{místo a datum}

[podpisy] {starosta} | starosta obce {obec}

[mezera]
Vyvěšeno na úřední desce a zveřejněno způsobem umožňujícím dálkový přístup dne: {vyvěšeno}
Sejmuto dne: {sejmuto}` },

  dolozka: { nazev: 'Doložka (§ 41)', skupina: 'Smlouvy a rozpočet',
    udaje: { smlouva: ['název smlouvy', 'Nájemní smlouva'], 'druhá strana': ['doplní druhou stranu', ' (druhá strana: Jan Novák)'], 'záměr zveřejněn': ['od – do; když záměr není potřeba, řádek se vynechá', 'od 1. 3. 2027 do 17. 3. 2027'], 'schváleno': ['usnesení nebo den', 'usnesením zastupitelstva obce č. 13 ze dne 20. 3. 2027'] },
    text: `# Doložka

> podle § 41 zákona č. 128/2000 Sb., o obcích (obecní zřízení), ve znění pozdějších předpisů

{celý název obce} potvrzuje, že u právního jednání **{smlouva}**{druhá strana} byly splněny podmínky, kterými zákon o obcích podmiňuje jeho platnost:

| **Záměr zveřejněn na úřední desce** | {záměr zveřejněn} |
| **Schváleno** | {schváleno} |

{místo a datum}

[podpisy] {starosta} | starosta obce {obec}` },

  opatreni: { nazev: 'Rozpočtové opatření', skupina: 'Smlouvy a rozpočet',
    udaje: { 'název': ['název s číslem', 'Rozpočtové opatření č. 1/2027'], 'důvod': ['popis opatření; prázdný se vynechá', 'oprava cesty'], tabulka: ['položky opatření', UKAZKA_TABULKY], 'kdo schválil': ['věta o schválení', 'Schválilo zastupitelstvo obce dne 20. 3. 2027.'], 'zveřejněno': ['den, nebo tečky', TECKY] },
    text: `# {název}

> podle § 16 zákona č. 250/2000 Sb., o rozpočtových pravidlech územních rozpočtů

**Důvod:** {důvod}

{tabulka}

{kdo schválil}

{místo a datum}

[podpisy] {starosta} | starosta obce {obec}

[mezera]
Zveřejněno způsobem umožňujícím dálkový přístup dne: {zveřejněno}` },

  zprava106: { nazev: 'Výroční zpráva podle zákona č. 106/1999 Sb.', skupina: 'Spisy', pozor: 'Údaje v tabulce předepisuje § 18 odst. 1 zákona. Texty k písmenům c) až f) se píší u zprávy ve Spisech.',
    udaje: { rok: ['rok zprávy', '2026'], tabulka: ['údaje podle § 18 odst. 1', UKAZKA_TABULKY] },
    text: `# Výroční zpráva o činnosti v oblasti poskytování informací za rok {rok}

{celý název obce} jako povinný subjekt zveřejňuje podle § 18 odst. 1 zákona č. 106/1999 Sb., o svobodném přístupu k informacím, ve znění pozdějších předpisů, tuto výroční zprávu za rok {rok}.

{tabulka}

{místo a datum}

[podpisy] {starosta} | starosta obce {obec}` },
};

// Potvrzeni o spravnim poplatku: kazdy ukon ma vlastni text, aby sla upravit i sazba.
const spravniSablona = (kod) => {
  const p = UKONY_POPLATKY[kod];
  return { nazev: `Potvrzení o správním poplatku – ${UKONY[kod].kratce.toLowerCase()}`, skupina: 'Další úkony', udaje: {},
    text: `# Potvrzení o úhradě správního poplatku

> Obecní úřad {obec}
> {adresa úřadu} · IČ {IČ}

| **Druh úkonu** | ${p.popis} |
| **Právní základ / sazba** | ${p.sazba} Kč (${p.jednotka}), ${p.polozka} |
| **Počet úkonů / stran** | |
| **Uhrazená částka celkem** | **${p.sazba} Kč** (jinou částku přepište dle počtu úkonů / stran) |
| **Způsob úhrady** | ☐ hotově do pokladny ☐ bezhotovostně / kartou |
| **Pořadové číslo evidence / knihy** | |

**Plátce (jméno, příjmení / název):** ${TECKY_DLOUHE}

**Adresa / sídlo:** ${TECKY_DLOUHE}${TECKY}

[mezera]
{místo a datum}

[podpisy] otisk úředního razítka || podpis oprávněné osoby

~ Příjem správního poplatku zapište do pokladny obce. Tento vzor je pracovní pomůckou pro přepážkovou praxi.` };
};

// ---------- postupy (Dalsi ukony, Pravni opora) ----------
// Postup ma v kodu pevnou strukturu; k uprave se prevede na text s oddily „## …“ a upraveny text se prevede zpatky.
// Oddil, ktery aplikace nezna, se vypise na konci postupu. [nazev oddilu, pole, tvar]: dvojice „nazev | popis“, radky, predpisy.
const ODDILY_POSTUPU = {
  ukon: [['Přehled', 'souhrn', 'trojice'], ['Postup krok za krokem', 'kroky', 'kroky'], ['Co lze provést a co platí', 'muze'], ['Kdy se úkon neprovede (zákazy)', 'nesmi'], ['Metodické poznámky a praxe', 'metodika'], ['Platné právní předpisy', 'pravo', 'dvojice']],
  navod: [['Jak postupovat', 'postup'], ['Lhůty', 'lhuty'], ['Předpisy', 'pravo', 'dvojice'], ['Na co si dát pozor', 'pozor']],
};
const uvodPostupu = { ukon: 'uvod', navod: 'oCoJde' };
const zdrojPostupu = (druh, k) => (druh === 'ukon' ? UKONY[k] : NAVODY[k]);
function postupNaText(druh, k) {
  const x = zdrojPostupu(druh, k);
  const radek = (tvar, r) => (tvar === 'kroky' ? `${r.nazev} | ${r.popis}` : Array.isArray(r) ? r.join(' | ') : r);
  return [x[uvodPostupu[druh]], ...ODDILY_POSTUPU[druh].filter(([, p]) => x[p]?.length).map(([n, p, tvar]) => `## ${n}\n${x[p].map((r) => `- ${radek(tvar, r)}`).join('\n')}`)].join('\n\n');
}
function textNaPostup(druh, k, text) {
  const x = { ...zdrojPostupu(druh, k), dalsi: [] }, uvod = [];
  for (const [, p] of ODDILY_POSTUPU[druh]) x[p] = [];
  let oddil = null, cil = uvod;
  for (const r of String(text).split('\n')) {
    const h = /^##?\s+(.*)$/.exec(r);
    if (h) {
      oddil = ODDILY_POSTUPU[druh].find(([n]) => n.toLowerCase() === h[1].trim().toLowerCase()) || null;
      if (oddil) cil = x[oddil[1]]; else { cil = []; x.dalsi.push([h[1].trim(), cil]); }
      continue;
    }
    const t = r.replace(RADEK_ODRAZKY, '$1').trim();
    if (!t) continue;
    const casti = t.split('|').map((c) => c.trim()), tvar = oddil && oddil[2];
    cil.push(tvar === 'kroky' ? { nazev: casti[0], popis: casti.slice(1).join(' | ') } : tvar === 'trojice' ? [casti[0], casti[1] || '', casti[2] || ''] : tvar === 'dvojice' ? [casti[0], /^https?:\/\//.test(casti[1] || '') ? casti[1] : ''] : t);
  }
  x[uvodPostupu[druh]] = uvod.join(' ');
  return x;
}
const postup = (druh, k) => { const u = db.sablonyDokumentu?.[`${druh}:${k}`]; return u && zdrojPostupu(druh, k) ? textNaPostup(druh, k, u.text) : zdrojPostupu(druh, k); };
const ukonUpraveny = (k) => postup('ukon', k);
const navodUpraveny = (k) => dosadObec(postup('navod', k));   // {krajskyUrad} a {okres} zustavaji v textu k uprave jako znacky
const dalsiOddily = (x) => (x.dalsi || []).map(([n, r]) => `<h2>${esc(n)}</h2><ul>${r.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>`).join('');
const odkazPredpisu = ([t, url]) => `<li>${esc(t)}${url ? ` <a href="${esc(url)}" target="_blank" rel="noopener">otevřít</a>` : ''}</li>`;
const tlacitkoPostupu = (klic) => `<button class="btn" data-act="sabd-upravit" data-k="${klic}">Upravit text</button>`;

// ---------- sestaveni dokumentu ----------
function sablonaDokumentu(klic) {
  if (Object.hasOwn(SABLONY_DOKUMENTU, klic)) return SABLONY_DOKUMENTU[klic];
  const [druh, k] = String(klic).split(':');
  if (druh === 'spravni' && UKONY_POPLATKY[k]) return spravniSablona(k);
  if ((druh === 'ukon' && UKONY[k]) || (druh === 'navod' && NAVODY[k])) return { nazev: zdrojPostupu(druh, k).nazev, skupina: druh === 'ukon' ? 'Další úkony' : 'Právní opora', postup: druh, udaje: {}, text: postupNaText(druh, k) };
  return null;
}
const klicePostupu = () => [...UKONY_PORADI.map((k) => `ukon:${k}`), ...Object.keys(NAVODY).map((k) => `navod:${k}`)];
const klicSablon = () => [...Object.keys(SABLONY_DOKUMENTU), ...UKONY_PORADI.map((k) => `spravni:${k}`), ...klicePostupu()];

// rozepsana uprava: { klic, text, puvodni, dok }; drzi se mimo view, aby prezila klik jinam
let sabKoncept = null;
let sabNahled = false;   // true = dokument se prave sklada do nahledu z rozepsaneho textu
const textSablony = (klic) => (sabNahled && sabKoncept?.klic === klic ? sabKoncept.text : db.sablonyDokumentu?.[klic]?.text ?? sablonaDokumentu(klic).text);

const ZNACKA_UDAJE = /\{([^{}\n]+)\}/g;
function textNaDokument(text, udaje) {
  const ma = (k) => Object.hasOwn(udaje, k);
  const blok = (k) => (ma(k) && udaje[k] && udaje[k].html !== undefined ? udaje[k] : null);
  // hodnota do textu; { text } je uz pripravene HTML bez obalu (datace), neznama znacka zustane viditelna
  const dosad = (r) => tucne(r).replace(ZNACKA_UDAJE, (cele, k) => {
    // tucne() text uz osetrila (esc), nazev udaje se proto hleda v osetrene podobe
    const nazev = Object.keys(udaje).find((x) => esc(x) === k);
    if (nazev === undefined) return cele;
    const v = udaje[nazev];
    return v && v.html !== undefined ? v.html : v && v.text !== undefined ? v.text : esc(v ?? '');
  });
  const out = [];         // { html, nadpis }
  let odstavec = [], druhOdstavce = '', seznam = [], tabulka = [], mezera = false;
  const pridej = (html, nadpis = false, vedle = 0) => out.push({ html, nadpis, vedle });
  const styl = (s = '') => { const m = mezera ? `margin-top:20px${s ? ';' : ''}` : ''; mezera = false; return m || s ? ` style="${m}${s}"` : ''; };
  const konec = () => {
    if (odstavec.length) {
      const t = odstavec.join('<br>');
      pridej(druhOdstavce === '>' ? `<p class="center"${styl()}>${t}</p>` : druhOdstavce === '~' ? `<p${styl('font-size:10pt')}><i>${t}</i></p>` : `<p${styl()}>${t}</p>`);
    }
    if (seznam.length) pridej(`<ul class="odrazky"${styl()}>${seznam.map((x) => `<li>${x}</li>`).join('')}</ul>`);
    if (tabulka.length) {
      const sloupcu = Math.max(...tabulka.map((r) => r.length));
      const bunky = (r) => Array.from({ length: sloupcu }, (_, i) => `<td${i === 0 && sloupcu === 2 ? ' width="38%"' : ''}>${r[i] || '&nbsp;'}</td>`).join('');
      pridej(`<table class="doc-table" border="1" cellspacing="0" cellpadding="6" width="100%"${styl()}>${tabulka.map((r) => `<tr>${bunky(r)}</tr>`).join('')}</table>`);
    }
    odstavec = []; seznam = []; tabulka = []; druhOdstavce = '';
  };
  for (const radek of String(text || '').replace(/\r/g, '').split('\n')) {
    const r = radek.trim();
    // udaj, ktery neni k dispozici (null), vynecha cely radek
    if ([...r.matchAll(ZNACKA_UDAJE)].some((m) => ma(m[1]) && udaje[m[1]] === null)) continue;
    if (!r) { konec(); continue; }
    const sam = /^\{([^{}]+)\}$/.exec(r);
    if (sam && blok(sam[1])) { konec(); pridej(blok(sam[1]).html, false, blok(sam[1]).vedle || 0); continue; }
    if (/^\[mezera\]$/i.test(r)) { konec(); mezera = true; continue; }
    if (/^\[přes celou šířku\]$/i.test(r)) { konec(); pridej('', true); continue; }
    const podpisy = /^\[podpisy?\]\s*(.*)$/i.exec(r);
    if (podpisy) {
      konec(); mezera = false;
      const mista = podpisy[1].split('||').map((m) => `<div>${m.split('|').map((c) => dosad(c.trim())).join('<br>')}</div>`);
      pridej(`<div class="podpisy">${mista.length === 1 ? '<span></span>' : ''}${mista.join('')}</div>`, true);
      continue;
    }
    // podminka „{jen …}“ muze stat i pred znakem nadpisu nebo odrazky
    const holy = r.replace(/^(\{([^{}]+)\})+/, (cele) => ([...cele.matchAll(ZNACKA_UDAJE)].every((m) => ma(m[1]) && udaje[m[1]] === '') ? '' : cele)).trim();
    if (!holy) continue;
    const h = /^(##?)\s+(.*)$/.exec(holy), o = RADEK_ODRAZKY.exec(holy);
    if (h) { konec(); const n = h[1].length; pridej(`<h${n}${styl()}>${dosad(h[2]).replace(/<\/?b>/g, '')}</h${n}>`, true); continue; }
    if (o) { if (odstavec.length || tabulka.length) konec(); seznam.push(dosad(o[1])); continue; }
    if (/^\|.*\|$/.test(holy)) { if (odstavec.length || seznam.length) konec(); tabulka.push(holy.slice(1, -1).split('|').map((c) => dosad(c.trim()))); continue; }
    const z = /^([>~])\s*(.*)$/.exec(holy), druh = z ? z[1] : '';
    if (seznam.length || tabulka.length || (odstavec.length && druh !== druhOdstavce)) konec();
    druhOdstavce = druh;
    odstavec.push(dosad(z ? z[2] : holy).replace(/^\[\s?\]/, '[ &nbsp; ]'));
  }
  konec();
  // blok stojici vpravo (QR kod): text az do dalsiho nadpisu nebo podpisu je vlevo od nej; tabulku prevede stejne i Word
  let html = '';
  for (let i = 0; i < out.length; i++) {
    if (!out[i].vedle) { html += out[i].html; continue; }
    const vlevo = [];
    let j = i + 1;
    while (j < out.length && !out[j].nadpis && !out[j].vedle) vlevo.push(out[j++].html);
    html += `<table width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse"><tr><td width="${100 - out[i].vedle}%" style="vertical-align:top">${vlevo.join('')}</td><td width="${out[i].vedle}%" align="right" style="vertical-align:top">${out[i].html}</td></tr></table>`;
    i = j - 1;
  }
  return html;
}
const zeSablony = (klic, udaje = {}) => textNaDokument(textSablony(klic), { ...spolecneUdaje(), ...udaje });
// dokument s ukazkovymi udaji, kdyz se text upravuje z Nastaveni
const ukazkaSablony = (klic) => (klic === 'paragon' ? `<div class="paragon-dil">${zeSablony(klic, ukazkoveUdaje(klic))}</div>` : zeSablony(klic, ukazkoveUdaje(klic)));
const ukazkoveUdaje = (klic) => Object.fromEntries(Object.entries(sablonaDokumentu(klic).udaje).map(([k, [, u]]) => [k, u]));

// Letak Kam s odpadem ma obecne zneni; obec s mistnim profilem dostane svoje jako upraveny text (PROFIL.trideni = [[co, cim], ...]).
const trideniZProfilu = () => PROFIL.trideni.reduce((t, [co, cim]) => t.replace(co, () => cim), SABLONY_DOKUMENTU.trideni.text);
DOPLNKY_DAT.push(() => {
  if (db.sablonyDokumentu) return;
  db.sablonyDokumentu = {};
  if (PROFIL.trideni && maProfil()) db.sablonyDokumentu.trideni = { text: trideniZProfilu(), vychozi: SABLONY_DOKUMENTU.trideni.text, kdy: '' };
});

// ---------- uprava textu ----------
// Uprava se otevira nad dokumentem (view.dokument.uprava). Dokument otevreny z evidence se sklada znovu funkci d.vytvor
// a po ulozeni se ukaze s novym textem; z Nastaveni a z postupu (d.jenUprava) se po ulozeni vraci zpatky.
function otevritUpravu(d) {
  const klic = d.sablona;
  if (sabKoncept?.klic !== klic) {
    if (sabZmeneno() && !confirm(`Máte rozepsanou úpravu textu „${sablonaDokumentu(sabKoncept.klic).nazev}“, která není uložená. Zahodit ji?`)) return false;
    const text = textSablony(klic);
    sabKoncept = { klic, text, puvodni: text };
  }
  d.uprava = true;
  return true;
}
const sabZmeneno = () => !!sabKoncept && sabKoncept.text !== sabKoncept.puvodni;
function sabHtmlNahledu(d) {
  sabNahled = true;
  try { return d.vytvor ? d.vytvor() : ukazkaSablony(d.sablona); } finally { sabNahled = false; }
}
// znacky v textu, ktere aplikace nezna, a udaje z vychoziho textu, ktere v upravenem chybi
function sabKontrola(klic, text) {
  const s = sablonaDokumentu(klic), zname = new Set([...Object.keys(SPOLECNE_UDAJE), ...Object.keys(s.udaje)]);
  if (s.postup) return [];
  const v = (t) => new Set([...t.matchAll(ZNACKA_UDAJE)].map((m) => m[1]));
  const ted = v(text), nezname = [...ted].filter((k) => !zname.has(k)), chybi = [...v(s.text)].filter((k) => !ted.has(k) && !k.startsWith('jen '));
  return [
    nezname.length && [`Tyto údaje aplikace nezná a vytiskne je tak, jak jsou: ${nezname.map((k) => `{${k}}`).join(', ')}.`, true],
    chybi.length && [`Oproti výchozímu textu chybí: ${chybi.map((k) => `{${k}}`).join(', ')}. Jestli jste je vynechali schválně, je to v pořádku.`, false],
  ].filter(Boolean);
}
const vSabKontrola = () => sabKontrola(sabKoncept.klic, sabKoncept.text).map(([t, z]) => `<li class="${z ? 'zle' : ''}">${esc(t)}</li>`).join('');

function vUpravaTextu(d) {
  const klic = d.sablona, s = sablonaDokumentu(klic), ulozena = db.sablonyDokumentu[klic];
  const zmenaVychoziho = ulozena && ulozena.vychozi !== s.text;
  const udaje = [...Object.entries(s.udaje).map(([k, [popis]]) => [k, popis]), ...Object.entries(SPOLECNE_UDAJE).filter(([k]) => !Object.hasOwn(s.udaje, k))];
  const fmt1 = (f, text, title) => `<button type="button" class="fmt" data-act="sabd-fmt" data-f="${f}" title="${title}">${text}</button>`;
  return `<div class="between" style="margin-bottom:16px"><button class="btn" data-act="sabd-zavrit">← Zpět bez uložení</button>
      <span>${ulozena ? '<button class="btn" data-act="sabd-vychozi">Vrátit výchozí text</button> ' : ''}<button class="btn primary" data-act="sabd-ulozit">Uložit text</button></span></div>
    <h1>Úprava textu: ${esc(s.nazev)}</h1>
    <p class="muted">${s.postup ? 'Názvy oddílů začínající ## nechte, jak jsou; každý bod začíná pomlčkou. Část za svislou čárou je popis kroku nebo odkaz na předpis. Údaje ve složených závorkách doplní aplikace podle kraje a okresu obce.' : 'Upravený text platí pro všechny další tisky tohoto dokumentu. Údaje ve složených závorkách doplní aplikace.'}</p>
    ${s.pozor ? `<p class="hlaska">${esc(s.pozor)}</p>` : ''}
    ${zmenaVychoziho ? `<div class="hlaska" id="sabd-zmena"><b>Výchozí text se od vaší úpravy změnil</b>, třeba kvůli nové právní úpravě. Váš text platí dál; porovnejte ho s novým zněním.
      <details><summary>Zobrazit nové výchozí znění</summary><pre style="white-space:pre-wrap;font:inherit">${esc(s.text)}</pre></details></div>` : ''}
    <div class="sabd">
      <div class="card"><div class="fmt-lista">${s.postup ? fmt1('odrazka', '• bod', 'Bod seznamu') : `${fmt1('tucne', '<b>B</b>', 'Tučné písmo')}${fmt1('# ', 'Nadpis', 'Hlavní nadpis')}${fmt1('## ', 'Podnadpis', 'Podnadpis')}${fmt1('> ', 'Podtitul', 'Šedý řádek pod nadpisem')}${fmt1('~ ', 'Drobné', 'Drobné písmo kurzívou')}${fmt1('odrazka', '• odrážky', 'Odrážky')}`}</div>
        <textarea id="sabd-text" aria-label="Text dokumentu" spellcheck="true" lang="cs">${esc(sabKoncept.text)}</textarea>
        <ul class="hlidky" id="sabd-kontrola">${vSabKontrola()}</ul>
        ${s.postup ? '' : `<details ${d.udajeOtevrene === false ? '' : 'open'}><summary>Údaje, které doplní aplikace (kliknutím vložíte)</summary>
          <div class="sabd-udaje">${udaje.map(([k, popis]) => `<button type="button" class="link" data-act="sabd-vlozit" data-k="${esc(k)}">{${esc(k)}}</button><span class="muted">${esc(popis)}</span>`).join('')}</div></details>
        <details><summary>Jak se text zapisuje</summary><p class="muted">Prázdný řádek odděluje odstavce. <b>[mezera]</b> udělá větší mezeru, <b>[přes celou šířku]</b> ukončí text vedle QR kódu, <b>[podpisy] jméno | funkce</b> místo pro podpis (dva podpisy oddělí ||), <b>| první | druhý |</b> je řádek tabulky. Řádek s údajem, který není k dispozici, se nevytiskne.</p></details>`}</div>
      <div><p class="muted" style="margin-top:0">Náhled${d.vytvor || s.postup ? '' : ' s ukázkovými údaji'}</p><div class="doc-preview sabd-nahled" id="sabd-nahled">${sabNahledObsah(d)}</div></div>
    </div>`;
}
const sabNahledObsah = (d) => (sablonaDokumentu(d.sablona).postup ? `<h1>${esc(sablonaDokumentu(d.sablona).nazev)}</h1>${textNaDokument(dosadObec(sabKoncept.text).replace(/ \| /g, ' – '), {})}` : hlavickaDokumentu() + sabHtmlNahledu(d));

document.addEventListener('input', (e) => {
  if (e.target.id !== 'sabd-text' || !sabKoncept) return;
  sabKoncept.text = e.target.value;
  const d = view.dokument;
  if (!d?.uprava) return;
  $('#sabd-nahled').innerHTML = sabNahledObsah(d);
  $('#sabd-kontrola').innerHTML = vSabKontrola();
});

function sabPoZmene() {
  const d = view.dokument;
  sabKoncept = null;
  ulozit();
  if (d.jenUprava) { delete view.dokument; return; }
  d.uprava = false; d.html = d.vytvor();
}
Object.assign(akce, {
  'sabd-upravit': (d) => {
    // z otevreneho dokumentu (bez klice), nebo z Nastaveni a z postupu
    const dok = d.k ? { nazev: d.k, sablona: d.k, jenUprava: true, html: '' } : view.dokument;
    if (!dok || !sablonaDokumentu(dok.sablona) || !otevritUpravu(dok)) return false;
    view = { ...view, dokument: dok };
    return 'nahoru';
  },
  'sabd-zavrit': () => {
    if (sabZmeneno() && !confirm('Zahodit neuložené změny textu?')) return false;
    sabKoncept = null;
    if (view.dokument.jenUprava) delete view.dokument; else view.dokument.uprava = false;
    return 'nahoru';
  },
  'sabd-ulozit': () => {
    const { klic, text } = sabKoncept, vychozi = sablonaDokumentu(klic).text;
    if (!text.trim()) { alert('Text dokumentu je prázdný. Napište ho, nebo vraťte výchozí text.'); return false; }
    if (text.trim() === vychozi.trim()) delete db.sablonyDokumentu[klic];
    else db.sablonyDokumentu[klic] = { text: text.replace(/\s+$/, ''), vychozi, kdy: dnes() };
    sabPoZmene();
    return 'nahoru';
  },
  'sabd-vychozi': () => {
    if (!confirm('Vrátit výchozí text? Vaše úprava tohoto dokumentu se smaže.')) return false;
    delete db.sablonyDokumentu[sabKoncept.klic];
    sabPoZmene();
    return 'nahoru';
  },
  'sabd-fmt': (d) => {
    const el = $('#sabd-text');
    if (d.f === 'tucne') fmtTucne(el);
    else if (d.f === 'odrazka') fmtOdrazka(el);
    else {
      const od = el.value.lastIndexOf('\n', el.selectionStart - 1) + 1, konecRadku = el.value.indexOf('\n', od), kam = konecRadku < 0 ? el.value.length : konecRadku;
      const radek = el.value.slice(od, kam), znak = /^(##?|[>~])\s+/.exec(radek), holy = radek.replace(/^(##?|[>~])\s+/, '');
      const nove = znak && znak[0].trim() === d.f.trim() ? holy : d.f + holy;
      zmenText(el, od, kam, nove, od + nove.length, od + nove.length);
    }
    return false;
  },
  'sabd-vlozit': (d) => { const el = $('#sabd-text'), t = `{${d.k}}`; zmenText(el, el.selectionStart, el.selectionEnd, t, el.selectionStart + t.length, el.selectionStart + t.length); return false; },
});

// ---------- prehled v Nastaveni ----------
function vSablonyDokumentu() {
  const skupiny = {};
  for (const k of klicSablon()) (skupiny[sablonaDokumentu(k).skupina] ??= []).push(k);
  const radek = (k) => {
    const s = sablonaDokumentu(k), u = db.sablonyDokumentu[k];
    return `<li><span>${esc(s.nazev)}${s.postup ? ' <span class="muted">(postup)</span>' : ''} ${u ? `<span class="tag ok">upraveno${u.kdy ? ` ${fmt(u.kdy)}` : ''}</span>` : ''}${u && u.vychozi !== s.text ? ' <span class="tag warn">výchozí text se změnil</span>' : ''}</span>
      <button class="btn" data-act="sabd-upravit" data-k="${k}" aria-label="Upravit text: ${esc(s.nazev)}">Upravit text</button></li>`;
  };
  return `<div class="card" id="sablony-dokumentu"><h2>Texty dokumentů</h2>
    <p class="muted">Dokumenty a formuláře, jejichž text je daný předem. Upravit je můžete tady, nebo tlačítkem Upravit text přímo u otevřeného dokumentu. Upravený text platí pro všechny další tisky, výchozí jde kdykoli vrátit. Na odkazy na předpisy v upraveném textu si pak dohlédněte sami.</p>
    ${Object.entries(skupiny).map(([n, k]) => `<h3>${n}</h3><ul class="list">${k.map(radek).join('')}</ul>`).join('')}</div>`;
}
ZDROJE_HLEDANI.push(() => klicSablon().filter((k) => !sablonaDokumentu(k).postup).map((k) => ({ oblast: 'Texty dokumentů', text: `Upravit text: ${sablonaDokumentu(k).nazev}`, popis: '', dalsi: '', odkaz: { act: 'sabd-ukaz', id: k } })));
akce['sabd-ukaz'] = (d) => { view = { tab: 'obec', nastSekce: 'dokumenty' }; return akce['sabd-upravit']({ k: d.id }); };
