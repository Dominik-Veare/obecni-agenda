# Automatické zkoušky

Sada zkoušek, která projde aplikaci tak, jak ji používá člověk: kliká v záložkách, vyplňuje pole, čte zprávy, vypravuje odpovědi a kontroluje, co se uložilo na disk. Část běží v prohlížeči nad službou `server.js`, část přímo v okně aplikace (Electron).

## Spuštění

Všechny zkoušky (trvá několik minut):

```bash
npm run zkousky
```

Jen zkoušky, které mají v názvu některé ze slov:

```bash
node zkousky/vse.js zalohy posta
```

Jedna zkouška s výpisem každé kontroly:

```bash
node zkousky/z5-zalohy.js
```

Výpis každé kontroly u všech zkoušek: `node zkousky/vse.js --podrobne`.

## Co je potřeba

- Knihovny aplikace (`npm install`).
- Playwright, kterým zkoušky ovládají prohlížeč a okno aplikace. Záměrně není v `package.json`, aby se nestahoval do ostré aplikace:

```bash
npm install --no-save playwright
```

```bash
npx playwright install chromium
```

- LibreOffice (zkoušky `z32-webdeska`, `z33` a `z44`); na Linuxu se hledá v `/usr/bin/soffice`. V prostředí bez českého jazyka nastavte `LANG=C.UTF-8`.
- Volitelně nástroj `pdftotext` (balíček poppler). Bez něj se vynechá kontrola textu v PDF dopisu.
- Na Linuxu bez obrazovky `xvfb-run`; spouštěč ho pro zkoušky okna použije sám.

## Na co zkoušky nesahají

- **Na data aplikace.** Každá zkouška si vytvoří vlastní složku dat v pracovní složce zkoušek. Ta je ve složce dočasných souborů systému (`obecni-agenda-zkousky`), jinou určí proměnná `ZK_SLOZKA`.
- **Na běžící aplikaci.** Zkoušky používají porty 4790 až 4792 a 2525. Ostrá aplikace má 4780, vývojová verze 4781. Když je port zkoušky obsazený, zkouška se nespustí, místo aby se připojila k cizí kopii.
- **Na internet.** E-mail a datovka běží ve zkušebním režimu, odchozí pošta a AI proti napodobeným službám na tomto počítači. Nikam se nic neodesílá.

Jediná část, která používá port 4781, ověřuje vývojovou verzi (`--vyvoj`). Domovskou složku má přesměrovanou do pracovní složky zkoušek. Když na portu právě běží „Ukázková – vývoj“, tato část se vynechá.

Při zkouškách okna se dvakrát krátce ukáže okno aplikace (ověřuje se dotaz před zavřením při neuložených změnách). Do okna nezasahujte.

## Přehled

| Zkouška | Co ověřuje |
|---|---|
| `z0-zalozky` | všechny záložky a pohledy ve světlém i tmavém režimu, úplnost barev |
| `z1-ukladani`, `z1b-opakovani` | ukládání, výpadek ukládání a samovolné opakování, ochrana služby před cizí stránkou, neúplná data |
| `z2-zasedani-poplatky` | zasedání, zápis a jeho věty podle počtu přítomných, úkoly, dokumenty, poplatky |
| `z3-znaky` | poškozené znaky v datech: upozornění, výpis, oprava z denních kopií |
| `z4-hesla` | data přenesená na jiný počítač bez hesel: hlášky, zadání hesla, odpojení |
| `z5-zalohy` | záloha, obnova, šifrování, špatné heslo, oddělení záloh vývojové verze |
| `z6-ai` | AI asistent proti napodobené službě: klíč, náhradní modely, panel návrhů |
| `z7-ctecka` | čtečka e-mailu: uzavřený rám, odkazy až po potvrzení, nic se nenačítá z internetu |
| `z8-email` | čtení schránky (napodobená knihovna): vadná data, změna čísel zpráv, jen čtení |
| `z9-smtp` | odchozí pošta proti napodobenému serveru: obálka, přílohy, vynucené šifrování |
| `z10-electron` | okno aplikace: odkazy ven, navigace, uložení před zavřením, PDF, vývojová verze |
| `z11-posta-demo` | pošta ve zkušebním režimu od připojení po koš: čtení, přílohy, spisy, odpověď, vypravení, tisky |
| `z12-projekty-kalendar` | projekty, dotace a peníze, kalendář, svátky, opakování, vložení seznamu poplatníků |
| `z13-poskozena-data` | nečitelný soubor dat: nic se nepřepíše, návrat k denní kopii, prázdná data, hlášení |
| `z14-sdileni` | společná složka: odložení a načtení stavu, přílohy, konflikt, neúplná synchronizace, šifrování, verze, úklid denních kopií |
| `z15-sdileni-okno` | okno aplikace: načtení stavu při spuštění, odložení při zavření, nabídka aktualizace |
| `z16-deska` | úřední deska: doby vyvěšení, sejmutí, vrácení potvrzení, pozvánka na zasedání, tisky |
| `z17-lhuty` | lhůty podle druhu podání, žádosti o informace, výroční zpráva; klik po úpravě pole se neztratí |
| `z18-smlouvy` | smlouvy a majetek: záměr, rozhodnutí, doložka, konec smlouvy, výpověď, platby, dotace |
| `z19-rozpocet` | rozpočet a rozpočtová opatření: čísla, vyrovnanost, rozsah starosty, zveřejnění, rozpočet po změnách |
| `z20-volby` | volby jako druh projektu: termíny od dne voleb, kroky podle druhu voleb, starší projekty beze změny |
| `z21-platby` | variabilní symbol a domácnost, IBAN, QR platba (ověřená matice), platební údaje, výpis z banky: párování, ruční přiřazení, duplicity |
| `z22-zasedani-rozeslani` | složení zastupitelstva u proběhlého zasedání, kontrola plnění usnesení z otevřených úkolů, rozeslání pozvánky zastupitelům (místní napodobený server) |
| `z23-hledani-terminy` | hledání přes celou aplikaci, otevření nalezené položky, splněný termín znovu za rok |
| `z24-zalozky-uhrady-sms` | rozpracovaný stav záložek, značky dvou schránek a zapamatovaný počet dní, faktury k úhradě, export kalendáře do .ics, pozvánka přes SMS |
| `z25-google-kalendar` | propojení s Google Kalendářem proti místnímu napodobenému serveru: přihlášení (OAuth, PKCE), založení kalendáře, automatický přenos změn, mazání a obnova, odpojení |
| `z26-opravy-jadro` | jádro a služba: čtení částek, číslování bodů, složení zastupitelstva u proběhlého zasedání, seznamy po částech, datum psané z klávesnice, rozepsaná pole, pohyb při přechodu mezi stránkami, zápis přes dočasný soubor, složka dat bez hlavního souboru, vratná obnova, otisk složky dat, rozešlý stav při práci na více počítačích, odkazy `sms:` a `mailto:` z okna |
| `z27-opravy-posta` | pošta a spisy: názvy a značka stažených příloh, datum zprávy, STARTTLS, odmítnutí příjemci, datová schránka (časový limit, znaky v XML), rozepsaná odpověď a průvodce vypravením, aktuálnost PDF dopisu, zkušební režim, koš a faktury k úhradě, spisový plán, pozvánka e-mailem a přes SMS |
| `z28-opravy-agendy` | agendy: variabilní symbol a jeho převod, čísla dokladů, výpis z banky, smlouvy, úřední deska, rozpočet, export kalendáře, Google Kalendář (vazba na složku dat, vynechané a odmítnuté položky, opakování po chybě), AI (časové limity, nepoužitelná odpověď, návrh přes záložky) |
| `z29-pisemnosti-odmeny` | účet obce a jeho převzetí z poplatků, QR platba v oznámení o poplatcích, úřední záznam a dopis ve spisu (č. j., počet a seznam příloh, podpis vpravo), písemnost bez č. j. a její zařazení do spisu, odměny zastupitelstva (výpočet daně a pojistného, zápis výplat, přehled), slavnostní list s vodoznakem |
| `z30-ukony` | záložka Další úkony nad Obcí: legalizace, vidimace, přihlášení k trvalému pobytu, výpisy z rejstříků přes Czech POINT, odškrtávání kroků, vyhledávání |
| `z31-novinky` | chyba ISDS 0005 s založením spisu a pozdějším doplněním .zfo, odesílání zpráv bez č. j. a zařazení ke spisu, přetahování a skrývání modulů v levém panelu, Nastavení, zabezpečení PINem a personalizace Přehledu |
| `z32-poplatky-rozsireni` | rozdělení poplatků na Odpady / Psi / Nemovitosti (č. p.), hotovostní příjmový pokladní doklad (paragon) s částkou slovy, rozhraní pro online párování plateb České spořitelny |
| `z32-webdeska` | napojení úřední desky na web obce (místní napodobenina Galileo CMS): přihlášení, načtení kategorií, nahrání PDF příloh přes gcmfile, odeslání formuláře s CSRF, vypršení relace |
| `z33-sanon-znak` | tisk fyzického šanonu po letech s pamětí vytištěných dokumentů a vždy prvním aktualizovaným podacím deníkem s obsahem, návrh a nutnost spisového znaku před stavem Vyřízeno |
| `z34-odmeny-statistika` | odměny: statistika, výhled na zbytek roku a příští rok, změna od data účinnosti s poměrným dopočtem, doplnění z prvního zasedání |
| `z35-program` | program zasedání: přidání, odebrání a posouvání bodů, podbodů a usnesení |
| `z36-posta-vlna1` | odpověď a přeposlání ze čtečky, hledání a filtry, adresář, podpis, šablony, koncepty, Odeslané, zapomenutá příloha |
| `z37-posta-vlna2` | ze čtečky na úřední desku a do kalendáře, údaje faktury v K úhradě a QR platba |
| `z38-posta-vlna3` | hledání datových schránek, odeslané datovky a doručenky, záchrana končících zpráv, pravidla třídění, odznak v levém panelu |
| `z39-strankovani-a4` | náhled dokumentů po listech A4, kapitoly na nové straně |
| `z40-ai-vzory` | staré zápisy jako vzory pro AI, dotaz na chybějící údaje místo domýšlení |
| `z41-vylepseni-balicek` | přílohy bodů a průběh AI, Poplatky, barvy a přečtenost pošty, pořadí příloh v šanonu, sekce Nastavení |
| `z42-bugfixy-posty-sanonu` | výchozí počet dní, stažení pošty po startu, více spisů z jednoho e-mailu, zpráva po smazání dokumentu |
| `z43-skeny-sanon-posta` | Označit vše přečtené, výchozí výběr tisku šanonu, úvodní spisový list, skeny do PDF |
| `z44-sanon-export-pdf` | celé PDF šanonu: žádný dvojí tisk dopisu, přesný počet stran |
| `z45-bod-spisy` | spisy připojené k bodům zasedání, vazba zpět, obsah pro AI bez metadat |
| `z46-opravy-analyzy` | datová schránka jen na pokyn, zamčení PINem u všech služeb a omezení pokusů, zprávy ve vlastním souboru, dvě okna nad stejnými daty, zálohy po částech a jejich slučitelnost s verzí 1.18.0, hranice odměn 2027, potvrzení před odesláním do AI |
| `z47-vzhled-lista` | skupiny záložek v levém panelu a pořadí uvnitř skupiny, horní lišta s nabídkou „Nové“ a akce v hledání, přibalené písmo, panel a lišta v malých oknech |
| `z48-prehled-posta` | Přehled podle naléhavosti, karty a jejich úprava, odškrtnutí; Pošta s odděleným přihlášením k datovce |
| `z49-zasedani-kroky` | kroky zasedání a jejich dokumenty, seznam bodů a vybraný bod, usnesení po částech, malé okno |
| `z50-ukladani-casti` | ukládání bez nezměněných zpráv: žádná se neztratí, otisk stavu, starší data, ztracená odpověď, dvě okna |
| `z51-spisy-sanon` | založení spisu formulářem, hledání ve všech letech, stav papírového šanonu, dotisk jen chybějících listů, výměna podacího deníku a obsahu, změna po tisku, originály |
| `z52-uzaverka-sanony` | zrušení a obnovení spisu, kdy jde spis smazat, kontrola roku a nepoužitá čísla, uzavření roku s doložkou, spis po uzavření, šanony, štítky a obal |
| `z53-texty-skeny` | text příloh (PDF, Word, naskenovaný list) a hledání v něm, složka skeneru: nabídka, předvybrání spisu, přiložení, nový spis ze skenu, skrytí |
| `z54-fiktivni-data` | vymyšlená data pro vyzkoušení aplikace: vzniknou bez chyb, ukážou se ve všech záložkách, neprázdná složka se nepřepíše |
| `z55-poplatky-roky` | poplatky po rocích (změna sazby, osob a splatnosti nezmění minulé roky), odstěhování, nedoplatky za všechny roky, upomínka, platební výměr |
| `z56-zapis-web` | zápis a usnesení pro web: návrh osobních údajů, výjimky pro zastupitele a úřad, ponechání a ruční doplnění, nutné potvrzení |
| `z58-texty-dokumentu` | úprava pevných textů tištěných dokumentů a postupů, náhled, návrat k výchozímu textu, upozornění na změnu výchozího znění |
| `z57-posta-zarazeni` | návrh zařazení zprávy: spis podle čísel, věci a odesílatele, nový spis se znakem a lhůtou, úprava a potvrzení, uzavřený rok, nic se nestahuje samo |
| `z58-obecna-agenda` | nová obec začíná neutrálně a nastaví si údaje, znak a barvy; data, zálohy, společná složka, instalátory a profil okna z verzí do 1.21 (Ukázková) fungují dál |
| `z59-poplatky-vyhlaska` | poplatky podle vyhlášky každé obce: které vybírá, splátky, úlevy, sazby psů, poplatek podle množství odpadu, další místní poplatky a texty dokumentů; stávající obec beze změny |
| `z58-ai-kontrola` | AI kontrola hotového zápisu proti napodobené službě: co odejde, nálezy bez zásahu do textu, vyřízení, změna zápisu po kontrole, opakovaná kontrola, nečitelná odpověď |
| `z58-ai-rychlost` | AI: přechod na další model při přetížení, souběžný dotaz při mlčení, odpověď po částech, přerušení práce |

## Na GitHubu

Po každém nahrání do `main` se sada spustí sama (`.github/workflows/zkousky.yml`), jde pustit i ručně v záložce Actions. Úložiště neobsahuje žádná skutečná data, zkoušky si vyrábějí vlastní.

## Jiné datum a časové pásmo

Zkoušky nesmějí záviset na tom, který je den. Na Linuxu to jde ověřit nástrojem `faketime` (vše pak běží několikrát pomaleji):

```bash
TZ=Europe/Prague FAKETIME_DONT_FAKE_MONOTONIC=1 faketime -f '@2027-06-15 14:00:00' node zkousky/vse.js
```

Samotné české časové pásmo (bez posunu data) nastaví proměnná `TZ=Europe/Prague`.

## Co zkoušky nepokrývají

- Skutečné schránky (IMAP, SMTP, ISDS) a skutečnou službu AI.
- Části vázané na Windows: ukládání hesel přes `safeStorage`, export do Wordu a převod tabulek přes LibreOffice, otevírání souborů a složek, elektronický podpis v Acrobatu, výběr složky pro zálohy.
- Instalační soubor a ostrou složku.

## Psaní dalších zkoušek

- Soubor `zNN-nazev.js`, spouštěč ho najde sám. Zkouška začíná `hlavni(async () => { … })`, kontroly jsou `ok(podmínka, popis)` a `rovno(skutečnost, očekávání, popis)`.
- `spolecne.js` nabízí: `novaData()` a `spustServer()` pro službu nad vlastní složkou dat, `stranka()` pro prohlížeč, `spustOkno()` pro okno aplikace, `pozadavek()` pro přímé volání služby.
- Zkoušky běží s vypnutým pohybem (přechody a animace by jen zdržovaly). Kontrola pohybu si ho zapne přes `stranka({ pohyb: true })`.
- Porty jdou změnit proměnnými `ZK_PORT`, `ZK_PORT_OKNA`, `ZK_PORT_CIZI` a `ZK_PORT_SMTP`, když má běžet víc zkoušek vedle sebe. Časové limity vnějších služeb zkracují `AGENDA_AI_LIMIT`, `AGENDA_AI_POKUS`, `AGENDA_AI_ZALOHA`, `AGENDA_AI_TICHO`, `AGENDA_ISDS_LIMIT` a `AGENDA_GOOGLE_LIMIT` (v milisekundách).
- Když zkouška spadne, okno aplikace se ukončí i s podřízenými procesy, aby další zkoušce nedrželo port.
- Zkouška po sobě uklízí jen to, co sama spustila. Nikdy neukončuje procesy podle názvu: na počítači může běžet ostrá aplikace.
- Texty v rozhraní čtěte přes `textContent` (hodnota `innerText` se mění podle stylu).

## Vymyšlená data k vyzkoušení

`node zkousky/fiktivni-data.js <prázdná složka dat> [<prázdná složka skeneru>]` založí smyšlenou obec se spisy, přílohami, skeny, zasedáními, poplatky a dalšími záznamy. Do složky, ve které už něco je, nic nezapíše.
