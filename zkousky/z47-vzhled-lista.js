// spolecny zaklad vzhledu: skupiny zalozek v levem panelu, poradi uvnitr skupiny, horni lista s nabidkou Nové, pribalene pismo
const { spustServer, novaData, vychozi, ok, rovno, stranka, zalozka, hlavni } = require('./spolecne');
hlavni(async () => {
  console.log('Z47 levy panel a horni lista');
  const d = vychozi();
  // poradi ulozene starsi verzi, ktera skupiny neznala
  d.nastaveni = { poradiZalozek: ['posta', 'obec', 'zasedani', 'prehled', 'deska', 'kalendar'], skryteZalozky: [] };
  await spustServer(novaData('z47', d));
  const p = await stranka();
  const poradi = () => p.$$eval('nav button[data-tab]', (b) => b.map((x) => x.dataset.tab));
  rovno(await p.$$eval('.nav-skupina', (n) => n.map((x) => x.textContent)), ['Každý den', 'Zastupitelstvo', 'Úřad', 'Pomoc', ''], 'zalozky jsou ve skupinach');
  let v = await poradi();
  rovno([v.length, v.slice(0, 3), v.at(-1)], [15, ['posta', 'prehled', 'kalendar'], 'obec'], 'drive ulozene poradi plati uvnitr skupiny a zadna zalozka nechybi');

  await zalozka(p, 'obec');
  const zakazane = (k, s) => p.isDisabled(`button[data-act=modul-posun][data-k=${k}][data-s="${s}"]`);
  rovno([await zakazane('posta', -1), await zakazane('kalendar', 1), await zakazane('prehled', 1)], [true, true, false], 'sipky v Nastaveni neposouvaji mimo skupinu');
  // pretazeni do jine skupiny poradi nezmeni
  const a = await p.locator('nav button[data-tab=kalendar]').boundingBox(), b = await p.locator('nav button[data-tab=deska]').boundingBox();
  await p.mouse.move(a.x + 60, a.y + 10); await p.mouse.down(); await p.waitForTimeout(420);
  await p.mouse.move(b.x + 60, b.y + 10, { steps: 4 }); await p.mouse.up();
  rovno((await poradi()).slice(0, 3), ['posta', 'prehled', 'kalendar'], 'pretazeni do jine skupiny nic nezmeni');
  await p.click('button[data-act=moduly-obnovit]');
  rovno((await poradi()).slice(0, 3), ['prehled', 'posta', 'kalendar'], 'vychozi poradi jde obnovit');

  // --- nabidka Nove
  await p.click('#nove');
  rovno([await p.getAttribute('#nove', 'aria-expanded'), await p.locator('#nove-menu button').count()], ['true', 7], 'nabidka Nové se otevre');
  await p.keyboard.press('Escape');
  rovno([await p.isVisible('#nove-menu'), await p.evaluate(() => [document.activeElement.id, view.tab])], [false, ['nove', 'obec']], 'Esc nabidku zavre a stranka zustane');
  await p.click('#nove'); await p.click('#app h1');
  ok(!(await p.isVisible('#nove-menu')), 'klik jinam nabidku zavre');
  const CIL = { zasedani: 'zasedani', zprava: 'posta', spis: 'spisy', termin: 'kalendar', udalost: 'kalendar', deska: 'deska', poplatnik: 'poplatky' };
  const pocty = () => p.evaluate(() => ({ zasedani: db.zasedani.length, spis: db.posta.zaznamy.length, termin: db.terminy.length, udalost: db.udalosti.length, deska: db.deska.zaznamy.length, poplatnik: db.poplatky.poplatnici.length }));
  for (const [co, tab] of Object.entries(CIL)) {
    await zalozka(p, 'navody');
    const pred = await pocty();
    await p.click('#nove'); await p.click(`#nove-menu button[data-co=${co}]`);
    const po = await pocty();
    rovno([await p.evaluate(() => view.tab), await p.isVisible('#nove-menu'), Object.keys(po).filter((k) => po[k] !== pred[k])], [tab, false, ['zprava', 'spis'].includes(co) ? [] : [co]], `Nové: ${co} otevre spravnou zalozku a zalozi jen svuj zaznam (zprava a spis az po vyplneni)`);
  }
  // --- tytez akce v hledani
  await zalozka(p, 'prehled');
  await p.fill('#hledat', 'novy termin');
  await p.click('ul.hledani a:has-text("Nové: Termín")');
  rovno([await p.evaluate(() => [view.tab, view.key?.slice(0, 2)]), await p.inputValue('#hledat')], [['kalendar', 't:'], ''], 'akce jde spustit z hledani');
  // skryta zalozka se v nabidce nenabizi
  await p.evaluate(() => { db.nastaveni.skryteZalozky = ['poplatky']; render(); });
  await p.click('#nove');
  rovno(await p.locator('#nove-menu button[data-co=poplatnik]').count(), 0, 'polozka skryte zalozky se nenabizi');
  await p.keyboard.press('Escape');

  // --- pismo je soucasti aplikace, nizke okno panel neorizne
  rovno(await p.evaluate(async () => { await document.fonts.ready; return [document.fonts.check('600 15px Figtree', 'ř'), [...document.fonts].filter((f) => f.status === 'loaded').length, performance.getEntriesByType('resource').filter((r) => !r.name.startsWith(location.origin)).length]; }), [true, 2, 0], 'pismo s ceskymi znaky se nacte z aplikace, nic z internetu');
  for (const [s, v2] of [[1320, 768], [980, 640], [1440, 900]]) {
    await p.setViewportSize({ width: s, height: v2 });
    await zalozka(p, s === 980 ? 'navody' : 'prehled');
    await p.waitForTimeout(100);
    ok(await p.evaluate(() => { const r = document.querySelector('nav button[data-tab=obec]').getBoundingClientRect(); return document.elementFromPoint(r.left + 40, r.top + r.height / 2)?.dataset.tab === 'obec'; }), `okno ${s} x ${v2}: Nastaveni je v panelu videt`);
    const m = await p.evaluate(() => ({ pata: document.querySelector('#verze').getBoundingClientRect().bottom <= innerHeight, sirka: document.documentElement.scrollWidth <= innerWidth, nove: document.querySelector('#nove').getBoundingClientRect().right <= innerWidth, posuv: document.querySelector('nav').scrollHeight - document.querySelector('nav').clientHeight }));
    rovno(await p.evaluate(() => { const a = document.querySelector('nav button.on').getBoundingClientRect(), z = document.querySelector('#nav-znacka').getBoundingClientRect(); return [Math.round(a.top - z.top), Math.round(a.height - z.height)]; }), [0, 0], `okno ${s} x ${v2}: podklad sedi pod otevrenou zalozkou`);
    ok(m.pata && m.sirka && m.nove && (v2 < 768 || m.posuv <= 0), `okno ${s} x ${v2}: panel i lista se vejdou`, m);
  }
  rovno(p.chyby, [], 'zadna chyba v konzoli');
});
