// Slavnostni listy obce: cestne podekovani, uznani, diplom, pamatni list k vitani obcanku, blahoprani k jubileu.
// List A4 bez uredni hlavicky a zapati: velky znak obce jako vodoznak pres celou stranu, ramecek, ozdobny nadpis,
// jmeno ocenovaneho, text, datum a podpis. Data: db.slavnostni = [{ id, sablona, nadpis, podnadpis, komu, text, datum,
// podepisuje, podepisuje2, pismo }]. PDF vznika bez okraju stranky (server: slavnostni).
const SABLONY_SLAVNOSTNI = {
  podekovani: { nazev: 'Čestné poděkování', nadpis: 'Čestné poděkování', podnadpis: 'Obec {obec} děkuje', text: 'za dlouholetou obětavou práci pro obec a její obyvatele.' },
  uznani: { nazev: 'Čestné uznání', nadpis: 'Čestné uznání', podnadpis: 'Obec {obec} uděluje', text: 'za mimořádný přínos pro život v obci.' },
  diplom: { nazev: 'Diplom', nadpis: 'Diplom', podnadpis: 'Obec {obec} uděluje', text: 'za 1. místo v soutěži …' },
  vitani: { nazev: 'Vítání občánků', nadpis: 'Pamětní list', podnadpis: 'u příležitosti slavnostního přivítání nového občánka obce {obec}', text: 'Vítáme Tě mezi občany naší obce. Přejeme Ti hodně zdraví, štěstí a lásky a Tvým rodičům mnoho radosti a trpělivosti.' },
  jubileum: { nazev: 'Blahopřání k jubileu', nadpis: 'Blahopřání', podnadpis: 'k významnému životnímu jubileu', text: 'Přejeme Vám pevné zdraví, spokojenost a mnoho radosti do dalších let.' },
  jiny: { nazev: 'Jiný slavnostní list', nadpis: '', podnadpis: '', text: '' },
};
const PISMA_SLAVNOSTNI = { ozdobne: 'Ozdobné (psací nadpis)', klasicke: 'Klasické (patkové)' };
function snimekPodpisu(id) {
  const c = id ? db.zastupitele.find((q) => q.id === id) : null;
  return c ? { jmeno: c.jmeno || '', funkce: c.funkce || '' } : { jmeno: '', funkce: '' };
}
function aktualizujPodpisSnimek(x, klic = 'podepisuje') {
  const s = snimekPodpisu(x[klic]);
  if (klic === 'podepisuje') { x.podpisJmeno = s.jmeno; x.podpisFunkce = s.funkce; }
  else { x.podpis2Jmeno = s.jmeno; x.podpis2Funkce = s.funkce; }
}
DOPLNKY_DAT.push(() => {
  db.slavnostni ??= [];
  for (const x of db.slavnostni) {
    if (x.podepisuje && x.podpisJmeno === undefined) aktualizujPodpisSnimek(x, 'podepisuje');
    if (x.podepisuje2 && x.podpis2Jmeno === undefined) aktualizujPodpisSnimek(x, 'podepisuje2');
  }
});
const slavPodleId = (id) => db.slavnostni.find((x) => x.id === id);
const sDosazenim = (t) => String(t || '').split('{obec}').join(db.obec.nazev);

// list jako samostatny blok s vlastnimi styly: stejne se vykresli v nahledu, pri tisku i v PDF (okno bez skriptu)
function dokumentSlavnostni(x) {
  const ozdobne = x.pismo !== 'klasicke';
  const serif = '"Palatino Linotype","Book Antiqua",Palatino,Georgia,serif';
  const nadpisPismo = ozdobne ? `"Gabriola","Segoe Script","Monotype Corsiva","Lucida Calligraphy",${serif}` : serif;
  const podpis = (id, sj, sf) => {
    const c = id ? db.zastupitele.find((q) => q.id === id) : null;
    const jmeno = sj || c?.jmeno || '';
    const funkce = sj ? (sf || '') : (c?.funkce || '');
    return jmeno ? `<div class="slav-podpis"><div class="slav-cara"></div>${esc(jmeno)}<br><span>${esc(funkce)} obce ${esc(db.obec.nazev)}</span></div>` : '';
  };
  const podpisy = [podpis(x.podepisuje, x.podpisJmeno, x.podpisFunkce), podpis(x.podepisuje2, x.podpis2Jmeno, x.podpis2Funkce)].filter(Boolean).join('');
  return `<div class="slav-list" style="font-family:${serif}">
    <style>
      .slav-list *{font-family:${serif}}
      .slav-list{position:relative;width:210mm;height:296mm;margin:0 auto;background:#fff;color:#2b2522;overflow:hidden;box-sizing:border-box;page-break-after:avoid;-webkit-print-color-adjust:exact;print-color-adjust:exact}
      .slav-list .slav-vodoznak{position:absolute;left:50%;top:50%;width:150mm;transform:translate(-50%,-46%);opacity:.065}
      .slav-list .slav-ramec{position:absolute;inset:9mm;border:1.6pt solid #a3191e}
      .slav-list .slav-ramec2{position:absolute;inset:11.5mm;border:.6pt solid #c9a465}
      .slav-list .slav-obsah{position:absolute;left:24mm;right:24mm;top:24mm;bottom:22mm;display:flex;flex-direction:column;align-items:center;text-align:center}
      .slav-list .slav-znak{width:21mm;height:auto}
      .slav-list .slav-obec{margin:4mm 0 0;font-size:11pt;letter-spacing:.32em;text-transform:uppercase;color:#7a6f68}
      .slav-list .slav-nadpis{margin:16mm 0 0;font-family:${nadpisPismo};font-size:${ozdobne ? 58 : 40}pt;line-height:1.05;font-weight:${ozdobne ? 'normal' : 'bold'};color:#8f1418;letter-spacing:${ozdobne ? 0 : '.04em'}}
      .slav-list .slav-podnadpis{margin:7mm 0 0;font-size:14pt;font-style:italic;color:#4a423d}
      .slav-list .slav-komu{margin:12mm 0 0;font-size:28pt;line-height:1.2;font-weight:bold;color:#2b2522}
      .slav-list .slav-linka{width:70mm;height:0;border-top:.8pt solid #c9a465;margin:7mm auto 0}
      .slav-list .slav-text{margin:9mm 0 0;max-width:140mm;font-size:14pt;line-height:1.6}
      .slav-list .slav-text p{margin:0 0 3mm}
      .slav-list .slav-pata{margin-top:auto;width:100%}
      .slav-list .slav-datum{font-size:12pt;margin:0 0 14mm}
      .slav-list .slav-podpisy{display:flex;justify-content:space-around;gap:12mm}
      .slav-list .slav-podpis{min-width:58mm;font-size:12pt;line-height:1.4}
      .slav-list .slav-podpis span{font-size:10.5pt;color:#5d544e}
      .slav-list .slav-cara{border-top:.7pt solid #2b2522;margin:0 0 2mm}
    </style>
    <img class="slav-vodoznak" src="znak.png" alt="">
    <div class="slav-ramec"></div><div class="slav-ramec2"></div>
    <div class="slav-obsah">
      <img class="slav-znak" src="znak.png" alt="Znak obce ${esc(db.obec.nazev)}">
      <p class="slav-obec">${esc(nazevObceCely())}</p>
      <p class="slav-nadpis">${esc(x.nadpis) || '&nbsp;'}</p>
      ${x.podnadpis ? `<p class="slav-podnadpis">${esc(sDosazenim(x.podnadpis))}</p>` : ''}
      ${x.komu ? `<p class="slav-komu">${esc(x.komu).replace(/\n/g, '<br>')}</p><div class="slav-linka"></div>` : ''}
      <div class="slav-text">${odstavce(sDosazenim(x.text))}</div>
      <div class="slav-pata"><p class="slav-datum">${vObciDne(fmt(x.datum || dnes()))}</p>
        ${podpisy ? `<div class="slav-podpisy">${podpisy}</div>` : ''}</div>
    </div>
  </div>`;
}

function novySlavnostni(sablona) {
  const s = SABLONY_SLAVNOSTNI[sablona] || SABLONY_SLAVNOSTNI.jiny;
  const x = { id: uid(), sablona, nadpis: s.nadpis, podnadpis: sDosazenim(s.podnadpis), komu: '', text: sDosazenim(s.text), datum: dnes(), podepisuje: podepisujeDopis({}).id || '', podepisuje2: '', pismo: 'ozdobne' };
  aktualizujPodpisSnimek(x, 'podepisuje');
  aktualizujPodpisSnimek(x, 'podepisuje2');
  db.slavnostni.unshift(x);
  return x;
}

function vSlavnostni() {
  const radky = db.slavnostni.map((x, i) => {
    const c = `slavnostni.${i}`, otevreny = view.slavId === x.id;
    const volba = (cesta, vybrany, prazdna, sj, sf) => {
      const jeVSeznamu = !vybrany || db.zastupitele.some((q) => q.id === vybrany);
      const navic = !jeVSeznamu && sj ? `<option value="${esc(vybrany)}" selected>${esc(sj)}${sf ? `, ${esc(sf)}` : ''} (uložený podpis)</option>` : '';
      return `<select data-path="${cesta}" data-rr>${prazdna ? `<option value="">${prazdna}</option>` : ''}${navic}${db.zastupitele.map((q) => `<option value="${q.id}" ${q.id === vybrany ? 'selected' : ''}>${esc(q.jmeno)}, ${esc(q.funkce)}</option>`).join('')}</select>`;
    };
    return `<div class="dok ${otevreny ? `otevreny ${objeveni('slav-otevreny', x.id)}` : ''}" id="slav-${x.id}">
      <div class="dok-hd"><span class="chip udalost">${esc((SABLONY_SLAVNOSTNI[x.sablona] || SABLONY_SLAVNOSTNI.jiny).nazev)}</span><b>${esc(x.komu) || '<span class="muted">bez jména</span>'}</b>
        <span class="muted">${fmt(x.datum)}</span>
        <button class="link" data-act="slav-upravit" data-id="${x.id}" style="margin-left:auto">${otevreny ? 'zavřít' : 'upravit'}</button></div>
      ${otevreny ? `
      <div class="row"><label style="flex:2">Nadpis<input type="text" data-path="${c}.nadpis" data-rr value="${esc(x.nadpis)}"></label>
        <label>Písmo<select data-path="${c}.pismo" data-rr>${Object.entries(PISMA_SLAVNOSTNI).map(([k, n]) => `<option value="${k}" ${k === (x.pismo || 'ozdobne') ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
        <label>Datum<input type="date" data-path="${c}.datum" data-rr data-povinne value="${esc(x.datum)}"></label></div>
      <label>Řádek pod nadpisem<input type="text" data-path="${c}.podnadpis" data-rr value="${esc(x.podnadpis)}"></label>
      <label>Komu (jméno, případně druhý řádek)<textarea data-path="${c}.komu" data-rr style="min-height:44px">${esc(x.komu)}</textarea></label>
      <label>Text<textarea data-path="${c}.text" data-rr style="min-height:90px">${esc(x.text)}</textarea></label>
      <p class="muted" style="margin:4px 0 10px;font-size:12px">Celý slavnostní list se musí vejít na jednu stránku A4 – delší text může být v náhledu i v PDF oříznut, před tiskem ho proto zkontrolujte.</p>
      <div class="row"><label>Podepisuje${volba(`${c}.podepisuje`, x.podepisuje, 'bez podpisu', x.podpisJmeno, x.podpisFunkce)}</label><label>Druhý podpis${volba(`${c}.podepisuje2`, x.podepisuje2, 'žádný', x.podpis2Jmeno, x.podpis2Funkce)}</label></div>` : ''}
      <p class="dok-akce"><button class="btn primary" data-act="slav-zobrazit" data-id="${x.id}">Zobrazit list</button>
        <button class="btn" data-act="slav-kopie" data-id="${x.id}">Další se stejným textem</button>
        ${otevreny ? `<button class="link" data-act="slav-smazat" data-id="${x.id}">Smazat</button>` : ''}</p>
    </div>`;
  }).join('');
  return `<div class="card" id="slavnostni"><div class="between"><h2>Slavnostní listy</h2>
      <span>${Object.entries(SABLONY_SLAVNOSTNI).map(([k, s]) => `<button class="btn" data-act="slav-novy" data-s="${k}">+ ${s.nazev}</button>`).join(' ')}</span></div>
    <p class="muted">Čestné poděkování, uznání, diplom, pamětní list k vítání občánků nebo blahopřání: celý list se znakem obce jako vodoznakem, ozdobným nadpisem a podpisem. Tiskne se na čistý papír A4 bez okrajů hlavičky; PDF zachová vodoznak i rámeček.</p>
    ${radky || '<p class="muted">Zatím žádný slavnostní list.</p>'}</div>`;
}

document.addEventListener('change', (e) => {
  const m = /^slavnostni\.(\d+)\.(podepisuje2?)$/.exec(e.target?.dataset?.path || '');
  if (!m) return;
  const x = db.slavnostni[+m[1]];
  if (!x) return;
  x[m[2]] = e.target.value;
  aktualizujPodpisSnimek(x, m[2]);
  ulozit();
});

ZDROJE_HLEDANI.push(() => (db.slavnostni || []).map((x) => ({
  oblast: 'Slavnostní listy',
  text: `${(SABLONY_SLAVNOSTNI[x.sablona] || SABLONY_SLAVNOSTNI.jiny).nazev}: ${x.komu ? x.komu.split('\n')[0] : 'bez jména'}`,
  popis: [x.nadpis, fmt(x.datum)].filter(Boolean).join(' · '),
  dalsi: `${x.komu || ''} ${x.podnadpis || ''} ${x.text || ''} ${x.podpisJmeno || ''} ${x.podpis2Jmeno || ''}`,
  odkaz: { act: 'slav-ukaz', id: x.id },
})));

Object.assign(akce, {
  'slav-ukaz': (d) => { view = { tab: 'spisy', pv: 'pisemnosti', slavId: d.id, cilKarta: 'slav-' + d.id }; },
  'slav-novy': (d) => { const x = novySlavnostni(d.s); view.slavId = x.id; view.cilKarta = 'slav-' + x.id; ulozit(); },
  'slav-upravit': (d) => { view.slavId = view.slavId === d.id ? null : d.id; },
  'slav-kopie': (d) => {
    const x = slavPodleId(d.id), kopie = { ...x, id: uid(), komu: '', datum: dnes() };
    db.slavnostni.splice(db.slavnostni.indexOf(x), 0, kopie);
    view.slavId = kopie.id; view.cilKarta = 'slav-' + kopie.id; ulozit();
  },
  'slav-smazat': (d) => {
    const x = slavPodleId(d.id);
    if (!confirm(`Smazat slavnostní list${x.komu ? ` pro ${x.komu.split('\n')[0]}` : ''}?`)) return false;
    db.slavnostni.splice(db.slavnostni.indexOf(x), 1); view.slavId = null; ulozit();
  },
  'slav-zobrazit': (d) => {
    const x = slavPodleId(d.id);
    const jmeno = bezDiakritiky(x.komu.split('\n')[0] || '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    otevritDokument({ nazev: `${bezDiakritiky(x.nadpis || 'list').replace(/[^a-z0-9]+/g, '-')}${jmeno ? '-' + jmeno : ''}`, html: dokumentSlavnostni(x), slavnostni: true });
    return 'nahoru';
  },
});
