// Dalsi ukony uradu: metodika a postup krok za krokem pro agendy provadene pro obcany
// (legalizace, vidimace, prihlaseni k trvalemu pobytu, vypisy z rejstriku pres Czech POINT).
// Texty vychazeji z platne ceske legislativy; zavazne je vzdy aktualni zneni predpisu a metodik MV CR.
const UKONY_PORADI = ['legalizace', 'vidimace', 'trvaly-pobyt', 'vypisy'];

const UKONY = {
  legalizace: {
    kratce: 'Legalizace (podpis)',
    nazev: 'Legalizace – ověření pravosti podpisu',
    skupina: 'Ověřování',
    uvod: 'Legalizací obecní úřad ověřuje, že žadatel listinu před ověřující osobou vlastnoručně podepsal, nebo že podpis na listině již uvedený uznal za vlastní. Úřad neověřuje správnost ani pravdivost údajů uvedených v listině ani její soulad s právními předpisy (§ 10 odst. 1 a 2 zákona č. 21/2006 Sb.).',
    souhrn: [
      ['Správní poplatek', '50 Kč', 'za 1 podpis (Pol. 5 písm. a) z. č. 634/2004 Sb.; od 1. 1. 2024)'],
      ['Průkaz totožnosti', 'OP / pas / eDoklad', 'řidičský průkaz nelze použít (§ 18 z. č. 21/2006 Sb.)'],
      ['Hlavní předpis', 'z. č. 21/2006 Sb.', 'vyhláška č. 36/2006 Sb., Metodika MV ČR'],
    ],
    kroky: [
      {
        nazev: 'Zkontrolujte oprávnění úřadu a předloženou listinu',
        popis: 'Ověřte, že listina obsahuje text (nesmí jít o prázdný papír – bianco podpis), je v českém nebo slovenském jazyce (jinak je nutný úředně ověřený překlad, neovládá-li ověřující osoba daný jazyk) a nejde o váš vlastní podpis (§ 13). Zkontrolujte také, zda nejde o listinu pro použití v cizině, která vyžaduje vyšší ověření (apostila / superlegalizace).',
      },
      {
        nazev: 'Ověřte totožnost žadatele platným dokladem (§ 18)',
        popis: 'Občan ČR předloží platný občanský průkaz, cestovní pas nebo digitální stejnopis v aplikaci eDoklady (od 1. 1. 2025 jsou obce povinny eDoklady přijímat přes čtečku ověřovatele). Cizinec předloží průkaz o povolení k pobytu, cestovní doklad nebo průkaz totožnosti občana EU/EHP/Švýcarska. Řidičský průkaz není dokladem totožnosti pro legalizaci. Porovnejte fotografii s žadatelem a zkontrolujte platnost i neporušenost dokladu.',
      },
      {
        nazev: 'Ověřte podpis nebo uznání podpisu za vlastní (§ 10)',
        popis: 'Žadatel se před vámi vlastnoručně podepíše na listinu, anebo před vámi výslovně prohlásí, že již uvedený podpis na listině je jeho vlastní. Podpis musí být vyhotoven písmeny latinské abecedy. Uznání podpisu za vlastní nelze použít, pokud listinu podepsal někdo jiný (ani manžel či zmocněnec).',
      },
      {
        nazev: 'Zapište úkon do ověřovací knihy a nechte žadatele podepsat (§ 16)',
        popis: 'Do svázané ověřovací knihy zapište pořadové číslo, datum, jméno, příjmení, datum a místo narození, adresu trvalého pobytu žadatele, druh a číslo dokladu totožnosti, označení úkonu (vlastnoruční podpis / uznal za vlastní) a výši správního poplatku. Žadatel (popř. svědci) se podepíše do příslušného sloupce ověřovací knihy.',
      },
      {
        nazev: 'Vyhotovte a připojte ověřovací doložku (§ 12, vyhl. č. 36/2006 Sb.)',
        popis: 'Ověřovací doložku vyznačte otiskem razítka, štítkem nebo na samostatný list pevně spojený s listinou a přelepený přelepkou s otiskem úředního razítka (zasahujícím na listinu i přelepku). Doložka musí obsahovat: název úřadu, pořadové číslo z ověřovací knihy, jméno, příjmení, datum a místo narození a trvalý pobyt žadatele, údaj o způsobu ověření (podepsal před ověřující osobou / uznal za vlastní), druh a číslo dokladu totožnosti, datum, jméno, příjmení a podpis ověřující osoby a otisk úředního razítka.',
      },
      {
        nazev: 'Vyberte správní poplatek a vydejte stvrzenku',
        popis: 'Vyberte 50 Kč za každý ověřený podpis (Položka 5 písm. a) sazebníku zákona č. 634/2004 Sb.; za ověření pro použití v cizině u oprávněných orgánů je sazba 100 Kč). Zapište příjem do pokladny obce a předejte žadateli listinu i příjmový doklad.',
      },
    ],
    muze: [
      'Žadatel může listinu podepsat přímo před vámi, nebo před vámi již existující podpis na listině uznat za vlastní (§ 10 odst. 1).',
      'K prokázání totožnosti lze vedle plastového OP nebo cestovního pasu použít od 1. 1. 2025 také aplikaci eDoklady (vyžaduje ověření čtečkou ověřovatele).',
      'Nemůže-li žadatel číst nebo psát, lze legalizaci provést za účasti dvou svědků (§ 10 odst. 4–5); svědci se také prokazují platným dokladem totožnosti a podepisují ověřovací knihu. Účast svědků není nutná, pokud je žadatel schopen se s obsahem seznámit pomocí přístroje/pomůcky a vlastnoručně se podepsat.',
      'Ze závažných důvodů (např. imobilní občan) lze legalizaci provést i mimo úřední místnost obecního úřadu (§ 15 odst. 1).',
      'Je-li listina v jiném než českém či slovenském jazyce, legalizaci lze provést, pokud je předložen úředně ověřený překlad do češtiny, nebo pokud ověřující osoba jazyk listiny sama ovládá (§ 13).',
    ],
    nesmi: [
      'Nikdy neověřujte vlastní podpis ani podpis, u kterého jste sami ověřující osobou (§ 13 písm. a)).',
      'Neprovede se na listině, která neobsahuje žádný text – tzv. bianco podpis (§ 13 písm. b)).',
      'Neprovede se, pokud žadatel (popř. svědci) nepředloží platný doklad totožnosti podle § 18 – řidičský průkaz nestačí.',
      'Neprovede se, nemůže-li žadatel psát a listina současně neobsahuje jeho podpis (§ 13).',
      'Neprovede se, je-li podpis vyhotoven jinými písmeny než písmeny latinské abecedy (§ 13).',
      'Neprovede se na listině v cizím jazyce (jiném než českém nebo slovenském) bez úředně ověřeného překladu, neovládá-li ověřující osoba tento jazyk (§ 13).',
      'Nelze ověřit podpis za jinou osobu na základě plné moci – zmocněnec může nechat ověřit pouze svůj vlastní podpis (jako podepisující osoba).',
    ],
    metodika: [
      'Ověřovací knihu (§ 16) po skončení kalendářního roku uzavřete a ukládejte na obecním úřadě po dobu 10 let.',
      'K provádění legalizace a vidimace musí být obecní úřad uveden v příloze č. 1 vyhlášky č. 36/2006 Sb. a úředník/funkcionář musí mít složenou zkoušku nebo zákonnou výjimku (k ověření u krajského úřadu / matriky).',
      'Místostarosta / starosta provádí ověřování s kulatým úředním razítkem obce se státním znakem (výkon přenesené působnosti).',
      'Vícestránková listina při legalizaci se nemusí vždy sešívat, ale je-li ověřovací doložka na samostatném listu, musí být k listině pevně připojena (sešita a přelepena přelepkou s otiskem úředního razítka dle vyhlášky č. 36/2006 Sb.).',
      'Existuje i elektronická legalizace (e-legalizace, § 10a) – vyžaduje příslušné technické vybavení a certifikát; v malé obci se zpravidla řeší listinná legalizace.',
    ],
    pravo: [
      ['Zákon č. 21/2006 Sb., o ověřování: § 10 (legalizace), § 12 (ověřovací doložka), § 13 (kdy se legalizace neprovede), § 15–16 (místo a ověřovací kniha), § 18 (prokázání totožnosti)', ZPL('2006-21')],
      ['Vyhláška č. 36/2006 Sb., o ověřování: vzory ověřovacích doložek, ověřovací kniha, seznam obecních úřadů (příloha č. 1)', ZPL('2006-36')],
      ['Zákon č. 634/2004 Sb., o správních poplatcích: Sazebník, Položka 5 (50 Kč za podpis)', ZPL('2004-634')],
      ['Zákon č. 12/2020 Sb., o právu na digitální služby (akceptace eDokladů obcemi od 1. 1. 2025)', ZPL('2020-12')],
    ],
  },

  vidimace: {
    kratce: 'Vidimace (kopie)',
    nazev: 'Vidimace – ověření shody opisu nebo kopie s listinou',
    skupina: 'Ověřování',
    uvod: 'Vidimací obecní úřad ověřuje, že opis nebo kopie (vidimovaná listina) se doslova shoduje s předloženou listinou. Úřad nepotvrzuje správnost ani pravdivost údajů v listině ani její soulad s právními předpisy (§ 6 zákona č. 21/2006 Sb.).',
    souhrn: [
      ['Správní poplatek', '30 Kč', 'za každou i započatou stránku (Pol. 4 z. č. 634/2004 Sb.)'],
      ['Průkaz totožnosti', 'Nevyžaduje se', 'u vidimace se totožnost žadatele neověřuje'],
      ['Hlavní předpis', 'z. č. 21/2006 Sb.', '§ 6 až § 9, vyhláška č. 36/2006 Sb.'],
    ],
    kroky: [
      {
        nazev: 'Zkontrolujte, zda listina nespadá pod zákaz vidimace (§ 9)',
        popis: 'Ověřte, že nejde o jedinečný doklad (občanský průkaz, cestovní pas, řidičský průkaz, povolení k pobytu, vojenská knížka, služební průkaz, cenný papír, směnka, šek, vkladní knížka, geometrický plán, rys, technická kresba apod.), listinu se změnami/škrty vzbuzujícími pochybnost, nebo již ověřenou listinu, u níž doložka další kopírování vylučuje.',
      },
      {
        nazev: 'Prověřte jazyk a ochranné prvky předložené listiny',
        popis: 'Je-li listina v jiném než českém či slovenském jazyce a neovládáte tento jazyk ani není předložen úředně ověřený překlad, smíte vidimaci provést jen tehdy, když kopii pořídíte sami na kopírovacím zařízení úřadu na náklady žadatele (§ 9 písm. b)). Stejná výjimka (kopie pořízená úřadem) platí u listin s viditelným zajišťovacím prvkem (hologram, plastický text apod.) dle § 9 písm. f).',
      },
      {
        nazev: 'Porovnejte kopii s předloženou listinou slovo od slova',
        popis: 'Zkontrolujte úplnost všech stran, čitelnost, podpisy, razítka, čísla a zda na kopii nic nechybí ani nebylo doplněno. Ověřuje se vždy úplný opis/kopie celé listiny (nelze ověřit jen část stránky, nejedná-li se o zákonný výpis).',
      },
      {
        nazev: 'Sešijte vícestránkovou kopii a zabezpečte ji (vyhl. č. 36/2006 Sb.)',
        popis: 'Má-li vidimovaná listina více listů, pevně je sešijte (např. provázkem/sešívačkou), volné konce přelepte přelepkou a opatřete otiskem úředního razítka tak, aby razítko zasahovalo zčásti na přelepku i na listinu.',
      },
      {
        nazev: 'Připojte ověřovací doložku a zapište do ověřovací knihy (§ 8, § 16)',
        popis: 'Do doložky uveďte název úřadu, pořadové číslo z ověřovací knihy, údaj, že vidimovaná listina se doslova shoduje s předloženou listinou, zda jde o prvopis či již ověřenou listinu, počet stran, údaj o případném zajišťovacím prvku, datum, jméno, příjmení a podpis ověřující osoby a otisk úředního razítka. Zápis proveďte do ověřovací knihy (u vidimace se žadatel do knihy nepodepisuje).',
      },
      {
        nazev: 'Vyberte správní poplatek',
        popis: 'Vyberte 30 Kč za každou i započatou stránku vidimované listiny (Položka 4 sazebníku zákona č. 634/2004 Sb.) a vydejte stvrzenku.',
      },
    ],
    muze: [
      'Vidimaci lze provést z prvopisu (originálu), ale i z již ověřené vidimované listiny, z opisu/kopie pořízené ze spisu nebo z autorizované konverze – v doložce se přesně uvede, z čeho byla kopie ověřena (§ 8).',
      'Žadatel nemusí předkládat průkaz totožnosti a nemusí se podepisovat do ověřovací knihy.',
      'Cizojazyčnou listinu bez překladu i listinu s viditelným 3D/holografickým prvkem lze vidimovat, pokud si kopii pořídí samotný úřad na svém kopírovacím zařízení na náklady žadatele (§ 9 písm. b) a f)).',
      'U elektronických dokumentů opatřených el. podpisem nebo doručených do datové schránky se místo vidimace provádí autorizovaná konverze dokumentů přes Czech POINT (zákon č. 300/2008 Sb.).',
    ],
    nesmi: [
      'Jedinečné listiny: občanský průkaz, cestovní doklad, řidičský průkaz, povolení k pobytu cizince, vojenská knížka, služební průkaz, cenný papír, vkladní knížka, směnka, šek, los, sázenka (§ 9 písm. a)).',
      'Geometrický plán, rys nebo technická kresba (§ 9 písm. a)).',
      'Listina v cizím jazyce (jiném než českém/slovenském), kterou ověřující osoba neovládá a není k ní úředně ověřený překlad – ledaže kopii pořídil sám úřad na kopírce (§ 9 písm. b)).',
      'Listina opatřená plastickým textem, otiskem plastického razítka nebo viditelným zajišťovacím prvkem (hologramem), ledaže kopii pořídil sám úřad na kopírce (§ 9 písm. f)).',
      'Listina, v níž jsou změny, doplňky, vsuvky nebo škrty, které by mohly zeslabit její věrohodnost (§ 9 písm. d)).',
      'Kopie, která se s předloženou listinou doslova neshoduje (§ 9 písm. e)), nebo kopie pořízená z listiny obsahující reliéfní/specifickou doložku vylučující další ověřování.',
    ],
    metodika: [
      'Zbrojní průkazy: v souvislosti s digitalizací evidence zbraní ověřte aktuální znění § 9 zákona č. 21/2006 Sb. a Metodiky MV ČR.',
      'Za „stránku“ se pro účely správního poplatku (30 Kč) počítá každá i započatá strana formátu A4 a menší (u větších formátů se přepočítává – viz poznámky k Položce 4 zákona č. 634/2004 Sb.).',
      'Kopie matričních dokladů (rodný list, oddací list, úmrtní list) a vysvědčení/diplomů vidimovat lze, pokud neobsahují zakázaný plastický prvek (příp. pořiďte kopii sami na úřadě).',
      'Pozor na prázdná místa na jednostranné kopii: prázdnou rubovou stranu není nutné škrtat, ale v doložce vždy přesně uveďte skutečný počet ověřovaných stran.',
    ],
    pravo: [
      ['Zákon č. 21/2006 Sb., o ověřování: § 6–8 (vidimace a ověřovací doložka), § 9 (kdy se vidimace neprovede), § 16 (ověřovací kniha)', ZPL('2006-21')],
      ['Vyhláška č. 36/2006 Sb., o ověřování: vzory doložek a pravidla sešívání listin', ZPL('2006-36')],
      ['Zákon č. 634/2004 Sb., o správních poplatcích: Sazebník, Položka 4 (30 Kč za započatou stránku)', ZPL('2004-634')],
    ],
  },

  'trvaly-pobyt': {
    kratce: 'Trvalý pobyt',
    nazev: 'Přihlášení nového občana k trvalému pobytu (ohlašovna)',
    skupina: 'Evidence obyvatel',
    uvod: 'Obecní úřad je ohlašovnou pro občany ČR, kteří se hlásí k trvalému pobytu na adresu v obci (§ 10 zákona č. 133/2000 Sb.). Z přihlášení k trvalému pobytu nevznikají žádná vlastnická ani užívací práva k nemovitosti – jde pouze o evidenční údaj.',
    souhrn: [
      ['Správní poplatek', '50 Kč', 'Pol. 2 písm. c) z. č. 634/2004 Sb.; osoby mladší 15 let osvobozeny'],
      ['Nový občanský průkaz', 'do 15 prac. dnů', 'žádost na ORP (bezplatná výměna); OP platí max. 45 dnů'],
      ['Hlavní předpis', 'z. č. 133/2000 Sb.', '§ 10, § 12; z. č. 269/2021 Sb. (OP)'],
    ],
    kroky: [
      {
        nazev: 'Ověřte, že jde o občana ČR a vhodný objekt v obci (§ 10 odst. 1)',
        popis: 'Ohlašovna obce vyřizuje pouze občany České republiky (pobyt cizinců řeší Odbor azylové a migrační politiky MV ČR). Objekt musí být určen pro bydlení, ubytování nebo individuální rekreaci a musí být označen číslem popisným nebo evidenčním (popř. orientačním).',
      },
      {
        nazev: 'Ověřte totožnost a oprávnění ohlásit změnu (§ 10 odst. 6 a 11)',
        popis: 'Občan starší 15 let hlásí změnu osobně a předloží platný občanský průkaz (nemá-li ho, cestovní pas nebo jiný obdobný veřejný doklad). Za dítě do 15 let hlásí změnu zákonný zástupce (předloží svůj OP a rodný list dítěte, případně OP dítěte). Změnu může ohlásit i zmocněnec s úředně ověřenou plnou mocí. Ohlášení nelze vyřídit datovou schránkou ani e-mailem.',
      },
      {
        nazev: 'Nechte vyplnit a podepsat Přihlašovací lístek k trvalému pobytu',
        popis: 'Použijte originální tiskopis „Přihlašovací lístek k trvalému pobytu“ (musí být k dispozici na ohlašovně). Zkontrolujte správnost osobních údajů, rodného čísla, nové adresy a podpisu žadatele.',
      },
      {
        nazev: 'Ověřte oprávněnost užívání bytu nebo domu (§ 10 odst. 6 písm. c))',
        popis: 'Vlastnictví žadatele si ohlašovna ověří sama dálkovým přístupem v katastru nemovitostí (občan nemusí nosit list vlastnictví). Není-li žadatel vlastníkem, předloží platnou nájemní/podnájemní smlouvu nebo dohodu o ubytování, anebo písemný souhlas oprávněné osoby (vlastníka/nájemce) s úředně ověřeným podpisem – případně se oprávněná osoba podepíše přímo na přihlašovací lístek před pracovníkem ohlašovny.',
      },
      {
        nazev: 'Vyberte správní poplatek 50 Kč (Položka 2 písm. c) z. č. 634/2004 Sb.)',
        popis: 'Poplatek 50 Kč se vybírá za ohlášení změny místa trvalého pobytu. Osoby mladší 15 let jsou od poplatku osvobozeny. Zapište do pokladny a vydejte doklad.',
      },
      {
        nazev: 'Oddělte roh občanského průkazu a vydejte potvrzení o změně TP',
        popis: 'Pracovník ohlašovny odstřihne pravý dolní roh dosavadního občanského průkazu (podle zákona č. 269/2021 Sb.) a vydá občanovi „Potvrzení o změně místa trvalého pobytu“. Poučte občana, že do 15 pracovních dnů musí na obecním úřadě obce s rozšířenou působností (ORP) požádat o nový občanský průkaz (výměna je bezplatná; OP s odděleným rohem pozbývá platnosti nejpozději za 45 dnů).',
      },
      {
        nazev: 'Zapište změnu do informačního systému (AISEO / ROB) a uložte lístek',
        popis: 'Zadejte změnu místa trvalého pobytu do informačního systému evidence obyvatel (AISEO / Czech POINT ohlašovna) a řádně uložte/archivujte originál přihlašovacího lístku včetně případného souhlasu vlastníka či plné moci. Nezapomeňte občana v obci zapsat i k místním poplatkům (odpady, případně psi) dle vyhlášek obce.',
      },
    ],
    muze: [
      'Vlastník nemovitosti nemusí nosit výpis z katastru – ohlašovna si vlastnictví ověří sama v katastru nemovitostí.',
      'Oprávněná osoba (vlastník domu/bytu) může souhlas s přihlášením podepsat přímo před vámi na zadní straně přihlašovacího lístku – pak není potřeba úředně ověřený podpis.',
      'Na písemnou žádost vlastníka objektu je ohlašovna povinna sdělit mu jméno, příjmení a datum narození osob přihlášených k trvalému pobytu v jeho objektu (§ 10 odst. 8); doručuje se do vlastních rukou / datovou schránkou.',
      'Vlastník může podat návrh na zrušení údaje o místu trvalého pobytu osoby, které zaniklo užívací právo a objekt neužívá (§ 12 odst. 1 písm. c)) – jde o správní řízení.',
    ],
    nesmi: [
      'Ohlašovna obce nepřihlašuje cizince (občany EU ani třetích zemí) – ti hlásí pobyt u OAMP MV ČR.',
      'Změnu trvalého pobytu nelze provést elektronicky přes datovou schránku ani e-mailem – vyžaduje osobní návštěvu (nebo zmocněnce s úředně ověřenou plnou mocí).',
      'Nelze přihlásit občana do objektu bez čísla popisného/evidenčního nebo do objektu neurčeného pro bydlení, ubytování či individuální rekreaci (např. garáž, stodola).',
      'Jsou-li v předložených dokladech nedostatky nebo rozpory v evidenci, ohlašovna přihlášení neprovede a vyzve občana k jejich odstranění ve lhůtě nejméně 15 dnů (§ 10 odst. 9).',
    ],
    metodika: [
      'Po přihlášení nového občana nezapomeňte na místní poplatky (ohlašovací povinnost k poplatku za obecní systém odpadového hospodářství dle vyhlášky obce) – lze vyřídit rovnou na místě.',
      'Při použití eDokladu místo plastového OP (občan nemá fyzický OP u sebe k oddělení rohu): ověřte aktuální metodiku MV ČR k postupu ohlašovny u oddělení rohu OP (k ověření – zákon č. 269/2021 Sb. vyžaduje předložení fyzického OP k oddělení rohu, pokud jej občan vlastní).',
      'Rozhodování o zrušení údaje o místu trvalého pobytu (§ 12) je formální správní řízení podle správního řádu (z. č. 500/2004 Sb.) – v případě potřeby konzultujte vzory a postup s krajským úřadem.',
    ],
    pravo: [
      ['Zákon č. 133/2000 Sb., o evidenci obyvatel: § 10 (trvalý pobyt a jeho změna), § 10 odst. 8 (sdělení vlastníkovi), § 12 (zrušení údaje o TP)', ZPL('2000-133')],
      ['Zákon č. 269/2021 Sb., o občanských průkazech: § 11 (lhůta 15 pracovních dnů pro nový OP), skončení platnosti OP do 45 dnů po oddělení rohu', ZPL('2021-269')],
      ['Zákon č. 634/2004 Sb., o správních poplatcích: Sazebník, Položka 2 písm. c) (50 Kč, osvobození do 15 let)', ZPL('2004-634')],
      ['Vyhláška č. 296/2004 Sb., kterou se provádí zákon o evidenci obyvatel', ZPL('2004-296')],
    ],
  },

  vypisy: {
    kratce: 'Výpisy z rejstříků',
    nazev: 'Výpisy z rejstříků přes Czech POINT (RT a veřejné rejstříky)',
    skupina: 'Czech POINT',
    uvod: 'Obecní úřad jako kontaktní místo veřejné správy (Czech POINT) vydává ověřené výstupy z informačních systémů veřejné správy (§ 8a a § 9 zákona č. 365/2000 Sb.). Nejčastěji jde o výpis z Rejstříku trestů (fyzické i právnické osoby) a výpisy z veřejného rejstříku (obchodní, spolkový, nadační, ústavů, SVJ, o.p.s.).',
    souhrn: [
      ['Rejstřík trestů (FO)', '100 Kč', 'paušál za celý výpis (Pol. 10 písm. a) z. č. 634/2004 Sb.)'],
      ['Veřejný rejstřík / RT PO', '100 + 50 Kč/str.', '100 Kč za 1. stranu, 50 Kč za každou další (Pol. 3)'],
      ['Hlavní předpis', 'z. č. 365/2000 Sb.', 'z. č. 269/1994 Sb. (RT), z. č. 304/2013 Sb. (VR)'],
    ],
    kroky: [
      {
        nazev: 'Rozlište typ výpisu: neveřejný (RT fyzické osoby) vs. veřejný',
        popis: 'Rejstřík trestů fyzické osoby je neveřejný – vyžaduje prokázání totožnosti (nebo úředně ověřenou plnou moc) a tisk + archivaci žádosti. Naopak Rejstřík trestů právnických osob a Veřejný rejstřík (obchodní, spolkový, nadační, ústavů, SVJ, o.p.s.) jsou veřejné – může o ně požádat kdokoliv bez průkazu totožnosti, stačí znát IČO nebo název subjektu.',
      },
      {
        nazev: 'U Rejstříku trestů fyzické osoby ověřte totožnost žadatele',
        popis: 'Žadatel předloží platný občanský průkaz, cestovní pas (příp. eDoklad přes čtečku ověřovatele) nebo doklad o povolení k pobytu. U nových OP bez uvedeného rodného příjmení ověřte rodné příjmení (např. z rodného listu), systém RT jej vyžaduje. Zmocněnec musí předložit svůj doklad totožnosti a originál úředně ověřené plné moci.',
      },
      {
        nazev: 'Přihlaste se do Czech POINTu a vyberte příslušnou agendu',
        popis: 'V rozhraní Czech POINT zvolte: pro RT fyzické osoby „Výpis z Rejstříku trestů“, pro RT právnické osoby „Výpis z Rejstříku trestů právnických osob“, pro obchodní či spolkový rejstřík „Výpis z Veřejného rejstříku“ (zvolte, zda žadatel chce platný výpis, nebo úplný výpis včetně historických zápisů).',
      },
      {
        nazev: 'Zadejte údaje a u RT fyzické osoby vytiskněte žádost k podpisu',
        popis: 'U Rejstříku trestů fyzické osoby vytiskněte předvyplněnou žádost, nechte ji žadatelem zkontrolovat a vlastnoručně podepsat. Podepsanou žádost povinně archivujte na obecním úřadě (příp. s plnou mocí). U veřejných rejstříků a RT právnické osoby se žádost netiskne ani nearchivuje.',
      },
      {
        nazev: 'Vytiskněte ověřený výstup a doplňte ověřovací doložku',
        popis: 'Vytiskněte výpis z Czech POINTu včetně vygenerované ověřovací doložky na konci dokumentu. Zkontrolujte čitelnost, počet stran (vícestránkový výstup sešijte dle metodiky Czech POINT), podepište doložku a opatřete ji kulatým úředním razítkem obce.',
      },
      {
        nazev: 'Vyberte správní poplatek podle druhu výpisu',
        popis: 'Výpis z Rejstříku trestů fyzické osoby: 100 Kč paušálně bez ohledu na počet stran (Položka 10 písm. a); vícejazyčný standardní formulář pro EU +100 Kč). Výpis z veřejného rejstříku a výpis z Rejstříku trestů právnické osoby: 100 Kč za první stranu a 50 Kč za každou další započatou stranu (Položka 3). Vydejte stvrzenku.',
      },
    ],
    muze: [
      'Výpis z veřejného rejstříku (obchodní rejstřík, spolkový rejstřík, nadační rejstřík, rejstřík ústavů, rejstřík SVJ, rejstřík o.p.s.) i výpis z Rejstříku trestů právnických osob může žádat kdokoliv bez prokazování totožnosti – stačí IČO.',
      'U veřejného rejstříku lze vydat výpis platný (aktuální stav) nebo úplný (včetně historicky vymazaných zápisů).',
      'K výpisu z Rejstříku trestů pro použití v jiném členském státě EU lze na žádost vydat vícejazyčný standardní formulář (za samostatný poplatek 100 Kč).',
      'Občan si může výpis z RT i veřejného rejstříku vyřídit zdarma online přes Portál občana (s Identitou občana nebo datovou schránkou) – vhodná rada, pokud mu stačí elektronická forma.',
    ],
    nesmi: [
      'Výpis z Rejstříku trestů fyzické osoby nelze vydat cizí osobě bez originálu úředně ověřené plné moci (ani manželovi či rodiči dospělé osoby).',
      'Nelze vydat výpis z RT fyzické osoby bez platného dokladu totožnosti a bez podepsané žádosti, kterou úřad archivuje.',
      'Nelze snižovat ani odpouštět zákonný správní poplatek mimo zákonná osvobození (zákon č. 634/2004 Sb.).',
      'U cizinců nebo osob s pobytem v zahraničí, kde je nutné manuální dožádání z jiného státu EU, nemusí být výpis vydán na počkání – systém žádost předá ke zpracování Rejstříku trestů a žadatel si výpis vyzvedne po vyřízení.',
    ],
    metodika: [
      'Další běžné výstupy na Czech POINTu: výpis z Katastru nemovitostí (100 Kč 1. str. + 50 Kč každá další), výpis ze Živnostenského rejstříku (100 + 50 Kč), výpis z bodového hodnocení řidiče (100 + 50 Kč, vyžaduje doklad totožnosti), autorizovaná konverze dokumentů (30 Kč za započatou stránku – Pol. 4).',
      'Podepsané žádosti o výpis z Rejstříku trestů fyzické osoby (a případné plné moci) uchovávejte ve spisovně podle spisového a skartačního řádu obce (zpravidla 6 let – k ověření v aktuální metodice Czech POINT).',
      'Před vydáváním výpisů musí mít pověřený pracovník/funkcionář aktivní uživatelský účet a přidělené role v systému Czech POINT (přes JIP/KAAS).',
    ],
    pravo: [
      ['Zákon č. 365/2000 Sb., o informačních systémech veřejné správy: § 8a a § 9 (kontaktní místa veřejné správy Czech POINT)', ZPL('2000-365')],
      ['Zákon č. 269/1994 Sb., o Rejstříku trestů: § 11a (žádost o výpis na kontaktním místě), § 16c (výpis z RT právnických osob)', ZPL('1994-269')],
      ['Zákon č. 304/2013 Sb., o veřejných rejstřících právnických a fyzických osob (obchodní, spolkový, nadační, ústavů, SVJ, o.p.s.)', ZPL('2013-304')],
      ['Zákon č. 634/2004 Sb., o správních poplatcích: Sazebník, Položka 3 (veřejné rejstříky, RT PO) a Položka 10 (RT FO)', ZPL('2004-634')],
    ],
  },
};

// Pracovni odskrtavani kroku pro prave probihajici ukon s obcanem (drzi se jen v pameti okna).
const ukonStav = {};
const ukonHotovo = (kod) => (ukonStav[kod] ??= new Set());

function vUkony() {
  const kod = UKONY[view.ukon] ? view.ukon : UKONY_PORADI[0];
  const u = ukonUpraveny(kod);
  const hotove = ukonHotovo(kod);
  const pocetHotovych = u.kroky.filter((_, i) => hotove.has(i)).length;

  return `<div class="between noprint">
      <h1>Další úkony</h1>
      <span style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn" data-act="ukon-poplatek-dok" data-u="${kod}">Potvrzení o úhradě poplatku</button>
        ${tlacitkoPostupu(`ukon:${kod}`)}
        <button class="btn" data-act="tisk">Tisk</button>
      </span>
    </div>
    <p class="muted noprint" style="margin:8px 0 20px">Metodika a postup krok za krokem pro úřední úkony prováděné na obecním úřadě pro občany.</p>
    <div class="prepinac noprint" role="tablist" aria-label="Druh úkonu" style="margin-bottom:24px">
      ${UKONY_PORADI.map((k) => `<button type="button" role="tab" aria-selected="${k === kod}" class="${k === kod ? 'on' : ''}" data-act="ukon-vyber" data-u="${k}">${esc(UKONY[k].kratce)}</button>`).join('')}
    </div>

    <div class="ukon-telo">
      <p class="eyebrow">${esc(u.skupina)}</p>
      <h2 class="ukon-nadpis">${esc(u.nazev)}</h2>
      <p class="ukon-uvod">${esc(u.uvod)}</p>

      <div class="stats">
        ${u.souhrn.map(([stit, hodn, popis]) => `<div><span>${esc(stit)}</span><b class="ukon-stat">${esc(hodn)}</b><small>${esc(popis)}</small></div>`).join('')}
      </div>
      ${kod === 'trvaly-pobyt' && !(typeof jeZalozkaSkryta === 'function' && jeZalozkaSkryta('poplatky')) ? '<p class="noprint" style="margin:0 0 20px"><button class="btn" data-tab="poplatky">Otevřít Poplatky (přihlásit k odpadům)</button></p>' : ''}

      <div class="card">
        <div class="between">
          <h2>Postup krok za krokem <span class="muted">(${pocetHotovych} z ${u.kroky.length})</span></h2>
          ${pocetHotovych ? `<button class="link noprint" data-act="ukon-reset" data-u="${kod}">Vymazat odškrtnutí</button>` : ''}
        </div>
        <div class="ukon-kroky">
          ${u.kroky.map((k, i) => {
            const je = hotove.has(i);
            return `<div class="krok${je ? ' hotovy' : ''}">
              <div class="krok-hd">
                <input type="checkbox" class="noprint" data-act="ukon-krok" data-u="${kod}" data-i="${i}" ${je ? 'checked' : ''} aria-label="Splněno: ${esc(k.nazev)}">
                <span class="ukon-cislo">${i + 1}.</span>
                <button type="button" class="ukon-krok-nazev" data-act="ukon-krok" data-u="${kod}" data-i="${i}">${esc(k.nazev)}</button>
              </div>
              <p class="ukon-krok-popis">${esc(k.popis)}</p>
            </div>`;
          }).join('')}
        </div>
      </div>

      <div class="grid ukon-srovnani">
        <div class="card">
          <h2>Co lze provést a co platí</h2>
          <ul class="ukon-seznam ok">${u.muze.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
        </div>
        <div class="card">
          <h2>Kdy se úkon neprovede (zákazy)</h2>
          <ul class="ukon-seznam zle">${u.nesmi.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
        </div>
      </div>

      <div class="card">
        <h2>Metodické poznámky a praxe</h2>
        <ul class="hlidky">${u.metodika.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
      </div>

      <div class="card">
        <h2>Platné právní předpisy</h2>
        <ul class="pravo ukon-pravo">${u.pravo.map(odkazPredpisu).join('')}</ul>
        ${dalsiOddily(u)}
      </div>

      <p class="muted" style="margin-top:20px">Text je orientační pomůcka pro přepážkovou praxi. Závazné je vždy aktuální znění zákonů, prováděcích vyhlášek a Metodiky Ministerstva vnitra ČR; u sporných případů se obraťte na krajský úřad nebo metodiku MV ČR / Czech POINT.</p>
    </div>`;
}

POHLEDY.ukony = vUkony;

ZDROJE_HLEDANI.push(() => UKONY_PORADI.map((k) => {
  const u = ukonUpraveny(k);
  return {
    oblast: 'Další úkony',
    text: u.nazev,
    popis: u.uvod,
    dalsi: [
      ...u.souhrn.flat(),
      ...u.kroky.flatMap((x) => [x.nazev, x.popis]),
      ...u.muze,
      ...u.nesmi,
      ...u.metodika,
      ...u.pravo.map(([t]) => t),
    ].join(' '),
    odkaz: { act: 'ukon-vyber', tab: 'ukony', u: k },
  };
}));

const UKONY_POPLATKY = {
  legalizace: { popis: 'Legalizace – ověření pravosti podpisu', sazba: 50, jednotka: 'za 1 podpis', polozka: 'Položka 5 písm. a) zákona č. 634/2004 Sb.' },
  vidimace: { popis: 'Vidimace – ověření shody opisu nebo kopie s listinou', sazba: 30, jednotka: 'za každou i započatou stránku', polozka: 'Položka 4 zákona č. 634/2004 Sb.' },
  'trvaly-pobyt': { popis: 'Ohlášení změny místa trvalého pobytu', sazba: 50, jednotka: 'osoby do 15 let osvobozeny', polozka: 'Položka 2 písm. c) zákona č. 634/2004 Sb.' },
  vypisy: { popis: 'Výpis z rejstříku (Czech POINT)', sazba: 100, jednotka: 'RT FO paušál; veřejný rejstřík / RT PO 100 Kč 1. str. + 50 Kč každá další', polozka: 'Položka 10 písm. a) / Položka 3 zákona č. 634/2004 Sb.' },
};

const dokumentPotvrzeniPoplatku = (kod) => zeSablony(`spravni:${kod}`, { 'místo a datum': { text: vObciDne(fmt(dnes())) } });

Object.assign(akce, {
  'ukon-vyber': (d) => { view = { tab: 'ukony', ukon: d.u }; return 'nahoru'; },
  'ukon-poplatek-dok': (d) => {
    const k = UKONY_POPLATKY[d.u] ? d.u : UKONY_PORADI[0];
    otevritDokument({ nazev: `Potvrzeni-poplatek-${k}-${dnes()}`, sablona: `spravni:${k}`, vytvor: () => dokumentPotvrzeniPoplatku(k), pozn: 'Doplňte jméno plátce, případný násobek sazby a pořadové číslo evidence; před tiskem zkontrolujte.' });
    return 'nahoru';
  },
  'ukon-krok': (d) => {
    const s = ukonHotovo(d.u), i = +d.i;
    if (s.has(i)) s.delete(i); else s.add(i);
  },
  'ukon-reset': (d) => { ukonHotovo(d.u).clear(); },
});
