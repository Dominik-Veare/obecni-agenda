// prace na vice pocitacich: odkladani stavu do spolecne slozky, nacteni na druhem pocitaci, dvoji stav, nedostazeny Disk,
// sifrovani, verze aplikace a instalator, kopie dat na jinem miste, vyvojova verze, uklid dennich kopii
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { S, REPO, spustServer, zastavServer, novaData, vychozi, data, ok, rovno, stranka, zalozka, ulozeno, hlavni, pozadavek, cekej } = require('./spolecne');

const VERZE = require(path.join(REPO, 'package.json')).version;
const RYCHLE = { AGENDA_SDILENI_PRODLEVA: '250', AGENDA_SDILENI_KONTROLA: '700' };
const otiskSlozky = (dir) => crypto.createHash('sha256').update(process.platform === 'win32' ? path.resolve(dir).toLowerCase() : path.resolve(dir)).digest('hex').slice(0, 16);
const cti = (soubor) => JSON.parse(fs.readFileSync(soubor, 'utf8'));
const az = async (f, ms = 10000) => { const do_ = Date.now() + ms; for (;;) { let v; try { v = await f(); } catch (e) { v = false; } if (v) return v; if (Date.now() > do_) return false; await cekej(100); } };
const stavSdileni = async () => JSON.parse((await pozadavek('/api/sdileni/stav')).text);
const zkontroluj = async () => JSON.parse((await pozadavek('/api/sdileni/zkontrolovat', { method: 'POST', body: {} })).text);
const uloz = async (d) => pozadavek('/api/data', { method: 'PUT', body: JSON.stringify(d, null, 2) });

hlavni(async () => {
  console.log('Z14 prace na vice pocitacich (spolecna slozka)');
  const disk = path.join(S, 'disk', 'z14', 'Obecní agenda data');
  fs.rmSync(path.dirname(disk), { recursive: true, force: true });
  const manifest = () => cti(path.join(disk, 'Obecni-agenda-stav.json'));
  const bloby = () => (fs.existsSync(path.join(disk, 'prilohy')) ? fs.readdirSync(path.join(disk, 'prilohy')).flatMap((s) => fs.readdirSync(path.join(disk, 'prilohy', s))) : []);
  const A = novaData('z14a', vychozi(), { 'prilohy/dok1/smlouva.txt': 'obsah prilohy A' });
  const B = novaData('z14b');   // cerstva instalace: vychozi data si zalozi sluzba sama
  const pocitac = (jmeno, dalsi = {}) => ({ ...RYCHLE, AGENDA_POCITAC: jmeno, ...dalsi });

  // ---------- pocitac A: zapnuti, prvni odeslani, prubezne odkladani ----------
  await spustServer(A, pocitac('KANCELAR'));
  let p = await stranka();
  rovno((await stavSdileni()).stav, 'vypnuto', 'bez nastaveni je sdileni vypnute');
  ok(!fs.existsSync(disk), 'dokud neni sdileni zapnute, do spolecne slozky se nic nezapise');
  await zalozka(p, 'obec');
  await p.waitForSelector('#sdil-slozka');
  const hlaska = (vzor) => p.waitForFunction((v) => [...document.querySelectorAll('#karta-sdileni p.hlaska')].some((x) => new RegExp(v).test(x.textContent)), vzor.source, { timeout: 15000 });
  await p.fill('#sdil-slozka', 'relativni/cesta');
  await p.click('button[data-act=sdil-ulozit][data-zap="1"]');
  await hlaska(/Zadejte celou cestu/);
  ok(true, 'relativni cesta ke spolecne slozce se odmitne');
  await p.fill('#sdil-slozka', path.join(A, 'uvnitr'));
  await p.click('button[data-act=sdil-ulozit][data-zap="1"]');
  await hlaska(/nesmí být ve složce aplikace/);
  ok(true, 'spolecna slozka uvnitr slozky aplikace se odmitne');
  await p.fill('#sdil-slozka', disk);
  await p.click('button[data-act=sdil-ulozit][data-zap="1"]');
  await hlaska(/Pro šifrování zadejte heslo/);
  ok(true, 'sifrovani je predvolene a bez hesla se sdileni nezapne');
  await p.uncheck('#sdil-sifrovat');
  await p.click('button[data-act=sdil-ulozit][data-zap="1"]');
  await hlaska(/stav z tohoto počítače je na Disku/);
  let m = manifest();
  rovno([m.pocitac, m.verze, m.sifrovano, m.predchozi], ['KANCELAR', VERZE, false, ''], 'prvni revize na Disku nese pocitac, verzi aplikace a nema predchudce');
  ok(fs.existsSync(path.join(disk, 'stavy', m.soubor)), 'soubor se stavem revize je na Disku');
  rovno(bloby().length, 1, 'priloha je ve spolecne slozce jednou');
  rovno(fs.readFileSync(path.join(disk, 'prilohy', bloby()[0].slice(0, 2), bloby()[0]), 'utf8'), 'obsah prilohy A', 'nesifrovana priloha je citelna');
  ok(await p.evaluate(() => /Disk: dnes \d+:\d\d/.test(document.querySelector('#stav-disku').textContent)), 'vlevo dole je cas posledniho odeslani na Disk');
  ok(await p.evaluate(() => document.querySelector('#karta-sdileni').innerText.includes('KANCELAR')), 'karta ukazuje, ktery pocitac zapsal stav na Disku');

  const prvni = m.revize;
  await p.fill('input[data-path="obec.telefon"]', 'A1');
  await ulozeno(p);
  ok(await az(() => manifest().revize !== prvni), 'zmena dat se sama odlozi na Disk jako nova revize');
  m = manifest();
  rovno([m.predchozi, m.historie.length, m.historie[0].revize], [prvni, 1, prvni], 'nova revize zna predchozi a drzi ji v historii');
  // nova priloha a smazani prilohy
  await pozadavek('/api/priloha?z=dok2&n=druha.txt', { method: 'POST', body: 'obsah druhe prilohy' });
  ok(await az(() => bloby().length === 2), 'nova priloha se odlozi na Disk');
  // revize se po nahrani prilohy zapisuje az po souborech: pockat, az se ustali
  let predKontrolou = manifest().revize;
  for (let i = 0; i < 20; i++) { await cekej(500); const ted = manifest().revize; if (ted === predKontrolou) break; predKontrolou = ted; }
  await zkontroluj(); await cekej(1200);
  rovno(manifest().revize, predKontrolou, 'bez zmeny dat se nova revize nezapisuje');
  ok(fs.existsSync(path.join(disk, 'otevreno', 'KANCELAR.json')), 'pocitac se ve spolecne slozce ohlasil jako otevreny');
  await zastavServer();

  // ---------- pocitac B: cerstva instalace si stav nacte sama ----------
  await spustServer(B, pocitac('NOTEBOOK'));
  p = await stranka();
  await zalozka(p, 'obec');
  await p.waitForSelector('#sdil-slozka');
  await p.fill('#sdil-slozka', disk);
  await p.uncheck('#sdil-sifrovat');
  await Promise.all([p.waitForEvent('load'), p.click('button[data-act=sdil-ulozit][data-zap="1"]')]);
  await p.waitForSelector('nav button');
  rovno((await data()).obec.telefon, 'A1', 'cerstva instalace si po zapnuti nacte stav z Disku bez ptani');
  rovno(fs.readFileSync(path.join(B, 'prilohy', 'dok1', 'smlouva.txt'), 'utf8'), 'obsah prilohy A', 'prilohy jsou na druhem pocitaci');
  rovno(fs.readFileSync(path.join(B, 'prilohy', 'dok2', 'druha.txt'), 'utf8'), 'obsah druhe prilohy', 'i priloha pridana pozdeji');
  const odlozeneB = fs.readdirSync(path.join(B, 'zalohy')).filter((n) => n.startsWith('pred-nactenim-'));
  rovno(odlozeneB.length, 1, 'stav pred nactenim je odlozen v data/zalohy');
  await p.waitForFunction(() => document.querySelector('#oznameni').innerText.includes('Načten stav z Disku: KANCELAR'), null, { timeout: 8000 });
  ok(true, 'po nacteni aplikace oznami, odkud stav je');
  ok(await p.evaluate(() => document.querySelector('#oznameni').innerText.includes('otevřená i na počítači KANCELAR')), 'upozorni, ze druhy pocitac se neodhlasil (mozna je aplikace otevrena i tam)');
  rovno(manifest().pocitac, 'KANCELAR', 'nacteni samo nic na Disk nezapise');
  // B pracuje dal
  await zalozka(p, 'obec');
  await p.fill('input[data-path="obec.telefon"]', 'B1');
  await ulozeno(p);
  ok(await az(() => manifest().pocitac === 'NOTEBOOK'), 'zmena z druheho pocitace se odlozi na Disk');
  await pozadavek('/api/priloha?z=dok1&n=smlouva.txt', { method: 'DELETE' });
  await pozadavek('/api/priloha?z=dok3&n=treti.txt', { method: 'POST', body: 'obsah treti prilohy' });
  ok(await az(() => bloby().length === 3), 'treti priloha je na Disku');
  await az(async () => (await zkontroluj()).stav === 'v-poradku' && !(await stavSdileni()).odeslano);
  const revizeB = manifest().revize;
  await zastavServer();

  // ---------- zpet na A: novejsi stav se nacte pri spusteni ----------
  await spustServer(A, pocitac('KANCELAR'));
  p = await stranka();
  rovno((await data()).obec.telefon, 'B1', 'prvni pocitac si pri spusteni nacte novejsi stav z druheho');
  ok(!fs.existsSync(path.join(A, 'prilohy', 'dok1', 'smlouva.txt')), 'priloha smazana na druhem pocitaci tu uz neni');
  ok(fs.existsSync(path.join(A, 'prilohy', 'dok3', 'treti.txt')), 'priloha pridana na druhem pocitaci tu je');
  const odlozeneA = fs.readdirSync(path.join(A, 'zalohy')).filter((n) => n.startsWith('pred-nactenim-'));
  rovno(odlozeneA.length, 1, 'puvodni stav prvniho pocitace je odlozen');
  rovno(cti(path.join(A, 'zalohy', odlozeneA[0], 'obec.json')).obec.telefon, 'A1', 'v odlozenem stavu jsou puvodni data');
  rovno(fs.readFileSync(path.join(A, 'zalohy', odlozeneA[0], 'prilohy', 'dok1', 'smlouva.txt'), 'utf8'), 'obsah prilohy A', 'a puvodni priloha');
  rovno(manifest().revize, revizeB, 'nacteni nezapsalo novou revizi');
  await p.waitForFunction(() => document.querySelector('#oznameni').innerText.includes('Načten stav z Disku: NOTEBOOK'), null, { timeout: 8000 });
  ok(true, 'oznameni o nactenem stavu z druheho pocitace');

  // ---------- novejsi stav dorazi za behu aplikace: nacte se bez ptani, kdyz tu nejsou zmeny ----------
  // druhy pocitac napodobi stejna cast aplikace spustena primo ve zkousce
  process.env.AGENDA_POCITAC = 'NOTEBOOK';
  const sdileni = require(path.join(REPO, 'sdileni.js'));
  const druhy = (dir, heslo = () => null) => sdileni.init({ data: dir, verze: VERZE, otiskDat: cti(path.join(dir, 'sdileni.json')).otiskDat, seed: path.join(REPO, 'vychozi-data.json'), heslo });
  const zmenNaB = async (telefon) => {
    druhy(B);
    await sdileni.priprav();
    const d = cti(path.join(B, 'obec.json')); d.obec.telefon = telefon;
    fs.writeFileSync(path.join(B, 'obec.json'), JSON.stringify(d, null, 2));
    return sdileni.zkontroluj();
  };
  rovno((await zmenNaB('B2')).stav, 'v-poradku', 'druhy pocitac odeslal dalsi zmenu');
  await Promise.all([p.waitForEvent('load'), p.evaluate(() => { sdilKontrola(true); })]);
  await p.waitForSelector('nav button');
  rovno((await data()).obec.telefon, 'B2', 'za behu aplikace se novejsi stav nacte sam');

  // ---------- dvoji stav: zmena tady i na Disku ----------
  await zastavServer();
  await zmenNaB('B3');
  const dA = cti(path.join(A, 'obec.json')); dA.obec.telefon = 'A-OFFLINE';
  fs.writeFileSync(path.join(A, 'obec.json'), JSON.stringify(dA, null, 2));   // prace bez spojeni s Diskem
  await spustServer(A, pocitac('KANCELAR'));
  p = await stranka();
  rovno((await stavSdileni()).stav, 'konflikt', 'zmena na obou stranach je dvoji stav');
  rovno((await data()).obec.telefon, 'A-OFFLINE', 'pri dvojim stavu se mistni data sama neprepisou');
  rovno(cti(path.join(disk, 'Obecni-agenda-stav.json')).pocitac, 'NOTEBOOK', 'ani stav na Disku se neprepise');
  await p.waitForFunction(() => document.querySelector('#oznameni').innerText.includes('Dvojí stav dat'), null, { timeout: 8000 });
  ok(await p.evaluate(() => document.querySelectorAll('#oznameni button[data-act=sdil-rozhodnout]').length === 2), 'hlaseni nabizi obe moznosti');
  await zalozka(p, 'prehled');
  ok(await p.evaluate(() => document.querySelector('#app').innerText.includes('Dvojí stav dat na Disku')), 'dvoji stav je i na Prehledu');
  // zmena pri dvojim stavu se dal uklada jen mistne
  const predZmenou = manifest().revize;
  await zalozka(p, 'obec');
  await p.fill('input[data-path="obec.telefon"]', 'A-OFFLINE-2');
  await ulozeno(p);
  await cekej(1500);
  rovno(manifest().revize, predZmenou, 'dokud uzivatel nerozhodne, na Disk se nic neodesila');
  // rozhodnuti: plati stav z Disku
  p.prijmout = false;
  await p.click('#oznameni button[data-act=sdil-rozhodnout][data-co=disk]');
  await cekej(600);
  rovno((await data()).obec.telefon, 'A-OFFLINE-2', 'odmitnute potvrzeni nic nezmeni');
  p.prijmout = true;
  await Promise.all([p.waitForEvent('load'), p.click('#oznameni button[data-act=sdil-rozhodnout][data-co=disk]')]);
  await p.waitForSelector('nav button');
  rovno((await data()).obec.telefon, 'B3', 'po rozhodnuti pro Disk plati stav z Disku');
  const posledniOdlozeny = fs.readdirSync(path.join(A, 'zalohy')).filter((n) => n.startsWith('pred-nactenim-')).sort().pop();
  rovno(cti(path.join(A, 'zalohy', posledniOdlozeny, 'obec.json')).obec.telefon, 'A-OFFLINE-2', 'zavrzeny mistni stav je odlozen vcetne posledni zmeny');
  rovno((await stavSdileni()).stav, 'v-poradku', 'po rozhodnuti je stav v poradku');

  // rozhodnuti: plati stav z tohoto pocitace
  await zastavServer();
  await zmenNaB('B4');
  const dA2 = cti(path.join(A, 'obec.json')); dA2.obec.telefon = 'A-PLATI';
  fs.writeFileSync(path.join(A, 'obec.json'), JSON.stringify(dA2, null, 2));
  await spustServer(A, pocitac('KANCELAR'));
  p = await stranka();
  await p.waitForFunction(() => document.querySelector('#oznameni').innerText.includes('Dvojí stav dat'), null, { timeout: 8000 });
  const revizeB4 = manifest().revize;
  await p.click('#oznameni button[data-act=sdil-rozhodnout][data-co=pocitac]');
  ok(await az(() => manifest().pocitac === 'KANCELAR'), 'po rozhodnuti pro tento pocitac se jeho stav odesle na Disk');
  rovno((await data()).obec.telefon, 'A-PLATI', 'mistni data zustala');
  rovno(manifest().historie[0].revize, revizeB4, 'stav z druheho pocitace zustava v historii spolecne slozky');
  ok(fs.existsSync(path.join(disk, 'stavy', manifest().historie[0].soubor)), 'a jeho soubor na Disku zustal');
  await p.waitForFunction(() => !document.querySelector('#oznameni').innerText.includes('Dvojí stav dat'), null, { timeout: 8000 });
  ok(true, 'hlaseni o dvojim stavu zmizi');

  // ---------- Disk jeste nestahl vsechno: nic se nemeni, dokud neni revize cela ----------
  await zastavServer();
  druhy(B); await sdileni.priprav();
  fs.mkdirSync(path.join(B, 'prilohy', 'dok9'), { recursive: true });
  fs.writeFileSync(path.join(B, 'prilohy', 'dok9', 'velka.txt'), 'velka priloha, ktera se jeste stahuje');
  const dB = cti(path.join(B, 'obec.json')); dB.obec.telefon = 'B5';
  fs.writeFileSync(path.join(B, 'obec.json'), JSON.stringify(dB, null, 2));
  rovno((await sdileni.zkontroluj()).stav, 'v-poradku', 'druhy pocitac odeslal stav s novou prilohou');
  const novyBlob = bloby().find((b) => fs.readFileSync(path.join(disk, 'prilohy', b.slice(0, 2), b), 'utf8').startsWith('velka priloha'));
  const cestaBlobu = path.join(disk, 'prilohy', novyBlob.slice(0, 2), novyBlob);
  fs.renameSync(cestaBlobu, cestaBlobu + '.jeste-ne');
  await spustServer(A, pocitac('KANCELAR'));
  p = await stranka();
  // prvni kontrola spolecne slozky bezi po spusteni sluzby na pozadi
  await az(async () => (await stavSdileni()).stav === 'neuplne');
  rovno((await stavSdileni()).stav, 'neuplne', 'chybejici priloha: stav se oznaci jako nestazeny cely');
  rovno((await data()).obec.telefon, 'A-PLATI', 'mistni data se pri nedostazenem stavu nezmeni');
  ok(!fs.existsSync(path.join(A, 'prilohy', 'dok9')), 'a nezacnou se menit ani prilohy');
  await p.waitForFunction(() => /ještě se na tento počítač nestáhl celý/.test(document.querySelector('#oznameni').innerText), null, { timeout: 8000 });
  ok(true, 'aplikace rekne, ze ceka na Disk');
  fs.renameSync(cestaBlobu + '.jeste-ne', cestaBlobu);
  await Promise.all([p.waitForEvent('load'), p.evaluate(() => { sdilKontrola(true); })]);
  await p.waitForSelector('nav button');
  rovno((await data()).obec.telefon, 'B5', 'jakmile je revize cela, nacte se');
  rovno(fs.readFileSync(path.join(A, 'prilohy', 'dok9', 'velka.txt'), 'utf8'), 'velka priloha, ktera se jeste stahuje', 'vcetne prilohy');
  // poskozeny soubor se stavem (jiny otisk) se take nenacte
  await zastavServer();
  await zmenNaB('B6');
  const souborStavu = path.join(disk, 'stavy', manifest().soubor);
  const celyStav = fs.readFileSync(souborStavu);
  fs.writeFileSync(souborStavu, celyStav.subarray(0, celyStav.length - 20));
  await spustServer(A, pocitac('KANCELAR'));
  rovno(JSON.parse((await pozadavek('/api/sdileni/priprava', { method: 'POST', body: {} })).text).stav, 'neuplne', 'neuplny soubor se stavem se nenacte');
  rovno((await data()).obec.telefon, 'B5', 'data zustala');
  fs.writeFileSync(souborStavu, celyStav);
  rovno(JSON.parse((await pozadavek('/api/sdileni/priprava', { method: 'POST', body: {} })).text).stav, 'v-poradku', 'po dostazeni se stav nacte');
  rovno((await data()).obec.telefon, 'B6', 'a data jsou z druheho pocitace');

  // ---------- verze aplikace a instalator ----------
  await zastavServer();
  const mv = manifest(); mv.verze = '99.0.0';
  fs.writeFileSync(path.join(disk, 'Obecni-agenda-stav.json'), JSON.stringify(mv, null, 2));
  const instalace = path.join(path.dirname(disk), 'Ukázková instalace');
  fs.mkdirSync(instalace, { recursive: true });
  for (const n of ['Ukazkova-instalace-1.0.0.exe', 'Ukazkova-instalace-99.1.0.exe', 'Ukazkova-instalace-99.0.5.exe', 'neco-jineho-100.0.0.exe']) fs.writeFileSync(path.join(instalace, n), 'x');
  await spustServer(A, pocitac('KANCELAR'));
  p = await stranka();
  let s = await stavSdileni();
  rovno([s.novejsiVerzeDat, s.aktualizace && s.aktualizace.verze, s.aktualizace && s.aktualizace.lzeSpustit], ['99.0.0', '99.1.0', false], 'sluzba pozna novejsi verzi dat i nejnovejsi instalator ve slozce vedle spolecne slozky');
  await p.waitForFunction(() => /Tento počítač má starší verzi aplikace/.test(document.querySelector('#oznameni').innerText), null, { timeout: 8000 });
  ok(await p.evaluate(() => document.querySelector('#oznameni').innerText.includes('99.0.0') && document.querySelector('#oznameni').innerText.includes('Instalátor verze 99.1.0')), 'hlaseni uvadi verzi dat i dostupny instalator');
  ok(await p.evaluate(() => !document.querySelector('#oznameni button[data-act=sdil-aktualizovat]')), 'kopie z uloziste kodu instalator nespousti');
  rovno((await pozadavek('/api/sdileni/aktualizovat', { method: 'POST', body: {} })).stav, 400, 'a sluzba spusteni instalatoru odmitne');
  await zastavServer();
  await spustServer(A, pocitac('KANCELAR', { AGENDA_INSTALOVANA: '1' }));
  p = await stranka();
  await p.waitForSelector('#oznameni button[data-act=sdil-aktualizovat]', { timeout: 8000 });
  ok(/Nainstalovat verzi 99\.1\.0/.test(await p.textContent('#oznameni button[data-act=sdil-aktualizovat]')), 'nainstalovana aplikace nabidne instalaci novejsi verze');
  // stav ze starsi verze na druhem pocitaci
  await zastavServer();
  const ms = manifest(); ms.verze = '0.9.0'; ms.pocitac = 'NOTEBOOK';
  fs.writeFileSync(path.join(disk, 'Obecni-agenda-stav.json'), JSON.stringify(ms, null, 2));
  fs.rmSync(instalace, { recursive: true, force: true });
  await spustServer(A, pocitac('KANCELAR'));
  s = await zkontroluj();
  rovno([s.novejsiVerzeDat, s.starsiVerzeJinde && s.starsiVerzeJinde.verze, s.aktualizace], ['', '0.9.0', null], 'starsi verze na druhem pocitaci se pozna, novejsi instalator neni');
  // novejsi format spolecne slozky se necte ani neprepisuje
  await zastavServer();
  const mf = manifest(); mf.format = 2; mf.revize = 'zzzzzzzz-novy'; mf.pocitac = 'NOTEBOOK';
  fs.writeFileSync(path.join(disk, 'Obecni-agenda-stav.json'), JSON.stringify(mf, null, 2));
  await spustServer(A, pocitac('KANCELAR'));
  rovno((await zkontroluj()).stav, 'novy-format', 'stav v novejsim formatu se nenacte');
  const d7 = await data(); d7.obec.telefon = 'A7'; await uloz(d7); await cekej(1200);
  rovno(manifest().revize, 'zzzzzzzz-novy', 'a starsi aplikace ho neprepise');
  await zastavServer();

  // ---------- kopie dat na jinem miste nesmi sama zapisovat do spolecne slozky ----------
  mf.format = 1; mf.revize = cti(path.join(A, 'sdileni.json')).zaklad;
  fs.writeFileSync(path.join(disk, 'Obecni-agenda-stav.json'), JSON.stringify(mf, null, 2));
  const kopie = path.join(S, 't', 'z14kopie');
  fs.rmSync(kopie, { recursive: true, force: true });
  fs.cpSync(A, kopie, { recursive: true });
  await spustServer(kopie, pocitac('KANCELAR'));
  rovno((await zkontroluj()).stav, 'jina-slozka', 'zkopirovana slozka dat ma sdileni pozastavene');
  const dk = await data(); dk.obec.telefon = 'KOPIE'; await uloz(dk); await cekej(1200);
  rovno(manifest().revize, mf.revize, 'zmena v kopii se na Disk neodesle');
  p = await stranka();
  ok(await p.evaluate(() => document.querySelector('#app').innerText.includes('Sdílení s Diskem je pozastavené')), 'Prehled v kopii upozorni na pozastavene sdileni');
  await zastavServer();
  // vyvojova verze nesdili nikdy
  await spustServer(A, pocitac('KANCELAR', { AGENDA_VYVOJ: '1' }));
  rovno((await zkontroluj()).stav, 'vypnuto', 'vyvojova verze ma sdileni vypnute, i kdyz je v datech nastavene');
  const dv = await data(); dv.obec.telefon = 'VYVOJ'; await uloz(dv); await cekej(1200);
  rovno(manifest().revize, mf.revize, 'vyvojova verze na Disk nic neodesle');
  rovno((await pozadavek('/api/sdileni/nastav', { method: 'POST', body: { slozka: disk, zapnuto: true } })).stav, 502, 've vyvojove verzi sdileni nejde zapnout');
  await zastavServer();

  // ---------- sifrovani ----------
  const disk2 = path.join(S, 'disk', 'z14', 'Sifrovana');
  const manifest2 = () => cti(path.join(disk2, 'Obecni-agenda-stav.json'));
  const C = novaData('z14c', { ...vychozi(), obec: { ...vychozi().obec, telefon: 'TAJNY-TELEFON' } }, { 'prilohy/dok1/tajne.txt': 'TAJNY OBSAH PRILOHY' });
  await spustServer(C, pocitac('KANCELAR'));
  let r = await pozadavek('/api/sdileni/nastav', { method: 'POST', body: { slozka: disk2, zapnuto: true, sifrovat: true, heslo: 'kratke' } });
  rovno(r.stav, 502, 'kratke heslo se odmitne');
  r = await pozadavek('/api/sdileni/nastav', { method: 'POST', body: { slozka: disk2, zapnuto: true, sifrovat: true, heslo: 'spravne heslo 123' } });
  rovno(JSON.parse(r.text).stav, 'v-poradku', 'sifrovane sdileni je zapnute');
  rovno(manifest2().sifrovano, true, 'revize je oznacena jako sifrovana');
  const vse = [];
  const projdi = (dir) => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const x = path.join(dir, e.name); if (e.isDirectory()) projdi(x); else vse.push(x); } };
  projdi(disk2);
  ok(vse.length >= 3 && !vse.some((x) => { const b = fs.readFileSync(x); return b.includes('TAJNY-TELEFON') || b.includes('TAJNY OBSAH') || b.includes('zastupitele'); }), 've spolecne slozce neni citelny obsah dat ani priloh');
  ok(!vse.some((x) => /tajne|dok1/.test(x)), 'ani nazvy priloh');
  ok(!JSON.stringify(manifest2()).includes('heslo'), 'heslo ve spolecne slozce neni');
  await zastavServer();
  const D = novaData('z14d');
  await spustServer(D, pocitac('NOTEBOOK'));
  r = JSON.parse((await pozadavek('/api/sdileni/nastav', { method: 'POST', body: { slozka: disk2, zapnuto: true, sifrovat: false } })).text);
  rovno(r.stav, 'novejsi', 'druhy pocitac vidi stav na Disku');
  r = JSON.parse((await pozadavek('/api/sdileni/priprava', { method: 'POST', body: {} })).text);
  rovno([r.stav, !!r.spatne], ['chybi-heslo', false], 'bez hesla se sifrovany stav nenacte');
  r = JSON.parse((await pozadavek('/api/sdileni/heslo', { method: 'POST', body: { heslo: 'jine heslo 456789' } })).text);
  r = JSON.parse((await pozadavek('/api/sdileni/priprava', { method: 'POST', body: {} })).text);
  rovno([r.stav, !!r.spatne], ['chybi-heslo', true], 'spatne heslo se pozna');
  rovno((await data()).obec.telefon, vychozi().obec.telefon, 'data se pri spatnem hesle nezmenila');
  p = await stranka();
  await p.waitForFunction(() => /Heslo v tomto počítači nesouhlasí/.test(document.querySelector('#oznameni').innerText), null, { timeout: 8000 });
  await p.click('#oznameni button[data-act=sdil-otevrit]');
  await p.waitForSelector('#sdil-heslo');
  await p.fill('#sdil-heslo', 'spravne heslo 123'); await p.fill('#sdil-heslo2', 'spravne heslo 12');
  await p.click('button[data-act=sdil-ulozit][data-zap="1"]');
  await p.waitForFunction(() => [...document.querySelectorAll('#karta-sdileni p.hlaska')].some((x) => /Hesla se neshodují/.test(x.textContent)), null, { timeout: 8000 });
  ok(true, 'neshodna hesla se odmitnou');
  await p.fill('#sdil-heslo', 'spravne heslo 123'); await p.fill('#sdil-heslo2', 'spravne heslo 123');
  await Promise.all([p.waitForEvent('load'), p.click('button[data-act=sdil-ulozit][data-zap="1"]')]);
  await p.waitForSelector('nav button');
  rovno((await data()).obec.telefon, 'TAJNY-TELEFON', 'se spravnym heslem se sifrovany stav nacte');
  rovno(fs.readFileSync(path.join(D, 'prilohy', 'dok1', 'tajne.txt'), 'utf8'), 'TAJNY OBSAH PRILOHY', 'vcetne prilohy');
  // zmena na druhem pocitaci se do sifrovane slozky odesle zase sifrovane
  const dD = await data(); dD.obec.telefon = 'TAJNY-TELEFON-2'; await uloz(dD);
  ok(await az(() => manifest2().pocitac === 'NOTEBOOK', 30000), 'druhy pocitac odeslal zmenu do sifrovane slozky');
  rovno(manifest2().sifrovano, true, 'a odeslal ji sifrovane');
  ok(!fs.readFileSync(path.join(disk2, 'stavy', manifest2().soubor)).includes('TAJNY-TELEFON-2'), 'obsah zustava necitelny');
  ok(!fs.readdirSync(D).some((n) => n.startsWith('sdileni-tmp')), 'docasna slozka po nacteni nezustala');
  // vypnuti: data zustanou, odesilani prestane
  await p.reload(); await p.waitForSelector('nav button');   // data mezitim zmenila zkouska mimo okno
  await zalozka(p, 'obec');
  await p.click('button[data-act=sdil-ulozit][data-zap="0"]');
  await p.waitForFunction(() => [...document.querySelectorAll('#karta-sdileni p.hlaska')].some((x) => /Sdílení je vypnuté/.test(x.textContent)), null, { timeout: 8000 });
  const predVypnutim = manifest2().revize;
  await p.fill('input[data-path="obec.telefon"]', 'PO VYPNUTI');
  await ulozeno(p); await cekej(1200);
  rovno(manifest2().revize, predVypnutim, 'po vypnuti sdileni se na Disk nic neodesila');
  ok(!fs.existsSync(path.join(disk2, 'otevreno', 'NOTEBOOK.json')), 'pocitac se pri vypnuti odhlasil');
  rovno(p.chyby, [], 'bez chyb v konzoli');
  await zastavServer();

  // ---------- uklid dennich kopii ----------
  const dny = [];
  const den = new Date(); den.setHours(12, 0, 0, 0);
  for (let i = 1; i <= 1000; i += 3) { const x = new Date(den); x.setDate(x.getDate() - i); dny.push(`${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`); }
  const soubory = Object.fromEntries(dny.map((x) => [`zalohy/obec-${x}.json`, vychozi()]));
  for (let i = 1; i <= 13; i++) soubory[`zalohy/pred-nactenim-2026-01-${String(i).padStart(2, '0')}_120000/obec.json`] = vychozi();
  soubory['zalohy/pred-obnovou-2025-01-01_120000/obec.json'] = vychozi();
  soubory['zalohy/poskozeny-2025-01-01_120000.json'] = 'x';
  const U = novaData('z14u', vychozi(), soubory);
  await spustServer(U);
  const zbyle = fs.readdirSync(path.join(U, 'zalohy')).filter((n) => /^obec-/.test(n)).map((n) => n.slice(5, 15)).sort().reverse();
  rovno(zbyle.slice(0, 30), dny.slice(0, 30), 'poslednich 30 dennich kopii zustava vsech');
  const starsi = zbyle.slice(30);
  const mesice = starsi.map((x) => x.slice(0, 7));
  ok(starsi.length > 5 && starsi.length < dny.length - 30, 'ze starsich kopii se cast smazala', `${starsi.length} z ${dny.length - 30}`);
  const hranice = `${den.getFullYear() - 2}-${String(den.getMonth() + 1).padStart(2, '0')}`;
  const doDvouLet = starsi.filter((x) => x.slice(0, 7) >= hranice), davne = starsi.filter((x) => x.slice(0, 7) < hranice);
  rovno(new Set(doDvouLet.map((x) => x.slice(0, 7))).size, doDvouLet.length, 'do dvou let zustava jedna kopie za mesic');
  ok(doDvouLet.every((x) => x === dny.filter((y) => y.slice(0, 7) === x.slice(0, 7)).sort()[0] || dny.slice(0, 30).some((y) => y.slice(0, 7) === x.slice(0, 7))), 'a je to prvni kopie v mesici');
  rovno(new Set(davne.map((x) => x.slice(0, 4))).size, davne.length, 'ze starsich nez dva roky zustava jedna kopie za rok');
  ok(mesice.length > 0 && davne.length >= 1, 'nejstarsi kopie nezmizely uplne');
  rovno(fs.readdirSync(path.join(U, 'zalohy')).filter((n) => n.startsWith('pred-nactenim-')).length, 10, 'stavu odlozenych pred nactenim zustava poslednich 10');
  ok(fs.existsSync(path.join(U, 'zalohy', 'pred-nactenim-2026-01-13_120000')) && !fs.existsSync(path.join(U, 'zalohy', 'pred-nactenim-2026-01-01_120000')), 'a jsou to ty nejnovejsi');
  ok(fs.existsSync(path.join(U, 'zalohy', 'pred-obnovou-2025-01-01_120000')) && fs.existsSync(path.join(U, 'zalohy', 'poskozeny-2025-01-01_120000.json')), 'stav pred obnovou ani odlozeny poskozeny soubor se nemazou');
  p = await stranka();
  await zalozka(p, 'obec');
  await p.waitForSelector('#denni-kopie');
  ok((await p.textContent('#denni-kopie')).includes(`teď jich má ${zbyle.length} `), 'zalozka Obec ukazuje pocet dennich kopii');
  await zastavServer();
  // dokud jsou v datech poskozene znaky, kopie se nemazou (oprava z nich bere puvodni zneni)
  const vadna = vychozi(); vadna.obec.adresa = 'Ukázkov� 15';
  const V = novaData('z14v', vadna, Object.fromEntries(dny.slice(0, 60).map((x) => [`zalohy/obec-${x}.json`, vychozi()])));
  await spustServer(V);
  rovno(fs.readdirSync(path.join(V, 'zalohy')).filter((n) => /^obec-/.test(n)).length, 60, 's poskozenymi znaky v datech se denni kopie nemazou');
});
