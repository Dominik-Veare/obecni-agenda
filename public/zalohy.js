// Zalohy v zalozce Obec: slozka pro zalohy (i cloudova), sifrovani heslem, rucni zaloha, prehled zaloh a obnova. Upozorneni na Prehledu.
let zalStav = null;   // stav ze serveru
let zalHlaska = '';
let zalPracuje = false;

const nactiZalohy = () => api('/api/zaloha/stav').then((s) => { zalStav = s; if (db) render(); }).catch(() => {});
const datumZalohy = (nazev) => { const m = /(\d{4})-(\d{2})-(\d{2})_(\d{2})(\d{2})(\d{2})/.exec(nazev); return m ? `${+m[3]}. ${+m[2]}. ${m[1]} ${m[4]}:${m[5]}` : nazev; };
const dnuOdZalohy = () => (zalStav && zalStav.posledni ? Math.floor((Date.now() - new Date(zalStav.posledni)) / 86400000) : null);

// upozorneni pro Prehled: [text, znacka] nebo null
function zalohaUpozorneni() {
  if (!zalStav) return null;
  if (zalStav.vyvoj) return null;   // vyvojova verze se zkusebnimi daty sama nezalohuje
  if (!zalStav.slozka) return ['Zálohování není nastavené. Data jsou jen na tomto počítači.', '<span class="tag bad">nastavit</span>'];
  if (zalStav.jinaSlozkaDat) return ['Zálohování je pozastavené: tato data byla zkopírována z jiného místa. Uložte nastavení záloh znovu.', '<span class="tag warn">pozastaveno</span>'];
  if (zalStav.chyba) return [`Poslední záloha se nepovedla: ${zalStav.chyba}`, '<span class="tag bad">chyba</span>'];
  if (!zalStav.dostupna) return dnuOdZalohy() === null || dnuOdZalohy() >= 3 ? [`Složka pro zálohy není dostupná (${zalStav.slozka}). Připojte disk.`, '<span class="tag warn">nedostupná</span>'] : null;
  if (zalStav.cloud && !zalStav.sifrovat) return ['Zálohy v cloudu nejsou šifrované a obsahují osobní údaje občanů. Zapněte šifrování heslem.', '<span class="tag warn">zapnout šifrování</span>'];
  if (dnuOdZalohy() !== null && dnuOdZalohy() >= 7 && zalStav.zmenenoOdZalohy) return [`Poslední záloha je ${dnuOdZalohy()} dní stará a data se od té doby změnila.`, '<span class="tag warn">zálohovat</span>'];
  return null;
}

function vZalohy() {
  if (!zalStav) { nactiZalohy(); return '<div class="card" id="karta-zalohy"><h2>Zálohy</h2><p class="muted">Načítám…</p></div>'; }
  const s = zalStav;
  const dni = dnuOdZalohy();
  const stav = !s.slozka ? '<span class="tag bad">není nastaveno</span>'
    : s.jinaSlozkaDat ? '<span class="tag warn">pozastaveno</span>'
    : s.chyba ? '<span class="tag bad">poslední záloha se nepovedla</span>'
    : !s.dostupna ? '<span class="tag warn">složka není dostupná</span>'
    : !s.posledni ? '<span class="tag warn">zatím žádná záloha</span>'
    : `<span class="tag ${dni >= 7 && s.zmenenoOdZalohy ? 'warn' : 'ok'}">poslední záloha ${dni === 0 ? 'dnes' : dni === 1 ? 'včera' : 'před ' + dni + ' dny'}</span>`;
  const chceSifrovat = view.zalSifrovat ?? s.sifrovat;
  const heslaPole = chceSifrovat && (!s.maHeslo || view.zalZmenaHesla);
  return `<div class="card" id="karta-zalohy"><div class="between"><h2>Zálohy</h2>${stav}</div>
    <p class="muted" style="margin-top:12px">Záloha uloží data aplikace a všechny přílohy do zvolené složky. Zvolte jiné místo než tento disk: USB disk, druhý disk nebo složku synchronizovanou do cloudu.
      ${s.vyvoj ? '<b>Vývojová verze sama nezálohuje.</b> Ruční záloha zkušebních dat se uloží odděleně a ostrá aplikace ji nevidí; obnovou zálohy ostrých dat si tu můžete osvěžit zkušební data.' : 'Zálohuje se sama jednou denně, pokud se data změnila a složka je dostupná.'}</p>
    <div class="row"><label style="flex:4">Složka pro zálohy<input type="text" id="zal-slozka" value="${esc(view.zalSlozka ?? s.slozka)}" placeholder="např. E:\\Zalohy-obec"></label>
      <label style="flex:none"><span style="visibility:hidden">.</span><button class="btn" data-act="zal-vybrat" style="display:block;margin-top:4px">Vybrat složku…</button></label>
      <label style="max-width:150px">Ponechat záloh<input type="number" id="zal-ponechat" min="1" max="200" style="width:100%" value="${s.ponechat}"></label></div>
    ${s.cloudy.length ? `<p style="margin-top:10px">${s.cloudy.map((c) => `<button class="btn" data-act="zal-cloud" data-s="${esc(c.slozka)}">Použít ${esc(c.sluzba)}</button>`).join(' ')}
      <span class="muted" style="margin-left:6px">nalezené cloudové složky v tomto počítači</span></p>`
      : '<p class="muted" style="margin-top:10px">Google Disk ani OneDrive jsem v počítači nenašel. Po instalaci aplikace Google Disk pro počítač se tu objeví tlačítko pro jeho použití.</p>'}
    <label class="inline"><input type="checkbox" data-act-change="zal-sifrovat" ${chceSifrovat ? 'checked' : ''}> Šifrovat zálohy heslem (doporučeno)</label>
    ${!chceSifrovat ? `<p class="hlaska" style="border-left-color:var(--red)">Nešifrovanou zálohu přečte každý, kdo se dostane ke složce${s.cloud ? ', a poskytovatel cloudu' : ' nebo k disku'}. Jsou v ní osobní údaje občanů i celá pošta.</p>` : ''}
    ${chceSifrovat && s.maHeslo && !view.zalZmenaHesla ? `<span class="tag ok">heslo je nastavené</span> <button class="link" data-act="zal-zmena-hesla">změnit heslo</button>` : ''}
    ${heslaPole ? `<div class="row"><label>Heslo k zálohám (aspoň 10 znaků)<input type="password" id="zal-heslo" autocomplete="new-password"></label>
        <label>Heslo znovu<input type="password" id="zal-heslo2" autocomplete="new-password"></label></div>
      <p class="muted" style="margin:8px 0 0"><b>Heslo si zapište a uložte mimo počítač.</b> Bez něj nejde zašifrovanou zálohu obnovit a nikdo ho neumí zjistit zpětně.
        ${view.zalZmenaHesla ? 'Starší zálohy zůstanou zašifrované původním heslem.' : ''} ${s.hesloUlozeno ? 'V tomto počítači se uloží zašifrované pod vaším účtem Windows, aby mohly zálohy běžet samy.' : ''}</p>` : ''}
    <p><button class="btn" data-act="zal-ulozit">Uložit nastavení</button>
      <button class="btn primary" data-act="zal-ted" ${zalPracuje ? 'disabled' : ''}>${zalPracuje ? 'Zálohuji…' : 'Zálohovat teď'}</button></p>
    ${zalHlaska ? `<p class="hlaska">${esc(zalHlaska)}</p>` : ''}
    ${s.jinaSlozkaDat ? '<p class="hlaska">Tato data byla zkopírována z jiného místa (jiná složka nebo jiný počítač), proto se sama nezálohují: zálohy by se míchaly se zálohami původních dat a vytlačily by je. Zálohování tu znovu zapnete tlačítkem Uložit nastavení; zvažte jinou složku.</p>' : ''}
    ${s.chyba ? `<p class="hlaska" style="border-left-color:var(--red)">${esc(s.chyba)}</p>` : ''}
    ${s.zalohy.length ? `<h2 style="margin-top:20px">Uložené zálohy (${s.pocet})</h2>
      <ul class="list">${s.zalohy.slice(0, 8).map((n, i) => `<li><span>${datumZalohy(n)}${n.endsWith('.mzal') ? ' <span class="tag ok">šifrovaná</span>' : ''}${s.vyvoj ? (n.includes('-vyvoj-') ? ' <span class="tag plain">zkušební data</span>' : ' <span class="tag warn">ostrá data</span>') : ''}${i === 0 ? ' <span class="muted">· nejnovější</span>' : ''}</span><button class="link" data-act="zal-obnovit" data-n="${esc(n)}">obnovit</button></li>`).join('')}</ul>
      ${s.pocet > 8 ? `<p class="muted">a ${tvar(s.pocet - 8, 'další', 'další', 'dalších')} ${kolik(s.pocet - 8, 'starší', 'starší', 'starších')} ve složce ${esc(s.slozka)}</p>` : ''}
      ${s.zalohy.some((n) => n.endsWith('.mzal')) ? `<label style="max-width:360px">Heslo pro obnovu (jen když se liší od nastaveného nebo není uložené)<input type="password" id="zal-heslo-obnova" autocomplete="off"></label>` : ''}` : ''}
    <p class="muted">${s.sifrovat ? 'Zašifrovaná záloha je jeden soubor, který bez hesla nepřečte ani poskytovatel cloudu.' : 'Nešifrovaná záloha je obyčejná složka se soubory, dá se prohlédnout i bez aplikace.'}
      Hesla k e-mailu a datové schránce se nezálohují, po obnově na jiném počítači je zadáte znovu. Zálohy obsahují osobní údaje občanů.</p>
    ${s.denniKopie && s.denniKopie.pocet ? `<p class="muted" id="denni-kopie">Vedle záloh si aplikace v tomto počítači každý den před první změnou odkládá kopii dat: teď jich má ${s.denniKopie.pocet} (${fmt(s.denniKopie.od)} až ${fmt(s.denniKopie.do)}).
      Starší kopie sama promazává: posledních 30 nechává všechny, ze starších první v měsíci a po dvou letech první v roce.</p>` : ''}</div>`;
}

async function zalPrace(popis, prace) {
  zalPracuje = true; zalHlaska = popis; render();
  try { zalHlaska = (await prace()) || ''; } catch (e) { zalHlaska = e.message; }
  zalPracuje = false;
  try { zalStav = await api('/api/zaloha/stav'); } catch (e) { /* stav se nacte priste */ }
  render();
}
// nastaveni z formulare; hlida shodu hesel
function zalNastaveni() {
  const n = { slozka: $('#zal-slozka').value, ponechat: $('#zal-ponechat').value, sifrovat: view.zalSifrovat ?? zalStav.sifrovat };
  if ($('#zal-heslo')) {
    const h = $('#zal-heslo').value, h2 = $('#zal-heslo2').value;
    if (h || h2) { if (h !== h2) throw new Error('Hesla se neshodují.'); n.heslo = h; }
  }
  return n;
}
function zalUlozeno() { view.zalSifrovat = undefined; view.zalZmenaHesla = false; view.zalSlozka = undefined; }
const velikostZalohy = (b) => (b >= 1048576 ? (b / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(b / 1024)) + ' kB');

Object.assign(akce, {
  'zal-otevrit': () => { view = { tab: 'obec', nastSekce: 'sdileni', cilKarta: 'karta-zalohy' }; },
  'zal-vybrat': () => {
    zalPrace('', async () => { const r = await api('/api/zaloha/vybrat', {}); if (r.slozka) view.zalSlozka = r.slozka; return r.slozka ? 'Složka vybrána. Uložte nastavení nebo rovnou zálohujte.' : ''; });
    return false;
  },
  'zal-cloud': (d) => { view.zalSlozka = d.s; view.zalSifrovat = true; zalHlaska = 'Složka v cloudu je předvyplněná a šifrování zapnuté. Zadejte heslo a stiskněte Zálohovat teď.'; },
  'zal-zmena-hesla': () => { view.zalZmenaHesla = true; },
  // formular se cte hned pri stisku: prekresleni by zadana hesla z poli smazalo
  'zal-ulozit': () => {
    let n;
    try { n = zalNastaveni(); } catch (e) { zalHlaska = e.message; return; }
    zalPrace('Ukládám…', async () => { await api('/api/zaloha/nastav', n); zalUlozeno(); return n.slozka.trim() ? 'Nastavení uloženo.' : 'Zálohování je vypnuté.'; });
    return false;
  },
  'zal-ted': () => {
    if (!$('#zal-slozka').value.trim()) { zalHlaska = 'Nejdřív zadejte nebo vyberte složku pro zálohy.'; return; }
    let n;
    try { n = zalNastaveni(); } catch (e) { zalHlaska = e.message; return; }
    zalPrace('Zálohuji data a přílohy…', async () => {
      await api('/api/zaloha/nastav', n); zalUlozeno();
      const r = await api('/api/zaloha/proved', {});
      return `Záloha hotova${r.sifrovano ? ' a zašifrována' : ''}: ${kolik(r.souboru, 'soubor', 'soubory', 'souborů')}, ${velikostZalohy(r.bajtu)}.`;
    });
    return false;
  },
  'zal-obnovit': (d) => {
    if (!confirm(`Obnovit data ze zálohy z ${datumZalohy(d.n)}?\n\nSoučasná data i přílohy se nahradí stavem ze zálohy. Dnešní stav se pro jistotu odloží do složky data\\zalohy.`)) return false;
    const heslo = $('#zal-heslo-obnova') ? $('#zal-heslo-obnova').value : '';
    zalPrace('Obnovuji ze zálohy…', async () => {
      // rozpracovane zmeny se nejdriv ulozi (obnova si dnesni stav odklada) a ukladani se zastavi jeste pred obnovou:
      // v pameti zustavaji stara data a zpozdeny zapis by jimi obnovena data prepsal
      await ulozitHned();
      ulozeniStop = true;
      try { await api('/api/zaloha/obnov', { nazev: d.n, heslo }); } catch (e) { pokracujVUkladani(); throw e; }
      location.reload();
      return 'Obnoveno, načítám znovu…';
    });
    return false;
  },
});

document.addEventListener('input', (e) => { if (e.target.id === 'zal-slozka') view.zalSlozka = e.target.value; });
document.addEventListener('change', (e) => {
  if (e.target.dataset && e.target.dataset.actChange === 'zal-sifrovat') { view.zalSifrovat = e.target.checked; render(); }
});
PO_SPUSTENI.push(nactiZalohy);
