// Mistni profil obce: nepovinna slozka mistni/ (neni v ulozisti kodu, instalator ji pribali). Obec, ktera aplikaci pouzivala
// jeste pod jinym nazvem nebo chce mit svoje udaje predvyplnene, v ni ma profil.json, znak.png a ikona.ico.
// Bez profilu je aplikace obecna. Podobu souboru ukazuje zkousky/profil/profil.json:
//   ic              podle nej se pozna, ze data patri teto obci; ostatni udaje o obci plati jen pro ni
//   drive           drivejsi jmeno aplikace: nazev (slozky, profil okna), soubor (zalohy, instalatory, spolecna slozka),
//                   vychozi (otisk tehdejsich vychozich dat), web (adresa webu, kdyz ji starsi nastaveni nema)
//   appId, uid, znacka   oznaceni pro Windows a pro udalosti v kalendari; po prvnim pouziti nemenit
//   obec, udalosti, poplatky, platebniPortal, webKategorie, trideni, programy   vychozi udaje obce (public/obec.js)
const fs = require('fs');
const path = require('path');

const SLOZKA = process.env.AGENDA_PROFIL ?? path.join(__dirname, 'mistni');
let udaje = {};
const soubor = SLOZKA ? path.join(SLOZKA, 'profil.json') : '';
// poskozeny profil nesmi projit mlcky: aplikace by zalozila prazdna data vedle dosavadnich
if (soubor && fs.existsSync(soubor)) udaje = JSON.parse(fs.readFileSync(soubor, 'utf8'));

module.exports = {
  SLOZKA, udaje, drive: udaje.drive || {},
  APP_ID: udaje.appId || 'cz.obecni-agenda.aplikace', ZNACKA: udaje.znacka || 'obecniAgenda',
  // co potrebuje rozhrani (public/obec.js)
  proRozhrani: () => { const { drive, appId, znacka, ...x } = udaje; return x; },
};
