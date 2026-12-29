// Vymyslena data pro vyzkouseni aplikace (fiktivni-data.js): vzniknou bez chyb, ukazou se ve vsech zalozkach
// a slozku, ve ktere uz neco je, skript neprepise.
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { S, spustServer, stavNaDisku, ok, rovno, stranka, zalozka, hlavni } = require('./spolecne');

hlavni(async () => {
  console.log('Z54 vymyšlená data');
  const cil = path.join(S, 't', 'z54'), skener = path.join(S, 't', 'z54-skener');
  for (const d of [cil, skener]) fs.rmSync(d, { recursive: true, force: true });
  const spust = () => spawnSync(process.execPath, [path.join(__dirname, 'fiktivni-data.js'), cil, skener], { encoding: 'utf8' });
  const r = spust();
  ok(r.status === 0, 'data vzniknou bez chyby', r.stdout + r.stderr);
  const pred = fs.readFileSync(path.join(cil, 'obec.json'), 'utf8');
  ok(spust().status === 3 && fs.readFileSync(path.join(cil, 'obec.json'), 'utf8') === pred, 'do neprazdne slozky skript nic nezapise');
  const d = stavNaDisku(cil);
  ok(d.posta.zaznamy.every((z) => z.dokumenty.every((x) => x.soubory.every((n) => fs.existsSync(path.join(cil, 'prilohy', x.id, n))))), 'kazda priloha je na disku');
  ok(d.zastupitele.every((c) => c.id.startsWith('ukazka')), 'zastupitele jsou smysleni');
  await spustServer(cil, { AGENDA_SKRYTE: '1' });
  const p = await stranka();
  await zalozka(p, 'spisy');
  await p.waitForSelector('#nove-skeny li', { timeout: 20000 });   // cerstve soubory se nabidnou az pri dalsi kontrole slozky
  ok(await p.locator('#nove-skeny li').count() === 3 && await p.locator('tr.zruseny').count() === 1, 'evidence nabizi skeny a ukazuje zruseny spis');
  for (const t of await p.$$eval('nav button[data-tab]', (b) => b.map((x) => x.dataset.tab))) { await zalozka(p, t); if (process.env.ZK_SNIMKY) await p.screenshot({ path: path.join(process.env.ZK_SNIMKY, `${t}.jpg`), type: 'jpeg' }); }
  await p.evaluate(() => { akce['rok-ukaz']({ id: letosniRok() }); render(); });
  rovno(await p.$$eval('.uz-kontroly li i', (e) => e.map((x) => x.textContent !== '✓')), [true, true, true, false, true, true], 'kontrola roku ma co ukazat');
  rovno(p.chyby, [], 'zadna zalozka nehlasi chybu');
});
