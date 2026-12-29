# Provozní návod pro zástup

Pro toho, kdo má aplikaci Obecní agenda obsloužit, když tu není ten, kdo s ní běžně pracuje. Není potřeba umět programovat.

## Co aplikace je a co není

- Je to pomocná evidence na jednom počítači: zasedání, pošta a spisy, poplatky, úřední deska, smlouvy, rozpočet, termíny.
- Úřední evidencí pošty je vytištěný podací deník. Rozhodující účetnictví a mzdy vede účetní.
- Bez aplikace obec úřaduje dál: e-mail, datová schránka i web obce fungují samostatně, přes své vlastní stránky.

## Každý den

1. Spusťte **Obecní agendu** z plochy. Zástupce s koncovkou „vývoj“ s oranžovým rámečkem je zkušební, skutečná agenda v něm není.
2. Na **Přehledu** jsou upozornění a termíny seřazené podle naléhavosti.
3. V záložce **Pošta** se e-maily načtou samy. **Datová schránka se načte až po stisku tlačítka Přihlásit k datovce.** Přihlášením jsou dodané zprávy doručené a běží lhůty (§ 17 odst. 3 zákona č. 300/2008 Sb.). Nikdo se do schránky nemusí hlásit přes aplikaci, stejně poslouží portál mojedatovaschranka.cz.
4. Před vypnutím počítače aplikaci zavřete a nechte Disk Google dokončit synchronizaci.

## Přístupy

Hesla v aplikaci nejsou čitelná a na jiný počítač se nepřenášejí. Zástup potřebuje mít v zapečetěné obálce nebo u starosty:

- účet a heslo do Windows na počítači obce, případně PIN do aplikace,
- heslo k zálohám a společné složce (bez něj zálohy nejde obnovit, ani s pomocí autora),
- přístup do e-mailu obce, do správy webu obce a na účet Google, kde jsou zálohy.

Do datové schránky má mít zástup **vlastní přístup pověřené osoby**, ne cizí heslo. Zřizuje ho oprávněná osoba na portálu datových schránek.

## Když se něco stane

| Situace | Co udělat |
|---|---|
| „Data mezitím změnilo jiné okno aplikace“ | Aplikace je otevřená dvakrát. Ve většině případů zvolte **Načíst aktuální data** a druhé okno zavřete. |
| „Dvojí stav dat“ | Pracovalo se na dvou počítačích zároveň. Vyberte stav, který je novější a úplnější; druhý se odloží do složky `data\zalohy`. |
| „Změny se nedaří uložit“ | Aplikaci nezavírejte, zkouší to sama znovu. Zkontrolujte místo na disku. |
| Soubor s daty nejde přečíst | Aplikace nabídne návrat ke stavu z rána některého z posledních dnů. |
| Aplikace nejde spustit | Restartujte počítač. Port 4780 může držet jiná spuštěná kopie. |
| Odeslání datové zprávy nebo vyvěšení na web skončilo bez odpovědi | Nejdřív ověřte na portálu nebo na webu, jestli už tam není. Teprve pak posílejte znovu. |

## Náhradní počítač

1. Nainstalujte Google Disk pro počítač a přihlaste účet se zálohami.
2. Ze složky s instalacemi na Disku (**Obecní agenda instalace**) spusťte soubor s nejvyšší verzí. Windows ukážou varování, protože instalátor není podepsaný; zvolte Další informace a Přesto spustit.
3. V aplikaci otevřete **Nastavení → Sdílení a zálohy** a nastavte stejnou společnou složku a heslo. Data se načtou sama. Když se společná složka nepoužívá, nastavte složku se zálohami a u nejnovější stiskněte **obnovit**.
4. Zadejte znovu hesla k e-mailu, datové schránce a AI.
5. Na původním počítači se mezitím nesmí pracovat.

## Zálohy

- Zálohuje se samo jednou denně. Stav je v Nastavení → Sdílení a zálohy a problém se ohlásí na Přehledu.
- Jednou za čtvrt roku ověřte obnovu: ve vývojové verzi nastavte složku se zálohami a jednu ostrou zálohu obnovte. Skutečných dat se to nedotkne. Zkušební kopie pak ale obsahuje skutečné osobní údaje, zacházejte s ní stejně opatrně.
- Zálohy i data obsahují osobní údaje občanů. Neposílejte je e-mailem a nenechávejte je na cizím počítači.
