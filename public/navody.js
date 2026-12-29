// Navody k povinnostem obce: o co jde, jak postupovat, pravni opora.
// Texty jsou orientacni pomucka, zavazne je aktualni zneni predpisu.
const ZPL = (cislo) => `https://www.zakonyprolidi.cz/cs/${cislo}`;
const NAVODY = {
  zasedani: {
    nazev: 'Zasedání zastupitelstva: svolání, průběh, zápis',
    skupina: 'Zastupitelstvo',
    oCoJde: 'Zastupitelstvo rozhoduje o nejdůležitějších věcech obce (rozpočet, majetek, vyhlášky). Musí se sejít aspoň jednou za tři měsíce, zasedání je vždy veřejné a z každého se pořizuje zápis.',
    postup: [
      'Starosta určí termín a sestaví návrh programu. Návrhy do programu mohou dávat členové zastupitelstva a výbory.',
      'Pozvánku (místo, doba, navržený program) vyvěste na úřední desku obecního úřadu aspoň 7 dní před zasedáním. V aplikaci ji vytvoříte v detailu zasedání tlačítkem Pozvánka.',
      'Na začátku ověřte, že je přítomna nadpoloviční většina všech členů (u 7 členů aspoň 4). Určete zapisovatele a ověřovatele zápisu a nechte schválit program.',
      'O každém návrhu usnesení se hlasuje. Usnesení je přijato, jen když pro něj hlasuje nadpoloviční většina všech členů zastupitelstva, ne jen přítomných.',
      'Zápis pořiďte do 15 dnů po zasedání. Podepisuje ho starosta nebo místostarosta a určení ověřovatelé. Uložte ho na obecním úřadě k nahlédnutí.',
      'Zápis a usnesení je vhodné zveřejnit na webu. Zákon to výslovně nenařizuje, ale občan má právo do nich nahlížet. Na web dávejte verzi bez osobních údajů občanů.',
    ],
    lhuty: ['Zasedání nejméně jednou za 3 měsíce', 'Pozvánka na úřední desce aspoň 7 dní předem', 'Zápis do 15 dnů po skončení zasedání'],
    pravo: [
      ['Zákon č. 128/2000 Sb., o obcích: § 87 (potřebná většina), § 92 (svolání, usnášeníschopnost), § 93 (informace o zasedání, veřejnost), § 94 (návrhy), § 95 (zápis)', ZPL('2000-128')],
      ['Zákon o obcích § 16 odst. 2 písm. e): právo občana nahlížet do usnesení a zápisů', ZPL('2000-128')],
      ['Zákon o obcích § 84 a § 85: co smí rozhodnout jen zastupitelstvo', ZPL('2000-128')],
    ],
    pozor: [
      'Není-li při zahájení nebo v průběhu přítomna nadpoloviční většina členů, starosta zasedání ukončí a do 21 dnů svolá náhradní.',
      'Bez řádně vyvěšené pozvánky hrozí zpochybnění přijatých usnesení.',
      'O námitkách člena zastupitelstva proti zápisu rozhoduje nejbližší zasedání.',
    ],
  },
  rozpocet: {
    nazev: 'Rozpočet obce a rozpočtové provizorium',
    skupina: 'Hospodaření',
    oCoJde: 'Rozpočet je finanční plán obce na kalendářní rok. Bez schváleného rozpočtu smí obec od 1. ledna hospodařit jen podle pravidel rozpočtového provizoria. Rozpočet vychází ze střednědobého výhledu a schvaluje ho zastupitelstvo.',
    postup: [
      'Sestavte návrh: očekávané příjmy (daně, poplatky, dotace, nájmy) a výdaje (provoz, opravy, investice). Rozpočet má být zpravidla vyrovnaný; schodek lze krýt jen přebytky minulých let nebo návratnými zdroji.',
      'Návrh zveřejněte na webu a na úřední desce nejméně 15 dní před zasedáním, kde se bude projednávat. Na úřední desce stačí stručnější verzi s údaji o příjmech a výdajích a informací, kde je úplné znění.',
      'Občané mohou podat připomínky písemně ve lhůtě uvedené při zveřejnění nebo ústně na zasedání.',
      'Zastupitelstvo rozpočet schválí usnesením. Je vhodné zároveň určit závazné ukazatele a rozsah, v jakém smí starosta dělat rozpočtová opatření.',
      'Schválený rozpočet zveřejněte na webu do 30 dnů od schválení a nechte ho tam do schválení rozpočtu na další rok. Na úřední desce oznamte, kde je zveřejněn a kde lze nahlédnout do listinné podoby.',
      'Pokud rozpočet do 31. 12. schválen nebude, musí zastupitelstvo předem schválit pravidla rozpočtového provizoria a ta se rovněž zveřejňují.',
    ],
    lhuty: ['Návrh zveřejnit nejméně 15 dní před projednáním', 'Schválený rozpočet zveřejnit do 30 dnů', 'Provizorium schválit před 1. lednem, pokud není rozpočet'],
    pravo: [
      ['Zákon č. 250/2000 Sb., o rozpočtových pravidlech územních rozpočtů: § 3 (střednědobý výhled), § 4 (obsah rozpočtu), § 11 (zveřejnění návrhu a rozpočtu), § 13 (provizorium), § 14 (rozpis)', ZPL('2000-250')],
      ['Zákon o obcích § 84 odst. 2 písm. b): rozpočet schvaluje zastupitelstvo', ZPL('2000-128')],
      ['Vyhláška č. 412/2021 Sb., o rozpočtové skladbě', ZPL('2021-412')],
    ],
    pozor: [
      'Patnáctidenní lhůta se počítá do dne zasedání. Při pozdním vyvěšení je nutné projednání odložit.',
      'Stejná pravidla zveřejňování platí pro střednědobý výhled rozpočtu.',
      'Účetní nebo externí účetní firma obvykle návrh připraví, odpovědnost za zveřejnění a schválení ale nese obec.',
    ],
  },
  'rozpoctova-opatreni': {
    nazev: 'Rozpočtová opatření během roku',
    skupina: 'Hospodaření',
    oCoJde: 'Rozpočtovým opatřením se mění schválený rozpočet: přesun mezi položkami, nový příjem a výdaj (například dotace) nebo vázání výdajů. Výdaj, který v rozpočtu není krytý, nelze provést dřív, než je opatření schváleno.',
    postup: [
      'Zjistěte, kdo smí opatření schválit. Základně zastupitelstvo; v rozsahu, který zastupitelstvo určilo usnesením, může opatření provádět starosta.',
      'Opatření očíslujte v časové řadě (č. 1/2027, 2/2027 …) a evidujte.',
      'Schválené opatření zveřejněte na webu do 30 dnů a na úřední desce oznamte, kde je zveřejněno.',
    ],
    lhuty: ['Zveřejnit do 30 dnů od schválení'],
    pravo: [
      ['Zákon č. 250/2000 Sb. § 16: změny rozpočtu a rozpočtová opatření', ZPL('2000-250')],
      ['Zákon o obcích § 99 odst. 2 a § 102 odst. 2 písm. a): v obci bez rady vykonává tuto pravomoc starosta v rozsahu svěřeném zastupitelstvem', ZPL('2000-128')],
    ],
    pozor: ['Opatření se schvaluje před provedením výdaje, ne zpětně. Výjimky zákon vyjmenovává (například živelní pohroma nebo účelově přijaté prostředky).'],
  },
  inventarizace: {
    nazev: 'Inventarizace majetku a závazků',
    skupina: 'Hospodaření',
    oCoJde: 'Jednou ročně, ke dni účetní závěrky 31. 12., obec ověřuje, že skutečný stav majetku a závazků odpovídá účetnictví. Fyzicky se kontroluje hmotný majetek, dokladově pohledávky, závazky, účty a pozemky.',
    postup: [
      'Starosta vydá plán inventur: co se inventarizuje, termíny, složení inventarizační komise a její předseda.',
      'Členy komise proškolte a nechte je podepsat seznámení s plánem.',
      'Proveďte fyzickou inventuru (budovy, vybavení, technika, zásoby, pokladna) a dokladovou inventuru (bankovní účty podle výpisů, pohledávky z poplatků, závazky, pozemky podle katastru).',
      'Ke každé skupině majetku sepište inventurní soupis s podpisy osob, které inventuru provedly.',
      'Rozdíly (manka, přebytky) vyúčtujte do období, za které se inventarizace dělá.',
      'Komise sepíše inventarizační zprávu. Je to podklad pro účetní závěrku a zajímá se o ni přezkum hospodaření.',
    ],
    lhuty: ['Plán inventur vydat před zahájením inventur', 'Fyzické inventury lze zahájit nejdříve 4 měsíce před 31. 12. a dokončit nejpozději 2 měsíce po něm'],
    pravo: [
      ['Zákon č. 563/1991 Sb., o účetnictví: § 29 a § 30 (inventarizace)', ZPL('1991-563')],
      ['Vyhláška č. 270/2010 Sb., o inventarizaci majetku a závazků (plán inventur, komise, inventurní soupisy, inventarizační zpráva)', ZPL('2010-270')],
    ],
    pozor: [
      'Chybějící nebo formální inventarizace patří k nejčastějším nedostatkům zjištěným při přezkumu hospodaření.',
      'Nezapomeňte na pozemky a věcná břemena: stav porovnejte s výpisem z katastru nemovitostí.',
    ],
  },
  'vyhlasky-poplatky': {
    nazev: 'Obecně závazné vyhlášky o místních poplatcích',
    skupina: 'Poplatky',
    oCoJde: 'Místní poplatky (odpady, psi) může obec vybírat jen na základě obecně závazné vyhlášky. Sazbu, splatnost a osvobození určuje vyhláška v mezích zákona. Vyhlášku vydává zastupitelstvo a vyhlašuje se ve Sbírce právních předpisů územních samosprávných celků.',
    postup: [
      'Před koncem roku zkontrolujte, zda sazby stačí na náklady odpadového hospodářství a zda vyhlášky odpovídají aktuálnímu znění zákona o místních poplatcích.',
      'Chcete-li změnu, připravte novou vyhlášku. Vzory vydává Ministerstvo vnitra (odbor veřejné správy, dozoru a kontroly) a návrh s ním lze předem konzultovat.',
      'Vyhlášku schválí zastupitelstvo nadpoloviční většinou všech členů.',
      'Vyhlášku vložte do Sbírky právních předpisů přes informační systém (sbirkapp.gov.cz). Platná je dnem vyhlášení ve Sbírce, účinná zpravidla patnáctým dnem po vyhlášení, pokud v ní není uvedeno pozdější datum.',
      'Na úřední desce zveřejněte oznámení o vyhlášení. Občany informujte i běžnou cestou (web, leták).',
    ],
    lhuty: ['Poplatkovým obdobím u odpadů je kalendářní rok, proto má změna nabýt účinnosti k 1. 1.', 'Kvůli patnáctidenní lhůtě vyhlásit ve Sbírce nejpozději v polovině prosince'],
    pravo: [
      ['Zákon č. 565/1990 Sb., o místních poplatcích: § 2 (psi), § 10d až § 10r (odpady), § 14 a § 14a (vyhláška, ohlašovací povinnost)', ZPL('1990-565')],
      ['Zákon č. 35/2021 Sb., o Sbírce právních předpisů územních samosprávných celků', ZPL('2021-35')],
      ['Zákon o obcích § 10, § 12 a § 84 odst. 2 písm. h): vydávání vyhlášek', ZPL('2000-128')],
      ['Zákon č. 541/2020 Sb., o odpadech: § 59 (obecní systém odpadového hospodářství)', ZPL('2020-541')],
    ],
    pozor: [
      'Ověřte ve Sbírce, že tam jsou zveřejněny i starší vyhlášky obce. Předpisy vydané před rokem 2022, které obec do Sbírky ve stanovené lhůtě nevložila, pozbyly platnosti.',
      'Zákon stanoví horní hranice sazeb (odpady 1 200 Kč, pes 1 500 Kč, u držitele staršího 65 let 200 Kč). Vyšší sazba by byla nezákonná.',
      'Nedoplatek se vyměřuje platebním výměrem nebo hromadným předpisným seznamem podle daňového řádu.',
    ],
  },
  'zaverecny-ucet': {
    nazev: 'Závěrečný účet a účetní závěrka',
    skupina: 'Hospodaření',
    oCoJde: 'Závěrečný účet je vyúčtování hospodaření obce za uplynulý rok: plnění rozpočtu, stav majetku, fondů a dluhů. Jeho součástí je zpráva o výsledku přezkoumání hospodaření. Zastupitelstvo zároveň schvaluje účetní závěrku.',
    postup: [
      'Po uzavření účetnictví připraví účetní návrh závěrečného účtu. Přiložte zprávu o výsledku přezkoumání hospodaření.',
      'Návrh včetně zprávy zveřejněte na webu a úřední desce nejméně 15 dní před projednáním. Občané mohou podat připomínky.',
      'Zastupitelstvo závěrečný účet projedná do 30. 6. a uzavře výrokem „souhlas s celoročním hospodařením bez výhrad“ nebo „s výhradami“. Při výhradách přijme opatření k nápravě.',
      'Na stejném zasedání schvalte účetní závěrku a sepište o tom protokol.',
      'Schválený závěrečný účet zveřejněte na webu do 30 dnů a nechte ho tam do schválení dalšího závěrečného účtu.',
      'Pokud přezkum zjistil chyby, pošlete přezkoumávajícímu orgánu do 15 dnů po projednání informaci o přijatých opatřeních.',
    ],
    lhuty: ['Návrh zveřejnit nejméně 15 dní před projednáním', 'Projednat do 30. 6.', 'Schválený závěrečný účet zveřejnit do 30 dnů'],
    pravo: [
      ['Zákon č. 250/2000 Sb. § 17: závěrečný účet', ZPL('2000-250')],
      ['Zákon o obcích § 84 odst. 2 písm. b): schvalování závěrečného účtu a účetní závěrky', ZPL('2000-128')],
      ['Vyhláška č. 220/2013 Sb., o schvalování účetních závěrek', ZPL('2013-220')],
      ['Zákon č. 420/2004 Sb. § 13: informace o opatřeních k nápravě', ZPL('2004-420')],
    ],
    pozor: ['Neprojednání závěrečného účtu do 30. 6. je přestupek obce podle zákona o rozpočtových pravidlech územních rozpočtů.'],
  },
  prezkum: {
    nazev: 'Přezkoumání hospodaření obce',
    skupina: 'Hospodaření',
    oCoJde: 'Každá obec musí nechat své hospodaření za kalendářní rok přezkoumat. Malé obce o to zpravidla žádají krajský úřad, který přezkum provádí bezplatně. Druhou možností je auditor na náklady obce.',
    postup: [
      'Do 30. 6. roku, za který se přezkum dělá, požádejte {krajskyUrad}, nebo mu ve stejné lhůtě oznamte, že přezkum zadáváte auditorovi.',
      'Kraj obvykle přijede na dílčí přezkoumání na podzim a na závěrečné na jaře dalšího roku. Termín oznámí předem.',
      'Připravte podklady: rozpočet a jeho změny, zápisy a usnesení zastupitelstva, smlouvy, účetní doklady, inventarizaci, zápisy finančního a kontrolního výboru, doklady o zveřejňování.',
      'Výsledkem je zpráva o výsledku přezkoumání. Projedná se spolu se závěrečným účtem.',
      'Zjištěné chyby napravte a o opatřeních informujte kraj.',
    ],
    lhuty: ['Žádost nebo oznámení do 30. 6. přezkoumávaného roku', 'Informace o nápravě do 15 dnů po projednání závěrečného účtu'],
    pravo: [['Zákon č. 420/2004 Sb., o přezkoumávání hospodaření územních samosprávných celků: § 2 (předmět), § 4 (žádost), § 10 (výsledek), § 13 (náprava)', ZPL('2004-420')]],
    pozor: ['Kontroloři se dívají hlavně na dodržení lhůt zveřejňování, na schvalování rozpočtových opatření, inventarizaci a odměny zastupitelů.'],
  },
  'vyrocni-zprava-106': {
    nazev: 'Výroční zpráva o poskytování informací',
    skupina: 'Zveřejňování',
    oCoJde: 'Obec jako povinný subjekt každý rok zveřejňuje, kolik žádostí o informace podle zákona č. 106/1999 Sb. dostala a jak je vyřídila. Zpráva se dělá, i když žádná žádost nepřišla.',
    postup: [
      'Sečtěte za uplynulý rok: podané žádosti, rozhodnutí o odmítnutí, odvolání, stížnosti podle § 16a a případné soudní rozsudky a poskytnuté licence.',
      'Sepište krátkou zprávu (stačí jedna strana). U nulových počtů uveďte nuly.',
      'Zprávu zveřejněte na webu obce do 1. 3.',
    ],
    lhuty: ['Zveřejnit do 1. března za předchozí rok'],
    pravo: [
      ['Zákon č. 106/1999 Sb., o svobodném přístupu k informacím: § 18 (výroční zpráva), § 5 (povinně zveřejňované informace), § 14 a § 15 (vyřízení žádosti)', ZPL('1999-106')],
    ],
    pozor: ['Na žádost o informace je třeba odpovědět do 15 dnů. Pokud obec informaci neposkytne, musí vydat rozhodnutí o odmítnutí.'],
  },
  'stret-zajmu': {
    nazev: 'Oznámení podle zákona o střetu zájmů',
    skupina: 'Zastupitelstvo',
    oCoJde: 'Starosta je veřejným funkcionářem, i když funkci vykonává jako neuvolněný, a podává oznámení o činnostech, majetku, příjmech a závazcích do Centrálního registru oznámení Ministerstva spravedlnosti. Neuvolněného místostarosty v obci, která nevykonává rozšířenou působnost, se tato povinnost netýká. Uvolněných členů zastupitelstva se týká vždy.',
    postup: [
      'Obec jako podpůrný orgán zapíše nového starostu do registru do 15 dnů od zahájení výkonu funkce. Přístupové údaje pak starosta dostane z registru.',
      'Starosta podá vstupní oznámení do 30 dnů ode dne, kdy byl do registru zapsán.',
      'Každý rok do 30. 6. podá průběžné oznámení za předchozí kalendářní rok.',
      'Po skončení funkce podá výstupní oznámení do 30 dnů.',
      'Bývalého starostu obec z registru ve stejné patnáctidenní lhůtě odepíše.',
    ],
    lhuty: ['Zápis do registru do 15 dnů od zahájení funkce', 'Vstupní oznámení do 30 dnů od zápisu', 'Průběžné oznámení do 30. 6.'],
    pravo: [
      ['Zákon č. 159/2006 Sb., o střetu zájmů: § 2 odst. 1 (kdo je veřejný funkcionář), § 9 až § 12 (oznámení a lhůty), § 14a (podpůrný orgán)', ZPL('2006-159')],
      ['Centrální registr oznámení', 'https://cro.justice.cz'],
    ],
    pozor: [
      'Okruh funkcionářů zúžila novela č. 112/2018 Sb.: neuvolnění místostarostové a radní obcí bez rozšířené působnosti byli z povinnosti vyňati, neuvolněný starosta zůstal.',
      'Nepodání oznámení ve lhůtě je přestupek funkcionáře.',
      'Obecná pravidla střetu zájmů při hlasování platí pro všechny členy zastupitelstva: kdo má na věci osobní zájem, oznámí to před projednáním (§ 83 odst. 2 zákona o obcích).',
    ],
  },
  'uredni-deska': {
    nazev: 'Úřední deska a povinné zveřejňování',
    skupina: 'Zveřejňování',
    oCoJde: 'Obec musí mít úřední desku nepřetržitě veřejně přístupnou a její obsah zveřejňovat také na webu. Vedle toho zákon ukládá trvale zveřejňovat základní informace o obci.',
    postup: [
      'Každý dokument na úřední desce označte dnem vyvěšení a po sejmutí dnem sejmutí. Stejný dokument dejte ve stejný den i na elektronickou úřední desku.',
      'Veďte evidenci vyvěšených dokumentů (co, kdy vyvěšeno, kdy sejmuto, kdo žádal). Sejmuté dokumenty s vyznačenými daty založte.',
      'Písemnosti jiných úřadů (například opatření obecné povahy) vyvěste bez zbytečného odkladu a po sejmutí je s potvrzením vraťte, pokud o to úřad žádá.',
      'Na webu udržujte povinně zveřejňované informace: název, důvod zřízení, organizační strukturu, kontakty, úřední hodiny, číslo účtu, IČ, rozpočet, postup při podání žádosti o informace, sazebník úhrad.',
    ],
    lhuty: ['Většina dokumentů visí 15 dní, pokud zvláštní zákon nestanoví jinak', 'Dnem doručení veřejnou vyhláškou je patnáctý den po vyvěšení'],
    pravo: [
      ['Zákon č. 500/2004 Sb., správní řád: § 26 (úřední deska), § 25 (doručování veřejnou vyhláškou)', ZPL('2004-500')],
      ['Zákon č. 106/1999 Sb. § 5 a vyhláška č. 515/2020 Sb.: struktura povinně zveřejňovaných informací', ZPL('1999-106')],
      ['Zákon č. 99/2019 Sb., o přístupnosti internetových stránek', ZPL('2019-99')],
    ],
    pozor: [
      'Rozhodující je souběžné zveřejnění na fyzické i elektronické desce. Chybí-li jedno z nich, lhůta neběží.',
      'Obce bez rozšířené působnosti nemusí uveřejňovat smlouvy v registru smluv (zákon č. 340/2015 Sb. § 3 odst. 2 písm. k).',
    ],
  },
  'majetek-smlouvy': {
    nazev: 'Nakládání s majetkem obce: záměr, schválení, doložka',
    skupina: 'Hospodaření',
    oCoJde: 'Obec musí majetek využívat účelně a hospodárně a o nakládání s nemovitostmi rozhodovat průhledně. Než prodá, smění, daruje, pronajme, propachtuje nebo vypůjčí nemovitou věc, musí záměr předem zveřejnit, aby se mohli přihlásit další zájemci.',
    postup: [
      'Zjistěte, kdo rozhoduje. O nabytí a převodu nemovitých věcí vždy zastupitelstvo. O nájmu, pachtu a výpůjčce v obci bez rady starosta, pokud si rozhodování nevyhradilo zastupitelstvo.',
      'Záměr vyvěste na úřední desce nejméně na 15 dnů před rozhodnutím. Nemovitost označte údaji z katastru (parcelní číslo, katastrální území), platnými ke dni zveřejnění. V aplikaci záměr připravíte a zapíšete u smlouvy v záložce Smlouvy a majetek.',
      'Po uplynutí lhůty vyhodnoťte nabídky a připomínky a rozhodněte. Rozhodovat lze jen o tom, co bylo v záměru: jiná nemovitost nebo jiný druh nakládání potřebuje nový záměr.',
      'Při prodeji sjednejte cenu obvyklou v místě a čase. Nižší cenu je nutné zdůvodnit, nejlépe přímo v usnesení.',
      'Smlouvu opatřete doložkou, že byly splněny podmínky zveřejnění a schválení. U převodu podejte návrh na vklad do katastru nemovitostí.',
      'Smlouvu zapište do evidence a hlídejte konec doby, výpovědní lhůtu a platby.',
    ],
    lhuty: ['Záměr na úřední desce nejméně 15 dnů před rozhodnutím', 'Veřejnoprávní smlouva o dotaci nad 50 000 Kč: zveřejnit do 30 dnů, nejméně na 3 roky'],
    pravo: [
      ['Zákon č. 128/2000 Sb., o obcích: § 38 (hospodaření s majetkem), § 39 (záměr, cena obvyklá), § 41 (doložka), § 85 (co rozhoduje zastupitelstvo), § 102 odst. 2 a § 99 odst. 2 (rada a starosta)', ZPL('2000-128')],
      ['Zákon č. 250/2000 Sb. § 10a až § 10d: dotace z rozpočtu obce a zveřejnění veřejnoprávních smluv', ZPL('2000-250')],
      ['Zákon č. 340/2015 Sb., o registru smluv: § 3 odst. 2 písm. k) výjimka pro obce bez rozšířené působnosti', ZPL('2015-340')],
    ],
    pozor: [
      'Bez zveřejnění záměru je právní jednání neplatné. Stejně tak, je-li cena nižší než obvyklá a odchylka není zdůvodněna.',
      'Záměr není potřeba u pronájmu bytů a hrobových míst, u nájmu, pachtu a výpůjčky kratších než 30 dnů a u přenechání právnické osobě, kterou obec zřídila nebo ovládá (§ 39 odst. 3).',
      'Prodloužení smlouvy dodatkem nebo nová smlouva se stejným nájemcem je nové nakládání s majetkem. K ověření: zpravidla je potřeba nový záměr.',
      'Člen zastupitelstva, který má na věci osobní zájem, to oznámí před projednáním (§ 83 odst. 2).',
    ],
  },
  'stavba-obce': {
    nazev: 'Projekt obce: příprava, povolení a realizace',
    skupina: 'Projekty a dotace',
    oCoJde: 'Společný postup pro stavbu, opravu nebo větší nákup. U stavby je potřeba vyjasnit vlastnictví, povolení a souhlasy, peníze, dodavatele a případnou dotaci, a to ve správném pořadí.',
    postup: [
      'Popište rozsah a rozdělte ho na části. U každé zjistěte vlastníka pozemku i stávající stavby.',
      'Ověřte územní plán a limity území. Schvalte záměr a zařaďte výdaj do rozpočtu.',
      'Zadejte dokumentaci a vyžádejte stanovisko stavebního úřadu k celému záměru. Povolení není třeba jen u drobných staveb a vyjmenovaných změn využití území.',
      'Zajistěte vyjádření a souhlasy: vlastníci, správci sítí, u silnic správce silnice a policie, u vody správce toku a vodoprávní úřad.',
      'Přečtěte pravidla dotace dřív, než podepíšete smlouvu. Některé programy chtějí povolení nebo smlouvu už při podání žádosti.',
      'Vyberte dodavatele, změny řešte písemně, dílo převezměte, zařaďte do majetku a dotaci vyúčtujte.',
    ],
    lhuty: ['Lhůty určuje povolení, smlouva a pravidla dotace', 'Termíny jednotlivých kroků se hlídají v projektu a kalendáři'],
    pravo: [
      ['Stavební zákon č. 283/2021 Sb.: § 34a (příslušný úřad), § 171 (povolení), příloha č. 1 (drobné stavby)', ZPL('2021-283')],
      ['Vyhláška č. 146/2024 Sb., o požadavcích na výstavbu (i přístupnost)', ZPL('2024-146')],
      ['Zákon č. 128/2000 Sb. § 84, § 85 a § 99 odst. 2: kdo v obci rozhoduje', ZPL('2000-128')],
      ['Zákon č. 250/2000 Sb. § 11 a § 16: rozpočet a jeho změny', ZPL('2000-250')],
      ['Zákon č. 13/1997 Sb. § 9, § 12, § 25, § 30 až § 33: komunikace, mosty a práce u silnice', ZPL('1997-13')],
      ['Zákon č. 254/2001 Sb. § 17 a zákon č. 114/1992 Sb. § 4 a § 8: voda, krajinné prvky, kácení', ZPL('2001-254')],
    ],
    pozor: [
      'Stavební právo se mění: většina novely č. 215/2026 Sb. platí od 1. 1. 2027. Před podáním zkontrolujte aktuální znění.',
      'Drobná stavba neznamená stavbu bez pravidel: platí územní plán, ochranná pásma i požadavky na výstavbu. Více částí jedné akce nechte posoudit společně.',
      'Obec nemá bez dohody investovat do cizího majetku. U stavby v havarijním stavu nečekejte na projekt, bezpečnost musí vlastník zajistit hned.',
    ],
  },
  dotace: {
    nazev: 'Dotace: žádost, smlouva, vyúčtování',
    skupina: 'Projekty a dotace',
    oCoJde: 'Dotace je účelová. Obec musí dodržet smlouvu i program, vše doložit a doklady uchovat. Použití v rozporu s podmínkami je porušením rozpočtové kázně.',
    postup: [
      'Přečtěte celý program a ověřte uznatelné náklady, přílohy a to, co musí být hotové před žádostí.',
      'Schvalte v zastupitelstvu záměr, vlastní podíl a podání žádosti.',
      'Založte pro dotaci vlastní spis. Patří do něj žádost, doručenky, výzvy, smlouva, hlášení, vyúčtování a kontroly.',
      'Po podpisu smlouvy schvalte rozpočtové opatření a zapište termíny.',
      'Změny hlaste poskytovateli předem. Výdaje účtujte odděleně.',
      'Včas podejte vyúčtování. Spis uzavřete až po konci udržitelnosti.',
    ],
    lhuty: ['Lhůty určuje program a smlouva', 'Odvod za porušení rozpočtové kázně lze uložit do 10 let od 1. ledna následujícího roku'],
    pravo: [
      ['Zákon č. 250/2000 Sb.: § 10a (dotace z rozpočtu kraje), § 16 (rozpočtová opatření), § 22 (porušení rozpočtové kázně)', ZPL('2000-250')],
      ['Zákon č. 320/2001 Sb., o finanční kontrole', ZPL('2001-320')],
      ['Vyhláška č. 259/2012 Sb. § 12 (číslo jednací a spis)', ZPL('2012-259')],
    ],
    pozor: ['Penále za prodlení s odvodem je 0,4 promile denně, nejvýše do výše odvodu.', 'U státních a evropských dotací platí jiná pravidla (zákon č. 218/2000 Sb.).'],
  },
  'zakazka-maleho-rozsahu': {
    nazev: 'Veřejná zakázka malého rozsahu',
    skupina: 'Projekty a dotace',
    oCoJde: 'Stavební práce do 9 mil. Kč a dodávky a služby do 3 mil. Kč bez DPH se nemusí zadávat v zadávacím řízení. Obec přesto musí dodržet zásady transparentnosti, přiměřenosti, rovného zacházení a zákazu diskriminace.',
    postup: [
      'Stanovte předpokládanou hodnotu celé akce. Nedělte ji na části, aby se vešla pod limit.',
      'Zkontrolujte vnitřní směrnici obce a podmínky dotace. Použije se přísnější pravidlo.',
      'Pošlete stejnou poptávku více dodavatelům se stejnou lhůtou a hodnocením.',
      'Nabídky vyhodnoťte v písemném záznamu, vylučte střet zájmů a výsledek oznamte.',
      'Uzavřete písemnou smlouvu. Změny jen dodatkem.',
    ],
    lhuty: ['Smlouvu nad 1 mil. Kč bez DPH zveřejnit na profilu zadavatele do 30 dnů', 'Fond obnovy venkova nad 250 000 Kč bez DPH: profil 7 pracovních dnů, nebo 3 oslovení dodavatelé'],
    pravo: [
      ['Zákon č. 134/2016 Sb.: § 6 (zásady), § 16 až § 18 (předpokládaná hodnota), § 27 a § 31 (malý rozsah), § 219 (zveřejnění smlouvy)', ZPL('2016-134')],
      ['Zákon č. 340/2015 Sb. § 3 odst. 2 písm. k): obce bez rozšířené působnosti nemusí zveřejňovat v registru smluv', ZPL('2015-340')],
    ],
    pozor: ['Uschovejte i důkazy o oslovení firem, které nabídku nepodaly.', 'Podmínky dotace mohou zakázat dodavatele spojené s obcí.'],
  },
  'spisova-sluzba': {
    nazev: 'Spisová služba a podací deník',
    skupina: 'Zveřejňování',
    oCoJde: 'Obec musí evidovat všechny doručené a vlastní úřední dokumenty, přidělovat jim čísla jednací, sledovat jejich vyřízení a po uplynutí skartační lhůty je řádně vyřadit. Malá obec smí vést spisovou službu v listinné podobě pomocí podacího deníku. Přechod na elektronickou spisovou službu se má malých obcí týkat do 31. 12. 2028 (zákon č. 223/2026 Sb.); přesné podmínky ověřte u příslušného archivu.',
    postup: [
      'Mějte vydaný spisový řád se spisovým a skartačním plánem (spisové znaky, skartační znaky A/S/V a lhůty).',
      'Každý doručený dokument (pošta, datová schránka, e-podatelna, osobně) označte podacím razítkem a zapište do podacího deníku: pořadové číslo, datum doručení, odesílatel, věc, počet listů a příloh, kdo vyřizuje.',
      'Přidělte číslo jednací a spisový znak. Dokumenty k téže věci spojujte do spisu.',
      'Po vyřízení zapište způsob a datum vyřízení a spis uložte do spisovny.',
      'Jednou za čas proveďte skartační řízení ve spolupráci se Státním okresním archivem{okres}. Bez jeho souhlasu se nesmí nic zničit.',
    ],
    lhuty: ['Datové zprávy se v datové schránce po 90 dnech mažou, proto je ukládejte'],
    pravo: [
      ['Zákon č. 499/2004 Sb., o archivnictví a spisové službě: § 63 až § 70', ZPL('2004-499')],
      ['Vyhláška č. 259/2012 Sb., o podrobnostech výkonu spisové služby', ZPL('2012-259')],
      ['Zákon č. 300/2008 Sb., o elektronických úkonech a autorizované konverzi dokumentů (datové schránky)', ZPL('2008-300')],
    ],
    pozor: [
      'Pokud by obec vedla spisovou službu elektronicky, musí použít systém splňující národní standard a požadavky zákona. Vlastní aplikace může sloužit jen jako pomocná evidence vedle podacího deníku.',
      'Dokument doručený datovou schránkou je doručen okamžikem dodání do schránky, lhůty běží i bez přihlášení.',
    ],
  },
};

const navodOdkaz = (klic, text = 'Právní opora') => (NAVODY[klic] ? `<button class="btn" data-act="navod" data-k="${klic}">${text}</button>` : '');

function vNavody() {
  const n = NAVODY[view.navod] && navodUpraveny(view.navod);
  if (!n) {
    const skupiny = {};
    for (const [k, v] of Object.entries(NAVODY)) (skupiny[v.skupina] ??= []).push([k, v]);
    return `<h1>Právní opora</h1>
      <p class="muted" style="margin:-10px 0 26px">Co která povinnost znamená, jak ji splnit a o který zákon se opírá.</p>
      ${Object.entries(skupiny).map(([s, pol]) => `<div class="card"><h2>${s}</h2><ul class="list">${pol.map(([k, v]) => `<li><a href="#" data-act="navod" data-k="${k}"><b>${v.nazev}</b></a><span class="muted">${esc(navodUpraveny(k).lhuty?.[0] || '')}</span></li>`).join('')}</ul></div>`).join('')}`;
  }
  const souvisejici = db.terminy.filter((t) => t.navod === view.navod && !t.hotovo && t.datum).sort((a, b) => a.datum.localeCompare(b.datum));
  return `<div class="between noprint"><button class="btn" data-act="navod-zpet">← Zpět</button><span>${tlacitkoPostupu(`navod:${view.navod}`)} <button class="btn" data-act="tisk">Tisk</button></span></div>
    <article class="navod">
      <p class="eyebrow">${n.skupina}</p>
      <h1>${n.nazev}</h1>
      <p class="uvod">${esc(n.oCoJde)}</p>
      ${souvisejici.length ? `<div class="navod-terminy noprint">${souvisejici.map((t) => `<a href="#" data-act="kal-ukaz" data-den="${t.datum}" data-key="t:${t.id}">${fmt(t.datum)} · ${esc(t.nazev)}</a> ${tagTermin(t.datum)}`).join('<br>')}</div>` : ''}
      <h2>Jak postupovat</h2><ol>${n.postup.map((x) => `<li>${esc(x)}</li>`).join('')}</ol>
      ${n.lhuty?.length ? `<h2>Lhůty</h2><ul>${n.lhuty.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
      <h2>Předpisy</h2><ul class="pravo">${n.pravo.map(odkazPredpisu).join('')}</ul>
      ${n.pozor?.length ? `<h2>Na co si dát pozor</h2><ul>${n.pozor.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
      ${dalsiOddily(n)}
      <p class="muted" style="margin-top:28px">Text je orientační pomůcka. Závazné je aktuální znění předpisů; u nejasností se obraťte na krajský úřad nebo metodiku Ministerstva vnitra a Ministerstva financí.</p>
    </article>`;
}

Object.assign(akce, {
  navod: (d) => { view = { tab: 'navody', navod: d.k, zpet: view.tab === 'navody' ? view.zpet : view }; return 'nahoru'; },
  'navod-zpet': () => { view = view.zpet || { tab: 'navody' }; },
});
