// Horni lista: hledani, stav ulozeni a nabidka „Nové“, ktera odkudkoli zalozi nejcastejsi zaznamy.
// Polozka: [klic, popis, zalozka, do ktere patri, slova pro hledani, co se stane]; skryta zalozka se nenabizi.
const NOVE = [
  ['zasedani', 'Zasedání', 'zasedani', 'založit nové zasedání', () => akce['nove-zasedani']()],
  ['zprava', 'Zpráva', 'posta', 'napsat odeslat novou zprávu', () => akce['posta-poslat']()],
  ['spis', 'Spis', 'spisy', 'založit nový spis číslo jednací', () => akce['posta-novy']({ smer: 'doruceny' })],
  ['termin', 'Termín', 'kalendar', 'přidat nový termín', () => { view = { tab: 'kalendar', kal: 'mesic', mesic: dnes().slice(0, 7), den: dnes() }; akce['kal-pridat-termin'](); }],
  ['udalost', 'Událost v kalendáři', 'kalendar', 'přidat novou událost', () => { view = { tab: 'kalendar', kal: 'mesic', mesic: dnes().slice(0, 7), den: dnes() }; akce['kal-pridat'](); }],
  ['deska', 'Vyvěšení na úřední desku', 'deska', 'vyvěsit nový dokument', () => { view = { tab: 'deska' }; akce['deska-novy'](); }],
  ['poplatnik', 'Poplatník', 'poplatky', 'přidat nového poplatníka', () => { view = { tab: 'poplatky' }; akce['pop-pridat'](); }],
];
const nabidkaNove = () => NOVE.filter(([, , zalozka]) => !jeZalozkaSkryta(zalozka));
akce.nove = (d) => { const p = NOVE.find(([k]) => k === d.co); if (!p) return false; p[4](); return view.cilKarta ? undefined : 'nahoru'; };

// totez jde spustit z hledani: „nový termín“, „vyvěsit“…
ZDROJE_HLEDANI.unshift(() => nabidkaNove().map(([co, nazev, , slova]) => ({ oblast: 'Akce', text: `Nové: ${nazev}`, dalsi: slova, odkaz: { act: 'nove', co } })));

function noveZobraz(otevrit) {
  const menu = $('#nove-menu');
  menu.hidden = !otevrit;
  $('#nove').setAttribute('aria-expanded', String(otevrit));
  menu.innerHTML = otevrit ? nabidkaNove().map(([co, nazev]) => `<button type="button" data-act="nove" data-co="${co}">${esc(nazev)}</button>`).join('') : '';
}
$('#nove').addEventListener('click', () => { if (db) noveZobraz($('#nove-menu').hidden); });
// zavrit klikem jinam (i na polozku nabidky, az ji obslouzi spolecny posluchac) a klavesou Esc
document.addEventListener('click', (e) => { if (!$('#nove-menu').hidden && !e.target.closest('#nove')) noveZobraz(false); });
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || $('#nove-menu').hidden) return;
  e.stopPropagation(); noveZobraz(false); $('#nove').focus();
}, true);
