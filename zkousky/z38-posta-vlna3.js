// Vlna 3 Posty: vyhledavani datovych schranek ISDS, odeslane datovky a dorucenky (.zfo),
// hromadna zachrana koncicich datovek (90 dnu), pravidla trideni a odznak novych zprav v levem panelu.
const fs = require('fs');
const path = require('path');
const { spustServer, novaData, vychozi, data, ok, rovno, stranka, zalozka, ulozeno, hlavni } = require('./spolecne');

hlavni(async () => {
  console.log('Z38 Posta – Vlna 3 (ISDS hledani, odeslane, dorucenky, zachrana, pravidla, odznak)');
  const obec = vychozi();
  const staraDatum = new Date(Date.now() - 82 * 86400000).toISOString(); // zbyva 8 dnu do 90denniho smazani
  obec.email = {
    zpravy: [
      { mid: '<n1@test>', uid: 1, datum: '2026-12-16T08:00:00.000Z', od: 'Newsletter <news@spamer.cz>', predmet: 'Týdenní zpravodaj', stav: 'nova', priloh: 0 },
    ],
    smazane: [],
  };
  obec.datovka = {
    zpravy: [
      { id: '9000000101', schranka: 'uk00101', datum: staraDatum, od: 'Ministerstvo financí', predmet: 'Stará datovka před smazáním', stav: 'nova', demo: true },
    ],
    smazane: [],
    odeslane: [],
  };
  obec.posta = {
    zkratka: '', pisemnosti: [], odeslaneBezCj: [],
    zaznamy: [{
      id: 's1', poradi: 1, rok: 2026, smer: 'vlastni', datum: '2026-12-10', zpusob: 'datová schránka', adresat: 'uk00104', vec: 'Žádost o dotaci',
      vyrizuje: '', lhuta: '', zpusobVyrizeni: '', vyrizeno: '', spisZnak: '', skart: '', poznamka: '', protokol: [],
      dokumenty: [{
        id: 'd1', c: 1, smer: 'odeslany', datum: '2026-12-10', zpusob: 'datová schránka', kdo: 'uk00104', popis: 'Žádost', soubory: [],
        vypraveno: { kdy: '2026-12-10T10:00:00.000Z', zpusob: 'datová schránka', kam: 'uk00104', id: '555666777' },
      }],
    }],
  };
  const dir = novaData('z38', obec, { 'datovka.json': { demo: true } });
  await spustServer(dir);
  const p = await stranka();

  // 1) Odznak poctu novych zprav v levem panelu (1 e-mail + 1 datovka = 2)
  await p.waitForSelector('#nav button[data-tab=posta] .nav-odznak');
  rovno(await p.textContent('#nav button[data-tab=posta] .nav-odznak'), '2', 'odznak v levem panelu ukazuje 2 nove zpravy');

  await zalozka(p, 'posta');

  // 2) Vyhledavani datove schranky (ISDS) a automaticke ulozeni do adresare
  await p.click('button[data-act=posta-poslat]');
  await p.click('button[data-act=od-kanal][data-k=datovka]');
  await p.click('button[data-act=ds-hledat-otevrit]');
  await p.fill('#ds-hledat-q', 'Vzorkov');
  await p.click('button[data-act=ds-hledat-spustit]');
  await p.waitForSelector('button[data-act=ds-hledat-vybrat]');
  await p.click('button[data-act=ds-hledat-vybrat][data-i="0"]');
  await ulozeno(p);
  rovno(await p.inputValue('#od-schranka'), 'k6qb29r', 'vyhledavani ISDS vyplni 7znakove ID schranky Mesta Vzorkov');
  let d = await data();
  ok(d.posta.kontakty.some((k) => k.schranka === 'k6qb29r'), 'vybrana schranka se automaticky ulozi do adresare');

  // 3) Odeslane datovky z ISDS + overeni doruceni a stazeni dorucenky .zfo do spisu
  await p.click('button[data-act=posta-pohled][data-p=odeslane]');
  await p.click('button[data-act=ds-nacist-odeslane]');
  await p.waitForFunction(() => document.querySelector('#odeslane-tab')?.textContent.includes('Ukázka odeslané datové zprávy'));
  ok(true, 'nacteni odeslanych datovych zprav z ISDS funguje');

  await p.click('button[data-act=ds-dorucenka][data-id="555666777"]');
  await p.waitForFunction(() => document.querySelector('#odeslane-tab')?.textContent.includes('doručena přihlášením'));
  await ulozeno(p);
  d = await data();
  const dok1 = d.posta.zaznamy[0].dokumenty[0];
  ok(dok1.vypraveno.stavDoruceni === 'doručena přihlášením' && dok1.soubory.includes('Dorucenka-555666777.zfo'), 'overeni doruceni zapise stav i stahne dorucenku .zfo do spisu', dok1);
  ok(fs.existsSync(path.join(dir, 'prilohy', 'd1', 'Dorucenka-555666777.zfo')), 'soubor dorucenky .zfo je ulozeny na disku');

  // 4) Pravidlo trideni z odesilatele (automaticky preskoci newsletter)
  await p.click('button[data-act=posta-pohled][data-p=zpravy]');
  await p.click('.zp[data-klic="<n1@test>"]');
  await p.click('button[data-act=zp-dalsi-menu]');
  await p.click('button[data-act=prav-z-odesilatele]');
  await ulozeno(p);
  d = await data();
  rovno(d.email.zpravy[0].stav, 'preskoceno', 'pravidlo pro odesilatele automaticky preskoci zpravodaj');

  // 5) Hromadna zachrana koncicich datovek pred 90dennim smazanim
  ok(await p.isVisible('#ds-zachrana-pruh'), 'pruh pro zachranu koncicich datovek je videt');
  await p.click('button[data-act=ds-zachranit-koncici]');
  await p.waitForFunction(() => !document.querySelector('#ds-zachrana-pruh'));
  await ulozeno(p);
  d = await data();
  rovno(d.datovka.zpravy[0].stav, 'evidovano', 'hromadna zachrana zaevidovala koncici datovku do noveho spisu');

  // 6) Po vyrizeni vsech novych zprav odznak v levem panelu zmizi
  ok(!(await p.$('#nav button[data-tab=posta] .nav-odznak')), 'po zaevidovani a preskoceni novych zprav odznak v levem panelu zmizi');
});
