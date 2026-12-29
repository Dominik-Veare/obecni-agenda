// Nazvy souboru a slozek, ktere aplikace zaklada mimo svou slozku, a znak obce.
// Kdo aplikaci pouzival uz pod drivejsim jmenem (profil.js), ma ho i v nazvech souboru. Nove soubory maji
// obecny nazev, drivejsi se ale musi dal najit: zalohy, spolecna slozka, instalatory i profil okna uz existuji.
const fs = require('fs');
const path = require('path');
const profil = require('./profil');

const APLIKACE = 'Obecní agenda';
const DRIVE = profil.drive.nazev || '';   // '' = zadne drivejsi jmeno
const SOUBOR = 'Obecni-agenda';
const SOUBOR_DRIVE = profil.drive.soubor || '';
// zacatky nazvu souboru, ktere patri aplikaci, do regularniho vyrazu
const SOUBORY_RE = [SOUBOR, SOUBOR_DRIVE].filter(Boolean).map((n) => n.replace(/[^\w-]/g, '\\$&')).join('|');
const drivejsi = (pripona) => (DRIVE ? `${DRIVE}${pripona}` : '');

const existuje = (c) => { try { return fs.existsSync(c); } catch (e) { return false; } };
// slozka s drivejsim nazvem plati dal, dokud existuje; jinak novy nazev
const slozkaNeboDrive = (nova, drivejsi) => (drivejsi && !existuje(nova) && existuje(drivejsi) ? drivejsi : nova);

// Profil okna (%APPDATA%\<nazev>). Je v nem klic, kterym jsou zasifrovana ulozena hesla (data/*.bin), a nainstalovana
// aplikace ma v nem i data. Dosavadni profil proto zustava, jak je: nic se nepresouva a jde se vratit ke starsi verzi.
function profilOkna(appData) {
  const stary = path.join(appData, DRIVE);
  const pouzity = DRIVE && (existuje(path.join(stary, 'data', 'obec.json')) || existuje(path.join(stary, 'Local State')));
  return pouzity ? stary : path.join(appData, APLIKACE);
}
// Domovska slozka vyvojove verze (data a profil)
const slozkaVyvoje = (domov) => slozkaNeboDrive(path.join(domov, 'Obecni-agenda-vyvoj'), SOUBOR_DRIVE && path.join(domov, `${SOUBOR_DRIVE}-vyvoj`));

// ---------- znak obce ----------
// Vlastni znak je mezi prilohami, takze ho nesou zalohy i prace na vice pocitacich. Bez nej plati znak
// z mistniho profilu (jen pro data obce s jeho ICO), jinak neutralni.
const ZNAK_VYCHOZI = path.join(__dirname, 'public', 'znak-vychozi.png');
const znakVlastni = (data) => path.join(data, 'prilohy', 'znak-obce', 'znak.png');
let icKes = { razitko: '', ic: '' };
function icObce(data) {
  const soubor = path.join(data, 'obec.json');
  try {
    const s = fs.statSync(soubor), razitko = `${soubor}|${s.mtimeMs}|${s.size}`;
    if (icKes.razitko !== razitko) icKes = { razitko, ic: String(JSON.parse(fs.readFileSync(soubor, 'utf8')).obec?.ic || '').replace(/\s/g, '') };
    return icKes.ic;
  } catch (e) { return ''; }
}
const zProfilu = (data, soubor) => { const c = path.join(profil.SLOZKA || '', soubor); return profil.udaje.ic && icObce(data) === profil.udaje.ic && existuje(c) ? c : ''; };
function znakObce(data) {
  const vlastni = znakVlastni(data);
  if (existuje(vlastni)) return vlastni;
  return zProfilu(data, 'znak.png') || ZNAK_VYCHOZI;
}
// ikona okna: vlastni znak, ikona z profilu, nebo ikona aplikace
function ikonaOkna(data) {
  if (existuje(znakVlastni(data))) return znakVlastni(data);
  return zProfilu(data, 'ikona.ico') || path.join(__dirname, 'ikona.ico');
}
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
function ulozZnak(data, buf) {
  if (buf.length > 2e6 || !buf.subarray(0, 8).equals(PNG)) throw new Error('Znak musí být obrázek PNG do 2 MB.');
  const cil = znakVlastni(data);
  fs.mkdirSync(path.dirname(cil), { recursive: true });
  fs.writeFileSync(cil + '.tmp', buf);
  fs.renameSync(cil + '.tmp', cil);
}
const smazZnak = (data) => fs.rmSync(path.dirname(znakVlastni(data)), { recursive: true, force: true });

module.exports = { APLIKACE, SOUBOR, SOUBOR_DRIVE, SOUBORY_RE, drivejsi, existuje, slozkaNeboDrive, profilOkna, slozkaVyvoje, znakObce, znakVlastni, ikonaOkna, ulozZnak, smazZnak };
