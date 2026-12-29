// okno aplikace a spolecna slozka: odeslani stavu pri zavreni okna bez ptani, nacteni pri spusteni, spusteni instalatoru novejsi verze
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { REPO, S, ok, rovno, cekej, vychozi, novaData, spustOkno, skoncil, hlavni } = require('./spolecne');

const otiskSlozky = (dir) => crypto.createHash('sha256').update(process.platform === 'win32' ? path.resolve(dir).toLowerCase() : path.resolve(dir)).digest('hex').slice(0, 16);
const cti = (soubor) => JSON.parse(fs.readFileSync(soubor, 'utf8'));
const zavri = (app) => app.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0].close(); });

hlavni(async () => {
  console.log('Z15 okno aplikace a spolecna slozka');
  const disk = path.join(S, 'disk', 'z15', 'Obecní agenda data');
  fs.rmSync(path.dirname(disk), { recursive: true, force: true });
  fs.mkdirSync(disk, { recursive: true });
  const manifest = () => cti(path.join(disk, 'Obecni-agenda-stav.json'));
  const priprav = (nazev, obec) => {
    const dir = novaData(nazev, obec);
    // cerstvy pocitac: vychozi data, jak je aplikace zalozi pri prvnim spusteni (ve slozce s nastavenim sdileni je uz sama nezaklada)
    if (!obec) fs.copyFileSync(path.join(REPO, 'vychozi-data.json'), path.join(dir, 'obec.json'));
    fs.writeFileSync(path.join(dir, 'sdileni.json'), JSON.stringify({ slozka: disk, zapnuto: true, sifrovat: false, otiskDat: otiskSlozky(dir) }));
    return dir;
  };
  // dlouha prodleva prubezneho odesilani: zmenu tesne pred zavrenim musi odeslat az zavreni okna
  const prostredi = (pocitac, dalsi = {}) => ({ AGENDA_SKRYTE: '1', AGENDA_POCITAC: pocitac, AGENDA_SDILENI_PRODLEVA: '60000', AGENDA_SDILENI_KONTROLA: '600000', ...dalsi });

  // --- pocitac A: prvni spusteni zalozi stav na Disku, zmena tesne pred zavrenim se odesle pri zavreni
  priprav('s1', vychozi());
  let { app, win } = await spustOkno('s1', prostredi('KANCELAR'), [], { ponechatData: true });
  const prvni = manifest().revize;
  rovno(manifest().pocitac, 'KANCELAR', 'pri spusteni se stav odeslal do prazdne spolecne slozky');
  ok(fs.existsSync(path.join(disk, 'otevreno', 'KANCELAR.json')), 'pocitac se ohlasil jako otevreny');
  await win.click('nav button[data-tab=obec]');
  await win.fill('input[data-path="obec.telefon"]', 'TESNE PRED ZAVRENIM');
  await zavri(app);
  ok(await skoncil(app), 'aplikace se po zavreni okna ukoncila bez dotazu');
  ok(manifest().revize !== prvni, 'pri zavreni se na Disk odeslala nova revize');
  ok(fs.readFileSync(path.join(disk, 'stavy', manifest().soubor)).length > 100, 'soubor revize je na Disku');
  ok(!fs.existsSync(path.join(disk, 'otevreno', 'KANCELAR.json')), 'pri zavreni se pocitac odhlasil');

  // --- pocitac B: cerstva data, pri spusteni se bez ptani nacte stav z Disku
  priprav('s2', null);
  ({ app, win } = await spustOkno('s2', prostredi('NOTEBOOK'), [], { ponechatData: true }));
  await win.click('nav button[data-tab=obec]');
  rovno(await win.inputValue('input[data-path="obec.telefon"]'), 'TESNE PRED ZAVRENIM', 'druhy pocitac po spusteni ukazuje stav z prvniho vcetne zmeny zapsane tesne pred zavrenim');
  ok(await win.evaluate(() => document.querySelector('#oznameni').innerText.includes('Načten stav z Disku: KANCELAR')), 'a oznami, odkud stav je');
  rovno(win.dialogy, [], 'nacteni probehlo bez dotazu');
  await zavri(app);
  ok(await skoncil(app), 'druhy pocitac se zavrel');
  rovno(manifest().pocitac, 'KANCELAR', 'zavreni bez zmeny nic na Disk nezapsalo');

  // --- nainstalovana aplikace: novejsi instalator se nabidne, po potvrzeni se stav odesle a aplikace se zavre
  const instalace = path.join(path.dirname(disk), 'Obecní agenda instalace');
  fs.mkdirSync(instalace, { recursive: true });
  fs.writeFileSync(path.join(instalace, 'Obecni-agenda-instalace-99.2.0.exe'), 'instalator');
  ({ app, win } = await spustOkno('s2', prostredi('NOTEBOOK', { AGENDA_INSTALOVANA: '1' }), [], { ponechatData: true }));
  const vystup = [];
  app.process().stdout.on('data', (d) => vystup.push(String(d)));
  await win.waitForSelector('#oznameni button[data-act=sdil-aktualizovat]', { timeout: 20000 });
  await win.click('nav button[data-tab=obec]');
  await win.fill('input[data-path="obec.telefon"]', 'PRED AKTUALIZACI');
  await win.click('#oznameni button[data-act=sdil-aktualizovat]');
  ok(await skoncil(app), 'po potvrzeni aktualizace se aplikace sama zavrela');
  ok(win.dialogy.some((t) => /Nainstalovat verzi 99\.2\.0/.test(t)), 'pred aktualizaci se aplikace zeptala', win.dialogy);
  for (let i = 0; i < 20 && !vystup.join('').includes('AKTUALIZACE'); i++) await cekej(100);
  const radek = /AKTUALIZACE (.+)/.exec(vystup.join(''));
  ok(radek && path.basename(radek[1].trim()) === 'Obecni-agenda-instalace-99.2.0.exe', 'spoustel by se instalator nejvyssi verze', vystup.join(''));
  ok(radek && fs.existsSync(radek[1].trim()) && fs.readFileSync(radek[1].trim(), 'utf8') === 'instalator', 'instalator se pred spustenim zkopiroval mimo Disk');
  rovno(manifest().pocitac, 'NOTEBOOK', 'pred aktualizaci se stav odeslal na Disk');
  rovno(cti(path.join(S, 't', 's2', 'obec.json')).obec.telefon, 'PRED AKTUALIZACI', 'a rozepsana zmena je ulozena');
  if (radek) fs.rmSync(radek[1].trim(), { force: true });
});
