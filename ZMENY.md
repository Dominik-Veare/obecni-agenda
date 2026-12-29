# Změny po verzích

## 1.23.0 – 29. 12. 2026

Poplatky podle vyhlášky každé obce (Poplatky → Sazby a účet)

- **Které poplatky obec vybírá:** odpady i psy jde vypnout. Přibyl druhý zákonný poplatek za odpady, podle množství (litry nebo kilogramy).
- **Splatnost:** jedna až dvanáct stejných splátek, u odpadů i termín až v následujícím roce.
- **Úlevy a osvobození** pro skupiny osob (v Kč, v procentech, úplné). U poplatníka se zadá, kolika osob v domě se týkají.
- **Psi:** jiné sazby pro některé držitele (například nad 65 let) a poměrná část poplatku podle měsíců.
- **Další místní poplatky** (z pobytu, veřejné prostranství, vstupné, vjezd, zhodnocení pozemku): předpis jednotlivým poplatníkům, platby, doklady, upomínky, nedoplatky i platební výměr. Bez zapnutí se nikde neukazují.
- **Dokumenty** berou z nastavení i splátky, úlevy, články vyhlášky a lhůtu pro ohlášení změn.
- **Variabilní symbol:** výchozí zůstává číslo popisné. Obec si může zvolit vlastní číslo poplatníka, které přidělí aplikace, nebo jen ručně zapsané symboly.
- **Místní profil:** předvyplněné údaje jedné obce jsou mimo kód, v nepovinné složce `mistni/`. Bez ní je aplikace obecná; vyvěšování na web v systému Galileo a krajský Fond obnovy venkova se nabízejí jen obci, která je má nastavené.
- Sazby platí po rocích. Dosud nastavené sazby, splátky, vyhlášky i texty zůstávají beze změny.

## 1.22.0 – 29. 12. 2026

Obecní agenda i pro jiné obce, platební portál, vlastní texty dokumentů a lepší práce s AI

- **Nový název:** aplikace se jmenuje Obecní agenda. Na stávajících počítačích zůstávají data, hesla, zálohy, společná složka, nastavení, znak i barvy, jak jsou; nic se nepřesouvá ani nenastavuje znovu. Nové zálohy se jmenují `Obecni-agenda-zaloha-…` a patří do stejné řady se staršími.
- **Znak a barvy** (Nastavení → Obec a zastupitelstvo): znak jde nahrát z obrázku (PNG, JPG, SVG) a použije se v panelu, v dokumentech i na slavnostních listech. Na výběr jsou čtyři barevné podoby.
- **Údaje obce** mají navíc druh (obec, městys, město), kraj, okres a obec s rozšířenou působností. Podle nich se doplňují texty v Právní opoře, v postupu projektů a nabídka dotačních programů.
- **Nová obec** začíná bez předvyplněných údajů: s neutrálním znakem, prázdnými sazbami a termíny obvyklých povinností od dnešního dne. Přehled připomene, co doplnit.
- **Platba poplatků přes platební portál:** oznámení pro občany, platební údaje i upomínky uvádějí vedle účtu obce a hotovosti také platební portál. Název, adresu a pokyny upravíte v Poplatky → Sazby a účet; bez adresy se portál neuvádí.
- **Vlastní texty dokumentů:** pevné texty tištěných dokumentů si upravíte sami, tlačítkem **Upravit text** u otevřeného dokumentu nebo v Nastavení → Texty dokumentů. Vedle textu je hned náhled, údaje jako rok, sazba nebo jméno doplní aplikace a výchozí text jde kdykoli vrátit. Týká se to oznámení o poplatcích, letáku Kam s odpadem, platebních údajů, upomínky, platebního výměru, ohlášení osvobození, paragonu a potvrzení, pozvánky, prezenční listiny, záznamu o vyvěšení, záměru, doložky, rozpočtového opatření, výroční zprávy podle zákona č. 106/1999 Sb., potvrzení o správním poplatku a postupů v Dalších úkonech a Právní opoře.
- **Upomínka** už netiskne dvě poznámky určené úřadu (úprava lhůty podle místní praxe a ověření předpisů před vyměřením).
- **AI kontrola zápisu:** v kroku Zápis tlačítko **Zkontrolovat zápis s AI** porovná hotový zápis s údaji zasedání, hlasováním, podklady a dřívějšími usneseními a vypíše upozornění. Text zápisu nemění ani nenavrhuje; před odesláním potvrzení vyjmenuje, co odejde.
- **Lhůty podle zákona o obcích:** zápis ze zasedání se hlídá do 15 dnů místo 10 (§ 95 odst. 2) a náhradní zasedání je do 21 dnů místo 15 (§ 92 odst. 3). Platí to od 1. 1. 2024 (novela č. 418/2023 Sb.).
- **AI jde přerušit:** u zápisu, scénáře, shrnutí zprávy i načítání starých zápisů je při práci tlačítko Přerušit. Práce hned skončí, ukončí se i dotaz u Googlu a nic se nezmění.
- **Kratší čekání při přetížení Googlu:** přetížený model se už nezkouší dvakrát, aplikace jde hned na další a přetížený pět minut přeskakuje. Když model 25 vteřin mlčí, zeptá se současně i dalšího a použije odpověď, která přijde dřív. Průběh ukazuje, kolik textu už AI napsala.

## 1.21.1 – 27. 12. 2026

- **Pozvánka rozeslaná mimo aplikaci:** v kroku Rozeslání u zasedání jde zaškrtnout, že pozvánka odešla jinak než e-mailem nebo SMS z aplikace. Doplnit můžete den a poznámku, jak a komu. Krok je pak hotový a Přehled už na rozeslání neupozorňuje.

## 1.21.0 – 27. 12. 2026

Pošta s připraveným zařazením

- **Návrh zařazení u nové zprávy:** aplikace navrhne spis, kam zpráva patří (podle našeho nebo jejich č. j., spisové značky, odesílatele a věci), a napíše proč. Jinak připraví nový spis s věcí, spisovým znakem, druhem podání a lhůtou. Stačí potvrdit, nebo upravit. Bez potvrzení se nic nezapíše a návrh vzniká jen v počítači.

Poplatky po rocích a zápis pro web bez osobních údajů

- **Poplatky platí po rocích:** sazby, splatnosti, čísla vyhlášek, počet osob, psi a osvobození mají platnost od roku. Změna v roce 2027 už nepřepočítá rok 2026 a starší. Kdo se odstěhoval, dostane „Naposledy za rok“ místo smazání, takže platby i dluhy zůstanou.
- **Nedoplatky** (Poplatky → Nedoplatky): dluhy za všechny roky po splatnosti na jednom místě, upomínka za víc let najednou, seznam k tisku a upozornění na Přehledu.
- **Platební výměr:** vzor rozhodnutí s výroky, odůvodněním a poučením, výpočet nejvyššího možného zvýšení, spis s č. j. a hlídání náhradní lhůty. Text před vydáním ověřte.
- **Upomínka** uvádí platná pravidla od roku 2024: zvýšení nejvýš o dvojnásobek rozdílu (§ 11c zákona č. 565/1990 Sb.). Dřív uváděla trojnásobek podle starého znění.
- **Zápis a usnesení pro web:** aplikace navrhne jména, adresy, telefony a další osobní údaje ke skrytí. Vyberete, co zůstane, a doplníte, co nenašla. Vyvěsit nebo uložit jde až po potvrzení, že jste text přečetli. Dosavadní „Zápis pro web“ o upravené verzi jen psal, ale nic neskrýval.

Spisy: uzavření roku, zrušení místo smazání, šanony, hledání v přílohách a skeny

- **Uzavřít rok** (Spisy → Uzavřít rok): kontrola najde mezery v číslech, nevyřízené spisy, spisy bez znaku, bez věci nebo dokumentu, nevypravené dopisy a listy, které chybí v šanonu. Nepoužitá čísla jde zapsat jako zrušená. Uzavření přidá na konec podacího deníku doložku „Ukončeno dne … pořadovým číslem …“ s místem pro podpis (§ 10 odst. 5 vyhlášky č. 259/2012 Sb.) a připraví deník i obsah k tisku. Uzavřít jde od 31. 12., rok jde znovu otevřít. Opožděný spis dostane číslo v letošním roce.
- **Zrušení spisu:** spis zůstane v evidenci i v podacím deníku přeškrtnutý s datem a důvodem a jeho číslo se znovu nepřidělí. Úplně smazat jde jen poslední založený spis, který ještě není na papíře. Zrušení jde vzít zpět.
- **Šanony:** v Tisku šanonu zapíšete, která čísla jsou v kterém šanonu a kde stojí. Spis pak ukazuje, kde leží, a vytisknete štítek na hřbet (široký i úzký šanon). U spisu je nový **Obal spisu** se skartačním znakem, uložením a soupisem dokumentů.
- **Hledání uvnitř příloh:** hledání ve spisech i nahoře v liště prochází text příloh (PDF, Word, Excel, e-maily) a naskenovaných listů a ukáže místo, kde slovo je. Text se rozpoznává jen v počítači, nikam se neposílá.
- **Skeny ze složky skeneru:** vyberete složku, kam skener ukládá, a nový sken se nabídne k dokumentu, který čeká na originál, k jinému spisu nebo jako nový spis. Číslo jednací v názvu souboru spis předvybere. Původní soubor ve složce zůstává. Složka může být i na Disku Google, takže jde skenovat mobilem.

## 1.20.0 – 25. 12. 2026

Nový vzhled „Malina a list“, spisy podle papírového šanonu a rychlejší ukládání

- **Levý panel** je tmavě zelený a záložky má ve skupinách (Každý den, Zastupitelstvo, Úřad, Pomoc). Vlastní pořadí záložek zůstává, nově platí uvnitř skupiny.
- **Horní lišta** na každé stránce: hledání, stav uložení a tlačítko **Nové**, které odkudkoli založí zasedání, zprávu, spis, termín, událost, vyvěšení na desku nebo poplatníka. Totéž najde i hledání (např. „nový termín“).
- **Barvy a písmo:** červená zůstala hlavní akci, číslům a věcem po termínu, zelená značí hotovo a oranžová blížící se termín. Obsah leží na bílých kartách, písmo Figtree je součástí aplikace. Vzhled tištěných dokumentů se nemění.
- **Tmavý režim** má nové, do zelena laděné plochy.
- **Přehled** je jeden seznam podle naléhavosti (Po termínu, Do dvou týdnů, Bez termínu, Později) s filtrem. Vedle něj jsou karty: příští zasedání s postupem, nová pošta, nejbližších 7 dní, rychlé akce a poznámka. Co se zobrazí a v jakém pořadí, nastavíte přímo tlačítkem Upravit přehled. Odškrtnutá věc zůstane do odchodu z Přehledu vidět přeškrtnutá.
- **Pošta** má seznam hned pod filtry. Datová schránka má vlastní tlačítko **Přihlásit k datovce**, oddělené od **Načíst e-maily**, aby se do ní nikdo nepřihlásil omylem. Méně časté akce u zprávy jsou v nabídce Další.
- **Zasedání** má šest kroků (Program, Pozvánka, Rozeslání, Jednání, Zápis, Zveřejnění). Otevře se ten, který je na řadě, a každý nabízí jen svoje dokumenty a údaje. Body programu jsou vlevo i s výsledkem hlasování, vybraný bod se upravuje vpravo.
- **Poplatky** ukazují, kolik je z předpisu vybráno. Platbu zapíšete přímo v řádku (částka, datum, hotově nebo převodem, případně i s paragonem).
- **Spisy, evidence:** u každého spisu je vidět, co chybí v papírovém šanonu (dotisknout, nebo založit originál), a jde podle toho filtrovat. Hledá se ve všech letech, i v dokumentech a názvech souborů. Nový spis se zakládá krátkým formulářem, který rovnou ukáže číslo jednací; zrušený nenechá v řadě prázdné číslo.
- **Spisy, detail:** nahoře jsou tři věci, které musí být hotové (vyřízení, spisový znak, šanon), každá s jedním tlačítkem. Dokument nebo celý spis se tiskne do šanonu přímo odtud.
- **Tisk šanonu** nabízí jen to, co v šanonu chybí nebo se po tisku změnilo. Podací deník a obsah se nabídnou k výměně, jen když už neodpovídají. Vše se otevře v jednom PDF i s přílohami, aplikace napíše, kam který list založit, a po potvrzení si stav zapamatuje. Podací deník má všude stejnou podobu (na výšku) a drží šířky sloupců na každém listu.
- **Usnesení a úkoly** se zobrazují po padesáti s tlačítkem Zobrazit další.
- **Všechny záložky** mají stejnou šířku, přepínač roku i tlačítka.
- **Rychlejší ukládání:** načtené zprávy se při změně evidence neposílají ani nepřepisují, ukládá se jen to, co se změnilo.

## 1.19.0 – 25. 12. 2026

Opravy podle celkové analýzy: datová schránka, zabezpečení, zálohy a data

- **Datová schránka jen na váš pokyn:** aplikace se po spuštění ani na pozadí do datové schránky nepřihlašuje, protože přihlášení má účinky doručení (§ 17 odst. 3 zákona č. 300/2008 Sb.). Zprávy načtete tlačítkem v Poště. Kdo chce původní chování, zapne ho v Pošta → Adresář. Podepsaná zpráva (.zfo), kterou ISDS nevydal, se doplní při dalším načtení nebo tlačítkem ve spisu.
- **PIN zamyká všechno:** zamčená aplikace nevydá přílohy, zálohy, poštu ani nastavení, ne jen hlavní data. Omezení počtu pokusů platí i pro změnu a vypnutí PINu. Rozepsaná změna se uloží ještě před zamčením.
- **Odměny od roku 2027:** hranice rozhodného příjmu je 5 000 Kč (sdělení MPSV č. 186/2026 Sb.), dosud se přebíralo 4 500 Kč z roku 2026. Slevu a procenta pojistného pro rok 2027 ověřte.
- **AI jen se souhlasem:** shrnutí zprávy se před odesláním do Google Gemini zeptá a řekne, co odejde. Potvrzení u zápisu ze zasedání zmiňuje i obsah připojených spisů.
- **Aktualizované knihovny** pro poštu a okno aplikace (Electron 45.8.2), které opravují známé bezpečnostní chyby.
- **Zálohy:** nové zálohování je předem šifrované a nešifrované zálohy nebo společná složka v cloudu se ohlásí na Přehledu. Zálohuje se po částech, takže aplikace i s velkými přílohami dál reaguje. Starší zálohy jdou obnovit jako dřív.
- **Zprávy ve vlastním souboru:** načtené e-maily a datovky jsou v `data/zpravy.json`, takže se při každé drobné změně evidence nepřepisují. Zálohy, denní kopie i sdílení obsahují dál všechno. Data se převedou sama.
- **Dvě okna:** když stejná data změní dvě otevřená okna, aplikace nic nepřepíše a zeptá se, co platí.
- **Web obce:** když web po odeslání neodpoví, aplikace upozorní, že dokument mohl být zveřejněn. Do formuláře, který nezná, nic neodesílá.
- **Hledání datové schránky:** chyba služby se ohlásí a netváří se jako „nic nenalezeno“; u výsledků se zobrazí IČ.
- **Drobnosti:** přílohy a PDF u dokumentů s pomlčkou v označení, správná cesta v návodu k obnově zálohy, překlep u stavu datové zprávy.
- **Údržba:** provozní návod pro zástup (`PROVOZ.md`), pravidla projektu na jednom místě, automatické zkoušky na GitHubu a nová zkouška `z46`.

## 1.18.0 – 22. 12. 2026

Velký audit a balíček vylepšení (Vlny 1–3): bezpečnost dat, legislativa, vzhled a efektivita

- **Bezpečnost dat a kritické opravy:**
  - **Odměny:** zrušena nebezpečná past v `confirm()` při načítání odměn ze zasedání – nahrazeno přehledným náhledovým panelem se třemi tlačítky (*Přidat jako změnu*, *Přepsat základní*, *Zrušit*). Přesnější párování příjmení na hranici slova, `confirm()` při mazání změny, indikace `auto` u SP od rozhodného příjmu a **Export CSV** pro účetní. Karta *Zapsat výplatu* posunuta nahoru a zarovnáno `Od`/`Do`.
  - **Pošta a spisy:** validace spisového znaku *před* založením odpovědi (bez duplicit), *Odeslat / Vypravit* už nepřepisuje směr přijatého dokumentu, bezpečné ověření nového podepsaného PDF přes dočasný soubor, nové č. j. u starší písemnosti bez spisu vždy v aktuálním roce, sjednocený klíč `klicCtecky` (oprava faktur pro *K úhradě*, odpovědí/přeposlání, *do kalendáře* i *AI shrnutí*), potvrzení u *Označit vše přečtené* po zapnutých kanálech a řazení zpráv podle časového razítka.
  - **Úřední deska, smlouvy a rozpočet:** nový záznam na desce začíná s `elektronicky: false`; předčasné sejmutí i obrácená data se hlásí s potvrzením; hlídka § 39 u smluv kontroluje i elektronické vyvěšení, nepřetržitou dobu záměru a chybějící usnesení u převodů; výběr usnesení u smluv a rozpočtu filtruje jen schválená usnesení; ve smlouvách přibyla **historie zaznamenaných plateb** (`s.historiePlateb`).
- **Legislativa a spolehlivost:**
  - **Lhůty 106/1999 Sb. a spisový plán:** při prodloužení (+10 dní) se počítá od posunuté základní lhůty a dál se hlídá původní 15denní lhůta k oznámení; zveřejnění do 15 dní bere datum vypravení odeslaného dokumentu a posun na pracovní den; doplněna připomínka výroční zprávy do 1. 3.; skartační plán správně rozlišuje znaky neběžící od vyřízení a upozorňuje při mazání na použité spisy.
  - **Skeny → PDF a čtečka:** respektována EXIF orientace z mobilů i rotace při *Uložit zvlášť*, aktualizace `dok.listu`, zavírání lupy přes `Esc`; zpráva v čtečce se označí jako přečtená až po úspěšném načtení.
  - **Poplatky:** dynamická sazba u chalupářů, potvrzení rychlé hotovostní platby, kontrola roku a čítače paragonů při úpravě data, nový tisk **Upomínka / výzva k úhradě místního poplatku** (s QR platbou), varování u více bytů pod stejným VS, evidence přeplatku v poznámce platby, lepší detekce duplicit a volba typu `nemovitost` při importu.
- **Vzhled, ovládání a propojení modulů:**
  - Oprava kontrastu primárních tlačítek v tmavém režimu (WCAG AA OK), sjednocený styl polí `tel`/`email`/`search`/`month`, širší hledání v Poště, odstraněné přetečení v `K úhradě` na `1280×720`, srovnané řádky v Rozpočtu, srozumitelnější *označit založené* u listinných dokumentů v *Tisku šanonu* a `aria-label` v *Nastavení* i *Tisku šanonu*.
  - Přímé odškrtávání splněných úkolů z usnesení na **Přehledu**, v **detailu zasedání** i v **kalendáři**; 6krokový stavový proužek zasedání, upozornění na neuzavřené proběhlé zasedání i nerozeslanou pozvánku, `datalist` pro zapisovatele a kontrola ověřovatelů.
  - Odznaky v levém panelu u **Úřední desky** (lze sejmout) a **Usnesení a úkoly** (po termínu); globální `Esc` a `Ctrl+S`; zastupitelstvo a slavnostní listy v `Ctrl+K`; textový snapshot podpisu u slavnostních listů; tlačítka *Rozeslat* a *Scénář* v editoru programu; přidávání `bod.prilohy` jedním klikem v *Rozeslat zastupitelům*; *odstranit diakritiku* v SMS; přesnější scénář (nevyplňuje přítomné před `z.probehlo`, upozorňuje na přílohy u AI); proklik na *Poplatky* a tisk **Potvrzení o úhradě správního poplatku** v *Dalších úkonech*; zpětné odkazy ve spisu na *Úřední desku* a *Smlouvy* + čištění vazeb při smazání spisu; opravy zastaralých odkazů „záložka Obec“ → „Nastavení“.
  - **Kalendář:** nezobrazuje úkoly z neschválených usnesení a upřednostňuje zákonné lhůty před opakovanými úředními hodinami a svozem.
- **Zkoušky:** aktualizovány testy `z5`, `z11`, `z12`, `z13`, `z16`, `z17`, `z18`, `z22`, `z24`, `z28`, `z41`.

## 1.17.2 – 22. 12. 2026

Propojení bodů zasedání s čísly jednacími (spisy)

- **Výběr souvisejících č. j. u bodů zasedání:** v oddílu **Podklady k bodu** přibyl výběr `+ Připojit č. j.…`, který ukládá odkazy na spisy do `bod.spisy` (bez duplicit) a zobrazuje je jako klikatelné štítky s odebráním (`×`).
- **Zpětný odkaz ve spisu:** v pravém panelu detailu spisu se zobrazuje sekce **Zasedání zastupitelstva** s odkazem na zasedání a číslo/název bodu. Tlačítko **Zpět** po prokliku ze zasedání vrací zpět do zasedání.
- **Kontext pro AI (jen obsah):** při tvorbě zápisu i scénáře se z připojených spisů posílá **výhradně jejich obsah** (texty vlastních písemností `dok.text` a soubory/přílohy včetně textu `.eml` zpráv), bez metadat spisu (č. j., věc, datum, odesílatel/adresát, vyřízení, spisový znak ani seznam dokumentů). Duplicitní `zprava.txt` k `zprava.eml` se neposílá dvakrát.

## 1.17.1 – 22. 12. 2026

Oprava duplicitního tisku vlastních dopisů v šanonu

- **Bez duplicitních dopisů v PDF šanonu:** vygenerované PDF dopisu (`d.dopisPdf`), podepsaná verze (`d.podpis.soubor`) i starší verze (`d.stareDopisy`) jsou v tabulce i v liště náhledu výchoze vyškrtnuté s popiskem *(kopie dopisu – už v tisku)* / *(starší znění dopisu)*. Při ručním zaškrtnutí podepsaného PDF dopisu se naopak vynechá duplicitní HTML text dopisu, takže se dokument nikdy nevytiskne dvakrát.
- **Přílohy dokumentů s pomlčkou v ID:** opravena validace v `prevedCastSanonu()` na serveru (`/^[a-z0-9]+(-[a-z0-9]+)?$/i`).

## 1.17.0 – 22. 12. 2026

Mini-průvodce Skeny → PDF, jednotný spisový list (§ 10 vyhl. 259/2012 Sb.) a Pošta

- **Mini-průvodce Skeny → PDF u každého dokumentu ve spisu:** přímo na řádku každého dokumentu (přijatého, odeslaného, interního, úředního záznamu i dopisu) jsou tlačítka **+ Přidat soubory** a **Skeny → PDF**. Při výběru obrázků (`.jpg`, `.png`, `.webp`, `.bmp`) lze listy přehazovat (`←`/`→`), otáčet o 90° (`↻`), přiblížit (`🔍`), zadat název souboru a sloučit je přes `pdf-lib` do čistého vícestránkového A4 PDF (s automatickou orientací a předvyplněním počtu listů), případně uložit zvlášť.
- **Spisy → Tisk šanonu:** zrušen duplicitní závěrečný spisový list; každý dokument má **jeden jednotný úvodní spisový list** se zákonným minimem podle zákona č. 499/2004 Sb. a § 10 vyhlášky č. 259/2012 Sb. (u vlastních písemností jako kompaktní rámeček nad písemností). Podací deník i obsah mají pevnou mřížku sloupců (`table-layout: fixed`) bez lámání čísel jednacích a datumů.
- **Chytrá pravidla a zjednodušený Tisk šanonu:** listinné dokumenty doručené osobně nebo poštou (bez `.eml`/`.zfo`) jsou výchoze označené jako `listinné (netisknout)` a nejsou předvybrané k tisku. Zjednodušena horní tlačítka na jediné **Zobrazit šanon** a přidána hromadná tlačítka **Označit vybrané jako vytištěné / nevytištěné**.
- **Pošta:** přidáno tlačítko **Označit vše přečtené** v liště zpráv pro rychlé vymazání odznaku `99+` a počtů u kanálů.

## 1.16.1 – 22. 12. 2026

Opravy pošty, spisů a tisku šanonu

- **Automatické stažení pošty po startu / načtení stavu z Disku:** výchozí období pošty je 7 dní; po načtení dat se na pozadí stáhnou všechny připojené e-maily i seznam obálek datových zpráv a hned se aktualizuje červené kolečko s počtem nových nepřečtených zpráv.
- **Více čísel jednacích z jedné zprávy:** po zaevidování e-mailu nebo datové zprávy do spisu zůstává ve čtečce tlačítko **+ Další spis** i výběr **Přiřadit k č. j.…** (`m.vazby`); v seznamu i ve čtečce se zobrazují všechny vazby.
- **Oprava čtečky po smazání dokumentu ze spisu:** `uvolniZpravy` čistě odebere smazanou vazbu i cache čtečky; pokud složka dokumentu na disku chybí (`chybiSlozka`), aplikace se při zobrazení i odpovědi/přeposlání automaticky vrátí ke čtení ze schránky.
- **Počet listů u dokumentů (`d.listu`):** v detailu spisu i v tabulce **Spisy → Tisk šanonu** přibylo obousměrně provázané pole **Listů**; **Obsah šanonu** ukazuje skutečný počet listů i rozsahy stran.
- **Tisk šanonu a E-spis:** opravena chyba dvojího zlomu stránky v `strankovatNahledA4()`, která při tisku vytvářela prázdnou stránku jen s hlavičkou a čarou; zmenšena max. výška obrázků v PDF šanonu (`232 mm`); tlačítko **Tisk** při aktivním PDF náhledu tiskne přímo iframe; přidáno tlačítko **E-spis (celý)**.
- **Odeslání podepsaného dokumentu ze spisu a průvodní text:** v detailu spisu přibylo tlačítko **+ Odeslaný dokument** a na každém dokumentu s přílohou **Odeslat / Vypravit**; v průvodci vypravením jsou tlačítka **vložit: odpověď** a **vložit: podepsaná smlouva / dokument**; opraveno ukládání `dsId` a údajů pro ověření doručení datové zprávy.

## 1.16.0 – 19. 12. 2026

Zasedání, AI asistent, Poplatky, Pošta, Tisk šanonu, Odměny a sjednocená záhlaví

- **Zasedání – podklady k jednotlivým bodům:** ke každému bodu programu lze přikládat dokumenty, skeny a fotky (`.png`, `.jpg`, `.jpeg`, `.gif`, `.webp`, `.pdf`, `.docx`, `.doc`, `.odt`, `.rtf`, `.txt`, `.md`). Ukládají se v `data/prilohy/<id bodu>/` a AI asistent s nimi automaticky pracuje při tvorbě zápisu i scénáře.
- **Živý progress bar AI:** při zpracování zápisu i scénáře se zobrazuje pruh průběhu s procenty, aktuálním krokem a pulzujícím upozorněním při čekání na limit/přetížení free tarifu Google Gemini (429/503) či přechodu na záložní model (NDJSON stream `/api/ai/zapis?stream=1`).
- **Horní lišta sdílení:** zelené oznámení *„Načten stav z Disku“* se po 10 sekundách automaticky skryje.
- **Poplatky (Odpady a Poplatek ze psů):** sjednocená a zcela nehybná hlavička s výběrem roku pevně vlevo; u psů přibyly **Dokumenty**, **Vložit seznam (ROB)**, důvod a sledování doložení osvobození i tisk **Ohlášení osvobození od místního poplatku ze psů**.
- **Pošta:** barevné odlišení kanálů ve světlém i tmavém režimu (**Datovka** modrá, **E-mail 1** červená, **E-mail 2** zelená). Po otevření a přečtení zprávy hned zmizí upozornění na novou zprávu (klesne odznak v menu i číslo u kanálu a štítek `nová` se změní na `přečteno`).
- **Spisy – Tisk šanonu:** každý dokument v šanonu má pořadí **úvodní list jednací / vlastní dokument → vybrané přílohy → závěrečný spisový list dokumentu (jednací protokol)**. V liště náhledu je přepínač **HTML náhled | Kompletní PDF náhled (vč. příloh)** přímo v okně a všechny přílohy (včetně automaticky netištěných) lze trvale vyklikávat přímo v náhledu (`d.sanonVyloucene`) s okamžitým propsáním do **Tisku šanonu**.
- **Stabilní záhlaví napříč moduly:** pevné levé přepínače ve Spisech, Kalendáři i Poplatcích už neposkakují; sjednocený nadpis Rozpočtu a oprava odsazení tisku v Dalších úkonech.
- **Odměny zastupitelstva:** opraven výpočet sociálního pojištění i u neuvolněných členů od rozhodného příjmu (4 500 Kč od 2025, 4 000 Kč pro 2024 a starší dle § 5 písm. a) bod 10 zákona č. 187/2006 Sb.), opravena nulová sazba po ukončení funkce, částečně zapsané měsíce ve statistice i zahrnutí bývalých členů do souhrnu podle členů.
- **Nastavení:** přehledný přepínač sekcí **Vše | Obec a zastupitelstvo | Rozhraní a PIN | AI asistent | Sdílení a zálohy**.

## 1.15.0 – 17. 12. 2026

AI asistent: staré zápisy pro styl a kontext, dopisování bez halucinací a bodové doplnění údajů

- **Staré zápisy pro AI (minulé roky):** v záložce **Zasedání** (tlačítko *Staré zápisy pro AI*) i v **Nastavení → AI asistent** lze hromadně nahrávat staré zápisy ze zasedání (`.docx`, `.doc`, `.odt`, `.rtf`, `.pdf`, `.txt`) nebo vložit jejich text. Každý zápis lze zobrazit, upravit (např. začernit citlivé údaje), zapnout či vypnout pro AI nebo smazat. Ukládají se v datech aplikace, takže se automaticky zálohují i sdílejí mezi počítači.
- **Tvorba zápisu z připraveného programu bez vymýšlení:** AI asistent při tvorbě zápisu nově pracuje i s připravenými **podklady k bodům** a **scénářem pro předsedajícího** a s aktivními starými zápisy jako vzorem stylu a kontextu obce. Pokyny i nastavení modelu (`temperature: 0.2`) přísně zakazují vymýšlení faktů nebo kopírování údajů ze starých zápisů.
- **Vyžádání chybějících informací a bodové dokončení:** pokud pro úplné dopsání zápisu chybí nové údaje z průběhu jednání, AI si je vyžádá v přehledném bloku **Chybějící údaje – doplňte bodově**. Po napsání stručných bodových odpovědí a kliknutí na **Odeslat doplnění a dokončit zápis s AI** AI zápis dokončí a nabídne text k převzetí.

## 1.14.0 – 16. 12. 2026

Poplatky (Odpady a Poplatek ze psů)

- Modul **Poplatky** má v záhlaví pevný přepínač dvou hlavních podmodulů: **Odpady** (OZV č. 2/2021) a **Poplatek ze psů** (OZV č. 3/2019). Karty **Sazby a účet** a **Dokumenty** jsou přesunuté pod rozbalovací tlačítka v záhlaví, takže celá pracovní plocha patří přehledu kolik vybrat, kolik je vybráno a kolik zbývá.
- V podmodulu **Odpady** jsou samostatné pohledy **Vše / Občané (ROB) / Chalupáři / Podle č. p. / bytů**, filtr stavu (Nezaplaceno / Zaplaceno / Osvobozeni), živé vyhledávání a tlačítko **✓ Zaplaceno** pro rychlé odškrtnutí platby přímo v řádku.
- **Majitel nemovitosti a počet osob:** poplatek za odpady se násobí počtem osob v nemovitosti (u chalup bez trvalého pobytu 1× sazba 600 Kč dle OZV č. 2/2021). U bytového domu (`19/1`, `19/2`…) se byty rozlišují interně v evidenci, zatímco variabilní symbol pro platby zůstává vždy číslo popisné (`19`); při platbách od více plátců z jednoho č. p. se platba spáruje podle jména správnému plátci.
- **Osvobození (platí v jiné obci):** sledování doložení potvrzení/prohlášení pro daný rok (`osvobozen · chybí doklad`) a tisk formuláře **Ohlášení osvobození od místního poplatku za odpady**.
- **Hotovostní paragon (příjmový pokladní doklad):** tlačítko **Zapsat a vytisknout paragon** vygeneruje na jednu A4 Originál pro poplatníka i Kopii pro pokladnu obce včetně částky slovy. Přibyla možnost **úpravy zapsaného paragonu** (včetně čísla dokladu) a ruční **srovnání číslování dokladů** v Sazbách a účtu.
- **Příprava na online platby (Česká spořitelna /0800):** jednotné párovací rozhraní podle variabilního symbolu = č. p. (`poplatkyOnline`) a rozšířené rozpoznávání sloupců pro výpisy George / Business24.

Pošta, zasedání a tisk

- Vylepšení programu zasedání, nástrojů pošty (hlídání 90denní lhůty datových zpráv, rychlé vyřizování a náhledy) a přesného stránkování A4 při tisku.

## 1.13.2 – 10. 12. 2026

Tisk šanonu s přesnými stranami a statistika odměn zastupitelstva

- **Podací deník a obsah šanonu:** podací deník už nemá sloupec „Šanon“, obsah šanonu se tiskne vždy na samostatné straně bez sloupce „Právě tištěno / Stav“ a místo něj uvádí přesná čísla stran jednotlivých dokumentů (od str. 1 při jednostranném tisku včetně vybraných příloh). Při označení tisku si aplikace pamatuje počet stran dokumentu, aby příští dovytištění plynule navázalo.
- **Odměny zastupitelstva:** orientační statistika a předpočet zbytku letošního roku i celého příštího roku (měsíční přehledy i souhrn podle členů), změna odměny od konkrétního data účinnosti s poměrovým dopočtem po kalendářních dnech měsíce (1. až poslední den) a načítání odměn i data účinnosti z usnesení zasedání (při prázdných odměnách se automaticky doplní z 1. zasedání).

## 1.13.1 – 10. 12. 2026

Tisk šanonu: doručené dokumenty a výběr příloh

- V pohledu **Spisy → Tisk šanonu** se u doručených dokumentů z e-mailu (`.eml`) a datové schránky (`.zfo`) tiskne i text doručené zprávy přímo na spisovém listu.
- Pod každým dokumentem v přehledu šanonu lze jednotlivé přílohy zaškrtávat a vyškrtávat z tisku; technické obálky (`.eml`, `.zfo`, `.p7s`, `.xml`…) a e-mailová loga/podpisy (`logo*.png`, `image001.png`…) jsou předem vyškrtnuté, k dispozici je i rychlé tlačítko „Vyškrtnout všechny obrázky“.
- Nové tlačítko **Uložit kompletní PDF šanonu (vč. příloh)** sloučí do jednoho PDF v přesném pořadí šanonu aktualizovaný podací deník s obsahem, dokumenty a jejich nevyškrtané přílohy (PDF, obrázky, texty i Office dokumenty převedené přes LibreOffice).
- Oprava návratu ze spisu otevřeného z Pošty: tlačítko „← Zpět“ už nenechává zavřený spis uložený v paměti záložky Spisy.

## 1.13.0 – 10. 12. 2026

Samostatné moduly Pošta a Spisy, tisk šanonu a spisové znaky

- Dosavadní modul Pošta a spisy se rozdělil na dva samostatné moduly v levém panelu: **Pošta** (Zprávy ze schránek, K úhradě, + Odeslat zprávu) a **Spisy** (Evidence spisů, Písemnosti, Tisk šanonu, Spisový a skartační plán). Oba moduly lze samostatně řadit a skrývat; uložená data zůstávají beze změny.
- Nový pohled **Spisy → Tisk šanonu** pro vedení fyzické spisovky v šanonech po letech: zobrazuje všechny dokumenty ročníku vzestupně od č. j. 1 po poslední, pamatuje si už vytištěné dokumenty a při každém tisku i dovytištění nových dokumentů dá na začátek aktualizovaný podací deník s obsahem šanonu (včetně přehledu přiložených PDF souborů k dovytištění).
- Automatický návrh spisového znaku ze spisového plánu podle druhu podání a obsahu spisu; před označením spisu jako **Vyřízeno** aplikace vyžaduje zadání spisového znaku (s předvybraným návrhem a potvrzením jedním kliknutím).

## 1.12.1 – 10. 12. 2026

Úřední deska v modulu Zasedání

- Pozvánku na zasedání (i usnesení a zápis pro web) jde vyvěsit na web obce přímo z jejího náhledu tlačítkem „Vyvěsit na úřední desku“: aplikace z aktuálního náhledu (včetně verze „v. r.“) sama vytvoří PDF s datem vyvěšení, nahraje ho na web a automaticky zapíše vyvěšení do evidence úřední desky (sejmutí den po zasedání).
- V detailu zasedání je přímý odkaz „otevřít pozvánku a vyvěsit na web“, viditelný stav vyvěšení včetně hlídek a po dni zasedání rovnou tlačítko pro sejmutí.
- Datum vyvěšení a sejmutí z evidence úřední desky se automaticky dopisuje do samotné pozvánky i do závěru zápisu ze zasedání.

## 1.12.0 – 10. 12. 2026

Napojení úřední desky na web obce (Galileo CMS)

- V záložce Úřední deska přibylo napojení na web obce (`Web obce`): přihlášení proběhne jednou v okně webu (kvůli ochraně reCAPTCHA), relace se uloží šifrovaně a další odesílání už běží na pozadí.
- U každého záznamu na úřední desce je tlačítko „Vyvěsit na web“ s předvyplněnou kategorií podle druhu dokumentu, názvem, daty vyvěšení a sejmutí, č. j., volbou PDF příloh ze spisu i z počítače a přímým odkazem po zveřejnění. Vývojová verze ani zkopírovaná složka dat na ostrý web nezapisují.

Pošta, datová schránka a odesílání zpráv

- Odesílání e-mailu a datové zprávy přímo z aplikace bez čísla jednacího (tlačítko „+ Odeslat zprávu“ v Poště i v Rychlých akcích na Přehledu), s jednoduchým formátováním textu e-mailu a možností zprávu po odeslání zařadit ke spisu.
- Datová schránka při dočasné chybě ISDS 0005 (výpadek časového razítka) zprávu i přílohy přesto zaeviduje a podepsané `.zfo` se pokouší dostáhnout na pozadí (nebo ručně tlačítkem ve spisu).

Přizpůsobení aplikace, Přehled a PIN

- Záložka Obec se přejmenovala na Nastavení a přibylo v ní řazení a skrývání modulů v levém panelu (moduly jde přesouvat i dlouhým podržením přímo v panelu).
- Zabezpečení aplikace PINem s tlačítkem „Zamknout“ vlevo dole.
- Přehled jde přizpůsobit (pořadí a viditelnost sekcí, rychlé akce, horizont blízkých termínů a vlastní poznámka / nástěnka).

## 1.11.0 – 10. 12. 2026

Další úkony úřadu

- Nová záložka Další úkony (v levém panelu nad záložkou Obec) s přehlednou metodikou a odškrtávacím postupem krok za krokem pro úřední agendy prováděné na obecním úřadě pro občany:
  - Legalizace (ověření pravosti podpisu) podle zákona č. 21/2006 Sb. a vyhlášky č. 36/2006 Sb.: aktuální správní poplatek 50 Kč, doklady totožnosti včetně eDokladů (řidičský průkaz nelze), zákazy podle § 13, svědci, ověřovací kniha a doložka.
  - Vidimace (ověření shody opisu nebo kopie s listinou): správní poplatek 30 Kč za započatou stránku, zákazy podle § 9, sešívání a přelepka.
  - Přihlášení nového občana k trvalému pobytu (ohlašovna) podle zákona č. 133/2000 Sb. a č. 269/2021 Sb.: správní poplatek 50 Kč (do 15 let zdarma), doložení oprávnění užívat objekt, oddělení rohu občanského průkazu, potvrzení o změně a lhůta 15 pracovních dnů na nový OP.
  - Výpisy z rejstříků přes Czech POINT (Rejstřík trestů fyzické i právnické osoby a veřejný rejstřík – obchodní, spolkový aj.): rozlišení neveřejného a veřejného výpisu, ověření totožnosti a plná moc, poplatky podle položek 3 a 10 sazebníku.
- Záložka je zapojená do celoaplikačního vyhledávání (`Ctrl+K`), podporuje tisk a světlý i tmavý režim.

## 1.10.0 – 8. 12. 2026

Nastavení obce a poplatky

- Bankovní účet obce se zadává v záložce Obec (údaje obce). Dosavadní účet z poplatků se převezme sám. Na přání se účet uvádí i v zápatí dokumentů.
- Oznámení o místních poplatcích může obsahovat QR kód pro platbu na účet obce a zvýrazněnou informaci, že variabilním symbolem je číslo popisné domu, za který se poplatek platí. Zapíná se zaškrtnutím v kartě Dokumenty v záložce Odpady a poplatky.

Pošta, spisy a písemnosti

- Ve spisu jde založit nový dokument s povinnými náležitostmi: dopis, výzvu, oznámení, úřední záznam, potvrzení nebo jiný dokument (tlačítka „+ Dopis“ a „+ Úřední záznam“, druh se volí i ve formuláři odpovědi). Dokument nese číslo jednací spisu, datum, kdo vyřizuje nebo kdo záznam pořídil, podpis a počet příloh. Úřední záznam je interní dokument spisu; jeho PDF se uloží do spisu tlačítkem u dokumentu.
- Počet příloh je v záhlaví dokumentu a seznam příloh na jeho konci. Přílohy jde vypsat ručně, jinak se počítají soubory přiložené k dokumentu (bez samotného dopisu).
- Podpis u dokumentů s jedním podpisem je víc u pravého okraje.
- Nový pohled Pošta a spisy → Písemnosti: dopis, oznámení, výzva nebo jiný dokument v podobě obecních dokumentů bez čísla jednacího. Část s číslem jednacím se v něm vůbec nezobrazí. Písemnost jde později zařadit do existujícího nebo nového spisu, kde dostane číslo dokumentu spisu.
- Slavnostní listy (v pohledu Písemnosti): čestné poděkování, čestné uznání, diplom, pamětní list k vítání občánků, blahopřání k jubileu. Celý list A4 se znakem obce jako vodoznakem, rámečkem, ozdobným nadpisem, jménem, textem a jedním nebo dvěma podpisy; PDF je bez okrajů hlavičky.

Odměny zastupitelstva

- Nová záložka Odměny: měsíční odměny členů podle usnesení, zápis výplat za měsíc, přehled vyplacených odměn za zvolené období s daní, pojistným člena i obce a náklady obce, tisk přehledu. Sazby jsou po rocích a výplata si nese sazby z doby zápisu. Přehled připomene nezapsanou výplatu za minulý měsíc. Výpočet je orientační (rozhoduje mzdové účetnictví); sociální pojištění a hranici srážkové daně je potřeba ověřit.

## 1.9.0 – 6. 12. 2026

Rychlost a vzhled

- Aplikace reaguje výrazně rychleji, hlavně s větším objemem dat: přehled zpráv a klik na zprávu (dříve přes půl vteřiny, teď kolem 20 ms), Termíny, Usnesení, Úkoly, Přehled, Kalendář a Poplatky. Dlouhé seznamy se zobrazují po částech s tlačítkem „Zobrazit další“.
- Střídmý pohyb tam, kde pomáhá orientaci: obsah se jemně objeví při přechodu na jinou stránku, červená značka v levém panelu přejede k otevřené záložce, nově otevřená položka, nabídka nebo oznámení se rozbalí plynule, měsíc v kalendáři ujede ve směru listování, světlý a tmavý režim se prolnou. Psaní a zaškrtávání na téže stránce se nehýbe. Kdo má ve Windows vypnuté animace, nedostane žádný pohyb.
- Chyba při zobrazení jedné stránky už nenechá prázdné okno: aplikace řekne, že data jsou v pořádku, a ostatní záložky fungují dál.
- Datum psané z klávesnice číslici po číslici se zapíše správně. Dříve se stránka překreslila ve chvíli, kdy kurzor přeskočil ze dne na měsíc, a zbytek číslic přepsal začátek data.

Data, zálohy a práce na více počítačích

- Zápis dat je odolnější: obsah se před přejmenováním vynutí na disk, zápis přes soubor otevřený jiným programem (antivirus, synchronizace Disku) se pár okamžiků opakuje. Příliš velký požadavek dostane srozumitelnou odpověď.
- Když hlavní soubor s daty zmizí ze složky, ve které už aplikace pracovala, nenahradí ho potichu prázdná data (ta by se jinak odeslala na Disk a do záloh). Aplikace nabídne návrat k denní kopii.
- Obnova ze zálohy a načtení stavu z Disku jsou vratné: když se nepovedou (příloha otevřená v jiném programu, odpojené médium), data zůstanou v původním stavu.
- Zálohování i propojení s Google Kalendářem patří ke složce dat, ve které vznikly. Zkopírovaná data (zkušební kopie, přenesení jinam) sama nezálohují ani nepřenášejí, dokud se nastavení neuloží znovu.
- Více počítačů: aplikace pozná, že stav na Disku nevychází z toho, co tento počítač naposledy odeslal, a ohlásí dvojí stav místo tichého přepsání. Rozpoznává stav, který se z Disku ještě nestáhl celý, a připomíná přeskočené načtení. Před načtením novějšího stavu počká na doběhnutí rozepsaného zápisu.

Pošta, spisy a vypravení

- Rozepsaná odpověď ve spisu, průvodce vypravením a rozeslání pozvánky si pamatují, co je v nich napsáno, i když mezitím kliknete jinam.
- Dopis v PDF se považuje za aktuální, jen když se nezměnilo nic, co je v něm vytištěno (text, adresát, datum, číslo jednací, způsob vypravení, podpis). Dřívější znění dopisu se k odeslání nabízí neodškrtnuté. Podepsaný dopis se sám znovu nevytváří.
- Zkušební režim schránky už neoznačí skutečný dokument jako vypravený. E-mail, který server pro některou adresu odmítl, se zapíše jen k adresám, na které opravdu odešel; odmítnuté adresy aplikace vypíše u záznamu o vypravení. Totéž platí pro rozeslání pozvánky zastupitelům.
- Vypravení datovou zprávou: neplatné ID schránky se ohlásí ještě před dotazem na odeslání, dotaz vyjmenuje odesílané soubory. Když datová schránka neodpoví včas, aplikace řekne, že není jisté, zda zpráva odešla, a kde to ověřit.
- Nové tlačítko „Otevřít v poštovním programu“ u vypravení e-mailem i u pozvánky: e-mail se připraví v Outlooku nebo jiném programu s aktuálními adresami, předmětem a textem; dlouhý text jde přes schránku.
- Přehled připomíná dopisy, které čekají na vypravení.
- Číslo dokumentu ve spisu se po smazání vypraveného dokumentu nezopakuje. Odpověď přebírá ID schránky a číslo jednací z posledního doručeného dokumentu téhož adresáta. Dvojí klik na „Zaevidovat“ nezaloží dva spisy.
- Přílohy stažené z e-mailu a datové schránky nesou značku „z internetu“ (Word a Excel je otevřou v chráněném zobrazení), mají bezpečné názvy a nepřepíšou se, když se liší jen velikostí písmen. E-mail bez šifrování se k cizímu serveru připojí jen přes STARTTLS.
- Datum e-mailu s chybějícím nebo nesmyslným údajem v hlavičce se bere z času doručení. Čtečka se nezasekne na zprávě s dlouhým souvislým blokem znaků. Vysypání koše nechá zprávy vedené mezi nevyřešenými fakturami k úhradě.
- Upozornění u datové schránky je přesnější: načtení zpráv je přihlášením se stejnými účinky jako na portálu (§ 17 odst. 3 zákona č. 300/2008 Sb.).

Zasedání

- SMS: tlačítko pro aplikaci na SMS bere aktuální text, čísla se kontrolují (i tvar 00420…), počet zpráv se počítá správně i se znaky, které se v SMS počítají dvakrát.
- Body programu: vlastní číslo v názvu se respektuje, jen když ho mají všechny body nebo když odpovídá pořadí. Bod „5. května – oslavy“ tak nezůstane bez pořadového čísla.
- Návrh od AI se neztratí při přepnutí záložky a použije se u zasedání, pro které vznikl. Když AI neodpoví včas nebo pošle nepoužitelnou odpověď, aplikace to řekne a zkusí další model.

Poplatky, smlouvy, úřední deska, rozpočet

- Částky se čtou jednotně ve tvarech „1 250,50“, „1.250,50“ i „1,250.50“ (výpis z banky, faktury k úhradě, rozpočet). Do polí s částkou jdou zadat haléře.
- Variabilní symbol odvozený z adresy je přísnější (rekreační objekty a adresy mimo obec ho nedostanou). Dosavadní symboly se při aktualizaci nezmění: kde by nové pravidlo dalo jiný, zapíše se dosavadní k poplatníkovi.
- Výpis z banky: pohyb, který už je zapsaný, se pozná i bez shody v textu; pohyb z jiného roku je označený a není předvybraný.
- Čísla příjmových dokladů, smluv a znaků spisového plánu se po smazání nezopakují. Opakovaná platba ke smlouvě drží den v měsíci (31. → 30. → 31.).
- Úřední deska: pozvánka na zasedání se plánuje k sejmutí nejdřív den po zasedání a aplikace upozorní, když byla sejmuta dřív (k ověření podle § 93 odst. 1 zákona o obcích). Roční evidence uvádí i dokumenty vyvěšené v předchozím roce, které v daném roce ještě visely.
- Rozpočet: text bez číslic v poli částky se neuloží jako nula a po opuštění pole v něm zůstane uložená částka v jednotném tvaru. Smazání vyplněného řádku se potvrzuje.

Kalendář

- Google Kalendář: po chybě to aplikace zkusí znovu sama, neplatná položka nezastaví přenos ostatních, po nepovedeném prvním přenosu nevznikne druhý kalendář. Položky mají stálé označení, takže se při přenosu zbytečně nemažou a nezakládají znovu (po aktualizaci se jednou založí nově).
- Export .ics: událost začínající po 23. hodině nepřeteče do dalšího dne, výjimky o svátcích platí pro celou opakovanou řadu.

## 1.8.0 – 4. 12. 2026

- Záložky si pamatují rozpracovaný stav: po návratu na záložku je otevřené totéž co předtím (zasedání, spis, filtr, posun stránky, rozepsaný formulář). Klik na už otevřenou záložku ji vrátí na začátek. Pamatuje se do zavření aplikace.
- Zprávy: se dvěma schránkami mají e-maily značku E1 a E2, označení schránky v řádku a zprávy z druhé schránky jiné podbarvení. Zvolený počet dní k načtení se pamatuje do příště (nově i 14 a 180 dní).
- Pošta a spisy → K úhradě: zprávu s fakturou (e-mail i datovou zprávu) lze ve čtečce označit „K úhradě“. V přehledu se doplní částka, splatnost, variabilní symbol a poznámka, po zaplacení se označí jako vyřešená. Splatnost je v kalendáři, faktury před splatností a po ní v Přehledu. Je to pomocný přehled, ne účetnictví.
- Kalendář: propojení s Google Kalendářem. Po jednorázovém připojení (vlastní klient OAuth v Google Cloud, návod je v aplikaci) aplikace sama přenáší zasedání, termíny, lhůty, úkoly, splatnosti a události do vlastního kalendáře v účtu Google, vždy chvíli po změně. Přenos je jednosměrný, do jiných kalendářů účtu aplikace nevidí. Vývojová verze se nepřipojuje.
- Kalendář: export do souboru .ics pro Outlook, telefon nebo ruční import. Opakované události se přenesou jako opakování.
- Zasedání: pozvánka přes SMS. Zastupitelé mají v záložce Obec telefon; aplikace připraví krátký text bez diakritiky s počtem znaků, čísla příjemců a odkaz pro aplikaci na SMS v počítači. Sama SMS neodesílá, rozeslání se k zasedání zapíše.

## 1.7.0 – 4. 12. 2026

- Práce na více počítačích: aplikace průběžně odkládá stav do společné složky na Disku (nastavení v záložce Obec). Při spuštění sama načte novější stav z jiného počítače, při zavření ten svůj odloží, na nic se neptá. Starší data novější nepřepíšou; když se změnilo na obou počítačích, aplikace nic nesloučí a nechá vybrat. Před každým načtením si původní stav schová. Stav jde šifrovat heslem záloh. Vývojová verze a kopie složky s daty do společné složky nezapisují.
- Verze: u stavu na Disku je vidět, kterou verzí a na kterém počítači vznikl. Aplikace upozorní, když je sama starší než data nebo když jiný počítač pracuje se starší verzí, podívá se do složky s instalačními soubory a nabídne aktualizaci (tlačítko má jen nainstalovaná aplikace).
- Denní kopie dat se uklízejí: zůstává 30 nejnovějších, ze starších první v měsíci po dobu 2 let a potom první v roce. Dokud jsou v datech poškozené znaky, nic se nemaže.
- Nová záložka Úřední deska: evidence vyvěšených dokumentů, nejkratší doba vyvěšení podle druhu, sejmutí, vrácení potvrzení původci, pozvánka na zasedání jedním klikem, záznam o vyvěšení a evidence k tisku. Termíny jsou v Přehledu a kalendáři.
- Spisy mají druh podání (žádost o informace, stížnost, petice, podnět, žádost). Aplikace navrhne lhůtu podle předpisu, konec z víkendu a svátku posune na pracovní den a hlídá zveřejnění poskytnuté informace. Z evidence žádostí o informace vzniká výroční zpráva podle § 18 zákona č. 106/1999 Sb.
- Nová záložka Smlouvy a majetek: smlouvy obce a nemovitosti, kterých se týkají. Hlídá záměr podle § 39 zákona o obcích (napojený na úřední desku), rozhodnutí, doložku podle § 41, konec smlouvy, výpověď, platby a zveřejnění veřejnoprávní smlouvy o dotaci. Text záměru, doložka a přehled smluv k tisku.
- Nová záložka Rozpočet: schválený rozpočet roku a číslovaná rozpočtová opatření. Kontroluje vyrovnanost, rozsah svěřený starostovi a zveřejnění do 30 dnů, počítá rozpočet po změnách. Opatření a přehled roku k tisku.
- Projekty mají druh. Nový druh Volby má harmonogram počítaný od prvního dne voleb, kroky podle druhu voleb a pozvánku členům komise do spisu. Lhůty jsou předvyplněné a označené k ověření podle harmonogramu Ministerstva vnitra.
- Právní opora: nový návod Nakládání s majetkem obce.
- Poplatky převodem: každý poplatník má variabilní symbol (výchozí je číslo z adresy, společné pro domácnost). Platební údaje s QR kódem pro jednu domácnost i hromadně pro všechny, kdo dluží. Číslo účtu obce se kontroluje.
- Poplatky: načtení výpisu z banky (CSV, Excel nebo vložený text). Příchozí platby se spárují podle variabilního symbolu, rozdělí v domácnosti na odpady a psy a zapíšou až po potvrzení; stejný pohyb se podruhé nezapíše.
- Zasedání: pozvánku a podklady jde rozeslat zastupitelům e-mailem (adresy v záložce Obec, pozvánka v PDF v příloze, odeslání až po potvrzení). U zasedání je vidět, kdy a komu se rozesílalo.
- Zasedání: bod Kontrola plnění usnesení se u nového zasedání předvyplní otevřenými úkoly z dřívějších usnesení; tlačítkem je jde doplnit i později.
- Zasedání, které proběhlo, si pamatuje tehdejší složení zastupitelstva. Pozdější změna zastupitelů nezmění staré zápisy, počty hlasů ani potřebnou většinu.
- Termíny: u splněného termínu tlačítko „Znovu za rok“, které založí stejný termín na další rok.
- Hledání přes celou aplikaci (pole vlevo nahoře, Ctrl+K): zasedání, usnesení, termíny, poplatníci, spisy, úřední deska, smlouvy, rozpočet, projekty a právní opora. Na diakritice nezáleží.
- E-mail: odpověď jde poslat na více adres a v kopii. Kopie odeslaného e-mailu se ukládá do složky odeslané pošty ve schránce (jde vypnout v připojení schránky).
- Zprávy: webové a e-mailové adresy v textových e-mailech jsou odkazy; otevírají se stejně jako ostatní až po potvrzení adresy.
- Po úpravě pole se už neztrácí první klik na tlačítko ani do dalšího pole; při přechodu tabulátorem zůstává kurzor v poli.
- Ukládání: při větším objemu dat se mohlo poškodit písmeno s diakritikou a v textu po něm zůstal znak �. Opraveno. Přehled upozorní na texty poškozené dříve a umí je vrátit z denních kopií dat.
- Když soubor s daty nejde přečíst, aplikace ho nepřepíše a nabídne návrat k některé denní kopii. Poškozený soubor odloží stranou.
- Když se změny nedaří uložit, aplikace to ukáže červeným pruhem, zkouší to sama znovu a před zavřením okna se zeptá. Zavření okna těsně po zápisu už změnu neztratí. Obnova ze zálohy nejdřív uloží rozepsané změny.
- Po přenesení dat na jiný počítač aplikace řekne, že v něm chybí heslo k e-mailu nebo datové schránce, a nabídne jeho zadání. Datovou schránku jde odpojit.
- Zprávy: čtečka se posouvá samostatně vedle seznamu. Odkazy ve zprávě se otevírají v běžném prohlížeči až po potvrzení adresy.
- E-mail: zpráva s poškozeným datem už nezablokuje načtení schránky. Při zaevidování se ověřuje, že jde o tutéž zprávu, i když se čísla zpráv ve schránce změnila. Odchozí pošta vyžaduje šifrované spojení.
- Zápis a ostatní texty mají správné tvary podle počtu („jsou přítomni 4 členové“, „ze 7 členů“, „2 zprávy“). Dokumenty se datují „V Lhotě dne“; tvar názvu se nastavuje v záložce Obec.
- Poplatky: číslo příjmového dokladu se po smazání platby nezopakuje, počet měsíců je nejvýš 12.
- Zálohy vývojové verze jsou oddělené od záloh ostrých dat a vývojová verze sama nezálohuje.
- Světlý režim: pole a tlačítka mají zase viditelný okraj.
- AI asistent: úpravy dopsané do návrhu se neztratí při převzetí jiného návrhu.
- Úkoly a termíny se řadí správně i bez vyplněného stavu. Lhůta projektu se zvláštními znaky v názvu jde v kalendáři vybrat.
- Zabezpečení okna: ven se otevírají jen webové a e-mailové adresy, okno nejde přesměrovat na cizí stránku, služba odmítá požadavky cizích stránek a chybný požadavek aplikaci neshodí. Okno se nepřipojí k jiné běžící kopii aplikace nad jinými daty.
- Automatické zkoušky ve složce `zkousky/` (`npm run zkousky`).

## 1.6.1 – 1. 12. 2026

- Projekty jsou obecné: projekt se skládá ze součástí (chodník, most, zastávka, terénní úpravy, sítě, budova, veřejné prostranství, nákup) a podle nich se doplní kroky postupu. Dříve založené projekty se převedou.
- U položky rozpočtu jde označit, pro kterou dotaci je uznatelná; aplikace spočítá podíl obce a upozorní na dvojí financování. Odebraný krok jde vrátit.
- Právní opora: návod k autobusové zastávce nahradil obecný návod k projektu obce. Doplněna pravidla SFDI na rok 2027.

## 1.6.0 – 1. 12. 2026

- Nová záložka Projekty: postup krok za krokem, spisy a korespondence, dotace a peníze, zápisky a tiskový přehled. Šablona pro autobusovou zastávku a pro jiný projekt, předvyplněné podmínky Středočeského Fondu obnovy venkova.
- Projekt umí založit spis s číslem jednacím a spisovým znakem, připravit dopis do spisu a vložit návrh usnesení do nejbližšího zasedání. Termíny jsou v kalendáři a přehledu.
- Tři nové návody v právní opoře: autobusová zastávka, dotace, zakázka malého rozsahu. Opraven odkaz na výjimku z registru smluv.
- Číslo jednací spisu jde změnit a nastavit, od kterého čísla začíná řada v roce.
- Druhá e-mailová schránka: zprávy z ní se čtou, odpovídá se z hlavní schránky.
- Scénář zasedání pro předsedajícího: podklady a slovo k bodům, návrh textu přes AI.

## 1.5.0 – 24. 11. 2026

- Každý dokument má tlačítko „Uložit PDF“. U pozvánky, usnesení a oznámení k poplatkům jde zapnout verzi pro úřední desku: jméno s doložkou „v. r.“ místo místa pro podpis a vyplněné datum.
- AI asistent vybírá model sám („Automaticky“): začíná u gemini-3.8-flash, při přetížení nebo výpadku pokus zopakuje a přejde na další model. Panel s návrhem ukazuje, který model odpověděl.
- Vývojová verze se spouští vlastním zástupcem, běží vedle ostré aplikace nad zkušebními daty a je trvale označená.

## 1.4.0 – 23. 11. 2026

- V textu průběhu jednání a podbodů jde psát tučně a odrážky (tlačítka nad polem, Ctrl+B, Ctrl+Shift+8). V editoru jsou vidět značky `**tučně**` a `- odrážka`, zápis je vykreslí.
- U bodu lze zaškrtnout „AI navrhne usnesení“: AI navrhne znění s právní oporou a porovná ho se všemi dosavadními usneseními. Návrh se přebírá jednotlivě; usnesení, o kterých se už hlasovalo, se nemění.

## 1.3.1 – 22. 11. 2026

- AI asistent nevynechává jména, počty a časy z poznámek; u zahájení vždy uvede ověřovatele a zapisovatele jménem.
- Aplikace sama upozorní, když v návrhu AI chybí jméno zastupitele nebo číslo z poznámek.

## 1.3.0 – 22. 11. 2026

- AI asistent pro zápisy (Google Gemini): z bodových poznámek napíše text zápisu a zkontroluje podklady. Návrhy se přebírají jednotlivě, znění usnesení a hlasování nemění, původní poznámky jde vrátit. Klíč a model se nastavují v záložce Obec.
- Zápis znovu vždy uvádí Omluveni a Neomluveni; nadpisy „Program zasedání:“ a „Jednání:“ podle vzoru obce.
- Body ustavujícího zasedání očíslované 1.–6. bez římských číslic.

## 1.2.1 – 22. 11. 2026

- Zápis: řádky Omluveni a Neomluveni se zobrazí jen, když v nich někdo je.
- Textová pole se zvětšují podle délky textu, takže je text vždy vidět celý.

## 1.2.0 – 22. 11. 2026

- Bod programu může obsahovat více usnesení nebo podbodů s podnadpisem; starší data se převedou automaticky.
- Ustavující zasedání přeskupeno podle zápisu do bodů I–IV s podbody (čísla usnesení 1–12 beze změny).
- Usnesení a úkoly mají v záložce oddělené pohledy; kliknutí na usnesení otevře přesné místo v zasedání, stejně jako odkazy z přehledu a kalendáře.
- Body s vlastním číslem v názvu se v dokumentech znovu nečíslují.
- Prezenční listina bez funkcí zastupitelů.
- Okno aplikace se otevírá maximalizované.

## 1.1.0 – 22. 11. 2026

- Usnesení se číslují průběžně za celé volební období od ustavujícího zasedání (1, 2, 3 …), volitelně s rokem (13/2026). Zasedání lze označit jako ustavující.
- Zápis obsahově podle praxe obce: Přítomni, Omluveni, Neomluveni, Občané dle prezenční listiny, Program, Jednání s návrhem usnesení a hlasováním, datum vyhotovení.
- Zahájení a závěr se v zápisu doplní z údajů zasedání; přibyl čas konce zasedání a rozlišení omluvených.
- Prezenční listina k tisku a přikládání skenů (podepsaná listina, podepsaný zápis) k zasedání.
- Nové zasedání má program podle vzoru obce.

## 1.0.1 – 18. 11. 2026

- Instalační soubor pro další počítače.
- Nainstalovaná aplikace ukládá data do složky uživatele, takže je instalace další verze nepřepíše.
- Na tomto počítači se chování nemění.

## 1.0.0 – 18. 11. 2026

První vydaná verze.

- Přehled, zasedání zastupitelstva se zápisy a usneseními, úkoly.
- Kalendář s úředními dny, svátky a termíny; právní opora k povinnostem obce.
- Odpady a poplatky podle vyhlášek obce, vložení seznamu poplatníků.
- Pošta a spisy: e-mail a datová schránka v jednom přehledu, čtečka zpráv, spisy s více dokumenty, vypravení odpovědí, elektronický podpis, spisový plán, podací deník.
- Jednotné dokumenty se znakem obce, tisk, PDF a Word.
- Zálohy do zvolené složky, i šifrované heslem; tmavý režim.
