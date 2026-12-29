// po vypadku se ulozeni zkusi samo znovu i bez dalsi zmeny (do 5 s)
const { spustServer, novaData, data, ok, rovno, stranka, zalozka, ulozeno, hlavni } = require('./spolecne');
hlavni(async () => {
  console.log('Z1b samovolne opakovani ulozeni');
  await spustServer(novaData('z1b'));
  const p = await stranka();
  await zalozka(p, 'obec');
  await p.route('**/api/data', (r) => (r.request().method() === 'PUT' ? r.abort() : r.continue()));
  await p.fill('input[data-path="obec.telefon"]', '777 777 777');
  await p.waitForFunction(() => document.querySelector('#stav-ulozeni').textContent === 'Neuloženo!', null, { timeout: 4000 });
  await p.unroute('**/api/data');
  const t0 = Date.now();
  await ulozeno(p);
  const ms = Date.now() - t0;
  ok(ms > 3000 && ms < 6500, `bez dalsi zmeny se ulozilo samo po ${ms} ms (ceka se asi 5 s)`);
  rovno((await data()).obec.telefon, '777 777 777', 'zmena je na disku');
  ok(await p.isHidden('#neulozeno'), 'pruh zmizel');
});
