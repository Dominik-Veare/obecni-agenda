// zalohy: rucni zaloha, obnova (i s rozepsanou zmenou), sifrovana zaloha, spatne heslo, oddeleni vyvojove verze
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { S, REPO, spustServer, novaData, vychozi, data, ok, rovno, stranka, zalozka, ulozeno, hlavni, pozadavek, cekej } = require('./spolecne');
hlavni(async () => {
  console.log('Z5 zalohy a obnova');
  const dir = novaData('z5', vychozi(), { 'prilohy/dok1/smlouva.txt': 'obsah prilohy' });
  const cil = path.join(S, 'zal', 'z5');
  fs.rmSync(cil, { recursive: true, force: true });
  await spustServer(dir);
  let p = await stranka();
  const vypis = () => fs.readdirSync(cil).sort();
  const zalohy = () => vypis().filter((n) => /^Obecni-agenda-(vyvoj-)?zaloha-/.test(n));
  const hlaska = async (vzor) => { await p.waitForFunction((v) => [...document.querySelectorAll('p.hlaska')].some((x) => new RegExp(v).test(x.textContent)), vzor.source, { timeout: 15000 }); };

  await p.waitForFunction(() => document.querySelector('#app').innerText.includes('Zálohování není nastavené'), null, { timeout: 5000 });
  ok(true, 'Prehled: upozorneni, ze zalohovani neni nastavene');
  await p.click('a[data-act=zal-otevrit]');
  // slozka uvnitr aplikace se odmitne
  await p.fill('#zal-slozka', path.join(dir, 'zalohy-uvnitr'));
  await p.click('button[data-act=zal-ted]');
  await hlaska(/Záloha nesmí být ve složce aplikace/);
  ok(true, 'slozka uvnitr slozky aplikace se odmitne');
  await p.fill('#zal-slozka', 'relativni/cesta');
  await p.click('button[data-act=zal-ted]');
  await hlaska(/Zadejte celou cestu/);
  ok(true, 'relativni cesta se odmitne');

  // --- obycejna zaloha
  ok(await p.isChecked('input[data-act-change=zal-sifrovat]'), 'nove zalohovani ma sifrovani predem zapnute');
  await p.uncheck('input[data-act-change=zal-sifrovat]');
  await p.fill('#zal-slozka', cil);
  await p.click('button[data-act=zal-ted]');
  await hlaska(/Záloha hotova: \d+ soubor(y|ů)?[,.]/);
  rovno(zalohy().length, 1, 've slozce je jedna zaloha');
  const prvni = zalohy()[0];
  ok(/^Obecni-agenda-zaloha-\d{4}-\d{2}-\d{2}_\d{6}$/.test(prvni), 'zaloha ostrych dat ma bezny nazev', prvni);
  rovno(fs.readdirSync(path.join(cil, prvni)).sort(), ['O-zaloze.txt', 'obec.json', 'prilohy'], 'zaloha obsahuje data, prilohy a popis');
  rovno(fs.readFileSync(path.join(cil, prvni, 'prilohy', 'dok1', 'smlouva.txt'), 'utf8'), 'obsah prilohy', 'priloha je v zaloze');
  ok(!vypis().some((n) => n.includes('nedokonceno')), 'nezustala rozpracovana zaloha');

  // --- obnova s rozepsanou zmenou: zmena se pred obnovou ulozi (odlozi se), po obnove uz nic neprepise obnovena data
  await p.click('button[data-act=nast-sekce][data-s=vse]');
  await p.fill('input[data-path="obec.telefon"]', 'PO ZALOZE');
  await ulozeno(p);
  await p.fill('input[data-path="obec.telefon"]', 'TESNE PRED OBNOVOU');   // jeste neulozeno (ceka 400 ms)
  await Promise.all([p.waitForEvent('load'), p.click(`button[data-act=zal-obnovit][data-n="${prvni}"]`)]);
  await p.waitForSelector('nav button');
  rovno((await data()).obec.telefon, '313 111 222', 'po obnove jsou na disku data ze zalohy');
  await cekej(1500);
  rovno((await data()).obec.telefon, '313 111 222', 'ani po chvili obnovena data neprepsal opozdeny zapis');
  const odlozene = fs.readdirSync(path.join(dir, 'zalohy')).filter((n) => n.startsWith('pred-obnovou-'));
  rovno(odlozene.length, 1, 'stav pred obnovou je odlozen v data/zalohy');
  rovno(JSON.parse(fs.readFileSync(path.join(dir, 'zalohy', odlozene[0], 'obec.json'), 'utf8')).obec.telefon, 'TESNE PRED OBNOVOU', 'odlozeny stav obsahuje i zmenu rozepsanou tesne pred obnovou');
  ok(fs.existsSync(path.join(dir, 'prilohy', 'dok1', 'smlouva.txt')), 'prilohy jsou po obnove na miste');
  await zalozka(p, 'obec');
  rovno(await p.inputValue('input[data-path="obec.telefon"]'), '313 111 222', 'aplikace po obnove ukazuje obnovena data');
  // po obnove se da dal normalne pracovat a ukladat
  await p.fill('input[data-path="obec.telefon"]', 'PO OBNOVE');
  await ulozeno(p);
  rovno((await data()).obec.telefon, 'PO OBNOVE', 'po obnove jde dal ukladat');

  // --- sifrovana zaloha
  await p.check('input[data-act-change=zal-sifrovat]');
  await p.fill('#zal-heslo', 'TajneHeslo12345'); await p.fill('#zal-heslo2', 'JineHeslo12345');
  await p.click('button[data-act=zal-ted]');
  await hlaska(/Hesla se neshodují/);
  ok(true, 'ruzna hesla se odmitnou');
  await p.fill('#zal-heslo', 'kratke'); await p.fill('#zal-heslo2', 'kratke');
  await p.click('button[data-act=zal-ted]');
  await hlaska(/aspoň 10 znaků/);
  ok(true, 'kratke heslo se odmitne');
  await p.fill('#zal-heslo', 'TajneHeslo12345'); await p.fill('#zal-heslo2', 'TajneHeslo12345');
  await cekej(1100);   // nazev zalohy je na sekundy
  await p.click('button[data-act=zal-ted]');
  await hlaska(/Záloha hotova a zašifrována/);
  const sifrovana = zalohy().find((n) => n.endsWith('.mzal'));
  ok(!!sifrovana, 'vznikl soubor .mzal', vypis());
  const obsah = fs.readFileSync(path.join(cil, sifrovana));
  ok(obsah.subarray(0, 5).toString() === 'MZAL1' && !obsah.includes('Ukázkov') && !obsah.includes('obec.json'), 'sifrovana zaloha neobsahuje citelny text');
  ok(vypis().includes('Jak-obnovit.txt'), 'u sifrovanych zaloh je navod k obnove');
  ok(!fs.readFileSync(path.join(dir, 'zalohovani.json'), 'utf8').includes('TajneHeslo12345'), 'heslo k zaloham neni v souboru nastaveni');

  // --- obnova se spatnym heslem: nic se nezmeni a ukladani bezi dal
  await p.fill('input[data-path="obec.telefon"]', 'PRED SPATNYM HESLEM');
  await ulozeno(p);
  await p.fill('#zal-heslo-obnova', 'spatneheslo123');
  await p.click(`button[data-act=zal-obnovit][data-n="${sifrovana}"]`);
  await hlaska(/Heslo k záloze nesouhlasí/);
  rovno((await data()).obec.telefon, 'PRED SPATNYM HESLEM', 'spatne heslo: data beze zmeny');
  rovno(await p.evaluate(() => ulozeniStop), false, 'spatne heslo: ukladani neni zastavene');
  await p.fill('input[data-path="obec.telefon"]', 'PO SPATNEM HESLE');
  await ulozeno(p);
  rovno((await data()).obec.telefon, 'PO SPATNEM HESLE', 'po nepovedene obnove jde dal ukladat');
  rovno(fs.readdirSync(path.join(dir, 'zalohy')).filter((n) => n.startsWith('pred-obnovou-')).length, 1, 'nepovedena obnova nic neodlozila');
  // --- obnova sifrovane zalohy spravnym heslem (zadanym do pole)
  await p.fill('#zal-heslo-obnova', 'TajneHeslo12345');
  await Promise.all([p.waitForEvent('load'), p.click(`button[data-act=zal-obnovit][data-n="${sifrovana}"]`)]);
  await p.waitForSelector('nav button');
  rovno((await data()).obec.telefon, 'PO OBNOVE', 'obnova sifrovane zalohy vratila stav z doby zalohy');

  // --- server: neplatne nazvy zaloh
  for (const nazev of ['../z5', 'Obecni-agenda-zaloha-2026-01-01_000000/../../x', 'Obecni-agenda-vyvoj-zaloha-2026-01-01_000000', 'Ukazkova-vyvoj-zaloha-2026-01-01_000000', '', null]) {
    const r = await pozadavek('/api/zaloha/obnov', { method: 'POST', body: { nazev } });
    ok(r.stav === 502 && /Neplatný název zálohy/.test(r.text), `obnova s nazvem ${JSON.stringify(nazev)} se odmitne`, r);
  }
  rovno(p.chyby.filter((c) => !/Failed to load resource/.test(c)), [], 'zadne neocekavane chyby v konzoli (ostra verze)');
  await p.context().close();

  // ================= vyvojova verze nad stejnou slozkou zaloh =================
  console.log('  -- vyvojova verze');
  const ostrePred = zalohy().filter((n) => !n.includes('-vyvoj-'));
  await spustServer(dir, { AGENDA_VYVOJ: '1' });
  p = await stranka();
  await p.waitForFunction(() => !document.querySelector('#vyvoj').hidden, null, { timeout: 4000 });
  ok(/VÝVOJ/.test(await p.title()) && /VÝVOJ/.test(await p.textContent('#vyvoj')), 'vyvojova verze je oznacena v titulku i v levem panelu');
  await p.waitForTimeout(400);
  ok(!/Zálohování|záloha/i.test(await p.innerText('.card ul.list, .card p.muted')), 'Prehled vyvojove verze nema upozorneni na zalohy');
  await zalozka(p, 'obec');
  await p.waitForSelector('#zal-slozka');
  ok((await p.innerText('#app')).includes('Vývojová verze sama nezálohuje'), 'karta zaloh vysvetluje chovani vyvojove verze');
  let polozky = await p.$$eval('.card ul.list li', (r) => r.map((x) => x.innerText.replace(/\s+/g, ' ')).filter((t) => /obnovit/.test(t)));
  ok(polozky.length === ostrePred.length && polozky.every((t) => /ostrá data/.test(t)), 'vyvojova verze vidi zalohy ostrych dat a oznacuje je', polozky);
  // nastaveni se do vyvojove verze prenasi s daty vcetne zapnuteho sifrovani, heslo ale ne: zaloha musi rict, co chybi
  await cekej(1100);
  await p.click('button[data-act=zal-ted]');
  await hlaska(/heslo/i);
  const bezHesla = await p.$$eval('p.hlaska', (r) => r.map((x) => x.textContent));
  ok(bezHesla.some((t) => /Pro šifrování záloh zadejte heslo|Chybí heslo k zálohám/.test(t)), 'sifrovani zapnute, heslo v tomto pocitaci neni: srozumitelna hlaska', bezHesla);
  await p.uncheck('input[data-act-change=zal-sifrovat]');
  await p.click('button[data-act=zal-ted]');
  await hlaska(/Záloha hotova/);
  const vyvojove = () => zalohy().filter((n) => n.includes('-vyvoj-'));
  rovno(vyvojove().length, 1, 'rucni zaloha ve vyvojove verzi ma vlastni nazev (Obecni-agenda-vyvoj-zaloha-…)');
  polozky = await p.$$eval('.card ul.list li', (r) => r.map((x) => x.innerText.replace(/\s+/g, ' ')).filter((t) => /obnovit/.test(t)));
  ok(polozky.some((t) => /zkušební data/.test(t)) && polozky.filter((t) => /ostrá data/.test(t)).length === ostrePred.length, 'seznam rozlisuje zkusebni a ostra data', polozky);
  // ponechat 1: vyvojova verze smaze jen sve starsi zalohy, ostre zalohy nikdy
  await p.fill('#zal-ponechat', '1');
  await cekej(1100);
  await p.click('button[data-act=zal-ted]');
  await hlaska(/Záloha hotova/);
  rovno(vyvojove().length, 1, 'pri limitu 1 zustala jedna vyvojova zaloha');
  rovno(zalohy().filter((n) => !n.includes('-vyvoj-')), ostrePred, 'zalohy ostrych dat zustaly vsechny');
  rovno(p.chyby.filter((c) => !/Failed to load resource/.test(c)), [], 'zadne neocekavane chyby v konzoli (vyvojova verze)');
  await p.context().close();

  // automaticka zaloha: ve vyvojove verzi nic, v ostre ano (primo modul, bez cekani minutu)
  const auto = (env) => execFileSync(process.execPath, ['-e', `const z=require('./zaloha');z.init(${JSON.stringify(dir)});const fs=require('fs');const c=${JSON.stringify(path.join(dir, 'zalohovani.json'))};const n=JSON.parse(fs.readFileSync(c,'utf8'));n.posledni='';n.sifrovat=false;n.ponechat=14;fs.writeFileSync(c,JSON.stringify(n));z.automaticky();`], { cwd: REPO, env: { ...process.env, ...env } });
  const predAuto = zalohy().length;
  await cekej(1100);
  auto({ AGENDA_VYVOJ: '1' });
  rovno(zalohy().length, predAuto, 'vyvojova verze sama od sebe nezalohuje');
  auto({ AGENDA_VYVOJ: '' });
  rovno(zalohy().length, predAuto + 1, 'ostra verze automatickou zalohu provede');

  // ================= zpet ostra verze: vyvojove zalohy nevidi a nemaze =================
  console.log('  -- zpet ostra verze');
  await spustServer(dir);
  const stav = JSON.parse((await pozadavek('/api/zaloha/stav')).text);
  ok(stav.vyvoj === false && stav.zalohy.every((n) => !n.includes('-vyvoj-')) && stav.pocet === zalohy().filter((n) => !n.includes('-vyvoj-')).length, 'ostra verze vyvojove zalohy nenabizi ani nepocita', stav.zalohy);
  await pozadavek('/api/zaloha/nastav', { method: 'POST', body: { slozka: cil, ponechat: 1, sifrovat: false } });
  await cekej(1100);
  const r = await pozadavek('/api/zaloha/proved', { method: 'POST', body: {} });
  rovno(r.stav, 200, 'zaloha v ostre verzi probehla');
  rovno(zalohy().filter((n) => !n.includes('-vyvoj-')).length, 1, 'pri limitu 1 zustala jedna ostra zaloha');
  rovno(vyvojove().length, 1, 'ostra verze vyvojovou zalohu nesmazala');
});
