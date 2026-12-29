# Obecní agenda

Desktopová aplikace pro vedení malé obce. Drží na jednom místě zasedání zastupitelstva, poštu a spisy, poplatky, úřední desku i termíny, které obci ukládají zákony. Je určená obcím, kde agendu vede jeden nebo dva lidé.

![Přehled: co je po termínu, co se blíží, příští zasedání a nová pošta](docs/prehled.png)

*Obec, lidé i dokumenty na obrázcích jsou smyšlené.*

## Co umí

- **Přehled a kalendář:** úkoly a zákonné termíny podle naléhavosti, svátky, export do .ics a přenos do Google Kalendáře.
- **Zasedání:** program, pozvánka a její rozeslání, scénář pro předsedajícího, hlasování, zápis, usnesení a úkoly z nich, verze zápisu pro web.
- **Pošta:** e-mail (IMAP, SMTP) a datová schránka v jednom seznamu, návrh spisu pro novou zprávu, faktury k úhradě.
- **Spisy:** čísla jednací, lhůty podle druhu podání, spisový a skartační plán, podací deník, tisk do papírového šanonu, uzavření roku, hledání i v naskenovaných listech.
- **Poplatky:** odpady a psi po jednotlivých letech, QR platby, párování s výpisem z banky, nedoplatky, upomínky a platební výměry.
- **Úřad:** úřední deska, smlouvy a majetek, rozpočtová opatření, odměny zastupitelstva, projekty a volby.
- **Pomoc:** právní opora k povinnostem obce a postupy pro legalizaci, vidimaci, trvalý pobyt a Czech POINT.
- **Dokumenty:** tisk a PDF se znakem obce, texty si upravíte přímo v aplikaci.

Název, znak, barvy, kraj a další údaje obce se nastavují v aplikaci. Nová instalace začíná prázdná.

![Evidence spisů se stavem vyřízení a papírového šanonu](docs/spisy.png)

## Než ji začnete používat

- **Je to pomocná evidence.** Nenahrazuje účetnictví ani elektronický systém spisové služby. Texty dokumentů a právní opory před použitím ověřte podle platných předpisů.
- **Přihlášení do datové schránky má právní účinky.** Dodané zprávy se jím doručí a začnou běžet lhůty (§ 17 odst. 3 zákona č. 300/2008 Sb.). Aplikace se proto přihlašuje jen na pokyn uživatele, nebo když si automatické načítání sám zapne.
- **Data zůstávají v počítači**, ve složce `data/`. Ven jdou jen službami, které si zapnete: e-mail, datová schránka, web obce, Google Kalendář, složka pro zálohy a sdílení.
- **AI asistent je nepovinný.** Používá Google Gemini s vaším vlastním klíčem a před odesláním vypíše, co odejde.
- **Hesla** ukládá zašifrovaná přes systém Windows a na jiný počítač se nepřenášejí.

## Instalace

Aplikace je určená pro Windows. [Stáhněte instalátor nejnovější verze](https://github.com/Dominik-Veare/obecni-agenda/releases/latest) (soubor `Obecni-agenda-instalace-….exe`) a spusťte ho. Není podepsaný certifikátem, Windows proto zobrazí varování: pokračujte přes **Další informace** a **Přesto spustit**. Pro export do Wordu je potřeba [LibreOffice](https://www.libreoffice.org/).

Novou verzi nainstalujete stejně, data zůstanou zachovaná.

## Spuštění ze zdrojového kódu

Potřebujete [Node.js](https://nodejs.org/) 22 nebo novější a pro export do Wordu [LibreOffice](https://www.libreoffice.org/).

```bash
git clone https://github.com/Dominik-Veare/obecni-agenda.git
cd obecni-agenda
npm install
npm start
```

Když po instalaci chybí `node_modules/electron/dist`, spusťte `node node_modules/electron/install.js`.

Vlastní instalátor pro Windows sestaví `npm run instalator` do složky `dist/`.

## Vyzkoušení na smyšlených datech

Skript založí smyšlenou obec se spisy, zasedáními a poplatky. Potřebuje Playwright a prázdnou složku:

```bash
npm install --no-save playwright
npx playwright install chromium
node zkousky/fiktivni-data.js ../zkusebni-data
```

Aplikaci nad těmito daty spustíte v PowerShellu:

```powershell
$env:AGENDA_DATA = (Resolve-Path ../zkusebni-data)
npm start
```

## Pro vývojáře

Okno v Electronu (`main.js`) zobrazuje místní službu v Node.js bez frameworku (`server.js`). Rozhraní je čistý JavaScript ve složce `public/`, každá oblast má vlastní soubor. Data jsou v souborech JSON.

```bash
npm run zkousky
```

Zkoušky používají vlastní data a porty a nic neodesílají ven. Co potřebují a co která ověřuje, popisuje [zkousky/README.md](zkousky/README.md).

Údaje jedné obce do kódu nepatří. Kdo je chce mít předvyplněné (znak, sazby, vyhlášky), dá je do složky `mistni/`, kterou git vynechává; popis je v [profil.js](profil.js).

- [ZMENY.md](ZMENY.md): změny po verzích
- [PROVOZ.md](PROVOZ.md): návod pro toho, kdo aplikaci obsluhuje v zástupu

## Licence

Kód je pod licencí [MIT](LICENSE). Nevztahuje se na písmo Figtree, to má licenci [SIL Open Font License 1.1](public/pisma/LICENCE-Figtree.txt).
