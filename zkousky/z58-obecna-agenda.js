// aplikace pro libovolnou obec: neutralni zacatek, udaje, znak a barvy v Nastaveni; a pocitace z verzi do 1.21 (Ukazkova),
// ktere musi po prejmenovani dal najit svoje zalohy, spolecnou slozku, instalatory, web, znak i profil okna s hesly
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { REPO, S, DATA_OBCE, ok, rovno, vychozi, novaData, data, spustServer, stranka, zalozka, vypln, pozadavek, programOkna, playwright, PORT_OKNA, skoncil, hlavni } = require('./spolecne');
const nazvy = require('../nazvy');

const otisk = (buf) => crypto.createHash('sha256').update(buf).digest('hex').slice(0, 12);
const otiskSlozky = (dir) => crypto.createHash('sha256').update(process.platform === 'win32' ? path.resolve(dir).toLowerCase() : path.resolve(dir)).digest('hex').slice(0, 16);
const cti = (soubor) => JSON.parse(fs.readFileSync(soubor, 'utf8'));
const posli = (cesta, body) => pozadavek(cesta, { method: 'POST', body });
const znakStranky = (p) => p.evaluate(async () => { const b = await (await fetch('znak.png')).arrayBuffer(); return [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map((x) => x.toString(16).padStart(2, '0')).join('').slice(0, 12); });
const prazdna = (...cesta) => { const dir = path.join(S, ...cesta); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true }); return dir; };

async function novaObec() {
  console.log('Z58 nova obec');
  const dir = prazdna('t', 'z58-nova');
  await spustServer(dir);
  const p = await stranka();
  const telo = await p.evaluate(() => document.body.textContent + document.title + JSON.stringify(db));
  ok(!/Ukázkov|Vzorkov|00000001|Doubíč|Bulč/.test(telo), 'nova instalace neobsahuje zadny udaj Ukazkove', /.{40}(Ukázkov|Vzorkov|00000001|Doubíč|Bulč).{40}/.exec(telo)?.[0]);
  rovno(await p.title(), 'Obecní agenda', 'titulek okna bez nazvu obce');
  ok(await p.evaluate(() => db.terminy.length === 8 && db.terminy.every((t) => t.datum >= dnes() && NAVODY[t.navod] && !/[{}]/.test(t.nazev))), 'obvykle povinnosti maji nejblizsi budouci termin a pravni oporu', await p.evaluate(() => db.terminy));
  rovno(await p.evaluate(() => [db.poplatky.odpady.sazba, db.poplatky.psi.sazba1, db.poplatky.odpady.ozv, db.udalosti.length]), [0, 0, '', 0], 'sazby, vyhlasky ani uredni hodiny se nepredvyplni');
  rovno(await znakStranky(p), otisk(fs.readFileSync(path.join(REPO, 'public', 'znak-vychozi.png'))), 'znak je neutralni');
  for (const t of await p.$$eval('nav button', (b) => b.map((x) => x.dataset.tab))) await zalozka(p, t);
  rovno(p.chyby, [], 'vsechny zalozky se s prazdnymi udaji zobrazi bez chyby');

  await zalozka(p, 'prehled');
  await p.click('#app a[data-act=nast-obec]');
  await vypln(p, 'input[data-path="obec.nazev"]', 'Horní Lhota');
  await vypln(p, 'input[data-path="obec.nazevLokal"]', 've Lhotě');
  await vypln(p, 'input[data-path="obec.okres"]', 'Jihlava');
  await p.selectOption('select[data-path="obec.druh"]', 'Městys');
  await p.selectOption('select[data-path="obec.kraj"]', 'Kraj Vysočina');
  await p.click('button[data-act=barvy-obce][data-b=zelena]');
  rovno(await p.evaluate(() => [document.title, hlavickaDokumentu().includes('Městys Horní Lhota'), hlavickaDokumentu().includes('#1f6b43'), patickaText(), vObciDne('1. 1.'), document.documentElement.dataset.barvy]),
    ['Horní Lhota – obecní agenda', true, true, 'Městys Horní Lhota', 'Ve Lhotě dne 1. 1.', 'zelena'], 'nazev, druh, predlozka a barvy se propisou do okna i dokumentu');
  rovno(await p.evaluate(() => [JSON.stringify(dosadObec(NAVODY)).match(/Krajský úřad Kraje Vysočina|archivem Jihlava/g), programyDotaci().some(([k]) => k === 'fov')]),
    [['Krajský úřad Kraje Vysočina', 'archivem Jihlava'], false], 'pravni opora a dotacni programy podle kraje a okresu');
  ok(await p.evaluate(() => !/\{\w+\}/.test(JSON.stringify(dosadObec(NAVODY)))), 'v pravni opore nezustala nevyplnena znacka');

  rovno(await p.evaluate(() => ['zamer', 'dolozka', 'zprava106'].map((k) => [ukazkaSablony(k).includes('Městys Horní Lhota '), ukazkaSablony(k).includes('Obec Horní Lhota')])), [[true, false], [true, false], [true, false]], 'zamer, dolozka a vyrocni zprava nesou cely nazev obce');
  // vlastni text Pravni opory: znacky kraje a okresu zustavaji v uprave, v navodu i nahledu se doplni a osetri jednou
  rovno(await p.evaluate(() => {
    const k = Object.keys(NAVODY).find((x) => JSON.stringify(NAVODY[x]).includes('{okres}')), text = postupNaText('navod', k), okres = db.obec.okres;
    db.sablonyDokumentu[`navod:${k}`] = { text: `${text}\n- Volejte {krajskyUrad}`, vychozi: text, kdy: '' }; db.obec.okres = 'A&B'; view = { tab: 'navody', navod: k }; render();
    const clanek = document.querySelector('article.navod').textContent;
    delete db.sablonyDokumentu[`navod:${k}`]; db.obec.okres = okres; view = { tab: 'obec' }; render();
    return [text.includes('{okres}'), clanek.includes('archivem A&B.'), clanek.includes('Volejte Krajský úřad Kraje Vysočina'), /[{}]|&amp;/.test(clanek)];
  }), [true, true, true, false], 'kraj a okres se doplni i do upraveneho navodu');

  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="100"><rect width="300" height="100" fill="#ff0000"/></svg>';
  await Promise.all([p.waitForNavigation(), p.setInputFiles('#znak-soubor', { name: 'znak.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(svg) })]);
  await p.waitForSelector('nav button');
  const png = fs.readFileSync(nazvy.znakVlastni(dir));
  rovno([png.readUInt32BE(16), png.readUInt32BE(20), await znakStranky(p)], [400, 504, otisk(png)], 'nahrany znak se prevede na PNG v pomeru dokumentu a aplikace ho pouzije');
  rovno((await data()).obec.nazev, 'Horní Lhota', 'udaje obce se pred novym nactenim ulozily');
  rovno((await posli('/api/znak', 'nejsem obrazek')).stav, 400, 'soubor, ktery neni PNG, sluzba odmitne');
  rovno((await pozadavek('/api/znak', { method: 'POST', body: png, headers: { Origin: 'https://cizi.example' } })).stav, 403, 'cizi stranka znak nezmeni');
  await zalozka(p, 'obec');
  await Promise.all([p.waitForNavigation(), p.click('button[data-act=znak-vychozi]')]);
  ok(!fs.existsSync(nazvy.znakVlastni(dir)), 'vychozi znak jde vratit');
}

async function sProfilem() {
  console.log('Z58 data z verzi do 1.21');
  const zal = prazdna('disk', 'z58', 'Zálohy Ukázková'), stara = path.join(zal, 'Ukazkova-zaloha-2026-01-02_030405');
  fs.mkdirSync(stara);
  fs.writeFileSync(path.join(stara, 'obec.json'), JSON.stringify({ ...vychozi(), obec: { ...vychozi().obec, telefon: 'ZE STARE ZALOHY' } }));
  fs.mkdirSync(path.join(zal, 'Ukazkova-zaloha-2026-01-01_000000'));
  const dir = novaData('z58-stara', vychozi(), { 'webdeska.json': { kategorie: [] } });
  fs.writeFileSync(path.join(dir, 'zalohovani.json'), JSON.stringify({ slozka: zal, ponechat: 2, sifrovat: false, otiskDat: otiskSlozky(dir) }));
  await spustServer(dir);
  const p = await stranka();
  rovno(await p.evaluate(() => [db.obec.nazevLokal, db.obec.okres, db.obec.kraj, db.obec.druh, document.documentElement.dataset.barvy, db.poplatky.odpady.sazba, db.poplatky.psi.ozv, db.udalosti.length, barvaDokumentu(), nazevObceCely()]),
    ['Ukázkové', 'Vzorkov', 'Středočeský kraj', 'Obec', 'malina', 600, '3/2019', 1, '#c4161c', 'Obec Ukázková'], 'Ukazkova ma po aktualizaci dosavadni udaje, sazby i barvy');
  rovno(await znakStranky(p), otisk(fs.readFileSync(path.join(__dirname, 'profil', 'znak.png'))), 'a svuj znak bez jakehokoli nastavovani');
  ok(await p.evaluate(() => JSON.stringify(dosadObec(NAVODY)).includes('archivem Vzorkov') && programyDotaci().some(([k]) => k === 'fov')), 'pravni opora a dotace pro Vzorkovsko zustaly');
  rovno(JSON.parse((await pozadavek('/api/webdeska/stav')).text).url, 'https://www.obec-ukazkova.example', 'web nastaveny driv bez adresy vede dal na web Ukazkove');

  const vysledek = JSON.parse((await posli('/api/zaloha/proved', {})).text);
  ok(/^Obecni-agenda-zaloha-/.test(vysledek.nazev), 'nova zaloha ma obecny nazev', vysledek);
  rovno(fs.readdirSync(zal).sort(), ['Ukazkova-zaloha-2026-01-02_030405', vysledek.nazev].sort(), 'zalohy obou nazvu jsou jedna rada: maze se nejstarsi podle data, ne podle jmena');
  rovno((await posli('/api/zaloha/obnov', { nazev: path.basename(stara) })).stav, 200, 'zaloha ze starsi verze jde obnovit');
  rovno((await data()).obec.telefon, 'ZE STARE ZALOHY', 'a data z ni jsou na miste');
}

async function bezProfilu() {
  console.log('Z58 bez mistniho profilu');
  await spustServer(novaData('z58-bez', vychozi()), { AGENDA_PROFIL: '' });
  const p = await stranka();
  rovno(await p.evaluate(() => [PROFIL, db.obec.okres, db.udalosti.length, db.poplatky.odpady.sazba, db.poplatky.odpady.ozv, db.obec.platebniPortal.adresa, !!db.sablonyDokumentu.trideni, maWebDesku(), programyDotaci().some(([k]) => k === 'fov'), /@obecni-agenda\r?\n/.test(kalendarIcs(dnes(), plusDny(dnes(), 400)))]),
    [{}, '', 0, 0, '', '', false, false, false, true], 'tataz data bez profilu: nic se nepredvyplni a nic navic se nenabizi');
  rovno(await znakStranky(p), otisk(fs.readFileSync(path.join(REPO, 'public', 'znak-vychozi.png'))), 'znak je neutralni');
  rovno(p.chyby, [], 'a rozhrani bezi bez chyby');
  const n = require('child_process').execFileSync(process.execPath, ['-e', "const n = require('./nazvy'), p = require('./profil'); console.log(JSON.stringify([n.profilOkna('/x'), n.slozkaVyvoje('/x'), n.SOUBORY_RE, n.drivejsi(' data'), p.APP_ID]))"], { cwd: REPO, env: { ...process.env, AGENDA_PROFIL: '' } });
  rovno(JSON.parse(String(n).replace(/\\\\/g, '/')), ['/x/Obecní agenda', '/x/Obecni-agenda-vyvoj', 'Obecni-agenda', '', 'cz.obecni-agenda.aplikace'], 'nazvy slozek a oznaceni aplikace jsou jen obecne');
}

async function sdileni() {
  console.log('Z58 spolecna slozka zalozena starsi verzi');
  const koren = prazdna('disk', 'z58s'), disk = path.join(koren, 'Ukázková data'), inst = path.join(koren, 'Ukázková instalace');
  fs.mkdirSync(disk); fs.mkdirSync(inst);
  fs.writeFileSync(path.join(inst, 'Ukazkova-instalace-99.0.0.exe'), 'x');
  fs.writeFileSync(path.join(inst, 'Obecni-agenda-instalace-99.1.0.exe'), 'x');
  const env = (pocitac) => ({ AGENDA_POCITAC: pocitac, AGENDA_SDILENI_PRODLEVA: '60000', AGENDA_SDILENI_KONTROLA: '600000' });
  const nast = (dir, dalsi = {}) => fs.writeFileSync(path.join(dir, 'sdileni.json'), JSON.stringify({ slozka: disk, zapnuto: true, sifrovat: false, otiskDat: otiskSlozky(dir), ...dalsi }));
  const STARY = path.join(disk, 'Ukazkova-stav.json'), NOVY = path.join(disk, 'Obecni-agenda-stav.json');
  const stav = async () => JSON.parse((await posli('/api/sdileni/zkontrolovat', {})).text);

  // stav, jak ho zanechala verze 1.21: soubor s puvodnim jmenem a v nastaveni pocitace zaklad bez poznamenaneho jmena
  const a = novaData('z58-a', { ...vychozi(), obec: { ...vychozi().obec, telefon: 'Z KANCELARE' } });
  nast(a);
  await spustServer(a, env('KANCELAR'));
  await stav();
  ok(fs.existsSync(NOVY) && !fs.existsSync(STARY), 'nova spolecna slozka dostane obecny nazev souboru');
  fs.renameSync(NOVY, STARY);
  const n = cti(path.join(a, 'sdileni.json')); delete n.manifest;
  fs.writeFileSync(path.join(a, 'sdileni.json'), JSON.stringify(n));
  await spustServer(a, env('KANCELAR'));
  const s = await stav();
  rovno([s.stav, s.aktualizace?.soubor, s.instalaceNalezena], ['v-poradku', 'Obecni-agenda-instalace-99.1.0.exe', inst], 'po aktualizaci navaze na dosavadni stav a najde instalatory obou nazvu');
  const revize = cti(STARY).revize;
  const d = await data(); d.obec.telefon = 'PO AKTUALIZACI';
  await pozadavek('/api/data', { method: 'PUT', body: d });
  await stav();
  ok(cti(STARY).revize !== revize && !fs.existsSync(NOVY), 'zmena se zapise do puvodniho souboru, ktery cte i starsi verze; druhy soubor nevznikne');
  // soubor na Disku docasne chybi: pocitac, ktery sdilel ve starsi verzi, nesmi zalozit druhy pod novym jmenem
  fs.renameSync(STARY, STARY + '.x');
  const n2 = cti(path.join(a, 'sdileni.json')); delete n2.manifest; fs.writeFileSync(path.join(a, 'sdileni.json'), JSON.stringify(n2));
  await stav();
  ok(fs.existsSync(STARY) && !fs.existsSync(NOVY), 'ani kdyz soubor na Disku docasne chybi');
  fs.renameSync(STARY + '.x', STARY);

  for (const [popis, seed] of [['cerstva instalace nove verze', path.join(REPO, 'vychozi-data.json')], ['cerstva instalace verze 1.21', DATA_OBCE]]) {
    const b = novaData('z58-b');
    fs.copyFileSync(seed, path.join(b, 'obec.json'));
    nast(b);
    await spustServer(b, env('NOTEBOOK'));
    await posli('/api/sdileni/priprava', {});
    rovno([(await data()).obec.telefon, cti(path.join(b, 'sdileni.json')).manifest], ['PO AKTUALIZACI', 'Ukazkova-stav.json'], `${popis}: stav z Disku se nacte bez ptani`);
  }
}

async function okno() {
  console.log('Z58 profil okna a ikona');
  const domov = prazdna('t', 'z58-domov'), cfg = path.join(domov, '.config');
  rovno([nazvy.profilOkna(cfg), nazvy.slozkaVyvoje(domov)].map((c) => path.basename(c)), ['Obecní agenda', 'Obecni-agenda-vyvoj'], 'novy pocitac: slozky s obecnym nazvem');
  fs.mkdirSync(path.join(cfg, 'Ukázková'), { recursive: true }); fs.mkdirSync(path.join(domov, 'Ukazkova-vyvoj'));
  rovno(path.basename(nazvy.profilOkna(cfg)), 'Obecní agenda', 'prazdna slozka po odinstalovani se za profil nepovazuje');
  fs.writeFileSync(path.join(cfg, 'Ukázková', 'Local State'), '{}');
  rovno([nazvy.profilOkna(cfg), nazvy.slozkaVyvoje(domov)].map((c) => path.basename(c)), ['Ukázková', 'Ukazkova-vyvoj'], 'pocitac ze starsi verze: puvodni profil (klic k heslum) i vyvojova slozka');
  if (process.platform === 'linux') {
    // skutecny start bez --user-data-dir (spustOkno ho pridava): profil si musi urcit aplikace sama
    const dir = novaData('z58-okno');
    const app = await playwright()._electron.launch({ executablePath: programOkna(), args: ['.', '--no-sandbox'], cwd: REPO, timeout: 60000,
      env: { ...process.env, HOME: domov, XDG_CONFIG_HOME: cfg, AGENDA_SKRYTE: '1', AGENDA_PORT: String(PORT_OKNA), AGENDA_DATA: dir } });
    const win = await app.firstWindow();
    await win.waitForSelector('nav button');
    rovno([await app.evaluate(({ app: a }) => a.getPath('userData')), await win.title()], [path.join(cfg, 'Ukázková'), 'Ukázková – obecní agenda'], 'okno pouzije dosavadni profil');
    ok(!fs.existsSync(path.join(cfg, 'Obecní agenda')), 'a vedle nej nezalozi druhy');
    await app.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0].close(); });
    await skoncil(app);
  }
  rovno([nazvy.ikonaOkna(novaData('z58-i')), nazvy.ikonaOkna(prazdna('t', 'z58-i2'))].map((c) => path.relative(REPO, c)), [path.join('zkousky', 'profil', 'ikona.ico'), 'ikona.ico'], 'ikona okna: Ukazkova svoji, jina obec ikonu aplikace');
  const b = require('../electron-builder.config.js');
  rovno([b.appId, b.files.includes('nazvy.js'), b.files.includes('mistni/**/*')], ['cz.obec-ukazkova.pomocnik', true, true], 'instalator navazuje na predchozi instalaci (appId) a obsahuje nove soubory');
}

hlavni(async () => { await novaObec(); await sProfilem(); await bezProfilu(); await sdileni(); await okno(); });
